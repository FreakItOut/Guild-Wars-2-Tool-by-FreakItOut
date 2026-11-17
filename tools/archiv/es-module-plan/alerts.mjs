import { t } from './i18n.mjs';
import { esc, logError, appendLog } from './core.mjs';
import { goldAnzeige } from './uebersicht.mjs';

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
    + '<span id="alertInfo" class="muted small"></span>'
    + '<div id="alertListe" class="alert-list"></div>';
  return karte;
}

// Artikel nach Namen suchen. Die Ergebnisse fuellen das ID-Feld des
// Preisalarms - so muss niemand Item-IDs auswendig kennen.
function itemSucheKarte() {
  const karte = document.createElement('div');
  karte.className = 'card feature-card';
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
    logError('items', e);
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
      const ziel = document.getElementById('alertTarget');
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

async function ladePreisalarme() {
  const liste = document.getElementById('alertListe');
  if (!liste) return;
  liste.innerHTML = '<span class="muted small">' + esc(t('alerts.loading')) + '</span>';
  let r = null;
  try {
    r = await window.api.alertsStand();
  } catch (e) {
    logError('alerts', e);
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
    const zeichen = a.richtung === 'above' ? '≥' : '≤';
    const preis = a.richtung === 'above' ? a.verkaufText : a.kaufText;
    return '<div class="alert-row">'
      + '  <div class="alert-main">'
      + '    <strong>' + esc(a.name) + '</strong>'
      + '    <span class="muted small">' + esc(t('alerts.current')) + ': ' + esc(preis || '–') + '</span>'
      + '  </div>'
      + '  <span class="alert-target">' + zeichen + ' ' + esc(a.zielText) + '</span>'
      + '  <button type="button" class="btn btn-sm" data-alert-remove="' + esc(String(a.id)) + '"'
      + '    title="' + esc(t('alerts.removeTitle')) + '">✕</button>'
      + '</div>';
  }).join('');
}

async function alarmHinzufuegen() {
  const info = document.getElementById('alertInfo');
  const idFeld = document.getElementById('alertId');
  const zielFeld = document.getElementById('alertZiel');
  const richtungFeld = document.getElementById('alertRichtung');
  if (!idFeld || !zielFeld || !richtungFeld) return;
  const id = Number(idFeld.value);
  const ziel = goldZuKupfer(zielFeld.value);
  const richtung = richtungFeld.value === 'above' ? 'above' : 'below';
  if (!Number.isFinite(id) || id <= 0 || !ziel) {
    if (info) info.textContent = t('alerts.invalid');
    return;
  }
  try {
    const r = await window.api.alertsAdd({ id, ziel, richtung });
    if (!r || !r.ok) {
      if (info) info.textContent = (r && r.fehler === 'exists') ? t('alerts.exists') : t('alerts.invalid');
      return;
    }
    if (info) info.textContent = t('alerts.added').replace('{name}', r.name || String(id));
    idFeld.value = '';
    zielFeld.value = '';
    ladePreisalarme();
  } catch (e) {
    if (info) info.textContent = t('alerts.error');
    logError('alerts', e);
  }
}

function initPreisalarme() {
  const karte = document.getElementById('alertListe');
  if (!karte) return;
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
        logError('alerts', e);
      }
    });
  }
  if (!karte.dataset.gebunden) {
    karte.dataset.gebunden = '1';
    karte.addEventListener('click', (e) => {
      const knopf = e.target.closest('[data-alert-remove]');
      if (!knopf) return;
      const id = Number(knopf.dataset.alertRemove);
      if (!Number.isFinite(id)) return;
      window.api.alertsRemove(id).then(() => ladePreisalarme()).catch((err) => logError('alerts', err));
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

// ============================================================
// Exporte (fuer die ES-Module-Umstellung)
// ============================================================
export { ITEM_SUCHE_VERZOEGERUNG, _itemSucheTimer, alarmHinzufuegen, goldZuKupfer, initItemSuche, initPreisalarme, itemSucheKarte, ladePreisalarme, preisalarmKarte, sucheArtikel, tpGebuehren, tpRechnen, tpRechnerKarte };
