// ============================================================
// Ausbau 1.3: Schloss / Master-Passwort
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const s = require('../electron/schloss.js');

test('neu-b-schloss: Hash-Format scrypt$salt$hash', () => {
  const h = s.hashePasswort('geheim123');
  assert.match(h, /^scrypt\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
  assert.notStrictEqual(h, s.hashePasswort('geheim123'), 'jeder Hash hat ein eigenes Salt');
  assert.strictEqual(s.hash, s.hashePasswort);
  assert.strictEqual(s.verify, s.pruefePasswort);
});

test('neu-b-schloss: Pruefung akzeptiert nur das richtige Passwort', () => {
  const h = s.hashePasswort('geheim123');
  assert.strictEqual(s.pruefePasswort('geheim123', h), true);
  assert.strictEqual(s.pruefePasswort('geheim124', h), false);
  assert.strictEqual(s.pruefePasswort('', h), false);
  assert.strictEqual(s.pruefePasswort('geheim123', ''), false);
  assert.strictEqual(s.pruefePasswort('geheim123', 'scrypt$xx$yy'), false);
  assert.strictEqual(s.pruefePasswort('geheim123', 'anderes$aa$bb'), false);
});

test('neu-b-schloss: Mindestlaenge 8', () => {
  assert.strictEqual(s.passwortKurz('1234567'), true);
  assert.strictEqual(s.passwortKurz('12345678'), false);
  assert.strictEqual(s.passwortKurz(''), true);
  assert.strictEqual(s.passwortKurz(null), true);
});
