// ============================================================
// Der Event-Timer als kleines Fenster
// ============================================================
// Das Fenster liegt immer im Vordergrund. Die Daten kommen aus dem
// Hauptfenster: nur dort stehen EV_DATEN, die Filter und die Sprache.
// Der Renderer schickt eine fertige, kurze Liste ueber den
// Hauptprozess an dieses Fenster.
//
// Ausbau 1.3: Position/Groesse werden in cfg.miniBounds gemerkt und
// beim Oeffnen wiederhergestellt (auf sichtbare Monitore geklemmt).
const { BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const log = require('../logging');
const { tMain } = require('../i18n');
const { loadConfig, saveConfig } = require('../config');

const MINI_STANDARD = { width: 340, height: 440 };
let fenster = null;
let _boundsTimer = null;

function berechneMiniBounds(gespeichert, displays) {
  const b = gespeichert;
  if (!b || typeof b !== 'object') return { ...MINI_STANDARD };
  let width = Math.max(260, Math.round(Number(b.width) || MINI_STANDARD.width));
  let height = Math.max(200, Math.round(Number(b.height) || MINI_STANDARD.height));
  let x = Number(b.x);
  let y = Number(b.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return { ...MINI_STANDARD };
  x = Math.round(x);
  y = Math.round(y);
  const liste = (Array.isArray(displays) ? displays : [])
    .map(d => (d && (d.workArea || d)))
    .filter(a => a && Number.isFinite(Number(a.x)) && Number.isFinite(Number(a.y))
      && Number(a.width) > 0 && Number(a.height) > 0);
  if (!liste.length) return { ...MINI_STANDARD };
  let best = null;
  let bestFlaeche = 0;
  for (const a of liste) {
    const ix = Math.min(x + width, a.x + a.width) - Math.max(x, a.x);
    const iy = Math.min(y + height, a.y + a.height) - Math.max(y, a.y);
    const flaeche = ix > 0 && iy > 0 ? ix * iy : 0;
    if (flaeche > bestFlaeche) { best = a; bestFlaeche = flaeche; }
  }
  if (!best) return { ...MINI_STANDARD };
  const w = Math.min(width, Number(best.width));
  const h = Math.min(height, Number(best.height));
  const cx = Math.min(Math.max(x, Number(best.x)), Number(best.x) + Math.max(0, Number(best.width) - w));
  const cy = Math.min(Math.max(y, Number(best.y)), Number(best.y) + Math.max(0, Number(best.height) - h));
  return { x: Math.round(cx), y: Math.round(cy), width: Math.round(w), height: Math.round(h) };
}

function aktuelleDisplays() {
  try {
    const { screen } = require('electron');
    if (screen && typeof screen.getAllDisplays === 'function') return screen.getAllDisplays();
  } catch (e) { /* egal */ }
  return [];
}

function merkeBoundsDebounced() {
  if (_boundsTimer) clearTimeout(_boundsTimer);
  _boundsTimer = setTimeout(() => {
    _boundsTimer = null;
    try {
      if (!fenster || fenster.isDestroyed() || !fenster.isVisible()) return;
      const b = fenster.getBounds();
      const cfg = loadConfig();
      cfg.miniBounds = {
        x: Math.round(b.x), y: Math.round(b.y),
        width: Math.round(b.width), height: Math.round(b.height),
      };
      saveConfig(cfg);
    } catch (e) { log.trotz(e, 'main.mini'); }
  }, 400);
  if (_boundsTimer.unref) _boundsTimer.unref();
}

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
    let bounds = { ...MINI_STANDARD };
    try { bounds = berechneMiniBounds(loadConfig().miniBounds, aktuelleDisplays()); }
    catch (e) { bounds = { ...MINI_STANDARD }; }
    fenster = new BrowserWindow({
      ...bounds,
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
    try {
      fenster.on('move', merkeBoundsDebounced);
      fenster.on('resize', merkeBoundsDebounced);
    } catch (e) { log.trotz(e, 'main.mini'); }
    fenster.loadFile(path.join(__dirname, 'mini.html')).catch((e) => {
      log.trotz(e, 'main.paletteLaden');
    });
    fenster.webContents.on('did-finish-load', () => {
      texteSenden();
      anfragen(ctx);
    });
    fenster.on('closed', () => {
      if (_boundsTimer) { clearTimeout(_boundsTimer); _boundsTimer = null; }
      fenster = null;
    });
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

module.exports = { registriere, berechneMiniBounds };
