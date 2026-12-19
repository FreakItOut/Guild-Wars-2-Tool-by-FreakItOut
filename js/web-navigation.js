// ============================================================
// Web-Reiter: Navigationsleiste und Sitzungswiederherstellung
// ============================================================
// Die Web-Reiter sektionen selbst stehen in js/browsers.js. Hier
// liegen die schmale Navigationsleiste des aktiven Web-Reiters und
// das Merken/Wiederherstellen der zuletzt offenen Web-Reiter.
// Reine Sitzungslogik: js/web-sitzung.js.

// ---- Sitzungswiederherstellung der Web-Reiter ----
// Zuletzt geoeffnete Web-Reiter werden gedebounced in localStorage
// gemerkt und beim Start im Hintergrund vorbereitet. Geladen wird eine
// Seite erst beim Aktivieren ihres Reiters (Lazy Load bleibt erhalten).
let _webSitzungTimer = null;
let _webSitzungAktiv = '';
const _webSitzungOffen = new Set();

function webSitzungAktualisieren(prefix, aktiv) {
  try {
    const p = String(prefix || '');
    if (p) _webSitzungOffen.add(p);
    if (aktiv !== undefined) _webSitzungAktiv = String(aktiv || '');
    if (_webSitzungTimer) return;
    _webSitzungTimer = setTimeout(() => {
      _webSitzungTimer = null;
      try {
        const gueltig = WEB_TABS.map(x => x.prefix);
        const text = (typeof webSitzungText === 'function')
          ? webSitzungText(Array.from(_webSitzungOffen), _webSitzungAktiv, gueltig)
          : JSON.stringify({ offen: Array.from(_webSitzungOffen), aktiv: _webSitzungAktiv });
        localStorage.setItem(typeof WEB_SITZUNG_KEY === 'string' ? WEB_SITZUNG_KEY : 'gw2-web-sitzung', text);
      } catch (e) { logError('browsers.auswahl', e); }
    }, 400);
  } catch (e) { logError('browsers.auswahl', e); }
}

function stelleWebSitzungWiederherstellen() {
  try {
    let flag = null;
    let text = '';
    try {
      flag = localStorage.getItem(typeof WEB_RESTORE_KEY === 'string' ? WEB_RESTORE_KEY : 'gw2-restore-tabs');
      text = localStorage.getItem(typeof WEB_SITZUNG_KEY === 'string' ? WEB_SITZUNG_KEY : 'gw2-web-sitzung') || '';
    } catch (e) { /* localStorage gesperrt */ }
    if (typeof webRestoreAktiv === 'function' && !webRestoreAktiv(flag)) return 0;
    if (!text) return 0;
    const gueltig = WEB_TABS.map(x => x.prefix);
    const daten = (typeof webSitzungLesen === 'function')
      ? webSitzungLesen(text, gueltig)
      : { offen: [], aktiv: '' };
    let anzahl = 0;
    for (const prefix of daten.offen) {
      const tab = WEB_TABS.find(x => x.prefix === prefix);
      if (!tab) continue;
      _webSitzungOffen.add(prefix);
      // Den gerade sichtbaren Reiter hat startReiter schon aufgebaut.
      const sichtbar = document.querySelector('.view[data-view="' + tab.view + '"]:not(.hidden)');
      if (sichtbar) {
        if (document.getElementById(prefix + 'Webview')) continue;
      }
      // setupBrowser erzeugt den Webview; loadWebview wartet wegen der
      // ausgeblendeten Sektion mit dem Laden bis zum Aktivieren.
      setupBrowser(prefix, tab.eigene ? eigeneWebseitenAlsSites() : tab.sites);
      anzahl++;
    }
    return anzahl;
  } catch (e) {
    logError('browsers.auswahl', e);
    return 0;
  }
}

