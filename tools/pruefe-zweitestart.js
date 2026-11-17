// Prueft den zweiten Start: das Tool laeuft bereits (das Fenster ist
// geschlossen, die App laeuft im Tray). Startet der Nutzer die EXE
// erneut, MUSS das Fenster wieder aufgehen.
//
// Wichtig: genau das war der Fehler, den der Nutzer gemeldet hat
// ("die EXE oeffnet sich nicht"). Die zweite Instanz merkt die
// Einzelsperre und beendet sich - die erste Instanz muss das Fenster
// zeigen. Vorher tat sie das nur, wenn es noch offen war. Nach dem
// Schliessen des Fensters (Tray-Betrieb) passierte gar nichts.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const wurzel = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2zwei-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;

fs.writeFileSync(path.join(datenDir, 'config.json'), JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe', extraArgs: '', blishExe: '', launchBlish: false,
  accounts: [],
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 3500));
  const ergebnis = { };

  // 1. Das Fenster gibt es.
  ergebnis.fensterVorher = BrowserWindow.getAllWindows().length;

  // 2. Das Fenster schliessen - die App laeuft im Tray weiter.
  const w = BrowserWindow.getAllWindows()[0];
  if (w) w.close();
  await new Promise(r => setTimeout(r, 1500));
  ergebnis.fensterNachSchliessen = BrowserWindow.getAllWindows().length;

  // 3. Eine zweite Instanz starten (wie ein Doppelklick auf die EXE).
  //    Sie bemerkt die Einzelsperre und beendet sich wieder.
  //
  // Wichtig: nicht require('electron') - im Hauptprozess liefert das
  // das API-Objekt, nicht den Pfad. process.execPath ist hier die
  // Electron-Binary.
  const electronBin = process.execPath;
  const kind = spawn(electronBin, [wurzel], {
    cwd: wurzel,
    env: Object.assign({}, process.env, {
      PORTABLE_EXECUTABLE_DIR: datenDir,
      APPDATA: tmp,
    }),
    stdio: 'ignore',
    detached: false,
  });
  await new Promise(r => setTimeout(r, 6000));
  try { kind.kill(); } catch (e) {}

  // 4. Das Fenster muss wieder da sein.
  await new Promise(r => setTimeout(r, 1500));
  ergebnis.fensterNachZweitemStart = BrowserWindow.getAllWindows().length;
  const neu = BrowserWindow.getAllWindows()[0];
  ergebnis.fensterSichtbar = !!(neu && !neu.isDestroyed() && neu.isVisible());

  console.log('\n=== Ergebnis ===');
  console.log(JSON.stringify(ergebnis, null, 2));

  const ok = ergebnis.fensterVorher >= 1
    && ergebnis.fensterNachSchliessen === 0
    && ergebnis.fensterNachZweitemStart >= 1
    && ergebnis.fensterSichtbar === true;

  console.log('\n' + (ok
    ? 'BESTANDEN: der zweite Start holt das Fenster zuverlaessig nach vorn'
    : 'FEHLGESCHLAGEN: beim zweiten Start kommt kein Fenster'));
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(ok ? 0 : 1);
});
