// ============================================================
// IPC-Handler
// ============================================================
// Ausgelagert aus main.js. Die Handler, die auf den Zustand des
// Hauptprozesses zugreifen (Fenster, Config, GW2-Instanzen), bekommen
// ihn ueber das Kontextobjekt uebergeben.
//
// Wichtig: "session" wird fuer das Leeren des Webseiten-Speichers
// gebraucht. Fehlte es, warf session.fromPartition einen ReferenceError,
// der als "Ordner fehlt" missverstanden wurde - der Knopf meldete dann
// Erfolg, obwohl die 840 MB liegen blieben.
//
// Die Handler liegen jetzt in electron/ipc/:
//   pfade.js           Dateien, Pfade und GW2
//   benachrichtigung.js Benachrichtigungen, Setup und Profile
//   konten.js          Konten, Profile und die Config
//   protokoll.js       Protokoll, Diagnose und die App
//   erweiterungen.js   AddOns, Artikel, Preisalarme, Uebersicht
//   einstellungen.js   Discord und die Einstellungen
//
// Wichtig: Diese Datei ist die FASSUNG. Sie registriert die Module
// und gibt alles weiter - "require('./ipc')" funktioniert fuer den
// Rest des Programms unverändert.
const { ipcMain } = require('electron');
const update = require('./update');
// Zentrales Protokoll fuer Fehler, die frueher still
// verschluckt wurden.
const log = require('./logging');

// Der gerade sichtbare Reiter (wird vom Renderer gemeldet).
let aktiverReiter = '';

// Die Module laden.
const pfade = require('./ipc/pfade');
const benachrichtigung = require('./ipc/benachrichtigung');
const konten = require('./ipc/konten');
const protokoll = require('./ipc/protokoll');
const erweiterungen = require('./ipc/erweiterungen');
const einstellungen = require('./ipc/einstellungen');
const systemIpc = require('./ipc/system');

// Registriert alle einfachen IPC-Handler.
// ctx liefert die Hilfsfunktionen aus dem Hauptprozess.
function registerIpc(ctx) {
  // Wichtig: Der Kontext bekommt die zwei Funktionen fuer den
  // aktiven Reiter. Das Modul protokoll.js setzt ihn (wenn der
  // Renderer den Reiter meldet) - sonst waere der Wert im Modul
  // eine Kopie und der Hauptprozess wuerde einen alten Stand sehen.
  const ctxMitReiter = Object.assign({}, ctx, {
    getAktiverReiter: () => aktiverReiter,
    setAktiverReiter: (v) => { aktiverReiter = v; },
  });

  // Wichtig: Die Reihenfolge ist egal - die Module registrieren
  // ihre Handler in ihrer eigenen registriere()-Funktion.
  pfade.registriere(ctxMitReiter);
  benachrichtigung.registriere(ctxMitReiter);
  konten.registriere(ctxMitReiter);
  protokoll.registriere(ctxMitReiter);
  erweiterungen.registriere(ctxMitReiter);
  einstellungen.registriere(ctxMitReiter);
  systemIpc.registriere(ctxMitReiter);

  // ============================================================
  // Update
  // ============================================================
  // Die Update-Pruefung laeuft im Hauptprozess. Der Renderer fragt
  // nur den Status ab und gibt den Startpunkt vor.
  ipcMain.handle('update:check', (_, opts) => update.pruefeUpdate(opts || {}));
  ipcMain.handle('update:download', () => update.ladeUpdateHerunter());
  ipcMain.handle('update:install', () => update.starteUpdateInstallation());
  ipcMain.handle('update:cancel', () => { update.brichDownloadAb(); return { ok: true }; });
  ipcMain.handle('update:releases', () => update.oeffneReleaseSeite());
  ipcMain.handle('update:rollbackInfo', () => update.rollbackInfo());
  ipcMain.handle('update:rollback', () => update.rolleUpdateZurueck());
}

module.exports = { registerIpc, aktiverReiter: () => aktiverReiter };
