// ============================================================
// Preisalarme (Oberflaeche)
// ============================================================
// Die Karte steht oben im Reiter "Handelsposten". Die Pruefung selbst
// laeuft im Hauptprozess (electron/alerts.js) - hier wird nur
// eingetragen, angezeigt und geloescht.
//
// Wichtig: die Karte wird beim Erzeugen der Web-Reiter gebaut - also
// BEVOR die Sprachdatei geladen ist. Deshalb stehen die Texte als
// data-i18n im HTML. Die Liste wird erst spaeter gefuellt und darf
// dann t() benutzen.
function preisalarmKarte() {
  const karte = document.createElement('div');
  karte.className = 'card feature-card';
  karte.id = 'alertKarte';
  // Die Schluessel stehen als Variablen im Code - so findet die
  // Sprachpruefung sie, und die Karte bleibt beim Uebersetzen sauber.
  const K = {
    titel: 'alerts.title',
    hinweis: 'alerts.hint',
    id: 'alerts.itemId',
    ziel: 'alerts.target',
    fallen: 'alerts.below',
    steigen: 'alerts.above',
    hinzu: 'alerts.add',
    pruefen: 'alerts.checkNow',
    zweite: 'alerts.secondLabel',
    zweitePlatzhalter: 'alerts.secondTargetPlaceholder',
    zeitraum: 'alerts.rangeLabel',
    zeit24: 'alerts.range24',
    zeit7: 'alerts.range7d',
    rearm: 'alerts.rearmLabel',
    rearmAus: 'alerts.rearmOff',
    rearm05: 'alerts.rearm05',
    rearm1: 'alerts.rearm1',
    rearm2: 'alerts.rearm2',
    rearm5: 'alerts.rearm5',
    rearmHinweis: 'alerts.rearmHint',
  };
  karte.innerHTML = ''
    + '<div class="section-head">'
    + '  <h2><span data-i18n="' + K.titel + '">Preisalarme</span></h2>'
    + '  <span class="muted small"><span data-i18n="' + K.hinweis + '">Meldung, sobald ein Artikel den Zielpreis erreicht.</span></span>'
    + '</div>'
    + '<div class="row alert-form">'
    + '  <input id="alertId" type="number" min="1" step="1" placeholder="Artikel-ID" data-i18n-placeholder="' + K.id + '" />'
    + '  <input id="alertZiel" type="text" placeholder="Zielpreis in Gold" data-i18n-placeholder="' + K.ziel + '" />'
    + '  <select id="alertRichtung" class="btn btn-sm">'
    + '    <option value="below" data-i18n="' + K.fallen + '">Kaufen, wenn der Preis fällt</option>'
    + '    <option value="above" data-i18n="' + K.steigen + '">Verkaufen, wenn der Preis steigt</option>'
    + '  </select>'
    + '  <button id="btnAlertAdd" type="button" class="btn btn-primary btn-sm" data-i18n="' + K.hinzu + '">Hinzufügen</button>'
    + '  <button id="btnAlertCheck" type="button" class="btn btn-sm" data-i18n="' + K.pruefen + '">Jetzt prüfen</button>'
    + '</div>'
    + '<div class="row alert-form alert-form-second">'
    + '  <input id="alertZiel2" type="text" placeholder="Zweiter Zielpreis in Gold (optional)" data-i18n-placeholder="' + K.zweitePlatzhalter + '" />'
    + '  <select id="alertRichtung2" class="btn btn-sm" aria-label="Zweite Schwelle" data-i18n-aria-label="' + K.zweite + '" title="Zweite Schwelle" data-i18n-title="' + K.zweite + '">'
    + '    <option value="below" data-i18n="' + K.fallen + '">Kaufen, wenn der Preis fällt</option>'
    + '    <option value="above" data-i18n="' + K.steigen + '">Verkaufen, wenn der Preis steigt</option>'
    + '  </select>'
    + '</div>'
    + '<div class="row alert-form alert-form-options">'
    + '  <div class="alert-range" role="group" aria-label="Zeitraum des Verlaufs" data-i18n-aria-label="' + K.zeitraum + '">'
    + '    <span class="muted small" data-i18n="' + K.zeitraum + '">Zeitraum des Verlaufs</span>'
    + '    <button id="btnAlertRange24" type="button" class="btn btn-sm alert-range-btn" data-alert-range="24h" aria-pressed="true" data-i18n="' + K.zeit24 + '" title="24 h" data-i18n-title="' + K.zeit24 + '">24 h</button>'
    + '    <button id="btnAlertRange7d" type="button" class="btn btn-sm alert-range-btn" data-alert-range="7d" aria-pressed="false" data-i18n="' + K.zeit7 + '" title="7 Tage" data-i18n-title="' + K.zeit7 + '">7 Tage</button>'
    + '  </div>'
    + '  <label class="alert-rearm"><span data-i18n="' + K.rearm + '">Wiedervorwarnung</span>'
    + '    <select id="alertRearm" class="btn btn-sm" aria-label="Wiedervorwarnung" data-i18n-aria-label="' + K.rearm + '" title="Wiedervorwarnung" data-i18n-title="' + K.rearm + '">'
    + '      <option value="0" data-i18n="' + K.rearmAus + '">0 % (aus/sofort)</option>'
    + '      <option value="0.5" data-i18n="' + K.rearm05 + '">0,5 %</option>'
    + '      <option value="1" selected data-i18n="' + K.rearm1 + '">1 %</option>'
    + '      <option value="2" data-i18n="' + K.rearm2 + '">2 %</option>'
    + '      <option value="5" data-i18n="' + K.rearm5 + '">5 %</option>'
    + '    </select>'
    + '  </label>'
    + '</div>'
    + '<span id="alertRearmHint" class="muted small" data-i18n="' + K.rearmHinweis + '">Erneut melden, wenn sich der Preis um 1 % von der Schwelle entfernt hat.</span>'
    + '<span id="alertInfo" class="muted small" aria-live="polite"></span>'
    + '<div id="alertListe" class="alert-list"></div>';
  return karte;
}

