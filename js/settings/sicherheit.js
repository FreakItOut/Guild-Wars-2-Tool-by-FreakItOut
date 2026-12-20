// ============================================================
// Einstellungen: Sicherheit (App-Sperre) und Lizenzhinweise
// ============================================================
// Die Sperre selbst liegt in js/lock-logik.js und js/lock.js.
// Hier werden Status, Timeout, Passwort-Dialog und der Lizenz-Dialog
// bedient.

let _sicherheitEingerichtet = false;

function sicherheitStatusAnzeigen(status) {
  const s = status && typeof status === 'object' ? status : {};
  const eingerichtet = !!s.eingerichtet;
  _sicherheitEingerichtet = eingerichtet;
  const timeout = (typeof lockTimeoutNormalisieren === 'function')
    ? lockTimeoutNormalisieren(s.timeoutMinuten)
    : ([5, 15, 30, 60, 120].includes(Number(s.timeoutMinuten)) ? Number(s.timeoutMinuten) : 15);
  const statusEl = document.getElementById('setLockStatus');
  if (statusEl) {
    statusEl.textContent = eingerichtet
      ? t('set.lockStatusOn').replace('{min}', timeout)
      : t('set.lockStatusOff');
  }
  const sel = document.getElementById('setLockTimeout');
  if (sel) sel.value = String(timeout);
  const setzen = document.getElementById('btnLockSetzen');
  if (setzen) {
    const key = eingerichtet ? 'set.lockChange' : 'set.lockSet';
    setzen.dataset.i18n = key;
    setzen.textContent = t(key);
  }
  const aus = document.getElementById('btnLockAus');
  if (aus) aus.style.display = eingerichtet ? '' : 'none';
  const jetzt = document.getElementById('btnLockJetzt');
  if (jetzt) jetzt.style.display = eingerichtet ? '' : 'none';
}

async function ladeSicherheitsStatus() {
  const cfg = (typeof config !== 'undefined' && config) ? config : {};
  let status = null;
  if (typeof window !== 'undefined' && window.api && typeof window.api.lockStatus === 'function') {
    try {
      status = await window.api.lockStatus();
    } catch (e) {
      logError('settings.dialog', e);
    }
  }
  if (!status || typeof status !== 'object') {
    status = {
      eingerichtet: !!cfg.lockEnabled,
      timeoutMinuten: cfg.lockTimeoutMinutes,
      entsperrt: true,
    };
  }
  sicherheitStatusAnzeigen(status);
  return status;
}

function sammleSicherheitsFelder() {
  const sel = document.getElementById('setLockTimeout');
  const n = Number(sel ? sel.value : 15);
  return { lockTimeoutMinutes: [5, 15, 30, 60, 120].includes(n) ? n : 15 };
}

async function sicherheitAktualisieren() {
  await ladeSicherheitsStatus();
  if (typeof lockStatusAktualisieren === 'function') {
    try { await lockStatusAktualisieren(); } catch (e) { logError('settings.dialog', e); }
  }
}

async function oeffnePasswortAktion(opts) {
  if (typeof passwortDialog !== 'function') return { ok: false, abgebrochen: true };
  return passwortDialog(opts);
}

async function sicherheitPasswortSetzen() {
  const info = document.getElementById('setLockInfo');
  if (info) info.textContent = '';
  if (_sicherheitEingerichtet) {
    const r = await oeffnePasswortAktion({
      titel: t('pass.titleChange'),
      text: t('pass.changeText'),
      modus: 'aendern',
      onSubmit: async (w) => {
        if (!window.api || typeof window.api.lockAendern !== 'function') return { ok: false, fehler: 'unbekannt' };
        const res = await window.api.lockAendern(w.alt, w.passwort);
        return (res && res.ok) ? { ok: true, wert: res } : { ok: false, fehler: (res && res.fehler) || 'falsch' };
      },
    });
    if (r && r.ok) {
      if (info) info.textContent = t('set.lockSaved');
      await sicherheitAktualisieren();
    }
    return;
  }
  const r = await oeffnePasswortAktion({
    titel: t('pass.titleSetup'),
    text: t('pass.setupText'),
    modus: 'zwei',
    onSubmit: async (w) => {
      if (!window.api || typeof window.api.lockEinrichten !== 'function') return { ok: false, fehler: 'unbekannt' };
      const res = await window.api.lockEinrichten(w.passwort);
      return (res && res.ok) ? { ok: true, wert: res } : { ok: false, fehler: (res && res.fehler) || 'unbekannt' };
    },
  });
  if (r && r.ok) {
    if (info) info.textContent = t('set.lockSaved');
    await sicherheitAktualisieren();
  }
}

