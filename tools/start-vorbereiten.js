// ============================================================
// Vor dem Start: erzeugte Dateien bereitstellen
// ============================================================
// Zwei Dateien entstehen aus anderen Quellen und stehen deshalb nicht
// im Repository. Nach einem frischen Clone fehlen sie sonst:
//
//   ev-daten.js      <- ev-daten.ts   (index.html laedt sie fest)
//   item-index.json  <- item-index.json.gz
//
// Dieses Skript erzeugt bzw. entpackt sie nur, wenn sie fehlen; ein
// vorhandener Stand bleibt unangetastet. Dadurch ist der Aufruf
// idempotent und laesst sich gefahrlos vor jeden Build setzen.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { spawnSync } = require('child_process');

const wurzel = path.join(__dirname, '..');

// item-index.json ist die unkomprimierte Fassung fuer Unit-Tests und
// tools/test-vertraege.js. Die App selbst liest die .gz-Datei.
const indexZiel = path.join(wurzel, 'item-index.json');
const indexQuelle = path.join(wurzel, 'item-index.json.gz');
if (!fs.existsSync(indexZiel) && fs.existsSync(indexQuelle)) {
  console.log('item-index.json fehlt - wird aus item-index.json.gz entpackt …');
  fs.writeFileSync(indexZiel, zlib.gunzipSync(fs.readFileSync(indexQuelle)));
}

// ev-daten.js ist aus dem Repository genommen (es wird aus
// ev-daten.ts erzeugt). Nach einem frischen Clone fehlt sie sonst -
// index.html laedt sie aber fest.
const ziel = path.join(wurzel, 'ev-daten.js');
if (fs.existsSync(ziel)) process.exit(0);

console.log('ev-daten.js fehlt - wird aus ev-daten.ts erzeugt …');
const r = spawnSync(process.execPath, [path.join(__dirname, 'build-daten.js')], {
  cwd: wurzel,
  stdio: 'inherit',
});
process.exit(r.status || 0);
