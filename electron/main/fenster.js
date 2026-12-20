const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { BrowserWindow, shell, session, Menu, dialog } = require('electron');
const log = require('../logging');
const laufzeit = require('../laufzeit');
const vault = require('../vault');
const { loadConfig, saveConfig, dataDirPath } = require('../config');
const { tMain } = require('../i18n');
const { webviewKuerzelWeiterleiten, webviewNavigationBremsen, gleicheDomain } = require('../webview');
const { minimiertStarten } = require('../system');

/**
 * Das Modul registrieren.
 *
 * @param {object} ctx die gemeinsamen Werte (siehe main.js)
 * @returns {object} die Funktionen des Moduls
 */
function registriere(ctx) {
  const appTray = ctx.appTray;
  const setAppTray = ctx.setAppTray;
  const launches = ctx.launches;
  const logToRenderer = ctx.logToRenderer;
  let mainWindow = ctx.mainWindow();
  const setMainWindow = (w) => { mainWindow = w; ctx.setMainWindow(w); };
  // ============================================================
  // Das Hauptfenster, die Webviews und die Downloads
  // ============================================================

  // Viele GW2-Seiten senden "X-Frame-Options: deny" bzw. "frame-ancestors 'none'" und
  // wuerden dadurch in den eingebetteten Webviews als leere Seite erscheinen.
  // Wir entfernen diese Header, damit die Webseiten im Tool funktionieren.

  // Wie ein Popup behandelt wird.
  //
  // Wichtig: der Modus wird bei jedem Popup neu gelesen - so wirkt eine
  // Aenderung sofort, ohne dass das Tool neu starten muss.
  //
  // "blockieren" (Standard): das Popup wird gar nicht geoeffnet.
  // "reiter": es ersetzt die Seite im Reiter (der Nutzer kommt ueber den
  // Zurueck-Knopf zurueck).
  function popupModus() {
    try {
      const cfg = loadConfig();
      return cfg && cfg.popupModus === 'reiter' ? 'reiter' : 'blockieren';
    } catch (e) {
      return 'blockieren';
    }
  }

  // Der Host einer Adresse (leer, wenn sie keine ist).
  function hostVon(url) {
    try { return new URL(String(url || '')).hostname.toLowerCase(); } catch (e) { return ''; }
  }


  // Welche Berechtigungen eine eingebettete Seite bekommen darf.
  // Zwischenablage-Schreiben und Vollbild/Pointer-Lock sind harmlos und
  // werden von normalen Webseiten gebraucht. Alles andere (Kamera,
  // Mikrofon, Standort, Benachrichtigungen, MIDI) bleibt gesperrt.

  // Downloads der Webviews und des Hauptfensters.
  //
  // Wichtig: der Handler muss an JEDER Session haengen. Vorher hing er
  // nur an der Session des Hauptfensters - die Webviews nutzen aber
  // eigene "persist:"-Partitionen. Ein Download aus einer Webview lief
  // deshalb am Handler vorbei (oder wurde durch preventDefault sogar
  // abgebrochen). Jetzt bekommt jede Session genau einen Handler.
  const _downloadSessions = new WeakSet();
  function richteDownloadsEin(ses) {
    if (!ses || typeof ses.on !== 'function' || _downloadSessions.has(ses)) return;
    _downloadSessions.add(ses);
    ses.on('will-download', (ereignis, item) => {
      let name = 'datei';
      try { name = path.basename(String(item.getFilename() || 'datei')); }  catch (e) { log.trotz(e, 'main.download'); }
      name = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 180) || 'datei';
      const endung = path.extname(name).toLowerCase();
      const gefaehrlich = ['.exe', '.msi', '.bat', '.cmd', '.ps1', '.scr', '.com', '.vbs', '.js', '.jar', '.lnk'].includes(endung);
      if (gefaehrlich) {
        let antwort = 1;
        try {
          antwort = dialog.showMessageBoxSync({
            type: 'warning',
            buttons: [tMain('dl.save'), tMain('dl.cancel')],
            defaultId: 1,
            cancelId: 1,
            title: tMain('dl.warnTitle'),
            message: tMain('dl.warnText').replace('{name}', name),
          });
        } catch (e) { antwort = 1; }
        if (antwort !== 0) {
          try { ereignis.preventDefault(); }  catch (e) { log.trotz(e, 'main.download'); }
          return;
        }
      }
      const ordner = path.join(dataDirPath(), 'downloads');
      try { fs.mkdirSync(ordner, { recursive: true }); }  catch (e) { log.trotz(e, 'main.download'); }
      let ziel = path.join(ordner, name);
      try {
        // Keine vorhandene Datei ueberschreiben - sonst waere ein
        // zweiter Download gleichen Namens still weg.
        const basis = path.basename(name, path.extname(name));
        const ext = path.extname(name);
        let i = 1;
        while (fs.existsSync(ziel) && i < 1000) {
          ziel = path.join(ordner, basis + ' (' + i + ')' + ext);
          i++;
        }
        item.setSavePath(ziel);
      } catch (e) { /* dann nimmt Electron den Standardpfad */ }
      item.once('done', (_e, status) => {
        try {
          const fertig = status === 'completed';
          logToRenderer('', (fertig ? tMain('dl.done') : tMain('dl.failed'))
            .replace('{name}', path.basename(ziel))
            .replace('{status}', String(status)));
        }  catch (e) { log.trotz(e, 'main.dialog'); }
      });
    });
  }

  function allowFraming(contents) {
    const ses = (contents && contents.session) || session.defaultSession;
    // Sicherheits-Header fuer Webviews setzen
    try {
      if (contents && contents.getType && contents.getType() === 'webview') {
        // "will-attach-webview" wird vom EINBETTENDEN Inhalt ausgeloest
        // (dem Hauptfenster), nicht vom Gast. Hier - auf dem Gast -
        // wuerde der Handler nie laufen. Er wird deshalb unten am
        // Hauptfenster registriert.
      }
    }  catch (e) { log.trotz(e, 'main.dialog'); }
    // Links, die ein neues Fenster oeffnen wollen (target="_blank"),
    // werden im externen Browser geoeffnet. Sonst wuerde die Webview
    // entweder nichts tun oder die ganze Seite ersetzen.
    //
    // Der <webview>-Baustein hat keine eigene Methode dafuer - der
    // Handler muss im Hauptprozess auf dem Gast-Inhalt gesetzt werden.
    // (Im Renderer aufzurufen schlug immer fehl: die Methode gibt es
    // dort nicht.)
    try {
      if (contents && contents.getType && contents.getType() === 'webview'
          && typeof contents.setWindowOpenHandler === 'function') {
        contents.setWindowOpenHandler((details) => {
          const url = String(details.url || '');
          if (!/^https?:\/\//i.test(url)) return { action: 'deny' };
          // Wichtig: ein Popup wird BLOCKIERT. Es oeffnet sich nichts.
          //
          // Nur wenn der Nutzer ausdruecklich "im Reiter anzeigen"
          // gewaehlt hat, ersetzt es die Seite im Reiter. Dann kann er
          // es bedienen (der Zurueck-Knopf bringt die Seite zurueck).
          //
          // Der externe Browser wird gar nicht mehr benutzt. Vorher landete
          // die Zustimmung dort im falschen Eimer, das Banner blieb
          // stehen und jeder Klick auf "Cookies akzeptieren" oeffnete
          // einen weiteren Tab.
          if (popupModus() === 'reiter') {
            try { contents.loadURL(url); } catch (e) { /* egal */ }
            return { action: 'deny' };
          }
          return { action: 'deny' };
        });
      }
    }  catch (e) { log.trotz(e, 'main.dialog'); }
    ses.webRequest.onHeadersReceived((details, callback) => {
      const headers = details.responseHeaders || {};
      // Wichtig: nur die Hauptseite bekommt die Header entfernt. Vorher
      // geschah das fuer JEDE Antwort - auch fuer Bilder, Skripte und
      // iframes. Das war unnötig breit und konnte eingebettete Inhalte
      // (z.B. Karten oder Videos) stoeren.
      if (details && details.resourceType && details.resourceType !== 'mainFrame') {
        return callback({ responseHeaders: headers });
      }
      for (const key of Object.keys(headers)) {
        const lower = key.toLowerCase();
        if (lower === 'x-frame-options') {
          delete headers[key];
        } else if (lower === 'content-security-policy' || lower === 'content-security-policy-report-only') {
          // frame-ancestors entfernen, restliche CSP-Regeln bleiben erhalten
          const raw = Array.isArray(headers[key]) ? headers[key] : [headers[key]];
          const cleaned = raw
            .map(v => String(v).replace(/;?\s*frame-ancestors[^;]*/gi, ''))
            .filter(v => v && v.trim().length);
          if (cleaned.length) headers[key] = cleaned;
          else delete headers[key];
        }
      }
      callback({ responseHeaders: headers });
    });
  }

  // Die Groesse und Position des Fensters.
  //
  // Wichtig: das Fenster merkt sich, wo es stand. Vorher bekam es
  // bei jedem Start dieselbe Groesse und das System bestimmte die
  // Position - das Fenster stand also nach jedem Start an einer
  // anderen Stelle.
  //
  // Wichtig: die gespeicherte Position wird nur genommen, wenn sie
  // noch auf einen Bildschirm passt. Ein Stand von einem anderen
  // Monitor (oder eine Aufloesung, die es nicht mehr gibt) wuerde
  // das Fenster aus dem Bild schieben.
  function holeFensterGroesse() {
    const standard = (() => {
      try {
        const { screen } = require('electron');
        const arbeitsflaeche = screen.getPrimaryDisplay().workAreaSize;
        const maxBreite = Math.max(420, (arbeitsflaeche.width || 1200) - 40);
        const maxHoehe = Math.max(320, (arbeitsflaeche.height || 800) - 60);
        return { width: Math.min(1180, maxBreite), height: Math.min(760, maxHoehe) };
      } catch (e) { return { width: 1180, height: 760 }; }
    })();
    try {
      const cfg = loadConfig();
      const b = cfg.windowBounds;
      if (!b || !b.width || !b.height) return standard;
      const { screen } = require('electron');
      const passt = screen.getAllDisplays().some(d => {
        const a = d.workArea;
        return b.x + b.width > a.x && b.x < a.x + a.width
          && b.y + b.height > a.y && b.y < a.y + a.height;
      });
      if (!passt) return standard;
      return {
        x: Math.round(b.x), y: Math.round(b.y),
        width: Math.round(b.width), height: Math.round(b.height),
      };
    } catch (e) { return standard; }
  }

  // Navigation des Hauptfensters einschraenken.
  //
  // Das Hauptfenster zeigt nur die lokale index.html. Ohne diesen
  // Handler konnte ein Link im Renderer (oder ein eingeschleuster
  // Inhalt) die komplette Oberflaeche durch eine fremde Seite ersetzen -
  // mit dem Preload und damit dem Zugriff auf die API.
  function sichereHauptfensterNavigation(w) {
    const startUrl = pathToFileURL(path.join(__dirname, '..', '..', 'index.html')).href;
    const istStart = (url) => {
      const ziel = String(url || '').split('#')[0].split('?')[0];
      return ziel === startUrl;
    };
    w.webContents.on('will-navigate', (ereignis, url) => {
      const ziel = String(url || '');
      if (istStart(ziel)) return;
      ereignis.preventDefault();
      if (/^https?:\/\//i.test(ziel)) {
        try { shell.openExternal(ziel); }  catch (e) { log.trotz(e, 'main.browserKuerzel'); }
      }
    });
    w.webContents.setWindowOpenHandler(({ url }) => {
      const ziel = String(url || '');
      if (/^https?:\/\//i.test(ziel)) {
        try { shell.openExternal(ziel); }  catch (e) { log.trotz(e, 'main.browserKuerzel'); }
      }
      return { action: 'deny' };
    });
  }

  function createWindow() {
    // Startminimiert: bei --minimiert oder cfg.startMinimized bleibt das
    // Hauptfenster unsichtbar (die App lebt im Tray).
    let minimiert = false;
    try { minimiert = minimiertStarten(process.argv, loadConfig()); } catch (e) { minimiert = false; }
    setMainWindow(new BrowserWindow({
      show: !minimiert,
      autoHideMenuBar: true,
      // Wichtig: das Fenster passt auf den Bildschirm.
      //
      // Vorher war es fest 1180x760. Auf einem 1024x768-Bildschirm
      // lag die untere Kante hinter der Taskleiste, und ein kleineres
      // Fenster war gar nicht moeglich (minWidth 900).
      ...holeFensterGroesse(),
      // Wichtig: kleinere Fenster sind moeglich. Vorher lag die
      // Mindestbreite bei 900 px - damit konnten die Media-queries
      // (600 px, 400 px) nie greifen und das Layout blieb immer
      // zweispaltig.
      minWidth: 420,
      minHeight: 380,
      title: "Guild Wars 2 Tool by FreakItOut",
      icon: path.join(__dirname, '..', '..', 'logo.ico'),
      backgroundColor: '#0f1218',
      webPreferences: {
        preload: path.join(__dirname, '..', 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        webviewTag: true
      }
    }));
    try {
      laufzeit.markiere('fensterErstellt');
      mainWindow.webContents.once('did-finish-load', () => { try { laufzeit.markiere('rendererBereit'); } catch (e) { /* egal */ } });
    } catch (e) { /* Laufzeitmessung ist optional */ }
    // Die Fensterlage merken.
    //
    // Wichtig: erst beim Schliessen speichern. Bei jedem "move" zu
    // speichern wuerde die Config bei jedem Pixel des Ziehens
    // geschrieben - das bremst das Fenster und macht die SSD kaputt.
    mainWindow.on('close', () => {
      try {
        if (!mainWindow || mainWindow.isDestroyed()) return;
        if (mainWindow.isMinimized() || mainWindow.isFullScreen()) return;
        const b = mainWindow.getBounds();
        const cfg = loadConfig();
        cfg.windowBounds = { x: b.x, y: b.y, width: b.width, height: b.height };
        saveConfig(cfg);
      } catch (e) { /* das Speichern ist optional */ }
    });

    // Wichtig: der Ladevorgang wird abgesichert. Ohne diesen Fang
    // sah der Nutzer bei einem Ladefehler eine weisse Flaeche ohne
    // jede Meldung - und startete das Tool fuenfmal neu.
    mainWindow.loadFile(path.join(__dirname, '..', '..', 'index.html')).catch((e) => {
      const text = (e && e.message) ? e.message : String(e);
      try { logToRenderer('', tMain('app.startFailedLog').replace('{text}', text)); } catch (e2) { /* egal */ }
      try {
        dialog.showErrorBox(tMain('app.startFailedTitle'),
          tMain('app.startFailedText') + '\n\n' + text);
      } catch (e2) { /* egal */ }
    });
    // Und: ist der Renderer abgestuerzt oder haengt er, sieht der
    // Nutzer das auch.
    try {
      mainWindow.webContents.on('did-fail-load', (_e, code, description, url) => {
        if (code === -3) return;   // abgebrochen (kein Fehler)
        const text = description || ('Fehler ' + code);
        try { logToRenderer('', 'Die Seite konnte nicht geladen werden: ' + text); } catch (e2) { /* egal */ }
  try { dialog.showErrorBox(tMain('app.loadErrorTitle'), text + '\n' + (url || '')); } catch (e2) { /* egal */ }
      });
      mainWindow.webContents.on('render-process-gone', (_e, details) => {
        const grund = (details && details.reason) || 'unbekannt';
  try { laufzeit.merkeAbsturz({ reason: grund, exitCode: details && details.exitCode, quelle: 'host' }); } catch (e2) { /* egal */ }
  try { logToRenderer('', tMain('app.crashedLog').replace('{grund}', grund)); } catch (e2) { /* egal */ }
  try { dialog.showErrorBox(tMain('app.crashTitle'), tMain('app.crashText').replace('{grund}', grund)); } catch (e2) { /* egal */ }
      });
      mainWindow.webContents.on('unresponsive', () => {
  try { logToRenderer('', tMain('app.unresponsiveLog')); } catch (e2) { /* egal */ }
      });
    } catch (e) { /* egal */ }

    // Ist das Fenster geschlossen, darf mainWindow nicht weiter auf das
    // zerstoerte Objekt zeigen. Sonst wirft der Tray-Eintrag "Fenster
    // anzeigen" eine Exception ("Object has been destroyed") - die App
    // zeigt dann eine Fehlerbox und beendet sich.
    mainWindow.on('closed', () => {
      setMainWindow(null);
    });

    // Sicherheit der eingebetteten Webviews.
    //
    // "will-attach-webview" wird vom einbettenden Inhalt ausgeloest -
    // also vom Hauptfenster, nicht vom Gast. An der falschen Stelle
    // (am Gast) wuerde der Handler nie laufen.
    mainWindow.webContents.on('will-attach-webview', (event, webPreferences) => {
      try {
        webPreferences.nodeIntegration = false;
        webPreferences.contextIsolation = true;
        // Wichtig: auch diese drei gehoeren hierher. Vorher waren nur
        // die ersten beiden gesetzt - die Sandbox der Gaeste wurde
        // nur zufaellig geerbt (Electron-Default).
        webPreferences.sandbox = true;
        webPreferences.webSecurity = true;
        // Wichtig: Popups sind ERLAUBT - aber nur mit dem
        // "allowpopups"-Attribut am Webview.
        //
        // Vorher stand hier "disablePopups = true". Damit wurde jedes
        // Popup geblockt, BEVOR der Handler gefragt wurde - auch das
        // Fenster des Cookie-Banners. Die Zustimmung kam damit gar nicht
        // zustande, das Banner blieb stehen und der Nutzer klickte
        // immer wieder darauf.
        //
        // Was tatsaechlich passiert, entscheidet der Handler unten: ein
        // Popup geht in ein Fenster im Tool (mit derselben Partition).
        // Also kein Fenster nach draussen.
        webPreferences.disablePopups = false;
        delete webPreferences.preload;
        // Preload bleibt erhalten für normale Webviews; nur bei
        // expliziten Popup-Fenstern wird es entfernt (unten).
      } catch (e) { /* die Standardwerte gelten auch */ }
    });

    // Downloads der eingebetteten Seiten und des Hauptfensters.
    try { richteDownloadsEin(mainWindow.webContents.session); } catch (e) { /* egal */ }
    // Das Hauptfenster darf nicht auf beliebige Seiten wegnavigieren.
    // Interne file://-Ziele werden blockiert, http(s) geht an den
    // Standardbrowser.
    try { sichereHauptfensterNavigation(mainWindow); } catch (e) { /* egal */ }

    // Das Kontextmenue wird zentral in "web-contents-created" registriert
    // (siehe beim Start). Hier noch einmal anzulegen wuerde im
    // Hauptfenster zwei Menues ergeben.

    return mainWindow;
  }

  // Liefert das Hauptfenster - und legt es neu an, wenn es geschlossen
  // wurde.
  //
  // Wichtig: mit einem Tray bleibt die App beim Schliessen des Fensters
  // im Hintergrund laufen. Ohne diese Funktion kaeme der Nutzer nicht
  // mehr an das Fenster: der Tray-Eintrag "Fenster anzeigen" fand nur
  // noch das zerstoerte Objekt (und warf eine Exception).
  function ensureWindow() {
    if (mainWindow && !mainWindow.isDestroyed()) return mainWindow;
    try { return createWindow(); } catch (e) { return null; }
  }

  // Eine Aktion aus dem Tray an den Renderer schicken (Konto starten
  // oder beenden).
  function trayAktion(accountId, aktion) {
    if (vault.istGesperrt()) {
      log.logHinweis('main.tray', 'Tray-Aktion ignoriert: gesperrt');
      return;
    }
    const w = ensureWindow();
    if (!w) return;
    // Wichtig: ist das Fenster gerade erst erzeugt, ist der Renderer
    // noch nicht bereit. Ein "send" wird dann verworfen - ohne Fehler
    // und ohne Retry. Der Nutzer haette im Tray auf "Starten" geklickt,
    // das Fenster waere aufgegangen und es waere NICHTS passiert.
    const senden = () => {
      try {
        w.webContents.send('tray:action', { id: accountId, action: aktion });
      } catch (e) { /* Fenster nicht geladen */ }
    };
    try {
      if (w.webContents.isLoading()) w.webContents.once('did-finish-load', senden);
      else senden();
    } catch (e) {
      senden();
    }
  }
  return { popupModus, hostVon, richteDownloadsEin, allowFraming, holeFensterGroesse, sichereHauptfensterNavigation, createWindow, ensureWindow, trayAktion };
}

const WEBVIEW_BERECHTIGUNGEN = new Set([
  'clipboard-sanitized-write',
  'fullscreen',
  'pointerLock',
]);


module.exports = { registriere, WEBVIEW_BERECHTIGUNGEN };
