// Setzt den Text fuer das Kreuz der Befehlspalette.
//
// Wichtig: Der Knopf braucht einen Namen fuer Screenreader und fuer
// den Tooltip. Ohne ihn steht dort nur "×" - das sagt einem blinden
// Nutzer nichts.
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');

const TEXTE = {
  'lang/de.json': { close: 'Schließen' },
  'lang/en.json': { close: 'Close' },
};

for (const [datei, werte] of Object.entries(TEXTE)) {
  const pfad = path.join(wurzel, datei);
  if (!fs.existsSync(pfad)) {
    console.error('FEHLT: ' + datei);
    process.exit(1);
  }
  const daten = JSON.parse(fs.readFileSync(pfad, 'utf8'));
  if (!daten.palette) daten.palette = {};
  for (const [schluessel, wert] of Object.entries(werte)) {
    if (daten.palette[schluessel] === wert) continue;
    daten.palette[schluessel] = wert;
    console.log(datei + ': palette.' + schluessel + ' = ' + wert);
  }
  fs.writeFileSync(pfad, JSON.stringify(daten, null, 2) + '\n', 'utf8');
}
console.log('Fertig.');
