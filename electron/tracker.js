// ============================================================
// Tracking-/Werbeblocker fuer die Web-Reiter
// ============================================================
// Reines Modul ohne Electron: erkennt bekannte Analyse-/Werbdomains
// und registriert in einer Webview-Session einen onBeforeRequest-
// Handler. Normale GW2- und allgemeine Seiten (z. B. guildwars2.com
// oder google.com selbst) werden nicht blockiert.
const TRACKER_DOMAINS = [
  'google-analytics.com',
  'googletagmanager.com',
  'doubleclick.net',
  'googlesyndication.com',
  'googleadservices.com',
  '2mdn.net',
  'connect.facebook.net',
  'facebook.net',
  'scorecardresearch.com',
  'hotjar.com',
  'clarity.ms',
  'bat.bing.com',
  'ads-twitter.com',
  'static.ads-twitter.com',
  'amazon-adsystem.com',
  'taboola.com',
  'outbrain.com',
  'quantserve.com',
  'adnxs.com',
  'mc.yandex.ru',
  'metrika.yandex.ru',
  'adroll.com',
  'rubiconproject.com',
  'pubmatic.com',
  'openx.net',
  'casalemedia.com',
  'moatads.com',
  'serving-sys.com',
  'flashtalking.com',
  'adsafeprotected.com',
  'krxd.net',
  'demdex.net',
  'everesttech.net',
  'bluekai.com',
  'exelator.com',
  'agkn.com',
  'tapad.com',
  'zemanta.com',
  'mgid.com',
  'revcontent.com',
  'sharethrough.com',
  'spotxchange.com',
  'yieldmo.com',
  'teads.tv',
  'smartadserver.com',
  'adform.net',
];

// Pfadbezogene Regeln (Host allein wuerde zu viel blockieren).
const TRACKER_PFADE = [
  { host: 'yandex.ru', pfad: '/metrika' },
  { host: 'facebook.com', pfad: '/tr' },
];

function hostPasst(host, domain) {
  const h = String(host || '').toLowerCase();
  const d = String(domain || '').toLowerCase();
  if (!h || !d) return false;
  return h === d || h.endsWith('.' + d);
}

function normalisiereAllowlist(allowlist) {
  const out = new Set();
  const liste = Array.isArray(allowlist)
    ? allowlist
    : (typeof allowlist === 'string' ? allowlist.split(/[,;\s]+/) : []);
  for (const roh of liste) {
    if (typeof roh !== 'string') continue;
    let text = roh.trim().toLowerCase();
    if (!text) continue;
    try {
      if (text.includes('://')) text = new URL(text).hostname;
      else if (/[/?#]/.test(text)) text = text.split(/[/?#]/)[0];
    } catch (e) { continue; }
    text = text.replace(/^\*\./, '').replace(/^\.+/, '').replace(/:\d+$/, '').replace(/\.+$/, '');
    if (!text || !/^[a-z0-9.-]+$/.test(text) || text.includes('..') || text.startsWith('.') || text.endsWith('.')) continue;
    out.add(text);
  }
  return out;
}

function istTrackerUrl(url, allowlist) {
  let u;
  try {
    u = new URL(String(url || ''));
  } catch (e) {
    return false;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  const host = String(u.hostname || '').toLowerCase().replace(/\.$/, '');
  if (!host) return false;
  // Allowlist: Host gleich oder Subdomain eines erlaubten Hosts.
  if (allowlist) {
    const erlaubt = allowlist instanceof Set ? allowlist : normalisiereAllowlist(allowlist);
    for (const a of erlaubt) {
      if (hostPasst(host, a)) return false;
    }
  }
  for (const domain of TRACKER_DOMAINS) {
    if (hostPasst(host, domain)) return true;
  }
  // criteo.* (z. B. static.criteo.net, criteo.com)
  if (/(^|\.)criteo\.[a-z0-9.-]+$/i.test(host)) return true;
  const pfad = String(u.pathname || '').toLowerCase();
  for (const regel of TRACKER_PFADE) {
    if (!hostPasst(host, regel.host)) continue;
    if (pfad === regel.pfad || pfad.startsWith(regel.pfad + '/') || pfad.startsWith(regel.pfad + '?')) return true;
  }
  return false;
}

const _registrierteSessions = new WeakSet();
let _blockiertGesamt = 0;
let _zuletztGeloggt = 0;

function registriereTrackerSchutz(ses, opts) {
  const o = opts || {};
  try {
    if (!ses || !ses.webRequest || typeof ses.webRequest.onBeforeRequest !== 'function') return false;
    if (_registrierteSessions.has(ses)) return false;
    const log = o.log || (() => { try { return require('./logging'); } catch (e) { return null; } })();
    const holeConfig = () => {
      try {
        if (typeof o.loadConfig === 'function') return o.loadConfig();
        return require('./config').loadConfig();
      } catch (e) {
        if (log && typeof log.trotz === 'function') log.trotz(e, 'tracker.schutz');
        return null;
      }
    };
    ses.webRequest.onBeforeRequest((details, callback) => {
      let blockieren = false;
      try {
        const cfg = holeConfig();
        blockieren = !!(cfg && cfg.blockTrackers !== false);
        if (blockieren && details && istTrackerUrl(details.url, cfg && cfg.trackerAllowlist)) {
          _blockiertGesamt++;
          const jetzt = Date.now();
          if (log && typeof log.logHinweis === 'function' && (jetzt - _zuletztGeloggt > 60000)) {
            _zuletztGeloggt = jetzt;
            let host = '';
            try { host = new URL(String(details.url)).hostname; } catch (e) { host = ''; }
            log.logHinweis('tracker.block', 'Tracker blockiert (' + _blockiertGesamt + ' gesamt): ' + host);
          }
          if (typeof callback === 'function') callback({ cancel: true });
          return;
        }
      } catch (e) {
        if (log && typeof log.trotz === 'function') log.trotz(e, 'tracker.schutz');
      }
      if (typeof callback === 'function') callback({});
    });
    _registrierteSessions.add(ses);
    return true;
  } catch (e) {
    try {
      const log = o.log || require('./logging');
      if (log && typeof log.trotz === 'function') log.trotz(e, 'tracker.schutz');
    } catch (e2) { /* egal */ }
    return false;
  }
}

module.exports = {
  TRACKER_DOMAINS,
  TRACKER_PFADE,
  normalisiereAllowlist,
  istTrackerUrl,
  registriereTrackerSchutz,
};
