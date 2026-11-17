// Holt die Original-ipc.js aus dem letzten Build (app.asar).
//
// Wichtig: Nach dem Aufteilen ist die Originaldatei nicht mehr da -
// sie steckt nur noch im alten Build. Ohne sie kann nicht neu
// geschnitten werden.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const wurzel = path.join(__dirname, '..');
const asar = path.join(wurzel, 'dist', 'win-unpacked', 'resources', 'app.asar');
const ziel = path.join(process.env.TEMP || '', 'ipc-original.js');

if (!fs.existsSync(asar)) {
  console.error('FEHLT: ' + asar);
  process.exit(1);
}

// Das ASAR-Format ist einfach: ein JSON-Header mit den Dateienamen
// und Offsets, danach die Dateien.
const roh = fs.readFileSync(asar);

// Den Header finden.
//
// Wichtig: Das ASAR-Format:
//   0-3:   Typ (4)
//   4-7:   Groesse des Headers (inkl. des 4-Byte-Längenfelds)
//   8-11:  Laenge des JSON-Headers
//   12-15: Fuellbytes
//   16+:   der JSON-Header, danach die Dateien
const headerStart = 16;
const headerLaenge = roh.readUInt32LE(8);
const headerText = roh.slice(headerStart, headerStart + headerLaenge).toString('utf8');
const jsonStart = headerText.indexOf('{');
if (jsonStart < 0) {
  console.error('Der JSON-Header wurde nicht gefunden');
  process.exit(1);
}
const jsonEnde = headerText.lastIndexOf('}') + 1;
const header = JSON.parse(headerText.slice(jsonStart, jsonEnde));
// Wo die Dateien beginnen: nach dem JSON-Header, aufgerundet auf
// 4 Bytes.
const datenStart = headerStart + Math.ceil(headerLaenge / 4) * 4;

// Die Datei aus dem Header holen. Die Pfade sind verschachtelt
// (z. B. "electron/ipc.js").
function hole(datei) {
  let eintrag = header.files;
  const teile = datei.split('/');
  for (let i = 0; i < teile.length; i++) {
    if (!eintrag) return null;
    // Die Dateien liegen in ".files", die Ordner auch.
    const map = eintrag.files || eintrag;
    eintrag = map[teile[i]];
    if (!eintrag) return null;
  }
  if (!eintrag || !eintrag.size) return null;
  const start = datenStart + Number(eintrag.offset);
  return roh.slice(start, start + eintrag.size).toString('utf8');
}

const inhalt = hole('electron/ipc.js');
if (!inhalt) {
  console.error('ipc.js nicht im ASAR gefunden');
  process.exit(1);
}
fs.writeFileSync(ziel, inhalt, 'utf8');
console.log('ipc-original.js gesichert (' + inhalt.split('\n').length + ' Zeilen) nach ' + ziel);
