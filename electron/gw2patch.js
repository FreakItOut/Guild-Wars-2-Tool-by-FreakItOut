// ============================================================
// GW2-Patch-Erkennung
// ============================================================
// Erkennt anhand der GW2-EXE (mtime und optional Dateiversion) ein
// neues Spiel-Update. Reine Erkennungs-/Quittierlogik ist exportiert
// und ohne Electron testbar; die Laufzeit-Huelle legt einmalig eine
// Sicherung an, prueft lokal AddOns und meldet das Update.
const fs = require('fs');
const path = require('path');
const log = require('./logging');

const PATCH_NOTES_URL = 'https://wiki.guildwars2.com/wiki/Game_updates';
const TOLERANZ_MS = 60000;

function exePfad(cfg) {
  return String((cfg && cfg.gw2Exe) || '').trim();
}

function leseExeInfo(exe, deps) {
  try {
    const st = fs.statSync(String(exe || ''));
    if (!st.isFile()) return null;
    let version = '';
    try {
      if (deps && typeof deps.exeVersion === 'function') version = String(deps.exeVersion(exe) || '');
    } catch (e) { version = ''; }
    return { mtime: st.mtimeMs, version, groesse: st.size };
  } catch (e) {
    return null;
  }
}

// Reine Erkennung: liegt ein neues Update gegenueber dem zuletzt
// gesehenen Stand vor? seen=0 bedeutet: noch kein Stand bekannt
// (Erstinitialisierung, kein Fehlalarm).
function istNeuesUpdate(aktuell, gesehen, optionen) {
  const o = optionen || {};
  if (!(Number(aktuell) > 0)) return false;
  const alt = Number(gesehen) || 0;
  if (!(alt > 0)) return false;
  if (Number(aktuell) > alt + TOLERANZ_MS) return true;
  const vNeu = String(o.version || '').trim();
  const vAlt = String(o.geseheneVersion || '').trim();
  if (vNeu && vAlt && vNeu !== vAlt) return true;
  return false;
}

function quittiertSchluessel(open) {
  if (!open || typeof open !== 'object') return '';
  return String(open.version || '') + '|' + String(open.seitMs || '');
}

function status(cfg) {
  const c = cfg && typeof cfg === 'object' ? cfg : {};
  const open = (c.gw2PatchOpen && typeof c.gw2PatchOpen === 'object' && !Array.isArray(c.gw2PatchOpen))
    ? c.gw2PatchOpen : null;
  if (!open) return { offen: false, patchNotesUrl: PATCH_NOTES_URL };
  const key = quittiertSchluessel(open);
  if (c.gw2PatchQuittiert && String(c.gw2PatchQuittiert) === key) {
    return { offen: false, patchNotesUrl: PATCH_NOTES_URL };
  }
  const out = {
    offen: true,
    patchNotesUrl: PATCH_NOTES_URL,
    seitMs: Number(open.seitMs) || Date.now(),
  };
  if (open.version) out.version = String(open.version);
  if (open.backupName) out.backupName = String(open.backupName);
  if (open.addons && typeof open.addons === 'object' && !Array.isArray(open.addons)) out.addons = open.addons;
  if (open.hinweis) out.hinweis = String(open.hinweis);
  return out;
}

function quittiereConfig(cfg) {
  if (!cfg || typeof cfg !== 'object') return { ok: true };
  if (cfg.gw2PatchOpen && typeof cfg.gw2PatchOpen === 'object') {
    cfg.gw2PatchQuittiert = quittiertSchluessel(cfg.gw2PatchOpen);
  }
  cfg.gw2PatchOpen = null;
  return { ok: true };
}

function quittiere(cfg, speichern) {
  quittiereConfig(cfg);
  if (typeof speichern === 'function') {
    try { speichern(cfg); } catch (e) { /* egal */ }
  }
  return { ok: true };
}

function addonHinweise(deps) {
  try {
    const quelle = (deps && deps.addons) || require('./addons');
    const gefunden = quelle && typeof quelle.findeInstalliert === 'function'
      ? quelle.findeInstalliert() : { treffer: {} };
    const t = (gefunden && gefunden.treffer) || {};
    return {
      arcdps: t.arcdps ? 'installiert' : 'nicht installiert',
      blish: t.blish ? 'installiert' : 'nicht installiert',
    };
  } catch (e) {
    return { arcdps: 'unbekannt', blish: 'unbekannt' };
  }
}

function meldeDesktop(titel, text, deps) {
  try {
    if (deps && typeof deps.meldeDesktop === 'function') {
      deps.meldeDesktop(titel, text);
      return;
    }
    const { Notification } = require('electron');
    if (Notification && typeof Notification.isSupported === 'function' && Notification.isSupported()) {
      new Notification({ title: titel, body: text, icon: path.join(__dirname, '..', 'logo.png') }).show();
    }
  } catch (e) { /* Meldung ist optional */ }
}

function dateiName(pfad) {
  return String(pfad || '').split(/[\\/]/).filter(Boolean).pop() || '';
}

let _laeuft = false;

