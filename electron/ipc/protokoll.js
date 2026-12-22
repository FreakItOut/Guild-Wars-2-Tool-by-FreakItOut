// ============================================================
// PROTOKOLL
// ============================================================
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ipcMain, dialog, shell, app, BrowserWindow, session } = require('electron');
const gw2window = require('../gw2window');
const gw2api = require('../api');
const api = require('../api');
const zip = require('../zip');
const { fehlerlogPfad, rotiereFehlerlog } = require('./fehlerlog');
const { loadConfig, saveConfig, dataDirPath, configPath, pruefeArgumente, profileDirPath, gw2LocalDir, apiKeyFuer, exeDir } = require('../config');
const { tMain } = require('../i18n');
const log = require('../logging');
const laufzeit = require('../laufzeit');
const { redigiere } = require('../redaktion');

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
  const isGw2Running = ctx.isGw2Running;

  ipcMain.handle('log:error', async (_, daten) => {
    try {
      const d = daten || {};
      const zeit = new Date().toISOString();
      const zeile = redigiere(zeit + '  [' + String(d.context || '-') + ']  ' + String(d.message || '')
        + (d.stack ? '\n' + String(d.stack) : '')) + '\n';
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
      // Wichtig: GW2 schreibt Local.dat waehrend der Sitzung. Eine
      // Sicherung in diesem Moment kann einen halben Stand enthalten.
      if (mitProfilen && typeof isGw2Running === 'function' && isGw2Running()) {
        return { ok: false, fehler: 'gw2-laeuft', code: 'GW2_LAEUFT' };
      }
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



  // Einen Sammelbericht als ZIP schreiben.
  //
  // Enthaelt: den Text aus dem Diagnosefenster, die Einstellungen
  // (ohne Konten und Geheimnisse), das Protokoll und die Liste der
  // Sicherungen. Das ist die Datei, die man in ein Issue haengt.
  ipcMain.handle('diag:bundle', async (_, text) => {
    try {
      const cfg = loadConfig();
      // Geheimnisse und Kontodaten entfernen. Die Konten enthalten
      // verschluesselte Passwoerter - die gehoeren nicht in einen
      // Bericht, auch nicht verschluesselt.
      const kopie = Object.assign({}, cfg);
      for (const k of ['accounts', 'apiKey', 'apiKeyEnc', 'discordWebhook',
        'discordWebhookEnc', 'localDatDir', 'profileDir']) delete kopie[k];
      kopie.kontenAnzahl = (cfg.accounts || []).length;

      const umgebung = {
        programm: app.getVersion(),
        electron: process.versions.electron,
        chrome: process.versions.chrome,
        node: process.versions.node,
        plattform: process.platform,
        architektur: process.arch,
        sprache: app.getLocale(),
        gepackt: app.isPackaged,
        zeit: new Date().toISOString(),
      };

      const protokoll = (() => {
        try {
          const datei = log.pfad();
          const st = fs.statSync(datei);
          const start = Math.max(0, st.size - 512 * 1024);
          const fd = fs.openSync(datei, 'r');
          try {
            const buf = Buffer.alloc(st.size - start);
            fs.readSync(fd, buf, 0, buf.length, start);
            return buf.toString('utf8');
          } finally { fs.closeSync(fd); }
        } catch (e) { return '(kein Protokoll)'; }
      })();

      let sicherungen = [];
      try {
        const backup = require('../backup');
        sicherungen = backup.liste().map(s => ({
          name: s.name, groesse: s.groesse, zeit: new Date(s.zeit).toISOString(),
          verschluesselt: !!s.verschluesselt,
        }));
      } catch (e) { log.trotz(e, 'ipc.diagnose'); }

      let laufzeitBericht = null;
      try {
        let metriken = [];
        try { if (app && typeof app.getAppMetrics === 'function') metriken = app.getAppMetrics(); } catch (e) { metriken = []; }
        laufzeitBericht = laufzeit.baueBericht({ metriken });
      } catch (e) {
        laufzeitBericht = { erstellt: new Date().toISOString(), start: {}, prozesse: [], abstuerze: [] };
      }

      const stempel = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const ziel = path.join(app.getPath('documents'), 'gw2-tool-bericht-' + stempel + '.zip');
      zip.schreibeZip([
        { name: 'bericht.txt', inhalt: Buffer.from(redigiere(String(text || '')), 'utf8') },
        { name: 'umgebung.json', inhalt: Buffer.from(redigiere(JSON.stringify(umgebung, null, 2)), 'utf8') },
        { name: 'einstellungen.json', inhalt: Buffer.from(redigiere(JSON.stringify(kopie, null, 2)), 'utf8') },
        { name: 'sicherungen.json', inhalt: Buffer.from(redigiere(JSON.stringify(sicherungen, null, 2)), 'utf8') },
        { name: 'laufzeit.json', inhalt: Buffer.from(redigiere(JSON.stringify(laufzeitBericht, null, 2)), 'utf8') },
        { name: 'protokoll.log', inhalt: Buffer.from(redigiere(protokoll), 'utf8') },
      ], ziel);
      // Wichtig: den Ordner hier oeffnen. Der Renderer darf das nicht
      // ueber "path:show" tun - der Pfad liegt in Dokumente und ist
      // von der Allowlist nicht erlaubt.
      try { shell.showItemInFolder(ziel); } catch (e) { /* egal */ }
      return { ok: true, datei: ziel };
    } catch (e) {
      log.trotz(e, 'ipc.diagnose');
      return { ok: false, fehler: e.message };
    }
  });

  // Alle Nutzerdaten loeschen (Config, Profile, Sicherungen, Caches).
  //
  // Wichtig: NICHT einfach den Datenordner leeren - bei der portablen
  // Version liegt dort auch die EXE. Geloescht wird nur, was
  // nachweislich zu den Nutzerdaten gehoert.
  ipcMain.handle('app:deleteData', async (_, token) => {
    if (String(token || '') !== 'LOESCHEN') return { ok: false, fehler: 'bestaetigung' };
    if (typeof isGw2Running === 'function' && isGw2Running()) {
      return { ok: false, fehler: 'gw2-laeuft', code: 'GW2_LAEUFT' };
    }
    const entfernt = [];
    const fehlgeschlagen = [];
    const ordner = dataDirPath();
    // Erst die anderen Fenster schliessen und den Browser-Speicher
    // leeren - sonst halten Chromium und die Web-Reiter die Dateien
    // unter "Network"/"Local Storage" noch offen.
    try {
      for (const w of BrowserWindow.getAllWindows()) {
        if (w !== mainWindow()) { try { w.destroy(); } catch (e) { /* egal */ } }
      }
      await session.defaultSession.clearStorageData();
      await new Promise(r => setTimeout(r, 300));
    } catch (e) { log.trotz(e, 'main.beenden'); }
    const dateien = /^(config\.json.*|theme\.json|localdaten\.json|eventplan\.json|automationsprotokoll-.*\.txt|rendererfehler\.log.*|login-template\.(png|json)|\.gw2-sperre|Local State|Preferences|DIPS|DIPS-wal|declarative_performance_observer\.db(-journal)?)$/i;
    const verzeichnisse = /^(sicherung|login-profile|Partitions|Cache|Code Cache|GPUCache|DawnGraphiteCache|DawnWebGPUCache|blob_storage|ShaderCache|Crashpad|Local Storage|Session Storage|Network)$/i;
    try {
      for (const name of fs.readdirSync(ordner)) {
        const voll = path.join(ordner, name);
        const istProfil = /^Local - .*\.dat(\.bak)?$/i.test(name);
        if (!istProfil && !dateien.test(name) && !verzeichnisse.test(name)) continue;
        try {
          const st = fs.statSync(voll);
          if (st.isDirectory()) fs.rmSync(voll, { recursive: true, force: true });
          else fs.unlinkSync(voll);
          entfernt.push(name);
        } catch (e) { fehlgeschlagen.push(name); log.trotz(e, 'main.beenden'); }
      }
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
    // Ein eigener Sicherungsordner liegt ausserhalb. Dort nur die
    // ZIP-Dateien dieses Programms loeschen - nie den ganzen Ordner.
    try {
      const cfg = loadConfig();
      const eigener = String(cfg.backupDir || '').trim();
      if (eigener) {
        const basis = path.resolve(eigener);
        for (const name of fs.readdirSync(basis)) {
          if (!/\.(zip|zip\.enc)(\.manifest\.json)?$/i.test(name)) continue;
          try { fs.unlinkSync(path.join(basis, name)); entfernt.push(path.join(basis, name)); }
          catch (e) { fehlgeschlagen.push(path.join(basis, name)); }
        }
      }
    } catch (e) { /* kein eigener Ordner */ }
    // Die Sammelberichte liegen in "Dokumente" und gehoeren auch dazu.
    try {
      const docs = app.getPath('documents');
      for (const name of fs.readdirSync(docs)) {
        if (!/^gw2-tool-bericht-.*\.zip$/i.test(name)) continue;
        try { fs.unlinkSync(path.join(docs, name)); entfernt.push(path.join(docs, name)); }
        catch (e) { fehlgeschlagen.push(path.join(docs, name)); }
      }
    } catch (e) { /* kein Dokumente-Ordner */ }
    log.logHinweis('main.beenden', 'Alle Nutzerdaten geloescht: ' + entfernt.length + ' Eintraege'
      + (fehlgeschlagen.length ? ', ' + fehlgeschlagen.length + ' gesperrt' : ''));
    // Kurz warten, damit die Antwort noch beim Renderer ankommt.
    setTimeout(() => {
      try { app.relaunch(); } catch (e) { /* egal */ }
      try { app.exit(0); } catch (e) { /* egal */ }
    }, 1200);
    return { ok: true, entfernt: entfernt.length, fehlgeschlagen };
  });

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
      fs.writeFileSync(ziel, redigiere(String(text || '')), 'utf8');
      return { ok: true, pfad: ziel };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  // Diagnose-Assistent und Problem melden.
  ipcMain.handle('diag:assistent', async () => {
    try {
      return await require('../diagnose').diagAssistent({
        loadConfig, dataDir: dataDirPath(),
      });
    } catch (e) {
      return { ok: false, geprueftMs: 0, eintraege: [], zusammenfassung: { ok: 0, warn: 0, fail: 1 }, fehler: e.message };
    }
  });

  ipcMain.handle('diag:problem', async () => {
    try {
      let version = '';
      try { version = echteVersion(); } catch (e) { version = ''; }
      return await require('../diagnose').diagProblem({
        loadConfig, dataDir: dataDirPath(), appVersion: version,
      });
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