// Artikel nach Namen suchen. Die Ergebnisse fuellen das ID-Feld des
// Preisalarms - so muss niemand Item-IDs auswendig kennen.
function itemSucheKarte() {
  const karte = document.createElement('div');
  karte.className = 'card feature-card';
  karte.id = 'itemKarte';
  const K = {
    titel: 'items.title',
    hinweis: 'items.hint',
    platzhalter: 'items.placeholder',
    suchen: 'items.search',
  };
  karte.innerHTML = ''
    + '<div class="section-head">'
    + '  <h2><span data-i18n="' + K.titel + '">Artikel suchen</span></h2>'
    + '  <span class="muted small"><span data-i18n="' + K.hinweis + '">Name eingeben – ein Treffer füllt die Artikel-ID für den Preisalarm.</span></span>'
    + '</div>'
    + '<div class="row">'
    + '  <input id="itemSearch" type="search" autocomplete="off" placeholder="Artikelname" data-i18n-placeholder="' + K.platzhalter + '" />'
    + '  <button id="btnItemSearch" type="button" class="btn btn-sm" data-i18n="' + K.suchen + '">Suchen</button>'
    + '  <span id="itemSearchInfo" class="muted small" aria-live="polite"></span>'
    + '</div>'
    + '<div id="itemSearchList" class="item-search-list"></div>';
  return karte;
}

async function sucheArtikel() {
  const feld = document.getElementById('itemSearch');
  const liste = document.getElementById('itemSearchList');
  const info = document.getElementById('itemSearchInfo');
  if (!feld || !liste) return;
  const q = feld.value.trim();
  if (q.length < 2) {
    liste.innerHTML = '';
    if (info) info.textContent = t('items.minChars');
    return;
  }
  if (info) info.textContent = t('items.loading');
  try {
    const r = await window.api.searchItems(q);
    if (!r || !r.ok) {
      liste.innerHTML = '';
      if (info) info.textContent = t('items.error');
      return;
    }
    const treffer = r.items || [];
    if (!treffer.length) {
      liste.innerHTML = '';
      if (info) info.textContent = t('items.empty');
      return;
    }
    const sprache = (typeof currentLang === 'string' ? currentLang : 'de');
    liste.innerHTML = treffer.map(it => {
      const name = (sprache === 'en' && it.en) ? it.en : (it.de || it.en || ('#' + it.id));
      return '<button type="button" class="item-result" data-item-id="' + esc(String(it.id)) + '" data-item-name="' + esc(name) + '">'
        + '<span>' + esc(name) + '</span><span class="muted small">#' + esc(String(it.id)) + '</span></button>';
    }).join('');
    if (info) info.textContent = t('items.results').replace('{n}', treffer.length);
  } catch (e) {
    liste.innerHTML = '';
    if (info) info.textContent = t('items.error');
    logError('items.suche', e);
  }
}

