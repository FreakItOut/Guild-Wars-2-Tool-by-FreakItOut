// ============================================================
// Die Config-Module in Registrierungsfunktionen kapseln
// ============================================================
// Die extrahierten Code-Bloecke werden in "registriere(g)"-Funktionen
// gesteckt. "g" sind die gemeinsamen Werte (siehe config.js).
//
// Das passiert automatisch, damit kein Code verloren geht.
//
// Aufruf:  node tools/config-module-bauen.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const wurzel = path.join(__dirname, '..');
const ordner = path.join(wurzel, 'electron', 'config');

// Die Kopfzeilen der Module (die Requires).
//
// Wichtig: Die Requires standen im Original ALLE in config.js.
// Nach dem Aufteilen braucht jedes Modul die, die es benutzt.
const KOEPFE = {
  'pfade.js': `const fs = require('fs');
const os = require('os');
const path = require('path');
const log = require('../logging');`,
  'laden.js': `const fs = require('fs');
const os = require('os');
const path = require('path');
const { tMain } = require('../i18n');
const log = require('../logging');`,
  'sichern.js': `const fs = require('fs');
const os = require('os');
const path = require('path');
const { tMain } = require('../i18n');
const log = require('../logging');`,
  'argumente.js': `const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
// Wichtig: safeStorage wird fuer die Verschluesselung der
// Zugangsdaten benutzt. Ohne den Import war es "safeStorage is not
// defined".
const { safeStorage } = require('electron');
const { tMain } = require('../i18n');
const log = require('../logging');`,
  'profile.js': `const fs = require('fs');
const os = require('os');
const path = require('path');
const { tMain } = require('../i18n');
const log = require('../logging');
const { groesseText, profilName } = require('../../js/gemeinsam.js');`,
  'kopieren.js': `const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { tMain } = require('../i18n');
const log = require('../logging');`,
  'konto.js': `const fs = require('fs');
const os = require('os');
const path = require('path');
const { tMain } = require('../i18n');
const log = require('../logging');`,
};

// Welche Funktionen werden exportiert (die anderen bleiben intern).
//
// Wichtig: "DEFAULT_CONFIG" ist eine Konstante, keine Funktion -
// sie wird deshalb nicht ueber "registriere" verteilt, sondern
// direkt aus dem Modul gelesen.
const EXPORTE = {
  'pfade.js': ['exeDir', 'preferredDataDir', 'dataDirPath', 'configPath'],
  // Wichtig: "uebernehmKonten" liegt in sichern.js - dort wird es
  // aufgerufen. Es ist die Migration der Konten aus dem alten
  // userData-Ordner.
  'laden.js': ['loadConfig', 'configFehlerQuittieren', 'merkeAltenUserData',
    'leereConfigCache'],
  'sichern.js': ['saveConfig', 'sichereBeimBeenden', 'listeSicherungen', 'uebernehmKonten'],
  'argumente.js': ['splitArgs', 'pruefeArgumente', 'encryptText', 'decryptText', 'textLesbar'],
  'profile.js': ['gw2LocalDir', 'profileDirPath', 'blishProfilKandidaten', 'sichereBlishProfil', 'migrateProfiles'],
  'kopieren.js': ['copyChecked', 'pruefePlatzFrei'],
  'konto.js': ['profilePath', 'speichereKonto', 'setzeConfigFeld', 'mergeKonten',
    'profilOhneKonto', 'localDatPath', 'inQuietHours', 'entschluessleKonten', 'apiKeyFuer'],
};

function findeFunktionen(text) {
  return [...text.matchAll(/^(?:async\s+)?function\s+(\w+)/gm)].map(m => m[1]);
}

