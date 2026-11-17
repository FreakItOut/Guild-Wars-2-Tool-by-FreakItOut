// ============================================================
// Sicherungen verschluesseln
// ============================================================
// Eine Sicherung mit Profilen enthaelt die Local.dat der Konten -
// damit kann sich jeder am Konto anmelden. Deshalb kann die ZIP
// optional mit einem Passwort geschuetzt werden.
//
// Format:
//   "GW2TOOLBK1" (10 Byte) | Salt (16) | IV (12) | Inhalt | Tag (16)
//
// Verschluesselt wird AES-256-GCM. Der Schluessel kommt aus dem
// Passwort ueber scrypt (N=16384). Das Passwort selbst wird nirgends
// gespeichert - geht es verloren, ist die Sicherung nicht mehr zu
// oeffnen.
//
// Wichtig: Der Tag steht am Ende. So kann die Datei gestreamt werden,
// ohne sie komplett in den Speicher zu laden (bei 5 Konten sind das
// sonst ueber 300 MB).
const crypto = require('crypto');
const fs = require('fs');
const { pipeline } = require('stream/promises');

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
  return Buffer.concat([MAGIC, salt, iv, verschluesselt, cipher.getAuthTag()]);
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
  const tag = inhalt.subarray(inhalt.length - TAG_LEN);
  const daten = inhalt.subarray(pos, inhalt.length - TAG_LEN);
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', schluessel(passwort, salt), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(daten), decipher.final()]);
  } catch (e) {
    const fehler = /** @type {Error & { code?: string }} */ (new Error('passwort-falsch'));
    fehler.code = 'PASSWORT_FALSCH';
    throw fehler;
  }
}

// Eine Datei verschluesseln. Der Klartext bleibt auf der Platte nur,
// solange die Zwischendatei existiert - der Aufrufer loescht sie.
async function verschluessleDatei(quelle, ziel, passwort) {
  if (!passwort) {
    await pipeline(fs.createReadStream(quelle), fs.createWriteStream(ziel));
    return;
  }
  const salt = crypto.randomBytes(SALT_LEN);
  const iv = crypto.randomBytes(IV_LEN);
  const cipher = crypto.createCipheriv('aes-256-gcm', schluessel(passwort, salt), iv);
  const aus = fs.createWriteStream(ziel);
  aus.write(Buffer.concat([MAGIC, salt, iv]));
  await pipeline(fs.createReadStream(quelle), cipher, aus, { end: false });
  aus.end(cipher.getAuthTag());
  await new Promise((res, rej) => { aus.on('finish', () => res(undefined)); aus.on('error', rej); });
}

// Eine verschluesselte Datei wieder entschluesseln.
async function entschluessleDatei(quelle, ziel, passwort) {
  const st = fs.statSync(quelle);
  if (st.size < MAGIC.length + SALT_LEN + IV_LEN + TAG_LEN) {
    throw new Error('die Sicherung ist zu kurz');
  }
  const fd = fs.openSync(quelle, 'r');
  let salt, iv, tag;
  try {
    const kopf = Buffer.alloc(MAGIC.length + SALT_LEN + IV_LEN);
    fs.readSync(fd, kopf, 0, kopf.length, 0);
    if (!kopf.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('keine verschluesselte Sicherung');
    salt = kopf.subarray(MAGIC.length, MAGIC.length + SALT_LEN);
    iv = kopf.subarray(MAGIC.length + SALT_LEN, kopf.length);
    tag = Buffer.alloc(TAG_LEN);
    fs.readSync(fd, tag, 0, TAG_LEN, st.size - TAG_LEN);
  } finally { fs.closeSync(fd); }

  const start = MAGIC.length + SALT_LEN + IV_LEN;
  const laenge = st.size - TAG_LEN - start;
  const decipher = crypto.createDecipheriv('aes-256-gcm', schluessel(passwort, salt), iv);
  decipher.setAuthTag(tag);
  try {
    await pipeline(
      fs.createReadStream(quelle, { start, end: start + laenge - 1 }),
      decipher,
      fs.createWriteStream(ziel),
    );
  } catch (e) {
    const fehler = /** @type {Error & { code?: string }} */ (new Error('passwort-falsch'));
    fehler.code = 'PASSWORT_FALSCH';
    try { fs.unlinkSync(ziel); } catch (e2) { /* egal */ }
    throw fehler;
  }
}

// Ist die Datei (nicht der Puffer) verschluesselt?
function istDateiVerschluesselt(datei) {
  try {
    const fd = fs.openSync(datei, 'r');
    try {
      const kopf = Buffer.alloc(MAGIC.length);
      fs.readSync(fd, kopf, 0, kopf.length, 0);
      return kopf.equals(MAGIC);
    } finally { fs.closeSync(fd); }
  } catch (e) { return false; }
}

module.exports = {
  verschluessle, entschluessle, istVerschluesselt,
  verschluessleDatei, entschluessleDatei, istDateiVerschluesselt,
  MAGIC,
};