// Der Timer fuer die Live-Suche.
//
// Wichtig: Beim Tippen soll nicht bei jedem Tastendruck gesucht
// werden - das macht den Hauptprozess langsam. Der Timer wartet
// 300 ms, bis der Nutzer nichts mehr tippt.
let _itemSucheTimer = null;

// Wie lange gewartet wird, bis nach dem Tippen gesucht wird.
const ITEM_SUCHE_VERZOEGERUNG = 300;

function initItemSuche() {
  const feld = document.getElementById('itemSearch');
  const knopf = document.getElementById('btnItemSearch');
  const liste = document.getElementById('itemSearchList');
  if (knopf && !knopf.dataset.gebunden) {
    knopf.dataset.gebunden = '1';
    knopf.addEventListener('click', () => {
      // Ein laufender Timer wird abgebrochen - der Klick soll sofort
      // suchen, nicht 300 ms spaeter.
      if (_itemSucheTimer) { clearTimeout(_itemSucheTimer); _itemSucheTimer = null; }
      sucheArtikel();
    });
  }
  if (feld && !feld.dataset.gebunden) {
    feld.dataset.gebunden = '1';
    feld.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (_itemSucheTimer) { clearTimeout(_itemSucheTimer); _itemSucheTimer = null; }
        sucheArtikel();
      }
    });
    // Live-Suche: erst suchen, wenn der Nutzer kurz aufgehoert hat.
    feld.addEventListener('input', () => {
      if (_itemSucheTimer) clearTimeout(_itemSucheTimer);
      _itemSucheTimer = setTimeout(() => {
        _itemSucheTimer = null;
        sucheArtikel();
      }, ITEM_SUCHE_VERZOEGERUNG);
    });
  }
  if (liste && !liste.dataset.gebunden) {
    liste.dataset.gebunden = '1';
    liste.addEventListener('click', (e) => {
      const b = e.target.closest('[data-item-id]');
      if (!b) return;
      const idFeld = document.getElementById('alertId');
      if (idFeld) idFeld.value = b.dataset.itemId;
      // Wichtig: das Feld heisst "alertZiel" (siehe preisalarmKarte).
      // Vorher stand hier "alertTarget" - das Feld wurde nie
      // gefunden, der Fokus sprang also nirgends hin.
      const ziel = document.getElementById('alertZiel');
      if (ziel) ziel.focus();
      appendLog(t('items.used').replace('{name}', b.dataset.itemName || '').replace('{id}', b.dataset.itemId || ''));
    });
  }
}

// Ein kleiner Rechner fuer die Handelsgebuehren.
//
// Die Regeln: 5 % Listungsgebuehr (beim Einstellen) und 10 %
// Verkaufsgebuehr (beim Verkauf), jeweils aufgerundet auf Kupfer.
// Zusammen bleiben 85 % vom Bruttopreis.
function tpRechnerKarte() {
  const karte = document.createElement('div');
  karte.className = 'card feature-card';
  karte.id = 'tpKarte';
  // Schluessel als Variablen: so findet die Sprachpruefung sie auch
  // dann, wenn sie nur als data-i18n-Attribut im HTML stehen.
  const K = { titel: 'tp.title', hinweis: 'tp.hint', preis: 'tp.price' };
  karte.innerHTML = ''
    + '<div class="section-head">'
    + '  <h2><span data-i18n="' + K.titel + '">Handelsgebühren-Rechner</span></h2>'
    + '  <span class="muted small"><span data-i18n="' + K.hinweis + '">Bruttopreis eingeben – Listungs-, Verkaufsgebühr und Nettoerlös werden berechnet.</span></span>'
    + '</div>'
    + '<div class="row alert-form">'
    + '  <input id="tpPreis" type="text" inputmode="decimal" placeholder="Preis in Gold" data-i18n-placeholder="' + K.preis + '" />'
    + '  <input id="tpMenge" type="number" min="1" step="1" value="1" aria-label="Menge" />'
    + '  <span id="tpErgebnis" class="muted small" aria-live="polite"></span>'
    + '</div>';
  return karte;
}

