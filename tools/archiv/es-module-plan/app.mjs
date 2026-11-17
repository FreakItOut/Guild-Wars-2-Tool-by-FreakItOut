import { appendLog, accName, renderAccounts, logError, ladeBlishStatus, setzeAktivenWebview, setzeLogFilter, merkeClip, renderClipHistory, ladeClipHistory, leereClipHistory, anzahlText, config, externalStates } from './core.mjs';
import { onAccountAction, updateRunningBox } from './accounts.mjs';
import { zeigeMeldung, initTastenkuerzel } from './shortcuts.mjs';
import { t, initSprache, setLanguage } from './i18n.mjs';
import { buildWebTabs, mitApiKey, tabFuerView, setupBrowser, aktualisiereTitel, fuelleWebAuswahl } from './browsers.mjs';
import { initUebersicht, ladeDashboard } from './uebersicht.mjs';
import { initPreisalarme } from './alerts.mjs';
import { initAddons } from './addons.mjs';
import { initBefehlspalette } from './befehlspalette.mjs';
import { startEventTimer, stopEventTimer, startePlanAktualisierung, beobachteSichtbarkeit, ladeEventtimer, zeichneEventliste, fuelleEvFilter } from './eventtimer.mjs';
import { setupOeffnen } from './setup.mjs';
import { applyTheme, setzeThemeModus } from './settings.mjs';

// ============================================================
// App: Abonnements und Start
// ============================================================
// Teildatei von renderer.js. Die Dateien teilen sich den globalen
// Scope, deshalb keine Modul-Imports noetig - die Ladereihenfolge
// steht in index.html.

// subscriptions
window.api.onLog(d => appendLog(`[${accName(d.accountId)}] ${d.msg}`));
// Aktionen aus dem Tray-Menue: ein Konto starten oder beenden, ohne
// dass das Fenster offen sein muss.
if (window.api.onTrayAction) {
  window.api.onTrayAction(d => {
    if (!d || !d.id) return;
    onAccountAction(d.id, d.action);
  });
}
window.api.onStatus(d => {
  // Vorheriger Status - wird fuer den Hinweis gebraucht.
  const vorher = statuses[d.accountId] ? statuses[d.accountId].state : '';
  statuses[d.accountId] = d;
  // Wichtig: der Startzeitpunkt wird mit dem Status gespeichert -
  // daraus zeigt die Karte die Laufzeit der Sitzung.
  // Der Anmeldeklick dauert bis zu 91 Sekunden. Ohne Hinweis muss der
  // Nutzer die Konto-Karte beobachten, um das Ergebnis zu sehen.
  if (vorher === 'login') {
    if (d.state === 'running' || d.state === 'setup') {
      zeigeMeldung(t('notify.loginDone'), accName(d.accountId));
    } else if (d.state === 'loginfailed' || d.state === 'error') {
      zeigeMeldung(t('notify.loginFailed'),
        accName(d.accountId) + (d.error ? ' - ' + d.error : ''));
    }
  }
  // PID merken fuer das Einmessen des Spielen-Knopfes
  if (d.pid) window.runningPid = d.pid;
  else if (d.state === 'stopped') window.runningPid = 0;
  // externen Zustand mitpflegen, damit die Anzeige nicht zurueckfaellt
  if (externalStates && externalStates[d.accountId]) {
    externalStates[d.accountId].running = (d.state === 'running' || d.state === 'setup');
    externalStates[d.accountId].managed = (d.state === 'running' || d.state === 'setup');
  }
  // Spielzeit neu laden, damit die Anzeige stimmt
  if (d.state === 'stopped') {
    window.api.getConfig().then(c => { config = c; renderAccounts(); }).catch((e) => logError('app', e));
    // Wichtig: der Blish-Status wird bei jeder Aenderung
    // nachgeholt. Sonst stand die Karte nach dem Start eines
    // Kontos weiter auf "Blish laeuft nicht".
    try {
      if (typeof ladeBlishStatus === 'function') {
        ladeBlishStatus().then(() => { try { renderAccounts(); }  catch (e) { logError('app.50', e); } });
      }
    } catch (e) { logError('app', e); }
    // Und der Nutzer erfahren, dass das Konto fertig ist.
    //
    // Wichtig: vorher stand beim Beenden nur ein Logeintrag. Bei
    // mehreren Konten (oder einer Warteschlange) weiss der Nutzer
    // sonst nicht, dass er dran ist.
    try {
      const konto = (config && config.accounts || []).find(a => a.id === d.accountId);
      const name = accName(d.accountId);
      const min = konto && konto.lastSession ? konto.lastSession.minutes : null;
      const text = t('notify.sessionDone').replace('{name}', name)
        + (min !== null && min !== undefined
          ? ' (' + t('acc.minutesOnly').replace('{m}', min) + ')' : '');
      zeigeMeldung(t('notify.sessionDoneTitle'), text);
    } catch (e) { /* die Meldung ist nicht wichtig */ }
  }
  renderAccounts();
  updateRunningBox();
  const extra = d.error ? ' – ' + d.error : (d.code !== undefined ? ` (Code ${d.code})` : '');
  appendLog(`[${accName(d.accountId)}] Status: ${d.state}${extra}`);
});


