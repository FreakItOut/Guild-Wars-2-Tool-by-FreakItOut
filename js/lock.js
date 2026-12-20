// ============================================================
// App-Sperre: Sperrbildschirm und Inaktivitaets-Erkennung
// ============================================================
// Die reine Logik liegt in js/lock-logik.js. Hier wird sie mit dem
// DOM verbunden: Vollflaechiges Overlay #lockScreen, Fokusfalle,
// Tastensperre und minutliche Pruefung der letzten Aktivitaet.

let _lockLogik = null;
let _lockTimer = null;
let _lockFokusVorher = null;
let _lockGebunden = false;

function lockScreenElement() {
  return document.getElementById('lockScreen');
}

function lockFokusInScreen() {
  const screen = lockScreenElement();
  const feld = document.getElementById('lockPasswort');
  if (feld && screen && !screen.classList.contains('hidden')) {
    try { feld.focus(); } catch (e) { logError('core.zustand', e); }
  }
}

function lockScreenAnzeigen() {
  const screen = lockScreenElement();
  if (!screen) return;
  if (!_lockFokusVorher) {
    _lockFokusVorher = document.activeElement && document.activeElement !== document.body
      ? document.activeElement : null;
  }
  screen.classList.remove('hidden');
  try { document.body.classList.add('lock-aktiv'); } catch (e) { /* egal */ }
  // Die App dahinter ist nicht mehr bedienbar (Overlay + inert).
  try {
    document.querySelectorAll('body > header, main, body > .modal, #errBanner').forEach(el => {
      if ('inert' in el) el.inert = true;
    });
  } catch (e) { logError('core.zustand', e); }
  const feld = document.getElementById('lockPasswort');
  const fehler = document.getElementById('lockFehler');
  if (feld) feld.value = '';
  if (fehler) fehler.textContent = '';
  setTimeout(lockFokusInScreen, 30);
}

function lockScreenVerstecken() {
  const screen = lockScreenElement();
  if (!screen) return;
  screen.classList.add('hidden');
  try { document.body.classList.remove('lock-aktiv'); } catch (e) { /* egal */ }
  try {
    document.querySelectorAll('body > header, main, body > .modal, #errBanner').forEach(el => {
      if ('inert' in el) el.inert = false;
    });
  } catch (e) { logError('core.zustand', e); }
  const feld = document.getElementById('lockPasswort');
  const fehler = document.getElementById('lockFehler');
  if (feld) feld.value = '';
  if (fehler) fehler.textContent = '';
  const ziel = _lockFokusVorher;
  _lockFokusVorher = null;
  if (ziel && ziel.isConnected && typeof ziel.focus === 'function') {
    try { ziel.focus(); } catch (e) { logError('core.zustand', e); }
  }
  if (_lockLogik) _lockLogik.aktivitaetMerken(Date.now());
}

function lockAktivitaetMerken() {
  if (!_lockLogik) return;
  if (_lockLogik.istGesperrt()) return;
  _lockLogik.aktivitaetMerken(Date.now());
}

function istGesperrt() {
  return !!(_lockLogik && _lockLogik.istGesperrt());
}

async function lockEntsperrenVersuchen() {
  const feld = document.getElementById('lockPasswort');
  const fehler = document.getElementById('lockFehler');
  if (!_lockLogik) return;
  const passwort = feld ? String(feld.value || '') : '';
  if (!passwort) {
    if (fehler) fehler.textContent = t('lock.empty');
    if (feld) feld.focus();
    return;
  }
  const r = await _lockLogik.entsperren(passwort);
  if (r && r.ok) {
    if (fehler) fehler.textContent = '';
    if (feld) feld.value = '';
    // Nach dem Entsperren beginnt die Inaktivitaetszeit neu.
    lockTimerNeuStarten();
    return;
  }
  const schluessel = (typeof passwortFehlerSchluessel === 'function' && passwortFehlerSchluessel(r && r.fehler))
    || 'lock.wrong';
  if (fehler) {
    const texte = {
      'pass.tooShort': 'lock.tooShort',
      'pass.noSafeStorage': 'lock.noSafeStorage',
      'pass.gesperrt': 'lock.gesperrt',
      'pass.vaultError': 'lock.vaultError',
    };
    fehler.textContent = t(texte[schluessel] || 'lock.wrong');
  }
  if (feld) {
    feld.value = '';
    try { feld.focus(); } catch (e) { /* egal */ }
  }
}

