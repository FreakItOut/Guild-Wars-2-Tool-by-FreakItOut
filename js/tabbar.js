// ============================================================
// Reiterleiste: Pfeile, Mausrad und Rand
// ============================================================
// 15 Reiter passen nicht in jede Fensterbreite. Ohne sichtbaren
// Hinweis blieben die hinteren Reiter unerreichbar.
function initTabbar() {
  const shell = document.querySelector('.tab-shell');
  if (!shell) return;
  const bar = shell.querySelector('.tab-bar');
  const links = document.getElementById('tabPrev');
  const rechts = document.getElementById('tabNext');
  if (!bar || !links || !rechts) return;

  const aktualisiere = () => {
    const max = Math.max(0, bar.scrollWidth - bar.clientWidth);
    links.hidden = max < 2 || bar.scrollLeft <= 1;
    rechts.hidden = max < 2 || bar.scrollLeft >= max - 1;
  };
  const schiebe = (richtung) => {
    const max = Math.max(0, bar.scrollWidth - bar.clientWidth);
    const ziel = Math.min(max, Math.max(0, bar.scrollLeft + richtung * Math.max(180, bar.clientWidth * 0.6)));
    bar.scrollLeft = ziel;
    setTimeout(aktualisiere, 50);
  };
  links.addEventListener('click', () => schiebe(-1));
  rechts.addEventListener('click', () => schiebe(1));
  bar.addEventListener('scroll', aktualisiere, { passive: true });
  window.addEventListener('resize', aktualisiere);
  // Mausrad ueber der Leiste scrollt horizontal - sonst muss der
  // Nutzer Shift halten, was niemand errät.
  bar.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    if (bar.scrollWidth <= bar.clientWidth) return;
    bar.scrollLeft += e.deltaY;
    e.preventDefault();
  }, { passive: false });
  // Ein aktiver Reiter ausserhalb des Sichtbereichs wird hereingeholt.
  bar.addEventListener('click', (e) => {
    if (e.target.closest('.tab-btn')) setTimeout(aktualisiere, 250);
  });
  aktualisiere();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initTabbar, { once: true });
} else {
  initTabbar();
}
