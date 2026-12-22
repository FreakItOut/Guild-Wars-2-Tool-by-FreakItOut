// ============================================================
// Webview-Steuerung
// ============================================================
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

// Nach window legen (siehe die Erlaeuterung in logging.js).
if (typeof window !== 'undefined') {
  window.esc = esc;
}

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
    try { wv.setAttribute('src', url); } catch (e) { logError('core.zustand', e); }
    try { wv.src = url; } catch (e) { logError('core.zustand', e); }
  };
  // Weg 1: sofort.
  assign();
  // Weg 2: beim Anhaengen.
  try {
    if (typeof wv.addEventListener === 'function') {
      wv.addEventListener('did-attach', assign, { once: true });
    }
  } catch (e) { logError('core.zustand', e); }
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
// Mit erzwingen=true wird auch der aktive Webview geleert und aus der
// Liste genommen (fuer das Schliessen eines Web-Reiters).
function entladeWebview(wv, erzwingen) {
  if (!wv) return;
  if (!erzwingen && wv === _aktiverWebview) return;
  if (!erzwingen && !_geladeneWebviews.has(wv)) return;
  _geladeneWebviews.delete(wv);
  _zuletztBenutzt.delete(wv);
  _ladeReihenfolge = _ladeReihenfolge.filter(x => x !== wv);
  if (erzwingen && _aktiverWebview === wv) _aktiverWebview = null;
  try {
    wv.setAttribute('src', 'about:blank');
    wv.src = 'about:blank';
  } catch (e) { logError('core.zustand', e); }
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

function webviewZuletztBenutzt(wv) {
  try { return _zuletztBenutzt.get(wv) || 0; } catch (e) { return 0; }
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
      try { window.api.setConfig({ webUrls: alt }); } catch (e) { logError('core.zustand', e); }
    }, 1500);
  } catch (e) { logError('core.zustand', e); }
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
    logError('core.zustand', e);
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
// Alle Webviews ausser dem aktiven entladen (Speicher freigeben).
//
// Wichtig: der aktive bleibt geladen - sonst waere die sichtbare Seite
// ploetzlich leer.
function entladeAlleWebviews() {
  let n = 0;
  try {
    for (const wv of document.querySelectorAll('webview')) {
      if (!wv || wv === _aktiverWebview) continue;
      if (!_geladeneWebviews.has(wv)) continue;
      entladeWebview(wv);
      n++;
    }
    _ladeReihenfolge = _aktiverWebview ? [_aktiverWebview] : [];
  } catch (e) { logError('core.zustand', e); }
  return n;
}

// Nach window legen, damit die anderen Module die Funktionen finden.
//
// Wichtig: Die Dateien teilen sich den globalen Scope. Ohne das
// waeren die Funktionen nach der Aufteilung unerreichbar.
if (typeof window !== 'undefined') {
  /* __exportiert */
  window.esc = esc;
  window.webviewAktuelleUrl = webviewAktuelleUrl;
  window.assignWebviewSrc = assignWebviewSrc;
  window.webviewGrenze = webviewGrenze;
  window.entladeWebview = entladeWebview;
  window.entladeAlleWebviews = entladeAlleWebviews;
  window.setzeAktivenWebview = setzeAktivenWebview;
  window.entladeAlteWebviews = entladeAlteWebviews;
  window.markiereGeladen = markiereGeladen;
  window.webviewZuletztBenutzt = webviewZuletztBenutzt;
  window.merkeWebviewUrl = merkeWebviewUrl;
  window.merkeWebviewUrlDauerhaft = merkeWebviewUrlDauerhaft;
  window.webviewUrl = webviewUrl;
  window.loadWebview = loadWebview;
  window.toggleWebDark = toggleWebDark;
  window.copyFromWebview = copyFromWebview;
}