// Reine Rechnung - ohne DOM, damit sie testbar bleibt.
function tpGebuehren(brutto) {
  const b = Math.max(0, Math.floor(Number(brutto) || 0));
  const listung = Math.ceil(b * 0.05);
  const verkauf = Math.ceil(b * 0.10);
  return { brutto: b, listung, verkauf, netto: b - listung - verkauf };
}

function tpRechnen() {
  const out = document.getElementById('tpErgebnis');
  const preisFeld = document.getElementById('tpPreis');
  const mengeFeld = document.getElementById('tpMenge');
  if (!out || !preisFeld) return;
  const preis = goldZuKupfer(preisFeld.value);
  const menge = Math.max(1, Math.floor(Number(mengeFeld && mengeFeld.value) || 1));
  if (!preis) { out.textContent = t('tp.invalid'); return; }
  const brutto = preis * menge;
  const { listung, verkauf, netto } = tpGebuehren(brutto);
  const anzeige = (k) => (typeof goldAnzeige === 'function') ? goldAnzeige(k) : (k + ' Kupfer');
  out.textContent = t('tp.result')
    .replace('{brutto}', anzeige(brutto))
    .replace('{listung}', anzeige(listung))
    .replace('{verkauf}', anzeige(verkauf))
    .replace('{netto}', anzeige(netto));
}

function goldZuKupfer(text) {
  const s = String(text || '').replace(/\s/g, '').replace(',', '.');
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n * 10000);
}

// Zeitfenster der Sparkline: 24 Stunden oder 7 Tage, hoechstens 1008 Punkte.
const ALARM_FENSTER = { '24h': 24 * 60 * 60 * 1000, '7d': 7 * 24 * 60 * 60 * 1000 };
const ALARM_MAX_VERLAUF = 1008;
const ALARM_REARM_WERTE = [0, 0.5, 1, 2, 5];
let _alarmFenster = '24h';
let _alarmRearm = 1;

function alarmFensterMs(fenster) {
  return ALARM_FENSTER[fenster] || ALARM_FENSTER['24h'];
}

// Nur Eintraege aus verlauf, deren Zeitpunkt im gewaehlten Fenster liegt.
function alarmVerlaufFiltern(verlauf, fenster, jetztMs) {
  const liste = Array.isArray(verlauf) ? verlauf : [];
  const jetzt = Number.isFinite(Number(jetztMs)) ? Number(jetztMs) : Date.now();
  const grenze = jetzt - alarmFensterMs(fenster || _alarmFenster);
  const gefiltert = liste.filter(p => {
    const zeit = Number(p && p.t);
    const preis = Number(p && p.preis);
    return Number.isFinite(zeit) && zeit >= grenze && Number.isFinite(preis) && preis >= 0;
  });
  return gefiltert.slice(-ALARM_MAX_VERLAUF);
}

function alarmRearmNormalisieren(wert) {
  if (wert === undefined || wert === null || String(wert).trim() === '') return 1;
  const n = Number(wert);
  return ALARM_REARM_WERTE.includes(n) ? n : 1;
}

function alarmZahlText(wert) {
  const s = String(wert);
  const en = (typeof currentLang === 'string' && currentLang === 'en')
    || (typeof spracheIstEn === 'function' && spracheIstEn());
  return en ? s : s.replace('.', ',');
}

// Inline-Sparkline aus dem Preisverlauf (Kupfer, gefiltert nach Zeitfenster).
// Die Farbe kommt per CSS (.alert-spark) aus dem Theme-Akzent.
function alarmSparkline(verlauf, fenster, jetztMs) {
  const werte = alarmVerlaufFiltern(verlauf, fenster, jetztMs).map(p => Number(p.preis));
  if (!werte.length) return '';
  const breite = 72;
  const hoehe = 22;
  const rand = 2;
  const min = Math.min(...werte);
  const max = Math.max(...werte);
  const spanne = (max - min) || 1;
  let punkte;
  if (werte.length === 1) {
    punkte = (breite / 2).toFixed(1) + ',' + (hoehe / 2).toFixed(1);
  } else {
    punkte = werte.map((v, i) => {
      const x = rand + (i * (breite - 2 * rand) / (werte.length - 1));
      const y = hoehe - rand - ((v - min) / spanne) * (hoehe - 2 * rand);
      return x.toFixed(1) + ',' + y.toFixed(1);
    }).join(' ');
  }
  return '<svg class="alert-spark" viewBox="0 0 ' + breite + ' ' + hoehe + '" width="' + breite + '" height="' + hoehe + '" aria-hidden="true" focusable="false">'
    + (werte.length === 1
      ? '<circle cx="' + (breite / 2) + '" cy="' + (hoehe / 2) + '" r="1.6" fill="currentColor"/>'
      : '<polyline fill="none" stroke="currentColor" stroke-width="1.5" points="' + punkte + '"/>')
    + '</svg>';
}

