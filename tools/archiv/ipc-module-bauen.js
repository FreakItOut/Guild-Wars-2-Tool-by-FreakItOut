// ============================================================
// Die IPC-Module in Registrierungsfunktionen kapseln
// ============================================================
// Die extrahierten Code-Bloecke werden in "registriere(ctx)"-Funktionen
// gesteckt. Der Kontext (ctx) kommt aus dem Hauptprozess.
//
// Wichtig: Die Handler brauchen viele Helfer aus ctx. Die werden
// am Anfang der Funktion entpackt - so muss der Code darunter
// nicht geaendert werden.
//
// Aufruf:  node tools/ipc-module-bauen.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const wurzel = path.join(__dirname, '..');
const ordner = path.join(wurzel, 'electron', 'ipc');

// Die Kopfzeilen der Module (die Requires).
const KOEPFE = {
  'pfade.js': `const fs = require('fs');
const os = require('os');
const path = require('path');
const { ipcMain, dialog, shell, session, clipboard, webContents } = require('electron');
const gw2proc = require('../processes');
const gw2window = require('../gw2window');
const gw2api = require('../api');
const api = require('../api');
const evplan = require('../evplan');
const dunkel = require('../dunkelmodus');
const { profilName } = require('../../js/gemeinsam.js');
const { loadConfig, saveConfig, gw2LocalDir, profileDirPath, configPath, dataDirPath, exeDir } = require('../config');
const { tMain } = require('../i18n');
const log = require('../logging');`,
  'benachrichtigung.js': `const fs = require('fs');
const os = require('os');
const path = require('path');
const { ipcMain, dialog, shell, Notification, session, webContents } = require('electron');
const dunkel = require('../dunkelmodus');
const setup = require('../setup');
const blish = require('../blish');
const evplan = require('../evplan');
const api = require('../api');
const discord = require('../discord');
const update = require('../update');
const { loadConfig, saveConfig, profilePath, profileDirPath, gw2LocalDir, dataDirPath, configPath, decryptText, encryptText, textLesbar, entschluessleKonten, mergeKonten, inQuietHours, migrateProfiles, configFehlerQuittieren } = require('../config');
const { tMain } = require('../i18n');
const log = require('../logging');`,
  'konten.js': `const fs = require('fs');
const os = require('os');
const path = require('path');
const { ipcMain, dialog, shell } = require('electron');
const backup = require('../backup');
const blish = require('../blish');
const { fehlerlogPfad, rotiereFehlerlog } = require('./fehlerlog');
const { profilName, neueId } = require('../../js/gemeinsam.js');
const { loadConfig, saveConfig, profilePath, profileDirPath, gw2LocalDir, dataDirPath, configPath, decryptText, encryptText, textLesbar, entschluessleKonten, apiKeyFuer, speichereKonto, setzeConfigFeld, mergeKonten, exeDir, listeSicherungen } = require('../config');
const { tMain } = require('../i18n');
const log = require('../logging');`,
  'protokoll.js': `const fs = require('fs');
const os = require('os');
const path = require('path');
const { ipcMain, dialog, shell, app } = require('electron');
const gw2window = require('../gw2window');
const gw2api = require('../api');
const api = require('../api');
const zip = require('../zip');
const { fehlerlogPfad, rotiereFehlerlog } = require('./fehlerlog');
const { loadConfig, saveConfig, dataDirPath, configPath, pruefeArgumente, profileDirPath, gw2LocalDir, apiKeyFuer, exeDir } = require('../config');
const { tMain } = require('../i18n');
const log = require('../logging');`,
  'erweiterungen.js': `const { ipcMain } = require('electron');
const addons = require('../addons');
const arcInstall = require('../arc-install');
const items = require('../items');
const alerts = require('../alerts');
const api = require('../api');
const gw2api = require('../api');
const { loadConfig, apiKeyFuer } = require('../config');
const { tMain } = require('../i18n');
const log = require('../logging');`,
  'einstellungen.js': `const fs = require('fs');
const os = require('os');
const path = require('path');
const { ipcMain, dialog, shell, app } = require('electron');
const discord = require('../discord');
const update = require('../update');
const api = require('../api');
const { loadConfig, saveConfig, dataDirPath, configPath, DEFAULT_CONFIG } = require('../config');
const { tMain } = require('../i18n');
const log = require('../logging');`,
};

