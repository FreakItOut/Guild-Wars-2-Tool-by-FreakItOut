// Prueft, dass die Web-Reiter wirklich laden.
//
// Wichtig: dieser Test hat einen echten Fehler gefunden. Nach einer
// Aenderung an der Adress-Merkliste stand ein Aufruf vor der
// Deklaration der Variablen ("Cannot access 'u' before
// initialization"). Der Einwand brach loadWebview() ab - und damit
// blieb JEDER Web-Reiter auf about:blank stehen. Die anderen Tests
// hatten das nicht gesehen: sie prueften nur, dass ein Webview
// vorhanden ist, nicht dass er geladen hat.
const { app, BrowserWindow, webContents } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2load-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;
fs.writeFileSync(path.join(datenDir, 'config.json'), JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe', accounts: [],
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 3500));
  const fenster = BrowserWindow.getAllWindows()[0];

  // Jeder Fehler im Renderer wird gesammelt.
  //
  // Wichtig: "The WebView must be attached to the DOM" ist harmlos -
  // das passiert, wenn man zu frueh getURL() fragt. Das zaehlt nicht
  // als Fehler.
  const fehler = [];
  fenster.webContents.on('console-message', (_e, _l, m) => {
    const text = String(m || '');
    if (/must be attached to the DOM/i.test(text)) return;
    if (/Uncaught|ReferenceError|TypeError/i.test(text)) fehler.push(text);
  });

  const out = await fenster.webContents.executeJavaScript(`(async () => {
    const r = { reiter: [] };
    // Zwei verschiedene Reiter - sie haben verschiedene Partitionen.
    // Wichtig: es sind die Praefixe, nicht die Reiter-Namen
    // ("farm" und "build", nicht "farming" und "builds").
    for (const view of [['farming', 'farm'], ['builds', 'build']]) {
      const name = view[0];
      const prefix = view[1];
      const tab = document.querySelector('.tab-btn[data-view="' + name + '"]');
      if (!tab) { r.reiter.push({ name, fehlt: true }); continue; }
      tab.click();
      await new Promise(x => setTimeout(x, 4000));
      const wv = document.querySelector('#' + prefix + 'Webview');
      const eintrag = { name };
      if (!wv) { eintrag.webviewFehlt = true; r.reiter.push(eintrag); continue; }
      try { eintrag.src = wv.getAttribute('src'); } catch (x) { eintrag.src = 'FEHLER'; }
      try { eintrag.url = wv.getURL(); } catch (x) { eintrag.url = 'FEHLER'; }
      r.reiter.push(eintrag);
    }
    return r;
  })()`);

  // Der Dunkelmodus ist Standard (die Test-Config enthaelt den
  // Schluessel nicht - der Standardwert muss greifen). Wichtig: er
  // muss schon beim Aufbau der Seite kommen, nicht erst am Ende.
  let dunkel = null;
  for (let i = 0; i < 24 && !(dunkel && dunkel.styleDa); i++) {
    const gaeste = webContents.getAllWebContents()
      .filter(w => w.getType() === 'webview');
    for (const g of gaeste) {
      const stand = await g.executeJavaScript(`(() => ({
        url: location.href,
        styleDa: !!document.getElementById('__gw2darkmode'),
        filter: getComputedStyle(document.documentElement).filter,
      }))()`).catch(() => null);
      if (stand && /^https?:/.test(stand.url || '')) dunkel = stand;
      if (stand && stand.styleDa) { dunkel = stand; break; }
    }
    if (!(dunkel && dunkel.styleDa)) await new Promise(r => setTimeout(r, 500));
  }
  const dunkelOk = !!(dunkel && dunkel.styleDa
    && /invert/.test(dunkel.filter || ''));
  console.log('Dunkelmodus im Gast:', JSON.stringify(dunkel),
    dunkelOk ? 'OK' : 'FEHLT');

  console.log('\n=== Ergebnis ===');
  console.log(JSON.stringify(out, null, 2));
  if (fehler.length) {
    console.log('\nFehler im Renderer:');
    for (const f of fehler.slice(0, 5)) console.log('  ' + f);
  }

  // Wichtig: der src-Attribut muss die echte Seite sein - nicht
  // about:blank. Das ist der Fehler, der gerade behoben wurde.
  const alleOk = out.reiter.length >= 2 && out.reiter.every(e =>
    e.src && e.src !== 'about:blank' && /^https?:\/\//.test(e.src));
  const keineFehler = fehler.length === 0;

  const ok = alleOk && keineFehler && dunkelOk;
  console.log('\n' + (ok
    ? 'BESTANDEN: die Web-Reiter laden (kein about:blank)'
    : 'FEHLGESCHLAGEN: die Web-Reiter laden nicht'));
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(ok ? 0 : 1);
});
