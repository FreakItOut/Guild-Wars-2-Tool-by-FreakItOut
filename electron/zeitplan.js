// ============================================================
// Tagesautomation (automatische Anmeldung zu einer Uhrzeit)
// ============================================================
// Reine naechsterLauf-Logik ohne Electron plus Scheduler. Der Planer
// laeuft im Hauptprozess alle 30 s (unref) und startet hoechstens
// einmal pro lokalem Tag.
const log = require('./logging');

function parseZeit(zeit) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(zeit === undefined || zeit === null ? '' : zeit).trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (!(h >= 0 && h <= 23 && mi >= 0 && mi <= 59)) return null;
  return { h, mi };
}

function naechsterLauf(zeit, jetzt) {
  const p = parseZeit(zeit);
  if (!p) return null;
  const basis = jetzt instanceof Date ? new Date(jetzt.getTime())
    : (jetzt !== undefined && jetzt !== null ? new Date(jetzt) : new Date());
  if (Number.isNaN(basis.getTime())) return null;
  const kandidat = new Date(basis.getFullYear(), basis.getMonth(), basis.getDate(), p.h, p.mi, 0, 0);
  if (kandidat.getTime() <= basis.getTime()) {
    kandidat.setDate(kandidat.getDate() + 1);
  }
  return kandidat;
}

function lokalesDatum(d) {
  const x = d instanceof Date ? d : new Date(d);
  const p = (n) => String(n).padStart(2, '0');
  return x.getFullYear() + '-' + p(x.getMonth() + 1) + '-' + p(x.getDate());
}

function zielHeute(zeit, jetzt) {
  const p = parseZeit(zeit);
  if (!p) return null;
  const d = jetzt instanceof Date ? jetzt : new Date(jetzt);
  if (Number.isNaN(d.getTime())) return null;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), p.h, p.mi, 0, 0);
}

function status(cfg, jetzt) {
  const c = cfg && typeof cfg === 'object' ? cfg : {};
  const enabled = c.autoLoginEnabled === true;
  const time = String(c.autoLoginTime || '00:05');
  const accountId = String(c.autoLoginAccountId || '');
  let naechsteMs = null;
  if (enabled) {
    const lauf = naechsterLauf(time, jetzt);
    if (lauf) naechsteMs = lauf.getTime();
  }
  return { enabled, time, accountId, naechsteMs };
}

async function pruefeJetzt(optionen) {
  const o = optionen || {};
  const jetzt = o.jetzt instanceof Date ? o.jetzt : (o.jetzt ? new Date(o.jetzt) : new Date());
  const loadConfig = typeof o.loadConfig === 'function' ? o.loadConfig : () => require('./config').loadConfig();
  const saveConfig = typeof o.saveConfig === 'function' ? o.saveConfig : (c) => require('./config').saveConfig(c);
  let cfg;
  try { cfg = loadConfig() || {}; } catch (e) { log.trotz(e, 'zeitplan.pruefen'); return { ok: false, fehler: e.message }; }
  if (cfg.autoLoginEnabled !== true) return { ok: true, uebersprungen: true, grund: 'aus' };
  const zeit = String(cfg.autoLoginTime || '');
  const ziel = zielHeute(zeit, jetzt);
  if (!ziel) return { ok: true, uebersprungen: true, grund: 'zeit-ungueltig' };
  const heute = lokalesDatum(jetzt);
  if (String(cfg.autoLoginLastDate || '') === heute) {
    return { ok: true, uebersprungen: true, grund: 'heute-schon' };
  }
  if (jetzt.getTime() < ziel.getTime()) {
    return { ok: true, uebersprungen: true, grund: 'zu-frueh' };
  }
  const accountId = String(cfg.autoLoginAccountId || '').trim();
  const konto = (cfg.accounts || []).find(a => a && a.id === accountId && !a.deletedAt);
  if (!accountId || !konto) {
    log.logHinweis('zeitplan.auto', 'Automatische Anmeldung uebersprungen: Konto fehlt');
    return { ok: true, uebersprungen: true, grund: 'kein-konto' };
  }
  let gesperrt = false;
  try {
    if (typeof o.istGesperrt === 'function') gesperrt = !!o.istGesperrt();
    else gesperrt = require('./vault').istGesperrt();
  } catch (e) { gesperrt = false; }
  if (gesperrt) {
    log.logHinweis('zeitplan.auto', 'Automatische Anmeldung uebersprungen: gesperrt');
    return { ok: true, uebersprungen: true, grund: 'gesperrt' };
  }
  let laeuft = false;
  try {
    if (typeof o.istLaeuft === 'function') laeuft = !!o.istLaeuft(accountId);
  } catch (e) { laeuft = false; }
  if (laeuft) {
    log.logHinweis('zeitplan.auto', 'Automatische Anmeldung uebersprungen: Konto laeuft bereits');
    return { ok: true, uebersprungen: true, grund: 'laeuft' };
  }
  // Merker setzen, bevor gestartet wird: kein Doppelstart bei Ueberlappung.
  const cfgNeu = loadConfig() || cfg;
  cfgNeu.autoLoginLastDate = heute;
  try { saveConfig(cfgNeu); } catch (e) { log.trotz(e, 'zeitplan.speichern'); }
  try {
    if (typeof o.starteKonto === 'function') {
      await Promise.resolve(o.starteKonto(accountId));
    }
  } catch (e) {
    log.trotz(e, 'zeitplan.start');
    return { ok: false, fehler: e.message, accountId };
  }
  log.logHinweis('zeitplan.auto', 'Automatische Anmeldung gestartet: ' + (konto.name || accountId));
  try {
    if (typeof o.meldeDesktop === 'function') {
      o.meldeDesktop('Automatische Anmeldung', 'GW2 wird fuer ' + (konto.name || accountId) + ' gestartet.');
    } else {
      const { Notification } = require('electron');
      if (Notification && Notification.isSupported && Notification.isSupported()) {
        new Notification({ title: 'Automatische Anmeldung', body: 'GW2 wird fuer ' + (konto.name || accountId) + ' gestartet.' }).show();
      }
    }
  } catch (e) { /* Meldung ist optional */ }
  return { ok: true, gestartet: true, accountId, name: konto.name || accountId };
}

let _timer = null;

function starteZeitplan(optionen) {
  stoppeZeitplan();
  const o = optionen || {};
  const intervall = Number.isFinite(Number(o.intervallMs)) ? Math.max(1000, Number(o.intervallMs)) : 30000;
  const lauf = () => {
    pruefeJetzt(o).catch(e => log.trotz(e, 'zeitplan.pruefen'));
  };
  _timer = setInterval(lauf, intervall);
  if (_timer && typeof _timer.unref === 'function') _timer.unref();
  return {
    stop: stoppeZeitplan,
    pruefen: lauf,
  };
}

function stoppeZeitplan() {
  if (_timer) { clearInterval(_timer); _timer = null; }
}

module.exports = {
  parseZeit,
  naechsterLauf,
  lokalesDatum,
  zielHeute,
  status,
  pruefeJetzt,
  starteZeitplan,
  stoppeZeitplan,
};
