// ============================================================
// Das Skript im Fenster der Befehlspalette
// ============================================================
// Die Palette ist ein eigenes Fenster. Sie kennt den Zustand des
// Hauptfensters nicht (config, WEB_TABS) - deshalb bekommt sie die
// Treffer von dort geschickt.
//
// Wichtig: Der "Schliessen"-Knopf und ESC schliessen das Fenster
// ueber den Hauptprozess. Das Fenster selbst kann sich nicht
// schliessen - es ist als "skipTaskbar" erzeugt.
// Wichtig: Hier gibt es KEIN "require" - das Fenster laeuft mit
// "nodeIntegration: false". Die API kommt aus dem Preload und steht
// unter "window.api".
//
// Vorher stand hier ein "require('electron')" - das hat die ganze
// Datei zum Absturz gebracht. Dadurch bekam der Knopf nie seinen
// Handler und tat nichts.

let eintraege = [];
let auswahl = 0;
// Die Texte der Oberflaeche. Sie kommen aus dem Hauptprozess, weil
// dieses Fenster keinen Zugriff auf die Sprachdateien hat.
let texte = {
  title: 'Befehlspalette',
  placeholder: 'Befehl oder Seite suchen …',
  foot: '↑ ↓ wählen · Enter öffnen · Esc schließen',
  empty: 'Nichts gefunden.',
  close: 'Schließen',
};

// Der Schliessen-Knopf.
const knopf = document.getElementById('schliessen');
if (knopf) {
  knopf.addEventListener('click', () => {
    if (window.api && window.api.paletteSchliessen) window.api.paletteSchliessen();
  });
}

// ESC schliesst das Fenster.
//
// Wichtig: Das muss im Fenster selbst passieren. Ein rahmenloses
// Fenster ("frame: false") bekommt die Tastaturereignisse nicht vom
// Hauptprozess - dort kommt nichts an.
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' || e.key === 'Esc') {
    e.preventDefault();
    if (window.api && window.api.paletteSchliessen) window.api.paletteSchliessen();
  }
});

// Das Eingabefeld: tippen und die Auswahl bedienen.
//
// Wichtig: Es ist ein <input>. Ohne die Angabe "HTMLInputElement"
// glaubt der Compiler, es waere ein HTMLElement - und dann gibt es
// kein "value".
const eingabe = /** @type {HTMLInputElement | null} */ (
  /** @type {unknown} */ (document.getElementById('eingabe'))
);
if (eingabe) {
  eingabe.addEventListener('input', () => {
    auswahl = 0;
    // Wichtig: Das Hauptfenster rechnet die Treffer aus - es kennt
    // den Zustand (config, WEB_TABS). Das Fenster hier kennt nur
    // die Anzeige.
    //
    // Der Weg laeuft ueber den Hauptprozess: die beiden Fenster sind
    // getrennte Prozesse.
    if (window.api && window.api.paletteFrage) window.api.paletteFrage(eingabe.value);
  });
  eingabe.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (eintraege.length) auswahl = (auswahl + 1) % eintraege.length;
      zeichnen();
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (eintraege.length) auswahl = (auswahl - 1 + eintraege.length) % eintraege.length;
      zeichnen();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      waehlen(auswahl);
      return;
    }
    if (e.key === 'Escape' || e.key === 'Esc') {
      e.preventDefault();
      if (window.api && window.api.paletteSchliessen) window.api.paletteSchliessen();
    }
  });
}

// Die Liste zeichnen.
function zeichnen() {
  const liste = document.getElementById('liste');
  if (!liste) return;
  if (!eintraege.length) {
    liste.innerHTML = '<div class="leer">' + text(texte.empty) + '</div>';
    return;
  }
  let letzteArt = '';
  let html = '';
  eintraege.forEach((e, i) => {
    if (e.art !== letzteArt) {
      letzteArt = e.art;
      html += '<div class="art">' + text(e.art) + '</div>';
    }
    html += '<button type="button" class="eintrag' + (i === auswahl ? ' aktiv' : '') + '" data-i="' + i + '">'
      + '<span class="titel">' + text(e.titel) + '</span>'
      + (e.unter ? '<span class="unten">' + text(e.unter) + '</span>' : '')
      + '</button>';
  });
  liste.innerHTML = html;
}

// Einen Eintrag waehlen.
//
// Wichtig: Es wird nur die ID geschickt. Die Ausfuehrung passiert
// im Hauptfenster - es kennt die Funktionen.
function waehlen(index) {
  const e = eintraege[index];
  if (!e) return;
  if (window.api && window.api.paletteWahl) window.api.paletteWahl(e.id);
}

// Text escapen.
function text(s) {
  return String(s === undefined || s === null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Die Texte der Oberflaeche setzen.
function texteSetzen(daten) {
  const d = /** @type {any} */ (daten || {});
  for (const k of Object.keys(texte)) {
    if (typeof d[k] === 'string' && d[k]) texte[k] = d[k];
  }
  try { document.title = texte.title; } catch (e) { /* egal */ }
  if (eingabe) {
    eingabe.placeholder = texte.placeholder;
    eingabe.setAttribute('aria-label', texte.placeholder);
  }
  if (knopf) knopf.textContent = texte.close;
  const fuss = document.querySelector('.fuss');
  if (fuss) fuss.textContent = texte.foot;
  // Die Liste neu zeichnen - der Leer-Text kann sich geaendert haben.
  zeichnen();
}

// Die Texte vom Hauptprozess empfangen.
if (window.api && window.api.onPaletteTexte) {
  window.api.onPaletteTexte(texteSetzen);
}

// Die Treffer vom Hauptfenster empfangen.
if (window.api && window.api.onPaletteEintraege) {
  window.api.onPaletteEintraege((daten) => {
    // Wichtig: Ohne die Angabe ist "daten" ein leeres Objekt - und
    // dann gibt es kein "liste".
    const d = /** @type {{ liste?: any[] }} */ (daten || {});
    eintraege = Array.isArray(d.liste) ? d.liste : [];
    auswahl = 0;
    zeichnen();
  });
}

// Der Fokus sofort aufs Eingabefeld.
window.addEventListener('load', () => {
  try { eingabe.focus(); } catch (e) { /* egal */ }
});
