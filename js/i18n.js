// ============================================================
// i18n: Mehrsprachigkeit
// ============================================================
// Teildatei von renderer.js. Die Dateien teilen sich den globalen
// Scope, deshalb keine Modul-Imports noetig - die Ladereihenfolge
// steht in index.html.

// ============================================================
// i18n - Mehrsprachigkeit
// ============================================================
// Die Oberflaeche laesst sich zwischen Deutsch und Englisch umschalten.
// Die Eventnamen und -zonen liegen in beiden Sprachen in ev-daten.js und
// werden passend zur gewaehlten Sprache angezeigt.
const I18N_KEY = 'gw2-lang';
let currentLang = 'de';
let translations = {};
// Der flache Index (Punktschreibweise) der verschachtelten Datei.
// Die Aufrufstellen benutzen "tab.trading" - die Datei ist aber
// verschachtelt. Dieser Index macht beides zusammen.
let _flatTranslations = {};

// Datum und Uhrzeit in der Sprache der Oberflaeche.
//
// Wichtig: toLocaleString() ohne Locale nimmt die Windows-Sprache.
// Bei englischer Oberflaeche auf deutschem Windows blieben die
// deutschen Datumsformate stehen.
function datumText(wert, optionen) {
  const d = wert instanceof Date ? wert : new Date(wert);
  if (!d || isNaN(d.getTime())) return '';
  const locale = currentLang === 'en' ? 'en-GB' : 'de-DE';
  try { return d.toLocaleString(locale, optionen); }
  catch (e) { return d.toISOString(); }
}

async function loadTranslations(lang) {
  try {
    const r = await fetch('lang/' + lang + '.json');
    if (r.ok) {
      const geladen = await r.json();
      translations = geladen && typeof geladen === 'object' ? geladen : {};
      _flatTranslations = _baueFlachenIndex(translations, '', {});
      currentLang = lang;
      // Wichtig: die Sprache im HTML-Dokument mitziehen. Vorher stand
      // dort dauerhaft "de" - ein Screenreader las in der englischen
      // Oberflaeche weiterhin deutsch vor.
      try { document.documentElement.setAttribute('lang', lang); } catch (e) { logError('i18n.laden', e); }
      try { localStorage.setItem(I18N_KEY, lang); } catch (e) { logError('i18n.laden', e); }
      applyTranslations();
    }
  } catch (e) {
    // Wichtig: der Fehler muss sichtbar sein. Sonst bleibt die
    // Oberflaeche kommentarlos in der alten Sprache (und t() liefert
    // danach rohe Schluessel wie "acc.title").
    logError('i18n.laden', e);
    console.error(t('msg.langFailed'), e);
  }
}

// Uebersetzt alle Elemente mit data-i18n-Attribut
function applyTranslations() {
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (!key) return;
    const txt = _flatTranslations[key];
    if (txt === undefined) return;
    // Bei Auswahl-Elementen nur den Text der Option aendern
    if (el.tagName === 'LABEL' && el.querySelector('select')) {
      const kind = el.childNodes[0];
      if (kind && kind.nodeType === 3) kind.textContent = txt + ' ';
      return;
    }
    // Elemente mit Kindern (Kontrollkaestchen, Icon, Span) duerfen
    // nicht ersetzt werden - sonst verschwinden sie. Stattdessen
    // werden nur die reinen Textknoten uebersetzt; die Kindelemente
    // uebersetzt ihr eigenes data-i18n.
    if (el.querySelector('input, select, textarea, span, svg, img, button')) {
      const knoten = Array.from(el.childNodes).filter(n => n.nodeType === 3);
      if (knoten.length) {
        knoten[0].textContent = txt;
        for (let i = 1; i < knoten.length; i++) knoten[i].textContent = '';
      }
      return;
    }
    el.textContent = txt;
  });
  // Platzhalter von Eingabefeldern uebersetzen
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (_flatTranslations[key]) el.placeholder = _flatTranslations[key];
  });
  // Tooltips der Browser-Knoepfe uebersetzen
  document.querySelectorAll('[data-i18n-title]').forEach(el => {
    const key = el.getAttribute('data-i18n-title');
    if (_flatTranslations[key]) el.title = _flatTranslations[key];
  });
  // Aria-Labels der reinen Symbol-Knoepfe. Ohne sie liest ein
  // Screenreader nur das Symbol ("âŒ¨", "âŸ³") vor.
  document.querySelectorAll('[data-i18n-aria-label]').forEach(el => {
    const key = el.getAttribute('data-i18n-aria-label');
    if (_flatTranslations[key]) el.setAttribute('aria-label', _flatTranslations[key]);
  });
  // Startoption der Auswahllisten anpassen
  const typSel = document.getElementById('evTyp');
  if (typSel && typSel.options.length && _flatTranslations['ev.type']) {
    typSel.options[0].textContent = _flatTranslations['ev.type'];
  }
  const expSel = document.getElementById('evExp');
  if (expSel && expSel.options.length && _flatTranslations['ev.expansion']) {
    expSel.options[0].textContent = _flatTranslations['ev.expansion'];
  }
  // Web-Auswahllisten neu fuellen (Beschreibungen sind uebersetzt)
  try {
    if (typeof fuelleAlleWebAuswahlen === 'function') fuelleAlleWebAuswahlen();
  } catch (e) { logError('i18n.laden', e); }
  // Die Art-Liste des Event-Timers ebenfalls neu fuellen - sie zeigt
  // jetzt die uebersetzten Namen. Sonst stuenden nach einem
  // Sprachwechsel die Begriffe der alten Sprache in der Liste.
  try {
    const typSel = document.getElementById('evTyp');
    if (typSel) delete typSel.dataset.aufgefuellt;
    if (typeof fuelleEvFilter === 'function') fuelleEvFilter();
  } catch (e) { logError('i18n.laden', e); }
  // Alles neu zeichnen, damit die Texte in der neuen Sprache erscheinen.
  // Die Konto-Karten, das Protokoll und die Heatmap werden aus den
  // Statusdaten erzeugt und enthalten eigene Beschriftungen.
  try {
    if (typeof renderAccounts === 'function') renderAccounts();
    if (typeof updateRunningBox === 'function') updateRunningBox();
    if (typeof renderHeatmap === 'function') renderHeatmap();
    if (typeof refreshCalibState === 'function') refreshCalibState();
    if (typeof zeichneEventliste === 'function') zeichneEventliste();
    if (typeof zeichneResets === 'function') zeichneResets();
    if (typeof aktualisiereTitel === 'function') aktualisiereTitel();
    if (typeof renderClipHistory === 'function') renderClipHistory();
    if (typeof alarmRearmHintAktualisieren === 'function') alarmRearmHintAktualisieren();
    if (typeof webNavAktualisieren === 'function') webNavAktualisieren();
    if (typeof webTabListeAktualisieren === 'function') {
      const pop = document.getElementById('webTabPopover');
      if (pop && !pop.classList.contains('hidden')) webTabListeAktualisieren();
    }
    if (typeof tourAktualisieren === 'function') tourAktualisieren();
  } catch (e) { logError('i18n.laden', e); }
}

