try {
const { app, BrowserWindow, ipcMain, dialog, shell, session, Menu, MenuItem } = require('electron');

// Dunkelmodus fuer die eingebetteten Webseiten.
//
// Die Umsetzung liegt in electron/dunkelmodus.js - sie wird an zwei
// Stellen gebraucht (hier beim Nachladen einer Seite und im Renderer
// fuer den Knopf in der Werkzeugleiste). Vorher gab es zwei
// Implementierungen mit zwei verschiedenen CSS-Varianten, und das
// Ausschalten fehlte im Hauptprozess ganz.
const dunkel = require('./dunkelmodus');

// Zentrales Protokoll fuer den Hauptprozess.
//
// Wichtig: vorher gab es ueber 200 leere catch-Bloecke. Ein echter
// Fehler wurde dort still ignoriert. Das Modul schreibt jetzt in
// dieselbe Datei wie die Renderer-Fehler ("rendererfehler.log"),
// damit alles an einem Ort liegt.
const log = require('./logging');
const laufzeit = require('./laufzeit');
const update = require('./update');
const system = require('./system');

// Beim Aufbau der Seite ggf. den Dunkelmodus einschleusen
//
// Wichtig: das passiert an ZWEI Stellen. Nur "did-finish-load" war zu
// spaet: bei langsamen Seiten (viele Bilder, Werbung) ist das erst
// Sekunden nach dem Aufbau - so lange stand die Seite sichtbar im
// hellen Modus, und man musste von Hand umschalten. "dom-ready" kommt,
// sobald das DOM steht; "did-finish-load" wiederholt es fuer Seiten,
// die ihren Kopf (head) nachtraeglich ersetzen.
function injectDarkMode(contents) {
  try {
    const wc = contents;
    const anwenden = async () => {
      let want = false;
      try {
        const cfg = loadConfig();
        want = !!cfg.darkWebsites;
      }  catch (e) { log.trotz(e, 'main.dunkelmodus'); }
      if (!want) return;
      const ok = await dunkel.schalte(wc, true);
      if (!ok) {
        // Der Fehler darf nicht still bleiben - sonst merkt der
        // Nutzer nicht, warum die Seite weiss bleibt.
        try { logToRenderer('', 'Dunkelmodus: ' + tMain('err.unknown')); }  catch (e2) { log.trotz(e2, 'main.dunkelmodus'); }
      }
    };
    wc.on('dom-ready', anwenden);
    wc.on('did-finish-load', anwenden);
  }  catch (e) { log.trotz(e, 'main.dunkelmodus'); }
}

const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const gw2log = require('./gw2log');
const gw2window = require('./gw2window');
const gw2auto = require('./gw2auto');
// Ausgelagerte Teile
const cfgMod = require('./config');
const {
  exeDir, preferredDataDir, dataDirPath, configPath,
  loadConfig, saveConfig, inQuietHours,
  encryptText, decryptText, textLesbar,
  gw2LocalDir, profileDirPath, migrateProfiles, merkeAltenUserData,
  uebernehmKonten, sichereBlishProfil, sichereBeimBeenden, listeSicherungen,
} = cfgMod;
const { tMain, ladeMainSprache } = require('./i18n');
const { createTray, hatTray, frischeGw2Pids, trayKonten } = require('./tray');
const gw2proc = require('./processes');
const { registerIpc, aktiverReiter } = require('./ipc');
const { registerLaunch } = require('./launch');
const { webviewKuerzelWeiterleiten, webviewNavigationBremsen, gleicheDomain } = require('./webview');
const { pruefeDatenSperre, loeseDatenSperre, registriereBeenden } = require('./quit');
const evplan = require('./evplan');
const { neueId } = require('../js/gemeinsam.js');



// WebRTC und QUIC deaktivieren, um Windows-Firewall-Abfragen bei einigen
// Webseiten zu vermeiden. WebRTC nutzt UDP und kann eingehende Verbindungen
// ausloesen, was Windows Firewall als neue Anwendung erkennt.
app.commandLine.appendSwitch('disable-features', 'WebRTC,WebRtcHideLocalIpsWithMdns');
app.commandLine.appendSwitch('disable-quic');

// Windows: eigene AppUserModelID setzen.
//
// Wichtig: ohne diese ID gruppiert Windows das Fenster unter einer
// Standard-Identitaet. Taskleiste, Sprungliste und Benachrichtigungen
// zeigen dann nicht zuverlaessig das eigene Icon. Der Wert MUSS mit
// build.appId in package.json uebereinstimmen.
if (process.platform === 'win32') {
  app.setAppUserModelId('com.freakitout.gw2launcher');
}


let mainWindow = null;
let appTray = null;
const launches = new Map();


// Laeuft GW2? Wird aus den vom Tool verfolgten Instanzen ermittelt -
// ohne Prozessstart.
//
// Wichtig: ein fremd gestartetes GW2 wird hier NICHT erkannt. Dafuer
// gibt es die Pruefung in launch.js (die laeuftFremd heisst).


// ============================================================
// Die Module aus electron/main/
// ============================================================
// Wichtig: Die Helfer kommen ueber ctx. So muessen sich die
// Module nicht untereinander importieren.
const _sitzung = require('./main/sitzung').registriere({
  launches,
});
const beendeBlishHUD = _sitzung.beendeBlishHUD;


const _meldungen = require('./main/meldungen').registriere({
  mainWindow: () => mainWindow,
  holeFenster: () => ensureWindow(),
  launches,
});
const zeigeDesktopMeldung = _meldungen.zeigeDesktopMeldung;
const benachrichtigeAbsturz = _meldungen.benachrichtigeAbsturz;
const isGw2Running = _meldungen.isGw2Running;
const getLaunchPid = _meldungen.getLaunchPid;
const processAlive = _meldungen.processAlive;
const nowIso = _meldungen.nowIso;
const logToRenderer = _meldungen.logToRenderer;
const meldeGlobalenFehler = _meldungen.meldeGlobalenFehler;
const appendLogFile = _meldungen.appendLogFile;
const raeumeProtokolle = _meldungen.raeumeProtokolle;
const statusToRenderer = _meldungen.statusToRenderer;
const setupGameWindow = _meldungen.setupGameWindow;


const _fenster = require('./main/fenster').registriere({
  mainWindow: () => mainWindow,
  appTray: () => appTray,
  setAppTray: (t) => { appTray = t; },
  setMainWindow: (w) => { mainWindow = w; },
  launches,
  logToRenderer,
});
const { WEBVIEW_BERECHTIGUNGEN } = require('./main/fenster');
const popupModus = _fenster.popupModus;
const hostVon = _fenster.hostVon;
const richteDownloadsEin = _fenster.richteDownloadsEin;
const allowFraming = _fenster.allowFraming;
const holeFensterGroesse = _fenster.holeFensterGroesse;
const sichereHauptfensterNavigation = _fenster.sichereHauptfensterNavigation;
const createWindow = _fenster.createWindow;
const ensureWindow = _fenster.ensureWindow;
const trayAktion = _fenster.trayAktion;

// Die Befehlspalette als eigenes Fenster.
//
// Wichtig: Sie war vorher ein Overlay im Hauptfenster. Dort hat der
// "Schliessen"-Knopf nicht zuverlaessig gewirkt - auf manchen
// Rechnern kam der Klick nicht an.
//
// Als eigenes Fenster gibt es das Problem nicht mehr.
const _palette = require('./main/palette').registriere({
  // Wichtig: Das Hauptfenster rechnet die Treffer aus - es kennt den
  // Zustand (config, WEB_TABS, die Sprache).
  hostFenster: () => mainWindow,
  paletteSuchen: (text) => {
    const w = mainWindow;
    if (!w || w.isDestroyed()) return;
    // Wichtig: "palette:berechne" geht in die Gegenrichtung
    // (Prozess -> Host). "palette:frage" ist der Weg vom
    // Palette-Fenster zum Prozess.
    try { w.webContents.send('palette:berechne', text); } catch (e) { log.trotz(e, 'main.paletteSuchen'); }
  },
  paletteWahl: (id) => {
    const w = mainWindow;
    if (!w || w.isDestroyed()) return;
    try { w.webContents.send('palette:wahl', id); } catch (e) { log.trotz(e, 'main.paletteWahl'); }
  },
});

// Der Event-Timer als kleines, immer sichtbares Fenster.
const _mini = require('./main/mini').registriere({
  hostFenster: () => mainWindow,
});


// Standard-Menueleiste (File, Edit, View, Window, Help) ausblenden
Menu.setApplicationMenu(null);

// ============================================================
// Nur eine Instanz
// ============================================================
// Ohne diese Sperre laesst sich das Tool mehrfach starten. Jede
// Instanz hat einen eigenen Zustand: Zwei Instanzen koennen
// gleichzeitig GW2 starten, sich gegenseitig das Local.dat
// ueberschreiben - und beim Beenden wird das Local.dat als Profil
// gesichert. Die zweite Instanz schreibt dabei das Profil der
// ersten kaputt.
//
// Deshalb startet ein zweiter Aufruf nur das laufende Fenster
// nach vorne, statt eine eigene Instanz zu erzeugen.
// Der userData-Ordner wird auf den Datenordner neben der EXE gelegt.
//
// Wichtig: sonst liegen die Daten an zwei Orten. Im %APPDATA% stehen
// der localStorage des Renderers (die Erledigt-Haekchen, die
// Zwischenablage-History, die Theme-Wahl, die Sprache) und die
// Webview-Partitionen (die Cookies und Caches der Webseiten).
// Kopiert der Nutzer den portablen Ordner auf einen neuen Rechner,
// ist die Haelfte weg.
//
// Das muss VOR der Einzelsperre passieren - die Sperre haengt am
// userData-Ordner.
try {
  const datenOrdner = dataDirPath();
  fs.mkdirSync(datenOrdner, { recursive: true });
  // Wichtig: den alten userData-Ordner merken, BEVOR er umgesetzt wird.
  // Nach dem setPath zeigt app.getPath('userData') auf den neuen
  // Ordner - die Migration der Config aus dem alten Ordner waere
  // dann ein Kopieren auf sich selbst und der Nutzer haette nach
  // dem Update eine leere Kontoliste.
  try { merkeAltenUserData(app.getPath('userData')); }  catch (e) { log.trotz(e, 'main.migration'); }
  app.setPath('userData', datenOrdner);
} catch (e) { /* dann gilt der normale userData-Ordner */ }

const einzigeInstanz = app.requestSingleInstanceLock();
if (!einzigeInstanz) {
  app.quit();
} else {
  app.on('second-instance', (_e, commandLine) => {
    try {
      // Aufruf mit --start-konto auch an die laufende Instanz weitergeben.
      try { system.starteKontoAusArgumenten(commandLine || []); } catch (e) { log.trotz(e, 'main.system'); }
      // Wichtig: das Fenster kann zu sein. Der Nutzer hat es
      // geschlossen, die App laeuft im Tray weiter. Dann MUSS es
      // neu erzeugt werden - sonst passiert beim zweiten Start gar
      // nichts und der Nutzer denkt, die EXE waere kaputt.
      const w = ensureWindow();
      if (!w) return;
      if (w.isMinimized()) w.restore();
      w.show();
      w.focus();
      // Wichtig: unter Windows holen show() und focus() das Fenster
      // oft nicht wirklich nach vorne - der Prozess hat keinen
      // Eingabefokus. Der Trick mit "immer im Vordergrund" fuer
      // kurze Zeit holt es wirklich nach vorn.
      try { w.moveTop(); }  catch (e) { log.trotz(e, 'main.tray'); }
      try {
        w.setAlwaysOnTop(true);
        setTimeout(() => { try { if (!w.isDestroyed()) w.setAlwaysOnTop(false); }  catch (e) { log.trotz(e, 'main.tray'); } }, 900);
      }  catch (e) { log.trotz(e, 'main.tray'); }
      logToRenderer('', tMain('app.secondInstance'));
    }  catch (e) { log.trotz(e, 'main.tray'); }
  });
}

if (einzigeInstanz) app.whenReady().then(() => { try { laufzeit.markiere('appReady'); } catch (e) { /* egal */ }
  // Die Sprache aus der Config laden. Vorher stand hier fest "de" -
  // alle Meldungen des Hauptprozesses waren damit deutsch, auch wenn
  // der Nutzer Englisch gewaehlt hatte.
  try {
    const cfgLang = loadConfig();
    ladeMainSprache(cfgLang.lang || 'de');
  } catch (e) {
    ladeMainSprache('de');
  }
  // Alte Protokolldateien wegraeumen (es entsteht pro Tag eine).
  raeumeProtokolle();
  // Der Wächter fuer die Welt-Bosse laeuft im Hauptprozess.
  //
  // Wichtig: er darf NICHT im Renderer laufen. Die Timer des
  // Renderers sterben, sobald das Fenster geschlossen wird - und
  // "Tool zu, GW2 spielen, im Tray lassen" ist der Normalfall. Ohne
  // den Wächter im Hauptprozess kommt dann gar keine Meldung mehr.
  evplan.startWächter({
    loadConfig, saveConfig,
    logToRenderer,
    getWindow: () => ensureWindow(),
    // Wichtig: die Desktop-Meldung entfaellt nur, wenn der
    // Eventtimer-REITER sichtbar ist. Vorher genuegte es, dass das
    // Tool-Fenster in irgendeinem Reiter im Vordergrund war - der
    // Nutzer verpasste den Spawn, weil er kurz die Konten ansah.
    eventsTabVisible: () => {
      try {
        if (aktiverReiter() !== 'events') return false;
        const w = mainWindow;
        return !!(w && !w.isDestroyed() && w.isVisible() && w.isFocused());
      } catch (e) { return false; }
    },
    // Die Sprache und die Toneinstellung werden bei jedem Gespraech
    // gelesen - der Nutzer kann sie ja aendern.
    sprache: () => {
      try { return (loadConfig().lang || 'de') === 'en' ? 'en' : 'de'; } catch (e) { return 'de'; }
    },
    notifySound: () => {
      try { return loadConfig().notifySound !== false; } catch (e) { return true; }
    },
    // Wichtig: der Waelter fuer die Welt-Bosse muss den Schalter
    // "Desktop-Benachrichtigungen anzeigen" kennen. Er lag vorher nur
    // im localStorage des Renderers - der Hauptprozess kannte ihn
    // nicht und meldete deshalb trotzdem (mit Ton).
    notifyEnabled: () => {
      try { return loadConfig().notifyEnabled !== false; } catch (e) { return true; }
    },
    quietHours: () => {
      try { return inQuietHours(loadConfig()); } catch (e) { return false; }
    },
    // Meldungen zusaetzlich in Discord (falls eingeschaltet).
    discord: (text) => {
      try { require('./discord').sendeWennAktiv(text); } catch (e) { /* egal */ }
    },
  });
  // Der Plan wird NICHT beim Start geholt - die DNS-Aufloesung
  // koennte den Start um mehrere Sekunden verzögern. Der Wächter
  // holt ihn bei Bedarf im Hintergrund.
  // Die Sperre fuer diesen Datenordner setzen. Ist er schon belegt,
  // laeuft das Tool bereits mit diesem Ordner - dann gibt es eine
  // klare Meldung statt der Verwirrung, die zwei Kopien ausloesen.
  const sperre = pruefeDatenSperre(dataDirPath());
  if (!sperre.ok) {
    try {
      dialog.showMessageBoxSync({
        type: 'warning',
        buttons: [tMain('app.ok')],
        title: tMain('app.alreadyRunningTitle'),
        message: tMain('app.alreadyRunning'),
        detail: tMain('app.alreadyRunningDetail'),
      });
    } catch (e) { /* kein Fenster - dann einfach beenden */ }
    app.quit();
    return;
  }
  app.on('will-quit', () => loeseDatenSperre(dataDirPath()));
  // Beim Beenden die Konfiguration sichern.
  //
  // Wichtig: Ohne diese Sicherung ist die Config nach einem
  // Absturz waehrend des Schreibens weg - der Nutzer verliert
  // seine Konto-Einstellungen. Die Sicherung wird rotiert, es
  // entstehen also hoechstens drei Dateien.
  app.on('will-quit', () => {
    try {
      const r = sichereBeimBeenden();
      if (!r.ok) log.logHinweis('main.beenden', 'Config-Sicherung nicht moeglich: ' + (r.fehler || r.grund || '?'));
    } catch (e) { log.trotz(e, 'main.beenden'); }
    try { system.meldeHotkeysAb(); } catch (e) { log.trotz(e, 'main.beenden'); }
    try { launchSteuerung.alleRetriesAbbrechen(); } catch (e) { log.trotz(e, 'main.beenden'); }
    try { require('./backup').stoppeZeitplan(); require('./zeitplan').stoppeZeitplan(); } catch (e) { log.trotz(e, 'main.beenden'); }
  });
  // Beim Beenden nachfragen, wenn GW2 noch laeuft.
  registriereBeenden({
    launches, loadConfig, saveConfig, dialog, app, logToRenderer,
    // Wichtig: der Datenordner fuer das Cache-Aufraeumen.
    datenOrdner: dataDirPath(),
    // Wichtig: ohne diesen Weg bleiben die Blish-HUDs als
    // Waisenprozesse zurueck. Sie sind dann beim naechsten Start
    // noch da und schreiben ihr altes Profil zurueck.
    beendeVerwaisteBlishHuds,
  });
  // Profile aus dem alten Ablageort ins Archiv neben der EXE holen
  // Konten aus dem alten userData-Ordner uebernehmen, falls neben der
  // EXE eine Config ohne Konten liegt.
  try {
    const uebernommen = uebernehmKonten();
    if (uebernommen > 0) {
      log.logHinweis('main.migration', 'Konten aus dem alten Ordner uebernommen: ' + uebernommen);
    }
  } catch (e) { log.trotz(e, 'main.migration'); }
  // Wichtig: die vergebenen Profilnamen werden auch gespeichert.
  // Vorher wurde die Config nur in der Hand geaendert (loadConfig
  // liefert eine Kopie) - der Name war bei jedem Start wieder leer
  // und die Karte zeigte "Kein Profil", obwohl die Datei da war.
  try {
    const cfgMig = loadConfig();
    const geaendert = migrateProfiles(cfgMig, (id, msg) => logToRenderer(id, msg));
    if (geaendert) saveConfig(cfgMig);
  }  catch (e) { log.trotz(e, 'main.start'); }
  // Die automatische Sicherung.
  //
  // Wichtig: einmal am Tag wird der aktuelle Stand gesichert. Ohne
  // das konnte ein Absturz oder einVersehen den letzten Stand
  // kosten - und die Sicherung von Hand anzulegen denkt man im
  // Ernstfall nicht.
  //
  // Wichtig: nur die kleinen Dateien. Die Profile sind je rund
  // 60 MB - taeglich waeren das nach einem Jahr 20 GB.
  try {
    const backup = require('./backup');
    backup.raeumeTempAuf();
    let backCfg = {};
    try { backCfg = loadConfig(); } catch (e) { backCfg = {}; }
    if (!backCfg.backupScheduleEnabled) {
      backup.automatischeSicherung().then(r => {
        if (r && r.ok && !r.uebersprungen) logToRenderer('', 'Automatische Sicherung angelegt: ' + path.basename(r.ordner));
      }).catch(() => { /* die Sicherung darf den Start nie verhindern */ });
    }
    backup.starteZeitplan(); backup.planeStartPruefung();
    try { require('./gw2patch').planeStartPruefung({ loadConfig, saveConfig, log }); require('./zeitplan').starteZeitplan({ loadConfig, saveConfig, starteKonto: (id) => launchSteuerung.startKonto(id), istLaeuft: (id) => { const l = launches.get(id); return !!(l && l.gw2 && !l.gw2.killed); }, istGesperrt: () => require('./vault').istGesperrt() }); } catch (e) { log.trotz(e, 'main.start'); }
  } catch (e) { /* die Sicherung darf den Start nie verhindern */ }

  // Den Cache des eingebetteten Browsers aufraeumen.
  //
  // Wichtig: bisher passierte das nur beim Beenden. Ein Tool, das
  // tagelang laeuft, sammelt den Cache aber ungenutzt an - und
  // er liegt im portablen Ordner.
  try {
    const { raeumeCache } = require('./quit');
    raeumeCache(dataDirPath());
  } catch (e) { /* egal */ }

  // Die ArenaNet.log kuerzen.
  //
  // Wichtig: GW2 haengt bei jedem Absturz einen vollstaendigen
  // Crash-Block an (20-40 KB). Ohne Kuerzung wird die Datei ueber die
  // Jahre mehrere hundert MB gross - auf der Systemplatte, also nicht
  // auffaellig. Ausserdem wird sie synchron gelesen (bis 2 MB); das
  // blockiert den Hauptprozess.
  try {
    if (gw2log && typeof gw2log.kuerzeLog === 'function') gw2log.kuerzeLog();
  } catch (e) { /* egal */ }
  // Das Blish-HUD-Profil sichern. Blish schreibt seine Einstellungen
  // beim Beenden neu - ohne eine Sicherung ist die Datei weg, wenn sie
  // dabei kaputtgeht. Die Kopie enthaelt den Stand der letzten
  // Sitzung.
  try {
    const cfgStart = loadConfig();
    if (cfgStart.launchBlish && cfgStart.blishExe) sichereBlishProfil(cfgStart.blishExe);
  }  catch (e) { log.trotz(e, 'main.webview'); }
  allowFraming(session.defaultSession);
  // Webviews laufen in Gast-Views mit eigener Session -> dort ebenfalls die Header entfernen
  app.on('web-contents-created', (_e, contents) => {
    if (contents.getType() === 'webview') {
      allowFraming(contents);
      injectDarkMode(contents);
      // Ein abgestuerzter Gastprozess soll im Protokoll stehen - auch
      // wenn der Renderer das Ereignis nicht mehr melden kann.
      try {
        contents.on('render-process-gone', (_e, details) => {
          const grund = (details && details.reason) || '?';
          try { laufzeit.merkeAbsturz({ reason: grund, exitCode: details && details.exitCode, quelle: 'webview' }); } catch (e) { /* egal */ }
          try { logToRenderer('', tMain('web.crashedLog').replace('{grund}', grund)); }  catch (e) { log.trotz(e, 'main.webview'); }
        });
      }  catch (e) { log.trotz(e, 'main.webview'); }
      // Berechtigungen der eingebetteten Seiten.
      //
      // Vorher wurde JEDE Anfrage verweigert - auch das Schreiben in
      // die Zwischenablage. Damit funktionierten "Kopieren"-Knoepfe
      // auf einigen Seiten nicht. Jetzt gilt eine kurze Allowlist:
      // nur unbedenkliche Berechtigungen, alles andere bleibt zu
      // (Kamera, Mikrofon, Standort, Benachrichtigungen, MIDI).
      try {
        if (contents.session) {
          const erlaubt = (permission) => WEBVIEW_BERECHTIGUNGEN.has(String(permission));
          contents.session.setPermissionRequestHandler((_wc, permission, callback) => {
            callback(erlaubt(permission));
          });
          if (typeof contents.session.setPermissionCheckHandler === 'function') {
            contents.session.setPermissionCheckHandler((_wc, permission) => erlaubt(permission));
          }
        }
      }  catch (e) { log.trotz(e, 'main.webviewSicherheit'); }
      // Downloads laufen in der Session der Webview - dort muss der
      // Handler ebenfalls haengen, sonst landet die Datei im
      // Standard-Download-Ordner.
      try { richteDownloadsEin(contents.session); require('./tracker').registriereTrackerSchutz(contents.session, { loadConfig, log }); }  catch (e) { log.trotz(e, 'main.webviewSicherheit'); }
      // Tastenkuerzel aus den Web-Reitern an den Renderer weiterreichen.
      //
      // Wichtig: Electron dokumentiert zum <webview>: "You can not add
      // keyboard, mouse, and scroll event listeners to webview".
      // Tastendruecke in einer eingebetteten Seite landen also NIE im
      // Host-Dokument - 11 von 13 Reitern sind Webviews. Ohne diese
      // Weiterleitung waeren dort alle Kuerzel tot.
      try { webviewKuerzelWeiterleiten(contents, () => mainWindow); }  catch (e) { log.trotz(e, 'main.webviewSicherheit'); }
      // Und: die Webview bleibt auf ihrer Seite.
    try {
      // Wichtig: der Kontext bringt das Oeffnen im Tool mit. Die
      // Bremse selbst kennt das Hauptfenster nicht.
      webviewNavigationBremsen(contents, {
        // Wichtig: die geblockte Seite wird gemeldet. Sonst weiss
        // der Nutzer nicht, warum sich beim Klick auf einen Link
        // nichts getan hat.
        blockiereNavigation: (url) => {
          logToRenderer('', tMain('web.blocked').replace('{url}', url));
        },
      });
    }  catch (e) { log.trotz(e, 'main.browserKuerzel'); }
    }

    // Kontextmenue mit Ausschneiden, Kopieren, Einfuegen, Alles markieren
    //
    // Wichtig: nur fuer die Fenster des Hauptprozesses. Das
    // Hauptfenster hat seinen eigenen Handler (in createWindow) -
    // ohne diese Einschraenkung bekam man dort zwei Menues.
    // Die Webviews (Gast-Seiten) sollen gar kein Menue bekommen.
    if (contents.getType() === 'webview') return;
    contents.on('context-menu', (_event, params) => {
      const menu = new Menu();
      if (params.isEditable) {
        menu.append(new MenuItem({ label: tMain('menu.cut'), role: 'cut', enabled: params.selectionText.length > 0 }));
        menu.append(new MenuItem({ label: tMain('menu.copy'), role: 'copy', enabled: params.selectionText.length > 0 }));
        menu.append(new MenuItem({ label: tMain('menu.paste'), role: 'paste' }));
        menu.append(new MenuItem({ type: 'separator' }));
      } else if (params.selectionText && params.selectionText.length > 0) {
        menu.append(new MenuItem({ label: tMain('menu.copy'), role: 'copy' }));
        menu.append(new MenuItem({ type: 'separator' }));
      }
      menu.append(new MenuItem({ label: tMain('menu.selectAll'), role: 'selectAll' }));
      if (menu.items.length > 0) menu.popup();
    });
  });
  createWindow();
  // Update-Aufraeumen und Rollback-Marker nach 15 s stabilem Lauf entfernen.
  try {
    update.raeumeAlteUpdateDateienAuf();
    setTimeout(() => { try { update.bestaetigeUpdateStart(); } catch (e) { log.trotz(e, 'main.updateStart'); } }, 15000);
  } catch (e) { log.trotz(e, 'main.updateStart'); }

  // Preisalarme im Hintergrund pruefen (alle 10 Minuten).
  // Wichtig: im Hauptprozess - im Renderer waeren sie beim Schliessen
  // des Fensters weg.
  try { require('./alerts').startePruefung(); } catch (e) { /* egal */ }

  // System Tray erstellen
  // ensureWindow() legt das Fenster neu an, falls es geschlossen
  // wurde - sonst waere der Tray-Eintrag "Fenster anzeigen" tot.
  //
  // Das Menue kennt die Konten: ist das Fenster zu, kommt der
  // Nutzer sonst nicht mehr an seine Konten.
  appTray = createTray(() => ensureWindow(), () => {
    // Im Hintergrund nachfragen - die Antwort kommt erst beim
    // naechsten Aufbau des Menues. So wird die Prozessliste nur
    // einmal geholt und fuer alle Konten benutzt.
    frischeGw2Pids();
    return {
      // Wichtig: trayKonten braucht den Kontext (loadConfig und
      // launches). Ohne ihn war ctx.loadConfig() ein TypeError - der
      // Fehler wurde verschluckt und das Tray zeigte NIE ein Konto.
      // Bei geschlossenem Fenster konnte der Nutzer damit weder
      // starten noch stoppen.
      konten: trayKonten({ loadConfig, launches }),
      start: (id) => { trayAktion(id, 'start'); },
      stop: (id) => { trayAktion(id, 'stop'); },
    };
  }, { loadConfig, saveConfig, dataDirPath, launches }) || appTray;

  // Autostart, Jump List, globale Hotkeys und --start-konto anwenden.
  try {
    system.initialisiere({
      loadConfig,
      trayAktion,
      kontoUmschalten: (id) => {
        const konten = trayKonten({ loadConfig, launches });
        const k = konten.find(x => x.id === id);
        trayAktion(id, (k && k.running) ? 'stop' : 'start');
      },
    });
    system.starteKontoAusArgumenten(process.argv);
  } catch (e) { log.trotz(e, 'main.system'); }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}).catch((e) => {
  // Vor dem Fehlerdialog: bei einem fehlgeschlagenen Update die alte
  // EXE (.bak) zurueckkopieren und neu starten.
  try { if (update.beimStartFehlgeschlagen()) return; } catch (e2) { /* egal */ }
  // Ohne diesen Fang laeuft der Rest des Starts nicht mehr - die App
  // gaebe dann ein Fenster ohne Inhalt und ohne Meldung.
  console.error('Start fehlgeschlagen:', e);
  // Wichtig: der Fehler muss fuer den Nutzer sichtbar sein. In
  // einer gepackten App landet console.error in einem Fenster, das
  // niemand oeffnet - die App blinkte kurz und war weg, ohne
  // Fehlerbox und ohne Logeintrag.
  try {
    const text = (e && e.stack) ? e.stack : ((e && e.message) ? e.message : String(e));
    dialog.showErrorBox(tMain('app.startFailedTitle'), text);
  } catch (e2) { /* egal */ }
  try { appendLogFile('', 'Start fehlgeschlagen: ' + ((e && e.message) ? e.message : e)); } catch (e2) { /* egal */ }
  try { app.quit(); } catch (e2) { /* schon beendet */ }
});

// Beim Beenden der App laufende Blish-HUD-Instanzen beenden - aber
// nur die, deren GW2-Instanz nicht mehr lebt. Sonst wuerde einem noch
// laufenden GW2 sein Overlay weggenommen.
//
// Wichtig: Blish HUD wird bewusst NICHT detached gestartet, damit es
// beim Beenden der App ein SIGTERM bekommt und sein Profil speichern kann.
// GW2. Endet GW2, wird Blish im exit-Handler mit beendet. Bleibt
// beides uebrig, ist beides weg - kein Waisenprozess.
function beendeVerwaisteBlishHuds() {
  for (const l of launches.values()) {
    if (!l.blish || l.blish.killed) continue;
    const gw2Laeuft = l.gw2 && l.gw2.exitCode === null && l.gw2.signalCode === null;
    if (gw2Laeuft) continue;      // GW2 laeuft noch - Overlay bleibt
    beendeBlishHUD(l.blish);
  }
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && !hatTray()) app.quit();
});

