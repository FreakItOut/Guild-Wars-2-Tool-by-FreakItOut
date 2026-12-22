// ============================================================
// Die Pfade und die Standardwerte
// ============================================================
// Wichtig: Dieses Modul braucht keine gemeinsamen Werte - die
// Funktionen stehen deshalb ausserhalb der Registrierung.

const log = require('../logging');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { app, safeStorage } = require('electron');
const { tMain } = require('../i18n');
const { profilName } = require('../../js/gemeinsam.js');

// Ordner der EXE. Bei portablen Builds zeigt process.execPath in das Temp-Verzeichnis,
// in das Electron entpackt wurde. PORTABLE_EXECUTABLE_DIR enthaelt den echten Ort.
function exeDir() {
  if (process.env.PORTABLE_EXECUTABLE_DIR) return process.env.PORTABLE_EXECUTABLE_DIR;
  return path.dirname(process.execPath);
}

// Config und Local.dat sollen direkt neben der EXE liegen. Falls dort nicht
// geschrieben werden kann (z.B. Programme-Ordner), weichen wir auf userData aus.
function preferredDataDir() {
  const dir = exeDir();
  try {
    fs.mkdirSync(dir, { recursive: true });
    const probe = path.join(dir, '.write-test.tmp');
    fs.writeFileSync(probe, 'x');
    fs.unlinkSync(probe);
    return dir;
  } catch (e) {
    // Kein Schreibzugriff neben der EXE - dann in den userData-Ordner.
    // app kann fehlen, wenn das Modul ohne Electron geladen wird (Tests).
    try {
      if (app && typeof app.getPath === 'function') return app.getPath('userData');
    }  catch (e2) { log.trotz(e2, 'config.cache'); }
    return require('os').tmpdir();
  }
}

let dataDir = null;
function dataDirPath() {
  if (!dataDir) dataDir = preferredDataDir();
  return dataDir;
}

function configPath() {
  return path.join(dataDirPath(), 'config.json');
}

