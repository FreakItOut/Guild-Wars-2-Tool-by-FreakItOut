// ============================================================
// Sicherungen verschluesseln
// ============================================================
// Eine Sicherung mit Profilen enthaelt die Local.dat der Konten -
// damit kann sich jeder am Konto anmelden. Deshalb kann die ZIP
// optional mit einem Passwort geschuetzt werden.
//
// Format:
//   "GW2TOOLBK1" (10 Byte) | Salt (16) | IV (12) | Tag (16) | Inhalt
//
// Verschluesselt wird AES-256-GCM. Der Schluessel kommt aus dem
// Passwort ueber scrypt (N=16384). Das Passwort selbst wird nirgends
// gespeichert - geht es verloren, ist die Sicherung nicht mehr zu
// oeffnen. Das steht so auch in der Oberflaeche.
const crypto = require('crypto');

const MAGIC = Buffer.from('GW2TOOLBK1', 'utf8');
const SALT_LEN = 16;
const IV_LEN = 12;
const TAG_LEN = 16;

function schluessel(passwort, salt) {
  return crypto.scryptSync(String(passwort), salt, 32, {
    N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024,
  });
}

function verschluessle(inhalt, passwort) {
  if (!passwort) return inhalt;
  const salt = crypto.randomBytes(SALT_LEN);
  const iv = crypto.randomBytes(IV_LEN);
  const cipher = crypto.createCipheriv('aes-256-gcm', schluessel(passwort, salt), iv);
  const verschluesselt = Buffer.concat([cipher.update(inhalt), cipher.final()]);
  return Buffer.concat([MAGIC, salt, iv, cipher.getAuthTag(), verschluesselt]);
}

function istVerschluesselt(inhalt) {
  if (!Buffer.isBuffer(inhalt) || inhalt.length < MAGIC.length) return false;
  return inhalt.subarray(0, MAGIC.length).equals(MAGIC);
}

function entschluessle(inhalt, passwort) {
  if (!istVerschluesselt(inhalt)) return inhalt;
  if (!passwort) throw new Error('passwort-fehlt');
  let pos = MAGIC.length;
  const salt = inhalt.subarray(pos, pos += SALT_LEN);
  const iv = inhalt.subarray(pos, pos += IV_LEN);
  const tag = inhalt.subarray(pos, pos += TAG_LEN);
  const daten = inhalt.subarray(pos);
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', schluessel(passwort, salt), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(daten), decipher.final()]);
  } catch (e) {
    // GCM erkennt ein falsches Passwort - es gibt keinen Muell zurueck.
    const fehler = /** @type {Error & { code?: string }} */ (new Error('passwort-falsch'));
    fehler.code = 'PASSWORT_FALSCH';
    throw fehler;
  }
}

module.exports = { verschluessle, entschluessle, istVerschluesselt, MAGIC };
