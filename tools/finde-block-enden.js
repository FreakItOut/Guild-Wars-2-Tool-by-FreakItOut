// Findet die Zeilen, an denen ein Top-Block endet.
//
// Wichtig: Fuer die Aufteilung braucht man die Grenzen zwischen
// ganzen Funktionen. Diese Liste zeigt, wo ein Block zu Ende ist.
const fs = require('fs');
const path = require('path');

const datei = process.argv[2];
const wurzel = path.join(__dirname, '..');
const pfad = path.isAbsolute(datei) ? datei : path.join(wurzel, datei);
const zeilen = fs.readFileSync(pfad, 'utf8').split(/\r?\n/);

let offen = 0;
for (let i = 0; i < zeilen.length; i++) {
  const z = zeilen[i];
  const vor = offen;
  for (const c of z) {
    if (c === '{') offen++;
    else if (c === '}') offen--;
  }
  if (vor > 0 && offen === 0) {
    // Die Zeile davor ist der Anfang des naechsten Blocks.
    console.log((i + 1) + ': ' + z.trim().slice(0, 60));
  }
}
console.log('--- Gesamt: ' + zeilen.length + ' Zeilen ---');