// Die Helfer aus dem Kontext, die jedes Modul braucht.
const KONTEXT_HELFER = [
  'mainWindow', 'isGw2Running', 'gw2proc', 'getLaunchPid', 'gw2log',
  'launches', 'loadConfig', 'dataDirPath', 'profileDirPath', 'gw2LocalDir',
  'exeDir', 'configPath', 'logToRenderer', 'neueId', 'slugify', 'nowIso',
];

// Was in den Modulen zusaetzlich deklariert werden muss.
//
// Wichtig: Manche Dinge standen im Original VOR der registerIpc-
// Funktion - sie wurden beim Aufteilen abgeschnitten.
//
// "aktiverReiter" wird vom Renderer gemeldet und in der App
// gebraucht. Ohne die Deklaration war es "aktiverReiter is not
// defined".
//
// "THEME_FILE" ist der Name der Theme-Datei. Er stand im Original
// weiter oben - im Modul einstellungen.js wird er gebraucht.
const ZUSATZ = {
  'protokoll.js': [
    "// Der gerade sichtbare Reiter (wird vom Renderer gemeldet).",
    "//",
    "// Wichtig: Der Wert steht in der Fassade (ipc.js) - dort wird er",
    "// auch nach aussen gegeben. Das Modul liest und schreibt ihn",
    "// ueber die zwei Funktionen.",
    "const getAktiverReiter = ctx.getAktiverReiter;",
    "const setAktiverReiter = ctx.setAktiverReiter;",
  ],
  'einstellungen.js': [
    "// Der Name der Theme-Datei neben der EXE.",
    "const THEME_FILE = 'theme.json';",
  ],
};