async function init(){
  // Die Web-Reiter-Sektionen erzeugen. Muss vor dem Uebersetzen laufen,
  // damit die Beschriftungen gleich in der richtigen Sprache erscheinen.
  buildWebTabs();
  // Auf die Sprachdatei warten, damit alles direkt in der richtigen
  // Sprache erscheint.
  await initSprache();

  // Den Blish-Status holen - er steht auf der Konto-Karte.
  //
  // Wichtig: das kostet eine Abfrage an den Hauptprozess (mit
  // PowerShell). Deshalb nur einmal beim Start - und nur, wenn Blish
  // ueberhaupt benutzt wird.
  try {
    if (config && config.launchBlish && config.blishExe) {
      await ladeBlishStatus();
      renderAccounts();
    }
  } catch (e) { logError('app', e); }

  // Die Config holen. Fehlt sie (z.B. weil die Datei nicht lesbar
  // ist), darf nicht der Rest der Oberflaeche ausfallen - deshalb
  // wird der Fehler abgefangen und gemeldet.
  //
  // Wichtig: das passiert VOR dem Einrichten der Web-Reiter. Vorher
  // war die Config dort noch nicht geladen - der API-Schluessel
  // kam deshalb nicht bei den Webseiten an (mitApiKey() fand kein
  // config und liess den Schluessel weg).
  try {
    config = await window.api.getConfig();
    const paths = await window.api.appPaths();
    statusHint.textContent = t('msg.configPath') + paths.config;
    statusHint.title = t('msg.profileDir') + paths.profileDir + '\nAktive Local.dat: ' + paths.gw2Local;
  } catch (e) {
    logError('app', e);
    config = config || { accounts: [] };
  }

  initTastenkuerzel();

  // Die neuen Bereiche: Uebersicht, Preisalarme, AddOns, Befehlspalette.
  // Wichtig: erst hier - die Karten brauchen die geladene Config.
  try { if (typeof initUebersicht === 'function') initUebersicht(); } catch (e) { logError('app', e); }
  try { if (typeof initPreisalarme === 'function') initPreisalarme(); } catch (e) { logError('app', e); }
  try { if (typeof initAddons === 'function') initAddons(); } catch (e) { logError('app', e); }
  try { if (typeof initBefehlspalette === 'function') initBefehlspalette(); } catch (e) { logError('app', e); }
  // Wichtig: auch ohne API-Schluessel laden. Sonst stand in der Karte
  // dauerhaft "Wird geladen …" statt des Hinweises, wo der Schluessel
  // eingetragen wird.
  if (typeof ladeDashboard === 'function') ladeDashboard();

  // Den zuletzt offenen Reiter wiederherstellen.
  //
  // Wichtig: nur wenn es den Reiter ueberhaupt noch gibt. Sonst
  // waere nach dem Entfernen eines Reiters die Sicht weg.
  let gemerkterView = '';
  try { gemerkterView = localStorage.getItem('gw2-view') || ''; }  catch (e) { logError('app.131', e); }
  if (gemerkterView && document.querySelector('.tab-btn[data-view="' + gemerkterView + '"]')) {
    const knopf = document.querySelector('.tab-btn[data-view="' + gemerkterView + '"]');
    if (knopf) knopf.click();
  }
  // Reiter wechseln. Die Sektionen tragen data-view, dadurch muss hier nichts
  // mehr einzeln aufgefuehrt werden - ein neuer Reiter reicht in index.html.
  const sections = document.querySelectorAll('.view[data-view]');
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const view = btn.dataset.view;
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b === btn));
      sections.forEach(s => s.classList.toggle('hidden', s.dataset.view !== view));
      // Wichtig: der Hauptprozess muss wissen, welcher Reiter sichtbar
      // ist. Sonst entfaellt die Desktop-Meldung eines Welt-Bosses,
      // sobald das Tool-Fenster in IRGENDEINEM Reiter im Vordergrund
      // ist - der Nutzer verpasst den Spawn, weil er kurz die Konten
      // anguckt.
      try { if (window.api.setActiveView) window.api.setActiveView(view); }
      catch (e) { logError('app', e); }
      // Nur der sichtbare Webview bleibt geladen, die anderen werden
      // entladen, um Speicher freizugeben.
      const sichtbareSection = document.querySelector('.view[data-view="' + view + '"]');
      if (sichtbareSection) {
        // Wichtig: der Webview wird erst jetzt erzeugt - beim
        // ersten Oeffnen des Reiters. Vorher wurden alle 11 beim
        // Start angelegt (11 Gastprozesse, 11 persistente
        // Partitionen mit zusammen 840 MB Cache im portablen Ordner),
        // obwohl nur ein Reiter sichtbar ist.
        const tab = tabFuerView(view);
        if (tab) setupBrowser(tab.prefix, tab.sites);
        const wv = sichtbareSection.querySelector('webview');
        if (wv) setzeAktivenWebview(wv);
      }
      if (view === 'events') startEventTimer();
      else stopEventTimer();
      // Wichtig: der Fenstertitel wird auch ausserhalb des
      // Eventtimers aktualisiert. Vorher froze der letzte Countdown
      // ein ("Der Zerschmetterer in 42 min (21:00)") - er stand
      // stundenlang, obwohl die Zeit laengst vorbei war, und der
      // Nutzer glaubte, die Anzeige haengt.
      try { if (typeof aktualisiereTitel === 'function') aktualisiereTitel(); }
      catch (e) { logError('app', e); }
      // Wichtig: der Reiter wird gemerkt. Nach dem Neustart
      // oeffnete das Tool immer die Kontoliste - wer den
      // Event-Timer oder die Webseiten benutzt, verliert sie bei
      // jedem Start.
      try { localStorage.setItem('gw2-view', view); } catch (e) { /* egal */ }
    });
  });

  // Webview-Reiter: nur die Werkzeugleiste und die Auswahlliste.
  //
  // Wichtig: der Webview selbst wird NICHT hier erzeugt, sondern erst
  // beim ersten Oeffnen des Reiters. Vorher wurden alle 11 beim Start
  // angelegt - jeder mit einem eigenen Gastprozess und einer
  // persistenten Partition (zusammen 840 MB Cache im portablen
  // Ordner), obwohl nur ein Reiter sichtbar ist.
  //
  // Deshalb wird hier nur die Auswahlliste gefuellt (die braucht
  // keinen Webview).
  for (const tab of WEB_TABS) fuelleWebAuswahl(tab.prefix, tab.sites);

  // Sprach-Dropdown in der Kopfleiste. Der Wert wird in initSprache()
  // gesetzt, weil die Sprache erst dort geladen wird.
  const langSelect = document.getElementById('langSelect');
  if (langSelect) {
    langSelect.addEventListener('change', () => setLanguage(langSelect.value));
  }

  // Protokoll durchsuchen
  const logSearch = document.getElementById('logSearch');
  if (logSearch) {
    logSearch.addEventListener('input', () => {
      setzeLogFilter(logSearch.value);
    });
  }

  // Eventtimer
  // Der Zeitplan wird regelmaessig aktualisiert, damit die Spawn-Zeiten
  // auch ohne geoeffneten Reiter aktuell bleiben.
  //
  // Wichtig: die Pruefung auf neue Spawns laeuft NICHT hier, sondern
  // im Hauptprozess (electron/evplan.js). Die Timer des Renderers
  // sterben, sobald das Fenster geschlossen wird - und "Tool zu, GW2
  // spielen, im Tray lassen" ist der Normalfall. Dann kam gar keine
  // Welt-Boss-Meldung mehr.
  startePlanAktualisierung();
  // Der 1-Sekunden-Timer des Event-Timers laeuft nur, wenn das Fenster
  // sichtbar ist. Sonst verbraucht er CPU, ohne dass jemand etwas sieht.
  if (typeof beobachteSichtbarkeit === 'function') beobachteSichtbarkeit();

  const evRefresh = document.getElementById('evRefresh');
  if (evRefresh) evRefresh.addEventListener('click', () => ladeEventtimer(true));

  // Eventliste: Filter, Wegpunkt kopieren, Zeitplan holen
  for (const id of ['evSuche', 'evTyp', 'evExp', 'evNurLaufend']) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.addEventListener(id === 'evSuche' ? 'input' : 'change', () => zeichneEventliste());
  }
  const evListe = document.getElementById('evListe');
  if (evListe) evListe.addEventListener('click', async (e) => {
    const knopf = e.target.closest('[data-wp]');
    if (!knopf) return;
    const code = knopf.dataset.wp;
    try {
      await window.api.copyText(code);
      merkeClip(code);
      const alt = knopf.textContent;
      // Wichtig: der Text kommt aus der Sprachdatei. Fest verdrahtet
      // stand hier "✓ kopiert" - im englischen UI erschien deutsch.
      knopf.textContent = '✓ ' + t('msg.copied');
      setTimeout(() => { knopf.textContent = alt; }, 1100);
    } catch (err) {
      // Wichtig: der Fehler darf nicht still bleiben. Die Rueckmeldung
      // "kopiert" ist die einzige Information, die der Nutzer bekommt.
      logError('app', err);
      appendLog(t('msg.copyFailed') + (err && err.message ? err.message : ''));
    }
  });
  const evWiki2 = document.getElementById('evWikiLink2');
  if (evWiki2) evWiki2.addEventListener('click', async (e) => {
    e.preventDefault();
    try { await window.api.openExternal('https://wiki-de.guildwars2.com/wiki/Event-Timer'); }  catch (err) { logError('app.252', err); }
  });
  fuelleEvFilter();
  zeichneEventliste();

  renderAccounts();
  updateRunningBox();

  // Zwischenablage-History anzeigen und bedienbar machen.
  renderClipHistory();
  const clipBox = document.getElementById('clipBox');
  if (clipBox) {
    clipBox.addEventListener('click', async (e) => {
      const knopf = e.target.closest('[data-clip-index]');
      if (!knopf) return;
      const liste = ladeClipHistory();
      const eintrag = liste[Number(knopf.dataset.clipIndex)];
      if (!eintrag) return;
      try {
        await window.api.copyText(eintrag.text);
        appendLog(t('msg.copiedChars').replace('{count}', eintrag.text.length));
      } catch (err) {
        appendLog(t('msg.copyFailed') + err.message);
      }
    });
  }
  const btnClipClear = document.getElementById('btnClipClear');
  if (btnClipClear) {
    btnClipClear.addEventListener('click', () => leereClipHistory());
  }

  // Beim ersten Start den Einrichtungsassistenten oeffnen. Er laeuft
  // nur, solange noch kein Konto angelegt ist und der Assistent noch
  // nicht durchlaufen wurde - wer spaeter alle Konten loescht, muss ihn
  // nicht wieder sehen.
  if (!config.setupDone && !(config.accounts || []).length) {
    setupOeffnen();
  }

  // Theme laden
  try {
    const t = await window.api.loadTheme();
    if (t && t.theme) {
      // Wichtig: erst den Modus setzen, dann die Farben. applyTheme()
      // richtet sich nach dem Modus (im hellen Modus waere die
      // dunkle Grundfarbe ein schwarzer Fleck).
      if (t.theme.mode) setzeThemeModus(t.theme.mode);
      applyTheme(t.theme);
    }
  } catch (e) { logError('app', e); }

  // Laufstatus je Konto (auch fuer Instanzen aus frueheren Sitzungen)
  try {
    externalStates = await window.api.launchStates();
    renderAccounts();
    updateRunningBox();
    const outside = Object.keys(externalStates).filter(k => externalStates[k].running && !externalStates[k].managed);
    if (outside.length) appendLog(anzahlText('acc.outsideCountOne', 'acc.outsideCount', outside.length).replace('{count}', outside.length));
  } catch (e) { logError('app', e); }

  // running check
  try {
    const running = await window.api.gw2Running();
    if (running) appendLog(t('msg.gw2AlreadyRunning'));
  } catch (e) { logError('app', e); }
}

