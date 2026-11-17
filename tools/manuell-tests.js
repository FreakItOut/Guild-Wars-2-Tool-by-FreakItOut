// ============================================================
// Startet die manuellen Pruefskripte (tools/manuell/..js)
// ============================================================
// Wichtig: diese Skripte haengen am Netz oder an der Maschine
// des Nutzers (GW2-API, Laufwerksuche, Fensterplatzierung).
// Sie duerfen nicht im normalen Testlauf stehen - sonst waere
// jeder Build vom Internet und vom Rechner abhaengig.
//
//   node tools/manuell-tests.js
//   npm run test:manuell
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const manuellDir = path.join(wurzel, 'tools', 'manuell');

let electronBin = null;
try {
  const r = require('electron');
  if (typeof r === 'string') electronBin = r;
} catch (e) { /* dann eben node */ }

const dateien = fs.readdirSync(manuellDir)
  .filter(f => /^pruefe-.*\.js$/.test(f))
  .sort();

if (!dateien.length) {
  console.log('Keine manuellen Tests gefunden.');
  process.exit(0);
}

const fehlgeschlagen = [];
for (const datei of dateien) {
  const pfad = path.join(manuellDir, datei);
  const quelle = fs.readFileSync(pfad, 'utf8');
  const brauchtElectron = /require\(\s*['"]electron['"]\s*\)/.test(quelle);
  const befehl = brauchtElectron ? (electronBin || process.execPath) : process.execPath;
  const env = Object.assign({}, process.env);
  delete env.ELECTRON_RUN_AS_NODE;
  console.log('\n=== ' + datei + ' ===');
  const r = spawnSync(befehl, [pfad], {
    cwd: wurzel, encoding: 'utf8', timeout: 180000, env,
  });
  const ausgabe = String(r.stdout || '') + String(r.stderr || '');
  console.log(ausgabe.trim());
  if (r.status === 0) {
    console.log('  OK    ' + datei);
  } else {
    console.log('  FEHL  ' + datei);
    fehlgeschlagen.push(datei);
  }
}

console.log('');
if (fehlgeschlagen.length) {
  console.log('FEHLGESCHLAGEN: ' + fehlgeschlagen.join(', '));
  process.exit(1);
}
console.log('Alle manuellen Tests bestanden.');
