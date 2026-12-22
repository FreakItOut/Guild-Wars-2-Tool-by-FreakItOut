// ============================================================
// Ausbau 1.4: Taegliche automatische Anmeldung
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const zeitplan = require('../electron/zeitplan.js');

const TAG1 = new Date(2026, 4, 10, 0, 4, 30);
const TAG1_SPAETER = new Date(2026, 4, 10, 0, 6, 0);

function basisConfig(extra) {
  return Object.assign({
    autoLoginEnabled: true,
    autoLoginTime: '00:05',
    autoLoginAccountId: 'a1',
    autoLoginLastDate: '',
    accounts: [{ id: 'a1', name: 'Alpha' }],
  }, extra || {});
}

function lauf(cfgStart, extra) {
  let cfg = cfgStart;
  const meldungen = [];
  const gestartet = [];
  const sauber = Object.assign({
    loadConfig: () => cfg,
    saveConfig: (c) => { cfg = c; },
    starteKonto: async (id) => { gestartet.push(id); },
    meldeDesktop: (titel, text) => { meldungen.push([titel, text]); },
  }, extra || {});
  return {
    deps: sauber,
    meldungen,
    gestartet,
    cfg: () => cfg,
    lauf: (jetzt) => zeitplan.pruefeJetzt(Object.assign({}, sauber, { jetzt })),
  };
}

test('neu-b4-zeitplan: parseZeit, naechsterLauf und zielHeute', () => {
  assert.deepStrictEqual(zeitplan.parseZeit('00:05'), { h: 0, mi: 5 });
  assert.deepStrictEqual(zeitplan.parseZeit(' 23:59 '), { h: 23, mi: 59 });
  assert.strictEqual(zeitplan.parseZeit('24:00'), null);
  assert.strictEqual(zeitplan.parseZeit('12:60'), null);
  assert.strictEqual(zeitplan.parseZeit('12'), null);
  assert.strictEqual(zeitplan.parseZeit(''), null);
  assert.strictEqual(zeitplan.parseZeit(null), null);

  const vor = zeitplan.naechsterLauf('00:05', TAG1);
  assert.strictEqual(vor.getFullYear(), 2026);
  assert.strictEqual(vor.getMonth(), 4);
  assert.strictEqual(vor.getDate(), 10);
  assert.strictEqual(vor.getHours(), 0);
  assert.strictEqual(vor.getMinutes(), 5);

  const nach = zeitplan.naechsterLauf('00:05', TAG1_SPAETER);
  assert.strictEqual(nach.getDate(), 11);
  assert.strictEqual(nach.getHours(), 0);
  assert.strictEqual(nach.getMinutes(), 5);
  // Genau zur Zielzeit ist der naechste Lauf morgen.
  assert.strictEqual(zeitplan.naechsterLauf('00:05', new Date(2026, 4, 10, 0, 5, 0)).getDate(), 11);
  assert.strictEqual(zeitplan.naechsterLauf('kaputt', TAG1), null);

  const ziel = zeitplan.zielHeute('00:05', TAG1);
  assert.strictEqual(ziel.getDate(), 10);
  assert.strictEqual(ziel.getHours(), 0);
  assert.strictEqual(ziel.getMinutes(), 5);
  assert.strictEqual(ziel.getSeconds(), 0);
  assert.strictEqual(zeitplan.zielHeute('kaputt', TAG1), null);
  assert.strictEqual(zeitplan.lokalesDatum(TAG1), '2026-05-10');
});

test('neu-b4-zeitplan: status liefert nächste Zeit nur wenn aktiv', () => {
  const aus = zeitplan.status({ autoLoginEnabled: false, autoLoginTime: '06:30', autoLoginAccountId: 'a1' }, TAG1);
  assert.match(aus.time, /^0?6:30$/);
  assert.strictEqual(aus.enabled, false);
  assert.strictEqual(aus.naechsteMs, null);
  assert.strictEqual(aus.accountId, 'a1');

  const an = zeitplan.status({ autoLoginEnabled: true, autoLoginTime: '06:30', autoLoginAccountId: 'a1' }, TAG1);
  assert.strictEqual(an.enabled, true);
  assert.strictEqual(an.time, '06:30');
  assert.strictEqual(an.naechsteMs, new Date(2026, 4, 10, 6, 30).getTime());
  const spaet = zeitplan.status({ autoLoginEnabled: true, autoLoginTime: '00:05' }, TAG1_SPAETER);
  assert.strictEqual(spaet.naechsteMs, new Date(2026, 4, 11, 0, 5).getTime());
  const standard = zeitplan.status({}, TAG1);
  assert.strictEqual(standard.enabled, false);
  assert.strictEqual(standard.time, '00:05');
  assert.strictEqual(standard.accountId, '');
  assert.strictEqual(zeitplan.status({ autoLoginEnabled: true, autoLoginTime: 'kaputt' }, TAG1).naechsteMs, null);
});