function lockTastaturBehandeln(e) {
  if (!istGesperrt()) return;
  const screen = lockScreenElement();
  if (!screen) return;
  const ziel = e.target;
  if (e.key === 'Tab') {
    if (typeof fokusFalleBehandeln === 'function') fokusFalleBehandeln(screen, e);
    return;
  }
  // Escape darf die Sperre nicht schliessen; Strg/Alt/Meta- und
  // Funktionstasten werden komplett abgefangen, bevor Kuerzel sie sehen.
  if (e.key === 'Escape' || e.ctrlKey || e.altKey || e.metaKey || /^F\d+$/.test(String(e.key || ''))) {
    e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  // Tasten ausserhalb des Sperrbildschirms landen nicht in der App.
  if (!screen.contains(ziel)) {
    e.preventDefault();
    e.stopImmediatePropagation();
    lockFokusInScreen();
  }
}

function lockPruefen() {
  if (!_lockLogik) return;
  if (_lockLogik.sollSperren(Date.now())) _lockLogik.sperren();
}

function lockTimerNeuStarten() {
  if (_lockLogik && !_lockLogik.istGesperrt()) _lockLogik.aktivitaetMerken(Date.now());
  if (_lockTimer) clearInterval(_lockTimer);
  _lockTimer = setInterval(() => {
    try { lockPruefen(); } catch (e) { logError('core.zustand', e); }
  }, 60000);
}

function bindeLockScreen() {
  if (_lockGebunden) return;
  _lockGebunden = true;
  const screen = lockScreenElement();
  const btn = document.getElementById('btnLockEntsperren');
  const feld = document.getElementById('lockPasswort');
  if (btn) btn.addEventListener('click', lockEntsperrenVersuchen);
  if (feld) {
    feld.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      e.stopPropagation();
      lockEntsperrenVersuchen();
    });
    feld.addEventListener('input', () => {
      const fehler = document.getElementById('lockFehler');
      if (fehler) fehler.textContent = '';
    });
  }
  // Klick auf den Hintergrund des Overlays soll nichts darunter ausloesen.
  if (screen) {
    screen.addEventListener('click', (e) => { if (e.target === screen) e.preventDefault(); });
  }
  document.addEventListener('mousemove', lockAktivitaetMerken, { passive: true });
  document.addEventListener('mousedown', lockAktivitaetMerken, { passive: true });
  document.addEventListener('touchstart', lockAktivitaetMerken, { passive: true });
  document.addEventListener('touchmove', lockAktivitaetMerken, { passive: true });
  document.addEventListener('keydown', lockAktivitaetMerken, true);
  window.addEventListener('keydown', lockTastaturBehandeln, true);
}

function startSperre() {
  if (_lockLogik) return Promise.resolve();
  const rohApi = (typeof window !== 'undefined' && window.api) ? window.api : {};
  const api = {
    lockStatus: typeof rohApi.lockStatus === 'function'
      ? () => window.api.lockStatus() : null,
    lockPruefen: typeof rohApi.lockPruefen === 'function'
      ? (pw) => window.api.lockPruefen(pw) : null,
    lockSperren: typeof rohApi.lockSperren === 'function'
      ? () => window.api.lockSperren() : null,
  };
  const cfg = (typeof config !== 'undefined' && config) ? config : null;
  _lockLogik = erstelleLockLogik(api, {
    config: cfg,
    onSperren: lockScreenAnzeigen,
    onEntsperren: lockScreenVerstecken,
    onFehler: (e) => logError('core.zustand', e),
  });
  // Zuerst der Stand aus der Config (falls die Abfrage noch laeuft).
  if (cfg) _lockLogik.statusSetzen({ eingerichtet: cfg.lockEnabled === true, timeoutMinuten: cfg.lockTimeoutMinutes });
  bindeLockScreen();
  if (!_lockTimer) lockTimerNeuStarten();
  return (async () => {
    const status = await _lockLogik.statusLaden();
    if (status.eingerichtet && !status.entsperrt) _lockLogik.sperren();
  })();
}

async function lockStatusAktualisieren() {
  if (!_lockLogik) return null;
  const cfg = (typeof config !== 'undefined' && config) ? config : null;
  let roh = null;
  try {
    if (typeof window !== 'undefined' && window.api && typeof window.api.lockStatus === 'function') {
      roh = await window.api.lockStatus();
    }
  } catch (e) { logError('core.zustand', e); }
  const status = _lockLogik.statusSetzen(roh || {
    eingerichtet: !!(cfg && cfg.lockEnabled),
    timeoutMinuten: cfg && cfg.lockTimeoutMinutes,
    entsperrt: true,
  });
  // Meldet der Hauptprozess einen gesperrten Vault, sperrt auch die Oberflaeche.
  if (status.eingerichtet && status.entsperrt === false && !_lockLogik.istGesperrt()) {
    _lockLogik.sperren();
  }
  return status;
}

function jetztSperren(timeoutMinuten) {
  if (!_lockLogik) return false;
  if (timeoutMinuten !== undefined) {
    _lockLogik.statusSetzen({
      eingerichtet: _lockLogik.zustand().eingerichtet,
      timeoutMinuten,
      entsperrt: true,
    });
  }
  const ok = _lockLogik.sperren();
  if (!ok && _lockLogik && typeof window !== 'undefined' && window.api
    && typeof window.api.lockSperren === 'function') {
    try {
      const r = window.api.lockSperren();
      if (r && typeof r.catch === 'function') r.catch(e => logError('core.zustand', e));
    } catch (e) { logError('core.zustand', e); }
  }
  return ok;
}

if (typeof window !== 'undefined') {
  /* __exportiert */
  window.startSperre = startSperre;
  window.istGesperrt = istGesperrt;
  window.jetztSperren = jetztSperren;
  window.lockStatusAktualisieren = lockStatusAktualisieren;
  window.lockPruefen = lockPruefen;
  window.lockEntsperrenVersuchen = lockEntsperrenVersuchen;
}
