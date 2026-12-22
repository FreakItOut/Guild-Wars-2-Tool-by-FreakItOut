// ============================================================
// Darstellung: UI-Skalierung und hoher Kontrast
// ============================================================
const UI_SCALE_KEY = 'gw2-ui-scale';
const HIGH_CONTRAST_KEY = 'gw2-high-contrast';
let _ansichtScale = 100;

function ansichtScaleAusSpeicher() {
  try {
    const fromCfg = (typeof config !== 'undefined' && config) ? config.uiScale : undefined;
    if (fromCfg !== undefined && fromCfg !== null && String(fromCfg) !== '') {
      return (typeof uiScaleNormalisieren === 'function') ? uiScaleNormalisieren(fromCfg) : 100;
    }
    const w = localStorage.getItem(UI_SCALE_KEY);
    if (w !== null && String(w).trim() !== '') {
      return (typeof uiScaleNormalisieren === 'function') ? uiScaleNormalisieren(w) : 100;
    }
  } catch (e) { /* localStorage gesperrt */ }
  return _ansichtScale || 100;
}

function ansichtZoomAnwenden() {
  const font = (typeof holeSchriftGroesse === 'function')
    ? holeSchriftGroesse()
    : (function () { try { const f = Number(localStorage.getItem('gw2-font')); return (f >= 0.7 && f <= 2) ? f : 1; } catch (e) { return 1; } })();
  const scale = _ansichtScale || 100;
  try {
    document.documentElement.style.setProperty('--ui-scale', String(scale / 100));
    document.body.style.zoom = String(Math.round(font * (scale / 100) * 1000) / 1000);
  } catch (e) { logError('core.zustand', e); }
}

function ansichtHochkontrastAnwenden(an) {
  try {
    document.body.classList.toggle('hochkontrast', !!an);
    document.documentElement.classList.toggle('hochkontrast', !!an);
  } catch (e) { /* egal */ }
}

function ansichtAnwenden(cfg) {
  const c = cfg && typeof cfg === 'object' ? cfg : {};
  _ansichtScale = (typeof uiScaleNormalisieren === 'function') ? uiScaleNormalisieren(c.uiScale) : 100;
  const hc = c.highContrast === true;
  try { localStorage.setItem(UI_SCALE_KEY, String(_ansichtScale)); } catch (e) { /* egal */ }
  try { localStorage.setItem(HIGH_CONTRAST_KEY, hc ? '1' : '0'); } catch (e) { /* egal */ }
  ansichtHochkontrastAnwenden(hc);
  ansichtZoomAnwenden();
  return { uiScale: _ansichtScale, highContrast: hc };
}

if (typeof window !== 'undefined') {
  /* __exportiert */
  window.UI_SCALE_KEY = UI_SCALE_KEY;
  window.HIGH_CONTRAST_KEY = HIGH_CONTRAST_KEY;
  window.ansichtZoomAnwenden = ansichtZoomAnwenden;
  window.ansichtHochkontrastAnwenden = ansichtHochkontrastAnwenden;
  window.ansichtAnwenden = ansichtAnwenden;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { UI_SCALE_KEY, HIGH_CONTRAST_KEY, ansichtZoomAnwenden, ansichtHochkontrastAnwenden, ansichtAnwenden };
}
