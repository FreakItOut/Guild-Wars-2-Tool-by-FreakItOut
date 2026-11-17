// Prueft den Event-Timer als kleines Fenster.
//
// Wichtig: Das Fenster liegt immer im Vordergrund und wird vom
// Hauptfenster aus geoeffnet. Die Daten kommen aus dem Renderer.
const path = require('path');
const fs = require('fs');
const os = require('os');
const { app, BrowserWindow } = require('electron');

const wurzel = path.join(__dirname, '..');
const fehler = [];

function pruef(was, ok, extra) {
  console.log((ok ? '  OK   ' : '  FEHL ') + was + (extra ? '  [' + extra + ']' : ''));
  if (!ok) fehler.push(was + (extra ? ' [' + extra + ']' : ''));
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2mini-'));
process.env.PORTABLE_EXECUTABLE_DIR = tmp;
process.env.APPDATA = tmp;

fs.writeFileSync(path.join(tmp, 'config.json'), JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe',
  accounts: [{ id: 'a1', name: 'Test', profileFile: 'Local - Test.dat' }],
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 4000));
  const host = BrowserWindow.getAllWindows()[0];

  // Den Event-Reiter oeffnen und das Mini-Fenster anfordern.
  await host.webContents.executeJavaScript(`(async () => {
    const tab = document.querySelector('[data-view="events"]');
    if (tab) tab.click();
    await new Promise(r => setTimeout(r, 800));
    const b = document.getElementById('btnEvMini');
    if (b) b.click();
    await new Promise(r => setTimeout(r, 1200));
  })()`);
  await new Promise(r => setTimeout(r, 1500));

  const fenster = BrowserWindow.getAllWindows()
    .find(w => w !== host && !w.isDestroyed());
  pruef('das Mini-Fenster wurde geoeffnet', !!fenster);
  if (!fenster) {
    console.error('Fenster insgesamt: ' + BrowserWindow.getAllWindows().length);
    process.exit(1);
  }
  pruef('es liegt immer im Vordergrund', fenster.isAlwaysOnTop());
  pruef('es hat einen Titel', String(fenster.getTitle() || '').length > 0, fenster.getTitle());

  const inhalt = await fenster.webContents.executeJavaScript(`(async () => {
    const liste = document.getElementById('liste');
    const k = document.getElementById('schliessen');
    return {
      eintraege: liste ? liste.querySelectorAll('.eintrag').length : -1,
      leer: liste ? liste.querySelectorAll('.leer').length : -1,
      knopf: !!k,
      titel: document.getElementById('titel') ? document.getElementById('titel').textContent : '',
    };
  })()`);
  pruef('die Liste ist vorhanden', inhalt.eintraege >= 0 || inhalt.leer === 1, JSON.stringify(inhalt));
  pruef('der Schliessen-Knopf ist da', inhalt.knopf);

  await fenster.webContents.executeJavaScript('document.getElementById("schliessen").click()');
  await new Promise(r => setTimeout(r, 800));
  pruef('der Knopf schliesst das Fenster',
    !BrowserWindow.getAllWindows().some(w => w !== host && !w.isDestroyed()));

  if (fehler.length) {
    console.error('\nFEHLGESCHLAGEN: ' + fehler.join('; '));
    app.exit(1);
  }
  console.log('\nAlle Pruefungen bestanden.');
  app.exit(0);
});
