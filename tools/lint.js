// ============================================================
// Leichter Projekt-Linter
// ============================================================
// Absichtlich ohne ESLint-Abhaengigkeit: die App wird ohne
// node_modules ausgeliefert, und ein zusaetzliches Paket nur fuer
// den Build waere unnoetig. Geprueft werden die Dinge, die in
// diesem Projekt schon einmal kaputt waren:
//
//   - Syntaxfehler in jeder JavaScript-Datei
//   - doppelte IDs im HTML (falsch verschachtelte Dialoge)
//   - unsichere Electron-Schalter (nodeIntegration, contextIsolation)
//   - unverschluesselte API-Schluessel im Klartext
//   - fehlende Build-Dateien (item-index.json)
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const wurzel = path.join(__dirname, '..');
const fehler = [];
const warnungen = [];

function alleJs(ordner) {
  const out = [];
  let eintraege = [];
  try { eintraege = fs.readdirSync(ordner, { withFileTypes: true }); }
  catch (e) { return out; }
  for (const e of eintraege) {
    if (e.name === 'node_modules' || e.name === 'dist' || e.name === 'release') continue;
    const voll = path.join(ordner, e.name);
    if (e.isDirectory()) out.push(...alleJs(voll));
    else if (e.isFile() && e.name.endsWith('.js')) out.push(voll);
  }
  return out;
}

// 1. Syntax
const dateien = [
  ...alleJs(path.join(wurzel, 'electron')),
  ...alleJs(path.join(wurzel, 'js')),
  ...alleJs(path.join(wurzel, 'tools')),
];
for (const datei of dateien) {
  const r = spawnSync(process.execPath, ['--check', datei], { encoding: 'utf8' });
  if (r.status !== 0) {
    fehler.push(path.relative(wurzel, datei) + ': ' + (r.stderr || '').trim().split('\n')[0]);
  }
}

// 2. JSON-Dateien
for (const datei of ['package.json', 'tsconfig.json', 'lang/de.json', 'lang/en.json']) {
  try { JSON.parse(fs.readFileSync(path.join(wurzel, datei), 'utf8')); }
  catch (e) { fehler.push(datei + ': ungueltiges JSON (' + e.message + ')'); }
}

// 3. Doppelte IDs im HTML
try {
  const html = fs.readFileSync(path.join(wurzel, 'index.html'), 'utf8');
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  const gesehen = new Set();
  for (const id of ids) {
    if (gesehen.has(id)) fehler.push('index.html: doppelte ID "' + id + '"');
    gesehen.add(id);
  }
} catch (e) { fehler.push('index.html: ' + e.message); }

// 4. Unsichere Electron-Schalter
for (const datei of alleJs(path.join(wurzel, 'electron'))) {
  const text = fs.readFileSync(datei, 'utf8');
  const rel = path.relative(wurzel, datei);
  if (/nodeIntegration\s*:\s*true/.test(text)) fehler.push(rel + ': nodeIntegration ist aktiv');
  if (/contextIsolation\s*:\s*false/.test(text)) fehler.push(rel + ': contextIsolation ist aus');
  if (/webSecurity\s*:\s*false/.test(text)) fehler.push(rel + ': webSecurity ist aus');
  if (/allowRunningInsecureContent\s*:\s*true/.test(text)) fehler.push(rel + ': unsicherer Inhalt erlaubt');
  if (/apiKey\s*:\s*['"][A-Z0-9-]{20,}['"]/.test(text)) fehler.push(rel + ': API-Schluessel im Klartext');
}

// 4b. Leere catch-Bloecke
//
// Ein leerer Catch verschluckt den Fehler spurlos - genau die Art von
// Bug, die zu "nichts passiert" fuehrt. Ein ausgeschriebener Grund
// (etwa "/* egal */") bleibt erlaubt: dann ist die Entscheidung
// sichtbar und muss nicht jedes Mal neu getroffen werden.
// Geprueft wird nur die echte JS-Form mit Klammer um die Variable -
// "catch {}" in einem PowerShell-Text ist kein JavaScript.
for (const datei of dateien) {
  const rel = path.relative(wurzel, datei);
  // Werkzeuge und Tests duerfen kurze Wege gehen - geprueft wird der
  // ausgelieferte Code.
  if (rel.startsWith('tools' + path.sep)) continue;
  const text = fs.readFileSync(datei, 'utf8');
  const leer = text.match(/catch\s*\(\s*[A-Za-z_$][\w$]*\s*\)\s*\{\s*\}/g);
  if (leer) fehler.push(rel + ': leerer catch-Block (' + leer.length + ')');
}

// 5. Build-Dateien
try {
  const pkg = JSON.parse(fs.readFileSync(path.join(wurzel, 'package.json'), 'utf8'));
  // Wichtig: Die App benutzt die komprimierte Datei
  // (item-index.json.gz). Die unkomprimierte ist 4,5 MB und wuerde
  // die App um genau so viel aufblaehen.
  if (!Array.isArray(pkg.build.files) || !pkg.build.files.includes('item-index.json.gz')) {
    fehler.push('package.json: item-index.json.gz fehlt in build.files');
  }
  if (pkg.build.directories.output !== 'dist') {
    warnungen.push('package.json: Build-Ausgabe ist nicht "dist"');
  }
} catch (e) { fehler.push('package.json: ' + e.message); }

// Beide Index-Dateien muessen da sein: die komprimierte (wird
// benutzt) und die unkomprimierte (dient als Fallback, wenn die
// .gz-Datei beim Build kaputt geht).
if (!fs.existsSync(path.join(wurzel, 'item-index.json.gz'))) {
  fehler.push('item-index.json.gz fehlt (npm run build:items)');
}
if (!fs.existsSync(path.join(wurzel, 'item-index.json'))) {
  fehler.push('item-index.json fehlt (npm run build:items)');
}

if (warnungen.length) {
  for (const w of warnungen) console.warn('WARNUNG: ' + w);
}
if (fehler.length) {
  for (const f of fehler) console.error('FEHLER: ' + f);
  console.error('\nLint fehlgeschlagen: ' + fehler.length + ' Fehler.');
  process.exit(1);
}
console.log('Lint in Ordnung: ' + dateien.length + ' JavaScript-Dateien geprueft.');
