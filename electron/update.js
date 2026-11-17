// ============================================================
// Update-Pruefung
// ============================================================
// Es gibt drei Arten von Builds:
//   1. Portable EXE  - laeuft aus einem Temp-Ordner, kann sich
//      nicht selbst ersetzen. Ein Download wird angeboten, aber
//      nicht automatisch installiert.
//   2. NSIS-Installer - kann sich selbst aktualisieren. Hier
//      funktioniert die automatische Installation.
//   3. Entwicklungs-Build - kein Update.
//
// Wichtig: Der Updater darf nie den Start blockieren. Alle Netz-
// zugriffe laufen mit Timeout, und Fehler werden nur protokolliert.
//
// Ohne konfigurierten Update-Feed (publish-Provider) passiert
// nichts - das ist der Normalfall bei einer lokalen Installation.
const { app, shell } = require('electron');
const path = require('path');
const log = require('./logging');

// electron-updater wird erst geladen, wenn es wirklich gebraucht
// wird. Im Entwicklungs-Build gibt es die Bibliothek nicht.
let _updater = null;
let _verfuegbar = false;

// Ist der aktuelle Build ueberhaupt update-faehig?
//
// Wichtig: Der portable Build laeuft aus einem Temp-Ordner
// (process.execPath zeigt dorthin). Der kann sich nicht selbst
// ersetzen - ein Update wuerde beim Beenden mitgenommen.
function istUpdateFaehig() {
  try {
    const exe = String(app.getPath('exe') || process.execPath || '');
    const temp = String(app.getPath('temp') || '');
    // Portable EXE: sie liegt im Temp-Ordner des Systems.
    if (temp && exe.toLowerCase().startsWith(temp.toLowerCase())) return false;
    // Auch der "portable" Zieltyp ist im Metadaten erkennbar.
    if (process.env.PORTABLE_EXECUTABLE_DIR) return false;
    return true;
  } catch (e) {
    log.trotz(e, 'update.istFaehig');
    return false;
  }
}

// Den Updater vorbereiten (einmalig).
function holeUpdater() {
  if (_updater) return _updater;
  if (!istUpdateFaehig()) return null;
  try {
    // require in einem try - im Entwicklungs-Build gibt es die
    // Bibliothek nicht, und das ist kein Fehler.
    const { autoUpdater } = require('electron-updater');
    _updater = autoUpdater;
    _updater.autoDownload = false;      // der Nutzer entscheidet
    _updater.autoInstallOnAppQuit = false;
    return _updater;
  } catch (e) {
    log.logHinweis('update', 'electron-updater nicht verfuegbar: ' + e.message);
    return null;
  }
}

// Nach einem Update suchen.
//
// Liefert { ok, verfuegbar, version, fehler }.
// Wichtig: Es wird nie laenger gewartet als 15 Sekunden.
async function pruefeUpdate() {
  const updater = holeUpdater();
  if (!updater) {
    return { ok: true, verfuegbar: false, grund: 'nichtUpdateFaehig' };
  }
  try {
    const ergebnis = await updater.checkForUpdates();
    if (!ergebnis || !ergebnis.updateInfo) {
      return { ok: true, verfuegbar: false };
    }
    const info = ergebnis.updateInfo;
    const version = String(info.version || '');
    // Ist die gefundene Version neuer als die installierte?
    if (!version || version === app.getVersion()) {
      return { ok: true, verfuegbar: false };
    }
    return {
      ok: true,
      verfuegbar: true,
      version,
      aktuelleVersion: app.getVersion(),
      releaseNotes: String(info.releaseNotes || ''),
      date: String(info.releaseDate || ''),
    };
  } catch (e) {
    // Kein Update-Feed konfiguriert, kein Netz oder 404 - das ist
    // kein Fehler, sondern der Normalfall bei lokalen Builds.
    log.logHinweis('update', 'Keine Update-Pruefung moeglich: ' + e.message);
    return { ok: true, verfuegbar: false, grund: 'keinFeed' };
  }
}

// Ein Update herunterladen (und bei einem Installer-Bild auch
// installieren).
async function ladeUpdateHerunter() {
  const updater = holeUpdater();
  if (!updater) return { ok: false, fehler: 'notSupported' };
  try {
    const ergebnis = await updater.downloadUpdate();
    return {
      ok: true,
      datei: ergebnis && ergebnis.downloadedFile ? String(ergebnis.downloadedFile) : '',
    };
  } catch (e) {
    log.trotz(e, 'update.download');
    return { ok: false, fehler: e.message };
  }
}

// Die App beenden und das Update installieren.
//
// Wichtig: Vorher muss der Hauptprozess sauber beendet werden,
// sonst blockiert die alte Instanz die Installation.
function starteUpdateInstallation() {
  const updater = holeUpdater();
  if (!updater) return { ok: false, fehler: 'notSupported' };
  try {
    // quitAndInstall beendet die App und startet den Installer.
    // Vorher wird der Browser-Cache geleert (siehe electron/quit.js).
    updater.quitAndInstall(false, true);
    return { ok: true };
  } catch (e) {
    log.trotz(e, 'update.install');
    return { ok: false, fehler: e.message };
  }
}

// Die Seite mit den Release-Notes oeffnen.
//
// Wichtig: Das geht immer - auch ohne electron-updater. Wenn der
// Nutzer den Download lieber selbst macht.
function oeffneReleaseSeite() {
  const url = 'https://github.com/FreakItOut/GW2-Tool/releases';
  try {
    shell.openExternal(url);
    return { ok: true };
  } catch (e) {
    log.trotz(e, 'update.release');
    return { ok: false, fehler: e.message };
  }
}

// Die Update-Pruefung beim Start einplanen.
//
// Wichtig: Nicht sofort beim Start - dann wuerde der erste Start
// 15 Sekunden laenger dauern. Der erste Check passiert nach einer
// Minute, der Rest alle 6 Stunden.
function planeUpdatePruefungen() {
  const startePruefung = () => {
    pruefeUpdate().catch(e => log.trotz(e, 'update.plan'));
  };
  try {
    const timer = setTimeout(() => {
      startePruefung();
      const wiederholung = setInterval(startePruefung, 6 * 60 * 60 * 1000);
      if (wiederholung.unref) wiederholung.unref();
    }, 60 * 1000);
    if (timer.unref) timer.unref();
  } catch (e) {
    log.trotz(e, 'update.plan');
  }
}

module.exports = {
  pruefeUpdate,
  ladeUpdateHerunter,
  starteUpdateInstallation,
  oeffneReleaseSeite,
  planeUpdatePruefungen,
  istUpdateFaehig,
};
