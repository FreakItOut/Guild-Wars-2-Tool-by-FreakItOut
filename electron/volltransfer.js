// ============================================================
// Verschluesselter Komplett-Export / Import
// ============================================================
// Exportiert die ganze Config (inkl. Konten) und das Theme in einen
// mit einem Passwort geschuetzten Container. Geheimnisse werden dafuer
// mit safeStorage entschluesselt und liegen nur innerhalb des
// verschluesselten Containers im Klartext.
//
// Format der Datei (JSON):
//   { typ: 'gw2-tool-voll', version: 1, salt, iv, tag, daten }
// salt/iv/tag in Hex, daten (AES-256-GCM-Chiffrat) in Base64.
// Schluessel: scrypt (N=16384, r=8, p=1, keylen 32).
const crypto = require('crypto');
const vaultModul = require('./vault');

const TYP = 'gw2-tool-voll';
const VERSION = 1;
const SECRET_KEYS = ['password', 'passwort', 'secret', 'token', 'apiKey', 'discordWebhook'];

function schluessel(passwort, salt) {
  return crypto.scryptSync(String(passwort), salt, 32, {
    N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024,
  });
}

function bereit(safeStorageLike) {
  try {
    return !!(safeStorageLike
      && typeof safeStorageLike.isEncryptionAvailable === 'function'
      && safeStorageLike.isEncryptionAvailable()
      && typeof safeStorageLike.decryptString === 'function'
      && typeof safeStorageLike.encryptString === 'function');
  } catch (e) {
    return false;
  }
}

function kopiere(obj) {
  return JSON.parse(JSON.stringify(obj === undefined ? null : obj));
}

// Alle *Enc-Felder in einem Objektbaum entschluesseln. Aus
// "passwordEnc" wird "password" (der Enc-Schluessel verschwindet).
function entschluessleBaum(obj, safeStorageLike) {
  if (Array.isArray(obj)) return obj.map(x => entschluessleBaum(x, safeStorageLike));
  if (!obj || typeof obj !== 'object') return obj;
  const out = {};
  for (const key of Object.keys(obj)) {
    const wert = obj[key];
    if (/Enc$/.test(key)) {
      if (wert && typeof wert === 'string') {
        const basis = key.slice(0, -3);
        try {
          const klar = safeStorageLike.decryptString(Buffer.from(wert, 'base64'));
          if (klar) out[basis] = String(klar);
        } catch (e) { /* nicht lesbares Geheimnis weglassen */ }
      }
      continue;
    }
    out[key] = entschluessleBaum(wert, safeStorageLike);
  }
  return out;
}

// Alle Klartext-Geheimnisse wieder mit safeStorage verschluesseln.
// Wirft einen Fehler mit code KEIN_SAFESTORAGE, wenn das scheitert.
function verschluessleBaum(obj, safeStorageLike) {
  if (Array.isArray(obj)) return obj.map(x => verschluessleBaum(x, safeStorageLike));
  if (!obj || typeof obj !== 'object') return obj;
  const out = {};
  for (const key of Object.keys(obj)) {
    const wert = obj[key];
    if (SECRET_KEYS.includes(key) && typeof wert === 'string' && wert !== '') {
      let enc;
      try {
        enc = safeStorageLike.encryptString(wert);
      } catch (e) {
        const fehler = new Error('kein-safeStorage');
        fehler.code = 'KEIN_SAFESTORAGE';
        throw fehler;
      }
      if (!enc) {
        const fehler = new Error('kein-safeStorage');
        fehler.code = 'KEIN_SAFESTORAGE';
        throw fehler;
      }
      out[key + 'Enc'] = Buffer.isBuffer(enc) ? enc.toString('base64') : String(enc);
      continue;
    }
    out[key] = verschluessleBaum(wert, safeStorageLike);
  }
  return out;
}