// Uebersetzung holen.
//
// Die Sprachdateien sind verschachtelt (z. B. { "tab": { "trading": ... } }),
// aber die Aufrufstellen benutzen weiterhin flache Schluessel mit
// Punktschreibweise ("tab.trading"). Damit muessen nicht alle 870
// Aufrufe umgestellt werden.
//
// Beide Formen funktionieren:
//   t('tab.trading')            -> flacher Schluessel
//   t('acc', 'filter', 'all')   -> verschachtelter Pfad
function t(key) {
  if (typeof key !== 'string' || !key) return '';
  // 1) Direkter Treffer im flachen Index (schnellster Weg).
  const direkt = _flatTranslations[key];
  if (direkt !== undefined) return direkt;
  // 2) Verschachtelter Pfad ueber die Teile.
  let wert = translations;
  for (const teil of key.split('.')) {
    if (!wert || typeof wert !== 'object') { wert = undefined; break; }
    wert = wert[teil];
  }
  if (wert !== undefined && wert !== null && typeof wert !== 'object') return wert;
  // 3) Unbekannt - der Schluessel selbst ist die beste Fehlermeldung.
  return key;
}

// Den verschachtelten Baum in einen flachen Index (Punktschreibweise)
// ueberfuehren. Das ist die Form, in der die Aufrufstellen suchen.
function _baueFlachenIndex(baum, prefix, ziel) {
  for (const name in baum) {
    if (!Object.prototype.hasOwnProperty.call(baum, name)) continue;
    const wert = baum[name];
    const schluessel = prefix ? prefix + '.' + name : name;
    if (wert && typeof wert === 'object' && !Array.isArray(wert)) {
      _baueFlachenIndex(wert, schluessel, ziel);
    } else {
      ziel[schluessel] = wert;
    }
  }
  return ziel;
}

function setLanguage(lang) {
  const sel = document.getElementById('langSelect');
  if (sel) sel.value = lang;
  // Den Hauptprozess mitziehen, damit auch dessen Meldungen uebersetzt sind
  try { window.api.setLang(lang); } catch (e) { logError('i18n.laden', e); }
  // Und in der Config ablegen. Sonst startet der Hauptprozess immer
  // auf Deutsch - alle Meldungen, die vor dem Laden des Renderers
  // entstehen, waeren deutsch, auch wenn der Nutzer Englisch gewaehlt
  // hat. Beim Zuruecksetzen des Datenordners waere die Wahl weg.
  try {
    if (config && config.lang !== lang) {
      config.lang = lang;
      window.api.setConfig({ lang: lang });
    }
  } catch (e) { logError('i18n.laden', e); }
  loadTranslations(lang);
}

// Beim Start die gespeicherte Sprache laden
// Laedt die gespeicherte Sprache. Gibt ein Promise zurueck, damit der
// Start wartet, bis die Uebersetzungen da sind - sonst wuerden die
// Kontokarten zuerst in deutscher Sprache erscheinen.
function initSprache() {
  let gespeichert = null;
  try { gespeichert = localStorage.getItem(I18N_KEY); } catch (e) { logError('i18n.laden', e); }
  // Die Config hat Vorrang: sie ueberlebt ein Zuruecksetzen des
  // Datenordners und liegt auch beim Hauptprozess.
  if (!gespeichert && config && config.lang) gespeichert = config.lang;
  const sprache = (gespeichert === 'de' || gespeichert === 'en') ? gespeichert : 'de';
  // Die Sprachauswahl in der Kopfzeile. Wichtig: die ID ist
  // "langSelect" - "evSprache" gab es nie, deshalb wurde die
  // Auswahl nie gesetzt.
  const sel = document.getElementById('langSelect');
  if (sel) sel.value = sprache;
  try { window.api.setLang(sprache); } catch (e) { logError('i18n.laden', e); }
  return loadTranslations(sprache);
}

