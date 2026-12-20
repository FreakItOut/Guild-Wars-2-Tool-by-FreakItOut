// ============================================================
// EINSTELLUNGEN
// ============================================================
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ipcMain, dialog, shell, app } = require('electron');
const discord = require('../discord');
const update = require('../update');
const api = require('../api');
const { loadConfig, saveConfig, dataDirPath, configPath, DEFAULT_CONFIG } = require('../config');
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

  // Der Name der Theme-Datei neben der EXE.
  const THEME_FILE = 'theme.json';

  ipcMain.handle('discord:test', async (_, url) => {
    try { return await discord.sende(tMain('discord.testText'), url); }
    catch (e) { return { ok: false, grund: e.message }; }
  });

  // ============================================================
  // Einstellungen exportieren / importieren
  // ============================================================
  // Wichtig: Konten und API-Schluessel bleiben draussen. Konten
  // enthalten verschluesselte Passwoerter, die an diesen Rechner
  // gebunden sind - ein Export waere auf einem anderen Rechner wertlos
  // und auf diesem ein Sicherheitsrisiko.
  function configExportInhalt() {
    const cfg = loadConfig();
    const kopie = { ...cfg };
    // Discord-Webhook ist ein Geheimnis (wie der API-Schluessel) und
    // gehoert nicht in eine teilbare Exportdatei. Vault und Schloss-
    // Hash bleiben ebenfalls draussen (Schloss wird lokal eingerichtet).
    for (const k of ['accounts', 'apiKey', 'apiKeyEnc', 'localDatDir', 'profileDir', 'discordWebhook', 'discordWebhookEnc', 'vault', 'lockHash']) delete kopie[k];
    let theme = null;
    try { theme = JSON.parse(fs.readFileSync(path.join(dataDirPath(), THEME_FILE), 'utf8')); } catch (e) { /* egal */ }
    return {
      typ: 'gw2-tool-einstellungen',
      version: 1,
      exportiert: new Date().toISOString(),
      config: kopie,
      theme,
    };
  }

  ipcMain.handle('config:export', async () => {
    try {
      const w = mainWindow && mainWindow();
      /** @type {any} */
      const opt = {
        title: tMain('set.exportSettings'),
        defaultPath: path.join(app.getPath('documents'), 'gw2-tool-einstellungen.json'),
        filters: [{ name: 'JSON', extensions: ['json'] }],
      };
      const ziel = w ? dialog.showSaveDialogSync(w, opt) : dialog.showSaveDialogSync(opt);
      if (!ziel) return { ok: false, abgebrochen: true };
      fs.writeFileSync(ziel, JSON.stringify(configExportInhalt(), null, 2), 'utf8');
      return { ok: true, pfad: ziel };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  ipcMain.handle('config:import', async () => {
    try {
      const w = mainWindow && mainWindow();
      /** @type {any} */
      const opt = {
        title: tMain('set.importSettings'),
        properties: ['openFile'],
        filters: [{ name: 'JSON', extensions: ['json'] }],
      };
      const auswahl = w ? dialog.showOpenDialogSync(w, opt) : dialog.showOpenDialogSync(opt);
      if (!auswahl || !auswahl.length) return { ok: false, abgebrochen: true };
      const roh = fs.readFileSync(auswahl[0], 'utf8');
      const daten = JSON.parse(roh);
      const quelle = (daten && daten.config && typeof daten.config === 'object') ? daten.config : daten;
      if (!quelle || typeof quelle !== 'object' || Array.isArray(quelle)) {
        return { ok: false, fehler: 'format' };
      }
      const cfg = loadConfig();
      // Nur bekannte Schluessel uebernehmen - und niemals Konten oder
      // Schluessel. Sonst koennte eine fremde Datei die Konten ersetzen.
      const gesperrt = ['accounts', 'apiKey', 'apiKeyEnc', 'localDatDir', 'profileDir'];
      let anzahl = 0;
      for (const k of Object.keys(DEFAULT_CONFIG)) {
        if (gesperrt.includes(k)) continue;
        if (k === 'vault' || k === 'lockEnabled' || k === 'lockHash') continue;
        if (!Object.prototype.hasOwnProperty.call(quelle, k)) continue;
        cfg[k] = quelle[k];
        anzahl++;
      }
      // Listen in der erwarteten Form halten - eine kaputte Datei darf
      // die Oberflaeche nicht mit einem falschen Typ lahmlegen.
      if (!Array.isArray(cfg.priceAlerts)) cfg.priceAlerts = [];
      if (!Array.isArray(cfg.ownSites)) cfg.ownSites = [];
      if (!Array.isArray(cfg.ownEvents)) cfg.ownEvents = [];
      if (!Array.isArray(cfg.accounts)) cfg.accounts = [];
      saveConfig(cfg);
      // Das Design liegt in einer eigenen Datei.
      if (daten && daten.theme && typeof daten.theme === 'object') {
        const theme = {
          accent: String(daten.theme.accent || '').slice(0, 32),
          surface: String(daten.theme.surface || '').slice(0, 32),
          mode: daten.theme.mode === 'light' ? 'light' : 'dark',
        };
        try { fs.writeFileSync(path.join(dataDirPath(), THEME_FILE), JSON.stringify(theme, null, 2), 'utf8'); } catch (e) { /* egal */ }
      }
      return { ok: true, anzahl, pfad: auswahl[0] };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });
}

module.exports = { registriere };