const DEFAULT_CONFIG = {
  // Die Version der Config-Datei.
  //
  // Wichtig: ohne Versionsangabe kann die App nicht unterscheiden
  // "alter Stand, Feld fehlt" von "neuer Stand, Feld ist absichtlich
  // leer". Jede neue Version brauchte eine neue Spezialbehandlung
  // (VERALTETE_SCHLUESSEL, Einzel-Migrationen) - ein uebersehener
  // Schluessel wurde endlos mitgeschleppt.
  configVersion: 4,
  gw2Exe: 'C:\\Program Files\\Guild Wars 2\\Gw2-64.exe',
  localDatDir: dataDirPath(),
  extraArgs: '',
  // Benutzerdefinierte Startargument-Presets: [{ name, args }].
  argPresets: [],
  blishExe: '',
  launchBlish: true,
  blishDelayMs: 10000,
  credentialLoginDelayMs: 12000,
  saveProfileOnExit: true,
  setWindowTitle: true,
  windowPlacement: 'off', // off | monitor | max
  windowMonitor: 0,
  autoRetryLogin: false,
  provider: '', // Portal | Steam | Epic
  // Die Steam-App-ID von Guild Wars 2. Sie steht hier, damit sie sich
  // aendern laesst, ohne den Code anzufassen - und weil sie an einer
  // Stelle gebraucht wird (Start ueber Steam).
  steamAppId: '1284210',
  apiKeyEnc: null, // Verschluesselter GW2 API-Schluessel
  // GW2 mit -autologin starten? -autologin ist unzuverlaessig,
  // deshalb ist es aus. Normalfall ist der Klick auf den
  // Anmelde-Knopf (Position wird einmalig eingemessen).
  useAutologin: false,
  accounts: [],
  // Der Einrichtungsassistent laeuft, solange hier nichts steht.
  setupDone: false,
  // Wie viele Tage die Nutzungs-Heatmap zeigt (7 | 30 | 90).
  // Die Spielzeit wird laenger gespeichert - angezeigt wird nur der
  // eingestellte Zeitraum.
  heatmapDays: 7,
  // Die Sprache der Oberflaeche (de | en). Sie steht hier und nicht
  // nur im localStorage des Renderers: der Hauptprozess braucht sie
  // schon beim Start (seine Meldungen erscheinen vor dem Laden des
  // Renderers), und sie ueberlebt so ein Zuruecksetzen des
  // Datenordners.
  lang: '',
  // Wie viele Minuten vor dem Spawn eine Warnung kommt (0 = aus).
  // Wichtig: vorher kam die Meldung erst NACH dem Spawn - wer 5-10
  // Minuten Vorlauf braucht, verpasste ihn.
  bossWarnMinutes: 0,
  // Desktop-Benachrichtigungen und ihr Ton. Beide Werte gehoeren in
  // die Config: der Waechter laeuft im Hauptprozess und kennt den
  // localStorage des Renderers nicht. Vorher fehlten sie hier - ein
  // Export/Import verlor die Einstellung deshalb.
  // Das zuletzt gestartete Konto. Es liefert den Kontext fuer den
  // Dashboard-Abruf und fuer Webseiten, die einen API-Schluessel
  // brauchen (pro Konto statt global).
  activeAccountId: '',
  notifyEnabled: true,
  notifySound: true,
  // Ruhezeiten: in diesem Zeitfenster keine Desktop-Meldungen.
  // Die Zeiten sind lokale Uhrzeiten im Format HH:MM.
  quietHoursEnabled: false,
  quietHoursFrom: '22:00',
  quietHoursTo: '08:00',
  // Eigene Ereignisse (Serverwartung, Gilden-Raid, ...).
  ownEvents: [],
  // Favorisierte Events (Schluessel aus dem Event-Plan).
  eventFavorites: [],
  // Eigene Webseiten fuer die Web-Reiter.
  ownSites: [],
  // Eingebettete Webseiten standardmaessig dunkel darstellen.
  //
  // Wichtig: fehlte der Schluessel, war der Wert undefined - und damit
  // faktisch "aus". Frische Installationen starteten deshalb im hellen
  // Modus, obwohl das Tool selbst dunkel ist. Eine bestehende Config
  // mit gespeichertem Wert behaelt ihre Einstellung.
  darkWebsites: true,
  // Wo ein Popup der Webseiten erscheint.
  //
  // Wichtig: "fenster" = ein eigenes Fenster im Tool (mit derselben
  // Partition - nur so greift der Cookie). "reiter" = die Seite im
  // Reiter selbst, der zurueckgeknickt werden kann.
  popupModus: 'blockieren',
  // Wie viele Web-Reiter gleichzeitig im Speicher bleiben (1-6).
  // Jeder Reiter ist ein eigener Prozess mit eigenem Cache.
  webKeepAlive: 3,
  // Web-Reiter nach so vielen Minuten ohne Benutzung entladen
  // (0 = aus). Der aktive Reiter bleibt immer geladen.
  webUnloadMinutes: 0,
  // Preisalarme fuer den Handelsposten.
  // [{ id, name, ziel (Kupfer), richtung: 'below'|'above', benachrichtigt }]
  priceAlerts: [],
  // Discord-Webhook: Meldungen zusaetzlich in einen Discord-Kanal.
  discordWebhook: '',
  discordNotify: false,
  // Wie viele automatische Sicherungen (einmal pro Tag) behalten
  // werden. 1-30; der Standard ist 5.
  backupAutoKeep: 5,
  // Eigener Ordner fuer Sicherungen (leer = neben der EXE).
  backupDir: '',
  // Wird gesetzt, wenn die Anmelde-Position wahrscheinlich veraltet
  // ist (GW2-Update oder zwei fehlgeschlagene Klicks).
  loginNeedsCalibration: false,
  // Anmelde-Knopf zuerst per Bildvergleich erkennen (Fallback Kalibrierung).
  loginAutoDetect: true,
  // Bekannte Tracker/Werbenetzwerke in den Web-Reitern blockieren.
  blockTrackers: true,
  // Hosts, die trotz Tracker-Liste erlaubt sind.
  trackerAllowlist: [],
  // Speicherbudget der Web-Reiter in MB (0 = aus).
  webMemoryBudgetMb: 0,
  // Automatische Sicherungen zusaetzlich an das Windows-Konto binden (.zip.wenc).
  backupEncryptAuto: true,
  // Taegliche automatische Anmeldung.
  autoLoginEnabled: false,
  autoLoginTime: '00:05',
  autoLoginAccountId: '',
  autoLoginLastDate: '',
  // Oberflaeche: Skalierung, Kontrast und eigene Tastenkuerzel.
  uiScale: 100,
  highContrast: false,
  keybindings: {},
  tourDone: false,
  // Ausbau 1.4: GW2-Patch-Erkennung.
  gw2PatchSeenMtime: 0,
  gw2PatchSeenVersion: '',
  gw2PatchQuittiert: '',
  gw2PatchOpen: null,
  // Ein heruntergeladenes, aber noch nicht installiertes Update.
  // { pfad, art, version, sha256, geladen }
  updateDownloaded: null,
  // Ausbau 1.3: Autostart, Update-Kanal, Sicherungsplan, Schloss,
  // Mini-Fenster und Event-Vorwarnzeiten.
  autostart: false,
  startMinimized: false,
  globalHotkeys: true,
  updateChannel: 'stable',
  skipUpdateVersion: '',
  updateAutoDownload: false,
  crashRestart: false,
  backupScheduleEnabled: false,
  backupScheduleDays: 1,
  backupMaxAgeDays: 0,
  backupMaxTotalMb: 0,
  backupWarnDays: 14,
  alertRearmPercent: 1,
  lockEnabled: false,
  lockHash: '',
  lockTimeoutMinutes: 15,
  vault: null,
  miniBounds: null,
  eventLeads: {},
};

// Das Modul registrieren.
//
// Wichtig: Die Funktionen stehen ausserhalb - dieses Modul
// braucht keine gemeinsamen Werte.
function registriere(g) {
  return { exeDir, preferredDataDir, dataDirPath, configPath };
}

module.exports = {
  registriere,
  exeDir, preferredDataDir, dataDirPath, configPath,
  DEFAULT_CONFIG,
};
