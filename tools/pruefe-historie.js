// Prueft, dass die Spielzeit-Historie nicht verloren geht, wenn der
// Renderer einen veralteten Stand schickt.
//
// Der Hintergrund: der Renderer laedt die Config nur bei bestimmten
// Ereignissen neu. Nach einem Absturz hatte er einen alten Stand -
// und beim naechsten Speichern der Einstellungen waere die Spielzeit
// dieser Sitzung wieder auf null gesetzt worden.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2hist-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;

const configDatei = path.join(datenDir, 'config.json');
fs.writeFileSync(configDatei, JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe', extraArgs: '', blishExe: '', launchBlish: false,
  accounts: [{
    id: 'a1', name: 'Main', profileFile: 'Local - main.dat',
    playMinutes: 120, playHistory: { '2026-10-20': 120 },
    lastPlayed: '2026-10-20T20:00:00.000Z',
    lastSession: { minutes: 60, crashed: false }, lastPid: 0,
  }],
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 3500));
  const fenster = BrowserWindow.getAllWindows()[0];

  const ergebnis = await fenster.webContents.executeJavaScript(`(async () => {
    const out = {};

    // 1. Der Renderer holt die Config - das ist der Stand, den er
    //    wirklich hat.
    const cfg = await window.api.getConfig();
    out.spielzeitVorher = cfg.accounts[0].playMinutes;

    // 2. Der Nutzer aendert etwas in den Einstellungen. Der Renderer
    //    schickt seinen (hier veralteten) Stand der Konten mit.
    const veraltet = JSON.parse(JSON.stringify(cfg.accounts));
    veraltet[0].playMinutes = 0;
    veraltet[0].playHistory = {};
    veraltet[0].lastSession = null;
    const zurueck = await window.api.setConfig({ accounts: veraltet, useAutologin: false });
    out.spielzeitNachSpeichern = zurueck.accounts[0].playMinutes;
    out.historieNachSpeichern = JSON.stringify(zurueck.accounts[0].playHistory);

    // 3. Aenderungen am Konto selbst gehen trotzdem durch.
    await window.api.updateAccount({ id: 'a1', name: 'Anderer Name' });
    const cfg2 = await window.api.getConfig();
    out.nameNachAenderung = cfg2.accounts[0].name;
    out.spielzeitNachAenderung = cfg2.accounts[0].playMinutes;

    // 4. Die Statistik laesst sich zuruecksetzen.
    await window.api.resetAccountStats('a1');
    const cfg3 = await window.api.getConfig();
    out.spielzeitNachReset = cfg3.accounts[0].playMinutes;
    out.historieNachReset = JSON.stringify(cfg3.accounts[0].playHistory);

    // 5. Ein Konto loeschen.
    //
    // Wichtig: das Konto landet im PAPIERKORB. Vorher war es
    // unwiederbringlich weg - die config.json.bak wurde beim naechsten
    // Speichern ueberschrieben (und das passiert bei jeder
    // Spielzeitbuchung).
    await window.api.deleteAccount('a1');
    const cfg4 = await window.api.getConfig();
    out.kontenNachLoeschen = cfg4.accounts.filter(a => !a.deletedAt).length;
    out.imPapierkorb = cfg4.accounts.filter(a => a.deletedAt).length;

    return out;
  })()`);

  console.log('\n=== Ergebnis ===');
  console.log(JSON.stringify(ergebnis, null, 2));

  // Und die Datei selbst pruefen - nicht nur das, was zurueckkommt.
  const datei = JSON.parse(fs.readFileSync(configDatei, 'utf8'));

  const ok =
    ergebnis.spielzeitVorher === 120
    && ergebnis.spielzeitNachSpeichern === 120
    && ergebnis.historieNachSpeichern.indexOf('2026-10-20') >= 0
    && ergebnis.nameNachAenderung === 'Anderer Name'
    && ergebnis.spielzeitNachAenderung === 120
    && ergebnis.spielzeitNachReset === 0
    && ergebnis.historieNachReset === '{}'
    && ergebnis.kontenNachLoeschen === 0
    // Und es liegt im Papierkorb (nicht endgueltig weg).
    && ergebnis.imPapierkorb === 1
    && Array.isArray(datei.accounts)
    && datei.accounts.length === 1
    && !!datei.accounts[0].deletedAt;

  console.log(ok ? 'OK: die Historie bleibt erhalten.' : 'FEHLER: die Historie geht verloren.');
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(ok ? 0 : 1);
});