// Icon für alle Fenster/Popups setzen
app.on('browser-window-created', (_, win) => {
  if (win && win.setIcon) win.setIcon(path.join(__dirname, '..', 'logo.ico'));
});

// Sprache fuer den Hauptprozess melden, wenn der Renderer wechselt
ipcMain.handle('i18n:setLang', (_, lang) => { ladeMainSprache(lang); return true; });

  // Die einfachen IPC-Handler liegen in ipc.js. Sie brauchen Zugriff auf
  // some Funktionen des Hauptprozesses - die bekommen sie hier.
  registerIpc({
    mainWindow: () => mainWindow,
    isGw2Running,
    gw2proc,
    getLaunchPid,
    gw2log,
    launches,
    loadConfig,
    dataDirPath,
    profileDirPath,
    gw2LocalDir,
    exeDir,
    configPath,
    logToRenderer,
    // Fuer den Import der Konten (ipc.js).
    neueId, slugify, nowIso,
  });

  // Die Update-Pruefung einplanen.
  //
  // Wichtig: Nicht sofort beim Start. Der erste Check passiert nach
  // einer Minute, danach alle 6 Stunden. Der Start wird dadurch
  // nicht verzoegert.
  try {
    update.planeUpdatePruefungen({ oeffneFenster: () => ensureWindow() });
    const protokoll = update.pruefeUpdateProtokoll();
    if (protokoll && protokoll.ok === false) {
      try { logToRenderer('', tMain('update.installFailed')); } catch (e) { /* egal */ }
    }
  } catch (e) { log.trotz(e, 'main.updatePlan'); }

