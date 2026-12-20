// ============================================================
// Ausbau 1.3: Preisalarme (Stufen, Snooze, Verlauf)
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2neu-alerts-'));
process.env.PORTABLE_EXECUTABLE_DIR = tmp;
fs.writeFileSync(path.join(tmp, 'config.json'), JSON.stringify({ accounts: [], priceAlerts: [] }, null, 2), 'utf8');

const config = require('../electron/config.js');
const api = require('../electron/api.js');
const alerts = require('../electron/alerts.js');

let preisAntwort = [];
api.holeJson = async (url) => {
  if (/commerce\/prices/.test(String(url))) return preisAntwort;
  if (/items\?ids=/.test(String(url))) return [{ id: 1, name: 'Test-Item' }];
  throw new Error('unerwartet');
};

function setzeAlarme(liste) {
  const cfg = config.loadConfig();
  cfg.priceAlerts = liste;
  config.saveConfig(cfg);
}

test('neu-b-alerts: Stufen werden validiert und gespeichert', async () => {
  setzeAlarme([]);
  const r = await alerts.hinzufuegen({
    id: 101, name: 'Erz',
    stufen: [{ ziel: 100, richtung: 'below' }, { ziel: 250, richtung: 'above' }],
  });
  assert.strictEqual(r.ok, true);
  assert.ok(r.alarm);
  assert.strictEqual(r.alarm.ziel, 100);
  assert.strictEqual(r.alarm.richtung, 'below');
  assert.strictEqual(r.alarm.stufen.length, 2);
  assert.strictEqual(r.alarm.stufen[1].ziel, 250);
  assert.strictEqual(r.alarm.stufen[1].richtung, 'above');
  assert.strictEqual(r.alarm.stummBis, 0);
  assert.deepStrictEqual(r.alarm.verlauf, []);
  // Gespeichert in cfg.priceAlerts.
  const cfg = config.loadConfig();
  assert.strictEqual(cfg.priceAlerts.length, 1);
  assert.strictEqual(cfg.priceAlerts[0].stufen.length, 2);
  // Duplikat gleicher Artikel/Richtung/Ziel.
  const d = await alerts.hinzufuegen({ id: 101, name: 'Erz', ziel: 100, richtung: 'below' });
  assert.strictEqual(d.ok, false);
  assert.strictEqual(d.fehler, 'exists');
  // Anderes Ziel derselben Richtung ist erlaubt.
  const d2 = await alerts.hinzufuegen({ id: 101, name: 'Erz', ziel: 90, richtung: 'below' });
  assert.strictEqual(d2.ok, true);
});

test('neu-b-alerts: ungueltige Stufen werden abgelehnt', () => {
  assert.strictEqual(alerts.stufenAusDaten({ stufen: [] }).fehler, 'stufen');
  assert.strictEqual(alerts.stufenAusDaten({ stufen: new Array(6).fill({ ziel: 1, richtung: 'below' }) }).fehler, 'stufen');
  assert.strictEqual(alerts.stufenAusDaten({ stufen: [{ ziel: 0, richtung: 'below' }] }).fehler, 'ziel');
  assert.strictEqual(alerts.stufenAusDaten({ stufen: [{ ziel: 5, richtung: 'quer' }] }).fehler, 'richtung');
  assert.strictEqual(alerts.stufenAusDaten({ ziel: -3, richtung: 'below' }).fehler, 'ziel');
});

test('neu-b-alerts: alte Alarme (nur ziel/richtung) bleiben gueltig', () => {
  const a = alerts.normalisiereAlarm({ id: 5, name: 'Alt', ziel: 500, richtung: 'above', benachrichtigt: true });
  assert.strictEqual(a.stufen.length, 1);
  assert.strictEqual(a.stufen[0].ziel, 500);
  assert.strictEqual(a.stufen[0].richtung, 'above');
  assert.strictEqual(a.stufen[0].benachrichtigt, true);
  assert.strictEqual(a.ziel, 500);
  assert.strictEqual(a.richtung, 'above');
});

test('neu-b-alerts: Pruefung merkt Stufen, Verlauf und Fehlerfall', async () => {
  setzeAlarme([]);
  await alerts.hinzufuegen({
    id: 201, name: 'Holz',
    stufen: [{ ziel: 100, richtung: 'below' }, { ziel: 200, richtung: 'above' }],
  });
  preisAntwort = [{ id: 201, sells: { unit_price: 90 }, buys: { unit_price: 250 } }];
  const r = await alerts.pruefe();
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.treffer, 1);
  let a = alerts.liste().find(x => x.id === 201);
  assert.strictEqual(a.stufen[0].benachrichtigt, true);
  assert.strictEqual(a.stufen[1].benachrichtigt, true);
  assert.strictEqual(a.verlauf.length, 1);
  assert.strictEqual(a.verlauf[0].preis, 90);
  // Zweiter Lauf: Stufen bleiben benachrichtigt, Verlauf waechst.
  const r2 = await alerts.pruefe();
  assert.strictEqual(r2.ok, true);
  a = alerts.liste().find(x => x.id === 201);
  assert.strictEqual(a.verlauf.length, 2);
  // Preisabfrage schlaegt fehl -> Verlauf unveraendert.
  const vorher = JSON.stringify(a.verlauf);
  api.holeJson = async () => { throw new Error('Netz weg'); };
  const r3 = await alerts.pruefe();
  assert.strictEqual(r3.ok, false);
  assert.strictEqual(JSON.stringify(alerts.liste().find(x => x.id === 201).verlauf), vorher);
  // Mock wiederherstellen.
  api.holeJson = async (url) => (/commerce\/prices/.test(String(url)) ? preisAntwort : [{ id: 1, name: 'Test-Item' }]);
});

test('neu-b-alerts: Verlauf wird auf 1008 Eintraege begrenzt', async () => {
  const alt = Array.from({ length: 1008 }, (_, i) => ({ t: i + 1, preis: 50 + i }));
  setzeAlarme([{
    id: 301, name: 'Grenze', ziel: 10, richtung: 'below',
    stufen: [{ ziel: 10, richtung: 'below', benachrichtigt: true }],
    stummBis: 0, verlauf: alt,
  }]);
  preisAntwort = [{ id: 301, sells: { unit_price: 77 } }];
  await alerts.pruefe();
  const a = alerts.liste().find(x => x.id === 301);
  assert.strictEqual(a.verlauf.length, 1008);
  assert.strictEqual(a.verlauf[a.verlauf.length - 1].preis, 77);
  assert.strictEqual(a.verlauf[0].t, 2);
});

test('neu-b-alerts: Snooze unterdrueckt Meldung und setzt stummBis', async () => {
  setzeAlarme([]);
  await alerts.hinzufuegen({ id: 401, name: 'Snooze', ziel: 100, richtung: 'below' });
  const r = alerts.stumm(401, 2);
  assert.strictEqual(r.ok, true);
  assert.ok(r.alarm.stummBis > Date.now() + 1.9 * 3600 * 1000);
  assert.strictEqual(alerts.stumm(401, 0).ok, false);
  assert.strictEqual(alerts.stumm(401, 49).ok, false);
  preisAntwort = [{ id: 401, sells: { unit_price: 80 } }];
  await alerts.pruefe();
  const a = alerts.liste().find(x => x.id === 401);
  assert.strictEqual(a.stufen[0].benachrichtigt, false, 'waehrend Snooze nicht gemeldet');
});

test.after(() => {
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* egal */ }
});
