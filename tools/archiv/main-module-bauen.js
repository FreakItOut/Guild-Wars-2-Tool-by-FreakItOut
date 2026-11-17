// ============================================================
// Die Module in electron/main/ bauen
// ============================================================
// Die geschnittenen Bloecke werden in "registriere(ctx)"-Funktionen
// verpackt. So bekommen sie die Helfer aus dem Hauptprozess, ohne
// dass die Module sich untereinander importieren muessen.
//
// Wichtig: Die Handler brauchen viele Helfer aus ctx. Die werden
// im Kopf jedes Moduls als Kurzformen notiert.
//
// Aufruf:  node tools/main-module-bauen.js [--schreiben]
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const ordner = path.join(wurzel, 'electron', 'main');

// Der Kopf jedes Moduls: die requires und die Kurzformen aus ctx.
const KOPF = {
  'sitzung.js': `const log = require('../logging');`,

  'meldungen.js': `const fs = require('fs');
const path = require('path');
const { dialog } = require('electron');
const log = require('../logging');
const gw2window = require('../gw2window');
const gw2proc = require('../processes');
const { loadConfig, inQuietHours, dataDirPath } = require('../config');
const { tMain } = require('../i18n');`,

  'fenster.js': `const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { BrowserWindow, shell, session, Menu, dialog } = require('electron');
const log = require('../logging');
const { loadConfig, saveConfig, dataDirPath } = require('../config');
const { tMain } = require('../i18n');
const { webviewKuerzelWeiterleiten, webviewNavigationBremsen, gleicheDomain } = require('../webview');`,
};

// Was aus dem Hauptprozess in ctx kommt.
//
// Wichtig: Hier stehen nur die Namen. Der Builder macht daraus
// "const name = ctx.name;".
const CTX = {
  'sitzung.js': [
    'launches',
  ],
  'meldungen.js': [
    'launches',
  ],
  'fenster.js': [
    'appTray',
    'setAppTray',
    'launches',
    'logToRenderer',
  ],
};

// Konstanten, die ausserhalb der registriere-Funktion stehen.
//
// Wichtig: Eine Konstante kann nicht ueber "registriere" verteilt
// werden - sie wird direkt aus dem Modul gelesen.
const KONSTANTEN = {
  'fenster.js': ['WEBVIEW_BERECHTIGUNGEN'],
};

// Eigene Deklarationen, die nicht einfach "ctx.name" sind.
const EIGEN = {  'meldungen.js': [
    // Wichtig: Das Fenster kann neu erzeugt werden. Deshalb wird
    // es bei jedem Zugriff geholt und nicht einmal festgehalten.
    'const getMainWindow = ctx.mainWindow;',
  ],
  'fenster.js': [
    // Wichtig: Das Modul haelt das Fenster selbst. Nach aussen
    // gemeldet wird es ueber "setMainWindow" - so kann der
    // Hauptprozess das Fenster wieder bekommen.
    'let mainWindow = ctx.mainWindow();',
    // Wichtig: Der Setter merkt sich das Fenster im Modul UND
    // meldet es nach aussen. So stimmt es auf beiden Seiten.
    'const setMainWindow = (w) => { mainWindow = w; ctx.setMainWindow(w); };',
  ],
};

// Welche Funktionen werden exportiert (die anderen bleiben intern).
const EXPORTE = {
  'sitzung.js': ['beendeBlishHUD'],
  'meldungen.js': ['zeigeDesktopMeldung', 'benachrichtigeAbsturz',
    'isGw2Running', 'getLaunchPid', 'processAlive', 'nowIso',
    'logToRenderer', 'meldeGlobalenFehler', 'appendLogFile',
    'raeumeProtokolle', 'statusToRenderer',
    // Wichtig: setupGameWindow richtet das GW2-Fenster her. Der
    // Start-Block in launch.js braucht es - ohne den Export
    // war es "setupGameWindow is not defined".
    'setupGameWindow'],
  'fenster.js': ['popupModus', 'hostVon', 'richteDownloadsEin',
    'allowFraming', 'holeFensterGroesse', 'sichereHauptfensterNavigation',
    'createWindow', 'ensureWindow', 'trayAktion'],
};

