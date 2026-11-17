// Findet die Stelle, an der loadConfig nicht gefunden wird.
//
// Wichtig: Der Fehler passiert beim Start eines Kontos. Der Test
// ruft den IPC-Handler direkt auf.
const path = require('path');
const fs = require('fs');
const os = require('os');
const { app, ipcMain } = require('electron');

const wurzel = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2ipc-'));
process.env.PORTABLE_EXECUTABLE_DIR = tmp;

app.whenReady().then(async () => {
  const cfg = require(path.join(wurzel, 'electron', 'config.js'));
  cfg.saveConfig({
    gw2Exe: 'C:/nicht/da/gw2.exe',
    accounts: [{ id: 'a1', name: 'Test' }],
    configVersion: 4,
  });

  const launches = new Map();
  const { registerIpc } = require(path.join(wurzel, 'electron', 'ipc.js'));
  const { registerLaunch } = require(path.join(wurzel, 'electron', 'launch.js'));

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
  }

  try {
    registerLaunch({
      launches,
      statusToRenderer() {},
      logToRenderer() {},
      processAlive: () => ({ alive: false }),
      getLaunchPid: () => 0,
      setupGameWindow() {},
      beendeBlishHUD() {},
      nowIso: () => new Date().toISOString(),
      benachrichtigeAbsturz() {},
    });
    console.log('registerLaunch: ok');
  } catch (e) {
    console.log('FEHLER registerLaunch:', e.message);
  }

  // Den Handler direkt aufrufen.
  try {
    const handler = ipcMain._invokeHandlers && ipcMain._invokeHandlers.get('launch:start');
    if (handler) {
      await handler({}, 'a1');
      console.log('launch:start: ok');
    } else {
      console.log('launch:start: Handler nicht gefunden');
    }
  } catch (e) {
    console.log('FEHLER launch:start:', e.message);
    console.log(e.stack.split('\n').slice(0, 8).join('\n'));
  }

  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  process.exit(0);
});