test('neu-b4-zeitplan: ueberspringt aus, zu frueh, fehlendes Konto, gesperrt und laufend', async () => {
  {
    const t = lauf(basisConfig({ autoLoginEnabled: false }));
    const r = await t.lauf(TAG1_SPAETER);
    assert.strictEqual(r.uebersprungen, true);
    assert.strictEqual(r.grund, 'aus');
    assert.strictEqual(t.gestartet.length, 0);
  }
  {
    const t = lauf(basisConfig({ autoLoginTime: 'kaputt' }));
    const r = await t.lauf(TAG1_SPAETER);
    assert.strictEqual(r.grund, 'zeit-ungueltig');
  }
  {
    const t = lauf(basisConfig());
    const r = await t.lauf(TAG1);
    assert.strictEqual(r.uebersprungen, true);
    assert.strictEqual(r.grund, 'zu-frueh');
    assert.strictEqual(t.cfg().autoLoginLastDate, '');
    assert.strictEqual(t.gestartet.length, 0);
  }
  {
    const t = lauf(basisConfig({ autoLoginAccountId: 'unbekannt' }));
    const r = await t.lauf(TAG1_SPAETER);
    assert.strictEqual(r.grund, 'kein-konto');
    assert.strictEqual(t.gestartet.length, 0);
  }
  {
    const t = lauf(basisConfig({ accounts: [{ id: 'a1', name: 'Alpha', deletedAt: '2026-01-01' }] }));
    const r = await t.lauf(TAG1_SPAETER);
    assert.strictEqual(r.grund, 'kein-konto');
    assert.strictEqual(t.gestartet.length, 0);
  }
  {
    const t = lauf(basisConfig(), { istGesperrt: () => true });
    const r = await t.lauf(TAG1_SPAETER);
    assert.strictEqual(r.grund, 'gesperrt');
    assert.strictEqual(t.cfg().autoLoginLastDate, '', 'gesperrt merkt sich den Tag nicht');
    assert.strictEqual(t.gestartet.length, 0);
  }
  {
    const t = lauf(basisConfig(), { istLaeuft: () => true });
    const r = await t.lauf(TAG1_SPAETER);
    assert.strictEqual(r.grund, 'laeuft');
    assert.strictEqual(t.cfg().autoLoginLastDate, '');
    assert.strictEqual(t.gestartet.length, 0);
  }
});

test('neu-b4-zeitplan: startet hoechstens einmal pro Tag und meldet es', async () => {
  const t = lauf(basisConfig());
  const r1 = await t.lauf(TAG1_SPAETER);
  assert.strictEqual(r1.ok, true);
  assert.strictEqual(r1.gestartet, true);
  assert.strictEqual(r1.accountId, 'a1');
  assert.strictEqual(r1.name, 'Alpha');
  assert.deepStrictEqual(t.gestartet, ['a1']);
  assert.strictEqual(t.cfg().autoLoginLastDate, '2026-05-10');
  assert.strictEqual(t.meldungen.length, 1);
  assert.match(t.meldungen[0][0], /Automatische Anmeldung/);
  assert.match(t.meldungen[0][1], /Alpha/);

  // Gleicher Tag: nicht noch einmal.
  const r2 = await t.lauf(new Date(2026, 4, 10, 23, 59, 0));
  assert.strictEqual(r2.uebersprungen, true);
  assert.strictEqual(r2.grund, 'heute-schon');
  assert.deepStrictEqual(t.gestartet, ['a1']);

  // Naechster Tag: wieder einmal.
  const r3 = await t.lauf(new Date(2026, 4, 11, 0, 5, 0));
  assert.strictEqual(r3.gestartet, true);
  assert.strictEqual(t.cfg().autoLoginLastDate, '2026-05-11');
  assert.deepStrictEqual(t.gestartet, ['a1', 'a1']);
});

test('neu-b4-zeitplan: Startfehler wird gemeldet und blockiert den Tag nicht dauerhaft', async () => {
  let versuche = 0;
  const t = lauf(basisConfig(), {
    starteKonto: async () => { versuche++; throw new Error('kaputt'); },
  });
  const r = await t.lauf(TAG1_SPAETER);
  assert.strictEqual(r.ok, false);
  assert.match(r.fehler, /kaputt/);
  assert.strictEqual(versuche, 1);
  assert.strictEqual(t.gestartet.length, 0);
  // Merker bleibt gesetzt (kein Endlos-Startversuch im 30-s-Takt).
  const r2 = await t.lauf(TAG1_SPAETER);
  assert.strictEqual(r2.grund, 'heute-schon');
});

test('neu-b4-zeitplan: Scheduler startet und stoppt sauber', () => {
  const z = zeitplan.starteZeitplan({ intervallMs: 60000, loadConfig: () => basisConfig({ autoLoginEnabled: false }) });
  assert.strictEqual(typeof z.stop, 'function');
  assert.strictEqual(typeof z.pruefen, 'function');
  zeitplan.stoppeZeitplan();
  zeitplan.stoppeZeitplan();
});

test('neu-b4-zeitplan: Verdrahtung in Main, IPC und Preload', () => {
  const lies = (...teile) => fs.readFileSync(path.join(__dirname, '..', ...teile), 'utf8');
  const main = lies('electron', 'main.js');
  assert.match(main, /require\('\.\/zeitplan'\)\.starteZeitplan/);
  assert.match(main, /require\('\.\/zeitplan'\)\.stoppeZeitplan/);
  const ipc = lies('electron', 'ipc', 'system.js');
  assert.match(ipc, /ipcMain\.handle\('schedule:status'/);
  const preload = lies('electron', 'preload.js');
  assert.match(preload, /scheduleStatus: \(\) => ipcRenderer\.invoke\('schedule:status'\)/);
  assert.match(lies('electron', 'config', 'pfade.js'), /autoLoginEnabled: false/);
  assert.match(lies('electron', 'config', 'pfade.js'), /autoLoginTime: '00:05'/);
});
