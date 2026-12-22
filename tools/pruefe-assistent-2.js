// ============================================================// Prueft: Der Assistent erscheint nur beim ersten Start
// ============================================================
// Mit einem vorhandenen Konto (oder nach dem Durchlaufen des
// Assistenten) darf er sich nicht von selbst oeffnen - sonst stoert
// er, wenn man spaeter alle Konten loescht.
if (!process.versions.electron) {
  console.log('Dieses Skript braucht Electron: electron tools/pruefe-assistent-2.js');
  process.exit(2);
}

const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const fehler = [];

function pruef(was, ok, extra) {
  console.log((ok ? '  OK   ' : '  FEHL ') + was + (extra ? '  [' + extra + ']' : ''));
  if (!ok) fehler.push(was);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2setup2-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;

// Eine Config mit einem Konto - der Assistent darf nicht kommen.
fs.writeFileSync(path.join(datenDir, 'config.json'), JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe', extraArgs: '', blishExe: '', launchBlish: false,
  accounts: [{ id: 'a1', name: 'Main', profileFile: 'Local - Main.dat' }],
  setupDone: true, tourDone: true,
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 4000));
  const fenster = BrowserWindow.getAllWindows()[0];
  const offen = await fenster.webContents.executeJavaScript(
    `!document.getElementById('setupModal').classList.contains('hidden')`);
  pruef('der Assistent bleibt geschlossen', offen === false);
  const karten = await fenster.webContents.executeJavaScript(
    `document.querySelectorAll('.account-card').length`);
  pruef('das Konto wird angezeigt', karten === 1, String(karten));

  console.log(fehler.length ? ('FEHLER: ' + fehler.length) : 'Alle Prüfungen bestanden.');
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(fehler.length ? 1 : 0);
});
