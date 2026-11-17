// ============================================================
// Vor dem Start: erzeugte Dateien bereitstellen
// ============================================================
// ev-daten.js ist aus dem Repository genommen (es wird aus
// ev-daten.ts erzeugt). Nach einem frischen Clone fehlt sie sonst -
// index.html laedt sie aber fest. Dieses Skript erzeugt sie nur, wenn
// sie fehlt; ein vorhandener Stand bleibt unangetastet.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const wurzel = path.join(__dirname, '..');
const ziel = path.join(wurzel, 'ev-daten.js');
if (fs.existsSync(ziel)) process.exit(0);

console.log('ev-daten.js fehlt - wird aus ev-daten.ts erzeugt …');
const r = spawnSync(process.execPath, [path.join(__dirname, 'build-daten.js')], {
  cwd: wurzel,
  stdio: 'inherit',
});
process.exit(r.status || 0);
