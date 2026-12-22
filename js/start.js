// ============================================================
// Start: die Initialisierung in Einzelteilen
// ============================================================
// Vorher stand alles in einer einzigen Funktion (init, 270 Zeilen).
// Ein Fehler darin fiel erst zur Laufzeit auf - und weil die
// Abonnements ganz oben standen, konnte ein kleiner Fehler die
// halbe Oberflaeche lahmlegen.
//
// Jetzt ist der Start in Schritte zerlegt. Jeder Schritt:
//   - macht genau eine Sache
//   - faengt seine eigenen Fehler ab
//   - meldet sie mit einem klaren Kontext
//
// Wichtig: Die Reihenfolge ist nicht beliebig.
//   1. Die Config muss da sein, bevor die Karten sie brauchen.
//   2. Die Web-Reiter vor dem Uebersetzen (sonst sind die
//      Beschriftungen zuerst leer).
//   3. Der zuletzt offene Reiter ganz am Ende (er braucht die
//      anderen Teile).

// Die Schritte, die beim Start laufen.
//
// Wichtig: Jeder Schritt ist unabhaengig. Faellt einer aus, laeuft
// der Start trotzdem weiter - sonst waere die ganze Oberflaeche
// weg, nur weil ein unwichtiger Bereich kaputt ist.
const START_SCHRITTE = [
  { name: 'waechter',           fn: startWaechter },
  { name: 'version',            fn: startVersion },
  { name: 'webTabs',            fn: startWebTabs },
  { name: 'sprache',            fn: startSprache },
  { name: 'config',             fn: startConfig },
  { name: 'blish',              fn: startBlishStatus },
  { name: 'karten',             fn: startKarten },
  { name: 'reiter',             fn: startReiter },
  { name: 'webAuswahl',         fn: startWebAuswahl },
  { name: 'kopfzeile',          fn: startKopfzeile },
  { name: 'protokollSuche',     fn: startProtokollSuche },
  { name: 'eventtimer',         fn: startEventtimer },
  { name: 'eventliste',         fn: startEventliste },
  { name: 'kontoliste',         fn: startKontoliste },
  { name: 'zwischenablage',     fn: startZwischenablage },
  { name: 'assistent',          fn: startAssistent },
  { name: 'theme',              fn: startTheme },
  { name: 'laufstatus',         fn: startLaufstatus },
  { name: 'gw2Laufend',         fn: startGw2Laufend },
];

// Den Start ausfuehren.
//
// Wichtig: Jeder Schritt wird einzeln abgefangen. Ein Fehler in
// einem Schritt darf die anderen nicht aufhalten - sonst waere
// ein kleiner Fehler im Dashboard fatal fuer die ganze App.
//
// Der Schritt "sprache" ist der einzige, der awaited werden muss:
// die Uebersetzungen muessen da sein, bevor die Karten entstehen.
async function starten() {
  for (const schritt of START_SCHRITTE) {
    try {
      const ergebnis = schritt.fn();
      if (ergebnis && typeof ergebnis.then === 'function') {
        await ergebnis;
      }
    } catch (e) {
      // Der Kontext sagt, welcher Schritt fehlgeschlagen ist.
      logError('app.start.' + schritt.name, e);
      // Der Nutzer soll es sehen - aber die App soll weiterlaufen.
      try {
        appendLog(t('msg.errorPrefix') + (schritt.name || '?') + ': ' + (e && e.message ? e.message : e));
      } catch (e2) { /* wenn nicht einmal das geht, ist es egal */ }
    }
  }
}

// ============================================================
// Die einzelnen Schritte
// ============================================================