// Config auf bekannte Schluessel und saubere Listentypen begrenzen.
function normalisiereConfig(roh) {
  let defaults = {};
  try { defaults = require('./config/pfade').DEFAULT_CONFIG || {}; } catch (e) { defaults = {}; }
  const quelle = (roh && typeof roh === 'object' && !Array.isArray(roh)) ? roh : {};
  const out = kopiere(defaults);
  for (const key of Object.keys(defaults)) {
    if (!Object.prototype.hasOwnProperty.call(quelle, key)) continue;
    out[key] = kopiere(quelle[key]);
  }
  // Verschluesselte Geheimnis-Felder (z. B. discordWebhookEnc) auch dann
  // uebernehmen, wenn sie nicht in DEFAULT_CONFIG stehen.
  for (const key of Object.keys(quelle)) {
    if (/^[A-Za-z0-9_]+Enc$/.test(key) && !Object.prototype.hasOwnProperty.call(out, key)) {
      out[key] = kopiere(quelle[key]);
    }
  }
  // configVersion bleibt die aktuelle Fassung.
  if (defaults.configVersion) out.configVersion = defaults.configVersion;
  const listenFelder = ['accounts', 'priceAlerts', 'ownSites', 'ownEvents', 'eventFavorites', 'argPresets', 'trackerAllowlist'];
  for (const f of listenFelder) {
    if (Object.prototype.hasOwnProperty.call(out, f) && !Array.isArray(out[f])) {
      out[f] = Array.isArray(defaults[f]) ? kopiere(defaults[f]) : [];
    }
  }
  if (Array.isArray(out.accounts)) {
    out.accounts = out.accounts.filter(a => a && typeof a === 'object' && !Array.isArray(a));
  }
  if (Array.isArray(out.priceAlerts)) {
    out.priceAlerts = out.priceAlerts.filter(a => a && typeof a === 'object' && !Array.isArray(a));
  }
  if (Object.prototype.hasOwnProperty.call(out, 'eventLeads')) {
    if (!out.eventLeads || typeof out.eventLeads !== 'object' || Array.isArray(out.eventLeads)) out.eventLeads = {};
  }
  if (Object.prototype.hasOwnProperty.call(out, 'miniBounds')) {
    const b = out.miniBounds;
    out.miniBounds = (b && typeof b === 'object' && !Array.isArray(b)) ? b : null;
  }
  if (Object.prototype.hasOwnProperty.call(out, 'vault')) {
    const v = out.vault;
    out.vault = (v && typeof v === 'object' && !Array.isArray(v)) ? v : null;
  }
  if (Array.isArray(out.trackerAllowlist)) {
    out.trackerAllowlist = out.trackerAllowlist
      .filter(x => typeof x === 'string' && x.trim())
      .map(x => x.trim().toLowerCase())
      .slice(0, 200);
  }
  if (!out.keybindings || typeof out.keybindings !== 'object' || Array.isArray(out.keybindings)) {
    out.keybindings = {};
  }
  if (Object.prototype.hasOwnProperty.call(out, 'gw2PatchOpen')) {
    const p = out.gw2PatchOpen;
    out.gw2PatchOpen = (p && typeof p === 'object' && !Array.isArray(p)) ? p : null;
  }
  for (const f of ['autoLoginAccountId', 'autoLoginLastDate', 'gw2PatchSeenVersion', 'gw2PatchQuittiert']) {
    if (typeof out[f] !== 'string') out[f] = String(defaults[f] !== undefined ? defaults[f] : '');
  }
  {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(out.autoLoginTime || '').trim());
    const h = m ? Number(m[1]) : -1;
    const mi = m ? Number(m[2]) : -1;
    out.autoLoginTime = (h >= 0 && h <= 23 && mi >= 0 && mi <= 59)
      ? String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0') : '00:05';
  }
  out.gw2PatchSeenMtime = Number(out.gw2PatchSeenMtime) > 0 ? Number(out.gw2PatchSeenMtime) : 0;
  return out;
}

function normalisiereTheme(theme) {
  if (!theme || typeof theme !== 'object' || Array.isArray(theme)) return null;
  return {
    accent: String(theme.accent || '').slice(0, 32),
    surface: String(theme.surface || '').slice(0, 32),
    mode: theme.mode === 'light' ? 'light' : 'dark',
  };
}

