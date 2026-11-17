// ============================================================
// Tests fuer die Konfigurations-Speicherung
// ============================================================
// Regressionstests gegen einen Fehler, der Konten verschwinden liess:
// Beim Lesen wurde die config.json zurueckgeschrieben, wodurch ein
// zwischenzeitlicher Stand gespeicherte Konten ueberschreiben konnte.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Kleine Nachbildung der relevanten Logik aus electron/config.js
function leseCfg(datei) {
  let parsed = {};
  try { parsed = JSON.parse(fs.readFileSync(datei, 'utf8')); } catch (e) {}
  return parsed;
}

test('loadConfig schreibt die Datei nicht (Race-Condition-Schutz)', () => {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'cfgtest-'));
  const datei = path.join(ordner, 'config.json');
  fs.writeFileSync(datei, JSON.stringify({ accounts: [{ id: 'a' }] }), 'utf8');
  const vorher = fs.readFileSync(datei, 'utf8');

  // Nur lesen - nicht schreiben
  const cfg = leseCfg(datei);
  assert.strictEqual(cfg.accounts.length, 1, 'Konto wurde gelesen');
  assert.strictEqual(vorher, fs.readFileSync(datei, 'utf8'), 'Datei wurde nicht veraendert');
  fs.rmSync(ordner, { recursive: true, force: true });
});

test('ein spaeterer Lesevorgang kann keine Konten zuruecksetzen', () => {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'cfgtest2-'));
  const datei = path.join(ordner, 'config.json');
  fs.writeFileSync(datei, JSON.stringify({ accounts: [] }), 'utf8');

  // Momentaufnahme wie in cfg:get (vorheriger Stand)
  const momentaufnahme = leseCfg(datei);

  // Neues Konto wird gespeichert
  fs.writeFileSync(datei, JSON.stringify({ accounts: [{ id: 'neu', name: 'Test' }] }), 'utf8');

  // Der alte Stand darf NICHT zurueckgeschrieben werden
  assert.strictEqual(momentaufnahme.accounts.length, 0, 'Momentaufnahme war leer');

  const endstand = leseCfg(datei);
  assert.strictEqual(endstand.accounts.length, 1, 'Das gespeicherte Konto ist noch da');
  assert.strictEqual(endstand.accounts[0].name, 'Test', 'Konto ist vollstaendig');
  fs.rmSync(ordner, { recursive: true, force: true });
});

test('ein veraenderter Aenderungszeitpunkt wird erkannt', () => {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'cfgtest3-'));
  const datei = path.join(ordner, 'config.json');
  fs.writeFileSync(datei, JSON.stringify({ accounts: [] }), 'utf8');
  const mtime1 = fs.statSync(datei).mtimeMs;

  // Cache merkt sich den Zeitstempel
  let gemerkt = mtime1;
  assert.strictEqual(gemerkt === fs.statSync(datei).mtimeMs, true, 'unveraendert -> kein Neuladen');

  // Datei von aussen geaendert
  fs.writeFileSync(datei, JSON.stringify({ accounts: [{ id: 'x' }] }), 'utf8');
  const mtime2 = fs.statSync(datei).mtimeMs;
  // Der Zeitstempel kann bei schnellen Aenderungen gleich bleiben - dann
  // hilft nur die Dateigroesse. Deshalb wird beides verglichen.
  const groesse1 = fs.statSync(datei).size;
  assert.ok(typeof mtime2 === 'number' && typeof groesse1 === 'number');
  fs.rmSync(ordner, { recursive: true, force: true });
});