// ============================================================
// Master-Passwort-Vault
// ============================================================
// Bei aktivem Schloss liegen die Geheimnisse (Konten-Passwoerter,
// API-Schluessel, Discord-Webhook ...) nicht mehr als safeStorage-Bytes
// in der config.json, sondern verschluesselt in einem Vault unter dem
// Master-Passwort. Der Vault wird mit scrypt (N=16384, r=8, p=1,
// keylen 32) und AES-256-GCM geschuetzt.
//
// Format: { salt, iv, tag, daten }
//   salt/iv/tag in Hex, daten (JSON der entschluesselten Geheimnisse)
//   als AES-256-GCM-Chiffrat in Base64.
//
// Im Speicher liegt waehrend der Entsperrung nur das Overlay in
// safeStorage-Form (passwordEnc, apiKeyEnc, ...) und der abgeleitete
// Vault-Schluessel. Nach dem Sperren werden beide verworfen.
const crypto = require('crypto');
const schloss = require('./schloss');
const log = require('./logging');

const SCHLUESSEL_OPTIONEN = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEYLEN = 32;
const VAULT_SALT_BYTES = 16;
const VAULT_IV_BYTES = 12;

// Reine Struktur-Felder, die zwar auf "Enc" enden, aber keine
// Geheimnisse sind. Aktuell gibt es keine - die Liste bleibt als
// bewusster Platzhalter fuer spaetere Erweiterungen.
const STRUKTUR_ENC = new Set([]);

// Klartext-Feldnamen, die in keinem Fall auf die Platte gehoeren.
const KLARTEXT_GEHEIMNISSE = new Set(['apiKey', 'password', 'passwort', 'secret', 'token', 'discordWebhook']);

// Optionaler Mock fuer Tests (safeStorage ist in Node nicht verfuegbar).
let _safeStorageMock = null;

function holeSafeStorage() {
  if (_safeStorageMock) return _safeStorageMock;
  try {
    const e = require('electron');
    return e && e.safeStorage ? e.safeStorage : null;
  } catch (e) {
    return null;
  }
}

function setzeSafeStorageMock(mock) {
  _safeStorageMock = mock || null;
}

function safeStorageBereit(safeStorageLike) {
  const ss = safeStorageLike || holeSafeStorage();
  try {
    return !!(ss
      && typeof ss.isEncryptionAvailable === 'function'
      && ss.isEncryptionAvailable()
      && typeof ss.encryptString === 'function'
      && typeof ss.decryptString === 'function');
  } catch (e) {
    return false;
  }
}

function istObjekt(wert) {
  return !!wert && typeof wert === 'object' && !Array.isArray(wert);
}

function istEncKey(key) {
  return typeof key === 'string' && /Enc$/.test(key) && !STRUKTUR_ENC.has(key);
}

function tiefKopie(wert) {
  return JSON.parse(JSON.stringify(wert === undefined ? null : wert));
}

// ============================================================
// Vault-Krypto (ohne Zustand, direkt testbar)
// ============================================================
function schluesselAus(passwort, salt) {
  return crypto.scryptSync(String(passwort === undefined || passwort === null ? '' : passwort),
    salt, KEYLEN, SCHLUESSEL_OPTIONEN);
}

