// ============================================================
// Ausbau 1.3 Runde 2: Absturz-Auto-Neustart (Backoff-Planer)
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const N = require('../electron/neustart.js');
const lies = (...teile) => fs.readFileSync(path.join(__dirname, '..', ...teile), 'utf8');

function timerUmgebung() {
  let naechste = 0;
  const timer = new Map();
  const geplant = [];
  const planer = N.erstelleNeustartPlaner({
    setTimeout: (fn, ms) => { naechste++; timer.set(naechste, { fn, ms }); return naechste; },
    clearTimeout: (id) => { timer.delete(id); },
    onNeustart: (id, versuch) => geplant.push([id, versuch]),
  });
  const laufen = (id) => {
    const t = timer.get(id);
    assert.ok(t, 'Timer fehlt: ' + id);
    timer.delete(id);
    t.fn();
  };
  return { planer, timer, geplant, laufen };
}

test('neu-b2-neustart: Backoff 10 s, dann 30 s, maximal 2 Versuche', () => {
  assert.deepStrictEqual(N.BACKOFF_MS, [10000, 30000]);
  assert.strictEqual(N.MAX_VERSUCHE, 2);
  assert.deepStrictEqual(N.backoffFuer(0), { versuch: 1, warteMs: 10000, max: 2 });
  assert.deepStrictEqual(N.backoffFuer(1), { versuch: 2, warteMs: 30000, max: 2 });
  assert.strictEqual(N.backoffFuer(2), null);
  assert.strictEqual(N.hinweisText(1, 10000), 'Neustart in 10 s, Versuch 1/2');
  assert.strictEqual(N.hinweisText(2, 30000), 'Neustart in 30 s, Versuch 2/2');

  const u = timerUmgebung();
  const p1 = u.planer.plane('a1');
  assert.deepStrictEqual(p1, { versuch: 1, warteMs: 10000, max: 2 });
  assert.strictEqual(u.timer.get(1).ms, 10000);
  assert.strictEqual(u.planer.istGeplant('a1'), true);
  u.laufen(1);
  assert.deepStrictEqual(u.geplant, [['a1', 1]]);
  const p2 = u.planer.plane('a1');
  assert.deepStrictEqual(p2, { versuch: 2, warteMs: 30000, max: 2 });
  assert.strictEqual(u.timer.get(2).ms, 30000);
  u.laufen(2);
  assert.deepStrictEqual(u.geplant, [['a1', 1], ['a1', 2]]);
  assert.strictEqual(u.planer.plane('a1'), null, 'kein dritter Versuch');
});

test('neu-b2-neustart: Zuruecksetzen, Abbrechen und unabhaengige Konten', () => {
  const u = timerUmgebung();
  const a = u.planer.plane('a1');
  const b = u.planer.plane('a2');
  assert.strictEqual(a.versuch, 1);
  assert.strictEqual(b.versuch, 1);
  assert.strictEqual(u.planer.stand('a1'), 1);
  // a1 abbrechen: Timer weg, kein Neustart; a2 bleibt geplant.
  assert.strictEqual(u.planer.abbrechen('a1'), true);
  assert.strictEqual(u.planer.istGeplant('a1'), false);
  assert.strictEqual(u.planer.istGeplant('a2'), true);
  u.laufen(2);
  assert.deepStrictEqual(u.geplant, [['a2', 1]]);
  // Zuruecksetzen setzt Zaehler auf 0 -> wieder 10 s.
  u.planer.zuruecksetzen('a2');
  assert.strictEqual(u.planer.stand('a2'), 0);
  const p = u.planer.plane('a2');
  assert.strictEqual(p.versuch, 1);
  assert.strictEqual(p.warteMs, 10000);
  // Beenden verhindert neue Timer.
  u.planer.beenden();
  assert.strictEqual(u.planer.istGeplant('a2'), false);
  assert.strictEqual(u.planer.plane('a2'), null);
});

test('neu-b2-neustart: Verdrahtung in launch/stop/start/login/main', () => {
  const stop = lies('electron', 'launch', 'stop.js');
  assert.match(stop, /rep\.crashed/);
  assert.match(stop, /exitInfo\.cancelled/);
  assert.match(stop, /cfg\.crashRestart === true/);
  assert.match(stop, /neustartPlaner\.plane\(accountId\)/);
  assert.match(stop, /benachrichtigeAbsturz\(accountId, rep\.exception \|\| '', hinweisNeustart\)/);
  const launch = lies('electron', 'launch.js');
  assert.match(launch, /erstelleNeustartPlaner/);
  assert.match(launch, /starteNachAbsturz/);
  assert.match(launch, /neustartPlaner\.abbrechen\(accountId\)/);
  assert.match(launch, /neustartPlaner\.beenden\(\)/);
  const start = lies('electron', 'launch', 'start.js');
  assert.match(start, /istGesperrt\(\)/);
  assert.match(start, /neustartPlaner\.zuruecksetzen\(accountId\)/);
  const login = lies('electron', 'launch', 'login.js');
  assert.match(login, /neustartPlaner\.zuruecksetzen\(accountId\)/);
  const wechsel = lies('electron', 'launch', 'wechsel.js');
  assert.match(wechsel, /neustartPlaner\.zuruecksetzenAll\(\)/);
  assert.match(wechsel, /neustartPlaner\.abbrechen\(accountId\)/);
  assert.match(lies('electron', 'main.js'), /alleRetriesAbbrechen\(\)/);
  assert.match(lies('electron', 'main', 'meldungen.js'), /function benachrichtigeAbsturz\(accountId, ausnahme, hinweis\)/);
});
