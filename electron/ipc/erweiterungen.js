// ============================================================
// ERWEITERUNGEN
// ============================================================
const { ipcMain } = require('electron');
const addons = require('../addons');
const arcInstall = require('../arc-install');
const items = require('../items');
const alerts = require('../alerts');
const api = require('../api');
const gw2api = require('../api');
const { loadConfig, apiKeyFuer } = require('../config');
const { tMain } = require('../i18n');
const log = require('../logging');

/**
 * Die IPC-Handler registrieren.
 *
 * @param {object} ctx die Hilfsfunktionen aus dem Hauptprozess
 */
function registriere(ctx) {
  // Die Helfer aus dem Kontext entpacken.
  const loadConfig = ctx.loadConfig;

  ipcMain.handle('addons:check', async () => {
    try { return await require('../addons').pruefe(); }
    catch (e) { return { ok: false, fehler: e.message, addons: [] }; }
  });

  ipcMain.handle('addons:installArc', async () => {
    try { return await arcInstall.installiereArcdps(); }
    catch (e) { return { ok: false, error: e.message }; }
  });

  ipcMain.handle('addons:updateInstall', async (_, key) => {
    try { return await require('../addons-update').installiereUpdate(String(key || '')); }
    catch (e) { return { ok: false, fehler: e.message }; }
  });

  ipcMain.handle('items:search', items.handleSearch);

  // ============================================================
  // Preisalarme
  // ============================================================
  ipcMain.handle('alerts:stand', () => alerts.stand());
  ipcMain.handle('alerts:add', async (_, d) => {
    try { return await alerts.hinzufuegen(d); }
    catch (e) { return { ok: false, fehler: e.message }; }
  });
  ipcMain.handle('alerts:remove', (_, id, richtung) => alerts.entfernen(id, richtung));
  ipcMain.handle('alerts:snooze', (_, id, stunden) => {
    try { return alerts.stumm(id, stunden); }
    catch (e) { return { ok: false, fehler: e.message }; }
  });
  ipcMain.handle('alerts:check', async () => {
    try { return await alerts.pruefe(); }
    catch (e) { return { ok: false, fehler: e.message }; }
  });

  // ============================================================
  // Uebersicht (Gold, Gems, Aufgaben)
  // ============================================================
  ipcMain.handle('api:dashboard', async (_, accountId) => {
    try {
      const cfg = loadConfig();
      const key = apiKeyFuer(cfg, accountId || cfg.activeAccountId);
      return await gw2api.dashboard(key);
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });

}

module.exports = { registriere };