function main() {
  let geaendert = 0;
  for (const datei of fs.readdirSync(ordner).filter(f => f.endsWith('.js'))) {
    const pfad = path.join(ordner, datei);
    let text = fs.readFileSync(pfad, 'utf8');
    if (text.includes('function registriere(ctx)')) {
      console.log(datei.padEnd(20) + 'schon fertig');
      continue;
    }

    const zeilen = text.split(/\r?\n/);
    // Der Code beginnt nach dem Banner.
    let start = -1;
    for (let i = 0; i < zeilen.length; i++) {
      if (/^\/\/ ={10,}$/.test(zeilen[i])) { start = i + 3; break; }
    }
    if (start < 0) {
      console.error('  Banner nicht gefunden in ' + datei);
      continue;
    }
    // Der Code endet vor dem alten module.exports.
    let ende = zeilen.length;
    for (let i = start; i < zeilen.length; i++) {
      if (/^module\.exports/.test(zeilen[i])) { ende = i; break; }
    }
    const innen = zeilen.slice(start, ende).join('\n');
    // Wichtig: Die Requires des Originals zeigten auf die Dateien
    // neben ipc.js. Jetzt liegt der Code eine Ebene tiefer - die
    // Pfade muessen auf "../" zeigen.
    //
    // Sonst zeigt z. B. require('./backup') ins Leere - der Fehler
    // wird dann verschluckt und die Funktion liefert "nichts".
    const innenKorrigiert = innen.replace(
      /require\('\.\/(addons|alerts|api|arc-install|backup|blish|dunkelmodus|discord|evplan|gw2auto|gw2log|gw2window|items|processes|setup|update|zip)'\)/g,
      "require('../$1')"
    );
    // Wichtig: "aktiverReiter" stand im Original VOR der
    // registerIpc-Funktion - er wurde beim Aufteilen abgeschnitten.
    //
    // Der Wert liegt jetzt in der Fassade (ipc.js) - dort wird er auch
    // nach aussen gegeben. Das Modul liest und schreibt ihn ueber die
    // zwei Funktionen aus dem Kontext.
    const innenGeteilt = innenKorrigiert
      .replace(/^(\s*)aktiverReiter = String\(view \|\| ''\)\.slice\(0, 30\);/m,
        '$1setAktiverReiter(String(view || \'\').slice(0, 30));')
      .replace(/^(\s*)return \{ ok: true, view: aktiverReiter \};/m,
        '$1return { ok: true, view: getAktiverReiter() };')
      // Wichtig: "app.getVersion()" liefert im Entwicklungsmodus die
      // Electron-Version statt der Programmversion. Die Versionsanzeige
      // in der Kopfzeile zeigte deshalb eine Zahl, die nichts mit dem
      // Tool zu tun hatte.
      .replace(/^(\s*)version: app\.getVersion\(\),/m,
        '$1version: echteVersion(),')
      // Und die Hilfsfunktion dafuer.
      .replace(/^(\s*)\/\/ Den Diagnosebericht als Textdatei speichern\./m,
        '$1// Die Version des Programms.\n' +
        '$1//\n' +
        '$1// Wichtig: Im Entwicklungsmodus liefert app.getVersion() die\n' +
        '$1// Electron-Version. Deshalb wird dort die package.json gelesen.\n' +
        '$1function echteVersion() {\n' +
        '$1  try {\n' +
        '$1    if (app.isPackaged) return app.getVersion();\n' +
        '$1    const pfad = path.join(__dirname, \'..\', \'..\', \'package.json\');\n' +
        '$1    const roh = JSON.parse(fs.readFileSync(pfad, \'utf8\'));\n' +
        '$1    return String(roh.version || \'\');\n' +
        '$1  } catch (e) { return app.getVersion(); }\n' +
        '$1}\n' +
        '$1\n' +
        '$1// Den Diagnosebericht als Textdatei speichern.');
    if (!innen.trim()) {
      console.error('  Kein Code in ' + datei);
      continue;
    }

    // Die Helfer aus dem Kontext entpacken.
    const entpacken = KONTEXT_HELFER
      .filter(h => new RegExp('\\b' + h + '\\b').test(innen))
      .map(h => '  const ' + h + ' = ctx.' + h + ';')
      .join('\n');

    const eingerueckt = innenGeteilt.split('\n').map(z => (z.trim() ? '  ' + z : z)).join('\n');

    // Wichtig: Manche Dinge standen im Original VOR der
    // registerIpc-Funktion - sie wurden beim Aufteilen abgeschnitten.
    //
    // "aktiverReiter" wird im Renderer gemeldet und in der App
    // gebraucht. Ohne die Deklaration war es "aktiverReiter is not
    // defined".
    const zusatz = (ZUSATZ[datei] || []).map(z => '  ' + z).join('\n');

    const neu = [
      '// ============================================================',
      '// ' + (datei.replace('.js', '').toUpperCase()),
      '// ============================================================',
      KOEPFE[datei] || '',
      '',
      '/**',
      ' * Die IPC-Handler registrieren.',
      ' *',
      ' * @param {object} ctx die Hilfsfunktionen aus dem Hauptprozess',
      ' */',
      'function registriere(ctx) {',
      '  // Die Helfer aus dem Kontext entpacken.',
      entpacken,
      ...(zusatz ? ['', zusatz] : []),
      '',
      eingerueckt,
      '}',
      '',
      'module.exports = { registriere };',
      '',
    ].join('\n');

    try {
      new vm.Script(neu);
    } catch (e) {
      console.error('  ' + datei + ': SYNTAXFEHLER - ' + e.message);
      continue;
    }

    if (process.argv.includes('--schreiben')) {
      fs.writeFileSync(pfad, neu, 'utf8');
    }
    console.log(datei.padEnd(20) + (process.argv.includes('--schreiben') ? 'geschrieben' : 'wuerde geschrieben'));
    geaendert++;
  }
  console.log('\n' + geaendert + ' Module ' + (process.argv.includes('--schreiben') ? 'geschrieben' : 'wuerden geschrieben') + '.');
}

main();
