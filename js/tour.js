// ============================================================
// Rundgang beim ersten Start (Overlay mit 4 Schritten)
// ============================================================
let _tourIndex = 0;
let _tourOffen = false;
let _tourFokusVorher = null;
let _tourGebunden = false;

function tourAktualisieren() {
  if (!_tourOffen) return;
  const index = (typeof tourSchrittNormalisieren === 'function') ? tourSchrittNormalisieren(_tourIndex) : _tourIndex;
  _tourIndex = index;
  const schritt = (typeof TOUR_SCHRITTE !== 'undefined' && TOUR_SCHRITTE[index]) || { titelKey: 'tour.step1Title', textKey: 'tour.step1Text' };
  const steps = (typeof TOUR_SCHRITTE !== 'undefined') ? TOUR_SCHRITTE.length : 4;
  const stepEl = document.getElementById('tourStep');
  const titelEl = document.getElementById('tourTitle');
  const textEl = document.getElementById('tourText');
  const back = document.getElementById('tourBack');
  const next = document.getElementById('tourNext');
  const done = document.getElementById('tourDone');
  const skip = document.getElementById('tourSkip');
  if (stepEl) stepEl.textContent = t('tour.step').replace('{i}', index + 1).replace('{n}', steps);
  if (titelEl) titelEl.textContent = t(schritt.titelKey);
  if (textEl) textEl.textContent = t(schritt.textKey);
  if (back) {
    back.style.display = index > 0 ? '' : 'none';
    back.textContent = t('tour.back');
  }
  if (next) {
    next.style.display = index < steps - 1 ? '' : 'none';
    next.textContent = t('tour.next');
  }
  if (done) {
    done.style.display = index >= steps - 1 ? '' : 'none';
    done.textContent = t('tour.done');
  }
  if (skip) skip.textContent = t('tour.skip');
}

function tourFokusSetzen() {
  const overlay = document.getElementById('tourOverlay');
  if (!overlay) return;
  const ziel = overlay.querySelector('#tourNext:not([style*="none"]), #tourDone:not([style*="none"]), button:not([style*="none"])');
  try { if (ziel && ziel.focus) ziel.focus(); else overlay.focus(); } catch (e) { /* egal */ }
}

function tourStarten(manuell) {
  const overlay = document.getElementById('tourOverlay');
  if (!overlay) return false;
  if (!_tourOffen) {
    _tourFokusVorher = (document.activeElement && document.activeElement !== document.body) ? document.activeElement : null;
    _tourOffen = true;
    _tourIndex = 0;
    overlay.classList.remove('hidden');
    if (!_tourGebunden) tourBinden();
    tourAktualisieren();
    tourFokusSetzen();
    return true;
  }
  return false;
}

async function tourBeenden(gespeichert) {
  const overlay = document.getElementById('tourOverlay');
  if (overlay) overlay.classList.add('hidden');
  _tourOffen = false;
  if (gespeichert !== false) {
    try {
      if (typeof config !== 'undefined' && config) config.tourDone = true;
      if (typeof window !== 'undefined' && window.api && typeof window.api.setConfig === 'function') {
        const neu = await window.api.setConfig({ tourDone: true });
        if (typeof config !== 'undefined' && config) config = Object.assign({}, config, neu || {}, { tourDone: true });
      }
    } catch (e) { logError('settings.dialog', e); }
  }
  const ziel = _tourFokusVorher;
  _tourFokusVorher = null;
  if (ziel && ziel.isConnected && typeof ziel.focus === 'function') {
    try { ziel.focus(); } catch (e) { /* egal */ }
  }
}

function tourWeiter() {
  const steps = (typeof TOUR_SCHRITTE !== 'undefined') ? TOUR_SCHRITTE.length : 4;
  if (_tourIndex >= steps - 1) { tourBeenden(true); return; }
  _tourIndex++;
  tourAktualisieren();
  tourFokusSetzen();
}

function tourZurueck() {
  if (_tourIndex <= 0) return;
  _tourIndex--;
  tourAktualisieren();
  tourFokusSetzen();
}

function tourBinden() {
  if (_tourGebunden) return;
  _tourGebunden = true;
  const btn = (id, fn) => {
    const b = document.getElementById(id);
    if (b) b.addEventListener('click', fn);
  };
  btn('tourNext', tourWeiter);
  btn('tourBack', tourZurueck);
  btn('tourDone', () => tourBeenden(true));
  btn('tourSkip', () => tourBeenden(true));
  btn('btnTourStart', () => { const o = document.getElementById('settingsModal'); if (o && !o.classList.contains('hidden')) modalSchliessen(o); tourStarten(true); });
  document.addEventListener('keydown', (e) => {
    if (!_tourOffen) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      tourBeenden(true);
      return;
    }
    if (e.key === 'Tab') {
      const overlay = document.getElementById('tourOverlay');
      if (overlay && typeof fokusFalleBehandeln === 'function') fokusFalleBehandeln(overlay, e);
    }
  }, true);
}

function startTourAutomatisch() {
  try {
    if (typeof tourSollStarten !== 'function') return false;
    const cfg = (typeof config !== 'undefined' && config) ? config : null;
    const offen = document.querySelectorAll('.modal:not(.hidden)').length;
    const gesperrt = (typeof istGesperrt === 'function' && istGesperrt());
    if (!tourSollStarten(cfg, offen, gesperrt)) return false;
    return tourStarten(false);
  } catch (e) { logError('settings.dialog', e); return false; }
}

if (typeof document !== 'undefined' && document.getElementById && document.getElementById('tourOverlay')) tourBinden();

if (typeof window !== 'undefined') {
  /* __exportiert */
  window.tourAktualisieren = tourAktualisieren;
  window.tourStarten = tourStarten;
  window.tourBeenden = tourBeenden;
  window.startTourAutomatisch = startTourAutomatisch;
}
