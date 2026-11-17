// ============================================================
// PROTOKOLL
// ============================================================
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ipcMain, dialog, shell, app } = require('electron');
const gw2window = require('../gw2window');
const gw2api = require('../api');
const api = require('../api');
const zip = require('../zip');
const { fehlerlogPfad, rotiereFehlerlog } = require('./fehlerlog');
const { loadConfig, saveConfig, dataDirPath, configPath, pruefeArgumente, profileDirPath, gw2LocalDir, apiKeyFuer, exeDir } = require('../config');
const { tMain } = require('../i18n');
const log = require('../logging');

/**
 * Die IPC-Handler registrieren.
 *
 * @param {object} ctx die Hilfsfunktionen aus dem Hauptprozess
 */
function registriere(ctx) {
  // Die Helfer aus dem Kontext entpacken.
  const mainWindow = ctx.mainWindow;
  const loadConfig = ctx.loadConfig;
  const dataDirPath = ctx.dataDirPath;
  const profileDirPath = ctx.profileDirPath;
  const gw2LocalDir = ctx.gw2LocalDir;
  const exeDir = ctx.exeDir;
  const configPath = ctx.configPath;

  // Der gerade sichtbare Reiter (wird vom Renderer gemeldet).
  //
  // Wichtig: Der Wert steht in der Fassade (ipc.js) - dort wird er
  // auch nach aussen gegeben. Das Modul liest und schreibt ihn
  // ueber die zwei Funktionen.
  const getAktiverReiter = ctx.getAktiverReiter;
  const setAktiverReiter = ctx.setAktiverReiter;

  ipcMain.handle('log:error', async (_, daten) => {
    try {
      const d = daten || {};
      const zeit = new Date().toISOString();
      const zeile = zeit + '  [' + String(d.context || '-') + ']  ' + String(d.message || '')
        + (d.stack ? '\n' + String(d.stack) : '') + '\n';
      const datei = fehlerlogPfad();
      rotiereFehlerlog(datei);
      fs.appendFileSync(datei, zeile, 'utf8');
      return { ok: true };
    } catch (e) {
      return { ok: false };
    }
  });

  // Eine Sicherung anlegen.
  //
  // Wichtig: der Export der Konten deckt nur die Kontodaten ab. Die
  // eigentlichen Profile (65 MB je Konto) und die Einstellungen des
  // Renderers fehlen dort. Diese Sicherung kopiert alles - in einen
  // Ordner "sicherung" neben der EXE.
  ipcMain.handle('backup:create', async (_, opts) => {
    try {
      // Wichtig: eine Sicherung ist jetzt eine ZIP-Datei.
      //
      // Vorher war es ein Ordner mit den Dateien. Bei den Profilen
      // (je rund 60 MB) war das ein Ordner, den man nicht einfach
      // auf einen USB-Stick kopieren konnte - eine Datein schon.
      //
      // opts.mitProfilen === false laesst die Local.dat weg. Die
      // Sicherung enthaelt dann KEINE Kontodaten und laesst sich
      // gefahrlos weitergeben. Mit Profilen ist sie so wertvoll wie
      // die Konten selbst.
      const mitProfilen = !(opts && opts.mitProfilen === false);
      const passwort = (opts && typeof opts.passphrase === 'string') ? opts.passphrase : '';
      const backup = require('../backup');
      return backup.erstelleZip(mitProfilen, false, passwort);
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  // Den gerade sichtbaren Reiter melden.
  //
  // Wichtig: der Waechter fuer die Welt-Bosse prueft, ob der
  // Eventtimer-Reiter sichtbar ist. Ohne diese Meldung entfaellt die
  // Desktop-Meldung, sobald das Tool-Fenster in IRGENDEINEM Reiter im
  // Vordergrund ist - der Nutzer verpasst den Spawn, weil er kurz die
  // Konten anguckt.
  ipcMain.handle('view:changed', (_, view) => {
    setAktiverReiter(String(view || '').slice(0, 30));
    return { ok: true, view: getAktiverReiter() };
  });

  // Startargumente pruefen.
  //
  // Die Liste und die Pruefung liegen im Hauptprozess - dort werden die
  // Argumente ja auch angewendet. Der Renderer fragt nur nach, damit es
  // nicht eine zweite Kopie der Logik pflegt.
  ipcMain.handle('args:check', async (_, text) => {
    try {
      return pruefeArgumente(String(text || ''));
    } catch (e) {
      return { unbekannt: [], doppelt: [], anzahl: 0 };
    }
  });

  // Die Charaktere des Kontos ueber die GW2-API abfragen.
  //
  // Der API-Schluessel liegt verschluesselt in der Config. Er wird hier
  // entschluesselt und nur fuer den Abruf benutzt.
  ipcMain.handle('api:characters', async (_, accountId) => {
    try {
      const cfg = loadConfig();
      const key = apiKeyFuer(cfg, accountId);
      if (!key) return { ok: false, error: 'kein API-Schluessel hinterlegt' };
      return await gw2api.characters(key);
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });

  // Verfuegbare Monitore fuer die Fensterplatzierung

  ipcMain.handle('monitors:list', async () => {
    const list = gw2window.displays();
    return list.length ? list : [{ index: 0, label: 'Monitor 1', x: 0, y: 0, width: 1920, height: 1080 }];
  });

  // Ist die Passwortverschluesselung auf diesem System ueberhaupt moeglich?

  // Der Speicherplatz im Datenordner.
  //
  // Wichtig: die Profile sind je rund 60 MB. Ohne diese Zahlen
  // wusste der Nutzer nicht, wohin der Platz verschwindet - und
  // das Aufraeumen der Sicherungen warblind.
  ipcMain.handle('app:storage', async () => {
    try {
      const backup = require('../backup');
      return { ok: true, ...backup.speicherplatz() };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  ipcMain.handle('app:paths', () => ({
    userData: app.getPath('userData'),
    exeDir: exeDir(),
    dataDir: dataDirPath(),
    config: configPath(),
    profileDir: profileDirPath(),
    gw2Local: path.join(gw2LocalDir(), 'Local.dat'),
    localDat: path.join(gw2LocalDir(), 'Local.dat')
  }));

  // Versionen und Laufzeitumgebung fuer den Diagnosebericht.
  ipcMain.handle('app:info', () => {
    try {
      const cfg = loadConfig();
      return {
        ok: true,
        name: app.getName(),
        version: echteVersion(),
        electron: process.versions.electron,
        chrome: process.versions.chrome,
        node: process.versions.node,
        v8: process.versions.v8,
        platform: process.platform,
        arch: process.arch,
        packaged: app.isPackaged,
        configVersion: cfg.configVersion,
        configKeys: Object.keys(cfg).length,
        accounts: (cfg.accounts || []).length,
      };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  // Die Version des Programms.

  //

  // Wichtig: Im Entwicklungsmodus liefert app.getVersion() die

  // Electron-Version. Deshalb wird dort die package.json gelesen.

  function echteVersion() {

    try {

      if (app.isPackaged) return app.getVersion();

      const pfad = path.join(__dirname, '..', '..', 'package.json');

      const roh = JSON.parse(fs.readFileSync(pfad, 'utf8'));

      return String(roh.version || '');

    } catch (e) { return app.getVersion(); }

  }



  // Den Diagnosebericht als Textdatei speichern.
  ipcMain.handle('diag:save', async (_, text) => {
    try {
      const w = mainWindow && mainWindow();
      const opt = {
        title: tMain('set.diagSave'),
        defaultPath: path.join(app.getPath('documents'), 'gw2-tool-diagnose.txt'),
        filters: [{ name: 'Text', extensions: ['txt'] }],
      };
      const ziel = w ? dialog.showSaveDialogSync(w, opt) : dialog.showSaveDialogSync(opt);
      if (!ziel) return { ok: false, abgebrochen: true };
      fs.writeFileSync(ziel, String(text || ''), 'utf8');
      return { ok: true, pfad: ziel };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  // Eine Textdatei (z.B. den ICS-Export) an einem Ort der Wahl speichern.
  ipcMain.handle('file:saveText', async (_, daten) => {
    try {
      const text = String((daten && daten.text) || '');
      const name = path.basename(String((daten && daten.defaultName) || 'export.txt'));
      const w = mainWindow && mainWindow();
      const opt = {
        title: tMain('ev.icsSaveTitle'),
        defaultPath: path.join(app.getPath('documents'), name),
        filters: [{ name: 'ICS', extensions: ['ics'] }, { name: 'Text', extensions: ['txt'] }],
      };
      const ziel = w ? dialog.showSaveDialogSync(w, opt) : dialog.showSaveDialogSync(opt);
      if (!ziel) return { ok: false, abgebrochen: true };
      fs.writeFileSync(ziel, text, 'utf8');
      return { ok: true, pfad: ziel };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

}

module.exports = { registriere };
