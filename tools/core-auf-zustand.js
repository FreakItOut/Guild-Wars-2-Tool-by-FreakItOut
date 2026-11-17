// ============================================================
// Die Module auf den Zustand umstellen
// ============================================================
// Nach dem Aufteilen von core.js referenzieren die Module die
// Zustandsvariablen (config, statuses, ...) und die DOM-Referenzen
// (accountListEl, ...) als Globals.
//
// Die gibt es nicht mehr - sie liegen im Zustand (js/core.js).
//
// Dieses Skript stellt am Anfang jedes Moduls die passenden
// Kurzformen bereit. Dadurch muss der Code darunter nicht
// geaendert werden.
//
// Aufruf:  node tools/core-auf-zustand.js
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const ordner = path.join(wurzel, 'js', 'core');

// Die Zuordnungen: Modul -> welche Kurzformen es braucht.
const ZUORDNUNG = {
  'logging.js': ['logError'],
  'modals.js': ['logError', 'el'],
  'webviews.js': ['logError', 'esc', 'config', 'el'],
  'farm.js': ['logError', 'config', 'el'],
  'protokoll.js': ['logError', 'config', 'el'],
  'konto.js': ['logError', 'esc', 'config', 'statuses', 'editingAccountId', 'externalStates', 'el'],
};

// Der Kopf jedes Moduls.
const KOEPFE = {
  'logging.js': `// Wichtig: Das Fehlerprotokoll des Renderers. Die Fehler gehen
// in die Fehlerdatei (ueber den Hauptprozess) und stehen im
// localStorage - so sind sie auch nach einem Neustart da.`,
  'modals.js': `// Wichtig: Die Dialoge. ESC schliesst das oberste offene Modal, und
// der Fokus wandert zurueck zu dem Knopf, der den Dialog geoeffnet
// hat.`,
  'webviews.js': `// Wichtig: Die Webview-Steuerung. Jeder Webview bekommt eine eigene
// Partition (Cookies, lokale Daten) und wird entladen, wenn er
// lange nicht benutzt wurde.`,
  'farm.js': `// Wichtig: Der Farming-Route-Tracker. Merkt sich, welche Routen fuer
// heute schon abgehakt wurden. Die Daten liegen im localStorage.`,
  'protokoll.js': `// Wichtig: Das Protokoll und die Zwischenablage-History. Beide
// werden in der Sicherung mitgenommen (siehe sichereLocalDaten).`,
  'konto.js': `// Wichtig: Die Konto-Helfer und die Konto-Karten. Der Aufbau der
// Karten nutzt ein Diff-Rendering: geaenderte Karten werden
// ersetzt, unveraenderte bleiben stehen.`,
};

function main() {
  let geaendert = 0;
  for (const [datei, braucht] of Object.entries(ZUORDNUNG)) {
    const pfad = path.join(ordner, datei);
    if (!fs.existsSync(pfad)) {
      console.error('FEHLT: ' + datei);
      continue;
    }
    let text = fs.readFileSync(pfad, 'utf8');
    if (text.includes('const _z = zustand();')) {
      console.log(datei.padEnd(16) + 'schon umgestellt');
      continue;
    }

    // Die Kurzformen als lokale Konstanten.
    const lokal = braucht.map(n => '  const ' + n + ' = _z.' + (n === 'el' ? 'el' : n) + ';').join('\n');

    const neu = [
      '// ============================================================',
      '// ' + (datei.replace('.js', '').toUpperCase()),
      '// ============================================================',
      KOEPFE[datei] || '',
      '',
      '// Der gemeinsame Zustand (siehe js/core.js).',
      'const _z = (typeof zustand === "function") ? zustand() : (window.__zustand || {});',
      '',
      '(function () {',
      lokal,
      '',
      text,
      '',
      '})();',
      '',
    ].join('\n');

    fs.writeFileSync(pfad, neu, 'utf8');
    console.log(datei.padEnd(16) + 'umgestellt (' + braucht.length + ' Zugriffe)');
    geaendert++;
  }
  console.log('\n' + geaendert + ' Module umgestellt.');
}

main();