// 1. Pruefen, ob alle benoetigten Funktionen da sind.
//
// Wichtig: Die Renderer-Dateien teilen sich den globalen Scope.
// Fehlt eine Funktion (Umbenennung, Tippfehler), faellt es erst
// beim Benutzen auf - und dann ist der Renderer tot. Der Waechter
// meldet das beim Start, damit es im Fehlerprotokoll steht.
function startWaechter() {
  if (!window.__globalsWaechter || typeof window.__globalsWaechter.pruefe !== 'function') return;
  window.__globalsWaechter.pruefe([
    // i18n
    't', 'initSprache', 'applyTranslations',
    // core
    //
    // Wichtig: "config" steht hier NICHT. Die Variable wird erst
    // beim Start befuellt (startConfig) - vorher ist sie null. Der
    // Waechter wuerde sie sonst als "fehlend" melden, obwohl sie
    // vollkommen in Ordnung ist.
    'logError', 'esc', 'appendLog', 'modalOeffnen', 'modalSchliessen',
    'renderAccounts', 'renderHeatmap', 'updateRunningBox',
    // browsers
    'buildWebTabs', 'setupBrowser', 'fuelleAlleWebAuswahlen',
    // accounts
    'accName', 'accIsRunning', 'showError',
    // eventtimer
    'ladeEventtimer', 'zeichneEventliste', 'fuelleEvFilter',
    // uebersicht
    'ladeDashboard',
  ], 'app.init');
}

// 2. Die Version anzeigen.
//
// Wichtig: Der Nutzer soll jederzeit sehen, welche Version laeuft.
// Ohne das testet er eine alte Kopie und wundert sich, warum eine
// neue Funktion fehlt - das ist mehrfach passiert.
//
// Wichtig: Die Abfrage laeuft absichtlich im Hintergrund (async
// ohne await). Der Start darf nicht darauf warten - sonst erscheint
// die Oberflaeche erst, wenn der Hauptprozess geantwortet hat.
async function startVersion() {
  const feld = document.getElementById('appVersion');
  if (!feld) return;
  try {
    if (!window.api || typeof window.api.appInfo !== 'function') return;
    const info = await window.api.appInfo();
    const v = (info && info.version) || '';
    if (!v) return;
    feld.textContent = 'Version ' + v;
    // Im Entwicklungsmodus zusaetzlich der Ort - dann sieht man
    // sofort, ob man die richtige Datei laeuft.
    if (info && info.packaged === false) {
      feld.textContent += ' (Entwicklungsmodus)';
    }
  } catch (e) {
    // Ohne Version geht es weiter - die ist nur ein Hinweis.
    try { feld.textContent = ''; } catch (e2) { /* egal */ }
  }
}

// 3. Die Web-Reiter-Sektionen erzeugen.
//
// Wichtig: Muss vor dem Uebersetzen laufen, damit die
// Beschriftungen gleich in der richtigen Sprache erscheinen.
function startWebTabs() {
  buildWebTabs();
}

// 4. Auf die Sprachdatei warten.
//
// Wichtig: Das ist der einzige Schritt, der gewartet werden muss.
// Die Uebersetzungen muessen da sein, bevor die Karten entstehen.
async function startSprache() {
  await initSprache();
}

// 5. Die Config holen.
//
// Wichtig: Fehlt sie (z. B. weil die Datei nicht lesbar ist),
// darf nicht der Rest der Oberflaeche ausfallen - deshalb wird
// der Fehler abgefangen und gemeldet.
//
// Das passiert VOR dem Einrichten der Karten. Vorher war die
// Config dort noch nicht geladen - der API-Schluessel kam deshalb
// nicht bei den Webseiten an (mitApiKey() fand kein config und
// liess den Schluessel weg).
async function startConfig() {
  try {
    config = await window.api.getConfig();
    const paths = await window.api.appPaths();
    if (statusHint) {
      statusHint.textContent = t('msg.configPath') + paths.config;
      statusHint.title = t('msg.profileDir') + paths.profileDir + '\nAktive Local.dat: ' + paths.gw2Local;
    }
  } catch (e) {
    logError('app.start.config', e);
    config = config || { accounts: [] };
  }
  try { if (typeof ansichtAnwenden === 'function') ansichtAnwenden(config || {}); } catch (e) { logError('app.start.config', e); }
  try { await startPatchBanner(); } catch (e) { logError('app.start.config', e); }
}