ipcMain.handle('account:setPassword', (_, accountId, password) => {
  const cfg = loadConfig();
  const acc = (cfg.accounts || []).find(a => a.id === accountId);
  if (!acc) throw new Error(tMain('err.accountNotFound'));
  if (password) {
    const enc = encryptText(password);
    if (!enc) {
      // Wichtig: ohne Verschluesselung wird das gespeicherte Passwort
      // NICHT ueberschrieben. Vorher wurde es auf null gesetzt - das
      // Passwort war weg, ohne dass der Nutzer es gemerkt haette.
      return { ok: false, hasPassword: !!acc.passwordEnc, fehler: tMain('err.noEncryption') };
    }
    acc.passwordEnc = enc;
  } else {
    acc.passwordEnc = null;
  }
  saveConfig(cfg);
  return { ok: true, hasPassword: !!acc.passwordEnc };
});

// ============================================================
// GW2 starten und beenden
// ============================================================
// Der komplette Start-/Stopp-Block liegt in launch.js. Hier werden nur
// die Hilfsfunktionen aus dem Hauptprozess uebergeben.
const launchSteuerung = registerLaunch({
  launches,
  statusToRenderer,
  logToRenderer,
  processAlive,
  getLaunchPid,
  setupGameWindow,
  beendeBlishHUD,
  nowIso,
  benachrichtigeAbsturz,
});

