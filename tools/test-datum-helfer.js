// ============================================================
// Tests fuer den Datums-Helfer
// ============================================================
// Der Helfer existiert, weil feste Daten in Testdaten nach ein paar
// Tagen falsch werden (siehe pruefe-heatmap.js).
const test = require('node:test');
const assert = require('node:assert');
const { heute, vorTagen } = require('./datum-helfer');

test('heute liefert JJJJ-MM-TT', () => {
  const h = heute();
  assert.match(h, /^\d{4}-\d{2}-\d{2}$/);
  const d = new Date();
  assert.strictEqual(h, d.getFullYear() + '-'
    + String(d.getMonth() + 1).padStart(2, '0') + '-'
    + String(d.getDate()).padStart(2, '0'));
});

test('heute fuellt einstellige Monate und Tage auf', () => {
  assert.strictEqual(heute(new Date(2026, 0, 5)), '2026-01-05');
  assert.strictEqual(heute(new Date(2026, 11, 31)), '2026-12-31');
});

test('vorTagen rechnet ueber den Monatswechsel', () => {
  assert.strictEqual(vorTagen(3, new Date(2026, 2, 2)), '2026-02-27');
  assert.strictEqual(vorTagen(0, new Date(2026, 5, 10)), '2026-06-10');
});

test('vorTagen rechnet ueber den Jahreswechsel', () => {
  assert.strictEqual(vorTagen(1, new Date(2026, 0, 1)), '2025-12-31');
});