function main() {
  if (!fs.existsSync(ordner)) {
    console.error('FEHLT: ' + ordner);
    process.exit(1);
  }

  const schreiben = process.argv.includes('--schreiben');
  let gebaut = 0;

  for (const name of fs.readdirSync(ordner).filter(f => f.endsWith('.js'))) {
    const datei = path.join(ordner, name);
    let text = fs.readFileSync(datei, 'utf8');

    if (text.includes('function registriere(ctx)')) {
      console.log(name.padEnd(20) + 'schon fertig');
      continue;
    }
    if (!KOPF[name]) {
      console.error('FEHLER: kein Kopf fuer ' + name);
      process.exit(1);
    }
    const exporte = EXPORTE[name];
    if (!exporte) {
      console.error('FEHLER: keine Exporte fuer ' + name);
      process.exit(1);
    }

    // Die Kurzformen aus ctx an den Anfang der Funktion.
    const kurzformen = (CTX[name] || [])
      .map(z => '  const ' + z + ' = ctx.' + z + ';')
      .concat((EIGEN[name] || []).map(z => '  ' + z))
      .join('\n');
    const einleitung = [
      '/**',
      ' * Das Modul registrieren.',
      ' *',
      ' * @param {object} ctx die gemeinsamen Werte (siehe main.js)',
      ' * @returns {object} die Funktionen des Moduls',
      ' */',
      'function registriere(ctx) {',
      kurzformen,
    ].filter(Boolean).join('\n');

    // Die Funktionen aus dem Block in die registriere-Funktion ziehen.
    const koerper = einrücken(text);
    // Wichtig: "mainWindow = ..." kann das Modul nicht direkt machen -
    // es ist in ctx nur ein Getter. Deshalb wird die Zuweisung in
    // einen Aufruf von "setMainWindow(...)" umgeschrieben.
    //
    // Wichtig: Die Klammern muessen wieder stimmen. Deshalb wird
    // nicht einfach ersetzt, sondern die Klammer-Ebene mitgezaehlt.
    let koerperText = koerper;
    if (name === 'fenster.js') {
      koerperText = schreibeUm(koerperText, 'mainWindow', 'setMainWindow');
    }
    if (name === 'meldungen.js') {
      // Hier wird das Fenster nur gelesen - es wird bei jedem Zugriff
      // neu geholt (das Fenster kann neu erzeugt werden).
      koerperText = koerperText.replace(/\bmainWindow\b(?!\s*\()(?=\s*&&|\s*\.)/g, 'getMainWindow()');
      // Wichtig: "const text" wird gleich danach veraendert - das ist
      // ein Fehler ("Assignment to constant variable"). Aus "const"
      // wird deshalb "let".
      koerperText = koerperText.replace(/^(\s*)const text = name;/m, '$1let text = name;');
      // Wichtig: Die Liste der gefundenen Dateien ist leer am Anfang -
      // ohne den Typ weiss der Compiler nicht, dass "tag" eine Zahl
      // ist (und kann die Sortierung nicht pruefen).
      //
      // Wichtig: "tag" ist die Zahl des Tages. Mit einem Datum
      // muesste man den Vergleich umstaendlich machen.
      koerperText = koerperText.replace(/^(\s*)const gefunden = \[\];/m,
        '$1/** @type {{datei: string, tag: number}[]} */\n$1const gefunden = [];');
      koerperText = koerperText.replace(
        /^(\s*)gefunden\.push\(\{ datei, tag \}\);/m,
        '$1gefunden.push({ datei, tag: tag.getTime() });');
      // Wichtig: Die drei Grenzwerte stehen unten im Block, werden
      // aber oben benutzt. Sie kommen deshalb nach oben - so sieht
      // man sie sofort und der Compiler kann sie pruefen.
      const grenzen = [];
      for (const name2 of ['PROTOKOLL_AUFBEWAHRUNG_TAGE', 'PROTOKOLL_MAX_BYTES',
        'PROTOKOLL_MAX_DATEIEN']) {
        const m = new RegExp('^\\s*const ' + name2 + '\\s*=\\s*([^;]+);\\s*$', 'm')
          .exec(koerperText);
        if (!m) continue;
        grenzen.push('  const ' + name2 + ' = ' + m[1].trim() + ';');
        koerperText = koerperText.replace(m[0], '');
      }
      if (grenzen.length) {
        koerperText = koerperText.replace(/^(\s*\/\/ ============================================================\n)/m,
          '$1' + grenzen.join('\n') + '\n');
      }
    }
    // Wichtig: Die Module liegen jetzt eine Ebene tiefer
    // (electron/main/). Die Pfade im Code zeigten aber auf
    // electron/ - jetzt zeigen sie auf das Wurzelverzeichnis.
    //
    // Deshalb wird "__dirname, '..'" zu "__dirname, '..', '..'".
    koerperText = koerperText.replace(/__dirname,\s*'\.\.'/g, "__dirname, '..', '..'");
    // Der Preload liegt in electron/ - da kommt ein ".." hin, weil
    // der Pfad jetzt aus electron/main/ kommt.
    koerperText = koerperText.replace(/__dirname,\s*'preload\.js'/g,
      "__dirname, '..', 'preload.js'");
    // Wichtig: Manche Dinge sind Konstanten, keine Funktionen -
    // sie koennen nicht ueber "registriere" verteilt werden. Sie
    // stehen deshalb ausserhalb und werden direkt exportiert.
    //
    // Dazu wird ihre Deklaration aus der registriere-Funktion
    // herausgezogen.
    let koerperFuerKonstanten = koerperText;
    for (const k of (KONSTANTEN[name] || [])) {
      const muster = new RegExp('^(\\s*)const\\s+' + k + '\\s*=\\s*new Set\\(\\[([\\s\\S]*?)\\]\\);\\s*$', 'm');
      const m = muster.exec(koerperFuerKonstanten);
      if (!m) continue;
      koerperFuerKonstanten = koerperFuerKonstanten.replace(muster, '');
    }
    const konstantenText = (KONSTANTEN[name] || [])
      .map(k => {
        // Die Deklaration aus dem Koerper holen.
        const m = new RegExp('^\\s*const\\s+' + k + '\\s*=\\s*new Set\\(\\[[\\s\\S]*?\\]\\);\\s*$', 'm')
          .exec(koerperText);
        if (!m) return '';
        // Sie steht jetzt ausserhalb - ohne die Einrueckung.
        return m[0].split('\n').map(z => z.replace(/^  /, '')).join('\n');
      })
      .filter(Boolean)
      .join('\n');
    const ausgabe = KOPF[name] + '\n\n' + einleitung + '\n' + koerperFuerKonstanten + '\n'
      + '  return { ' + exporte.join(', ') + ' };\n'
      + '}\n\n'
      + (konstantenText ? konstantenText + '\n\n' : '')
      + 'module.exports = { registriere' + (konstantenText ? ', ' + (KONSTANTEN[name] || []).join(', ') : '') + ' };\n';

    // Der Import der requires fehlt noch im Koerper - er kommt
    // aus dem Kopf. Fertig.
    if (!syntaxOk(ausgabe)) {
      console.error('FEHLER in ' + name + ': ' + syntaxOk(ausgabe));
      process.exit(1);
    }
    if (schreiben) {
      fs.writeFileSync(datei, ausgabe, 'utf8');
      console.log(name.padEnd(20) + 'geschrieben (' + ausgabe.split('\n').length + ' Zeilen)');
    } else {
      console.log(name.padEnd(20) + 'wuerde geschrieben (' + ausgabe.split('\n').length + ' Zeilen)');
    }
    gebaut++;
  }

  console.log('\n' + gebaut + ' Module ' + (schreiben ? 'geschrieben.' : 'wuerden geschrieben.'));
}

// Alles um zwei Leerzeichen einruecken.
function einrücken(text) {
  return text.split('\n').map(z => z ? '  ' + z : z).join('\n');
}

// Schreibt "name = ausdruck;" in "setze(name, ausdruck);" um.
//
// Wichtig: Der Ausdruck kann Klammern enthalten - deshalb wird die
// Klammer-Ebene mitgezaehlt, bis der Ausdruck zu Ende ist.
function schreibeUm(text, name, setze) {
  const zeilen = text.split('\n');
  const muster = new RegExp('^(\\s*)' + name + '\\s*=\\s*(.*)$');
  for (let i = 0; i < zeilen.length; i++) {
    const m = muster.exec(zeilen[i]);
    if (!m) continue;
    const einrueckung = m[1];
    let ausdruck = m[2];
    // Der Ausdruck kann ueber mehrere Zeilen gehen.
    let klammern = (ausdruck.match(/\(/g) || []).length
      - (ausdruck.match(/\)/g) || []).length;
    let ende = i;
    while (klammern > 0 && ende + 1 < zeilen.length) {
      ende++;
      const z = zeilen[ende];
      klammern += (z.match(/\(/g) || []).length
        - (z.match(/\)/g) || []).length;
      ausdruck += '\n' + z;
    }
    // Das Semikolon am Ende weg.
    ausdruck = ausdruck.replace(/;\s*$/, '');
    // Die Zeilen ersetzen.
    const neu = (einrueckung + setze + '(' + ausdruck + ');').split('\n');
    zeilen.splice(i, ende - i + 1, ...neu);
    i += neu.length - 1;
  }
  return zeilen.join('\n');
}

// Prueft, ob der Code als JavaScript gueltig ist.
function syntaxOk(code) {
  const vm = require('vm');
  try {
    new vm.Script(code);
    return true;
  } catch (e) {
    return e.message;
  }
}

main();
