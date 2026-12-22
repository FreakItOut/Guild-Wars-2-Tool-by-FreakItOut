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
  const loginAuto = document.getElementById('setLoginAutoDetect');
  if (loginAuto) loginAuto.checked = cfg.loginAutoDetect !== false;
  const tracker = document.getElementById('setBlockTrackers');
  if (tracker) tracker.checked = cfg.blockTrackers !== false;
  const uiScale = document.getElementById('setUiScale');
  if (uiScale) uiScale.value = String((typeof uiScaleNormalisieren === 'function') ? uiScaleNormalisieren(cfg.uiScale) : 100);
  const hc = document.getElementById('setHighContrast');
  if (hc) hc.checked = cfg.highContrast === true;
  // Anmeldung: Tracker-Ausnahmen und Speicherbudget.
  const allow = document.getElementById('setTrackerAllowlist');
  if (allow) {
    const text = (typeof trackerAllowlistText === 'function')
      ? trackerAllowlistText(cfg.trackerAllowlist)
      : (Array.isArray(cfg.trackerAllowlist) ? cfg.trackerAllowlist.join(', ') : '');
    allow.value = text;
    const info = document.getElementById('setTrackerAllowlistInfo');
    if (info) info.textContent = '';
  }
  const budget = document.getElementById('setWebMemoryBudget');
  if (budget) {
    const b = (typeof webMemoryBudgetNormalisieren === 'function') ? webMemoryBudgetNormalisieren(cfg.webMemoryBudgetMb) : 0;
    budget.value = String(Number.isFinite(b) ? b : 0);
  }
  // Automatische Anmeldung.
  const alAktiv = document.getElementById('setAutoLoginEnabled');
  if (alAktiv) alAktiv.checked = cfg.autoLoginEnabled === true;
  const alZeit = document.getElementById('setAutoLoginTime');
  if (alZeit) alZeit.value = (typeof autoLoginTimeNormalisieren === 'function') ? autoLoginTimeNormalisieren(cfg.autoLoginTime) : '00:05';
  const alKonto = document.getElementById('setAutoLoginAccount');
  if (alKonto) {
    const escFn = (typeof esc === 'function') ? esc : (s => String(s === undefined || s === null ? '' : s));
    const konten = (Array.isArray(cfg.accounts) ? cfg.accounts : []).filter(a => a && !a.deletedAt);
    const optionen = ['<option value="">' + escFn(t('set.autoLoginAccountActive')) + '</option>'].concat(
      konten.map(a => '<option value="' + escFn(a.id || '') + '">' + escFn(a.name || a.id || '?') + '</option>'));
    alKonto.innerHTML = optionen.join('');
    const gewaehlt = String(cfg.autoLoginAccountId || '');
    alKonto.value = konten.some(a => String(a.id) === gewaehlt) ? gewaehlt : '';
  }
  autoLoginStatusAktualisieren();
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
  const loginAuto = document.getElementById('setLoginAutoDetect');
  const tracker = document.getElementById('setBlockTrackers');
  const uiSel = document.getElementById('setUiScale');
  const hc = document.getElementById('setHighContrast');
  const allowFeld = document.getElementById('setTrackerAllowlist');
  let allowlist = [];
  if (allowFeld) {
    const norm = (typeof trackerAllowlistNormalisieren === 'function')
      ? trackerAllowlistNormalisieren(allowFeld.value)
      : { gueltig: [], ungueltig: [] };
    allowlist = norm.gueltig;
    const info = document.getElementById('setTrackerAllowlistInfo');
    if (info) {
      info.textContent = norm.ungueltig.length
        ? t('set.trackerAllowlistInvalid').replace('{list}', norm.ungueltig.join(', '))
        : '';
    }
    allowFeld.value = allowlist.join(', ');
  }
  const budgetFeld = document.getElementById('setWebMemoryBudget');
  const budget = budgetFeld
    ? ((typeof webMemoryBudgetNormalisieren === 'function') ? webMemoryBudgetNormalisieren(budgetFeld.value) : Number(budgetFeld.value))
    : 0;
  const alAktiv = document.getElementById('setAutoLoginEnabled');
  const alZeit = document.getElementById('setAutoLoginTime');
  const alKonto = document.getElementById('setAutoLoginAccount');
  return {
    autostart: !!(auto && auto.checked),
    startMinimized: !!(mini && mini.checked),
    globalHotkeys: !!(hotkeys && hotkeys.checked),
    crashRestart: !!(crash && crash.checked),
    loginAutoDetect: loginAuto ? !!loginAuto.checked : true,
    blockTrackers: tracker ? !!tracker.checked : true,
    uiScale: (typeof uiScaleNormalisieren === 'function') ? uiScaleNormalisieren(uiSel ? uiSel.value : 100) : 100,
    highContrast: !!(hc && hc.checked),
    trackerAllowlist: allowlist,
    webMemoryBudgetMb: Number.isFinite(budget) ? budget : 0,
    autoLoginEnabled: !!(alAktiv && alAktiv.checked),
    autoLoginTime: (typeof autoLoginTimeNormalisieren === 'function') ? autoLoginTimeNormalisieren(alZeit ? alZeit.value : '00:05') : '00:05',
    autoLoginAccountId: alKonto ? String(alKonto.value || '') : '',
  };
}

