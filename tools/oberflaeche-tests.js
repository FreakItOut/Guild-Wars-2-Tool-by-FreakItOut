// ============================================================
// Startet alle Oberflaechen-Tests (tools/pruefe-*..js)
// ============================================================
// Wichtig: diese Tests rufen die IPC-Handler wirklich auf - im
// Gegensatz zu den Tests in tools/test-*.js, die meist nur den
// Quelltext pruefen. Sie brauchen aber Electron (ein Fenster).
//
// Vorher liefen sie nur, wenn man sie von Hand startete - weder
// "npm test" noch "npm run check" noch der Build haben sie
// ausgefuehrt. Die sicherheitskritischen Wege (ipc.js, launch.js,
// quit.js, setup.js, tray.js) waren dadurch ungetestet.
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const toolsDir = path.join(wurzel, 'tools');

let electronBin = null;
try {
  electronBin = require('electron');
} catch (e) {
  console.error('Electron nicht gefunden - die Oberflaechen-Tests koennen nicht laufen.');
  process.exit(2);
}
if (typeof electronBin !== 'string') electronBin = null;

const dateien = fs.readdirSync(toolsDir)
  .filter(f => /^pruefe-.*\.js$/.test(f))
  .sort();

if (!dateien.length) {
  console.log('Keine Oberflaechen-Tests gefunden.');
  process.exit(0);
}

const fehlgeschlagen = [];
for (const datei of dateien) {
  const pfad = path.join(toolsDir, datei);
  const started = Date.now();
  // Wichtig: ELECTRON_RUN_AS_NODE darf NICHT gesetzt sein. Sonst
  // startet Electron als reiner Node-Prozess - "require('electron')"
  // liefert dann nur den Pfad und "app" gibt es nicht.
  const env = Object.assign({}, process.env);
  delete env.ELECTRON_RUN_AS_NODE;
  // Manche Pruefskripte pruefen nur die Quelltexte und brauchen KEIN
  // Electron. Mit Electron gestartet laufen sie endlos - Electron
  // bleibt nach dem Skript offen. Erkennbar sind sie daran, dass sie
  // "electron" nicht einbinden.
  const quelle = fs.readFileSync(pfad, 'utf8');
  const brauchtElectron = /require\(\s*['"]electron['"]\s*\)/.test(quelle);
  const befehl = brauchtElectron ? (electronBin || process.execPath) : process.execPath;
  // Die Oberflaechen-Tests brauchen keine GPU. Ohne diesen Schalter
  // kam es beim schnellen Nacheinander-Start vieler Fenster zu
  // "GPU state invalid" und einem abgerissenen Renderer.
  const argumente = brauchtElectron ? ['--disable-gpu', pfad] : [pfad];
  let r = null;
  // Einmal wiederholen: Einzelne Fenster brauchen unter Last mal
  // laenger (GPU/Webview-Start). Ein echter Fehler bleibt auch im
  // zweiten Lauf rot.
  for (let versuch = 1; versuch <= 2; versuch++) {
    r = spawnSync(befehl, argumente, {
      cwd: wurzel,
      encoding: 'utf8',
      timeout: 180000,
      env,
    });
    if (r.status === 0) break;
    if (versuch === 1) console.log('  ... Wiederholung nach Fehlschlag');
  }
  const dauer = Math.round((Date.now() - started) / 1000);
  const ausgabe = String(r.stdout || '') + String(r.stderr || '');
  if (r.status === 0) {
    console.log('  OK    ' + datei + '  (' + dauer + ' s)');
  } else {
    console.log('  FEHL  ' + datei + '  (' + dauer + ' s)');
    const zeilen = ausgabe.split(/\r?\n/).filter(l => /FEHL|Error|fehler/i.test(l));
    for (const z of zeilen.slice(0, 6)) console.log('          ' + z.trim());
    fehlgeschlagen.push(datei);
  }
}

console.log('');
if (fehlgeschlagen.length) {
  console.log('FEHLGESCHLAGEN: ' + fehlgeschlagen.join(', '));
  process.exit(1);
}
console.log('Alle ' + dateien.length + ' Oberflaechen-Tests bestanden.');
