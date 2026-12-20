// ============================================================
// System: Autostart, CLI, Jump List und globale Hotkeys
// ============================================================
// Die Electron-Aufrufe passieren nur zur Laufzeit und sind mit
// try/catch abgesichert. Die reine Logik (Argumente, Namen, Aufgaben)
// ist ohne Electron testbar.
const log = require('./logging');

let _ctx = null;

// Ist der Hauptprozess gerade gesperrt? Dann duerfen Hotkeys, CLI und
// Tray keinen Login starten.
function istGesperrt() {
  try { return require('./vault').istGesperrt(); } catch (e) { return false; }
}

function autostartOptionen(cfg, env, execPath) {
  const umgebung = env || process.env || {};
  const exe = umgebung.PORTABLE_EXECUTABLE_FILE || execPath || process.execPath;
  const args = [];
  if (cfg && cfg.startMinimized) args.push('--minimiert');
  return {
    openAtLogin: !!(cfg && cfg.autostart),
    path: String(exe || ''),
    args,
  };
}

function setzeAutostart(cfg, opts) {
  const o = opts || {};
  const plattform = o.plattform || process.platform;
  if (plattform !== 'win32') return { ok: true, uebersprungen: true };
  try {
    const app = o.app || require('electron').app;
    if (!app || typeof app.setLoginItemSettings !== 'function') return { ok: false, fehler: 'kein-app' };
    const optionen = autostartOptionen(cfg, o.env || process.env, o.execPath || process.execPath);
    app.setLoginItemSettings({
      openAtLogin: optionen.openAtLogin,
      path: optionen.path,
      args: optionen.args,
    });
    return { ok: true, ...optionen };
  } catch (e) {
    log.trotz(e, 'system.autostart');
    return { ok: false, fehler: e.message };
  }
}

// Startargumente: --start-konto <Name-oder-ID> oder --start-konto=...
function parseStartKonto(argv) {
  const liste = Array.isArray(argv) ? argv.map(x => String(x === undefined || x === null ? '' : x)) : [];
  for (let i = 0; i < liste.length; i++) {
    const arg = liste[i].trim();
    const klein = arg.toLowerCase();
    if (klein === '--start-konto') {
      const wert = (liste[i + 1] || '').trim();
      if (wert) return wert.replace(/^"(.*)"$/, '$1');
      return '';
    }
    if (klein.startsWith('--start-konto=')) {
      return arg.slice('--start-konto='.length).trim().replace(/^"(.*)"$/, '$1');
    }
  }
  return '';
}

// Soll die App minimiert (nur im Tray) starten?
function minimiertStarten(argv, cfg) {
  const liste = Array.isArray(argv) ? argv.map(x => String(x || '').trim().toLowerCase()) : [];
  if (liste.some(a => a === '--minimiert' || a === '--minimiert=1' || a === '--minimiert=true')) return true;
  return !!(cfg && cfg.startMinimized);
}

function findeKonto(cfg, nameOderId) {
  const suche = String(nameOderId || '').trim();
  if (!suche) return null;
  const konten = ((cfg && cfg.accounts) || []).filter(a => a && !a.deletedAt);
  const lower = suche.toLowerCase();
  return konten.find(a => String(a.id || '') === suche)
    || konten.find(a => String(a.name || '').trim().toLowerCase() === lower)
    || null;
}

