// ============================================================
// Schloss / Master-Passwort
// ============================================================
// Das Schloss schuetzt die Oberflaeche vor neugierigen Blicken. Der
// Hauptprozess kennt nur den Hash - das Passwort selbst wird nirgends
// gespeichert.
//
// Format: scrypt$<saltHex>$<hashHex>
// scrypt mit N=16384, r=8, p=1, keylen 32.
const crypto = require('crypto');

const MIN_LAENGE = 8;
const SCRYPT_OPTIONEN = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEYLEN = 32;

function hashePasswort(passwort) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(passwort), salt, KEYLEN, SCRYPT_OPTIONEN);
  return 'scrypt$' + salt.toString('hex') + '$' + hash.toString('hex');
}

function pruefePasswort(passwort, gespeichert) {
  try {
    const teile = String(gespeichert || '').split('$');
    if (teile.length !== 3 || teile[0] !== 'scrypt') return false;
    if (!/^[0-9a-f]+$/i.test(teile[1]) || !/^[0-9a-f]+$/i.test(teile[2])) return false;
    const salt = Buffer.from(teile[1], 'hex');
    const soll = Buffer.from(teile[2], 'hex');
    if (!salt.length || !soll.length) return false;
    const ist = crypto.scryptSync(String(passwort === undefined || passwort === null ? '' : passwort),
      salt, soll.length, SCRYPT_OPTIONEN);
    if (ist.length !== soll.length) return false;
    return crypto.timingSafeEqual(ist, soll);
  } catch (e) {
    return false;
  }
}

function passwortKurz(passwort) {
  return String(passwort === undefined || passwort === null ? '' : passwort).length < MIN_LAENGE;
}

module.exports = {
  hashePasswort,
  pruefePasswort,
  passwortKurz,
  // Kurze Aliase fuer Aufrufer/Tests.
  hash: hashePasswort,
  verify: pruefePasswort,
  MIN_LAENGE,
};
