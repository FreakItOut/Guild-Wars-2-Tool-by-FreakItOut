import { t } from './i18n.mjs';
import { init } from './app.mjs';
import { wendeZoomAn } from './browsers.mjs';
import { gebiet } from './eventtimer.mjs';
import { groesseText } from './gemeinsam.mjs';
import { onAccountAction } from './accounts.mjs';

// ============================================================
// Kern: Globale Variablen, Hilfsfunktionen, Webview-Steuerung
// ============================================================
// Teildatei von renderer.js. Die Dateien teilen sich den globalen
// Scope, deshalb keine Modul-Imports noetig - die Ladereihenfolge
// steht in index.html.

// ============================================================
// Error-Logging
// ============================================================
const ERROR_LOG_KEY = 'gw2-error-log';
const MAX_LOG_ENTRIES = 100;

// Schutz vor einer Endlosschleife: scheitert das Schreiben selbst
// (z.B. weil der Speicher voll ist), darf logError nicht noch einmal
// logError aufrufen - sonst bricht der Renderer mit "Maximum call
// stack size exceeded" ab.
let _logErrorTiefe = 0;

function logError(context, error) {
  if (_logErrorTiefe > 0) {
    // Nur noch auf die Konsole schreiben.
    console.error('[' + context + ']', error);
    return;
  }
  _logErrorTiefe++;
  try {
    const raw = localStorage.getItem(ERROR_LOG_KEY);
    const log = raw ? JSON.parse(raw) : [];
    const eintrag = {
      time: new Date().toISOString(),
      context: String(context),
      message: String(error && error.message ? error.message : error),
      stack: String(error && error.stack ? error.stack : '')
    };
    log.unshift(eintrag);
    if (log.length > MAX_LOG_ENTRIES) log.length = MAX_LOG_ENTRIES;
    localStorage.setItem(ERROR_LOG_KEY, JSON.stringify(log));
    // Wichtig: der Fehler geht auch in die Datei neben der EXE.
    //
    // Vorher lagen die Renderer-Fehler nur im localStorage - fuer den
    // Nutzer unsichtbar. Die Protokolldatei, die er im Fehlerbericht
    // mitschickt, enthielt sie nicht. Deshalb waren die
    // Fehlerberichte unbrauchbar.
    try {
      if (window.api && typeof window.api.logError === 'function') {
        window.api.logError(eintrag.context, eintrag.message, eintrag.stack);
      }
    } catch (e2) { /* der Fehler darf nichts blockieren */ }
  } catch (e) {
    // Der Fehler beim Loggen darf nicht noch einmal geloggt werden.
    console.error('[' + context + ']', error);
  } finally {
    _logErrorTiefe--;
  }
  console.error('[' + context + ']', error);
}


const accountListEl = document.getElementById('accountList');
const runningBox = document.getElementById('runningBox');
const logBox = document.getElementById('logBox');
const statusHint = document.getElementById('statusHint');
const accSearchEl = document.getElementById('accSearch');
const accFilterEl = document.getElementById('accFilter');
const accSortEl = document.getElementById('accSort');
const accCountEl = document.getElementById('accCount');

let config = null;
const statuses = {};
let editingAccountId = null;
let externalStates = null; // Laufstatus von Konten, die ausserhalb dieser Sitzung starteten

// ============================================================
// Modals: ESC schliesst, Fokus wandert ins Formular
// ============================================================
// Beim Oeffnen merken wir, woher der Fokus kam, damit er danach
// zurueckkehrt. ESC schliesst das oberste offene Modal.
let _fokusVorher = null;

// Die Werte der Eingabefelder beim Oeffnen.
//
// Wichtig: ohne diese Merkung schloss ESC den Dialog auch dann, wenn
// der Nutzer eine Notiz getippt hatte. Der Text war weg, ohne dass
// irgendwo etwas darauf hinwies.
const _modalStartWerte = new WeakMap();

function modalOeffnen(modal, erstesFeld) {
  if (!modal) return;
  _fokusVorher = document.activeElement;
  modal.classList.remove('hidden');
  // Die Felder merken, damit spaeter erkannt werden kann, ob sich
  // etwas geaendert hat.
  //
  // Wichtig: Passwortfelder werden NICHT gemerkt. Sonst liegt eine
  // zweite Kopie des Klartext-Passworts im Speicher (im WeakMap-Eintrag
  // des Dialogs) - und zwar bis zum naechsten Oeffnen.
  const werte = {};
  for (const el of modal.querySelectorAll('input, textarea, select')) {
    if (el.type === 'password') continue;
    werte[el.id || el.name || ('f' + Object.keys(werte).length)] = el.value;
  }
  _modalStartWerte.set(modal, werte);
  // Kurze Verzoegerung, damit der Dialog sichtbar ist, bevor der
  // Fokus wandert.
  setTimeout(() => {
    const ziel = erstesFeld || modal.querySelector('input, select, textarea, button');
    if (ziel) { try { ziel.focus(); } catch (e) { logError('core', e); } }
  }, 30);
}

function modalSchliessen(modal) {
  if (!modal) return;
  modal.classList.add('hidden');
  // Wichtig: die Passwortfelder werden geleert. Sonst bleibt das
  // Klartext-Passwort im DOM stehen, bis der Dialog das naechste Mal
  // geoeffnet wird.
  try {
    for (const el of modal.querySelectorAll('input[type="password"]')) el.value = '';
  } catch (e) { logError('core', e); }
  if (_fokusVorher && typeof _fokusVorher.focus === 'function') {
    try { _fokusVorher.focus(); } catch (e) { logError('core', e); }
  }
  _fokusVorher = null;
  _modalStartWerte.delete(modal);
}

// Wurde im Dialog etwas geaendert?
function modalGeaendert(modal) {
  const werte = _modalStartWerte.get(modal);
  if (!werte) return false;
  for (const el of modal.querySelectorAll('input, textarea, select')) {
    const schluessel = el.id || el.name || '';
    if (!(schluessel in werte)) continue;
    if (String(el.value) !== String(werte[schluessel])) return true;
  }
  return false;
}

// ESC schliesst das oberste offene Modal.
//
// Wichtig: wenn im Dialog etwas getippt wurde, kommt erst eine
// Rueckfrage. Sonst sind Notiz, E-Mail, Charakter und Passwort nach
// einem reflexartigen ESC einfach weg.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const offen = Array.from(document.querySelectorAll('.modal:not(.hidden)')).pop();
  if (offen) {
    e.preventDefault();
    dialogSchliessenMitFrage(offen);
  }
});

// Einen Dialog schliessen - mit Rueckfrage, wenn etwas geaendert wurde.
//
// Wichtig: ESC und Strg+W muessen sich gleich verhalten. Vorher hat
// ESC nachgefragt, Strg+W aber sofort geschlossen - der Nutzer hat
// im Konto-Dialog getippt und mit Strg+W alles verloren (Notiz,
// E-Mail, Charakter, Passwort).
function dialogSchliessenMitFrage(offen) {
  if (!offen) return;
  if (modalGeaendert(offen)) {
    const weg = confirm(t('msg.discardChanges'));
    if (!weg) return;
  }
  modalSchliessen(offen);
}

// Der Fokus bleibt im Dialog.
//
// Ohne diese Sperre sprang der Fokus beim Tabben hinter den Dialog in
// die Seite - ein Enter loeste dann dort "Loeschen" oder einen anderen
// Knopf aus.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab') return;
  const offen = Array.from(document.querySelectorAll('.modal:not(.hidden)')).pop();
  if (!offen) return;
  const felder = Array.from(offen.querySelectorAll('input, select, textarea, button, [tabindex]'))
    .filter(el => !el.disabled && el.offsetParent !== null && el.tabIndex !== -1);
  if (!felder.length) return;
  const erst = felder[0];
  const letzte = felder[felder.length - 1];
  const aktiv = document.activeElement;
  if (e.shiftKey && (aktiv === erst || !offen.contains(aktiv))) {
    e.preventDefault();
    letzte.focus();
  } else if (!e.shiftKey && (aktiv === letzte || !offen.contains(aktiv))) {
    e.preventDefault();
    erst.focus();
  }
});