// 6. Den Blish-Status holen - er steht auf der Konto-Karte.
//
// Wichtig: Das kostet eine Abfrage an den Hauptprozess (mit
// PowerShell). Deshalb nur einmal beim Start - und nur, wenn Blish
// ueberhaupt benutzt wird.
//
// Wichtig: Das muss NACH der Config passieren - vorher ist nicht
// bekannt, ob Blish ueberhaupt benutzt wird.
// 6b. GW2-Patch-Banner anzeigen, falls ein Patch offen ist.
let _patchNotesUrl = '';
function startPatchBanner() {
  const banner = document.getElementById('patchBanner');
  if (!banner || typeof window === 'undefined' || !window.api || typeof window.api.gw2PatchStatus !== 'function') return Promise.resolve();
  const titel = document.getElementById('patchBannerTitel');
  const details = document.getElementById('patchBannerDetails');
  const hinweis = document.getElementById('patchBannerHinweis');
  const notiz = document.getElementById('patchNotesLink');
  const close = document.getElementById('patchClose');
  if (notiz && !notiz.dataset.gebunden) {
    notiz.dataset.gebunden = '1';
    notiz.addEventListener('click', async (e) => {
      e.preventDefault();
      if (!_patchNotesUrl || !/^https?:\/\//i.test(_patchNotesUrl)) return;
      try { await window.api.openExternal(_patchNotesUrl); } catch (err) { logError('app.start.config', err); }
    });
  }
  if (close && !close.dataset.gebunden) {
    close.dataset.gebunden = '1';
    close.addEventListener('click', async () => {
      close.disabled = true;
      try {
        if (typeof window.api.gw2PatchQuittieren === 'function') await window.api.gw2PatchQuittieren();
      } catch (err) { logError('app.start.config', err); }
      banner.classList.add('hidden');
      close.disabled = false;
    });
  }
  return (async () => {
    try {
      const st = await window.api.gw2PatchStatus();
      if (!st || !st.offen) { banner.classList.add('hidden'); return; }
      _patchNotesUrl = String(st.patchNotesUrl || '');
      if (titel) {
        titel.textContent = st.version
          ? t('patch.detected').replace('{version}', st.version)
          : t('patch.detectedNoVersion');
      }
      const teile = [];
      if (st.seitMs && Number.isFinite(Number(st.seitMs))) {
        try {
          const zeit = (typeof datumText === 'function')
            ? datumText(new Date(Number(st.seitMs)))
            : new Date(Number(st.seitMs)).toLocaleString();
          if (zeit) teile.push(t('patch.since').replace('{time}', zeit));
        } catch (e) { /* egal */ }
      }
      if (st.backupName) teile.push(t('patch.backup').replace('{name}', st.backupName));
      if (st.addons && typeof st.addons === 'object') {
        const addons = Object.entries(st.addons).filter(([, v]) => v).map(([k, v]) => k + ': ' + v);
        if (addons.length) teile.push(t('patch.addons').replace('{list}', addons.join(', ')));
      }
      if (details) details.textContent = teile.join(' · ');
      if (hinweis) hinweis.textContent = st.hinweis ? String(st.hinweis) : '';
      if (notiz) notiz.style.display = _patchNotesUrl ? '' : 'none';
      banner.classList.remove('hidden');
    } catch (e) { logError('app.start.config', e); }
  })();
}

// 6. Den Blish-Status holen - er steht auf der Konto-Karte.
//
// Wichtig: Das kostet eine Abfrage an den Hauptprozess (mit
// PowerShell). Deshalb nur einmal beim Start - und nur, wenn Blish
// ueberhaupt benutzt wird.
//
// Wichtig: Das muss NACH der Config passieren - vorher ist nicht
// bekannt, ob Blish ueberhaupt benutzt wird.
async function startBlishStatus() {
  try {
    if (config && config.launchBlish && config.blishExe) {
      await ladeBlishStatus();
      renderAccounts();
    }
  } catch (e) { logError('app.start.blish', e); }
}

// 7. Die Karten und Bereiche einrichten.
//
// Wichtig: erst hier - die Karten brauchen die geladene Config.
async function startKarten() {
  // Die App-Sperre zuerst: ist ein Schloss eingerichtet, liegt das
  // Overlay sofort ueber der Oberflaeche, bevor weitere Schritte
  // sichtbare Elemente aufbauen.
  try {
    if (typeof startSperre === 'function') await startSperre();
  } catch (e) { logError('app.start.karten', e); }
  // Die Tastenkuerzel brauchen die Config (z. B. fuer die
  // Benachrichtigungen).
  try { initTastenkuerzel(); } catch (e) { logError('app.start.karten', e); }

  // Die neuen Bereiche: Uebersicht, Preisalarme, AddOns,
  // Befehlspalette.
  const initTeile = [
    ['Uebersicht', initUebersicht],
    ['Preisalarme', initPreisalarme],
    ['AddOns', initAddons],
    ['Befehlspalette', initBefehlspalette],
  ];
  for (const [name, fn] of initTeile) {
    if (typeof fn !== 'function') continue;
    try { fn(); } catch (e) { logError('app.start.karten', e); }
  }
  // Wichtig: auch ohne API-Schluessel laden. Sonst stand in der
  // Karte dauerhaft "Wird geladen ..." statt des Hinweises, wo der
  // Schluessel eingetragen wird.
  if (typeof ladeDashboard === 'function') {
    try { ladeDashboard(); } catch (e) { logError('app.start.karten', e); }
  }
}

// 8. Den zuletzt offenen Reiter wiederherstellen und die
//    Reiter-Knoepfe verdrahten.
function startReiter() {
  // Wichtig: nur wenn es den Reiter ueberhaupt noch gibt. Sonst
  // waere nach dem Entfernen eines Reiters die Sicht weg.
  let gemerkterView = '';
  try { gemerkterView = localStorage.getItem('gw2-view') || ''; }
  catch (e) { logError('app.reiter', e); }
  if (gemerkterView && document.querySelector('.tab-btn[data-view="' + gemerkterView + '"]')) {
    const knopf = document.querySelector('.tab-btn[data-view="' + gemerkterView + '"]');
    if (knopf) knopf.click();
  }

  // Reiter wechseln. Die Sektionen tragen data-view, dadurch muss
  // hier nichts mehr einzeln aufgefuehrt werden - ein neuer Reiter
  // reicht in index.html.
  const sections = document.querySelectorAll('.view[data-view]');
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const view = btn.dataset.view;
      document.querySelectorAll('.tab-btn').forEach(b => {
        const aktiv = b === btn;
        b.classList.toggle('active', aktiv);
        if (aktiv) b.setAttribute('aria-current', 'page');
        else b.removeAttribute('aria-current');
      });
      sections.forEach(s => s.classList.toggle('hidden', s.dataset.view !== view));
      // Wichtig: der Hauptprozess muss wissen, welcher Reiter
      // sichtbar ist. Sonst entfaellt die Desktop-Meldung eines
      // Welt-Bosses, sobald das Tool-Fenster in IRGENDEINEM Reiter
      // im Vordergrund ist - der Nutzer verpasst den Spawn, weil
      // er kurz die Konten anguckt.
      try { if (window.api.setActiveView) window.api.setActiveView(view); }
      catch (e) { logError('app.start.reiter', e); }
      // Nur der sichtbare Webview bleibt geladen, die anderen
      // werden entladen, um Speicher freizugeben.
      const sichtbareSection = document.querySelector('.view[data-view="' + view + '"]');
      if (sichtbareSection) {
        // Wichtig: der Webview wird erst jetzt erzeugt - beim
        // ersten Oeffnen des Reiters. Vorher wurden alle 11 beim
        // Start angelegt (11 Gastprozesse, 11 persistente
        // Partitionen mit zusammen 840 MB Cache im portablen
        // Ordner), obwohl nur ein Reiter sichtbar ist.
        const tab = tabFuerView(view);
        if (tab) setupBrowser(tab.prefix, tab.sites);
        const wv = sichtbareSection.querySelector('webview');
        if (wv) setzeAktivenWebview(wv);
        if (typeof webNavAktualisieren === 'function') webNavAktualisieren();
        if (typeof webSitzungAktualisieren === 'function') {
          webSitzungAktualisieren(tab ? tab.prefix : '', tab ? tab.prefix : '');
        }
      }
      if (view === 'events') startEventTimer();
      else stopEventTimer();
      if (view === 'accounts' && typeof ladeBackupStatus === 'function') {
        try { ladeBackupStatus(false); } catch (e) { /* Status ist optional */ }
      }
      // Wichtig: der Fenstertitel wird auch ausserhalb des
      // Eventtimers aktualisiert. Vorher froze der letzte Countdown
      // ein ("Der Zerschmetterer in 42 min (21:00)") - er stand
      // stundenlang, obwohl die Zeit laengst vorbei war, und der
      // Nutzer glaubte, die Anzeige haengt.
      try { if (typeof aktualisiereTitel === 'function') aktualisiereTitel(); }
      catch (e) { logError('app.start.reiter', e); }
      // Wichtig: der Reiter wird gemerkt. Nach dem Neustart
      // oeffnete das Tool immer die Kontoliste - wer den
      // Event-Timer oder die Webseiten benutzt, verliert sie bei
      // jedem Start.
      try { localStorage.setItem('gw2-view', view); } catch (e) { /* egal */ }
    });
  });
  // Zuletzt offene Web-Reiter im Hintergrund vorbereiten (Lazy Load
  // bleibt: geladen wird erst beim Aktivieren des Reiters).
  try { if (typeof stelleWebSitzungWiederherstellen === 'function') stelleWebSitzungWiederherstellen(); }
  catch (e) { logError('app.start.reiter', e); }
  try { if (typeof webNavAktualisieren === 'function') webNavAktualisieren(); }
  catch (e) { logError('app.start.reiter', e); }
}