async function pruefeAufUpdate(optionen) {
  const o = optionen || {};
  if (_laeuft) return { ok: true, uebersprungen: true, grund: 'laeuft' };
  _laeuft = true;
  try {
    const loadConfig = typeof o.loadConfig === 'function' ? o.loadConfig : () => require('./config').loadConfig();
    const saveConfig = typeof o.saveConfig === 'function' ? o.saveConfig : (c) => require('./config').saveConfig(c);
    const cfg = loadConfig() || {};
    if (o.exe) cfg.gw2Exe = String(o.exe);
    const exe = exePfad(cfg);
    if (!exe) return { ok: true, geprueft: false, grund: 'kein-exe' };
    const deps = o.deps || {};
    const info = (deps.exeInfo && typeof deps.exeInfo === 'function')
      ? deps.exeInfo(exe) : leseExeInfo(exe, deps);
    if (!info || !(info.mtime > 0)) return { ok: true, geprueft: false, grund: 'keine-datei' };
    const gesehen = Number(cfg.gw2PatchSeenMtime) || 0;
    if (gesehen <= 0) {
      // Ersteinrichtung: aktuellen Stand als Basis merken, kein Fehlalarm.
      cfg.gw2PatchSeenMtime = info.mtime;
      cfg.gw2PatchSeenVersion = String(info.version || '');
      if (!cfg.gw2PatchQuittiert) cfg.gw2PatchQuittiert = '';
      if (cfg.gw2PatchOpen === undefined) cfg.gw2PatchOpen = null;
      try { saveConfig(cfg); } catch (e) { log.trotz(e, 'gw2patch.pruefen'); }
      return { ok: true, geprueft: true, neu: false, initialisiert: true };
    }
    const neu = istNeuesUpdate(info.mtime, gesehen, {
      version: info.version,
      geseheneVersion: cfg.gw2PatchSeenVersion,
    });
    if (!neu) return { ok: true, geprueft: true, neu: false };

    // Neuen Stand sofort merken, damit parallele Pruefungen/Neustarts
    // nicht doppelt eine Sicherung anlegen oder melden.
    cfg.gw2PatchSeenMtime = info.mtime;
    cfg.gw2PatchSeenVersion = String(info.version || '');
    cfg.gw2PatchQuittiert = '';
    cfg.gw2PatchOpen = null;
    try { saveConfig(cfg); } catch (e) { log.trotz(e, 'gw2patch.pruefen'); }

    // (1) Einmalige Sicherung mit Profilen (Fehler blockieren nicht).
    let backupName = '';
    let backupFehler = '';
    const backup = deps.backup || require('./backup');
    try {
      let r = null;
      if (typeof deps.erstelleBackup === 'function') {
        r = await deps.erstelleBackup();
      } else if (backup && typeof backup.erstelleZip === 'function') {
        r = await backup.erstelleZip(true, true);
      } else if (backup && typeof backup.sichereFallsNoetig === 'function') {
        r = await backup.sichereFallsNoetig(true, 'gw2-patch');
      }
      if (r && r.ok) {
        backupName = dateiName(r.ordner || r.name || '');
      } else {
        backupFehler = (r && (r.fehler || r.grund)) || 'fehlgeschlagen';
      }
    } catch (e) {
      backupFehler = e && e.message ? e.message : String(e);
      log.trotz(e, 'gw2patch.pruefen');
    }
    if (backupFehler) {
      log.logHinweis('gw2patch.pruefen', 'Sicherung nach Update fehlgeschlagen: ' + backupFehler);
    } else if (backupName) {
      log.logHinweis('gw2patch.pruefen', 'Sicherung nach GW2-Update angelegt: ' + backupName);
    }

    // (2) Lokale AddOn-Pruefung (ohne Netz, keine langen Haenger).
    const addons = addonHinweise(deps);

    // (3) Desktop-Hinweis ohne sensible Daten.
    meldeDesktop('GW2 wurde aktualisiert',
      'Guild Wars 2 hat ein Update erhalten. Sicherung und AddOns pruefen.', deps);

    // (4) Status fuer das Banner speichern.
    let hinweis = 'AddOns nach dem GW2-Update pruefen.';
    if (backupFehler) hinweis = 'Sicherung fehlgeschlagen: ' + backupFehler;
    const offen = {
      version: String(info.version || ''),
      seitMs: Number.isFinite(Number(o.jetzt)) ? Number(o.jetzt) : Date.now(),
      backupName,
      addons,
      hinweis,
    };
    const cfgNeu = loadConfig() || cfg;
    cfgNeu.gw2PatchSeenMtime = info.mtime;
    cfgNeu.gw2PatchSeenVersion = String(info.version || '');
    cfgNeu.gw2PatchQuittiert = '';
    cfgNeu.gw2PatchOpen = offen;
    try { saveConfig(cfgNeu); } catch (e) { log.trotz(e, 'gw2patch.pruefen'); }
    log.logHinweis('gw2patch.pruefen', 'GW2-Update erkannt' + (offen.version ? ' (' + offen.version + ')' : ''));
    return { ok: true, geprueft: true, neu: true, status: status(cfgNeu), backupName, addons };
  } catch (e) {
    log.trotz(e, 'gw2patch.pruefen');
    return { ok: false, fehler: e.message };
  } finally {
    _laeuft = false;
  }
}

// Beim App-Start verzoegert und ohne den Event-Loop zu blockieren.
function planeStartPruefung(optionen) {
  const o = optionen || {};
  const delay = Number.isFinite(Number(o.delayMs)) ? Math.max(0, Number(o.delayMs)) : 15000;
  const timer = setTimeout(() => {
    pruefeAufUpdate(o).catch(e => log.trotz(e, 'gw2patch.pruefen'));
  }, delay);
  if (timer && typeof timer.unref === 'function') timer.unref();
  return timer;
}

module.exports = {
  PATCH_NOTES_URL,
  TOLERANZ_MS,
  istNeuesUpdate,
  leseExeInfo,
  status,
  quittiereConfig,
  quittiere,
  addonHinweise,
  pruefeAufUpdate,
  planeStartPruefung,
};
