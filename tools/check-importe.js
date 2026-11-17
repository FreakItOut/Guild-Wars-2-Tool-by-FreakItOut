// Findet fehlende Importe in den Modulen.
//
// Wichtig: Nach dem Aufteilen braucht jedes Modul die Helfer, die
// es benutzt. Ein fehlender Import fuehrt zu "x is not defined".
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');

// Die Helfer, die aus den anderen Modulen kommen koennen.
const KANDIDATEN = {
  'electron': ['dunkel', 'gw2window', 'gw2api', 'gw2proc', 'gw2log', 'evplan',
    'alerts', 'arcInstall', 'addons', 'api', 'blish', 'backup', 'discord',
    'items', 'setup', 'update', 'zip', 'processes'],
  'config': ['loadConfig', 'saveConfig', 'configFehlerQuittieren', 'profilePath',
    'profileDirPath', 'gw2LocalDir', 'dataDirPath', 'configPath', 'decryptText',
    'encryptText', 'textLesbar', 'entschluessleKonten', 'apiKeyFuer',
    'speichereKonto', 'setzeConfigFeld', 'mergeKonten', 'exeDir',
    'pruefeArgumente', 'inQuietHours', 'DEFAULT_CONFIG', 'copyChecked',
    'profilOhneKonto', 'localDatPath', 'preferredDataDir', 'sichereBlishProfil',
    'migrateProfiles', 'merkeAltenUserData', 'uebernehmKonten',
    'listeSicherungen', 'sichereBeimBeenden'],
  'js': ['groesseText', 'profilName', 'neueId'],
};

const ORDNER = ['electron/ipc', 'electron/config', 'electron/launch'];

let fehler = 0;
for (const ordner of ORDNER) {
  const pfad = path.join(wurzel, ordner);
  if (!fs.existsSync(pfad)) continue;
  for (const name of fs.readdirSync(pfad).filter(f => f.endsWith('.js'))) {
    const datei = path.join(pfad, name);
    const c = fs.readFileSync(datei, 'utf8');

    // Was wird importiert?
    const importiert = new Set();
    for (const m of c.matchAll(/const \{([^}]+)\} = require\(/g)) {
      for (const teil of m[1].split(',')) {
        const n = teil.trim().split(':')[0].trim();
        if (n) importiert.add(n);
      }
    }
    for (const m of c.matchAll(/const (\w+) = require\(/g)) importiert.add(m[1]);

    // Was wird benutzt?
    const benutzt = new Set();
    for (const m of c.matchAll(/(^|[^.\w$])([A-Za-z_$][\w$]*)\s*\(/g)) benutzt.add(m[2]);
    for (const m of c.matchAll(/\{([^}]+)\}\s*=\s*require\(/g)) {
      for (const teil of m[1].split(',')) {
        const n = teil.trim().split(':')[0].trim();
        if (n) benutzt.add(n);
      }
    }

    // Fehlende Importe suchen.
    for (const [gruppe, namen] of Object.entries(KANDIDATEN)) {
      for (const n of namen) {
        if (!benutzt.has(n)) continue;
        if (importiert.has(n)) continue;
        // Wird es lokal definiert?
        //
        // Wichtig: Die Funktionen in den Modulen stehen eingerueckt
        // in der "registriere(ctx)"-Funktion. Das Muster muss daher
        // auch mit Leerzeichen am Zeilenanfang matchen.
        if (new RegExp('^\\s*(?:async\\s+)?function\\s+' + n + '\\b', 'm').test(c)) continue;
        if (new RegExp('^\\s*const\\s+' + n + '\\s*=', 'm').test(c)) continue;
        if (new RegExp('^\\s*let\\s+' + n + '\\s*=', 'm').test(c)) continue;
        console.log(ordner + '/' + name + ': ' + n + ' fehlt (' + gruppe + ')');
        fehler++;
      }
    }
  }
}
console.log(fehler ? '\n' + fehler + ' fehlende Importe' : '\nAlle Importe vorhanden.');