// Akzentfarbe / Theme speichern und laden
function slugify(s) {
  return String(s || 'konto').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'konto';
}

// Eindeutige ID fuer ein neues Konto.
//
// Der Renderer hat seine eigene id()-Funktion - im Hauptprozess gibt
// es sie nicht. Ohne diese hier scheitert jeder Konto-Import mit
// "id is not defined".


// Einmaliges Einmessen der Position des Spieleknopfes.
//
// Hintergrund: GW2 meldet der UI-Automation keinerlei Bedienelemente
// (an echter Installation gemessen: FromHandle -> 0, RootElement -> nur das
// Fenster). Ein Knopf laesst sich daher nur ueber seine Bildschirmposition
// erreichen. Diese Position wird hier einmalig vom Nutzer selbst geklickt
// und relativ zum GW2-Fenster gespeichert. So muss nichts geraten werden
// und die Einstellung ueberlebt Aenderungen der Fenstergroesse und der
// Bildschirmaufloesung.
// Der Spieleknopf wurde entfernt - GW2 startet ueber seine eigene Option
// "AUTOMATISCH STARTEN" von selbst. Ubrig bleibt nur der Anmelde-Knopf.
const CLICK_KINDS = {
  login: { fxKey: 'loginClickFX', fyKey: 'loginClickFY', label: 'Anmelden' }
};