function verschluessleMitSchluessel(geheimnisse, schluessel, salt) {
  const saltBuf = salt || crypto.randomBytes(VAULT_SALT_BYTES);
  const iv = crypto.randomBytes(VAULT_IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', schluessel, iv);
  const inhalt = JSON.stringify(geheimnisse && typeof geheimnisse === 'object' ? geheimnisse : {});
  const daten = Buffer.concat([cipher.update(inhalt, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    salt: saltBuf.toString('hex'),
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
    daten: daten.toString('base64'),
  };
}

function entschluessleMitSchluessel(vault, schluessel) {
  if (!istObjekt(vault) || typeof vault.iv !== 'string' || typeof vault.tag !== 'string'
    || typeof vault.daten !== 'string') {
    const f = new Error('vault-fehler');
    f.code = 'VAULT_FEHLER';
    throw f;
  }
  const iv = Buffer.from(vault.iv, 'hex');
  const tag = Buffer.from(vault.tag, 'hex');
  const daten = Buffer.from(vault.daten, 'base64');
  if (!iv.length || !tag.length) {
    const f = new Error('vault-fehler');
    f.code = 'VAULT_FEHLER';
    throw f;
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', schluessel, iv);
  decipher.setAuthTag(tag);
  const inhalt = Buffer.concat([decipher.update(daten), decipher.final()]).toString('utf8');
  const obj = JSON.parse(inhalt);
  return istObjekt(obj) ? obj : {};
}

function verschluessleVault(passwort, geheimnisse) {
  const salt = crypto.randomBytes(VAULT_SALT_BYTES);
  const schluessel = schluesselAus(passwort, salt);
  return verschluessleMitSchluessel(geheimnisse, schluessel, salt);
}

function entschluessleVault(vault, passwort) {
  if (!istObjekt(vault) || typeof vault.salt !== 'string' || !/^[0-9a-f]+$/i.test(vault.salt)) {
    const f = new Error('vault-fehler');
    f.code = 'VAULT_FEHLER';
    throw f;
  }
  const salt = Buffer.from(vault.salt, 'hex');
  if (!salt.length) {
    const f = new Error('vault-fehler');
    f.code = 'VAULT_FEHLER';
    throw f;
  }
  const schluessel = schluesselAus(passwort, salt);
  try {
    return entschluessleMitSchluessel(vault, schluessel);
  } catch (e) {
    if (e && e.code === 'VAULT_FEHLER') throw e;
    const f = new Error('vault-fehler');
    f.code = 'VAULT_FEHLER';
    throw f;
  }
}

function normalisiereVaultObjekt(v) {
  return istObjekt(v) ? v : null;
}

// ============================================================
// Baum-Helfer: *Enc-Felder einsammeln, anwenden, entfernen
// ============================================================
// Liefert einen Baum, der nur die Geheimnis-Pfade enthaelt. Bei
// Arrays von Objekten mit "id" (Konten) wird die id als Zuordnung
// mitgenommen: { accounts: [{ id, passwordEnc }], apiKeyEnc }.
function sammleEncObjekt(obj) {
  if (!istObjekt(obj)) return undefined;
  const out = {};
  let hat = false;
  for (const key of Object.keys(obj)) {
    if (key === 'vault') continue;
    const wert = obj[key];
    if (istEncKey(key)) {
      if (typeof wert === 'string' && wert !== '') {
        out[key] = wert;
        hat = true;
      }
      continue;
    }
    if (Array.isArray(wert)) {
      const teil = sammleEncArray(wert);
      if (teil !== undefined) { out[key] = teil; hat = true; }
    } else if (istObjekt(wert)) {
      const teil = sammleEncObjekt(wert);
      if (teil !== undefined) { out[key] = teil; hat = true; }
    }
  }
  return hat ? out : undefined;
}

function sammleEncArray(liste) {
  const out = [];
  for (const el of liste) {
    if (!istObjekt(el)) continue;
    const teil = sammleEncObjekt(el);
    if (!teil) continue;
    if (Object.prototype.hasOwnProperty.call(el, 'id')) {
      const mitId = { id: el.id };
      for (const k of Object.keys(teil)) mitId[k] = teil[k];
      out.push(mitId);
    } else {
      out.push(teil);
    }
  }
  return out.length ? out : undefined;
}

function sammleEncBaum(cfg) {
  return sammleEncObjekt(cfg) || {};
}

// Enc-Baum in Klartext-Geheimnisse umwandeln:
// { accounts: [{ id, passwordEnc }], apiKeyEnc } -> { accounts: [{ id, password }], apiKey }.
function encBaumZuKlartext(encBaum, safeStorageLike) {
  const ss = safeStorageLike || holeSafeStorage();
  const wandle = (v) => {
    if (Array.isArray(v)) return v.map(wandle);
    if (!istObjekt(v)) return v;
    const out = {};
    for (const key of Object.keys(v)) {
      const wert = v[key];
      if (istEncKey(key)) {
        if (typeof wert !== 'string' || !wert) continue;
        try {
          const klar = ss.decryptString(Buffer.from(wert, 'base64'));
          if (klar !== undefined && klar !== null) out[key.slice(0, -3)] = String(klar);
        } catch (e) { /* unlesbares Geheimnis weglassen */ }
        continue;
      }
      if (key === 'id') { out.id = wert; continue; }
      if (Array.isArray(wert)) {
        const t = wandle(wert);
        if (t && t.length) out[key] = t;
      } else if (istObjekt(wert)) {
        const t = wandle(wert);
        if (t && Object.keys(t).length) out[key] = t;
      }
    }
    return out;
  };
  return wandle(encBaum || {});
}

// Klartext-Geheimnisse wieder in safeStorage-Form bringen.
// Wirft mit code KEIN_SAFESTORAGE, wenn safeStorage nicht bereit ist.
function klartextZuEnc(geheimnisse, safeStorageLike) {
  const ss = safeStorageLike || holeSafeStorage();
  if (!safeStorageBereit(ss)) {
    const f = new Error('kein-safeStorage');
    f.code = 'KEIN_SAFESTORAGE';
    throw f;
  }
  const wandle = (v) => {
    if (Array.isArray(v)) return v.map(wandle);
    if (!istObjekt(v)) return v;
    const out = {};
    for (const key of Object.keys(v)) {
      const wert = v[key];
      if (key === 'id') { out.id = wert; continue; }
      if (typeof wert === 'string') {
        let enc;
        try { enc = ss.encryptString(wert); } catch (e) { enc = null; }
        if (!enc) {
          const f = new Error('kein-safeStorage');
          f.code = 'KEIN_SAFESTORAGE';
          throw f;
        }
        out[key + 'Enc'] = Buffer.isBuffer(enc) ? enc.toString('base64') : Buffer.from(enc).toString('base64');
      } else if (Array.isArray(wert)) {
        out[key] = wandle(wert);
      } else if (istObjekt(wert)) {
        out[key] = wandle(wert);
      }
    }
    return out;
  };
  return wandle(geheimnisse || {});
}

// Overlay (nur *Enc-Felder) auf eine Config anwenden.
// Arrays werden ueber "id" zugeordnet (Konten); fehlende Ziele
// werden nicht angelegt.
function wendeEncBaumAn(ziel, overlay) {
  if (!ziel || !overlay) return ziel;
  if (Array.isArray(overlay)) {
    if (!Array.isArray(ziel)) return ziel;
    for (const eintrag of overlay) {
      if (!istObjekt(eintrag) || !Object.prototype.hasOwnProperty.call(eintrag, 'id')) continue;
      const treffer = ziel.find(x => x && x.id === eintrag.id);
      if (!treffer) continue;
      for (const key of Object.keys(eintrag)) {
        if (key === 'id') continue;
        const wert = eintrag[key];
        if (istEncKey(key)) {
          if (typeof wert === 'string' && wert) treffer[key] = wert;
        } else if (Array.isArray(wert)) {
          wendeEncBaumAn(treffer[key], wert);
        } else if (istObjekt(wert)) {
          if (!istObjekt(treffer[key])) treffer[key] = {};
          wendeEncBaumAn(treffer[key], wert);
        }
      }
    }
    return ziel;
  }
  if (!istObjekt(ziel) || !istObjekt(overlay)) return ziel;
  for (const key of Object.keys(overlay)) {
    if (key === 'id') continue;
    const wert = overlay[key];
    if (istEncKey(key)) {
      if (typeof wert === 'string' && wert) ziel[key] = wert;
      continue;
    }
    if (Array.isArray(wert)) {
      wendeEncBaumAn(ziel[key], wert);
    } else if (istObjekt(wert)) {
      if (!istObjekt(ziel[key])) ziel[key] = {};
      wendeEncBaumAn(ziel[key], wert);
    }
  }
  return ziel;
}

// Alle Geheimnis-Felder aus einem Config-Baum entfernen. "vault"
// bleibt unangetastet. discordWebhook wird auf '' gesetzt, damit
// die Oberflaeche weiter einen String erwartet.
function entferneGeheimnisse(obj) {
  if (Array.isArray(obj)) {
    for (const el of obj) entferneGeheimnisse(el);
    return obj;
  }
  if (!istObjekt(obj)) return obj;
  for (const key of Object.keys(obj)) {
    if (key === 'vault') continue;
    if (istEncKey(key)) { delete obj[key]; continue; }
    if (key === 'discordWebhook') { obj[key] = ''; continue; }
    if (KLARTEXT_GEHEIMNISSE.has(key)) { delete obj[key]; continue; }
    const wert = obj[key];
    if (wert && typeof wert === 'object') entferneGeheimnisse(wert);
  }
  return obj;
}

// ============================================================
// Zustand im Hauptprozess
// ============================================================
let _eingerichtet = false;
let _entsperrt = true;
let _overlay = null;       // *Enc-Baum in safeStorage-Form
let _vaultKey = null;      // abgeleiteter 32-Byte-Schluessel (nur entsperrt)
let _letzterVault = null;  // letzter gueltiger Vault (fuer saveConfig)
let _letzterLockHash = ''; // letzter Hash (damit cfg:set ihn nicht ueberschreibt)
let _legacyStash = null;   // Altbestand ohne Vault: enc-Baum im Speicher

function zuruecksetzen() {
  _eingerichtet = false;
  _entsperrt = true;
  _overlay = null;
  _vaultKey = null;
  _letzterVault = null;
  _letzterLockHash = '';
  _legacyStash = null;
}

function istGesperrt() {
  return _eingerichtet && !_entsperrt;
}

function istEingerichtet() {
  return _eingerichtet;
}

function istEntsperrt() {
  return !istGesperrt();
}

function status(cfg) {
  const eingerichtet = cfg ? !!cfg.lockEnabled : _eingerichtet;
  const t = Number(cfg && cfg.lockTimeoutMinutes);
  return {
    eingerichtet,
    entsperrt: !istGesperrt(),
    timeoutMinuten: Number.isFinite(t) && t > 0 ? t : 15,
  };
}

// Wird von loadConfig aufgerufen, nachdem die Datei zusammengefuehrt
// wurde. Haelt den Zustand synchron und blendet im gesperrten
// Zustand alle Geheimnisse aus bzw. legt im entsperrten Zustand das
// Overlay darueber.
function configGeladen(cfg) {
  if (!cfg || typeof cfg !== 'object') return cfg;
  const eingerichtet = !!cfg.lockEnabled;
  const vaultObj = normalisiereVaultObjekt(cfg.vault);
  if (!eingerichtet) {
    _eingerichtet = false;
    _entsperrt = true;
    _overlay = null;
    _vaultKey = null;
    _letzterVault = null;
    _letzterLockHash = '';
    _legacyStash = null;
    return cfg;
  }
  if (!_eingerichtet) {
    // Erstmalig ein Schloss gesehen (oder von aussen gesetzt): gesperrt.
    _eingerichtet = true;
    _entsperrt = false;
    _overlay = null;
    _vaultKey = null;
    _legacyStash = null;
  }
  if (typeof cfg.lockHash === 'string' && cfg.lockHash) _letzterLockHash = cfg.lockHash;
  if (vaultObj) {
    _letzterVault = vaultObj;
  } else {
    _letzterVault = null;
  }
  if (istGesperrt()) {
    if (!vaultObj) {
      // Altbestand ohne Vault: enc-Baum fuer eine spaetere Freigabe merken.
      try {
        const gesammelt = sammleEncBaum(cfg);
        if (gesammelt && Object.keys(gesammelt).length) _legacyStash = gesammelt;
      } catch (e) { /* egal */ }
    }
    entferneGeheimnisse(cfg);
    cfg.vault = vaultObj ? tiefKopie(vaultObj) : null;
    return cfg;
  }
  if (vaultObj && _overlay) {
    wendeEncBaumAn(cfg, _overlay);
  } else if (!vaultObj && _legacyStash) {
    wendeEncBaumAn(cfg, _legacyStash);
  }
  return cfg;
}

// Wird von saveConfig aufgerufen. Liefert eine Kopie, die sicher auf
// die Platte geschrieben werden kann.
function vorbereitenSpeichern(cfg) {
  if (!cfg || typeof cfg !== 'object') return cfg;
  const warGesperrt = _eingerichtet && !_entsperrt;
  if (warGesperrt) {
    // Solange gesperrt: Schloss, Hash und Vault sind unabhaengig vom
    // Payload (cfg:set) geschuetzt; keine Geheimnisse auf die Platte.
    const kopie = tiefKopie(cfg);
    if (!_letzterVault) {
      const ausCfg = normalisiereVaultObjekt(kopie.vault);
      if (ausCfg) _letzterVault = ausCfg;
    }
    if (typeof kopie.lockHash === 'string' && kopie.lockHash) _letzterLockHash = kopie.lockHash;
    entferneGeheimnisse(kopie);
    kopie.lockEnabled = true;
    if (!kopie.lockHash && _letzterLockHash) kopie.lockHash = _letzterLockHash;
    kopie.vault = _letzterVault ? tiefKopie(_letzterVault) : null;
    return kopie;
  }
  const eingerichtet = !!cfg.lockEnabled || _eingerichtet;
  if (!eingerichtet) {
    _eingerichtet = false;
    _entsperrt = true;
    _overlay = null;
    _vaultKey = null;
    _letzterVault = null;
    _letzterLockHash = '';
    _legacyStash = null;
    const kopie = tiefKopie(cfg);
    kopie.vault = null;
    return kopie;
  }
  if (!_eingerichtet) {
    _eingerichtet = true;
    _entsperrt = false;
    _overlay = null;
    _vaultKey = null;
  }
  const kopie = tiefKopie(cfg);
  // Ein Payload (cfg:set/Config-Import) darf das eingerichtete Schloss
  // nicht versehentlich abschalten. Nur lockAus/nachImport setzen den
  // Zustand vorher zurueck.
  if (!kopie.lockEnabled) kopie.lockEnabled = true;
  if (!kopie.lockHash && _letzterLockHash) kopie.lockHash = _letzterLockHash;
  if (!_entsperrt) {
    // Gesperrt: keine Geheimnisse auf die Platte, bestehenden Vault erhalten.
    if (!_letzterVault) {
      const ausCfg = normalisiereVaultObjekt(kopie.vault);
      if (ausCfg) _letzterVault = ausCfg;
    }
    if (typeof kopie.lockHash === 'string' && kopie.lockHash) _letzterLockHash = kopie.lockHash;
    entferneGeheimnisse(kopie);
    kopie.lockEnabled = true;
    if (!kopie.lockHash && _letzterLockHash) kopie.lockHash = _letzterLockHash;
    kopie.vault = _letzterVault ? tiefKopie(_letzterVault) : null;
    return kopie;
  }
  // Entsperrt mit Schloss. Vault vorhanden?
  const vaultObj = normalisiereVaultObjekt(kopie.vault) || _letzterVault;
  if (vaultObj && _vaultKey) {
    if (!_letzterVault) _letzterVault = vaultObj;
    const ss = holeSafeStorage();
    const encBaum = sammleEncBaum(kopie);
    let neuerVault = _letzterVault;
    if (safeStorageBereit(ss)) {
      try {
        const geheimnisse = encBaumZuKlartext(encBaum, ss);
        const saltHex = (_letzterVault && _letzterVault.salt) || vaultObj.salt;
        const saltBuf = Buffer.from(String(saltHex || ''), 'hex');
        neuerVault = verschluessleMitSchluessel(geheimnisse, _vaultKey,
          saltBuf.length ? saltBuf : crypto.randomBytes(VAULT_SALT_BYTES));
        _overlay = encBaum;
        _letzterVault = neuerVault;
      } catch (e) {
        log.trotz(e, 'vault.speichern');
      }
    } else {
      _overlay = encBaum;
    }
    entferneGeheimnisse(kopie);
    kopie.lockEnabled = true;
    kopie.vault = tiefKopie(neuerVault);
    return kopie;
  }
  if (vaultObj && !_vaultKey) {
    // Vault vorhanden, aber kein Schluessel im Speicher: wie gesperrt behandeln.
    entferneGeheimnisse(kopie);
    kopie.lockEnabled = true;
    kopie.vault = tiefKopie(vaultObj);
    return kopie;
  }
  // Altbestand ohne Vault, entsperrt: normale safeStorage-Felder bleiben.
  if (_legacyStash) {
    wendeEncBaumAn(kopie, _legacyStash);
    _legacyStash = null;
  }
  kopie.vault = null;
  return kopie;
}

// ============================================================
// Schloss-Aktionen (von IPC und Tests benutzt)
// ============================================================
function einrichten(cfg, passwort, safeStorageLike) {
  const pw = String(passwort === undefined || passwort === null ? '' : passwort);
  if (schloss.passwortKurz(pw)) return { ok: false, fehler: 'passwort-kurz' };
  if (!cfg || typeof cfg !== 'object') return { ok: false, fehler: 'vault-fehler' };
  if (istGesperrt()) return { ok: false, fehler: 'gesperrt' };
  const ss = safeStorageLike || holeSafeStorage();
  if (!safeStorageBereit(ss)) return { ok: false, fehler: 'kein-safeStorage' };
  try {
    const encBaum = sammleEncBaum(cfg);
    const geheimnisse = encBaumZuKlartext(encBaum, ss);
    const vault = verschluessleVault(pw, geheimnisse);
    const overlay = klartextZuEnc(geheimnisse, ss);
    cfg.lockHash = schloss.hashePasswort(pw);
    cfg.lockEnabled = true;
    cfg.vault = vault;
    if (!Number(cfg.lockTimeoutMinutes)) cfg.lockTimeoutMinutes = 15;
    _eingerichtet = true;
    _letzterLockHash = cfg.lockHash;
    _entsperrt = true;
    _overlay = overlay;
    _vaultKey = schluesselAus(pw, Buffer.from(vault.salt, 'hex'));
    _letzterVault = vault;
    _legacyStash = null;
    return { ok: true, status: status(cfg) };
  } catch (e) {
    if (e && e.code === 'KEIN_SAFESTORAGE') return { ok: false, fehler: 'kein-safeStorage' };
    log.trotz(e, 'vault.einrichten');
    return { ok: false, fehler: 'vault-fehler' };
  }
}

function entsperren(cfg, passwort, safeStorageLike) {
  if (!cfg || !cfg.lockEnabled || !cfg.lockHash) return { ok: false, fehler: 'nicht-eingerichtet' };
  if (!schloss.pruefePasswort(passwort, cfg.lockHash)) return { ok: false, fehler: 'falsch' };
  const vaultObj = normalisiereVaultObjekt(cfg.vault);
  if (!vaultObj) {
    // Altbestand: nur der Hash war gesetzt. Gemerkte Alt-Geheimnisse
    // bleiben fuer das naechste Laden erhalten.
    _eingerichtet = true;
    _entsperrt = true;
    _overlay = null;
    _vaultKey = null;
    _letzterVault = null;
    return { ok: true, status: status(cfg) };
  }
  const ss = safeStorageLike || holeSafeStorage();
  if (!safeStorageBereit(ss)) return { ok: false, fehler: 'kein-safeStorage' };
  let geheimnisse;
  try {
    geheimnisse = entschluessleVault(vaultObj, passwort);
  } catch (e) {
    return { ok: false, fehler: 'vault-fehler' };
  }
  let overlay;
  try {
    overlay = klartextZuEnc(geheimnisse, ss);
  } catch (e) {
    return { ok: false, fehler: 'kein-safeStorage' };
  }
  _eingerichtet = true;
  _entsperrt = true;
  _overlay = overlay;
  _vaultKey = schluesselAus(passwort, Buffer.from(vaultObj.salt, 'hex'));
  _letzterVault = vaultObj;
  _legacyStash = null;
  return { ok: true, status: status(cfg) };
}

function sperren() {
  _entsperrt = false;
  _overlay = null;
  _vaultKey = null;
  _legacyStash = null;
  return { ok: true };
}

function aendern(cfg, alt, neu, safeStorageLike) {
  if (!cfg || !cfg.lockEnabled || !cfg.lockHash) return { ok: false, fehler: 'nicht-eingerichtet' };
  if (!schloss.pruefePasswort(alt, cfg.lockHash)) return { ok: false, fehler: 'falsch' };
  const pwNeu = String(neu === undefined || neu === null ? '' : neu);
  if (schloss.passwortKurz(pwNeu)) return { ok: false, fehler: 'passwort-kurz' };
  const warEntsperrt = !istGesperrt();
  const vaultObj = normalisiereVaultObjekt(cfg.vault);
  if (vaultObj) {
    const ss = safeStorageLike || holeSafeStorage();
    if (!safeStorageBereit(ss)) return { ok: false, fehler: 'kein-safeStorage' };
    let geheimnisse;
    try {
      geheimnisse = entschluessleVault(vaultObj, alt);
    } catch (e) {
      return { ok: false, fehler: 'vault-fehler' };
    }
    let neuerVault;
    try {
      neuerVault = verschluessleVault(pwNeu, geheimnisse);
    } catch (e) {
      return { ok: false, fehler: 'vault-fehler' };
    }
    cfg.lockHash = schloss.hashePasswort(pwNeu);
    cfg.lockEnabled = true;
    cfg.vault = neuerVault;
    _eingerichtet = true;
    _letzterVault = neuerVault;
    _letzterLockHash = cfg.lockHash;
    if (warEntsperrt) {
      _entsperrt = true;
      _vaultKey = schluesselAus(pwNeu, Buffer.from(neuerVault.salt, 'hex'));
      try {
        _overlay = klartextZuEnc(geheimnisse, ss);
      } catch (e) {
        return { ok: false, fehler: 'kein-safeStorage' };
      }
    } else {
      _entsperrt = false;
      _vaultKey = null;
      _overlay = null;
      _legacyStash = null;
    }
    return { ok: true, status: status(cfg) };
  }
  // Altbestand ohne Vault: nur den Hash aendern, vault bleibt null.
  cfg.lockHash = schloss.hashePasswort(pwNeu);
  cfg.lockEnabled = true;
  cfg.vault = null;
  _eingerichtet = true;
  _letzterVault = null;
  _letzterLockHash = cfg.lockHash;
  if (warEntsperrt) {
    _entsperrt = true;
  } else {
    _entsperrt = false;
    _overlay = null;
    _vaultKey = null;
  }
  return { ok: true, status: status(cfg) };
}

function aus(cfg, passwort, safeStorageLike) {
  if (!cfg || !cfg.lockEnabled || !cfg.lockHash) return { ok: false, fehler: 'nicht-eingerichtet' };
  if (!schloss.pruefePasswort(passwort, cfg.lockHash)) return { ok: false, fehler: 'falsch' };
  const vaultObj = normalisiereVaultObjekt(cfg.vault);
  if (vaultObj) {
    const ss = safeStorageLike || holeSafeStorage();
    if (!safeStorageBereit(ss)) return { ok: false, fehler: 'kein-safeStorage' };
    let geheimnisse;
    try {
      geheimnisse = entschluessleVault(vaultObj, passwort);
    } catch (e) {
      return { ok: false, fehler: 'vault-fehler' };
    }
    let overlay;
    try {
      overlay = klartextZuEnc(geheimnisse, ss);
    } catch (e) {
      return { ok: false, fehler: 'kein-safeStorage' };
    }
    wendeEncBaumAn(cfg, overlay);
  } else if (_legacyStash) {
    wendeEncBaumAn(cfg, _legacyStash);
  }
  cfg.vault = null;
  cfg.lockEnabled = false;
  cfg.lockHash = '';
  _eingerichtet = false;
  _entsperrt = true;
  _overlay = null;
  _vaultKey = null;
  _letzterVault = null;
  _letzterLockHash = '';
  _legacyStash = null;
  return { ok: true, status: status(cfg) };
}

function nachImport() {
  _eingerichtet = false;
  _entsperrt = true;
  _overlay = null;
  _vaultKey = null;
  _letzterVault = null;
  _letzterLockHash = '';
  _legacyStash = null;
}

module.exports = {
  // Krypto
  schluesselAus,
  verschluessleVault,
  entschluessleVault,
  verschluessleMitSchluessel,
  entschluessleMitSchluessel,
  normalisiereVaultObjekt,
  // Baum-Helfer
  sammleEncBaum,
  encBaumZuKlartext,
  klartextZuEnc,
  wendeEncBaumAn,
  entferneGeheimnisse,
  // Zustand
  istGesperrt,
  istEingerichtet,
  istEntsperrt,
  status,
  zuruecksetzen,
  configGeladen,
  vorbereitenSpeichern,
  nachImport,
  // Aktionen
  einrichten,
  entsperren,
  sperren,
  aendern,
  aus,
  // safeStorage-Zugriff
  holeSafeStorage,
  safeStorageBereit,
  setzeSafeStorageMock,
  // Lesbare Aliase
  verschluesseln: verschluessleVault,
  entschluesseln: entschluessleVault,
};
