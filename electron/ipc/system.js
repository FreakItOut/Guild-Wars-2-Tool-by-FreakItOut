// ============================================================
// SYSTEM: Refresh, Schloss, Komplett-Export/-Import, Lizenzen
// ============================================================
const fs = require('fs');
const path = require('path');
const { ipcMain, dialog, app, safeStorage } = require('electron');
const { loadConfig, saveConfig, dataDirPath } = require('../config');
const schloss = require('../schloss');
const vault = require('../vault');
const voll = require('../volltransfer');
const log = require('../logging');

function liesDatei(basis, name) {
  if (!basis) return '';
  try {
    const p = path.join(basis, name);
    if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8');
  } catch (e) { /* fehlende Datei -> leerer String */ }
  return '';
}

function lizenzInhalte(appPfad) {
  const basis = appPfad ? String(appPfad) : path.join(__dirname, '..', '..');
  return {
    lizenz: liesDatei(basis, 'LICENSE'),
    hinweise: liesDatei(basis, 'THIRD_PARTY_NOTICES.md'),
  };
}

function registriere(ctx) {
  const mainWindow = ctx && ctx.mainWindow;
  const THEME_FILE = 'theme.json';

  ipcMain.handle('system:refresh', () => {
    try {
      return require('../system').systemRefresh();
    } catch (e) {
      log.trotz(e, 'ipc.system');
      return { ok: false, fehler: e.message };
    }
  });

  // ============================================================
  // Schloss / Master-Passwort
  // ============================================================
  ipcMain.handle('lock:status', () => {
    try {
      const cfg = loadConfig();
      const t = Number(cfg.lockTimeoutMinutes);
      return {
        eingerichtet: !!cfg.lockEnabled,
        entsperrt: !vault.istGesperrt(),
        timeoutMinuten: Number.isFinite(t) && t > 0 ? t : 15,
      };
    } catch (e) {
      return { eingerichtet: false, entsperrt: true, timeoutMinuten: 15 };
    }
  });

  ipcMain.handle('lock:einrichten', (_, passwort) => {
    try {
      const pw = String(passwort === undefined || passwort === null ? '' : passwort);
      if (schloss.passwortKurz(pw)) return { ok: false, fehler: 'passwort-kurz' };
      const cfg = loadConfig();
      const r = vault.einrichten(cfg, pw);
      if (!r.ok) return r;
      saveConfig(cfg);
      return { ok: true, entsperrt: true, status: { ...r.status, entsperrt: true } };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  ipcMain.handle('lock:aendern', (_, alt, neu) => {
    try {
      const cfg = loadConfig();
      const r = vault.aendern(cfg, alt, neu);
      if (!r.ok) return r;
      saveConfig(cfg);
      return { ok: true, entsperrt: !vault.istGesperrt(), status: r.status };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  ipcMain.handle('lock:aus', (_, passwort) => {
    try {
      const cfg = loadConfig();
      const r = vault.aus(cfg, passwort);
      if (!r.ok) return r;
      saveConfig(cfg);
      return { ok: true };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  ipcMain.handle('lock:pruefen', (_, passwort) => {
    try {
      const cfg = loadConfig();
      const r = vault.entsperren(cfg, passwort);
      if (!r.ok) return r;
      return { ok: true, entsperrt: true, status: { ...r.status, entsperrt: true } };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  ipcMain.handle('lock:sperren', () => {
    try {
      vault.sperren();
      return { ok: true };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  // ============================================================
  // Verschluesselter Komplett-Export / Import
  // ============================================================
  ipcMain.handle('vollExport:speichern', async (_, passwort) => {
    try {
      if (vault.istGesperrt()) return { ok: false, fehler: 'gesperrt' };
      const pw = String(passwort === undefined || passwort === null ? '' : passwort);
      if (pw.length < 8) return { ok: false, fehler: 'passwort-kurz' };
      const cfg = loadConfig();
      let theme = null;
      try { theme = JSON.parse(fs.readFileSync(path.join(dataDirPath(), THEME_FILE), 'utf8')); } catch (e) { theme = null; }
      const container = voll.exportiereContainer(cfg, theme, pw, safeStorage || vault.holeSafeStorage());
      if (!container || container.typ !== voll.TYP) return container || { ok: false, fehler: 'fehler' };
      const w = mainWindow && mainWindow();
      const opt = {
        title: 'Komplett-Export (verschluesselt)',
        defaultPath: path.join(app.getPath('documents'), 'gw2-tool-komplett-export.json'),
        filters: [{ name: 'JSON', extensions: ['json'] }],
      };
      const auswahl = w ? await dialog.showSaveDialog(w, opt) : await dialog.showSaveDialog(opt);
      if (auswahl.canceled || !auswahl.filePath) return { ok: false, abgebrochen: true };
      fs.writeFileSync(auswahl.filePath, JSON.stringify(container, null, 2), 'utf8');
      return { ok: true, pfad: auswahl.filePath };
    } catch (e) {
      log.trotz(e, 'ipc.vollExport');
      return { ok: false, fehler: e.message };
    }
  });

  ipcMain.handle('vollImport:laden', async (_, passwort) => {
    try {
      const pw = String(passwort === undefined || passwort === null ? '' : passwort);
      const w = mainWindow && mainWindow();
      const opt = {
        title: 'Komplett-Import (verschluesselt)',
        properties: ['openFile'],
        filters: [{ name: 'JSON', extensions: ['json'] }],
      };
      const auswahl = w ? await dialog.showOpenDialog(w, opt) : await dialog.showOpenDialog(opt);
      if (!auswahl || auswahl.canceled || !auswahl.filePaths || !auswahl.filePaths.length) {
        return { ok: false, abgebrochen: true };
      }
      const roh = fs.readFileSync(auswahl.filePaths[0], 'utf8');
      const r = voll.importiereContainer(roh, pw, safeStorage || vault.holeSafeStorage());
      if (!r || !r.ok) return r || { ok: false, fehler: 'format' };
      // Ein Import darf nie aussperren: Schloss des Imports nicht uebernehmen.
      r.config.lockEnabled = false;
      r.config.lockHash = '';
      r.config.vault = null;
      vault.nachImport();
      saveConfig(r.config);
      if (r.theme) {
        try {
          fs.writeFileSync(path.join(dataDirPath(), THEME_FILE), JSON.stringify(r.theme, null, 2), 'utf8');
        } catch (e) { /* Design ist optional */ }
      }
      try {
        const sys = require('../system');
        if (typeof sys.systemRefresh === 'function') sys.systemRefresh();
      } catch (e) { log.trotz(e, 'ipc.vollImport'); }
      return { ok: true, anzahlKonten: r.anzahlKonten };
    } catch (e) {
      log.trotz(e, 'ipc.vollImport');
      return { ok: false, fehler: e.message };
    }
  });

  // Status der taeglichen automatischen Anmeldung.
  ipcMain.handle('schedule:status', (_, jetzt) => {
    try {
      return require('../zeitplan').status(loadConfig(), jetzt);
    } catch (e) {
      return { enabled: false, time: '00:05', accountId: '', naechsteMs: null };
    }
  });

  // ============================================================
  // Lizenzen
  // ============================================================
  ipcMain.handle('app:lizenzen', () => {
    let pfad = '';
    try { pfad = app.getAppPath(); } catch (e) { pfad = ''; }
    try {
      return lizenzInhalte(pfad);
    } catch (e) {
      return { lizenz: '', hinweise: '' };
    }
  });
}

module.exports = { registriere, lizenzInhalte };
