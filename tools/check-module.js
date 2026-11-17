// ============================================================
// Alle Struktur-Pruefungen zusammen
// ============================================================
// Nach dem Aufteilen des Hauptprozesses in Module gibt es mehrere
// Pruefungen. Sie laufen alle hier - so sieht man auf einen Blick,
// ob die Struktur noch in Ordnung ist.
//
// Wichtig: Jede Pruefung meldet sich selbst, wenn sie etwas
// findet. Deshalb wird am Ende gezaehlt.
//
// Aufruf:  node tools/check-module.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const wurzel = path.join(__dirname, '..');
const toolsOrdner = path.join(__dirname);

// Die Pruefungen, die nacheinander laufen.
const PRUEFUNGEN = [
  ['check-require-pfade.js', 'die Pfade der Requires'],
  ['check-importe.js', 'die Importe der Config-Module'],
  ['check-ipc-dubletten.js', 'die doppelten IPC-Handler'],
  ['check-ipc-handler.js', 'die IPC-Handler'],
  ['check-main-importe.js', 'die Namen in den Modulen des Hauptprozesses'],
  ['check-main-fassade.js', 'die Verdrahtung in main.js'],
];

let fehler = 0;
for (const [skript, was] of PRUEFUNGEN) {
  const pfad = path.join(toolsOrdner, skript);
  if (!fs.existsSync(pfad)) {
    console.error('FEHLT: ' + skript);
    fehler++;
    continue;
  }
  console.log('\n=== ' + was + ' ===');
  try {
    const ausgabe = execFileSync(process.execPath, [pfad], {
      cwd: wurzel, encoding: 'utf8',
    });
    console.log(ausgabe.trim());
  } catch (e) {
    console.log((e.stdout || '').trim());
    console.log((e.stderr || '').trim());
    fehler++;
  }
}

console.log('\n' + (fehler
  ? fehler + ' Pruefung(en) haben etwas gefunden.'
  : 'Alle Pruefungen bestanden.'));
process.exit(fehler ? 1 : 0);
