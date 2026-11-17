// Prueft, was mit Popups der Web-Reiter passiert.
//
// Wichtig: der Nutzer meldete, dass sich unerwenschte Popups oeffnen.
// Die Regel jetzt: ein Popup wird BLOCKIERT - es oeffnet sich gar
// nichts.
//
// Ausnahmen (bewusste Entscheidungen des Nutzers):
//   - "im Reiter anzeigen": dann ersetzt es die Seite im Reiter
//   - die Adresszeile: damit laesst sich jede Seite direkt ansteuern
//   - der Knopf in der Werkzeugleiste: der externe Browser
//
// Wichtig: der Test simuliert einen ECHTEN Mausklick im Gast.
// Chromium blockiert Popups ohne Benutzerklick - dann wuerde der
// Test nichts vom Handler sehen.
const { app, BrowserWindow, shell } = require('electron');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2popup-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;
const configDatei = path.join(datenDir, 'config.json');
fs.writeFileSync(configDatei, JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe', accounts: [], popupModus: 'blockieren',
}, null, 2), 'utf8');

const server = http.createServer((req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end('<html><body style="margin:0">'
    + '<a id="popup" href="/popup.html" target="_blank" '
    + 'style="display:block;width:300px;height:60px;background:#ccc">Popup</a>'
    + '</body></html>');
});

// Die externen Aufrufe abfangen - so prueft der Test, dass wirklich
// kein Browser gestartet wird.
const externe = [];
const original = shell.openExternal;
shell.openExternal = (url) => { externe.push(String(url)); return Promise.resolve(); };

require(path.join(wurzel, 'electron', 'main.js'));

let serverPort = 0;
server.listen(0, '127.0.0.1', () => { serverPort = server.address().port; });

// Der Renderer-Teil: Webview erzeugen, warten, den Popup-Link klicken.
//
// Wichtig: der Text wird erst nach dem Start des Servers gebaut -
// vorher war der Port noch 0 ("ERR_UNSAFE_PORT").
function code() {
  return [
  '(async () => {',
  'const r = {};',
  'const wv = document.createElement("webview");',
  'wv.setAttribute("partition", "persist:farmtest");',
  'wv.setAttribute("allowpopups", "true");',
  'wv.setAttribute("src", "http://127.0.0.1:' + serverPort + '/index.html");',
  'wv.style.width = "800px"; wv.style.height = "600px";',
  'document.body.appendChild(wv);',
  // Auf "dom-ready" warten - ein executeJavaScript auf einen noch
  // nicht fertigen Gast wartet endlos.
  'await new Promise((resolve) => { let f = false;',
  'const w = () => { if (!f) { f = true; resolve(); } };',
  'try { wv.addEventListener("dom-ready", w, { once: true }); } catch (e) {}',
  'setTimeout(w, 10000); });',
  'r.geladen = (function(){try{return wv.getURL();}catch(e){return "FEHLER";}})();',
  // Die Position des Links holen und klicken.
  'let box = null;',
  'for (let i = 0; i < 40; i++) {',
  'try { box = await wv.executeJavaScript("(function(){var e=document.getElementById(\'popup\');'
    + 'if(!e)return null;var b=e.getBoundingClientRect();'
    + 'return {x:Math.round(b.left+b.width/2),y:Math.round(b.top+b.height/2)};})()"); } catch (e) { box = null; }',
  'if (box) break; await new Promise(x => setTimeout(x, 250)); }',
  'r.geklickt = !!box;',
  'if (box) {',
  'wv.sendInputEvent({ type: "mouseMove", x: box.x, y: box.y });',
  'wv.sendInputEvent({ type: "mouseDown", x: box.x, y: box.y, button: "left", clickCount: 1 });',
  'wv.sendInputEvent({ type: "mouseUp", x: box.x, y: box.y, button: "left", clickCount: 1 });',
  '}',
  'await new Promise(x => setTimeout(x, 3000));',
  'r.nachPopup = (function(){try{return wv.getURL();}catch(e){return "FEHLER";}})();',
  'return r; })()',
  ].join('');
}

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 3500));
  const fenster = BrowserWindow.getAllWindows()[0];
  fenster.webContents.on('console-message', (_e, _l, m) => console.log('[R]', m));

  const ergebnis = await fenster.webContents.executeJavaScript(code());
  await new Promise(r => setTimeout(r, 1000));
  const kinder = BrowserWindow.getAllWindows().filter(w => w !== fenster);

  console.log('\n=== Ergebnis ===');
  console.log('  Seite geladen:      ' + ergebnis.geladen);
  console.log('  Geklickt:           ' + ergebnis.geklickt);
  console.log('  nach Popup-Klick:   ' + ergebnis.nachPopup);
  console.log('  Fenster insgesamt:  ' + BrowserWindow.getAllWindows().length);
  console.log('  Externe Aufrufe:    ' + JSON.stringify(externe));

  const ok = externe.length === 0
    && kinder.length === 0
    && BrowserWindow.getAllWindows().length === 1
    && ergebnis.geklickt === true
    && ergebnis.nachPopup.indexOf('index.html') >= 0;

  console.log('\n' + (ok
    ? 'BESTANDEN: das Popup wird blockiert - es oeffnet sich nichts'
    : 'FEHLGESCHLAGEN: es oeffnet sich doch etwas'));

  shell.openExternal = original;
  try { server.close(); } catch (e) {}
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(ok ? 0 : 1);
});