// Enter bestaetigt den Dialog.
//
// Wichtig: in den Dialogen gibt es kein <form> - alle Knopf sind
// type="button". Enter hat deshalb gar keine Wirkung: der Nutzer
// tippt den Pfad ein, drueckt Enter, und nichts passiert. Er muss
// sich durch 5 bis 9 Tabstopps bis zum Knopf durchtasten.
//
// Deshalb: Enter in einem Eingabefeld loest den Hauptknopf des
// Dialogs aus.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  if (e.ctrlKey || e.altKey || e.shiftKey) return;
  const offen = Array.from(document.querySelectorAll('.modal:not(.hidden)')).pop();
  if (!offen) return;
  // Wichtig: in den EINSTELLUNGEN loest Enter nichts aus.
  //
  // Vorher loeste Enter den Hauptknopf aus - also "Speichern". Der
  // Nutzer wollte im Feld "Programmdatei" nur seinen Pfad bestaetigen
  // und landete in einem geschlossenen Dialog, in dem die
  // Aenderungen schon gespeichert waren. Ueberraschend und nicht
  // rueckgaengig zu machen.
  if (offen.id === 'settingsModal') return;
  const ziel = e.target;
  const tag = (ziel && ziel.tagName) || '';
  // Nur in Eingabefeldern - in einem Textarea ist Enter ein Zeilenumbruch.
  if (tag !== 'INPUT' && tag !== 'SELECT') return;
  // Der Knopf, der bei Enter gilt: der erste sichtbare "bettaetigt"
  // Knopf des Dialogs (der mit der Klasse btn-primary).
  const knopf = offen.querySelector('button.btn-primary:not([disabled])')
    || offen.querySelector('button:not([disabled])');
  if (!knopf) return;
  e.preventDefault();
  knopf.click();
});
// Die Adresse eines Webviews - oder leer, solange er nicht bereit ist.
//
// Wichtig: getURL() wirft, solange der Webview nicht am DOM haengt und
// "dom-ready" noch nicht kam. Diese Ausnahme landete 106-mal im
// Fehlerprotokoll, obwohl nichts passiert war - und verdeckte echte
// Fehler. Alle Stellen fragen deshalb hier.
function webviewAktuelleUrl(wv) {
  try {
    if (!wv || typeof wv.getURL !== 'function') return '';
    return String(wv.getURL() || '');
  } catch (e) { return ''; }
}

function esc(s){ return String(s||'').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }

// Webviews sind beim Start von init() evtl. noch nicht hochgefahren. Dann geht
// "wv.src = url" verloren, weil nur eine JS-Property gesetzt wird, die Electron
// beim Upgrade verwirft (Attribut bleibt 'about:blank'). Deshalb setzen wir die
// URL zuerst als Attribut und zusaetzlich ueber did-attach.
function assignWebviewSrc(wv, url) {
  if (!wv || !url) return;
  // Wichtig: es gibt ZWEI Wege, und beide muessen greifen.
  //
  // 1. Direkt zuweisen. Der "src" darf auch gesetzt werden, bevor der
  //    Webview angehaengt ist - Electron nimmt ihn dann mit.
  // 2. Beim "did-attach" noch einmal zuweisen. Electron verwirft den
  //    src beim Hochfahren manchmal (das Attribut bleibt dann
  //    "about:blank") - dann faengt der zweite Weg es.
  //
  // Wichtig: frueher gab es ein "done"-Flag. Das blockierte den zweiten
  // Weg - und damit blieb jeder zweite Webview dauerhaft auf
  // about:blank. Das doppelte Setzen ist harmlos (Electron meldet
  // hoechstens ein "ERR_ABORTED" fuer die erste, abgebrochene
  // Navigation).
  const assign = () => {
    try { wv.setAttribute('src', url); } catch (e) { logError('core', e); }
    try { wv.src = url; } catch (e) { logError('core', e); }
  };
  // Weg 1: sofort.
  assign();
  // Weg 2: beim Anhaengen.
  try {
    if (typeof wv.addEventListener === 'function') {
      wv.addEventListener('did-attach', assign, { once: true });
    }
  } catch (e) { logError('core', e); }
  // Bereits angehaengt? Dann ist alles erledigt.
  //
  // Wichtig: der Fehler wird hier stillschweigend geschluckt. Der
  // Webview ist am Anfang noch nicht bereit - getWebContentsId()
  // wirft dann einen Fehler. Der landete 106-mal im
  // Fehlerprotokoll, obwohl nichts passiert war.
  try {
    if (typeof wv.getWebContentsId === 'function' && wv.getWebContentsId()) { assign(); return; }
  } catch (e) { /* noch nicht bereit - das ist normal */ }
  setTimeout(assign, 250);
  // Und noch einmal spaeter: manchmal haengt der erste Versuch.
  setTimeout(assign, 1500);
}

// Verzoegertes Laden: versteckte Reiter werden erst beim ersten Aufruf
// geladen, damit nicht alle Webseiten gleichzeitig beim Start geladen
// werden.
//
// Speicherverbrauch: es wird nur der zuletzt benutzte Reiter gehalten.
// Beim Wechsel wird der vorherige entladen (src = about:blank) und beim
// Zurueckkehren wieder geladen - die Adresse wird dazu gemerkt.
// Nur der aktive Webview bleibt geladen.
//
// Wichtig: es bleiben jetzt die LETZTEN DREI geladen. Vorher wurde
// bei jedem Wechsel der vorherige entladen (src = about:blank) und
// beim Zurueckkehren komplett neu geladen: die Scrollposition, die
// Formularfelder, geoeffnete Details und jeder Spieleinkauf-Stand
// waren weg, und jeder Wechsel kostete mehrere Sekunden
// (metabattle.com, gw2efficiency.com).
const WEBVIEWS_IM_SPEICHER = 3;

// Wie viele Reiter gleichzeitig im Speicher bleiben duerfen.
//
// Wichtig: der Wert steht in den Einstellungen. Drei ist der Standard -
// wer viele Reiter offen hat und wenig Speicher, stellt auf 1; wer
// haeufig zwischen zwei Seiten hin und her springt, auf 5.
function webviewGrenze() {
  const n = Number(config && config.webKeepAlive);
  if (!Number.isFinite(n)) return WEBVIEWS_IM_SPEICHER;
  return Math.min(6, Math.max(1, Math.round(n)));
}

let _aktiverWebview = null;
const _geladeneWebviews = new Set();
// Wann ein Reiter zuletzt benutzt wurde (fuer das Entladen nach Zeit).
const _zuletztBenutzt = new Map();

// Die Reihenfolge, in der die Webviews zuletzt benutzt wurden (neu
// zuerst). Damit werden die aelteren entladen.
let _ladeReihenfolge = [];

// Webview entladen: src leeren, damit die Seite aus dem Speicher geht.
function entladeWebview(wv) {
  if (!wv || wv === _aktiverWebview) return;
  if (!_geladeneWebviews.has(wv)) return;
  _geladeneWebviews.delete(wv);
  try {
    wv.setAttribute('src', 'about:blank');
    wv.src = 'about:blank';
  } catch (e) { logError('core', e); }
}

// Nur der aktive Webview bleibt geladen.
function setzeAktivenWebview(wv) {
  if (!wv || wv === _aktiverWebview) return;
  const vorher = _aktiverWebview;
  _aktiverWebview = wv;
  // Die Reihenfolge merken (der aktive kommt nach vorn).
  _ladeReihenfolge = [wv].concat(_ladeReihenfolge.filter(x => x !== wv));
  _zuletztBenutzt.set(wv, Date.now());
  if (vorher) markiereGeladen(vorher);
  // Ist dieser Webview entladen worden (beim Wechsel weg)? Dann muss
  // die Seite neu geladen werden - sonst steht dort "about:blank".
  if (!_geladeneWebviews.has(wv)) {
    const url = webviewUrl(wv);
    if (url) loadWebview(wv, url);
  }
  // Und die aelteren Reiter entladen - aber nicht alle.
  //
  // Wichtig: vorher wurde nur der unmittelbar vorherige entladen.
  // Nach ein paar Reiterwechseln waren trotzdem mehrere Seiten
  // gleichzeitig im Speicher.
  const grenze = webviewGrenze();
  const zuEntladen = _ladeReihenfolge.slice(grenze);
  for (const alt of zuEntladen) {
    if (alt === _aktiverWebview) continue;
    entladeWebview(alt);
  }
  _ladeReihenfolge = _ladeReihenfolge.slice(0, grenze);
}

// Reiter entladen, die lange nicht benutzt wurden.
//
// Wichtig: die Zahl der gleichzeitig geladenen Reiter ist begrenzt -
// aber der zuletzt benutzte bleibt IMMER geladen, auch wenn man das
// Tool eine Stunde in einem Reiter stehen laesst. Bei 12 Partitionen
// sind das mehrere hundert MB. Wer die Option einschaltet, gibt den
// Speicher nach der eingestellten Zeit frei; beim Zurueckkehren wird
// die gemerkte Adresse neu geladen.
function entladeAlteWebviews() {
  const minuten = Number(config && config.webUnloadMinutes);
  if (!Number.isFinite(minuten) || minuten <= 0) return;
  const grenze = Date.now() - minuten * 60000;
  for (const wv of Array.from(_geladeneWebviews)) {
    if (wv === _aktiverWebview) continue;
    const zuletzt = _zuletztBenutzt.get(wv) || 0;
    if (zuletzt && zuletzt > grenze) continue;
    entladeWebview(wv);
  }
}

// Die Webviews werden alle 60 Sekunden aufraeumen.
//
// Wichtig: Im Hintergrund (Fenster minimiert) wird nichts
// aufgeraeumt. Das Entladen eines Webviews kostet Zeit - und wenn
// der Nutzer gerade nicht hinsieht, bringt es nichts. Beim
// Zurueckkommen wird beim naechsten Durchgang aufgeraeumt.
try {
  setInterval(() => {
    try {
      if (typeof document !== 'undefined' && document.hidden) return;
      entladeAlteWebviews();
    } catch (e) { logError('core.webviews', e); }
  }, 60000);
} catch (e) { /* egal */ }