// 9. Die Auswahllisten der Web-Reiter fuellen.
//
// Wichtig: der Webview selbst wird NICHT hier erzeugt, sondern
// erst beim ersten Oeffnen des Reiters. Vorher wurden alle 11
// beim Start angelegt - jeder mit einem eigenen Gastprozess und
// einer persistenten Partition (zusammen 840 MB Cache im
// portablen Ordner), obwohl nur ein Reiter sichtbar ist.
//
// Deshalb wird hier nur die Auswahlliste gefuellt (die braucht
// keinen Webview).
function startWebAuswahl() {
  for (const tab of WEB_TABS) fuelleWebAuswahl(tab.prefix, tab.sites);
  try { if (typeof initWebNavigation === 'function') initWebNavigation(); }
  catch (e) { logError('app.start.webAuswahl', e); }
}

// 10. Die Kopfleiste: Sprach-Dropdown.
function startKopfzeile() {
  // Der Wert wird in initSprache() gesetzt, weil die Sprache erst
  // dort geladen wird.
  const langSelect = document.getElementById('langSelect');
  if (langSelect) {
    langSelect.addEventListener('change', () => setLanguage(langSelect.value));
  }
}

// 11. Das Protokoll durchsuchbar machen.
function startProtokollSuche() {
  const logSearch = document.getElementById('logSearch');
  if (!logSearch) return;
  logSearch.addEventListener('input', () => {
    setzeLogFilter(logSearch.value);
  });
}

