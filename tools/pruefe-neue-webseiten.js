// Prueft, ob die neuen Webseiten in den Auswahllisten stehen.
//
// Wichtig: Die Liste wird zur Laufzeit aus WEB_TABS gebaut. Deshalb
// muss man im echten Fenster nachsehen - ein Blick in den Code
// reicht nicht.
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

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2web-'));
process.env.PORTABLE_EXECUTABLE_DIR = tmp;
process.env.APPDATA = tmp;

fs.writeFileSync(path.join(tmp, 'config.json'), JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe',
  accounts: [{ id: 'a1', name: 'Test', profileFile: 'Local - Test.dat' }],
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 4500));
  const fenster = BrowserWindow.getAllWindows()[0];

  const r = await fenster.webContents.executeJavaScript(`(async () => {
    const out = {};
    const liste = (id) => {
      const sel = document.getElementById(id);
      if (!sel) return null;
      return Array.from(sel.options).map(o => o.textContent.trim());
    };
    out.tools = liste('toolSelect');
    out.guides = liste('guideSelect');
    // Und: kommen die Beschreibungen aus der Sprachdatei?
    out.fehler = [];
    for (const id of ['toolSelect', 'guideSelect']) {
      const sel = document.getElementById(id);
      if (!sel) continue;
      for (const o of sel.options) {
        const t = o.textContent;
        if (t.includes('undefined') || t.includes('desc.')) {
          out.fehler.push(id + ': ' + t);
        }
      }
    }
    return out;
  })()`);

  console.log('=== Tools ===');
  for (const t of (r.tools || [])) console.log('  ' + t);
  console.log('\n=== Guides ===');
  for (const t of (r.guides || [])) console.log('  ' + t);

  const tools = r.tools || [];
  const guides = r.guides || [];

  pruef('WvW Pip Tally ist in den Tools',
    tools.some(t => t.indexOf('WvW Pip Tally') >= 0));
  pruef('GW2 Ninja ist in den Tools',
    tools.some(t => t.indexOf('GW2 Ninja') >= 0));
  pruef('die Offizielle Datenbank ist in den Guides',
    guides.some(t => t.indexOf('Offizielle Datenbank') >= 0));
  pruef('alle Beschreibungen sind uebersetzt',
    r.fehler.length === 0, r.fehler.join(' | '));

  console.log('\n' + (fehler.length
    ? 'FEHLER: ' + fehler.join(' | ')
    : 'Alle Pruefungen bestanden.'));

  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* egal */ }
  await new Promise(r => setTimeout(r, 400));
  process.exit(fehler.length ? 1 : 0);
});