// Vermerken, dass ein Webview geladen wurde.
//
// Ohne diesen Vermerk passiert nichts: entladeWebview() bricht ab,
// wenn der Webview nicht in der Liste steht - und die Liste war
// immer leer. Damit sind alle 11 Web-Reiter dauerhaft im Speimer
// geblieben, obwohl der Kommentar das Gegenteil beschreibt.
function markiereGeladen(wv) {
  if (wv) {
    _geladeneWebviews.add(wv);
    _zuletztBenutzt.set(wv, Date.now());
  }
}

// Die zuletzt geladene Adresse je Webview merken.
//
// Wichtig: beim Reiterwechsel wird der vorherige Webview entladen
// (src = about:blank), um den Speicher freizugeben. Ohne diese
// Merkliste ginge die Adresse verloren - beim Zurueckkehren bliebe
// eine leere Seite stehen. Der Nutzer wuerde denken, die Webseiten
// waeren kaputt.
const _webviewUrl = new WeakMap();

function merkeWebviewUrl(wv, url) {
  // Wichtig: "about:blank" wird NICHT gemerkt.
  //
  // Beim Reiterwechsel wird der Webview entladen (src = about:blank).
  // Das ausgeloeste Ereignis schrieb danach "about:blank" in die
  // Merkliste - beim Zurueckkehren wurde dann about:blank geladen
  // und der Reiter war leer. Der Nutzer musste die Seite jedes Mal
  // neu auswaehlen.
  if (!wv || !url) return;
  const u = String(url).trim();
  if (!u || u === 'about:blank') return;
  _webviewUrl.set(wv, u);
  // Wichtig: die Adresse wird auch dauerhaft gespeichert, damit sie
  // nach einem Neustart wieder da ist.
  //
  // Vorher war die Merkliste nur im Arbeitsspeicher - nach einem
  // Neustart landete man wieder auf der Startseite der Seite.
  //
  // Wichtig: der Aufruf steht HIER und nicht weiter oben. Vorher stand
  // er vor der Deklaration von "u" - das war ein Fehler in der
  // temporalen Todeszone ("Cannot access 'u' before initialization").
  // Der Einwand brach loadWebview() ab - und damit blieb jeder
  // Web-Reiter auf about:blank stehen.
  merkeWebviewUrlDauerhaft(wv, u);
}

// Die Adresse eines Web-Reiters dauerhaft merken.
//
// Wichtig: nicht bei jedem Navigieren schreiben - das wuerde die
// Config bei jedem Klick neu schreiben. Deshalb wird gemerkt und
// erst beim Wechsel des Reiters oder beim Beenden gespeichert.
let _webviewUrlPending = {};
let _webviewUrlTimer = null;

function merkeWebviewUrlDauerhaft(wv, url) {
  try {
    if (!wv || !wv.id) return;
    // Die ID heisst "<praefix>Webview".
    const key = String(wv.id).replace(/Webview$/, '');
    if (!key || !url) return;
    _webviewUrlPending[key] = String(url);
    if (_webviewUrlTimer) return;
    _webviewUrlTimer = setTimeout(() => {
      _webviewUrlTimer = null;
      const neu = _webviewUrlPending;
      _webviewUrlPending = {};
      if (!Object.keys(neu).length) return;
      const alt = (config && config.webUrls && typeof config.webUrls === 'object')
        ? Object.assign({}, config.webUrls) : {};
      for (const k of Object.keys(neu)) alt[k] = neu[k];
      config = Object.assign({}, config, { webUrls: alt });
      try { window.api.setConfig({ webUrls: alt }); } catch (e) { logError('core', e); }
    }, 1500);
  } catch (e) { logError('core', e); }
}

function webviewUrl(wv) {
  try { return _webviewUrl.get(wv) || ''; } catch (e) { return ''; }
}

const pendingLoads = new Map();

function loadWebview(wv, url) {
  // Der Zoom gilt fuer jeden Webview.
  try { if (typeof wendeZoomAn === 'function') wendeZoomAn(wv); } catch (e) { /* egal */ }
  if (!wv || !url) return;
  // Die Adresse merken - sie wird beim Zurueckkehren gebraucht.
  merkeWebviewUrl(wv, url);
  const view = wv.closest ? wv.closest('.view') : null;
  if (view && view.classList.contains('hidden')) {
    if (pendingLoads.has(wv)) { pendingLoads.set(wv, url); return; }
    pendingLoads.set(wv, url);
    const obs = new MutationObserver(() => {
      if (!view.classList.contains('hidden')) {
        obs.disconnect();
        const u = pendingLoads.get(wv);
        pendingLoads.delete(wv);
        assignWebviewSrc(wv, u);
        markiereGeladen(wv);
      }
    });
    obs.observe(view, { attributes: true, attributeFilter: ['class'] });
    return;
  }
  assignWebviewSrc(wv, url);
  // Der Webview ist ab jetzt geladen - erst dann darf er beim
  // Reiterwechsel wieder entladen werden.
  markiereGeladen(wv);
}

// ---- Dunkelmodus fuer Webseiten (#14) und Text kopieren (#16) ----
//
// Wichtig: die Umsetzung liegt in electron/dunkelmodus.js. Der Renderer
// kann kein Modul laden - deshalb fragt er den Hauptprozess, der die
// Seite direkt umschaltet. Vorher gab es zwei Kopien mit zwei
// verschiedenen CSS-Varianten, und im Hauptprozess fehlte das
// Ausschalten ganz.
const webDarkState = new WeakMap();

async function toggleWebDark(wv, btn){
  if (!wv) return;
  const on = !webDarkState.get(wv);
  webDarkState.set(wv, on);
  try {
    const id = (typeof wv.getWebContentsId === 'function') ? wv.getWebContentsId() : 0;
    const r = await window.api.setWebDark(id, on);
    if (r && r.ok === false) throw new Error((r && r.fehler) || 'unbekannt');
  } catch (e) {
    logError('core', e);
    // Der Fehler muss sichtbar sein - sonst wuerde der Knopf nur
    // umspringen und die Seite bliebe weiss.
    appendLog(t('web.darkFailed').replace('{error}', (e && e.message) || String(e)));
  }
  if (btn) {
    btn.classList.toggle('btn-primary', on);
    btn.title = on ? t('btn.darkLight') : t('btn.dark');
  }
  appendLog(t(on ? 'web.darkOn' : 'web.darkOff') + ' (' + esc(btn ? btn.id.replace('Dark','') : 'Webseite') + ').');
}

async function copyFromWebview(wv){
  if (!wv) return;
  try {
    const text = await wv.executeJavaScript(
      'String(window.getSelection ? window.getSelection().toString() : "")', true);
    if (!text || !text.trim()) { appendLog(t('msg.nothingSelected')); return; }
    await window.api.copyText(text);
    merkeClip(text);
    appendLog(t('msg.copiedChars').replace('{count}', text.length));
  } catch (e) {
    appendLog(t('msg.copyFailed') + e.message);
  }
}

// ============================================================
// Farming-Route-Tracker
// ============================================================
// Merkt sich, welche Farming-Routen fuer heute schon abgehakt wurden.
// Die Daten liegen im localStorage und werden bei jedem Tag neu gestartet.
const FARM_TRACKER_KEY = 'gw2-farm-tracker';

// Das heutige Datum in der Zeitzone des Rechners.
//
// Wichtig: nicht toISOString() - das liefert UTC. Zwischen 00:00 und
// 02:00 Uhr (Sommerzeit) wuerde der Tracker sonst schon am Vortag
// zurueckgesetzt. Der Hauptprozess rechnet die Spielzeit genauso mit
// dem lokalen Datum.
function heuteLokal() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

// Das gestrige Datum (fuer die Toleranz unten).
function gesternLokal() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

function loadFarmTracker() {
  try {
    const raw = localStorage.getItem(FARM_TRACKER_KEY);
    if (!raw) return { date: heuteLokal(), done: {}, historie: {} };
    const data = JSON.parse(raw);
    const heute = heuteLokal();
    // Wichtig: ein Tag Toleranz.
    //
    // Vorher wurden die Haken um Mitternacht geloescht. Eine
    // Farm-Runde ueber Mitternacht (typisch: abends) verlor dadurch
    // saemtliche Haken - am naechsten Abend war alles wieder offen
    // und der Nutzer hakt dieselbe Route doppelt ab.
    //
    // Deshalb bleiben die Haken vom Vortag noch einen Tag stehen.
    if (data.date !== heute && data.date !== gesternLokal()) {
      return { date: heute, done: {}, historie: {} };
    }
    return data;
  } catch (e) {
    logError('core', e);
    return { date: heuteLokal(), done: {}, historie: {} };
  }
}

function saveFarmTracker(data) {
  try { localStorage.setItem(FARM_TRACKER_KEY, JSON.stringify(data)); }
  catch (e) { logError('core', e); }
  sichereLocalDaten();
}

