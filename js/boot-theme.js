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
  } catch (e) { /* localStorage kann gesperrt sein */ }
})();