// Starten, sobald das Dokument fertig aufgebaut ist.
//
// Warum nicht sofort: Electron macht aus <webview> erst beim
// DOMContentLoaded einen echten WebView-Baustein. Vorher sind es
// gewöhnliche Elemente ohne die WebView-Methoden - die Werkzeugleiste
// waere dann ohne Funktion. Deshalb wartet der Start hier.
// Starten, sobald das Dokument fertig aufgebaut ist.
//
// Warum nicht sofort: Electron macht aus <webview> erst beim
// DOMContentLoaded einen echten WebView-Baustein. Vorher sind es
// gewöhnliche Elemente ohne die WebView-Methoden - die Werkzeugleiste
// waere dann ohne Funktion. Deshalb wartet der Start hier.
//
// Wichtig: init() wird abgefangen. Ein Fehler darin wuerde sonst als
// unbehandelte Promise-Rejection still verschwinden und die halbe
// Oberflaeche ausfallen lassen.
function initSafe() {
  try {
    const p = init();
    if (p && typeof p.catch === 'function') {
      p.catch(e => { logError('app', e); appendLog(t('msg.errorPrefix') + (e && e.message ? e.message : e)); });
    }
  } catch (e) {
    logError('app', e);
    appendLog(t('msg.errorPrefix') + (e && e.message ? e.message : e));
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { initSafe(); }, { once: true });
} else {
  initSafe();
}

// ============================================================
// Exporte (fuer die ES-Module-Umstellung)
// ============================================================
export { init, initSafe };