// Die Daten aus dem localStorage fuer die Sicherung sichern.
//
// Wichtig: der Farm-Tracker und die Zwischenablage-History lagen nur
// im localStorage des Renderers - in keiner Sicherung. Nach einem
// Umzug auf einen neuen Rechner (oder dem Einspielen einer Sicherung)
// waren alle Haken weg und die Zwischenablage leer.
function sichereLocalDaten() {
  try {
    if (!window.api || typeof window.api.saveLocalData !== 'function') return;
    const lesen = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
    window.api.saveLocalData({
      farmTracker: lesen(FARM_TRACKER_KEY),
      clipHistory: lesen(CLIP_HISTORY_KEY),
      stand: new Date().toISOString(),
    }).catch((e) => logError('core', e));
  } catch (e) { logError('core', e); }
}

// Die Adresse einer Farm-Route vereinheitlichen.
//
// Wichtig: der Haken im Knopf und der Haken in der Auswahlliste
// benutzen dieselbe Adresse. Landet der Webview auf
// "https://true-farming.com/" (ohne www) oder mit "http://", passte
// das nicht zusammen - der Haken stand in der Liste, der Knopf war
// leer (oder umgekehrt). Der Nutzer hakt die Route dann doppelt ab.
function normFarmUrl(url) {
  let u = String(url || '').trim();
  if (!u) return '';
  u = u.replace(/^https?:\/\//i, '');
  u = u.replace(/^www\./i, '');
  u = u.split('?')[0].split('#')[0];
  u = u.replace(/\/+$/, '');
  return u.toLowerCase();
}

function isFarmDone(url) {
  const data = loadFarmTracker();
  return !!data.done[normFarmUrl(url)];
}

function toggleFarmDone(url) {
  const data = loadFarmTracker();
  const key = normFarmUrl(url);
  if (data.done[key]) delete data.done[key];
  else data.done[key] = new Date().toISOString();
  // Wichtig: die Historie merken.
  //
  // Vorher gab es nur "heute erledigt". Welche Route an welchem
  // Tag lief, war danach nicht mehr sichtbar - und genau das ist
  // die interestinge Information beim Farmen.
  if (!data.historie || typeof data.historie !== 'object') data.historie = {};
  const tag = heuteLokal();
  if (!data.historie[tag] || typeof data.historie[tag] !== 'object') data.historie[tag] = {};
  if (data.done[key]) data.historie[tag][key] = true;
  else delete data.historie[tag][key];
  // Und die Historie beschneiden: nur die letzten 7 Tage.
  const alt = Object.keys(data.historie).sort();
  while (alt.length > 7) {
    const weg = alt.shift();
    delete data.historie[weg];
  }
  saveFarmTracker(data);
  return !!data.done[key];
}

// Die Wochenuebersicht der Farm-Routen.
//
// Wichtig: welche Route an wie vielen Tagen lief. Das ist die
// Information, die beim Farmen hilft - die genaue Uhrzeit nicht.
function farmWochenUebersicht() {
  try {
    const data = loadFarmTracker();
    const historie = data.historie || {};
    const zaehler = {};
    for (const tag of Object.keys(historie)) {
      for (const url of Object.keys(historie[tag] || {})) {
        zaehler[url] = (zaehler[url] || 0) + 1;
      }
    }
    const eintraege = Object.keys(zaehler)
      .sort((a, b) => zaehler[b] - zaehler[a])
      .map(u => u + ' (' + zaehler[u] + 'x)');
    if (!eintraege.length) return '';
    return t('farm.weekSummary').replace('{liste}', eintraege.join(', '));
  } catch (e) {
    logError('core', e);
    return '';
  }
}

// Die Knöpfe am Protokoll.
const btnLogClear = document.getElementById('btnLogClear');
if (btnLogClear) btnLogClear.addEventListener('click', () => leereLog());
const btnLogReload = document.getElementById('btnLogReload');
if (btnLogReload) btnLogReload.addEventListener('click', () => ladeLogAusDatei());

// Das Protokoll leeren.
//
// Wichtig: die Box war nur ein_impliziter_ Cut bei 200 Zeilen.
// Ein Knopf zum Leeren fehlte (anders als bei der Zwischenablage).
function leereLog() {
  const logBox = document.getElementById('logBox');
  if (logBox) logBox.innerHTML = '';
  if (typeof window.api.clearLogFile === 'function') {
    window.api.clearLogFile().catch((e) => logError('core', e));
  }
}

// Das Protokoll aus der Datei laden.
//
// Wichtig: die Datei neben der EXE war fuer den Nutzer nicht
// erreichbar - er sollte sie aber im Fehlerbericht mitschicken
// koennen.
async function ladeLogAusDatei() {
  const logBox = document.getElementById('logBox');
  if (!logBox) return;
  try {
    if (typeof window.api.readLogFile !== 'function') return;
    const r = await window.api.readLogFile();
    if (r && r.inhalt) {
      logBox.innerHTML = '';
      const zeilen = r.inhalt.split(/\r?\n/).filter(Boolean).slice(-200);
      for (const z of zeilen.reverse()) appendLog(z, true);
    }
  } catch (e) { logError('core', e); }
}

// ============================================================
// Zwischenablage-History
// ============================================================
// Die zuletzt kopierten Wegpunkt-Codes werden gemerkt, damit sie nicht
// jedes Mal aus dem Ereignisprotokoll heraussucht werden muessen.
const CLIP_HISTORY_KEY = 'gw2-clipboard-history';
const CLIP_HISTORY_MAX = 20;

function ladeClipHistory() {
  try {
    const raw = localStorage.getItem(CLIP_HISTORY_KEY);
    if (!raw) return [];
    const liste = JSON.parse(raw);
    return Array.isArray(liste) ? liste : [];
  } catch (e) {
    logError('core', e);
    return [];
  }
}

function merkeClip(text) {
  const wert = String(text || '').trim();
  if (!wert) return;
  const liste = ladeClipHistory().filter(e => e.text !== wert);
  liste.unshift({ text: wert, time: Date.now() });
  if (liste.length > CLIP_HISTORY_MAX) liste.length = CLIP_HISTORY_MAX;
  try { localStorage.setItem(CLIP_HISTORY_KEY, JSON.stringify(liste)); }
  catch (e) { logError('core', e); }
  // Und fuer die Sicherung ablegen (siehe sichereLocalDaten).
  sichereLocalDaten();
  // Die Liste im Fenster aktualisieren - sonst sieht man die
  // kopierten Codes erst nach einem Neustart.
  renderClipHistory();
}

// Die Zwischenablage-History anzeigen.
//
// Vorher wurden die kopierten Codes zwar gemerkt, aber nirgends
// angezeigt - sie waren fuer den Nutzer unerreichbar.
function renderClipHistory() {
  const box = document.getElementById('clipBox');
  if (!box) return;
  const liste = ladeClipHistory();
  const zaehler = document.getElementById('clipCount');
  if (zaehler) zaehler.textContent = liste.length ? String(liste.length) : '';
  if (!liste.length) {
    box.innerHTML = '<div class="muted small">' + esc(t('clip.empty')) + '</div>';
    return;
  }
  box.innerHTML = liste.map((e, i) => {
    let zeit = '';
    try {
      zeit = new Date(e.time || Date.now())
        .toLocaleTimeString(typeof gebiet === 'function' ? gebiet() : 'de-DE', { hour: '2-digit', minute: '2-digit' });
    } catch (err) { zeit = ''; }
    const text = String(e.text || '');
    const kurz = text.length > 60 ? text.slice(0, 60) + '…' : text;
    return '<button class="clip-item" data-clip-index="' + i + '" title="' + esc(t('clip.copy')) + '">'
      + '<span class="clip-text">' + esc(kurz) + '</span>'
      + '<span class="clip-time muted small">' + esc(zeit) + '</span></button>';
  }).join('');
}

// Die Zwischenablage leeren.
function leereClipHistory() {
  try { localStorage.removeItem(CLIP_HISTORY_KEY); } catch (e) { logError('core', e); }
  renderClipHistory();
}

function accName(accountId){ const a=(config?.accounts||[]).find(x=>x.id===accountId); return a ? a.name : accountId; }
// Aktiver Filter fuer das Ereignisprotokoll.
let _logFilter = '';
function setzeLogFilter(text) {
  _logFilter = String(text || '');
  wendeLogFilterAn();
}

// Blendet die Protokoll-Eintraege aus, die nicht zum Filter passen.
function wendeLogFilterAn() {
  const suche = _logFilter.trim().toLowerCase();
  const eintraege = logBox.querySelectorAll('.entry');
  let sichtbar = 0;
  for (const el of eintraege) {
    const treffer = !suche || el.textContent.toLowerCase().includes(suche);
    el.style.display = treffer ? '' : 'none';
    if (treffer) sichtbar++;
  }
  const zaehler = document.getElementById('logCount');
  if (zaehler) {
    zaehler.textContent = suche
      ? t('acc.logCount').replace('{shown}', sichtbar).replace('{total}', eintraege.length)
      : '';
  }
}

function appendLog(msg){
  const d=document.createElement('div');
  d.className='entry';
  const zeit=new Date().toLocaleTimeString();
  d.textContent=`[${zeit}] ${msg}`;
  logBox.prepend(d);
  while (logBox.childElementCount > 200) logBox.removeChild(logBox.lastChild);
  // Nur anzeigen, wenn der aktive Filter passt
  if (_logFilter) {
    const suche = _logFilter.trim().toLowerCase();
    d.style.display = d.textContent.toLowerCase().includes(suche) ? '' : 'none';
  }
}

function statusBadge(state, acc){
  // Wichtig: auch der Zustand "laeuft" braucht einen Badge. Ohne ihn
  // war der wichtigste Zustand der einzige ohne farbliche Hervorhebung
  // - die Klasse .badge.run war im CSS vorhanden, wurde aber nie
  // benutzt.
  if (state==='running') return '<span class="badge run">' + esc(t('status.running')) + '</span>';
  // GW2 laeuft, steht aber noch im Login-Bildschirm (Anmeldeklick laeuft).
  if (state==='login') return '<span class="badge warn">' + esc(t('status.login')) + '</span>';
  if (state==='setup') return '<span class="badge warn">' + esc(t('status.setup')) + '</span>';
  // Ein Absturz und eine gescheiterte Anmeldung sind eigene Zustaende.
  // Vorher fielen beide in den else-Zweig und zeigten "bereit" - nach
  // einem Absturz sah die Karte aus wie im Leerlauf.
  if (state==='crashed') return '<span class="badge err">' + esc(t('status.crashed')) + '</span>';
  if (state==='loginfailed') return '<span class="badge err">' + esc(t('status.loginfailed')) + '</span>';
  // Wichtig: auch der Fehlerzustand bekommt ein Badge. Vorher
  // stand dort nackter Text - optisch identisch zu einer Notiz,
  // obwohl es der schwerwiegendste Zustand ist.
  if (state==='error') return '<span class="badge err">' + esc(t('status.error')) + '</span>';
  // "Bereit" hiess bisher alles, was nicht laeuft - auch ein Konto, das
  // noch nie gespielt wurde und gar kein Profil hat. Das ist mehrdeutig:
  // "bereit" heisst nicht "kann starten".
  if (acc) {
    if (acc.setupOffen) return '<span class="badge warn">' + esc(t('status.setupOpen')) + '</span>';
    if (!Number(acc.playMinutes) && !acc.lastPlayed) {
      return '<span class="badge warn">' + esc(t('status.neverPlayed')) + '</span>';
    }
    if (!Number(acc.profileSize)) {
      return '<span class="badge warn">' + esc(t('status.noProfile')) + '</span>';
    }
  }
  return '<span class="badge ok">' + esc(t('status.ready')) + '</span>';
}

function accIsRunning(acc){
  const st = statuses[acc.id]?.state;
  // 'login' heisst: GW2 laeuft, steht aber noch im Login-Bildschirm.
  // Das zaehlt auch als laufend, sonst waere der Start-Knopf aktiv
  // und man koennte GW2 doppelt starten.
  if (st === 'running' || st === 'setup' || st === 'login') return true;
  return !!(externalStates && externalStates[acc.id] && externalStates[acc.id].running);
}

// Laeuft gerade ein anderes Konto?
//
// GW2 kann pro Windows-Benutzer nur einmal laufen - das Local.dat
// liegt im %APPDATA%. Wer ein zweites Konto starten will, muss das
// laufende zuerst beenden. Der Knopf "Wechseln" macht genau das in
// einem Schritt: laufende Instanz beenden, warten, anderes starten.
function laeuftAnderesKonto(acc){
  for (const a of config?.accounts || []) {
    if (!a || a.id === acc.id) continue;
    if (accIsRunning(a)) return true;
  }
  return false;
}

function playtimeText(acc){
  const mins = Number(acc.playMinutes) || 0;
  if (!mins) return '–';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? t('acc.hoursMinutes').replace('{h}', h).replace('{m}', m) : t('acc.minutesOnly').replace('{m}', m);
}

// Letzte Session als kurze Zeile
function sessionText(acc){
  const s = acc.lastSession;
  if (!s) return '';
  const bits = [];
  // "unter 1 Min." statt die Angabe einfach zu schlucken: sonst sieht man
  // nach einem kurzen Start ueberhaupt keine Session mehr und wundert sich,
  // wohin die Zeit gefahren ist.
  bits.push(s.minutes ? t('acc.minutesOnly').replace('{m}', s.minutes) : t('acc.underOneMin'));
  if (s.character) bits.push(s.character);
  if (s.crashed) bits.push(t('acc.crashed') + (s.exception ? ' (' + s.exception + ')' : ''));
  return bits.length ? t('acc.lastSession') + ' ' + bits.join(' · ') : '';
}

// Nutzungs-Heatmap aus der playHistory.
//
// Der Zeitraum ist einstellbar (7 / 30 / 90 Tage). Die Daten werden
// laenger gespeichert - angezeigt wird nur der eingestellte Bereich.
//
// Die Heatmap wird nur neu gezeichnet, wenn sich die Spielzeit
// geaendert hat. Sonst wuerde sie bei jedem Buchstaben im
// Suchfeld und jeder Statusaenderung komplett neu aufgebaut.
let _heatmapSignatur = '';

// Wie viele Tage die Heatmap zeigen soll.
function heatmapTage(){
  const n = Number(config?.heatmapDays) || 7;
  if (n === 30 || n === 90) return n;
  return 7;
}

// Die Kennzahl der Spielzeit-Historie eines Kontos: Anzahl der Tage
// und Summe der Minuten.
//
// Wichtig: das Ergebnis wird zwischengespeichert. Der Schluessel ist
// das Historie-Objekt selbst - aendert es sich (durch eine neue
// Buchung), ist der Cache ungueltig.
const _historieCache = new WeakMap();
function historieKennzahl(acc) {
  const h = acc && acc.playHistory;
  if (!h || typeof h !== 'object') return '0';
  const treffer = _historieCache.get(h);
  if (treffer !== undefined) return treffer;
  let summe = 0;
  let anzahl = 0;
  for (const k of Object.keys(h)) {
    summe += Number(h[k]) || 0;
    anzahl++;
  }
  const kennzahl = anzahl + '/' + summe;
  _historieCache.set(h, kennzahl);
  return kennzahl;
}

function renderHeatmap(){
  const box = document.getElementById('usageHeatmap');
  const sum = document.getElementById('usageSummary');
  if (!box || !sum) return;
  const accounts = config?.accounts || [];
  const tage = heatmapTage();
  // Ab 30 Tagen sind die Spalten zu schmal fuer eine
  // Wochentags-Beschriftung - dann gibt es nur die Monatsmarken.
  const kompakt = tage > 7;

  // Signatur aus der Spielzeit aller Konten bilden
  //
  // Wichtig: die Historie wird nicht bei jedem Tastendruck neu
  // durchsummiert. Vorher stand hier Object.keys + Object.values +
  // reduce ueber die ganze Historie ALLER Konten - bei 30 Konten x
  // 90 Tagen sind das tausende Operationen pro Tastendruck im
  // Suchfeld (spuerbare Verzoegerung).
  const signatur = tage + '|' + accounts
    .map(a => (a.id || '') + ':' + (Number(a.playMinutes) || 0) + ':' + historieKennzahl(a))
    .join('|');
  if (signatur === _heatmapSignatur && box.childElementCount) return;
  _heatmapSignatur = signatur;
  // map: "YYYY-MM-DD|Hour" -> Minuten
  const map = {};
  let total = 0;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - (tage - 1));
  cutoff.setHours(0, 0, 0, 0);
  const days = [];
  for (let i = 0; i < tage; i++) {
    const d = new Date(cutoff);
    d.setDate(cutoff.getDate() + i);
    days.push(d);
  }
  for (const acc of accounts) {
    const hist = acc.playHistory;
    if (!hist || typeof hist !== 'object') continue;
    for (const [day, mins] of Object.entries(hist)) {
      const d = new Date(day + 'T00:00:00');
      if (isNaN(d.getTime()) || d < cutoff) continue;
      // Stunden anteilig ueber den Tag verteilen, damit ein Tageswert sichtbar wird
      const h = new Date(day + 'T12:00:00');
      const hkey = day + '|' + h.getHours();
      map[hkey] = (map[hkey] || 0) + (Number(mins) || 0);
      total += Number(mins) || 0;
    }
  }
  let cells = '';
  days.forEach((d, i) => {
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const mins = map[day + '|12'] || 0;
    const lvl = mins <= 0 ? 0 : mins < 30 ? 1 : mins < 90 ? 2 : mins < 180 ? 3 : 4;
    const wdListe = Array.isArray(t('weekdays')) ? t('weekdays') : ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
    const wd = wdListe[d.getDay()];
    // Bei langen Zeitraeumen nur der Monatsanfang bekommt eine
    // Beschriftung - sonst stuende unter jeder Spalte ein Buchstabe.
    let lbl = '';
    if (!kompakt) {
      lbl = `<div class="hm-lbl">${esc(wd)}</div>`;
    } else if (d.getDate() === 1) {
      const monat = d.toLocaleDateString(typeof gebiet === 'function' ? gebiet() : 'de-DE', { month: 'short' });
      // Die erste Spalte sitzt am linken Rand - ihr Label darf nicht
      // nach links aus dem Kasten ragen.
      const cls = i === 0 ? 'hm-lbl hm-lbl-first' : 'hm-lbl';
      lbl = `<div class="${cls}">${esc(monat)}</div>`;
    }
    cells += `<div class="hm-col" title="${esc(day)} (${esc(wd)}): ${esc(mins)} ${esc(t('acc.minutes'))}">`
      + `<div class="hm-cell" data-l="${lvl}"></div>`
      + lbl + `</div>`;
  });
  box.innerHTML = cells;
  box.classList.toggle('kompakt', kompakt);
  if (total > 0) {
    const top = [...(config.accounts || [])]
      .filter(a => Number(a.playMinutes) > 0)
      .sort((a, b) => (b.playMinutes - a.playMinutes))[0];
    const h = Math.floor(total / 60), m = total % 60;
    sum.textContent = t('acc.lastDays').replace('{days}', tage).replace('{h}', h).replace('{m}', m)
      + (top ? t('acc.mostPlayed').replace('{name}', top.name) : '')
      + wochentagText();
  } else {
    sum.textContent = t('acc.noPlaytime');
  }
}