function alarmVerlaufText(verlauf, fenster, jetztMs) {
  const werte = alarmVerlaufFiltern(verlauf, fenster, jetztMs).map(p => Number(p.preis));
  if (!werte.length) return t('alerts.historyNone');
  const anzeige = (k) => (typeof goldAnzeige === 'function') ? goldAnzeige(k) : (Math.round(k) + ' K');
  const text = werte.length === 1
    ? anzeige(werte[0])
    : anzeige(Math.min(...werte)) + ' – ' + anzeige(Math.max(...werte));
  return t('alerts.history').replace('{text}', text);
}

// Alle Schwellen eines Alarms als HTML. Abwaertskompatibel: alte
// Alarme ohne stufen-Array haben nur zielText/richtung.
function alarmStufenHtml(a) {
  const liste = (Array.isArray(a.stufen) && a.stufen.length)
    ? a.stufen
    : [{ ziel: null, richtung: a.richtung, zielText: a.zielText }];
  return liste.map(s => {
    const richtung = s && s.richtung === 'above' ? 'above'
      : (s && s.richtung === 'below' ? 'below' : (a.richtung === 'above' ? 'above' : 'below'));
    const zeichen = richtung === 'above' ? '≥' : '≤';
    let text = s && s.zielText;
    if (!text && s && s.ziel !== undefined && s.ziel !== null) {
      text = (typeof goldAnzeige === 'function') ? goldAnzeige(Number(s.ziel) || 0) : String(s.ziel);
    }
    if (!text) text = a.zielText || '?';
    return '<span class="alert-target">' + zeichen + ' ' + esc(text) + '</span>';
  }).join('');
}

function alarmZeitText(wert) {
  const d = new Date(Number(wert));
  if (isNaN(d.getTime())) return '';
  try {
    return d.toLocaleTimeString((typeof gebiet === 'function') ? gebiet() : 'de-DE', { hour: '2-digit', minute: '2-digit' });
  } catch (e) { return d.toISOString().slice(11, 16); }
}

function alarmFensterButtonsAktualisieren() {
  const b24 = document.getElementById('btnAlertRange24');
  const b7 = document.getElementById('btnAlertRange7d');
  if (b24) b24.setAttribute('aria-pressed', _alarmFenster === '24h' ? 'true' : 'false');
  if (b7) b7.setAttribute('aria-pressed', _alarmFenster === '7d' ? 'true' : 'false');
}

function alarmRearmHintAktualisieren() {
  const hint = document.getElementById('alertRearmHint');
  if (!hint) return;
  const wert = alarmRearmNormalisieren(_alarmRearm);
  hint.textContent = wert === 0
    ? t('alerts.rearmHintOff')
    : t('alerts.rearmHint').replace('{percent}', alarmZahlText(wert));
}

function alarmRearmFeldSetzen() {
  const sel = document.getElementById('alertRearm');
  const cfg = (typeof config !== 'undefined' && config) ? config : {};
  const wert = alarmRearmNormalisieren(cfg.alertRearmPercent);
  _alarmRearm = wert;
  if (sel) sel.value = String(wert);
  alarmRearmHintAktualisieren();
}

async function alarmRearmSpeichern(wert) {
  const norm = alarmRearmNormalisieren(wert);
  _alarmRearm = norm;
  const sel = document.getElementById('alertRearm');
  if (sel) sel.value = String(norm);
  alarmRearmHintAktualisieren();
  try {
    if (typeof window !== 'undefined' && window.api && typeof window.api.setConfig === 'function') {
      const neu = await window.api.setConfig({ alertRearmPercent: norm });
      if (typeof config !== 'undefined') {
        config = Object.assign({}, (config || {}), neu || {}, { alertRearmPercent: norm });
      }
      const info = document.getElementById('alertInfo');
      if (info) info.textContent = t('alerts.rearmSaved');
    }
  } catch (e) {
    logError('alerts.karte', e);
  }
  return norm;
}