// Container bauen (ohne Datei/Dialog).
function exportiereContainer(cfg, theme, passwort, safeStorageLike) {
  if (vaultModul.istGesperrt()) return { ok: false, fehler: 'gesperrt' };
  const pw = String(passwort === undefined || passwort === null ? '' : passwort);
  if (pw.length < 8) return { ok: false, fehler: 'passwort-kurz' };
  if (!bereit(safeStorageLike)) return { ok: false, fehler: 'kein-safeStorage' };
  let config;
  try {
    const roh = kopiere(cfg || {});
    // Beim Export bleibt die Config vollstaendig; nur die *Enc-Felder
    // werden in Klartext-Felder umgeschrieben.
    config = entschluessleBaum(roh, safeStorageLike);
  } catch (e) {
    return { ok: false, fehler: 'kein-safeStorage' };
  }
  const inhalt = JSON.stringify({ config, theme: normalisiereTheme(theme) });
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', schluessel(pw, salt), iv);
  const daten = Buffer.concat([cipher.update(inhalt, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    typ: TYP,
    version: VERSION,
    salt: salt.toString('hex'),
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
    daten: daten.toString('base64'),
  };
}

// Container entschluesseln und Config/Theme zurueckgeben.
function importiereContainer(json, passwort, safeStorageLike) {
  const pw = String(passwort === undefined || passwort === null ? '' : passwort);
  if (!bereit(safeStorageLike)) return { ok: false, fehler: 'kein-safeStorage' };
  let c = json;
  if (typeof json === 'string') {
    try { c = JSON.parse(json); } catch (e) { return { ok: false, fehler: 'format' }; }
  }
  if (!c || typeof c !== 'object' || c.typ !== TYP || Number(c.version) !== VERSION
    || typeof c.salt !== 'string' || typeof c.iv !== 'string'
    || typeof c.tag !== 'string' || typeof c.daten !== 'string') {
    return { ok: false, fehler: 'format' };
  }
  let inhalt = '';
  try {
    const salt = Buffer.from(c.salt, 'hex');
    const iv = Buffer.from(c.iv, 'hex');
    const tag = Buffer.from(c.tag, 'hex');
    const daten = Buffer.from(c.daten, 'base64');
    if (!salt.length || !iv.length || !tag.length) return { ok: false, fehler: 'format' };
    const decipher = crypto.createDecipheriv('aes-256-gcm', schluessel(pw, salt), iv);
    decipher.setAuthTag(tag);
    inhalt = Buffer.concat([decipher.update(daten), decipher.final()]).toString('utf8');
  } catch (e) {
    return { ok: false, fehler: 'falsch' };
  }
  let datenObj;
  try { datenObj = JSON.parse(inhalt); } catch (e) { return { ok: false, fehler: 'format' }; }
  if (!datenObj || typeof datenObj !== 'object' || !datenObj.config
    || typeof datenObj.config !== 'object' || Array.isArray(datenObj.config)) {
    return { ok: false, fehler: 'format' };
  }
  try {
    const config = normalisiereConfig(verschluessleBaum(kopiere(datenObj.config), safeStorageLike));
    // Ein Import uebernimmt niemals das Schloss (inkl. Vault) der Quelle.
    config.lockEnabled = false;
    config.lockHash = '';
    config.vault = null;
    const theme = normalisiereTheme(datenObj.theme);
    return {
      ok: true,
      config,
      theme,
      anzahlKonten: Array.isArray(config.accounts) ? config.accounts.length : 0,
    };
  } catch (e) {
    if (e && e.code === 'KEIN_SAFESTORAGE') return { ok: false, fehler: 'kein-safeStorage' };
    return { ok: false, fehler: e.message };
  }
}

module.exports = {
  exportiereContainer,
  importiereContainer,
  normalisiereConfig,
  normalisiereTheme,
  TYP,
  VERSION,
};