// Der Wochentag mit der meisten Spielzeit.
//
// Wichtig: aus den vorhandenen Daten zu rechnen kostet nichts und
// beantwortet eine Frage, die sich bei der Heatmap immer stellt:
// "wann spiele ich eigentlich?"
function wochentagText() {
  try {
    const proTag = {};
    for (const acc of (config && config.accounts) || []) {
      const hist = acc && acc.playHistory;
      if (!hist || typeof hist !== 'object') continue;
      for (const tag of Object.keys(hist)) {
        const d = new Date(tag + 'T12:00:00');
        if (isNaN(d.getTime())) continue;
        const wd = d.getDay();
        proTag[wd] = (proTag[wd] || 0) + (Number(hist[tag]) || 0);
      }
    }
    const eintraege = Object.keys(proTag).map(w => [Number(w), proTag[w]])
      .filter(e => e[1] > 0)
      .sort((a, b) => b[1] - a[1]);
    if (!eintraege.length) return '';
    const wdListe = Array.isArray(t('weekdays')) ? t('weekdays') : ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
    const name = wdListe[eintraege[0][0]] || '';
    if (!name) return '';
    return t('acc.mostWeekday').replace('{day}', name);
  } catch (e) {
    logError('core', e);
    return '';
  }
}

// Signatur einer Konto-Karte: Veraendert sie sich, muss die Karte
// neu aufgebaut werden. So werden bei jedem Statusupdate nur die
// tatsaechlich geaenderten Karten angefasst.
function signatur(acc) {
  const st = statuses[acc.id]?.state || 'stopped';
  const ext = externalStates && externalStates[acc.id];
  return [
    acc.name, acc.profileFile, acc.notes, st,
    // Tags stehen auf der Karte - ohne sie hier bliebe sie nach dem
    // Speichern unveraendert (Diff-Rendering).
    Array.isArray(acc.tags) ? acc.tags.join(',') : '',
    acc.playMinutes, acc.lastPlayed,
      // Wichtig: "lastLogin" gehoert in die Signatur. Sonst erschien
      // die Zeile "Letzte Anmeldung" erst, wenn die Karte aus einem
      // anderen Grund neu gebaut wurde - praktisch also erst nach
      // dem Ende der Sitzung.
      acc.lastLogin || '',
    acc.lastSession ? acc.lastSession.minutes + '/' + (acc.lastSession.character || '') + '/' + (acc.lastSession.crashed ? 1 : 0) : '',
    ext && ext.running ? ext.pid : '',
    // Das Passwort und der Charakter tauchen in der Karte auf - ohne
    // sie waere die Karte nach dem Speichern nicht neu aufgebaut.
    acc.character || '',
    acc.passwordEnc ? 'pw' : '',
    // Der Anmeldeanbieter steht auf der Karte - ohne ihn hier wuerde
    // die Karte nach dem Aendern nicht neu aufgebaut.
    acc.provider || '',
    // Ebenso die Groesse des Profils und der Zustand der Einrichtung.
    acc.profileSize || 0,
    acc.setupOffen ? '1' : '',
    // Der Knopf "Wechseln" erscheint, wenn ein anderes Konto laeuft.
    // Ohne diesen Eintrag bliebe die Karte unveraendert, wenn ein
    // anderes Konto zu laufen beginnt - der Knopf kaeme dann gar nicht.
    laeuftAnderesKonto(acc) ? 'x' : '',
    // Der Blish-Status gehoert in die Signatur - sonst bleibt die
    // Karte stehen, wenn sich der Status aendert.
    blishStatus ? blishStatus.laeuft ? "b1" : "b0" : "",
    // Die Zeichen aus der API und die Sitzungshistorie gehoeren
    // auch in die Signatur - sonst bleiben die Karten stehen.
    apiZeichen.length ? apiZeichen.map(c => c.name + c.level).join(",") : "",
    (acc.sessions && acc.sessions.length) ? String(acc.sessions.length) : "",
  ].join('|');
}