ipcMain.handle('play:calibrate', async (_, pid, kind) => {
  const k = CLICK_KINDS[kind] ? kind : 'login';
  const info = CLICK_KINDS[k];
  const pidNum = Number(pid) || 0;
  if (!pidNum) return { ok: false, error: 'Keine laufende GW2-Instanz' };

  const cfg = loadConfig();
  const steps = [];
  const res = await gw2auto.attempt(pidNum, {
    action: 'calibrate',
    timeoutMs: 120000,
    onStep: m => steps.push(m)
  });
  if (!res.ok || res.fx == null || res.fy == null) {
    return { ok: false, error: `Kein Klick erkannt (${res.step || tMain('err.unknown')})`, steps };
  }
  cfg[info.fxKey] = res.fx;
  cfg[info.fyKey] = res.fy;
  cfg.loginNeedsCalibration = false; saveConfig(cfg); try { await require('./login-bild').erfasseLoginTemplate(pidNum, dataDirPath(), { cfg }); } catch (e) { /* Bildvergleich optional */ }
  return { ok: true, fx: res.fx, fy: res.fy, steps };
});

// Ist die Anmelde-Position eingemessen?
ipcMain.handle('play:calibrated', async () => {
  const cfg = loadConfig();
  const valid = v => { const n = Number(v); return n > 0 && n < 1; };
  return {
    login: valid(cfg.loginClickFX) && valid(cfg.loginClickFY),
    loginFx: cfg.loginClickFX, loginFy: cfg.loginClickFY,
    needsCalibration: cfg.loginNeedsCalibration === true
  };
});

