// ============================================================
// Tests fuer die Versionsanzeige
// ============================================================
// Wichtig: Der Nutzer soll jederzeit sehen, welche Version laeuft.
// Ohne das testet er eine alte Kopie und wundert sich, warum eine
// neue Funktion fehlt - das ist mehrfach passiert.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');

// ---------- 1: die Versionsanzeige gibt es ----------

test('1: unter der Kopfzeile steht die Version', () => {
  const html = lies('index.html');
  assert.ok(/id="appVersion"/.test(html), 'es gibt das Feld appVersion');
  // Wichtig: Sie muss in der Kopfzeile stehen - nicht irgendwo
  // versteckt. Nur dort sieht man sie ohne Suchen.
  const kopf = html.slice(html.indexOf('class="brand"'), html.indexOf('class="top-actions"'));
  assert.ok(/id="appVersion"/.test(kopf), 'die Version steht in der Kopfzeile');
});

// ---------- 2: sie wird beim Start gefuellt ----------

test('2: die Version wird beim Start geholt', () => {
  const start = lies('js', 'start.js');
  assert.ok(/function startVersion/.test(start), 'es gibt die Funktion startVersion');
  assert.ok(/name:\s*'version'/.test(start), 'der Schritt laeuft beim Start');
  assert.ok(/appVersion/.test(start), 'sie schreibt in das Feld');
  assert.ok(/appInfo\(\)/.test(start), 'sie fragt die Version ab');
});

// ---------- 3: die Version ist die Programmversion ----------

test('3: die Version ist die des Programms, nicht die von Electron', () => {
  const protokoll = lies('electron', 'ipc', 'protokoll.js');
  // Wichtig: "app.getVersion()" liefert im Entwicklungsmodus die
  // Electron-Version (44.9.3). Das war verwirrend.
  assert.ok(/function echteVersion/.test(protokoll), 'es gibt die Hilfsfunktion');
  assert.ok(/package\.json/.test(protokoll), 'sie liest die package.json');
  assert.ok(/version: echteVersion\(\)/.test(protokoll),
    'der Handler benutzt die Hilfsfunktion');
});

// ---------- 4: die Aenderung ueberlebt den Neuaufbau ----------

test('4: die Aenderung steckt im ausgelieferten Modul', () => {
  // Wichtig: Der fruchere Neuaufbau (tools/ipc-module-bauen.js) ist
  // archiviert. Geprueft wird jetzt die Datei, die wirklich
  // ausgeliefert wird - sonst wuerde der Test nur noch ein altes
  // Skript im Archiv bewachen.
  const modul = lies('electron', 'ipc/protokoll.js');
  assert.ok(/echteVersion/.test(modul),
    'das IPC-Modul bringt die Hilfsfunktion mit');
});

// ---------- 5: die package.json hat die Version ----------

test('5: die package.json nennt die Version', () => {
  const p = JSON.parse(lies('package.json'));
  assert.ok(p.version, 'es gibt eine Version');
  assert.ok(/^\d+\.\d+\.\d+$/.test(p.version),
    'die Version sieht aus wie 1.1.0: ' + p.version);
});