function jumpListEintraege(konten, exe) {
  const liste = (Array.isArray(konten) ? konten : []).filter(a => a && !a.deletedAt && String(a.name || '').trim());
  return liste.slice(0, 10).map(a => {
    const name = String(a.name || '').trim();
    const sicher = name.replace(/"/g, '');
    return {
      program: String(exe || ''),
      args: '--start-konto "' + sicher + '"',
      title: name,
      description: name,
    };
  });
}

function aktualisiereJumpList(cfg, opts) {
  const o = opts || {};
  const plattform = o.plattform || process.platform;
  if (plattform !== 'win32') return { ok: true, uebersprungen: true };
  try {
    const app = o.app || require('electron').app;
    if (!app || typeof app.setJumpList !== 'function') return { ok: false, fehler: 'kein-app' };
    const exe = o.exe || process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
    const aufgaben = jumpListEintraege((cfg && cfg.accounts) || [], exe);
    if (aufgaben.length) app.setJumpList([{ type: 'tasks', items: aufgaben }]);
    else app.setJumpList([]);
    return { ok: true, anzahl: aufgaben.length };
  } catch (e) {
    log.trotz(e, 'system.jumplist');
    return { ok: false, fehler: e.message };
  }
}

function hotkeyFuer(index) {
  const n = Number(index) + 1;
  if (!(n >= 1 && n <= 9)) return '';
  return 'Control+Alt+' + n;
}

function meldeHotkeysAb(opts) {
  const o = opts || {};
  try {
    const gs = o.globalShortcut || require('electron').globalShortcut;
    if (gs && typeof gs.unregisterAll === 'function') gs.unregisterAll();
  } catch (e) {
    log.trotz(e, 'system.hotkey');
  }
}

// Globale Hotkeys registrieren: Control+Alt+1..9 fuer die ersten 9 Konten.
function registriereHotkeys(ctx, opts) {
  const o = opts || {};
  const quelle = ctx || _ctx || {};
  meldeHotkeysAb(o);
  let cfg = {};
  try { cfg = typeof quelle.loadConfig === 'function' ? quelle.loadConfig() : (quelle.cfg || {}); } catch (e) { cfg = {}; }
  if (cfg.globalHotkeys === false) return { ok: true, anzahl: 0, aus: true };
  let gs = null;
  try { gs = o.globalShortcut || require('electron').globalShortcut; } catch (e) { gs = null; }
  if (!gs || typeof gs.register !== 'function') return { ok: false, fehler: 'kein-shortcut', anzahl: 0 };
  const konten = ((cfg && cfg.accounts) || []).filter(a => a && !a.deletedAt && a.id).slice(0, 9);
  let anzahl = 0;
  const registriert = [];
  for (let i = 0; i < konten.length; i++) {
    const taste = hotkeyFuer(i);
    if (!taste) continue;
    const konto = konten[i];
    try {
      const ok = gs.register(taste, () => {
        try {
          if (istGesperrt()) { log.logHinweis('system.hotkey', 'Hotkey ignoriert: gesperrt'); return; }
          if (typeof quelle.kontoUmschalten === 'function') quelle.kontoUmschalten(konto.id);
        } catch (e) { log.trotz(e, 'system.hotkey'); }
      });
      if (ok) { anzahl++; registriert.push({ taste, id: konto.id }); }
      else log.logHinweis('system.hotkey', 'Hotkey bereits belegt: ' + taste);
    } catch (e) {
      log.trotz(e, 'system.hotkey');
    }
  }
  return { ok: true, anzahl, registriert };
}

// Konto per Name oder ID aus der Kommandozeile starten.
function starteKontoAusArgumenten(argv, ctx) {
  let wunsch = '';
  try { wunsch = parseStartKonto(argv); } catch (e) { wunsch = ''; }
  if (!wunsch) return { ok: false, grund: 'kein-argument' };
  const quelle = ctx || _ctx || {};
  let cfg = {};
  try {
    cfg = typeof quelle.loadConfig === 'function' ? quelle.loadConfig() : {};
  } catch (e) {
    log.trotz(e, 'system.startkonto');
    return { ok: false, fehler: e.message };
  }
  if (istGesperrt()) {
    log.logHinweis('system.startkonto', 'Start per Argument ignoriert: gesperrt');
    return { ok: false, grund: 'gesperrt' };
  }
  const konto = findeKonto(cfg, wunsch);
  if (!konto) {
    log.logHinweis('system.startkonto', 'Unbekanntes Konto: ' + wunsch);
    return { ok: false, grund: 'unbekannt', name: wunsch };
  }
  try {
    if (typeof quelle.trayAktion === 'function') quelle.trayAktion(konto.id, 'start');
    return { ok: true, id: konto.id, name: konto.name || konto.id };
  } catch (e) {
    log.trotz(e, 'system.startkonto');
    return { ok: false, fehler: e.message };
  }
}

// Alles neu anwenden (Start und IPC system:refresh).
function wendeAllesAn(opts) {
  const o = opts || {};
  const quelle = o.ctx || _ctx || {};
  let cfg = {};
  try {
    cfg = typeof quelle.loadConfig === 'function' ? quelle.loadConfig() : (quelle.cfg || {});
  } catch (e) {
    cfg = {};
  }
  const autostart = setzeAutostart(cfg, o);
  const jumplist = aktualisiereJumpList(cfg, o);
  const hotkeys = o.mitHotkeys === false ? null : registriereHotkeys(quelle, o);
  return { ok: true, autostart, jumplist, hotkeys };
}

function initialisiere(ctx, opts) {
  _ctx = ctx || {};
  return wendeAllesAn({ ...(opts || {}), ctx: _ctx });
}

function istAktiv() {
  return !!_ctx;
}

function systemRefresh(opts) {
  return wendeAllesAn(opts || {});
}

// Hook aus saveConfig: Autostart und Jump List aktuell halten.
function nachConfigGespeichert(cfg) {
  if (!_ctx) return { ok: true, uebersprungen: true };
  try {
    const autostart = setzeAutostart(cfg || {});
    const jumplist = aktualisiereJumpList(cfg || {});
    return { ok: true, autostart, jumplist };
  } catch (e) {
    log.trotz(e, 'system.speichern');
    return { ok: false, fehler: e.message };
  }
}

module.exports = {
  autostartOptionen,
  setzeAutostart,
  parseStartKonto,
  minimiertStarten,
  findeKonto,
  jumpListEintraege,
  aktualisiereJumpList,
  hotkeyFuer,
  meldeHotkeysAb,
  registriereHotkeys,
  starteKontoAusArgumenten,
  wendeAllesAn,
  initialisiere,
  istAktiv,
  systemRefresh,
  nachConfigGespeichert,
};