// Die Zeichen des API-Schluessels.
//
// Wichtig: sie gehoeren zu dem Konto, zu dem der API-Schluessel
// gehoert - nicht zu allen. Sie werden deshalb nur bei einem
// Zeichen angezeigt, dessen Name zum Konto passt.
let apiZeichen = [];

async function ladeApiZeichen() {
  try {
    if (!window.api || typeof window.api.apiCharacters !== 'function') return [];
    const r = await window.api.apiCharacters();
    apiZeichen = (r && r.ok && Array.isArray(r.characters)) ? r.characters : [];
  } catch (e) { apiZeichen = []; }
  return apiZeichen;
}

// Der Zusatz zu einem Zeichen auf der Konto-Karte.
function zeichenZusatz(name) {
  if (!name || !apiZeichen.length) return '';
  const z2 = apiZeichen.find(c => String(c.name || '').toLowerCase() === String(name).toLowerCase());
  if (!z2) return '';
  const teile = [];
  if (z2.level) teile.push('Level ' + z2.level);
  if (z2.world) teile.push(z2.world);
  if (!teile.length) return '';
  return ' (' + teile.join(', ') + ')';
}

// Der Blish-Status des Tools.
//
// Wichtig: der Status wird einmal geholt und dann gemerkt. Ohne
// das wuerde die Karte bei jedem Aufbau eine Meldung an den
// Hauptprozess schicken - bei 15 Konten sind das 15 Abfragen
// (PowerShell!) pro Aufbau.
let blishStatus = null;

async function ladeBlishStatus() {
  try {
    if (!window.api || typeof window.api.blishInfo !== 'function') return;
    blishStatus = await window.api.blishInfo();
  } catch (e) { blishStatus = null; }
}

// Der Hinweis auf der Konto-Karte.
function blishHinweis() {
  // Wichtig: nur wenn Blish ueberhaupt benutzt wird. Sonst steht
  // bei jedem Konto "Blish fehlt" - obwohl es niemanden stört.
  if (!config || !config.launchBlish || !config.blishExe) return '';
  if (!blishStatus) return '';
  const text = blishStatus.laeuft ? t('acc.blishRunning') : t('acc.blishMissing');
  return `<div class="meta">${esc(t('acc.blishShort'))}: ${esc(text)}</div>`;
}

// Die Historie der Sitzungen auf der Karte.
//
// Wichtig: vorher gab es nur die letzte Sitzung. Wie oft und wie
// lange gespielt wurde, war danach nicht mehr sichtbar.
function sitzungsVerlauf(acc) {
  const liste = Array.isArray(acc && acc.sessions) ? acc.sessions : [];
  if (!liste.length) return '';
  const zeilen = liste.slice().reverse().map(s => {
    const zeit = s.endedAt ? new Date(s.endedAt).toLocaleString() : '';
    const min = Number(s.minutes) || 0;
    const ab = min < 60 ? (min + ' ' + t('acc.minutes'))
      : (Math.floor(min / 60) + ' ' + t('acc.hoursMinutes').split(' ')[0] + ' ' + Math.round((min % 60) / 6) + '0');
    const name = s.character ? (' - ' + s.character) : '';
    const st = s.crashed ? (' - ' + t('acc.crashed')) : '';
    return `<div class="meta">${esc(zeit)}: ${esc(ab)}${esc(name)}${esc(st)}</div>`;
  }).join('');
  return `<details class="acc-sessions"><summary>${esc(t('acc.sessionHistory'))} (${liste.length})</summary>${zeilen}</details>`;
}

