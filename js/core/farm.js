// ============================================================
// Farming-Route-Tracker
// ============================================================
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
    logError('core.zustand', e);
    return { date: heuteLokal(), done: {}, historie: {} };
  }
}

function saveFarmTracker(data) {
  try { localStorage.setItem(FARM_TRACKER_KEY, JSON.stringify(data)); }
  catch (e) { logError('core.zustand', e); }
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
    }).catch((e) => logError('core.zustand', e));
  } catch (e) { logError('core.zustand', e); }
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
    logError('core.zustand', e);
    return '';
  }
}
// Nach window legen, damit die anderen Module die Funktionen finden.
//
// Wichtig: Die Dateien teilen sich den globalen Scope. Ohne das
// waeren die Funktionen nach der Aufteilung unerreichbar.
if (typeof window !== 'undefined') {
  /* __exportiert */
  window.heuteLokal = heuteLokal;
  window.gesternLokal = gesternLokal;
  window.loadFarmTracker = loadFarmTracker;
  window.saveFarmTracker = saveFarmTracker;
  window.sichereLocalDaten = sichereLocalDaten;
  window.normFarmUrl = normFarmUrl;
  window.isFarmDone = isFarmDone;
  window.toggleFarmDone = toggleFarmDone;
  window.farmWochenUebersicht = farmWochenUebersicht;
}