function main() {
  let geaendert = 0;
  for (const [datei, exporte] of Object.entries(EXPORTE)) {
    // Wichtig: pfade.js wird nicht angefasst. Seine Funktionen
    // stehen ausserhalb der Registrierung (sie brauchen keine
    // gemeinsamen Werte) - das Skript wuerde sie sonst einschliessen.
    if (datei === 'pfade.js') {
      console.log(datei.padEnd(16) + 'wird nicht angefasst (handgeschrieben)');
      continue;
    }
    const pfad = path.join(ordner, datei);
    if (!fs.existsSync(pfad)) {
      console.error('FEHLT: ' + datei);
      continue;
    }
    const text = fs.readFileSync(pfad, 'utf8');
    if (text.includes('function registriere(g)')) {
      console.log(datei.padEnd(16) + 'schon fertig');
      continue;
    }

    // Der Code zwischen dem Banner und dem Ende.
    //
    // Wichtig: Der Start ist die erste ZEILE nach dem Banner - nicht
    // die erste Funktion. Sonst gehen die Variablen-Deklarationen
    // verloren (die vor der ersten Funktion stehen).
    const zeilen = text.split(/\r?\n/);
    let start = -1;
    // Das Banner ist die erste Zeile "===".
    for (let i = 0; i < zeilen.length; i++) {
      if (/^\/\/ ={10,}$/.test(zeilen[i])) {
        // Der Code beginnt nach den drei Banner-Zeilen.
        start = i + 3;
        break;
      }
    }
    if (start < 0) {
      console.error('  Code nicht gefunden in ' + datei);
      continue;
    }
    // Wichtig: Ein alter "module.exports"-Block muss weg. Er
    // referenziert Funktionen, die es im Modul nicht gibt.
    let ende = zeilen.length;
    for (let i = start; i < zeilen.length; i++) {
      if (/^module\.exports/.test(zeilen[i])) { ende = i; break; }
    }
    const innen = zeilen.slice(start, ende).join('\n');
    // Wichtig: Die Requires des Originals zeigten auf config.js.
    // Jetzt liegt der Code eine Ebene tiefer.
    const innenKorrigiert = innen
      .replace("require('./i18n')", "require('../i18n')")
      .replace("require('./logging')", "require('../logging')")
      .replace("require('./config')", "require('../config')")
      .replace("require('../js/gemeinsam.js')", "require('../../js/gemeinsam.js')");

    // Wichtig: "_alterUserData" steht in laden.js (dort wird der alte
    // userData-Ordner gemerkt) und wird in sichern.js gebraucht
    // (beim Uebernhmen der Konten).
    //
    // Deshalb wird es ueber den gemeinsamen Zustand geteilt: laden.js
    // schreibt hinein, sichern.js liest daraus.
    let innenGeteilt = innenKorrigiert;
    if (datei === 'laden.js') {
      innenGeteilt = innenGeteilt.replace(
        /(\s*)let _alterUserData = '';/,
        "$1let _alterUserData = g.alterUserData || '';")
        .replace(
          /(\s*)if \(pfad\) _alterUserData = String\(pfad\);/,
          "$1if (pfad) { _alterUserData = String(pfad); g.alterUserData = _alterUserData; }");
    }
    if (datei === 'sichern.js') {
      innenGeteilt = innenGeteilt.replace(
        /(\s*)const alt = _alterUserData \?/,
        "$1const _alterUserData = g.alterUserData || '';\n$1const alt = _alterUserData ?");
    }
    const funktionen = findeFunktionen(innenGeteilt);

    // Die Exporte pruefen.
    const fehlend = exporte.filter(f => !funktionen.includes(f));
    if (fehlend.length) {
      console.error('  ' + datei + ': nicht gefunden - ' + fehlend.join(', '));
      continue;
    }

    // Der Code wird um eine Ebene eingerueckt.
    const eingerueckt = innenGeteilt.split('\n').map(z => (z.trim() ? '  ' + z : z)).join('\n');

    // Die Kurzformen der gemeinsamen Werte.
    //
    // Wichtig: Nur die, die das Modul nicht selbst definiert. Sonst
    // gibt es doppelte Deklarationen.
    const moeglich = [
      // Wichtig: Das sind Funktionen (keine Werte). Der Pfad zur
      // Config wird ueber configPath() geholt, nicht ueber einen
      // Wert.
      ['exeDir', 'g.exeDir'],
      ['preferredDataDir', 'g.preferredDataDir'],
      ['dataDirPath', 'g.dataDirPath'],
      ['configPath', 'g.configPath'],
      ['DEFAULT_CONFIG', 'g.defaults'],
      ['gw2LocalDir', 'g.gw2LocalDir'],
      ['profileDirPath', 'g.profileDirPath'],
      ['encryptText', 'g.encrypt'],
      ['decryptText', 'g.decrypt'],
      ['copyChecked', 'g.copyChecked'],
      ['pruefePlatzFrei', 'g.pruefePlatzFrei'],
      ['speichereKonto', 'g.speichereKonto'],
      ['setzeConfigFeld', 'g.setzeConfigFeld'],
      ['leereConfigCache', 'g.leereConfigCache'],
      // Wichtig: Das Laden und Speichern der Config. Mehrere Module
      // brauchen es (konto.js beim Speichern eines Kontos).
      ['loadConfig', 'g.loadConfig'],
      ['saveConfig', 'g.saveConfig'],
    ];
    const kurzformen = moeglich
      // Wichtig: Nur wenn das Modul die Funktion NICHT selbst
      // definiert. Sonst gibt es eine doppelte Deklaration.
      //
      // Geprueft wird der EIGENTLICHE Code (innen) - nicht die
      // Kurzformen, die gerade eingefuegt werden.
      .filter(([name]) => !new RegExp('^(?:async\\s+)?function\\s+' + name + '\\b', 'm').test(innenGeteilt)
        && !new RegExp('^\\s*const ' + name + '\\s*=', 'm').test(innenGeteilt))
      .map(([name, quelle]) => '  const ' + name + ' = ' + quelle + ';');

    const neu = [
      '// ============================================================',
      '// ' + (datei.replace('.js', '').toUpperCase()),
      '// ============================================================',
      KOEPFE[datei] || '',
      '',
      '/**',
      ' * Das Modul registrieren.',
      ' *',
      ' * @param {object} g die gemeinsamen Werte (siehe config.js)',
      ' * @returns {object} die Funktionen des Moduls',
      ' */',
      'function registriere(g) {',
      '  // Die gemeinsamen Werte als Kurzformen.',
      ...kurzformen,
      '',
      eingerueckt,
      '',
      '  return { ' + exporte.join(', ') + ' };',
      '}',
      '',
      'module.exports = { registriere };',
      '',
    ].join('\n');

    // Die Syntax pruefen.
    try {
      new vm.Script(neu);
    } catch (e) {
      console.error('  ' + datei + ': SYNTAXFEHLER - ' + e.message);
      continue;
    }

    if (process.argv.includes('--schreiben')) {
      fs.writeFileSync(pfad, neu, 'utf8');
    }
    console.log(datei.padEnd(16) + (process.argv.includes('--schreiben') ? 'geschrieben' : 'wuerde geschrieben')
      + ' (' + funktionen.length + ' Funktionen)');
    geaendert++;
  }
  console.log('\n' + geaendert + ' Module ' + (process.argv.includes('--schreiben') ? 'geschrieben' : 'wuerden geschrieben') + '.');
}

main();
