// ============================================================
// Prueft die Oberflaeche nach dem Start
// ============================================================
// Laedt index.html wie die Anwendung es tut und prueft, ob die
// erzeugten Web-Reiter-Sektionen vollstaendig und uebersetzt sind.
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

const wurzel = path.join(__dirname, '..');

app.commandLine.appendSwitch('enable-logging');

ipcMain.handle('cfg:get', () => ({ accounts: [], gw2Exe: '', extraArgs: '' }));
ipcMain.handle('i18n:setLang', () => true);
ipcMain.handle('events:plan', () => ({ ok: false, plan: {} }));
ipcMain.handle('notify:show', () => ({ ok: true }));
ipcMain.handle('app:paths', () => ({}));
ipcMain.handle('theme:load', () => ({ ok: true, theme: {} }));

const pruefung = `(() => {
  const sichtbar = (el) => !!(el && el.getBoundingClientRect().width > 0);
  const tabs = [...document.querySelectorAll('#webTabs > section')];
  const webviews = [...document.querySelectorAll('#webTabs webview')];
  return JSON.stringify({
    anzahlSektionen: tabs.length,
    anzahlWebviews: webviews.length,
    sektionen: tabs.map(s => ({
      id: s.id,
      view: s.dataset.view,
      hatKarte: !!s.querySelector('.card.farm-browser'),
      hatWerkzeugleiste: !!s.querySelector('.browser-toolbar'),
      hatWebview: !!s.querySelector('webview'),
      webviewId: (s.querySelector('webview') || {}).id,
      partition: (s.querySelector('webview') || {}).getAttribute('partition'),
      ueberschrift: (s.querySelector('h2') || {}).textContent,
      hinweis: (s.querySelector('.section-head .muted small') || {}).textContent,
      auswahlOptionen: s.querySelectorAll('select option').length,
      auswahlText: [...s.querySelectorAll('select option')].slice(0, 2).map(o => o.textContent),
      knoepfe: [...s.querySelectorAll('.browser-toolbar button')].map(b => b.id),
    })),
    webviewUpgrade: webviews.map(w => ({
      id: w.id,
      ctor: w.constructor && w.constructor.name,
      istWebview: !!window.customElements.get('webview') && w instanceof window.customElements.get('webview'),
    })),
    anzahlKnöpfe: document.querySelectorAll('.tab-btn').length,
    sichtbareReiter: [...document.querySelectorAll('.tab-btn')].filter(sichtbar).length,
    ereignisliste: !!document.getElementById('evListe'),
    resetZeilen: document.querySelectorAll('#evResets .ev-row').length,
  });
})()`;

app.whenReady().then(async () => {
  const w = new BrowserWindow({
    show: false,
    width: 1180,
    height: 760,
    webPreferences: {
      preload: path.join(wurzel, 'electron', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
    },
  });
  w.webContents.on('console-message', (_e, _level, message) => {
    console.log('RENDERER: ' + message);
  });
  await w.loadFile(path.join(wurzel, 'index.html'));
  await new Promise(r => setTimeout(r, 4000));
  const roh = await w.webContents.executeJavaScript(pruefung);
  const d = JSON.parse(roh);
  fs.writeFileSync(path.join(__dirname, 'ui-check.json'), JSON.stringify(d, null, 2), 'utf8');
  console.log('Sektionen: ' + d.anzahlSektionen + ', Webviews: ' + d.anzahlWebviews);
  console.log('Knöpfe in der Kopfleiste: ' + d.anzahlKnöpfe);
  console.log('Upgrade: ' + d.webviewUpgrade.map(x => x.id + '=' + x.ctor).join(', '));
  console.log('Ereignisliste vorhanden: ' + d.ereignisliste + ', Reset-Zeilen: ' + d.resetZeilen);
  for (const s of d.sektionen) {
    console.log('  ' + s.id.padEnd(18) + ' webview=' + String(s.webviewId).padEnd(18)
      + ' part=' + String(s.partition).padEnd(22)
      + ' titel="' + s.ueberschrift + '"'
      + ' auswahl=' + s.auswahlOptionen);
    if (s.auswahlText.length > 1) console.log('      Optionen: ' + JSON.stringify(s.auswahlText));
  }
  app.quit();
});
