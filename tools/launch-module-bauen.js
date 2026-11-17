// ============================================================
// Die extrahierten Module in Registrierungsfunktionen kapseln
// ============================================================
// Das Skript macht aus den extrahierten Code-Bloecken echte Module:
// Jeder Block wird in eine Funktion "registriere(zustand)" gesteckt.
//
// Das passiert automatisch, damit kein Code verloren geht:
//   - Die inneren Funktionen werden um eine Ebene eingerueckt
//   - Die Abhaengigkeiten aus dem Kontext werden entpackt
//   - Am Ende werden die Funktionen zurueckgegeben
//
// Wichtig: Das Skript ist idempotent - laeuft man es zweimal,
// passiert nichts.
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const ordner = path.join(wurzel, 'electron', 'launch');
const schreiben = process.argv.includes('--schreiben');

// Die Module und ihre Abhaengigkeiten aus dem Kontext.
const MODULE = {
  'stop.js': ['statusToRenderer', 'logToRenderer', 'processAlive', 'nowIso', 'benachrichtigeAbsturz'],
  'spielzeit.js': ['logToRenderer'],
  'login.js': ['launches', 'statusToRenderer', 'logToRenderer', 'processAlive', 'getLaunchPid', 'nowIso'],
  'profil.js': ['logToRenderer'],
  'start.js': ['launches', 'statusToRenderer', 'logToRenderer', 'processAlive', 'getLaunchPid',
    'setupGameWindow', 'beendeBlishHUD', 'nowIso'],
  'wechsel.js': ['launches', 'statusToRenderer', 'logToRenderer', 'processAlive', 'getLaunchPid',
    'setupGameWindow', 'beendeBlishHUD', 'nowIso'],
};

// Der Kopf jedes Moduls (Require-Zeilen).
const KOEPFE = {
  'stop.js': `const gw2log = require('../gw2log');
const { loadConfig, saveConfig } = require('../config');
const { tMain } = require('../i18n');
const log = require('../logging');`,
  'spielzeit.js': `const { loadConfig, saveConfig } = require('../config');
const { tMain } = require('../i18n');`,
  'login.js': `const gw2auto = require('../gw2auto');
const { loadConfig, speichereKonto } = require('../config');
const { tMain } = require('../i18n');
const log = require('../logging');`,
  'profil.js': `const fs = require('fs');
const { copyChecked, profilOhneKonto, speichereKonto } = require('../config');
const { tMain } = require('../i18n');
const { groesseText } = require('../../js/gemeinsam.js');`,
  'start.js': `const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const gw2log = require('../gw2log');
const gw2proc = require('../processes');
const {
  loadConfig, saveConfig, splitArgs, pruefeArgumente,
  gw2LocalDir, profileDirPath, copyChecked, profilePath, localDatPath,
  profilOhneKonto, speichereKonto, setzeConfigFeld, sichereBlishProfil,
} = require('../config');
const { tMain } = require('../i18n');
const log = require('../logging');
const { groesseText, profilName } = require('../../js/gemeinsam.js');`,
  'wechsel.js': `const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const gw2log = require('../gw2log');
const gw2proc = require('../processes');
const {
  loadConfig, saveConfig, splitArgs, pruefeArgumente,
  gw2LocalDir, profileDirPath, copyChecked, profilePath, localDatPath,
  profilOhneKonto, speichereKonto, setzeConfigFeld, sichereBlishProfil,
} = require('../config');
const { tMain } = require('../i18n');
const log = require('../logging');
const { groesseText, profilName } = require('../../js/gemeinsam.js');`,
};

// Den Code-Block eines Moduls finden (zwischen den Bannern).
function findeBlock(text) {
  const zeilen = text.split(/\r?\n/);
  const start = zeilen.findIndex(z => z.startsWith('// ====') && z.includes('Launch-Funktionen registrieren'));
  if (start < 0) return null;
  // Ab der Zeile mit "function registriere" suchen.
  const fnStart = zeilen.findIndex((z, i) => i > start && /function registriere\(zustand\)/.test(z));
  if (fnStart < 0) return null;
  // Das Ende: die letzte geschweifte Klammer der Datei.
  let tiefe = 0;
  let fnEnd = -1;
  for (let i = fnStart; i < zeilen.length; i++) {
    for (const ch of zeilen[i]) {
      if (ch === '{') tiefe++;
      else if (ch === '}') {
        tiefe--;
        if (tiefe === 0) { fnEnd = i; break; }
      }
    }
    if (fnEnd >= 0) break;
  }
  if (fnEnd < 0) return null;
  return zeilen.slice(fnStart, fnEnd + 1).join('\n');
}