// HTML einer einzelnen Konto-Karte.
function htmlKarte(acc, isRunning, st) {
  const ext = externalStates && externalStates[acc.id];
  const last = acc.lastPlayed ? new Date(acc.lastPlayed).toLocaleString() : t('acc.never');
  const extHint = (ext && ext.running && ext.pid && !ext.managed)
    ? `<div class="meta">${esc(t('acc.outsideTool'))} (PID ${esc(ext.pid)})</div>` : '';
  return `
      <div class="account-card" data-id="${esc(acc.id)}">
        <div class="name">${esc(acc.name)}</div>
        <!-- Wichtig: die Laufzeit der laufenden Sitzung. -->
      ${isRunning && laufzeitText(statuses[acc.id] && statuses[acc.id].laufzeitSeit) ? `<div class="meta acc-laufzeit">${esc(t('acc.runningFor'))} ${esc(laufzeitText(statuses[acc.id] && statuses[acc.id].laufzeitSeit))}</div>` : ''}
      <div class="meta">${esc(t('acc.profile'))} ${esc(acc.profileFile)}${acc.profileSize ? ' (' + esc(groesseText(acc.profileSize)) + ')' : ''}</div>
      <!-- Wichtig: die E-Mail fehlte auf der Karte. Bei 10 Konten
           ist sie genau die Information, die man zuerst braucht,
           um die Karten auseinanderzuhalten. -->
      <!-- Wichtig: die E-Mail ist ein Knopf. Ein Klick kopiert
           sie - praktisch, wenn man sie an jemanden schickt. -->
      ${acc.email ? `<div class="meta"><button type="button" class="link-button" data-action="copyemail" data-email="${esc(acc.email)}" title="${esc(t('acc.copyEmail'))}">${esc(acc.email)}</button></div>` : ''}
      <!-- Und der Anmeldeanbieter: der globale zaehlt, wenn das
           Konto keinen eigenen hat. -->
      ${(acc.provider || config?.provider) ? `<div class="meta">${esc(t('acc.providerShort'))}: ${esc(acc.provider || config?.provider)}</div>` : ''}
        <!-- Und der Zusatz aus der API (Level, Welt). -->
        ${acc.character && zeichenZusatz(acc.character) ? `<div class="meta">${esc(zeichenZusatz(acc.character))}</div>` : ''}
        ${acc.character ? `<div class="meta">${esc(t('acc.character'))}: ${esc(acc.character)}</div>` : ''}
        <!-- Und der Blish-Status. Vorher stand er nur in den
             Einstellungen - wer ein Konto startet, sah aber, ob
             Blish ueberhaupt mitlaeuft. -->
        ${blishHinweis()}
        <div class="meta">${esc(t('acc.lastUsed'))} ${esc(last)}</div>
        ${acc.lastLogin ? `<div class="meta">${esc(t('acc.lastLogin'))} ${esc(new Date(acc.lastLogin).toLocaleString())}</div>` : ''}
        <div class="meta">${esc(t('acc.playtimeTotal'))} ${esc(playtimeText(acc))}</div>
        ${acc.lastSession ? `<div class="meta">${esc(sessionText(acc))}</div>` : ''}
        ${extHint}
        ${acc.notes ? `<div class="meta">${esc(acc.notes)}</div>` : ''}
        ${Array.isArray(acc.tags) && acc.tags.length ? `<div class="meta acc-tags">${acc.tags.map(x => `<span class="tag">${esc(x)}</span>`).join(' ')}</div>` : ''}
        <div>${statusBadge(isRunning && st === 'stopped' ? 'running' : st, acc)}</div>
        <!-- Und die Historie der Sitzungen. -->
        ${sitzungsVerlauf(acc)}
        <div class="card-actions">
          <button class="btn btn-primary btn-sm" data-action="start" ${isRunning?'disabled':''}>${esc(t('acc.start'))}</button>
          ${(!isRunning && laeuftAnderesKonto(acc)) ? `<button class="btn btn-sm" data-action="switch" title="${esc(t('acc.switchTitle'))}">${esc(t('acc.switch'))}</button>` : ''}
          <button class="btn btn-sm" data-action="setup" ${isRunning?'disabled':''}>${esc(t('acc.setup'))}</button>
          <button class="btn btn-danger btn-sm" data-action="stop" ${isRunning?'':'disabled'}>${esc(t('acc.stop'))}</button>
          <!-- Und der harte Notausgang: ein haengendes GW2
               beenden. Sonst muss der Nutzer den Task-Manager
               nehmen - das Tool verweigert sonst jeden Start. -->
          <button class="btn btn-sm btn-danger" data-action="kill" title="${esc(t('acc.killTitle'))}">${esc(t('acc.kill'))}</button>
          <!-- Wichtig: der Neustart. Nach einem Absturz muss man
               nicht erst stoppen und dann wieder starten. -->
          ${isRunning ? `<button class="btn btn-sm" data-action="restart" title="${esc(t('acc.restartTitle'))}">${esc(t('acc.restart'))}</button>` : ''}
          <button class="btn btn-sm" data-action="health" title="${esc(t('acc.healthTitle'))}">${esc(t('acc.health'))}</button>
          ${acc.passwordEnc ? `<button class="btn btn-sm" data-action="copypw" title="${esc(t('acc.pwCopyTitle'))}">🔑</button>` : ''}
          <button class="btn btn-sm" data-action="edit">${esc(t('acc.edit'))}</button>
          <button class="btn btn-sm" data-action="del">${esc(t('acc.delete'))}</button>
        </div>
      </div>`;
}

// Das gefilterte Ergebnis wird zwischengespeichert. Das Filtern
// lief bei jedem Tastendruck im Suchfeld ueber alle Konten.
let _filterCache = null;
let _filterCacheKey = '';

function filtereKonten() {
  // Wichtig: geloeschte Konten (im Papierkorb) werden nicht
  // angezeigt. Sie bleiben in der Config, damit sie wiederhergestellt
  // werden koennen - ein loeschtes Konto war sonst unwiederbringlich.
  const all = (config?.accounts || []).filter(a => !a || !a.deletedAt);
  const q = (accSearchEl?.value || '').trim().toLowerCase();
  const filter = accFilterEl?.value || 'all';
  const sortierung = (accSortEl && accSortEl.value) || 'config';

  // Signatur aus Config-Stand, Suchbegriff, Filter und Sortierung
  //
  // Wichtig: auch der Zustand der extern laufenden Instanzen und
  // der letzte Spieltag gehoeren dazu. accIsRunning() richtet sich
  // nach externalStates - ohne sie im Schluessel waere der Filter
  // "Laufend" veraltet, sobald eine Instanz ausserhalb des Tools
  // laeuft.
  //
  // Und die Sortierung gehoert auch in den Schluessel: sonst lieferte
  // der Cache die alte Reihenfolge zurueck - das Auswahlfeld waere
  // dann wirkungslos.
  const key = all.length + '|' + q + '|' + filter + '|' + sortierung + '|' +
    all.map(a => {
      const st = statuses[a.id]?.state || '';
      const ext = externalStates && externalStates[a.id];
      const extTeil = ext ? (ext.running ? '1' : '0') + (ext.managed ? 'm' : 'x') + (ext.pid || '') : '-';
      // Der Anmeldeanbieter gehoert dazu: ohne ihn bliebe die
      // gefilterte Liste (und damit die Karte) auf dem alten Stand -
      // nach dem Wechsel des Anbieters stuende weiter der alte.
      return (a.id || '') + (a.name || '') + (a.notes || '') + (a.email || '') + st
        + '|' + extTeil + '|' + (a.lastPlayed || '') + '|' + (a.provider || '')
        + '|' + (a.character || '') + '|' + (Array.isArray(a.tags) ? a.tags.join(',') : '');
    }).join(',');
  if (_filterCache && _filterCacheKey === key) return _filterCache;

  const gefiltert = all.filter(acc => {
    if (q) {
      // Wichtig: der Zeichennamen und der Anmeldeanbieter gehoeren
      // dazu. "Wer war das noch mal?" beantwortet bei vielen Konten
      // nur der Zeichennamen - und der stand nicht in der Suche.
      const hay = [acc.name, acc.email, acc.profileFile, acc.notes,
        acc.character, acc.provider,
        Array.isArray(acc.tags) ? acc.tags.join(' ') : ''].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (filter === 'running') return accIsRunning(acc);
    if (filter === 'ready') return !accIsRunning(acc);
    if (filter === 'played') return !!acc.lastPlayed;
    if (filter === 'never') return !acc.lastPlayed;
    return true;
  });

  // Sortieren.
  //
  // Wichtig: vorher standen die Konten immer in der Reihenfolge der
  // Config. Bei 15 Konten wusste niemand mehr, welches "Strg+2" ist.
  const sortiert = gefiltert.slice();
  if (sortierung === 'name') {
    sortiert.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'de'));
  } else if (sortierung === 'used') {
    sortiert.sort((a, b) => String(b.lastPlayed || '').localeCompare(String(a.lastPlayed || '')));
  } else if (sortierung === 'time') {
    sortiert.sort((a, b) => (Number(b.playMinutes) || 0) - (Number(a.playMinutes) || 0));
  }

  _filterCache = sortiert;
  _filterCacheKey = key;
  return sortiert;
}

