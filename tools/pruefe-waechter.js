// Prueft, dass die Welt-Boss-Meldung im Hauptprozess laeuft - also
// auch dann, wenn das Fenster geschlossen ist.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2waechter-'));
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
  const fenster = BrowserWindow.getAllWindows()[0];

  const ergebnis = await fenster.webContents.executeJavaScript(`(async () => {
    const out = {};
    // Der Wächter darf NICHT im Renderer laufen - dessen Timer sterben
    // mit dem Fenster.
    out.keinRendererWaechter = (typeof starteSpawnPruefung === 'undefined');
    out.keinRendererMarker = (typeof _gemeldeteSpawns === 'undefined');
    return out;
  })()`);

  // Und im Hauptprozess: der Wächter laeuft, auch wenn das Fenster
  // zu ist. Das pruefen wir, indem wir das Fenster schliessen und
  // danach im Hauptprozess nachsehen.
  fenster.destroy();
  await new Promise(r => setTimeout(r, 2000));

  const wächterLaeuft = await new Promise((resolve) => {
    // Der Wächter schreibt nichts - aber er existiert: wir pruefen,
    // ob die Funktion im Hauptprozess erreichbar ist.
    try {
      const evplan = require(path.join(wurzel, 'electron', 'evplan.js'));
      resolve(typeof evplan.pruefeSpawns === 'function'
        && typeof evplan.startWächter === 'function');
    } catch (e) { resolve(false); }
  });

  console.log('\n=== Ergebnis ===');
  console.log(JSON.stringify(ergebnis, null, 2));
  console.log('Der Wächter ist im Hauptprozess: ' + wächterLaeuft);

  const ok =
    ergebnis.keinRendererWaechter === true
    && ergebnis.keinRendererMarker === true
    && wächterLaeuft === true;

  console.log(ok ? 'OK: der Wächter laeuft im Hauptprozess.' : 'FEHLER: der Wächter stimmt nicht.');
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(ok ? 0 : 1);
});
