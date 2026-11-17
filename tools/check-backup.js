// Ruft die Backup-Handler direkt auf, um den Fehler zu finden.
const path = require('path');
const fs = require('fs');
const os = require('os');
const { app, ipcMain } = require('electron');

const wurzel = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2bk-'));
process.env.PORTABLE_EXECUTABLE_DIR = tmp;

process.on('unhandledRejection', (e) => {
  console.log('UNHANDLED:', e && e.message);
  console.log(e && e.stack);
  process.exit(1);
});

app.whenReady().then(async () => {
  const cfg = require(path.join(wurzel, 'electron', 'config.js'));
  cfg.saveConfig({ gw2Exe: 'C:/x/gw2.exe', accounts: [{ id: 'a1', name: 'Test' }], configVersion: 4 });

  const { registerIpc } = require(path.join(wurzel, 'electron', 'ipc.js'));
  const launches = new Map();
  try {
    registerIpc({
      mainWindow: () => null,
      isGw2Running: () => false,
      gw2proc: { abmelde() {}, gespeichertePid: () => 0 },
      getLaunchPid: () => 0,
      gw2log: { analyze: () => ({}) },
      launches,
      loadConfig: cfg.loadConfig,
      dataDirPath: cfg.dataDirPath,
      profileDirPath: cfg.profileDirPath,
      gw2LocalDir: cfg.gw2LocalDir,
      exeDir: cfg.exeDir,
      configPath: cfg.configPath,
      logToRenderer() {},
      neueId: () => 'x',
      slugify: () => 'x',
      nowIso: () => new Date().toISOString(),
    });
    console.log('registerIpc: ok');
  } catch (e) {
    console.log('FEHLER registerIpc:', e.message);
    console.log(e.stack);
    process.exit(1);
  }

  // Die Handler einzeln aufrufen.
  for (const [kanal, arg] of [
    ['acc:update', { id: 'a1', name: 'Neu' }],
    ['acc:delete', 'a1'],
    ['acc:trash', undefined],
    ['acc:restoreAll', undefined],
    ['acc:restore', 'a1'],
    ['acc:purge', 'a1'],
    ['acc:emptyTrash', undefined],
    ['acc:resetStats', 'a1'],
    ['acc:passwordInfo', 'a1'],
    ['backup:create', undefined],
    ['backup:list', undefined],
    ['backup:restore', undefined],
    ['stats:exportAccountsCsv', undefined],
    ['app:storage', undefined],
    ['app:info', undefined],
  ]) {
    const handler = ipcMain._invokeHandlers && ipcMain._invokeHandlers.get(kanal);
    if (!handler) { console.log('FEHLT Handler: ' + kanal); continue; }
    try {
      const r = await handler({}, arg);
      const kurz = JSON.stringify(r);
      console.log('OK   ' + kanal + ' -> ' + (kurz ? kurz.slice(0, 60) : 'void'));
    } catch (e) {
      console.log('FEHL ' + kanal + ': ' + e.message);
      console.log('     ' + (e.stack || '').split('\n')[1]);
    }
  }

  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  process.exit(0);
});
