// Prueft das Layout bei 1280, 900 und 600 Pixeln Breite.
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

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2layout-'));
process.env.PORTABLE_EXECUTABLE_DIR = tmp;
process.env.APPDATA = tmp;
fs.writeFileSync(path.join(tmp, 'config.json'), JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe',
  accounts: [
    { id: 'a1', name: 'Ein sehr langer Kontoname fuer den Test', profileFile: 'Local - A.dat', playMinutes: 100, profileSize: 65000000 },
    { id: 'a2', name: 'Zweites', profileFile: 'Local - B.dat', playMinutes: 20 },
  ],
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

const warten = (ms) => new Promise(r => setTimeout(r, ms));

app.whenReady().then(async () => {
  await warten(3200);
  const win = BrowserWindow.getAllWindows()[0];

  const messen = () => win.webContents.executeJavaScript(`(() => {
    const bar = document.querySelector('.tab-bar');
    const layout = document.querySelector('.layout');
    const ev = document.querySelector('.ev-eintrag');
    return {
      breite: innerWidth,
      docBreite: document.documentElement.scrollWidth,
      tabUeberlauf: !!(bar && bar.scrollWidth > bar.clientWidth + 1),
      tabLinksWeg: document.getElementById('tabPrev') ? document.getElementById('tabPrev').hidden : true,
      tabRechtsWeg: document.getElementById('tabNext') ? document.getElementById('tabNext').hidden : true,
      spalten: layout ? getComputedStyle(layout).gridTemplateColumns.split(' ').length : 0,
      evRechts: ev ? Math.round(ev.getBoundingClientRect().right) : null,
      breiteEv: ev ? Math.round(ev.getBoundingClientRect().width) : null,
    };
  })()`);

  let m = await messen();
  pruef('1280: kein horizontaler Ueberlauf', m.docBreite <= m.breite + 1, JSON.stringify(m));
  if (m.tabUeberlauf) {
    pruef('1280: der Weiter-Pfeil ist sichtbar', m.tabRechtsWeg === false);
    await win.webContents.executeJavaScript("document.getElementById('tabNext').click()");
    await warten(500);
    const links = await win.webContents.executeJavaScript("document.querySelector('.tab-bar').scrollLeft");
    pruef('1280: der Weiter-Pfeil scrollt', links > 0, String(links));
  }

  const debuggerApi = win.webContents.debugger;
  const emuliere = async (breite, hoehe) => {
    if (!debuggerApi.isAttached()) debuggerApi.attach('1.3');
    await debuggerApi.sendCommand('Emulation.setDeviceMetricsOverride', {
      width: breite, height: hoehe, deviceScaleFactor: 1, mobile: false,
    });
  };

  win.unmaximize();
  win.setResizable(true);
  await emuliere(900, 700);
  await warten(600);
  m = await messen();
  pruef('900: kein horizontaler Ueberlauf', m.docBreite <= m.breite + 1, JSON.stringify(m));
  pruef('900: eine Spalte', m.spalten === 1, String(m.spalten));

  await win.webContents.executeJavaScript("document.querySelector('[data-view=\"events\"]').click()");
  await warten(900);
  m = await messen();
  pruef('900: Eventzeile passt ins Fenster', m.evRechts != null && m.evRechts <= m.breite, JSON.stringify(m));

  await emuliere(600, 700);
  await warten(600);
  m = await messen();
  pruef('600: kein horizontaler Ueberlauf', m.docBreite <= m.breite + 1, JSON.stringify(m));
  pruef('600: Eventzeile passt ins Fenster', m.evRechts != null && m.evRechts <= m.breite, JSON.stringify(m));

  await win.webContents.executeJavaScript("document.getElementById('btnSettings').click()");
  await warten(700);
  const einstellungen = await win.webContents.executeJavaScript(`(() => {
    const grid = document.querySelector('#settingsModal .sec-grid');
    const karte = document.querySelector('#settingsModal .modal-card');
    return {
      spalten: grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : 0,
      breite: karte ? Math.round(karte.getBoundingClientRect().width) : 0,
      fenster: innerWidth,
    };
  })()`);
  pruef('600: Einstellungen einspaltig', einstellungen.spalten === 1, JSON.stringify(einstellungen));
  pruef('600: Dialog bleibt im Fenster', einstellungen.breite <= einstellungen.fenster, JSON.stringify(einstellungen));

  if (fehler.length) {
    console.error('\nFEHLGESCHLAGEN: ' + fehler.join('; '));
    app.exit(1);
  }
  console.log('\nAlle Layout-Pruefungen bestanden.');
  app.exit(0);
});
