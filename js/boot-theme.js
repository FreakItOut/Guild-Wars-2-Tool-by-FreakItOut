// ============================================================
// Theme vor dem ersten Zeichnen setzen
// ============================================================
// Der helle Modus wird aus theme.json geladen - das passiert erst
// spaeter. Ohne diese Zeile blitzt beim Start kurz das dunkle Design
// auf. Der Modus wird deshalb zusaetzlich in localStorage gemerkt.
(function () {
  try {
    if (localStorage.getItem('gw2-theme-mode') === 'light') {
      document.body.classList.add('light-mode');
    }
    if (localStorage.getItem('gw2-high-contrast') === '1') {
      document.body.classList.add('hochkontrast');
    }
    const s = Number(localStorage.getItem('gw2-ui-scale'));
    const scale = [90, 100, 110, 120, 130].includes(s) ? s : 100;
    const f = Number(localStorage.getItem('gw2-font'));
    const font = (f >= 0.7 && f <= 2) ? f : 1;
    document.documentElement.style.setProperty('--ui-scale', String(scale / 100));
    document.body.style.zoom = String(Math.round(font * (scale / 100) * 1000) / 1000);
  } catch (e) { /* localStorage kann gesperrt sein */ }
})();
