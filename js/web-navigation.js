// ============================================================
// Web-Reiter: Navigationsleiste und Sitzungswiederherstellung
// ============================================================
// Die Web-Reiter sektionen selbst stehen in js/browsers.js. Hier
// liegen die schmale Navigationsleiste des aktiven Web-Reiters, die
// Stummschaltung, die Uebersicht der offenen Web-Reiter und das
// Merken/Wiederherstellen der zuletzt offenen Web-Reiter.
// Reine Sitzungslogik: js/web-sitzung.js.

// ---- Sitzungswiederherstellung der Web-Reiter ----
// Zuletzt geoeffnete Web-Reiter werden gedebounced in localStorage
// gemerkt und beim Start im Hintergrund vorbereitet. Geladen wird eine
// Seite erst beim Aktivieren ihres Reiters (Lazy Load bleibt erhalten).
let _webSitzungTimer = null;
let _webSitzungAktiv = '';
const _webSitzungOffen = new Set();

function webSitzungTextJetzt() {
  const gueltig = WEB_TABS.map(x => x.prefix);
  return (typeof webSitzungText === 'function')
    ? webSitzungText(Array.from(_webSitzungOffen), _webSitzungAktiv, gueltig)
    : JSON.stringify({ offen: Array.from(_webSitzungOffen), aktiv: _webSitzungAktiv });
}

function webSitzungSpeichernJetzt() {
  if (_webSitzungTimer) { clearTimeout(_webSitzungTimer); _webSitzungTimer = null; }
  try {
    localStorage.setItem(typeof WEB_SITZUNG_KEY === 'string' ? WEB_SITZUNG_KEY : 'gw2-web-sitzung',
      webSitzungTextJetzt());
  } catch (e) { logError('browsers.auswahl', e); }
}