async function sicherheitSperreDeaktivieren() {
  const info = document.getElementById('setLockInfo');
  if (info) info.textContent = '';
  const r = await oeffnePasswortAktion({
    titel: t('pass.titleDisable'),
    text: t('pass.disableText'),
    modus: 'eins',
    onSubmit: async (w) => {
      if (!window.api || typeof window.api.lockAus !== 'function') return { ok: false, fehler: 'unbekannt' };
      const res = await window.api.lockAus(w.passwort);
      return (res && res.ok) ? { ok: true, wert: res } : { ok: false, fehler: (res && res.fehler) || 'falsch' };
    },
  });
  if (r && r.ok) {
    if (info) info.textContent = t('set.lockDisabled');
    await sicherheitAktualisieren();
  }
}

function sicherheitJetztSperren() {
  const sel = document.getElementById('setLockTimeout');
  const min = Number(sel ? sel.value : 15);
  if (typeof jetztSperren === 'function') {
    jetztSperren(min);
    return;
  }
  // Rueckfall, falls die Sperr-Logik noch nicht bereit ist: der
  // Hauptprozess muss trotzdem sofort sperren.
  if (typeof window !== 'undefined' && window.api && typeof window.api.lockSperren === 'function') {
    try {
      const r = window.api.lockSperren();
      if (r && typeof r.catch === 'function') r.catch(e => logError('settings.dialog', e));
    } catch (e) { logError('settings.dialog', e); }
  }
}

async function oeffneLizenzDialog() {
  const modal = document.getElementById('licenseModal');
  const text = document.getElementById('licenseText');
  const close = document.getElementById('licenseClose');
  if (!modal || !text) return;
  text.textContent = t('set.licenseLoading');
  modalOeffnen(modal, close);
  try {
    if (!window.api || typeof window.api.lizenzen !== 'function') {
      text.textContent = t('set.licenseFailed').replace('{error}', '?');
      return;
    }
    const r = await window.api.lizenzen();
    const lizenz = (r && r.lizenz) || '';
    const hinweise = (r && r.hinweise) || '';
    const teile = [lizenz, hinweise].map(x => String(x || '').trim()).filter(Boolean);
    text.textContent = teile.length ? teile.join('\n\n') : t('set.licenseFailed').replace('{error}', '?');
  } catch (e) {
    logError('settings.dialog', e);
    text.textContent = t('set.licenseFailed').replace('{error}', (e && e.message) || String(e));
  }
}

(function bindeSicherheit() {
  const setzen = document.getElementById('btnLockSetzen');
  if (setzen) setzen.addEventListener('click', () => { sicherheitPasswortSetzen(); });
  const aus = document.getElementById('btnLockAus');
  if (aus) aus.addEventListener('click', () => { sicherheitSperreDeaktivieren(); });
  const jetzt = document.getElementById('btnLockJetzt');
  if (jetzt) jetzt.addEventListener('click', sicherheitJetztSperren);
  const lizenz = document.getElementById('btnLizenz');
  if (lizenz) lizenz.addEventListener('click', () => { oeffneLizenzDialog(); });
  const close = document.getElementById('licenseClose');
  if (close) close.addEventListener('click', () => modalSchliessen(document.getElementById('licenseModal')));
})();

if (typeof window !== 'undefined') {
  /* __exportiert */
  window.sicherheitStatusAnzeigen = sicherheitStatusAnzeigen;
  window.ladeSicherheitsStatus = ladeSicherheitsStatus;
  window.sammleSicherheitsFelder = sammleSicherheitsFelder;
  window.sicherheitAktualisieren = sicherheitAktualisieren;
  window.oeffnePasswortAktion = oeffnePasswortAktion;
  window.sicherheitPasswortSetzen = sicherheitPasswortSetzen;
  window.sicherheitSperreDeaktivieren = sicherheitSperreDeaktivieren;
  window.sicherheitJetztSperren = sicherheitJetztSperren;
  window.oeffneLizenzDialog = oeffneLizenzDialog;
}