function systemNeueFelderPruefen() {
  const feld = document.getElementById('setWebMemoryBudget');
  if (!feld) return { ok: true, feld: '', key: '', hinweis: '' };
  const norm = (typeof webMemoryBudgetNormalisieren === 'function')
    ? webMemoryBudgetNormalisieren(feld.value)
    : (String(feld.value).trim() === '' ? 0 : Number(feld.value));
  if (!Number.isFinite(norm) || norm < 0 || norm > 4000) {
    return { ok: false, feld: 'setWebMemoryBudget', key: 'set.webMemoryBudgetInvalid', hinweis: 'set.webMemoryBudgetHint' };
  }
  return { ok: true, feld: '', key: '', hinweis: '' };
}

function systemNeueFelderValidieren() {
  const pruef = systemNeueFelderPruefen();
  if (pruef.ok) return true;
  if (typeof showError === 'function') showError(t(pruef.key), t(pruef.hinweis));
  const feld = document.getElementById(pruef.feld);
  if (feld) feld.focus();
  return false;
}

async function autoLoginStatusAktualisieren() {
  const el = document.getElementById('setAutoLoginStatus');
  if (!el) return;
  el.textContent = '';
  if (typeof window === 'undefined' || !window.api || typeof window.api.scheduleStatus !== 'function') return;
  try {
    const st = await window.api.scheduleStatus();
    if (!st || !st.enabled) { el.textContent = t('set.autoLoginOff'); return; }
    const zeit = st.naechsteMs ? new Date(Number(st.naechsteMs)).toLocaleString() : '?';
    el.textContent = t('set.autoLoginNext').replace('{time}', zeit);
  } catch (e) { /* Status ist optional */ }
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
    if (typeof ansichtAnwenden === 'function') ansichtAnwenden(config || {});
  } catch (e) { /* egal */ }
  try {
    if (typeof window !== 'undefined' && window.api && typeof window.api.systemRefresh === 'function') {
      await window.api.systemRefresh();
    }
  } catch (e) { logError('settings.dialog', e); }
  if (typeof autoLoginStatusAktualisieren === 'function') autoLoginStatusAktualisieren();
}

if (typeof window !== 'undefined') {
  /* __exportiert */
  window.ladeSystemFelder = ladeSystemFelder;
  window.sammleSystemFelder = sammleSystemFelder;
  window.speichereWebRestoreEinstellung = speichereWebRestoreEinstellung;
  window.systemRefreshAufrufen = systemRefreshAufrufen;
  window.systemNeueFelderPruefen = systemNeueFelderPruefen;
  window.systemNeueFelderValidieren = systemNeueFelderValidieren;
  window.autoLoginStatusAktualisieren = autoLoginStatusAktualisieren;
}