// 12. Den Eventtimer einrichten.
//
// Wichtig: die Pruefung auf neue Spawns laeuft NICHT hier, sondern
// im Hauptprozess (electron/evplan.js). Die Timer des Renderers
// sterben, sobald das Fenster geschlossen wird - und "Tool zu, GW2
// spielen, im Tray lassen" ist der Normalfall. Dann kam gar keine
// Welt-Boss-Meldung mehr.
function startEventtimer() {
  // Der Zeitplan wird regelmaessig aktualisiert, damit die
  // Spawn-Zeiten auch ohne geoeffneten Reiter aktuell bleiben.
  startePlanAktualisierung();
  // Der 1-Sekunden-Timer des Event-Timers laeuft nur, wenn das
  // Fenster sichtbar ist. Sonst verbraucht er CPU, ohne dass
  // jemand etwas sieht.
  if (typeof beobachteSichtbarkeit === 'function') beobachteSichtbarkeit();

  const evRefresh = document.getElementById('evRefresh');
  if (evRefresh) evRefresh.addEventListener('click', () => ladeEventtimer(true));
}

// 13. Die Eventliste bedienbar machen.
function startEventliste() {
  // Filter
  for (const id of ['evSuche', 'evTyp', 'evExp', 'evNurLaufend', 'evGruppe']) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.addEventListener(id === 'evSuche' ? 'input' : 'change', () => zeichneEventliste());
  }
  // Wegpunkt kopieren und Vorwarnzeit je Ereignis speichern
  const evListe = document.getElementById('evListe');
  if (evListe) evListe.addEventListener('change', (e) => {
    const sel = e.target && e.target.closest ? e.target.closest('[data-ev-lead]') : null;
    if (!sel) return;
    if (typeof speichereEventLead === 'function') speichereEventLead(sel.dataset.evLead, Number(sel.value));
  });
  // Favoriten-Reihenfolge: Pfeil-Knoepfe (barrierefrei) und Drag & Drop.
  if (evListe) evListe.addEventListener('click', (e) => {
    const knopf = e.target && e.target.closest
      ? e.target.closest('[data-ev-fav-hoch], [data-ev-fav-runter]') : null;
    if (!knopf) return;
    e.preventDefault();
    const hoch = !!knopf.dataset.evFavHoch;
    const key = hoch ? knopf.dataset.evFavHoch : knopf.dataset.evFavRunter;
    if (key && typeof verschiebeEvFavorit === 'function') verschiebeEvFavorit(key, hoch ? -1 : 1);
  });
  if (evListe && !evListe.dataset.favDragGebunden) {
    evListe.dataset.favDragGebunden = '1';
    let zugKey = '';
    const zeileAus = (ziel) => (ziel && ziel.closest ? ziel.closest('[data-key][draggable="true"]') : null);
    evListe.addEventListener('dragstart', (e) => {
      const zeile = zeileAus(e.target);
      if (!zeile) return;
      zugKey = zeile.dataset.key || '';
      if (zeile.classList) zeile.classList.add('ev-dragging');
      try {
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', zugKey);
        }
      } catch (err) { /* egal */ }
    });
    evListe.addEventListener('dragover', (e) => {
      if (!zugKey) return;
      const zeile = zeileAus(e.target);
      if (!zeile) return;
      e.preventDefault();
      try { if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'; } catch (err) { /* egal */ }
      if (zeile.dataset.key === zugKey) return;
      evListe.querySelectorAll('.ev-eintrag.ev-drop-ziel').forEach(z => {
        if (z !== zeile) z.classList.remove('ev-drop-ziel');
      });
      if (zeile.classList) zeile.classList.add('ev-drop-ziel');
    });
    evListe.addEventListener('drop', (e) => {
      const zeile = zeileAus(e.target);
      if (!zugKey || !zeile) return;
      e.preventDefault();
      const quelle = zugKey;
      const ziel = zeile.dataset.key || '';
      zugKey = '';
      if (zeile.classList) zeile.classList.remove('ev-drop-ziel');
      if (quelle && ziel && quelle !== ziel && typeof verschiebeEvFavoritAuf === 'function') {
        verschiebeEvFavoritAuf(quelle, ziel);
      }
    });
    evListe.addEventListener('dragend', () => {
      zugKey = '';
      if (!evListe.querySelectorAll) return;
      evListe.querySelectorAll('.ev-dragging, .ev-drop-ziel').forEach(z => {
        if (z.classList) z.classList.remove('ev-dragging', 'ev-drop-ziel');
      });
    });
  }
  if (evListe) evListe.addEventListener('click', async (e) => {
    const knopf = e.target.closest('[data-wp]');
    if (!knopf) return;
    const code = knopf.dataset.wp;
    try {
      await window.api.copyText(code);
      merkeClip(code);
      const alt = knopf.textContent;
      // Wichtig: der Text kommt aus der Sprachdatei. Fest verdrahtet
      // stand hier "kopiert" - im englischen UI erschien deutsch.
      knopf.textContent = '✓ ' + t('msg.copied');
      setTimeout(() => { knopf.textContent = alt; }, 1100);
    } catch (err) {
      // Wichtig: der Fehler darf nicht still bleiben. Die
      // Rueckmeldung "kopiert" ist die einzige Information, die der
      // Nutzer bekommt.
      logError('app.start.eventliste', err);
      appendLog(t('msg.copyFailed') + (err && err.message ? err.message : ''));
    }
  });
  // Der zweite Wiki-Link
  const evWiki2 = document.getElementById('evWikiLink2');
  if (evWiki2) evWiki2.addEventListener('click', async (e) => {
    e.preventDefault();
    try { await window.api.openExternal('https://wiki-de.guildwars2.com/wiki/Event-Timer'); }
    catch (err) { logError('app.start.eventliste', err); }
  });
  fuelleEvFilter();
  zeichneEventliste();
}

