// ============================================================
// Der Event-Timer als kleines Fenster
// ============================================================
// Das Fenster liegt immer im Vordergrund. Die Daten kommen aus dem
// Hauptfenster: nur dort stehen EV_DATEN, die Filter und die Sprache.
// Der Renderer schickt eine fertige, kurze Liste ueber den
// Hauptprozess an dieses Fenster.
const { BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const log = require('../logging');
const { tMain } = require('../i18n');

let fenster = null;

function registriere(ctx) {
  ipcMain.on('mini:open', () => oeffnen(ctx));
  ipcMain.on('mini:close', () => schliessen());
  ipcMain.on('mini:update', (_e, liste) => sende(liste));
  ipcMain.on('mini:request', () => anfragen(ctx));
  return { oeffnen, schliessen };
}

function texteSenden() {
  if (!fenster || fenster.isDestroyed()) return;
  try {
    fenster.webContents.send('mini:texte', {
      title: tMain('mini.title'),
      close: tMain('mini.close'),
      hint: tMain('mini.hint'),
      empty: tMain('mini.empty'),
    });
  } catch (e) { log.trotz(e, 'main.paletteTexte'); }
}

function anfragen(ctx) {
  const host = ctx && ctx.hostFenster && ctx.hostFenster();
  if (!host || host.isDestroyed()) return;
  try { host.webContents.send('mini:anfrage'); } catch (e) { log.trotz(e, 'main.paletteSuchen'); }
}

function sende(liste) {
  if (!fenster || fenster.isDestroyed()) return;
  try { fenster.webContents.send('mini:daten', { liste: Array.isArray(liste) ? liste : [] }); }
  catch (e) { log.trotz(e, 'main.paletteEintraege'); }
}

function oeffnen(ctx) {
  if (!fenster || fenster.isDestroyed()) {
    const host = ctx && ctx.hostFenster && ctx.hostFenster();
    fenster = new BrowserWindow({
      width: 340,
      height: 440,
      minWidth: 260,
      minHeight: 200,
      alwaysOnTop: true,
      frame: false,
      resizable: true,
      skipTaskbar: false,
      show: false,
      backgroundColor: '#12141a',
      title: tMain('mini.title'),
      icon: path.join(__dirname, '..', '..', 'logo.png'),
      webPreferences: {
        preload: path.join(__dirname, '..', 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    fenster.setMenuBarVisibility(false);
    fenster.setAlwaysOnTop(true, 'screen-saver');
    // Wichtig: KEIN setParentWindow. Ein untergeordnetes Fenster
    // verschwindet mit dem Hauptfenster (Minimieren/Tray) - genau dann
    // braucht man den Timer beim Spielen. Nur beim echten Schliessen
    // des Hauptfensters wird auch der Timer beendet.
    if (host && !host.isDestroyed()) {
      host.once('closed', () => { try { schliessen(); } catch (e) { /* egal */ } });
    }
    fenster.loadFile(path.join(__dirname, 'mini.html')).catch((e) => {
      log.trotz(e, 'main.paletteLaden');
    });
    fenster.webContents.on('did-finish-load', () => {
      texteSenden();
      anfragen(ctx);
    });
    fenster.on('closed', () => { fenster = null; });
  }
  fenster.show();
  fenster.setAlwaysOnTop(true, 'screen-saver');
  try { fenster.focus(); } catch (e) { /* egal */ }
  texteSenden();
  anfragen(ctx);
}

function schliessen() {
  try {
    if (fenster && !fenster.isDestroyed()) fenster.close();
  } catch (e) { log.trotz(e, 'main.paletteSchliessen'); }
  fenster = null;
}

module.exports = { registriere };
