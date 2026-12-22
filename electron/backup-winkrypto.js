// ============================================================
// Windows-gebundene Sicherungsverschluesselung (.zip.wenc)
// ============================================================
// Automatische Sicherungen werden mit einem Zufallsschluessel per
// AES-256-GCM verschluesselt. Der Schluessel selbst wird mit
// Electrons safeStorage an das Windows-Benutzerkonto gebunden und
// liegt nur "wrapped" in der Datei. Auf einem anderen Windows-Konto
// ist die Sicherung daher nicht entschluesselbar.
//
// Dateiformat (JSON):
//   { format: 'GW2WENC1', version: 1, wrappedKey, iv, tag, daten }
// iv/tag in Hex, wrappedKey/daten in Base64.
const fs = require('fs');
const crypto = require('crypto');
const vault = require('./vault');

const FORMAT = 'GW2WENC1';
const VERSION = 1;
const ENDUNG = '.zip.wenc';

function holeSafeStorage(override) {
  return override || vault.holeSafeStorage();
}

function bereit(safe) {
  try {
    return !!(safe && typeof safe.isEncryptionAvailable === 'function' && safe.isEncryptionAvailable()
      && typeof safe.encryptString === 'function' && typeof safe.decryptString === 'function');
  } catch (e) { return false; }
}

function verschluesslePuffer(inhalt, safeStorageLike) {
  const safe = holeSafeStorage(safeStorageLike);
  if (!bereit(safe)) {
    const f = new Error('nicht-entschluesselbar');
    f.code = 'NICHT_ENTSCHLUESSELBAR';
    throw f;
  }
  const buf = Buffer.isBuffer(inhalt) ? inhalt : Buffer.from(inhalt);
  const key = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const daten = Buffer.concat([cipher.update(buf), cipher.final()]);
  const tag = cipher.getAuthTag();
  let wrapped;
  try {
    const enc = safe.encryptString(key.toString('base64'));
    wrapped = Buffer.isBuffer(enc) ? enc.toString('base64') : Buffer.from(enc).toString('base64');
  } catch (e) {
    const f = new Error('nicht-entschluesselbar');
    f.code = 'NICHT_ENTSCHLUESSELBAR';
    throw f;
  }
  return Buffer.from(JSON.stringify({
    format: FORMAT,
    version: VERSION,
    wrappedKey: wrapped,
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
    daten: daten.toString('base64'),
  }), 'utf8');
}

function entschluesslePuffer(inhalt, safeStorageLike) {
  const safe = holeSafeStorage(safeStorageLike);
  let obj;
  try {
    const text = Buffer.isBuffer(inhalt) ? inhalt.toString('utf8') : String(inhalt || '');
    obj = JSON.parse(text);
  } catch (e) {
    const f = new Error('nicht-entschluesselbar');
    f.code = 'NICHT_ENTSCHLUESSELBAR';
    throw f;
  }
  if (!obj || obj.format !== FORMAT || typeof obj.wrappedKey !== 'string'
    || typeof obj.iv !== 'string' || typeof obj.tag !== 'string' || typeof obj.daten !== 'string') {
    const f = new Error('nicht-entschluesselbar');
    f.code = 'NICHT_ENTSCHLUESSELBAR';
    throw f;
  }
  if (!bereit(safe)) {
    const f = new Error('nicht-entschluesselbar');
    f.code = 'NICHT_ENTSCHLUESSELBAR';
    throw f;
  }
  let keyText;
  try {
    keyText = String(safe.decryptString(Buffer.from(obj.wrappedKey, 'base64')) || '');
  } catch (e) {
    const f = new Error('fremdes-konto');
    f.code = 'FREMDES_KONTO';
    throw f;
  }
  const key = Buffer.from(keyText, 'base64');
  if (key.length !== 32) {
    const f = new Error('fremdes-konto');
    f.code = 'FREMDES_KONTO';
    throw f;
  }
  try {
    const iv = Buffer.from(obj.iv, 'hex');
    const tag = Buffer.from(obj.tag, 'hex');
    const daten = Buffer.from(obj.daten, 'base64');
    if (!iv.length || !tag.length) throw new Error('kaputt');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(daten), decipher.final()]);
  } catch (e) {
    const f = new Error('nicht-entschluesselbar');
    f.code = 'NICHT_ENTSCHLUESSELBAR';
    throw f;
  }
}

function verschluessleDatei(quelle, ziel, safeStorageLike) {
  const inhalt = fs.readFileSync(quelle);
  const aus = verschluesslePuffer(inhalt, safeStorageLike);
  fs.mkdirSync(require('path').dirname(ziel), { recursive: true });
  const tmp = ziel + '.' + process.pid + '.tmp';
  try {
    fs.writeFileSync(tmp, aus);
    try { fs.renameSync(tmp, ziel); } catch (e) {
      try { if (fs.existsSync(ziel)) fs.unlinkSync(ziel); } catch (e2) { /* egal */ }
      fs.renameSync(tmp, ziel);
    }
  } finally {
    try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch (e) { /* egal */ }
  }
  return { groesse: aus.length };
}

function entschluessleDatei(quelle, ziel, safeStorageLike) {
  const inhalt = fs.readFileSync(quelle);
  const aus = entschluesslePuffer(inhalt, safeStorageLike);
  fs.mkdirSync(require('path').dirname(ziel), { recursive: true });
  fs.writeFileSync(ziel, aus);
  return { groesse: aus.length };
}

function istDateiVerschluesselt(datei) {
  try {
    if (!datei || !fs.existsSync(datei)) return false;
    const fd = fs.openSync(datei, 'r');
    try {
      const st = fs.fstatSync(fd);
      const len = Math.min(256, st.size);
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, 0);
      const text = buf.toString('utf8');
      return text.includes('"format"') && text.includes(FORMAT);
    } finally { fs.closeSync(fd); }
  } catch (e) { return false; }
}

module.exports = {
  FORMAT,
  VERSION,
  ENDUNG,
  bereit,
  verschluessle: verschluesslePuffer,
  entschluessle: entschluesslePuffer,
  verschluesslePuffer,
  entschluesslePuffer,
  verschluessleDatei,
  entschluessleDatei,
  istDateiVerschluesselt,
};