// 14. Die Kontoliste zeichnen.
function startKontoliste() {
  renderAccounts();
  updateRunningBox();
}

// 15. Die Zwischenablage-History anzeigen und bedienbar machen.
function startZwischenablage() {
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
}

// 16. Beim ersten Start den Einrichtungsassistenten oeffnen.
//
// Er laeuft nur, solange noch kein Konto angelegt ist und der
// Assistent noch nicht durchlaufen wurde - wer spaeter alle
// Konten loescht, muss ihn nicht wieder sehen.
function startAssistent() {
  if (!config.setupDone && !(config.accounts || []).length) {
    setupOeffnen();
    return;
  }
  try {
    if (typeof startTourAutomatisch === 'function') startTourAutomatisch();
  } catch (e) { logError('app.start.assistent', e); }
}

// 17. Das Theme laden.
async function startTheme() {
  try {
    const t = await window.api.loadTheme();
    if (t && t.theme) {
      // Alte Standardfarben auf die neue Logo-Palette heben. Eigene
      // Akzentfarben bleiben unangetastet.
      const altAccent = String(t.theme.accent || '').toLowerCase();
      const altSurface = String(t.theme.surface || '').toLowerCase();
      if (altAccent === '#c41e1e' && altSurface === '#0a0a0a') {
        t.theme.accent = '#d81f26';
        t.theme.surface = '#0b0c0e';
        try {
          await window.api.saveTheme({
            accent: t.theme.accent,
            surface: t.theme.surface,
            mode: t.theme.mode === 'light' ? 'light' : 'dark',
          });
        } catch (e) { logError('app.start.theme', e); }
      }
      // Wichtig: erst den Modus setzen, dann die Farben.
      // applyTheme() richtet sich nach dem Modus (im hellen Modus
      // waere die dunkle Grundfarbe ein schwarzer Fleck).
      if (t.theme.mode) setzeThemeModus(t.theme.mode);
      applyTheme(t.theme);
    }
  } catch (e) { logError('app.start.theme', e); }
}

// 18. Den Laufstatus je Konto holen (auch fuer Instanzen aus
//     frueheren Sitzungen).
async function startLaufstatus() {
  try {
    externalStates = await window.api.launchStates();
    renderAccounts();
    updateRunningBox();
    const outside = Object.keys(externalStates)
      .filter(k => externalStates[k].running && !externalStates[k].managed);
    if (outside.length) {
      appendLog(anzahlText('acc.outsideCountOne', 'acc.outsideCount', outside.length)
        .replace('{count}', outside.length));
    }
  } catch (e) { logError('app.start.laufstatus', e); }
}

// 19. Pruefen, ob GW2 schon laeuft.
async function startGw2Laufend() {
  try {
    const running = await window.api.gw2Running();
    if (running) appendLog(t('msg.gw2AlreadyRunning'));
  } catch (e) { logError('app.start.laufstatus', e); }
}
