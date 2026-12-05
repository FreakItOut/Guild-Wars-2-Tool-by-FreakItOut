// ============================================================
// Die installierte Version aktualisieren
// ============================================================
// Wichtig: Nach einem Build laeuft die alte installierte Version
// weiter. Der Nutzer testet dann die alte - und wundert sich, warum
// eine neue Funktion fehlt.
//
// Dieses Skript legt den aktuellen Build in den Installationsordner.
// Die Nutzerdaten (config.json, Profile, Protokolle) bleiben
// unberuehrt.
//
// Aufruf:  node tools/aktualisiere-installiert.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const wurzel = path.join(__dirname, '..');
// Die installierte Kopie liegt bei diesem Projekt unter Documents.
const ziel = path.join(os.homedir(), 'Documents', 'Guild Wars 2 Tool by FreakItOut',
  'guild-wars-2-tool-by-freakitout');
const quelle = path.join(wurzel, 'dist', 'win-unpacked');

if (!fs.existsSync(ziel)) {
  console.log('Keine installierte Version gefunden - nichts zu tun.');
  console.log('Ordner: ' + ziel);
  process.exit(0);
}
if (!fs.existsSync(quelle)) {
  console.error('FEHLT: ' + quelle);
  console.error('Bitte zuerst node tools/baue.js laufen lassen.');
  process.exit(1);
}

// Die Nutzerdaten, die NICHT angefasst werden duerfen.
const NUTZERDATEN = [
  'config.json', 'config.json.bak', 'eventplan.json', 'theme.json',
  'sicherung', 'Local - Main.dat', 'Local - Main.dat.bak',
  'automationsprotokoll-2026-10-25.txt', 'rendererfehler.log',
  'Local Storage', 'Session Storage', 'Network', 'Partitions',
  'Preferences', 'Local State', 'GPUPersistentCache', 'GrShaderCache',
  'ShaderCache', 'Shared Dictionary', 'DIPS', 'DIPS-wal',
  'declarative_performance_observer.db', 'declarative_performance_observer.db-journal',
  'bloshim', 'blish-profil.xml', 'downloads',
];

console.log('Aktualisiere: ' + ziel);

// 1: Der Hauptprozess darf nicht laufen.
const anzahl = execFileSync('powershell', ['-NoProfile', '-Command',
  "(Get-Process -Name 'Guild Wars 2 Tool by FreakItOut*' -ErrorAction SilentlyContinue | Measure-Object).Count"],
  { encoding: 'utf8' }).trim();
if (Number(anzahl) > 0) {
  // Wichtig: Das Programm laeuft noch. Das ist kein Fehler - der
  // Nutzer hat es vielleicht offen. Die Aktualisierung wird dann
  // uebersprungen und der Nutzer wird darauf hingewiesen.
  console.log('  uebersprungen: das Programm laeuft noch.');
  console.log('  Zum Aktualisieren: das Fenster schliessen und neu bauen.');
  process.exit(0);
}

// 2: Die Programmdateien kopieren.
//
// Wichtig: Nur die Dateien, die zum Programm gehoeren. Die
// Nutzerdaten bleiben unberuehrt - sonst waeren die Konten weg.
let kopiert = 0;
for (const name of fs.readdirSync(quelle)) {
  if (NUTZERDATEN.includes(name)) continue;
  const von = path.join(quelle, name);
  const nach = path.join(ziel, name);
  const st = fs.statSync(von);
  if (st.isDirectory()) {
    kopiereOrdner(von, nach);
  } else {
    fs.copyFileSync(von, nach);
    kopiert++;
  }
}

// 3: Die Version melden.
const pkg = JSON.parse(fs.readFileSync(path.join(wurzel, 'package.json'), 'utf8'));
console.log('  ' + kopiert + ' Dateien kopiert');
console.log('  Version: ' + pkg.version);

function kopiereOrdner(von, nach) {
  fs.mkdirSync(nach, { recursive: true });
  for (const name of fs.readdirSync(von)) {
    if (NUTZERDATEN.includes(name)) continue;
    const a = path.join(von, name);
    const b = path.join(nach, name);
    if (fs.statSync(a).isDirectory()) {
      kopiereOrdner(a, b);
    } else {
      fs.copyFileSync(a, b);
      kopiert++;
    }
  }
}

console.log('Fertig. Die Nutzerdaten wurden nicht angefasst.');