// Den inneren Code eines Moduls finden (die Funktionen).
function findeInnen(text) {
  const zeilen = text.split(/\r?\n/);
  // Der Code beginnt nach den Requires und der Dokumentation.
  // Gesucht wird die erste Funktion - sie kann auf Ebene 1 (frisch
  // extrahiert) oder Ebene 2 (schon in einer Funktion) stehen.
  let start = -1;
  for (let i = 0; i < zeilen.length; i++) {
    if (/^\s*(?:async )?function \w+/.test(zeilen[i])) { start = i; break; }
  }
  if (start < 0) return null;
  // Das Ende: die letzte Zeile vor "module.exports".
  let ende = zeilen.length;
  for (let i = start; i < zeilen.length; i++) {
    if (/^\s*module\.exports/.test(zeilen[i])) { ende = i; break; }
  }
  // Die Banner-Zeilen am Anfang des Blocks mitnehmen (sie gehoeren
  // zum Abschnitt).
  while (start > 0 && /^\s*\/\/ ---/.test(zeilen[start - 1])) start--;
  return zeilen.slice(start, ende).join('\n');
}

// Den Code um eine Ebene einruecken.
function rueckeEin(text) {
  return text.split('\n').map(z => (z.trim() ? '  ' + z : z)).join('\n');
}

function main() {
  let geaendert = 0;
  for (const [datei, abhaengigkeiten] of Object.entries(MODULE)) {
    const pfad = path.join(ordner, datei);
    if (!fs.existsSync(pfad)) {
      console.error('FEHLT: ' + datei);
      continue;
    }
    const text = fs.readFileSync(pfad, 'utf8');
    if (text.includes('function registriere(zustand)')) {
      console.log(datei.padEnd(18) + 'schon fertig');
      continue;
    }
    const innen = findeInnen(text);
    if (!innen) {
      console.error('  Code nicht gefunden in ' + datei);
      continue;
    }
    const entpacken = '  const ctx = zustand.ctx;\n'
      + '  const { ' + abhaengigkeiten.join(', ') + ' } = ctx;\n';
    const funktionen = [...innen.matchAll(/^\s*(?:async )?function (\w+)/gm)].map(m => m[1]);
    const rueckgabe = funktionen.length
      ? '\n  return { ' + funktionen.join(', ') + ' };\n'
      : '';

    // Wichtig: "los" wird im Promise-Ausfuehrer gesetzt - der laeuft
    // sofort. Ohne die Angabe meldet der Compiler, "los" koenne
    // undefined sein.
    let innenFix = innen;
    if (datei === 'start.js') {
      innenFix = innenFix.replace(/^(\s*)let los;/m,
        '$1/** @type {(value?: unknown) => void} */\n$1let los = () => {};');
    }

    const neu = [
      '// ============================================================',
      '// ' + (datei.replace('.js', '').toUpperCase()),
      '// ============================================================',
      KOEPFE[datei] || '',
      '',
      '/**',
      ' * Die Funktionen registrieren.',
      ' *',
      ' * @param {object} zustand der gemeinsame Zustand (siehe zustand.js)',
      ' * @returns {object} die Funktionen fuer die anderen Module',
      ' */',
      'function registriere(zustand) {',
      entpacken,
      rueckeEin(innenFix),
      rueckgabe,
      '}',
      '',
      'module.exports = { registriere };',
      '',
    ].join('\n');

    if (schreiben) {
      fs.writeFileSync(pfad, neu, 'utf8');
      geaendert++;
    }
    console.log(datei.padEnd(18) + (schreiben ? 'geschrieben' : 'wuerde geschrieben')
      + ' (' + funktionen.length + ' Funktionen)');
  }
  console.log('\n' + geaendert + ' Dateien ' + (schreiben ? 'geschrieben' : 'wuerden geschrieben') + '.');
}

main();