// Die Laufzeit der laufenden Sitzung.
//
// Wichtig: bei 5 Konten und Rotation ist das die wichtigste Zahl
// ueberhaupt - sie war nur durch Zaehlen zu beantworten. Der Wert
// kommt aus dem Startzeitpunkt (im Status "running").
function laufzeitText(startedAt) {
  const start = Number(startedAt) || 0;
  if (!start) return '';
  const min = Math.max(0, Math.floor((Date.now() - start) / 60000));
  if (min < 60) return t('acc.runningMinutes').replace('{m}', min);
  const std = Math.floor(min / 60);
  return t('acc.runningHours').replace('{h}', std).replace('{m}', min % 60);
}

// Die Zahl mit dem passenden Wort ausgeben.
//
// Wichtig: "1 Konto" und "2 Konto" - so sah es der Nutzer. Der
// Text kommt jetzt aus zwei Schluesseln: einer fuer die Einzahl
// und einer fuer die Mehrzahl.
function anzahlText(einzel, mehr, n) {
  return t(Number(n) === 1 ? einzel : mehr);
}

function renderAccounts(){
  const all = config?.accounts || [];
  const accounts = filtereKonten();
  if (accCountEl) {
    accCountEl.textContent = accounts.length === all.length
      ? anzahlText('acc.countAllOne', 'acc.countAll', all.length).replace('{count}', all.length)
      : t('acc.countFiltered').replace('{shown}', accounts.length).replace('{total}', all.length);
  }

  if (!all.length) {
    accountListEl.innerHTML = t('acc.empty');
    accountListEl.dataset.leer = '1';
    return;
  }
  if (!accounts.length) {
    accountListEl.innerHTML = t('acc.noFilterMatch');
    accountListEl.dataset.leer = '1';
    renderHeatmap();
    return;
  }
  // Diff-Rendering: vorhandene Karten werden nur ersetzt, wenn sich
  // ihr Inhalt geaendert hat. Das spart bei vielen Konten und
  // haeufigen Statuswechseln deutlich Arbeit.
  //
  // Wichtig: Steht im Container noch die Leermeldung (ein reiner
  // Textknoten, keine Karten), muss sie vorher weg. Sonst bliebe
  // "Noch keine Konten" stehen und die Karten kaemen dahinter.
  for (const kind of Array.from(accountListEl.childNodes)) {
    const istKarte = kind.nodeType === 1 && kind.classList.contains('account-card');
    if (!istKarte) kind.remove();
  }
  accountListEl.dataset.leer = '';

  const vorhandene = new Map();
  accountListEl.querySelectorAll('.account-card').forEach(card => {
    vorhandene.set(card.dataset.id, card);
  });

  // Wichtig: der Tastaturfokus wird gemerkt.
  //
  // Das Diff-Rendering ersetzt das komplette innerHTML der Karte -
  // alle Knöpfe werden neu erzeugt. Wer per Tastatur auf "Bearbeiten"
  // oder "Loeschen" stand, verlor dadurch bei JEDEM Statuswechsel
  // den Fokus (der Sprung auf body). Das ist der Kern des Problems
  // "der Fokus springt aus dem Dialog".
  const fokusEl = document.activeElement;
  let fokusKarte = '';
  let fokusAktion = '';
  if (fokusEl && fokusEl.dataset && fokusEl.dataset.action) {
    const karteEl = fokusEl.closest ? fokusEl.closest('.account-card') : null;
    if (karteEl && karteEl.dataset.id) {
      fokusKarte = karteEl.dataset.id;
      fokusAktion = fokusEl.dataset.action;
    }
  }

  for (const acc of accounts) {
    const st = statuses[acc.id]?.state || 'stopped';
    const isRunning = accIsRunning(acc);
    const sig = signatur(acc);
    const karte = vorhandene.get(acc.id);
    if (karte) {
      if (karte.dataset.signatur === sig) continue; // unveraendert
      const tmp = document.createElement('div');
      tmp.innerHTML = htmlKarte(acc, isRunning, st);
      const neu = tmp.firstElementChild;
      karte.innerHTML = neu.innerHTML;
      karte.dataset.signatur = sig;
    } else {
      const tmp = document.createElement('div');
      tmp.innerHTML = htmlKarte(acc, isRunning, st);
      const neu = tmp.firstElementChild;
      neu.dataset.signatur = sig;
      accountListEl.appendChild(neu);
    }
  }

  // Und den Fokus wiederherstellen.
  if (fokusKarte && fokusAktion) {
    try {
      const ziel = accountListEl.querySelector('.account-card[data-id="'
        + String(fokusKarte).replace(/"/g, '\\"') + '"] [data-action="'
        + String(fokusAktion).replace(/"/g, '\\"') + '"]');
      if (ziel && ziel.focus) ziel.focus();
    } catch (e) { logError('core', e); }
  }

  // Karten geloeschter Konten entfernen
  for (const [id, card] of vorhandene) {
    if (!accounts.find(a => a.id === id)) card.remove();
  }

  // Und die Reihenfolge der Karten angleichen.
  //
  // Wichtig: das Diff-Rendering ersetzt nur den INHALT einer Karte -
  // die Karten selbst bleiben an ihrer Stelle. Nach dem Sortieren
  // (Name, Spielzeit, ...) war die Liste deshalb nicht sortiert: die
  // Reihenfolge im Bild blieb die der Config.
  const aktuelleReihenfolge = Array.from(
    accountListEl.querySelectorAll('.account-card')).map(c => c.dataset.id);
  const sollReihenfolge = accounts.map(a => a.id);
  const mussSortiert = aktuelleReihenfolge.length !== sollReihenfolge.length
    || aktuelleReihenfolge.some((id, i) => id !== sollReihenfolge[i]);
  if (mussSortiert) {
    // appendChild verschiebt eine vorhandene Karte an das Ende -
    // in der Reihenfolge der Liste.
    for (const acc of accounts) {
      const karte = vorhandene.get(acc.id);
      if (karte) accountListEl.appendChild(karte);
    }
  }

  // Klick-Handler fuer die Karten-Knoepfe.
  //
  // Wichtig: Der Handler haengt am Container, nicht an den Knoepfen.
  // Das Diff-Rendering ersetzt den Inhalt der Karte bei jedem
  // Statuswechsel - die neuen Knoepfe waeren dann ohne Funktion.
  // Genau das war der Fehler: nach dem ersten Start war kein Knopf
  // der Konto-Karte mehr klickbar.
  //
  // Der Container selbst wird nie ersetzt, deshalb genuegt ein
  // Handler fuer alle Karten.
  if (!accountListEl.dataset.gebunden) {
    accountListEl.dataset.gebunden = '1';
    accountListEl.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn || btn.disabled) return;
      const card = btn.closest('.account-card');
      if (!card) return;
      onAccountAction(card.dataset.id, btn.dataset.action);
    });
  }
  renderHeatmap();
}


// ============================================================
// Exporte (fuer die ES-Module-Umstellung)
// ============================================================
export { CLIP_HISTORY_KEY, CLIP_HISTORY_MAX, ERROR_LOG_KEY, FARM_TRACKER_KEY, MAX_LOG_ENTRIES, WEBVIEWS_IM_SPEICHER, _aktiverWebview, _filterCache, _filterCacheKey, _fokusVorher, _geladeneWebviews, _heatmapSignatur, _historieCache, _ladeReihenfolge, _logErrorTiefe, _logFilter, _modalStartWerte, _webviewUrl, _webviewUrlPending, _webviewUrlTimer, _zuletztBenutzt, accCountEl, accFilterEl, accIsRunning, accName, accSearchEl, accSortEl, accountListEl, anzahlText, apiZeichen, appendLog, assignWebviewSrc, blishHinweis, blishStatus, btnLogClear, btnLogReload, config, copyFromWebview, dialogSchliessenMitFrage, editingAccountId, entladeAlteWebviews, entladeWebview, esc, externalStates, farmWochenUebersicht, filtereKonten, gesternLokal, heatmapTage, heuteLokal, historieKennzahl, htmlKarte, isFarmDone, ladeApiZeichen, ladeBlishStatus, ladeClipHistory, ladeLogAusDatei, laeuftAnderesKonto, laufzeitText, leereClipHistory, leereLog, loadFarmTracker, loadWebview, logBox, logError, markiereGeladen, merkeClip, merkeWebviewUrl, merkeWebviewUrlDauerhaft, modalGeaendert, modalOeffnen, modalSchliessen, normFarmUrl, pendingLoads, playtimeText, renderAccounts, renderClipHistory, renderHeatmap, runningBox, saveFarmTracker, sessionText, setzeAktivenWebview, setzeLogFilter, sichereLocalDaten, signatur, sitzungsVerlauf, statusBadge, statusHint, statuses, toggleFarmDone, toggleWebDark, webDarkState, webviewAktuelleUrl, webviewGrenze, webviewUrl, wendeLogFilterAn, wochentagText, zeichenZusatz };
