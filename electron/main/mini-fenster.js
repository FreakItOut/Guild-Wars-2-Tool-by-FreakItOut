// ============================================================
// Das Skript im Mini-Fenster des Event-Timers
// ============================================================
// Kein require: Das Fenster laeuft mit nodeIntegration:false. Die
// Daten kommen ueber window.api aus dem Preload.
let liste = [];
let texte = {
  title: 'Event-Timer',
  close: 'Schließen',
  hint: 'Aktualisiert automatisch',
  empty: 'Kein Zeitplan',
};

function text(s) {
  return String(s === undefined || s === null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function zeichnen() {
  const ziel = document.getElementById('liste');
  if (!ziel) return;
  if (!liste.length) {
    ziel.innerHTML = '<div class="leer">' + text(texte.empty) + '</div>';
    return;
  }
  ziel.innerHTML = liste.map(e => {
    const aktiv = !!e.aktiv;
    const bald = !aktiv && e.minuten != null && e.minuten <= 5;
    return '<div class="eintrag' + (aktiv ? ' laeuft' : (bald ? ' bald' : '')) + '">'
      + '<div><span class="name">' + text(e.name) + '</span>'
      + '<span class="zone">' + text(e.zone) + '</span></div>'
      + '<span class="zeit">' + text(e.zeit) + '</span>'
      + '</div>';
  }).join('');
}

function texteSetzen(d) {
  const roh = d || {};
  for (const k of Object.keys(texte)) {
    if (typeof roh[k] === 'string' && roh[k]) texte[k] = roh[k];
  }
  document.title = texte.title;
  const titel = document.getElementById('titel');
  if (titel) titel.textContent = texte.title;
  const fuss = document.getElementById('fuss');
  if (fuss) fuss.textContent = texte.hint;
  const knopf = document.getElementById('schliessen');
  if (knopf) knopf.setAttribute('aria-label', texte.close);
  zeichnen();
}

const knopf = document.getElementById('schliessen');
if (knopf) knopf.addEventListener('click', () => {
  if (window.api && window.api.miniSchliessen) window.api.miniSchliessen();
});

if (window.api && window.api.onMiniDaten) {
  window.api.onMiniDaten((d) => {
    const roh = d || {};
    liste = Array.isArray(roh.liste) ? roh.liste : [];
    zeichnen();
  });
}
if (window.api && window.api.onMiniTexte) {
  window.api.onMiniTexte(texteSetzen);
}
