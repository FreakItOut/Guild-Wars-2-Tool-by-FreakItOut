// ============================================================
// Prueft, ob ein per createElement erzeugtes <webview> dasselbe
// ist wie ein statisches im HTML.
// ============================================================
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

app.commandLine.appendSwitch('enable-logging');

const wurzel = path.join(__dirname, '..');
const html = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>
<webview id="statisch" src="about:blank" class="wv"></webview>
<script>
  const info = (el) => ({
    ctor: el.constructor && el.constructor.name,
    tag: el.tagName,
    hatHandler: typeof el.setWindowOpenHandler,
    istWebview: !!window.customElements.get('webview') && el instanceof window.customElements.get('webview'),
  });
  const statisch = document.getElementById('statisch');
  const erzeugt = document.createElement('webview');
  erzeugt.id = 'erzeugt';
  document.body.appendChild(erzeugt);
  window.__info = {
    beimLaden: { statisch: info(statisch), erzeugt: info(erzeugt) },
    readyState: document.readyState,
  };
  document.addEventListener('DOMContentLoaded', () => {
    window.__info.nachDomContentLoaded = { statisch: info(statisch), erzeugt: info(erzeugt) };
    // Auch ein spaeter erzeugtes Element pruefen
    const spaeter = document.createElement('webview');
    document.body.appendChild(spaeter);
    window.__info.spaeterErzeugt = info(spaeter);
    // Alle Methoden des WebView-Elements auflisten
    try {
      const proto = Object.getPrototypeOf(statisch);
      window.__info.methoden = Object.getOwnPropertyNames(proto).sort();
    window.__info.onTyp = typeof statisch.on;
    window.__info.addEventListenerTyp = typeof statisch.addEventListener;
    window.__info.ctorName = statisch.constructor.name;
    } catch (e) {
      window.__info.methodenFehler = String(e && e.message);
    }
  });
</script>
</body></html>`;

app.whenReady().then(async () => {
  const w = new BrowserWindow({
    show: false,
    webPreferences: { webviewTag: true, contextIsolation: true, nodeIntegration: false },
  });
  await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  setTimeout(async () => {
    const info = await w.webContents.executeJavaScript('JSON.stringify(window.__info)');
    console.log('WEBVIEW-INFO: ' + info);
    app.quit();
  }, 1500);
});
