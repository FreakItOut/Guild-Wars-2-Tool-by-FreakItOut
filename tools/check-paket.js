// ============================================================
// Das gebaute Paket pruefen
// ============================================================
// Der Update-Fehler aus 1.1.2 waere hier sofort aufgefallen:
// electron-updater stand in devDependencies, wurde deshalb nicht in
// die app.asar gepackt - und jeder Update-Aufruf scheiterte still.
//
// Dieses Skript schaut in die app.asar (ohne die App zu starten) und
// prueft die Dateien, die zur Laufzeit gebraucht werden. Aufruf nach
// "npm run build:ci":
//
//   node tools/check-paket.js
const fs = require('fs');
const path = require('path');
const asar = require('@electron/asar');

const wurzel = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(wurzel, 'package.json'), 'utf8'));
const asarDatei = path.join(wurzel, 'dist', 'win-unpacked', 'resources', 'app.asar');

if (!fs.existsSync(asarDatei)) {
  console.error('FEHLER: ' + asarDatei + ' fehlt. Zuerst "npm run build:ci".');
  process.exit(1);
}

const dateien = asar.listPackage(asarDatei).map(p => p.replace(/\\/g, '/'));
const hat = (muster) => dateien.some(d => muster.test(d));

const fehler = [];
// Diese Dateien werden beim Start und im Betrieb geladen.
const PFLICHT = [
  [/\/electron\/main\.js$/, 'electron/main.js'],
  [/\/electron\/preload\.js$/, 'electron/preload.js'],
  [/\/electron\/update\.js$/, 'electron/update.js'],
  [/\/electron\/update-logik\.js$/, 'electron/update-logik.js'],
  [/\/electron\/ipc\.js$/, 'electron/ipc.js'],
  [/\/electron\/main\/mini\.js$/, 'electron/main/mini.js'],
  [/\/electron\/main\/mini\.html$/, 'electron/main/mini.html'],
  [/\/electron\/main\/mini-fenster\.js$/, 'electron/main/mini-fenster.js'],
  [/\/index\.html$/, 'index.html'],
  [/\/styles\.css$/, 'styles.css'],
  [/\/logo\.ico$/, 'logo.ico'],
  [/\/item-index\.json\.gz$/, 'item-index.json.gz'],
  [/\/lang\/de\.json$/, 'lang/de.json'],
  [/\/lang\/en\.json$/, 'lang/en.json'],
  [/\/js\/app\.js$/, 'js/app.js'],
  [/\/js\/tabbar\.js$/, 'js/tabbar.js'],
  [/\/js\/boot-theme\.js$/, 'js/boot-theme.js'],
  [/\/js\/settings\/sicherung\.js$/, 'js/settings/sicherung.js'],
];
for (const [muster, name] of PFLICHT) {
  if (!hat(muster)) fehler.push('fehlt im Paket: ' + name);
}

// Das Paket soll ohne node_modules auskommen. Wenn hier ploetzlich
// eine Bibliothek liegt, wurde die Regel "keine Laufzeit-
// Abhaengigkeiten" gebrochen - dann muss sie auch bewusst gepflegt
// werden (Lizenz, Groesse, Updates).
const moduleDateien = dateien.filter(d => /^\/node_modules\//.test(d));
if (moduleDateien.length) {
  fehler.push('das Paket enthaelt node_modules (' + moduleDateien.length + ' Dateien)');
}

// Die electron-updater-Falle: Wenn sie irgendwo erwartet wird, muss
// sie auch da sein. (Aktuell gibt es sie nicht - update.js nutzt die
// GitHub-API. Der Test bleibt als Waechter.)
const update = fs.readFileSync(path.join(wurzel, 'electron', 'update.js'), 'utf8');
if (/require\(['"]electron-updater['"]\)/.test(update) && !hat(/electron-updater/)) {
  fehler.push('update.js verlangt electron-updater, das Paket enthaelt es aber nicht');
}

if (fehler.length) {
  console.error('FEHLER im Paket:');
  for (const f of fehler) console.error('  - ' + f);
  process.exit(1);
}
console.log('Paket in Ordnung: ' + dateien.length + ' Dateien in app.asar, davon '
  + moduleDateien.length + ' in node_modules.');
console.log('Version: ' + pkg.version);
