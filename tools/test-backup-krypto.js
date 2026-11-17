// ============================================================
// Tests fuer die Verschluesselung der Sicherungen
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const {
  verschluessle,
  entschluessle,
  istVerschluesselt,
} = require('../electron/backup-krypto.js');

test('ohne Passwort bleibt der Inhalt unveraendert', () => {
  const roh = Buffer.from('PK\u0003\u0004 Testinhalt');
  assert.strictEqual(verschluessle(roh, ''), roh);
  assert.strictEqual(entschluessle(roh, ''), roh);
  assert.strictEqual(istVerschluesselt(roh), false);
});

test('mit Passwort: verschluesseln und entschluesseln ergibt den Inhalt', () => {
  const roh = Buffer.from('Profil mit Anmeldedaten', 'utf8');
  const verschlossen = verschluessle(roh, 'geheim');
  assert.ok(istVerschluesselt(verschlossen));
  assert.notStrictEqual(verschlossen.toString('utf8'), roh.toString('utf8'));
  assert.strictEqual(entschluessle(verschlossen, 'geheim').toString('utf8'), roh.toString('utf8'));
});

test('mit Passwort: jeder Aufruf erzeugt ein anderes Ergebnis (Salt/IV)', () => {
  const roh = Buffer.from('gleich');
  const a = verschluessle(roh, 'geheim');
  const b = verschluessle(roh, 'geheim');
  assert.notStrictEqual(a.toString('base64'), b.toString('base64'));
});

test('falsches Passwort wird erkannt', () => {
  const verschlossen = verschluessle(Buffer.from('geheim'), 'richtig');
  assert.throws(() => entschluessle(verschlossen, 'falsch'), /passwort-falsch/);
});

test('ohne Passwort wird eine verschluesselte Sicherung abgelehnt', () => {
  const verschlossen = verschluessle(Buffer.from('geheim'), 'richtig');
  assert.throws(() => entschluessle(verschlossen, ''), /passwort-fehlt/);
});
