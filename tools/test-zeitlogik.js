// ============================================================
// Tests fuer die Zeitlogik des Eventtimers
// ============================================================
// Ausgefuehrt mit:  node --test "tools/test-*.js"
// oder ueber:      npm test
//
// Die Funktionen werden IMPORTIERT, nicht kopiert. Aendert sich die
// Logik in js/eventtimer-logik.js, schlaegt der Test sofort fehl.
const test = require('node:test');
const assert = require('node:assert');
const {
  naechsterSpawn,
  laeuftGerade,
  naechsterTagesReset,
  naechsterWoechentlicherReset,
  sortiereErweiterungen,
} = require('../js/eventtimer-logik.js');

test('naechsterSpawn: findet den naechsten Spawn', () => {
  // Zyklus 120, Offset 105 -> Spawns bei :45, :07, :29 ... UTC
  // (105, 225, 345, 465, 585, 705 Minuten nach Mitternacht)
  const jetzt = new Date(Date.UTC(2026, 9, 20, 10, 0, 0));
  const ev = { cycle: 120, offset: 105, dauer: 15 };
  const spawn = naechsterSpawn(ev, jetzt);
  assert.ok(spawn > jetzt, 'Spawn liegt in der Zukunft');
  const min = (spawn.getTime() - Date.UTC(2026, 9, 20, 10, 0, 0)) / 60000;
  // Letzter Spawn war 585 (09:45), der naechste ist 705 (11:45) -> 105 Minuten
  assert.strictEqual(min, 105, 'Spawn ist 105 Minuten nach 10:00 UTC (11:45)');
  assert.strictEqual(spawn.getUTCHours(), 11, 'Spawn ist um 11:45 UTC');
  assert.strictEqual(spawn.getUTCMinutes(), 45, 'Spawn ist um 11:45 UTC');
});

test('naechsterSpawn: kein Ereignis ohne Zyklus', () => {
  assert.strictEqual(naechsterSpawn({ cycle: null, offset: null, dauer: 15 }), null);
  assert.strictEqual(naechsterSpawn({ cycle: 120, offset: null, dauer: 15 }), null);
  assert.strictEqual(naechsterSpawn(null), null);
});

test('naechsterSpawn: der Offset liegt immer im Zyklus', () => {
  for (const stunde of [0, 3, 7, 12, 18, 23]) {
    const jetzt = new Date(Date.UTC(2026, 9, 20, stunde, 30, 0));
    const spawn = naechsterSpawn({ cycle: 180, offset: 60, dauer: 15 }, jetzt);
    const seitMitternacht = (spawn.getTime() - Date.UTC(2026, 9, 20)) / 60000;
    assert.strictEqual(((seitMitternacht - 60) % 180 + 180) % 180, 0,
      'Spawn liegt auf dem Raster (Stunde ' + stunde + ')');
  }
});

test('laeuftGerade: erkennt ein laufendes Ereignis', () => {
  const ev = { cycle: 120, offset: 105, dauer: 15 };
  // Der Spawn um 09:45 laeuft bis 10:00 (Dauer 15 min)
  const waehrend = new Date(Date.UTC(2026, 9, 20, 9, 50, 0));
  assert.strictEqual(laeuftGerade(ev, waehrend), true, 'laeuft 5 min nach Spawn');
  // 20 Minuten nach dem Spawn ist es vorbei
  const danach = new Date(Date.UTC(2026, 9, 20, 10, 20, 0));
  assert.strictEqual(laeuftGerade(ev, danach), false, 'ist nach 20 min vorbei');
});

test('laeuftGerade: laeuft nie ohne Dauer', () => {
  const jetzt = new Date(Date.UTC(2026, 9, 20, 9, 50, 0));
  assert.strictEqual(laeuftGerade({ cycle: 120, offset: 105, dauer: null }, jetzt), false);
});

test('naechsterTagesReset: immer 00:00 UTC', () => {
  for (const stunde of [0, 1, 6, 12, 18, 23]) {
    const jetzt = new Date(Date.UTC(2026, 9, 20, stunde, 30, 0));
    const reset = naechsterTagesReset(jetzt);
    assert.strictEqual(reset.getUTCHours(), 0, 'Stunde ist 0 (UTC)');
    assert.strictEqual(reset.getUTCMinutes(), 0, 'Minute ist 0');
    assert.ok(reset > jetzt, 'Reset liegt in der Zukunft');
    assert.ok(reset - jetzt <= 24 * 3600000, 'Reset liegt innerhalb von 24 Stunden');
  }
});

test('naechsterWoechentlicherReset: immer Montag 07:30 UTC', () => {
  for (let tag = 0; tag < 7; tag++) {
    const jetzt = new Date(Date.UTC(2026, 9, 18 + tag, 12, 0, 0)); // 18.10. = Sonntag
    const reset = naechsterWoechentlicherReset(jetzt);
    assert.strictEqual(reset.getUTCDay(), 1, 'Reset ist ein Montag');
    assert.strictEqual(reset.getUTCHours(), 7, 'Stunde ist 7 (UTC)');
    assert.strictEqual(reset.getUTCMinutes(), 30, 'Minute ist 30');
    assert.ok(reset > jetzt, 'Reset liegt in der Zukunft');
    assert.ok(reset - jetzt <= 7 * 24 * 3600000, 'Reset liegt innerhalb einer Woche');
  }
});

test('naechsterWoechentlicherReset: Montag 07:30 liegt in der Vergangenheit -> eine Woche spaeter', () => {
  // Montag, 08:00 UTC - der Reset 07:30 ist schon vorbei
  const jetzt = new Date(Date.UTC(2026, 9, 19, 8, 0, 0));
  const reset = naechsterWoechentlicherReset(jetzt);
  assert.strictEqual(reset.getUTCDay(), 1, 'weiterhin ein Montag');
  assert.strictEqual(reset.getUTCDate(), 26, 'eine Woche spaeter (26.10.)');
});

test('sortiereErweiterungen: nach Erscheinung, nicht alphabetisch', () => {
  const sortiert = ['Visions of Eternity', 'Core', 'Path of Fire', 'Icebrood Saga']
    .sort(sortiereErweiterungen);
  assert.deepStrictEqual(sortiert, ['Core', 'Path of Fire', 'Icebrood Saga', 'Visions of Eternity']);
});

test('sortiereErweiterungen: unbekannte Erweiterungen kommen nach unten', () => {
  const sortiert = ['—', 'Core', 'End of Dragons'].sort(sortiereErweiterungen);
  assert.deepStrictEqual(sortiert, ['Core', 'End of Dragons', '—']);
});

test('sortiereErweiterungen: stabil bei zwei unbekannten Erweiterungen', () => {
  const sortiert = ['Zebra', 'Affe'].sort(sortiereErweiterungen);
  assert.deepStrictEqual(sortiert, ['Affe', 'Zebra'], 'alphabetisch untereinander');
});