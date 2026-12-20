// ============================================================
// Einstellungen: Start & System
// ============================================================
// Autostart, minimierter Start, globale Hotkeys und der Schalter
// fuer die Wiederherstellung der Web-Reiter. Gespeichert wird in der
// Config (autostart, startMinimized, globalHotkeys); das Flag
// gw2-restore-tabs liegt wie gewuenscht im localStorage.

const SYSTEM_RESTORE_KEY = 'gw2-restore-tabs';

function ladeSystemFelder() {
  const cfg = (typeof config !== 'undefined' && config) ? config : {};
  const auto = document.getElementById('setAutostart');
  if (auto) auto.checked = !!cfg.autostart;
  const mini = document.getElementById('setStartMinimized');
  if (mini) mini.checked = !!cfg.startMinimized;
  const hotkeys = document.getElementById('setGlobalHotkeys');
  if (hotkeys) hotkeys.checked = !!cfg.globalHotkeys;
  const crash = document.getElementById('setCrashRestart');
  if (crash) crash.checked = !!cfg.crashRestart;
  const restore = document.getElementById('setWebRestoreTabs');
  if (restore) {
    let wert = null;
    try { wert = localStorage.getItem(SYSTEM_RESTORE_KEY); } catch (e) { logError('settings.felder', e); }
    restore.checked = typeof webRestoreAktiv === 'function' ? webRestoreAktiv(wert) : wert !== '0';
  }
}

function sammleSystemFelder() {
  const auto = document.getElementById('setAutostart');
  const mini = document.getElementById('setStartMinimized');
  const hotkeys = document.getElementById('setGlobalHotkeys');
  const crash = document.getElementById('setCrashRestart');
  return {
    autostart: !!(auto && auto.checked),
    startMinimized: !!(mini && mini.checked),
    globalHotkeys: !!(hotkeys && hotkeys.checked),
    crashRestart: !!(crash && crash.checked),
  };
}

function speichereWebRestoreEinstellung() {
  const restore = document.getElementById('setWebRestoreTabs');
  if (!restore) return;
  try {
    localStorage.setItem(SYSTEM_RESTORE_KEY, restore.checked ? '1' : '0');
  } catch (e) { logError('settings.felder', e); }
}

async function systemRefreshAufrufen() {
  try {
    if (typeof window !== 'undefined' && window.api && typeof window.api.systemRefresh === 'function') {
      await window.api.systemRefresh();
    }
  } catch (e) { logError('settings.dialog', e); }
}

if (typeof window !== 'undefined') {
  /* __exportiert */
  window.ladeSystemFelder = ladeSystemFelder;
  window.sammleSystemFelder = sammleSystemFelder;
  window.speichereWebRestoreEinstellung = speichereWebRestoreEinstellung;
  window.systemRefreshAufrufen = systemRefreshAufrufen;
}