// Sofortiger Testklick auf die eingemessene Anmelde-Position.
//
// Ohne das gibt es keine Rueckmeldung: der Nutzer sieht nur, dass "nichts
// passiert", und kann nicht unterscheiden zwischen falscher Position,
// verdecktem Fenster und falschem Bildschirm.
// Das GW2-Fenster in den Vordergrund holen.
//
// Wichtig: beim Einmessen steht sonst der Hinweis "GW2 nicht im
// Vordergrund" - der Nutzer muss selbst klicken. Das Tool kann
// das Fenster aber auch selbst nach vorne holen.
ipcMain.handle('play:foreground', async (_, pid) => {
  const pidNum = Number(pid) || 0;
  if (!pidNum) return { ok: false, error: 'keine laufende GW2-Instanz' };
  try {
    const r = await gw2window.act(pidNum, { activate: true });
    return { ok: !!r.ok, title: r.title || '' };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('play:testclick', async (_, pid, kind) => {
  const k = CLICK_KINDS[kind] ? kind : 'login';
  const pidNum = Number(pid) || 0;
  if (!pidNum) return { ok: false, error: 'Keine laufende GW2-Instanz' };

  const cfg = loadConfig();
  const fx = cfg.loginClickFX;
  const fy = cfg.loginClickFY;
  if (!(Number(fx) > 0 && Number(fx) < 1 && Number(fy) > 0 && Number(fy) < 1)) {
    return { ok: false, error: `${CLICK_KINDS[k].label}: nichts eingemessen` };
  }

  const steps = [];
  const res = await gw2auto.attempt(pidNum, {
    action: 'click', fx, fy, buttonLabel: CLICK_KINDS[k].label,
    timeoutMs: 60000,
    onStep: m => steps.push(m)
  });
  return {
    ok: !!res.ok,
    error: res.ok ? null : (res.step || tMain('err.unknown')),
    steps,
    x: /cursor=(\d+),(\d+)/.exec(steps.join(',')) ? Number(/cursor=(\d+),(\d+)/.exec(steps.join(','))[1]) : null,
    y: /cursor=(\d+),(\d+)/.exec(steps.join(',')) ? Number(/cursor=(\d+),(\d+)/.exec(steps.join(','))[2]) : null,
    vordergrund: /vordergrundOK/.test(steps.join(','))
  };
});
} catch (startFehler) {
  // Fehler beim Laden von main.js: Rollback versuchen, sonst nur loggen.
  try { require('./update').beimStartFehlgeschlagen(); } catch (e) { /* egal */ }
  try { console.error('Start fehlgeschlagen:', startFehler); } catch (e) { /* egal */ }
}

