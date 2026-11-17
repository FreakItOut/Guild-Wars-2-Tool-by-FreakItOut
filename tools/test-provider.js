// ============================================================
// Tests fuer den Anmeldeanbieter pro Konto
// ============================================================
// Der Hauptprozess kann den Anbieter schon lange pro Konto
// beruecksichtigen ("acc.provider || cfg.provider"). In der
// Oberflaeche gab es dafuer aber kein Feld - weder im Konto-Dialog
// noch im Einrichtungsassistenten.
//
// Folge: ein Portal-Konto und ein Steam-Konto konnten nicht
// nebeneinander existieren. Das zweite startete mit dem falschen
// -provider, und die Anmeldung schlug fehl.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ladeSprache, ladeCore, ladeIpc, ladeMain } = require('./sprach-test-helfer');
const { ladeLaunch } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const de = ladeSprache('de');
const en = ladeSprache('en');

// ---------- der Konto-Dialog ----------

test('der Konto-Dialog bietet den Anmeldeanbieter an', () => {
  const html = lies('index.html');
  assert.ok(/id="accProvider"/.test(html), 'die Auswahl gibt es');
  for (const wert of ['Portal', 'Steam', 'Epic']) {
    assert.ok(html.includes('value="' + wert + '"'), 'der Wert fehlt: ' + wert);
  }
  const acc = lies('js', 'accounts.js');
  // Beim Oeffnen wird der Wert des Kontos uebernommen.
  assert.ok(/getElementById\('accProvider'\)\.value = acc\.provider/.test(acc),
    'der Wert des Kontos wird uebernommen');
  // Und beim Speichern mitgeschickt.
  assert.ok(/notes,[^}]*provider/.test(acc),
    'der Provider wird mitgeschickt');
});

// ---------- der Einrichtungsassistent ----------

test('der Assistent bietet den Anmeldeanbieter an', () => {
  const html = lies('index.html');
  assert.ok(/id="setupProvider"/.test(html), 'die Auswahl gibt es');
  const setup = lies('js', 'setup.js');
  assert.ok(/getElementById\('setupProvider'\)/.test(setup),
    'der Wert wird gelesen');
  assert.ok(/anbieter\.value = k\.provider/.test(setup),
    'und vom gewaehlten Konto uebernommen');
  assert.ok(/id: kontoId, name, profileFile: profil, email, provider/.test(setup),
    'und beim Speichern mitgeschickt');
  // Die Zusammenfassung nennt ihn.
  assert.ok(/t\('acc\.providerLabel'\), anbieter/.test(setup),
    'die Zusammenfassung nennt den Anbieter');
});

// ---------- der Hauptprozess ----------

test('der Hauptprozess benutzt den Anbieter des Kontos', () => {
  const lau = ladeLaunch();
  assert.ok(/acc\.provider \|\| cfg\.provider/.test(lau),
    'der Wert des Kontos hat Vorrang vor dem globalen');
});

test('ein unbekannter Anbieter wird nicht uebernommen', () => {
  const ipc = ladeIpc();
  assert.ok(/'Portal', 'Steam', 'Epic', ''/.test(ipc),
    'nur bekannte Werte werden gespeichert');
});

// ---------- Export und Import ----------

test('der Export nimmt den Anbieter mit', () => {
  const main = ladeMain() + ladeIpc();
  const m = /acc:export[\s\S]{0,1200}?provider: a\.provider/.exec(main);
  assert.ok(m, 'der Export enthaelt den Anbieter');
});

test('der Import uebernimmt den Anbieter', () => {
  const main = ladeMain() + ladeIpc();
  assert.ok(/provider: \['Portal', 'Steam', 'Epic'\]/.test(main),
    'der Import uebernimmt einen bekannten Anbieter');
});

// ---------- die Texte ----------

test('die Texte gibt es in beiden Sprachen', () => {
  for (const k of ['acc.providerLabel', 'acc.providerHint', 'acc.providerShort']) {
    assert.ok(de[k], 'DE fehlt: ' + k);
    assert.ok(en[k], 'EN fehlt: ' + k);
  }
});

// ---------- die Konto-Karte ----------

test('die Konto-Karte zeigt den Anbieter', () => {
  const core = ladeCore();
  assert.ok(/t\('acc\.providerShort'\)/.test(core),
    'der Anbieter steht auf der Karte');
  // Und die Karte wird auch neu gebaut, wenn er sich aendert.
  const sig = core.slice(core.indexOf('function signatur('), core.indexOf('function htmlKarte('));
  assert.ok(/acc\.provider/.test(sig), 'der Anbieter steht in der Signatur');
});
