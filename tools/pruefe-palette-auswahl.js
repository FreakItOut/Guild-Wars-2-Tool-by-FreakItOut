// Prueft, dass ein Eintrag in der Palette ausgefuehrt wird.
//
// Wichtig: Die Liste enthaelt die Reiter, Webseiten und Aktionen.
// Ein Klick muss den Reiter oeffnen - und das passiert im
// Hauptfenster, weil nur dort der Zustand bekannt ist.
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

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2pw-'));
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

  // Die Palette oeffnen.
  await host.webContents.executeJavaScript(
    `(async () => { document.getElementById('btnPalette').click(); await new Promise(r => setTimeout(r, 2000)); })()`);
  await new Promise(r => setTimeout(r, 1200));
  const f = BrowserWindow.getAllWindows().find(w => w !== host && !w.isDestroyed());
  if (!f) {
    console.error('FEHLER: kein Paletten-Fenster');
    process.exit(1);
  }

  // Der Reiter vor der Wahl.
  const vorher = await host.webContents.executeJavaScript(
    `(async () => { const a = document.querySelector('.tab-btn.active'); return a ? a.dataset.view : '?'; })()`);

  // Den zweiten Eintrag waehlen (Enter).
  await f.webContents.executeJavaScript(`(async () => {
    const eingabe = document.getElementById('eingabe');
    eingabe.focus();
    eingabe.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 200));
    eingabe.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 600));
  })()`);
  await new Promise(r => setTimeout(r, 1200));

  const nachher = await host.webContents.executeJavaScript(
    `(async () => { const a = document.querySelector('.tab-btn.active'); return a ? a.dataset.view : '?'; })()`);

  pruef('das Fenster schliesst nach der Wahl', f.isVisible() === false);
  pruef('der Reiter hat sich gewechselt', nachher !== vorher,
    'vorher ' + vorher + ', nachher ' + nachher);

  // Und: Tippen bringt eine gefilterte Liste.
  await host.webContents.executeJavaScript(
    `(async () => { document.getElementById('btnPalette').click(); await new Promise(r => setTimeout(r, 1500)); })()`);
  await new Promise(r => setTimeout(r, 1000));
  const f2 = BrowserWindow.getAllWindows().find(w => w !== host && !w.isDestroyed());
  if (f2) {
    await f2.webContents.executeJavaScript(`(async () => {
      const e = document.getElementById('eingabe');
      e.value = 'blish';
      e.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(r => setTimeout(r, 900));
    })()`);
    await new Promise(r => setTimeout(r, 900));
    const treffer = await f2.webContents.executeJavaScript(`(async () => {
      const liste = document.getElementById('liste');
      const eintraege = liste ? Array.from(liste.querySelectorAll('.eintrag')) : [];
      return { anzahl: eintraege.length, titel: eintraege.length ? eintraege[0].textContent.trim() : '' };
    })()`);
    pruef('die Suche filtert die Liste', treffer.anzahl > 0 && treffer.anzahl < 40,
      treffer.anzahl + ' Treffer');
    pruef('der erste Treffer passt', /blish/i.test(treffer.titel), treffer.titel);
  }

  console.log('\n' + (fehler.length
    ? 'FEHLER: ' + fehler.join(' | ')
    : 'Alle Pruefungen bestanden.'));

  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* egal */ }
  await new Promise(r => setTimeout(r, 400));
  process.exit(fehler.length ? 1 : 0);
});
