// ============================================================
// Ausbau 1.3 Runde 2: Preisalarme - Verlauf 1008 und Wiedervorwarnung
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2b2alerts-'));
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
function alarm(id) {
  return alerts.liste().find(x => x.id === id);
}

test('neu-b2-alerts: Verlauf haelt 1008 kompakte Eintraege', () => {
  const viele = Array.from({ length: 1100 }, (_, i) => ({ t: i + 1, preis: 100 + i, extra: 'x' }));
  const a = alerts.normalisiereAlarm({ id: 1, ziel: 10, richtung: 'below', verlauf: viele });
  assert.strictEqual(a.verlauf.length, 1008);
  assert.strictEqual(a.verlauf[0].t, 93);
  assert.deepStrictEqual(Object.keys(a.verlauf[0]).sort(), ['preis', 't']);
});

test('neu-b2-alerts: Wiedervorwarnung braucht Ruecklauf um alertRearmPercent', async () => {
  const cfg = config.loadConfig();
  cfg.alertRearmPercent = 1;
  cfg.notifyEnabled = true;
  cfg.quietHoursEnabled = false;
  cfg.priceAlerts = [];
  config.saveConfig(cfg);
  setzeAlarme([{
    id: 501, name: 'Erz',
    ziel: 100, richtung: 'below', benachrichtigt: false,
    stufen: [
      { ziel: 100, richtung: 'below', benachrichtigt: false },
      { ziel: 200, richtung: 'above', benachrichtigt: false },
    ],
    stummBis: 0, verlauf: [],
  }]);

  // Treffer: unten 90 <= 100, oben 210 >= 200.
  preisAntwort = [{ id: 501, sells: { unit_price: 90 }, buys: { unit_price: 210 } }];
  await alerts.pruefe();
  let a = alarm(501);
  assert.strictEqual(a.stufen[0].benachrichtigt, true);
  assert.strictEqual(a.stufen[1].benachrichtigt, true);

  // Leicht zurueckgelaufen, aber unter der Wiedervorwarn-Schwelle:
  // unten 100.5 < 100*1.01=101; oben 199 > 200*0.99=198.
  preisAntwort = [{ id: 501, sells: { unit_price: 100.5 }, buys: { unit_price: 199 } }];
  await alerts.pruefe();
  a = alarm(501);
  assert.strictEqual(a.stufen[0].benachrichtigt, true, 'unten noch nicht wieder scharf');
  assert.strictEqual(a.stufen[1].benachrichtigt, true, 'oben noch nicht wieder scharf');

  // Unten deutlich zurueckgelaufen (>= 101), oben noch nicht (199 > 198).
  preisAntwort = [{ id: 501, sells: { unit_price: 101 }, buys: { unit_price: 199 } }];
  await alerts.pruefe();
  a = alarm(501);
  assert.strictEqual(a.stufen[0].benachrichtigt, false, 'unten wieder scharf');
  assert.strictEqual(a.stufen[1].benachrichtigt, true, 'oben unabhaengig noch gesperrt');

  // Oben deutlich gefallen (<= 198) -> auch wieder scharf.
  preisAntwort = [{ id: 501, sells: { unit_price: 110 }, buys: { unit_price: 198 } }];
  await alerts.pruefe();
  a = alarm(501);
  assert.strictEqual(a.stufen[0].benachrichtigt, false);
  assert.strictEqual(a.stufen[1].benachrichtigt, false);
  // Beim erneuten Erreichen der Schwelle melden beide wieder.
  preisAntwort = [{ id: 501, sells: { unit_price: 95 }, buys: { unit_price: 205 } }];
  await alerts.pruefe();
  a = alarm(501);
  assert.strictEqual(a.stufen[0].benachrichtigt, true);
  assert.strictEqual(a.stufen[1].benachrichtigt, true);
});

test('neu-b2-alerts: alertRearmPercent 0 schaltet sofort wieder scharf', async () => {
  const cfg = config.loadConfig();
  cfg.alertRearmPercent = 0;
  cfg.notifyEnabled = true;
  cfg.quietHoursEnabled = false;
  cfg.priceAlerts = [];
  config.saveConfig(cfg);
  setzeAlarme([{
    id: 601, name: 'Holz',
    ziel: 100, richtung: 'below', benachrichtigt: true,
    stufen: [{ ziel: 100, richtung: 'below', benachrichtigt: true }],
    stummBis: 0, verlauf: [],
  }]);
  preisAntwort = [{ id: 601, sells: { unit_price: 100.5 } }];
  await alerts.pruefe();
  assert.strictEqual(alarm(601).stufen[0].benachrichtigt, false);
});

test('neu-b2-alerts: Discord-Weiterleitung der Preisalarme bleibt erhalten', () => {
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'electron', 'alerts.js'), 'utf8');
  assert.ok(/discord'\)\.sendeWennAktiv/.test(quelle));
  const defaults = config.DEFAULT_CONFIG;
  assert.strictEqual(defaults.alertRearmPercent, 1);
});

test.after(() => {
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* egal */ }
});