async function ladePreisalarme() {
  const liste = document.getElementById('alertListe');
  if (!liste) return;
  alarmFensterButtonsAktualisieren();
  liste.innerHTML = '<span class="muted small">' + esc(t('alerts.loading')) + '</span>';
  let r = null;
  try {
    r = await window.api.alertsStand();
  } catch (e) {
    logError('alerts.karte', e);
  }
  if (!r || !r.ok) {
    liste.innerHTML = '<span class="muted small">' + esc(t('alerts.error')) + '</span>';
    return;
  }
  if (!r.alarme || !r.alarme.length) {
    liste.innerHTML = '<span class="muted small">' + esc(t('alerts.empty')) + '</span>';
    return;
  }
  liste.innerHTML = r.alarme.map(a => {
    const preis = a.richtung === 'above' ? a.verkaufText : a.kaufText;
    const spark = alarmSparkline(a.verlauf, _alarmFenster);
    const verlaufText = alarmVerlaufText(a.verlauf, _alarmFenster);
    const stumm = Number(a.stummBis) > Date.now()
      ? '<span class="alert-snoozed muted small">' + esc(t('alerts.snoozedUntil').replace('{time}', alarmZeitText(a.stummBis))) + '</span>'
      : '';
    return '<div class="alert-row" data-alert-id="' + esc(String(a.id)) + '">'
      + '  <div class="alert-main">'
      + '    <strong>' + esc(a.name) + '</strong>'
      + '    <span class="muted small">' + esc(t('alerts.current')) + ': ' + esc(preis || '–') + '</span>'
      + '    <span class="alert-spark-text muted small">' + esc(verlaufText) + '</span>'
      + stumm
      + '  </div>'
      + '  <div class="alert-stufen">' + alarmStufenHtml(a) + '</div>'
      + (spark ? '  <span class="alert-spark-wrap">' + spark + '</span>' : '')
      + '  <button type="button" class="btn btn-sm alert-snooze" data-alert-snooze="' + esc(String(a.id)) + '"'
      + '    title="' + esc(t('alerts.snoozeTitle')) + '" aria-label="' + esc(t('alerts.snoozeTitle')) + '">'
      + esc(t('alerts.snooze')) + '</button>'
      + '  <button type="button" class="btn btn-sm" data-alert-remove="' + esc(String(a.id)) + '"'
      + '    data-alert-richtung="' + esc(a.richtung) + '"'
      + '    title="' + esc(t('alerts.removeTitle')) + '" aria-label="' + esc(t('alerts.removeTitle')) + '">✕</button>'
      + '</div>';
  }).join('');
}

async function alarmHinzufuegen() {
  const info = document.getElementById('alertInfo');
  const idFeld = document.getElementById('alertId');
  const zielFeld = document.getElementById('alertZiel');
  const richtungFeld = document.getElementById('alertRichtung');
  const zielFeld2 = document.getElementById('alertZiel2');
  const richtungFeld2 = document.getElementById('alertRichtung2');
  if (!idFeld || !zielFeld || !richtungFeld) return;
  const id = Number(idFeld.value);
  const ziel = goldZuKupfer(zielFeld.value);
  const richtung = richtungFeld.value === 'above' ? 'above' : 'below';
  const ziel2Text = zielFeld2 ? String(zielFeld2.value || '').trim() : '';
  const ziel2 = ziel2Text ? goldZuKupfer(ziel2Text) : 0;
  if (!Number.isFinite(id) || id <= 0 || !ziel || (ziel2Text && !ziel2)) {
    if (info) info.textContent = t('alerts.invalid');
    return;
  }
  const stufen = [{ ziel: ziel, richtung: richtung }];
  if (ziel2) {
    stufen.push({ ziel: ziel2, richtung: (richtungFeld2 && richtungFeld2.value === 'above') ? 'above' : 'below' });
  }
  try {
    const r = await window.api.alertsAdd({ id, ziel, richtung, stufen });
    if (!r || !r.ok) {
      if (info) info.textContent = (r && r.fehler === 'exists') ? t('alerts.exists') : t('alerts.invalid');
      return;
    }
    if (info) info.textContent = t('alerts.added').replace('{name}', r.name || String(id));
    idFeld.value = '';
    zielFeld.value = '';
    if (zielFeld2) zielFeld2.value = '';
    ladePreisalarme();
  } catch (e) {
    if (info) info.textContent = t('alerts.error');
    logError('alerts.karte', e);
  }
}

