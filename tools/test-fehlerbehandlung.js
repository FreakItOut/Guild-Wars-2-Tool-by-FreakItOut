// ============================================================
// Tests fuer die Fehlerbehandlung im Renderer
// ============================================================
// logError schreibt in den localStorage. Ist der Speicher voll oder
// der Eintrag unlesbar, scheitert das Schreiben - logError darf sich
// dann nicht noch einmal aufrufen, sonst bricht der Renderer mit
// "Maximum call stack size exceeded" ab.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ladeCore } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
// Wichtig: die Zeilenenden normalisieren. Sonst findet der Test den
// Block nicht, sobald die Datei mit CRLF gespeichert wurde.
const core = ladeCore().replace(/\r\n/g, '\n');

test('logError ruft sich nicht selbst auf', () => {
  // Im catch-Block darf kein erneuter Aufruf von logError stehen.
  const start = core.indexOf('function logError(');
  const ende = core.indexOf('\n}\n', start) + 3;
  const block = core.slice(start, ende);
  assert.ok(!/catch \(e\) \{[^}]*logError\(/.test(block),
    'im catch-Block wird logError nicht noch einmal aufgerufen');
  assert.ok(/_logErrorTiefe/.test(block),
    'eine Tiefe zaehlt die Aufrufe');
});

test('der Farm-Tracker rechnet mit dem lokalen Datum', () => {
  // toISOString() liefert UTC. Zwischen 00:00 und 02:00 Uhr (Sommerzeit)
  // waere der Tracker sonst schon am Vortag zurueckgesetzt.
  assert.ok(/function heuteLokal\(\)/.test(core), 'es gibt eine lokale Datumsfunktion');
  const start = core.indexOf('function loadFarmTracker()');
  const block = core.slice(start, start + 700);
  assert.ok(!/toISOString\(\)\.slice\(0, 10\)/.test(block),
    'im Tracker wird kein UTC-Datum verwendet');
  assert.ok(/heuteLokal\(\)/.test(block), 'das lokale Datum wird benutzt');
});

test('das Ereignisprotokoll im Fenster bleibt begrenzt', () => {
  assert.ok(/while \(logBox\.childElementCount > \d+\)/.test(core),
    'die Eintraege werden begrenzt');
});
