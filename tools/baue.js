// ============================================================
// Das Programm bauen
// ============================================================
// Wichtig: Der electron-Befehl von electron-builder schlaegt in
// dieser Umgebung still fehl (er beendet sich ohne Meldung). Der
// Weg, der funktioniert, ist der Aufruf der Bibliothek direkt.
//
// Aufruf:  node tools/baue.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const wurzel = path.join(__dirname, '..');
const toolsOrdner = path.join(__dirname);

function lauf(befehl, argumente) {
  try {
    execFileSync(process.execPath, [path.join(toolsOrdner, befehl)].concat(argumente || []), {
      cwd: wurzel, stdio: 'inherit',
    });
  } catch (e) {
    console.error('FEHLER bei ' + befehl + ': ' + (e.stdout || e.message));
    process.exit(1);
  }
}

console.log('1. Die Dateien bauen (Sprache, Symbole, Artikel)...');
lauf('build-daten.js');
lauf('baue-symbole.js');

console.log('2. Die EXE bauen...');
// Wichtig: electron-builder als Bibliothek aufrufen. Der Befehl
// "electron-builder --win" beendet sich in dieser Umgebung ohne
// Meldung - der Build passiert dann nicht.
const builder = require(path.join(wurzel, 'node_modules', 'electron-builder'));
const pkg = require(path.join(wurzel, 'package.json'));

builder.build({
  win: ['portable', 'nsis', 'zip'],
  dir: false,
  config: pkg.build,
}).then(async (result) => {
  console.log('\nDer Build ist fertig.');
  console.log('Die Dateien liegen in: ' + path.join(wurzel, 'dist'));

  // Die Version merken - sie wird in die Datei geschrieben.
  const version = pkg.version;
  const namen = fs.readdirSync(path.join(wurzel, 'dist'))
    .filter(n => n.endsWith('.exe'))
    .filter(n => n.includes(version));
  for (const n of namen) {
    console.log('  ' + n);
  }

  // Die installierte Version aktualisieren.
  //
  // Wichtig: Sonst laeuft nach dem Build die alte installierte
  // Version weiter. Der Nutzer testet dann die alte - und wundert
  // sich, warum eine neue Funktion fehlt. Das ist mehrfach
  // passiert.
  console.log('\nDie installierte Version aktualisieren...');
  lauf('aktualisiere-installiert.js');
}).catch((e) => {
  console.error('FEHLER beim Build: ' + (e && e.message ? e.message : e));
  process.exit(1);
});