// ---- Schmale Navigationsleiste des aktiven Web-Reiters ----
function webNavStartUrl(tab) {
  if (!tab) return '';
  if (tab.eigene) {
    const eigene = (typeof eigeneWebseitenAlsSites === 'function') ? eigeneWebseitenAlsSites() : [];
    return eigene.length ? String(eigene[0].url || '') : '';
  }
  return (Array.isArray(tab.sites) && tab.sites[0] && tab.sites[0].url) || '';
}

function webNavAktivesWebview() {
  const sichtbar = document.querySelector('.view[data-view]:not(.hidden)');
  return sichtbar ? sichtbar.querySelector('webview') : null;
}

function webNavAktualisieren() {
  const leiste = document.getElementById('webNav');
  if (!leiste) return;
  const sichtbar = document.querySelector('.view[data-view]:not(.hidden)');
  const tab = sichtbar ? tabFuerView(sichtbar.dataset.view) : null;
  if (!tab) {
    leiste.classList.add('hidden');
    return;
  }
  leiste.classList.remove('hidden');
  leiste.dataset.prefix = tab.prefix;
  const wv = sichtbar.querySelector('webview');
  let back = false;
  let fwd = false;
  let bereit = false;
  try {
    if (wv && wv.dataset && wv.dataset.fertig === '1') {
      bereit = true;
      back = !!wv.canGoBack();
      fwd = !!wv.canGoForward();
    }
  } catch (e) { /* der Webview ist noch nicht bereit */ }
  const setze = (id, an) => {
    const b = document.getElementById(id);
    if (b) b.disabled = !an;
  };
  setze('webNavBack', bereit && back);
  setze('webNavForward', bereit && fwd);
  setze('webNavReload', bereit);
  setze('webNavExternal', bereit);
  setze('webNavHome', !!(bereit && webNavStartUrl(tab)));
  const bBack = document.getElementById(tab.prefix + 'Back');
  if (bBack) bBack.disabled = !(bereit && back);
  const bFwd = document.getElementById(tab.prefix + 'Forward');
  if (bFwd) bFwd.disabled = !(bereit && fwd);
}

function initWebNavigation() {
  const leiste = document.getElementById('webNav');
  if (!leiste || leiste.dataset.gebunden === '1') return;
  leiste.dataset.gebunden = '1';
  const klick = (id, fn) => {
    const b = document.getElementById(id);
    if (b) b.addEventListener('click', fn);
  };
  klick('webNavBack', () => {
    const wv = webNavAktivesWebview();
    try { if (wv && wv.canGoBack()) wv.goBack(); } catch (e) { logError('browsers.toolbar', e); }
    webNavAktualisieren();
  });
  klick('webNavForward', () => {
    const wv = webNavAktivesWebview();
    try { if (wv && wv.canGoForward()) wv.goForward(); } catch (e) { logError('browsers.toolbar', e); }
    webNavAktualisieren();
  });
  klick('webNavReload', () => {
    const wv = webNavAktivesWebview();
    try { if (wv && wv.reload) wv.reload(); } catch (e) { logError('browsers.toolbar', e); }
    webNavAktualisieren();
  });
  klick('webNavExternal', async () => {
    const wv = webNavAktivesWebview();
    const url = webviewAktuelleUrl(wv);
    if (!url) return;
    try { await window.api.openExternal(ohneApiKey(url)); } catch (e) { logError('browsers.toolbar', e); }
  });
  klick('webNavHome', () => {
    const sichtbar = document.querySelector('.view[data-view]:not(.hidden)');
    const tab = sichtbar ? tabFuerView(sichtbar.dataset.view) : null;
    if (!tab) return;
    const wv = sichtbar.querySelector('webview');
    const url = webNavStartUrl(tab);
    if (!wv || !url) return;
    const seite = tab.eigene
      ? ((typeof eigeneWebseitenAlsSites === 'function' ? eigeneWebseitenAlsSites() : [])[0] || null)
      : ((tab.sites || []).find(s => s.url === url) || null);
    loadWebview(wv, mitApiKey(url, seite));
    webNavAktualisieren();
  });
  webNavAktualisieren();
}

