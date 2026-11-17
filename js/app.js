// ============================================================
// App: Abonnements und Start
// ============================================================
// Teildatei von renderer.js. Die Dateien teilen sich den globalen
// Scope, deshalb keine Modul-Imports noetig - die Ladereihenfolge
// steht in index.html.

// subscriptions
//
// Wichtig: Die Abonnements pruefen, ob die Bruecke (window.api)
// ueberhaupt da ist. Ohne Preload (z. B. in einem Testfenster)
// waeren sonst alle Aufrufe ein Absturz - und weil die Abonnements
// ganz oben stehen, wuerde die ganze Datei nicht ausgefuehrt. Dann
// fehlten auch die Web-Reiter und deren Knoepfe.
if (window.api && typeof window.api.onLog === 'function') {
  window.api.onLog(d => appendLog(`[${accName(d.accountId)}] ${d.msg}`));
}
// Aktionen aus dem Tray-Menue: ein Konto starten oder beenden, ohne
// dass das Fenster offen sein muss.
if (window.api && typeof window.api.onTrayAction === 'function') {
  window.api.onTrayAction(d => {
    if (!d || !d.id) return;
    onAccountAction(d.id, d.action);
  });
}
if (window.api && typeof window.api.onStatus === 'function') {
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
    window.api.getConfig().then(c => { config = c; renderAccounts(); }).catch((e) => logError('app.status', e));
    // Wichtig: der Blish-Status wird bei jeder Aenderung
    // nachgeholt. Sonst stand die Karte nach dem Start eines
    // Kontos weiter auf "Blish laeuft nicht".
    try {
      if (typeof ladeBlishStatus === 'function') {
        ladeBlishStatus().then(() => { try { renderAccounts(); }  catch (e) { logError('app.status', e); } });
      }
    } catch (e) { logError('app.status', e); }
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
}


// Die App starten.
//
// Wichtig: Die einzelnen Schritte stehen in js/start.js. Vorher
// stand alles hier in einer Funktion (270 Zeilen) - ein Fehler
// darin fiel erst zur Laufzeit auf, und weil die Abonnements ganz
// oben standen, konnte ein kleiner Fehler die halbe Oberflaeche
// lahmlegen.
//
// Jeder Schritt wird einzeln abgefangen: faellt einer aus, laeuft
// der Start trotzdem weiter.
async function init() {
  await starten();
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
      p.catch(e => { logError('app.abonnement', e); appendLog(t('msg.errorPrefix') + (e && e.message ? e.message : e)); });
    }
  } catch (e) {
    logError('app.abonnement', e);
    appendLog(t('msg.errorPrefix') + (e && e.message ? e.message : e));
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { initSafe(); }, { once: true });
} else {
  initSafe();
}