function initPreisalarme() {
  const karte = document.getElementById('alertListe');
  if (!karte) return;
  alarmFensterButtonsAktualisieren();
  const alarmKarte = document.getElementById('alertKarte');
  if (alarmKarte && !alarmKarte.dataset.gebunden) {
    alarmKarte.dataset.gebunden = '1';
    alarmKarte.addEventListener('click', (e) => {
      const knopf = e.target && e.target.closest ? e.target.closest('[data-alert-range]') : null;
      if (!knopf) return;
      _alarmFenster = knopf.dataset.alertRange === '7d' ? '7d' : '24h';
      alarmFensterButtonsAktualisieren();
      ladePreisalarme();
    });
  }
  const rearmFeld = document.getElementById('alertRearm');
  alarmRearmFeldSetzen();
  if (rearmFeld && !rearmFeld.dataset.gebunden) {
    rearmFeld.dataset.gebunden = '1';
    rearmFeld.addEventListener('change', () => { alarmRearmSpeichern(rearmFeld.value); });
  }
  const hinzu = document.getElementById('btnAlertAdd');
  if (hinzu && !hinzu.dataset.gebunden) {
    hinzu.dataset.gebunden = '1';
    hinzu.addEventListener('click', alarmHinzufuegen);
  }
  const pruefen = document.getElementById('btnAlertCheck');
  if (pruefen && !pruefen.dataset.gebunden) {
    pruefen.dataset.gebunden = '1';
    pruefen.addEventListener('click', async () => {
      const info = document.getElementById('alertInfo');
      if (info) info.textContent = t('alerts.loading');
      try {
        const r = await window.api.alertsCheck();
        if (info) info.textContent = r && r.ok ? t('alerts.checked').replace('{n}', r.treffer) : t('alerts.error');
        ladePreisalarme();
      } catch (e) {
        if (info) info.textContent = t('alerts.error');
        logError('alerts.karte', e);
      }
    });
  }
  if (!karte.dataset.gebunden) {
    karte.dataset.gebunden = '1';
    karte.addEventListener('click', (e) => {
      const stummKnopf = e.target.closest('[data-alert-snooze]');
      if (stummKnopf) {
        const id = Number(stummKnopf.dataset.alertSnooze);
        if (!Number.isFinite(id)) return;
        if (!window.api || typeof window.api.alertsSnooze !== 'function') return;
        window.api.alertsSnooze(id, 1).then(() => {
          const info = document.getElementById('alertInfo');
          if (info) info.textContent = t('alerts.snoozed');
          ladePreisalarme();
        }).catch((err) => logError('alerts.karte', err));
        return;
      }
      const knopf = e.target.closest('[data-alert-remove]');
      if (!knopf) return;
      const id = Number(knopf.dataset.alertRemove);
      const richtung = knopf.dataset.alertRichtung === 'above' ? 'above' : 'below';
      if (!Number.isFinite(id)) return;
      window.api.alertsRemove(id, richtung).then(() => ladePreisalarme()).catch((err) => logError('alerts.karte', err));
    });
  }
  const tpPreis = document.getElementById('tpPreis');
  if (tpPreis && !tpPreis.dataset.gebunden) {
    tpPreis.dataset.gebunden = '1';
    tpPreis.addEventListener('input', tpRechnen);
  }
  const tpMenge = document.getElementById('tpMenge');
  if (tpMenge && !tpMenge.dataset.gebunden) {
    tpMenge.dataset.gebunden = '1';
    tpMenge.addEventListener('input', tpRechnen);
  }
  tpRechnen();
  initItemSuche();
  ladePreisalarme();
}

if (typeof window !== 'undefined') {
  /* __exportiert */
  window.alarmFensterButtonsAktualisieren = alarmFensterButtonsAktualisieren;
  window.alarmRearmHintAktualisieren = alarmRearmHintAktualisieren;
}