function webSitzungAktualisieren(prefix, aktiv) {
  try {
    const p = String(prefix || '');
    if (p) _webSitzungOffen.add(p);
    if (aktiv !== undefined) _webSitzungAktiv = String(aktiv || '');
    if (_webSitzungTimer) return;
    _webSitzungTimer = setTimeout(() => {
      _webSitzungTimer = null;
      webSitzungSpeichernJetzt();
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

// ---- Stummschaltung je Web-Reiter ----
let _webMuteZustand = null;
let _webMuteGeladen = false;

function webMuteSpeicherKey() {
  return (typeof WEB_MUTE_KEY === 'string') ? WEB_MUTE_KEY : 'gw2-web-mute';
}

function webMuteLaden() {
  if (_webMuteGeladen) return _webMuteZustand || {};
  let text = '';
  try { text = localStorage.getItem(webMuteSpeicherKey()) || ''; }
  catch (e) { logError('browsers.toolbar', e); }
  _webMuteZustand = (typeof webMuteLesen === 'function') ? webMuteLesen(text) : {};
  _webMuteGeladen = true;
  return _webMuteZustand;
}

function webMuteSpeichern(zustand) {
  _webMuteZustand = zustand && typeof zustand === 'object' ? zustand : {};
  _webMuteGeladen = true;
  try {
    const text = (typeof webMuteText === 'function')
      ? webMuteText(_webMuteZustand)
      : JSON.stringify(_webMuteZustand);
    localStorage.setItem(webMuteSpeicherKey(), text);
  } catch (e) { logError('browsers.toolbar', e); }
}

function webMuteFuerPrefix(prefix) {
  const zustand = webMuteLaden();
  return (typeof webMuteIstStumm === 'function')
    ? webMuteIstStumm(zustand, prefix)
    : zustand[String(prefix || '')] === true;
}

// Auf einen Webview anwenden. Ohne setAudioMuted bleibt es still.
function wendeWebMuteAn(wv, prefix) {
  if (!wv) return;
  const stumm = webMuteFuerPrefix(prefix);
  try {
    if (typeof wv.setAudioMuted === 'function') wv.setAudioMuted(stumm);
  } catch (e) { logError('browsers.toolbar', e); }
}

function webNavAktuellerTab() {
  const sichtbar = document.querySelector('.view[data-view]:not(.hidden)');
  if (!sichtbar || typeof tabFuerView !== 'function') return null;
  return tabFuerView(sichtbar.dataset.view);
}

function webNavMuteUmschalten() {
  const tab = webNavAktuellerTab();
  if (!tab || !tab.prefix) return false;
  const zustand = webMuteLaden();
  const stumm = !webMuteFuerPrefix(tab.prefix);
  let neu;
  if (typeof webMuteSetzen === 'function') {
    neu = webMuteSetzen(zustand, tab.prefix, stumm);
  } else {
    neu = Object.assign({}, zustand);
    if (stumm) neu[tab.prefix] = true; else delete neu[tab.prefix];
  }
  webMuteSpeichern(neu);
  wendeWebMuteAn(webNavAktivesWebview(), tab.prefix);
  webNavAktualisieren();
  return stumm;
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

function webTabAnzahl() {
  const offen = new Set(_webSitzungOffen);
  const tab = webNavAktuellerTab();
  if (tab && tab.prefix) offen.add(tab.prefix);
  return offen.size;
}

function webTabZaehlerAktualisieren() {
  const zaehler = document.getElementById('webNavTabsCount');
  if (zaehler) zaehler.textContent = String(webTabAnzahl());
}

function webNavAktualisieren() {
  const leiste = document.getElementById('webNav');
  if (!leiste) return;
  const sichtbar = document.querySelector('.view[data-view]:not(.hidden)');
  const tab = sichtbar ? tabFuerView(sichtbar.dataset.view) : null;
  if (!tab) {
    leiste.classList.add('hidden');
    const pop = document.getElementById('webTabPopover');
    if (pop) pop.classList.add('hidden');
    const tabsBtn = document.getElementById('webNavTabs');
    if (tabsBtn) tabsBtn.setAttribute('aria-expanded', 'false');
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

  // Stummschaltung: Zustand und dynamische Beschriftung des Knopfes.
  const muteBtn = document.getElementById('webNavMute');
  if (muteBtn) {
    const stumm = webMuteFuerPrefix(tab.prefix);
    muteBtn.setAttribute('aria-pressed', stumm ? 'true' : 'false');
    const text = (typeof t === 'function')
      ? t(stumm ? 'webnav.unmute' : 'webnav.mute')
      : (stumm ? 'Ton einschalten' : 'Ton stummschalten');
    muteBtn.setAttribute('aria-label', text);
    muteBtn.title = text;
  }
  // Beim Reaktivieren den gemerkten Zustand auf den Webview anwenden.
  if (wv) wendeWebMuteAn(wv, tab.prefix);
  webTabZaehlerAktualisieren();
}

// ---- Uebersicht der offenen Web-Reiter ----
function webTabListeAktualisieren() {
  const liste = document.getElementById('webTabListe');
  const akt = webNavAktuellerTab();
  const aktivPrefix = _webSitzungAktiv || (akt ? akt.prefix : '');
  const offen = Array.from(_webSitzungOffen);
  if (akt && akt.prefix && !offen.includes(akt.prefix)) offen.push(akt.prefix);
  const tabs = (typeof WEB_TABS !== 'undefined' && Array.isArray(WEB_TABS)) ? WEB_TABS : [];
  const eintraege = (typeof webTabListeBauen === 'function')
    ? webTabListeBauen(offen, tabs.map(x => ({ prefix: x.prefix, titel: x.titel })), aktivPrefix)
    : offen.map(p => ({ prefix: p, titel: p, aktiv: p === aktivPrefix }));
  webTabZaehlerAktualisieren();
  if (!liste) return eintraege;
  if (!eintraege.length) {
    liste.innerHTML = '<li class="muted small web-tab-leer">' + esc(t('webnav.noTabs')) + '</li>';
    return eintraege;
  }
  liste.innerHTML = eintraege.map(e => {
    const titel = t(e.titel);
    return '<li class="web-tab-eintrag' + (e.aktiv ? ' web-tab-aktiv' : '') + '" data-web-tab="' + esc(e.prefix) + '">'
      + '<div class="web-tab-kopf"><span class="web-tab-name">' + esc(titel) + '</span>'
      + (e.aktiv ? '<span class="muted small web-tab-aktiv-mark">' + esc(t('webnav.active')) + '</span>' : '')
      + '</div>'
      + '<div class="web-tab-aktionen">'
      + '<button type="button" class="btn btn-sm" data-web-tab-action="activate" data-web-tab-prefix="' + esc(e.prefix) + '"'
      + ' aria-label="' + esc(t('webnav.activateTab').replace('{name}', titel)) + '">' + esc(t('webnav.activate')) + '</button>'
      + '<button type="button" class="btn btn-sm" data-web-tab-action="reload" data-web-tab-prefix="' + esc(e.prefix) + '"'
      + ' aria-label="' + esc(t('webnav.reloadTab').replace('{name}', titel)) + '">' + esc(t('webnav.reload')) + '</button>'
      + '<button type="button" class="btn btn-sm" data-web-tab-action="close" data-web-tab-prefix="' + esc(e.prefix) + '"'
      + ' aria-label="' + esc(t('webnav.closeTab').replace('{name}', titel)) + '">' + esc(t('webnav.close')) + '</button>'
      + '</div></li>';
  }).join('');
  return eintraege;
}

function webTabUebersichtOeffnen() {
  const pop = document.getElementById('webTabPopover');
  const btn = document.getElementById('webNavTabs');
  if (!pop) return;
  webTabListeAktualisieren();
  pop.classList.remove('hidden');
  if (btn) btn.setAttribute('aria-expanded', 'true');
  const erstes = pop.querySelector('[data-web-tab-action]');
  if (erstes && typeof erstes.focus === 'function') {
    try { erstes.focus(); } catch (e) { logError('browsers.toolbar', e); }
  } else {
    if (!pop.hasAttribute('tabindex')) pop.setAttribute('tabindex', '-1');
    try { pop.focus(); } catch (e) { /* egal */ }
  }
}

function webTabUebersichtSchliessen(fokusZurueck) {
  const pop = document.getElementById('webTabPopover');
  const btn = document.getElementById('webNavTabs');
  if (pop) pop.classList.add('hidden');
  if (btn) {
    btn.setAttribute('aria-expanded', 'false');
    if (fokusZurueck !== false && typeof btn.focus === 'function') {
      try { btn.focus(); } catch (e) { logError('browsers.toolbar', e); }
    }
  }
}

function webTabAktivieren(prefix) {
  const p = String(prefix || '');
  if (!p) return false;
  const tabs = (typeof WEB_TABS !== 'undefined' && Array.isArray(WEB_TABS)) ? WEB_TABS : [];
  const tab = tabs.find(x => x.prefix === p);
  if (!tab) return false;
  webTabUebersichtSchliessen(false);
  const btn = document.querySelector('.tab-btn[data-view="' + tab.view + '"]');
  if (!btn || typeof btn.click !== 'function') return false;
  btn.click();
  if (typeof btn.focus === 'function') { try { btn.focus(); } catch (e) { /* egal */ } }
  return true;
}

function webTabNeuLaden(prefix) {
  const p = String(prefix || '');
  if (!p) return false;
  const tabs = (typeof WEB_TABS !== 'undefined' && Array.isArray(WEB_TABS)) ? WEB_TABS : [];
  const tab = tabs.find(x => x.prefix === p);
  const wv = document.getElementById(p + 'Webview');
  if (!tab || !wv) return false;
  try {
    const src = (typeof wv.getAttribute === 'function') ? String(wv.getAttribute('src') || '') : '';
    if (!src || src === 'about:blank') {
      const url = (typeof webviewUrl === 'function' && webviewUrl(wv)) || webNavStartUrl(tab);
      if (url && typeof loadWebview === 'function') loadWebview(wv, url);
    } else if (typeof wv.reload === 'function') {
      wv.reload();
    } else if (typeof loadWebview === 'function') {
      const url = webviewAktuelleUrl(wv) || webNavStartUrl(tab);
      if (url) loadWebview(wv, url);
    }
    return true;
  } catch (e) {
    logError('browsers.toolbar', e);
    return false;
  }
}

// Einen Web-Reiter schliessen: aus der Sitzung entfernen, Sitzung
// sofort speichern, Seite entladen (bestehende Entlade-Logik) und bei
// Bedarf auf einen anderen offenen Reiter oder die Konten wechseln.
function webTabSchliessen(prefix) {
  const p = String(prefix || '');
  if (!p) return false;
  const tabs = (typeof WEB_TABS !== 'undefined' && Array.isArray(WEB_TABS)) ? WEB_TABS : [];
  const tab = tabs.find(x => x.prefix === p);
  if (!tab) return false;
  const vorher = Array.from(_webSitzungOffen);
  let ergebnis;
  if (typeof webTabSchliessenLogik === 'function') {
    ergebnis = webTabSchliessenLogik(vorher, _webSitzungAktiv, p);
  } else {
    const rest = vorher.filter(x => x !== p);
    ergebnis = {
      offen: rest,
      aktiv: _webSitzungAktiv === p ? (rest[0] || '') : _webSitzungAktiv,
    };
  }
  _webSitzungOffen.clear();
  for (const x of ergebnis.offen) _webSitzungOffen.add(x);
  _webSitzungAktiv = ergebnis.aktiv;
  webSitzungSpeichernJetzt();

  const sichtbar = document.querySelector('.view[data-view]:not(.hidden)');
  const warAktiv = !!(sichtbar && sichtbar.dataset && sichtbar.dataset.view === tab.view);
  if (warAktiv) {
    const zielTab = ergebnis.aktiv ? tabs.find(x => x.prefix === ergebnis.aktiv) : null;
    const zielBtn = zielTab
      ? document.querySelector('.tab-btn[data-view="' + zielTab.view + '"]')
      : document.querySelector('.tab-btn[data-view="accounts"]');
    if (zielBtn && typeof zielBtn.click === 'function') zielBtn.click();
  }
  const wv = document.getElementById(p + 'Webview');
  if (wv) {
    try {
      if (typeof entladeWebview === 'function') entladeWebview(wv, true);
      else {
        if (typeof wv.setAttribute === 'function') wv.setAttribute('src', 'about:blank');
        try { wv.src = 'about:blank'; } catch (e) { /* egal */ }
      }
    } catch (e) { logError('browsers.toolbar', e); }
  }
  webTabListeAktualisieren();
  webNavAktualisieren();
  return true;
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
  klick('webNavMute', webNavMuteUmschalten);
  klick('webNavTabs', () => {
    const pop = document.getElementById('webTabPopover');
    if (!pop) return;
    if (pop.classList.contains('hidden')) webTabUebersichtOeffnen();
    else webTabUebersichtSchliessen(true);
  });
  klick('webTabPopoverClose', () => webTabUebersichtSchliessen(true));
  const pop = document.getElementById('webTabPopover');
  if (pop && !pop.dataset.gebunden) {
    pop.dataset.gebunden = '1';
    pop.addEventListener('click', (e) => {
      const knopf = e.target && e.target.closest ? e.target.closest('[data-web-tab-action]') : null;
      if (!knopf) return;
      const prefix = knopf.dataset.webTabPrefix || '';
      const aktion = knopf.dataset.webTabAction;
      if (aktion === 'activate') webTabAktivieren(prefix);
      else if (aktion === 'reload') webTabNeuLaden(prefix);
      else if (aktion === 'close') webTabSchliessen(prefix);
    });
  }
  if (!leiste.dataset.tabUebersichtGebunden) {
    leiste.dataset.tabUebersichtGebunden = '1';
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const p = document.getElementById('webTabPopover');
      if (!p || p.classList.contains('hidden')) return;
      e.preventDefault();
      e.stopPropagation();
      webTabUebersichtSchliessen(true);
    }, true);
    document.addEventListener('click', (e) => {
      const p = document.getElementById('webTabPopover');
      if (!p || p.classList.contains('hidden')) return;
      const ziel = e.target;
      if (ziel && ziel.closest && (ziel.closest('#webTabPopover') || ziel.closest('#webNavTabs'))) return;
      webTabUebersichtSchliessen(false);
    });
  }
  webTabListeAktualisieren();
  webNavAktualisieren();
}
