// ============================================================
// Die Symbole des Renderers sammeln
// ============================================================
// Die Renderer-Dateien teilen sich den globalen Scope. Damit der
// Globals-Waechter echte Probleme von normalen Symbolen
// unterscheiden kann, braucht er die Liste aller Top-Level-Symbole.
//
// Dieses Skript erzeugt js/symbole.js aus den Quelltexten. Es
// laeuft beim Build (vor electron-builder) und wird auch von
// tools/check-i18n.js genutzt.
//
// Wichtig: Die Datei wird erzeugt, nicht von Hand gepflegt. Wer
// eine neue Datei in js/ anlegt, muss den Build laufen lassen - der
// Watcher erkennt die neue Datei sonst nicht.
//
// Aufruf:  node tools/baue-symbole.js
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const jsOrdner = path.join(wurzel, 'js');
const ziel = path.join(jsOrdner, 'symbole.js');

// Die Reihenfolge ist wichtig (siehe index.html).
const DATEIEN = [
  'gemeinsam.js', 'f4-logik.js', 'i18n.js', 'core.js', 'accounts.js', 'setup.js',
  'settings.js', 'browsers.js', 'backup-logik.js', 'uebersicht.js', 'alerts.js', 'addons.js',
  'befehlspalette.js', 'eventtimer-logik.js', 'eventtimer.js',
  'keybindings-logik.js', 'ansicht.js', 'tour-logik.js', 'tour.js',
  'shortcuts.js', 'start.js', 'app.js', 'tabbar.js', 'boot-theme.js',
  'passwort-logik.js', 'lock-logik.js', 'lock.js', 'web-sitzung.js', 'web-navigation.js',
  'core/logging.js', 'core/modals.js', 'core/webviews.js',
  'core/farm.js', 'core/protokoll.js', 'core/konto.js',
  'settings/dialog.js', 'settings/suche.js', 'settings/update.js', 'settings/daten.js',
  'settings/sicherung.js',
  'settings/protokoll.js', 'settings/blish.js', 'settings/kalibrieren.js', 'settings/theme.js',
  'settings/system.js', 'settings/sicherheit.js', 'settings/diagnose.js',
  'settings/vorschau.js', 'settings/ansicht.js',
];

// Alle Top-Level-Symbole einer Datei sammeln.
function sammleSymbole(text) {
  const namen = new Set();
  // Funktionen
  for (const m of text.matchAll(/^(?:async\s+)?function\s+(\w+)/gm)) namen.add(m[1]);
  // const/let/var
  for (const m of text.matchAll(/^(?:const|let|var)\s+(\w+)\s*=/gm)) namen.add(m[1]);
  // Klassen
  for (const m of text.matchAll(/^class\s+(\w+)/gm)) namen.add(m[1]);
  return namen;
}

function main() {
  const alle = new Set();
  const proDatei = {};

  for (const name of DATEIEN) {
    const pfad = path.join(jsOrdner, name);
    if (!fs.existsSync(pfad)) {
      console.warn('FEHLT: ' + name);
      continue;
    }
    const text = fs.readFileSync(pfad, 'utf8');
    const symbole = sammleSymbole(text);
    proDatei[name] = [...symbole].sort();
    for (const s of symbole) alle.add(s);
  }

  // Wichtig: Der Browser und Electron bringen eigene Globals mit.
  // Die werden hier NICHT aufgefuehrt - der Waechter sammelt sie
  // selbst ein (Object.getOwnPropertyNames(window)).
  const zeilen = [
    '// ============================================================',
    '// Die Symbole des Renderers (automatisch erzeugt)',
    '// ============================================================',
    '// WICHTIG: Diese Datei wird von tools/baue-symbole.js erzeugt.',
    '// Nicht von Hand aendern - der Build ueberschreibt sie.',
    '//',
    '// Der Globals-Waechter nutzt die Liste, um echte Probleme von',
    '// normalen Symbolen zu unterscheiden. Ohne sie wuerde er jedes',
    '// Symbol als "unbekannt" melden.',
    '//',
    '// Erzeugt aus ' + Object.keys(proDatei).length + ' Dateien.',
    'window.__gw2Symbole = {',
  ];

  for (const name of Object.keys(proDatei)) {
    const symbole = proDatei[name];
    if (!symbole.length) continue;
    zeilen.push('  // ' + name);
    // In Bloecken schreiben, damit die Datei lesbar bleibt.
    // Wichtig: Die Symbole sind Schluessel mit dem Wert true - als
    // blosses 'name' waere das kein gueltiges JavaScript.
    for (let i = 0; i < symbole.length; i += 6) {
      const block = symbole.slice(i, i + 6);
      zeilen.push('  ' + block.map(s => "'" + s + "': true").join(', ') + ',');
    }
  }
  zeilen.push('};');
  zeilen.push('');

  fs.writeFileSync(ziel, zeilen.join('\n'), 'utf8');
  console.log('Symbole geschrieben: ' + path.relative(wurzel, ziel)
    + ' (' + alle.size + ' Symbole aus ' + Object.keys(proDatei).length + ' Dateien)');
}

main();
