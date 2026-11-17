// Prueft die Befehlspalette als eigenes Fenster.
//
// Wichtig: Die Palette war vorher ein Overlay. Dort hat der
// "Schliessen"-Knopf nicht zuverlaessig gewirkt. Als eigenes
// Fenster gibt es das Problem nicht mehr.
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

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2pf-'));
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

  // Die Palette oeffnen - ueber den Knopf, wie der Nutzer.
  //
  // Wichtig: Nicht ueber Strg+K. Die Tastatureingabe von Electron
  // braucht eine andere Form als ein synthetisches Ereignis - der
  // Test wuerde sonst den falschen Weg pruefen.
  await host.webContents.executeJavaScript(
    `(async () => { document.getElementById('btnPalette').click(); await new Promise(r => setTimeout(r, 1500)); })()`);
  await new Promise(r => setTimeout(r, 1200));

  // Das Paletten-Fenster suchen.
  const fenster = BrowserWindow.getAllWindows()
    .find(w => w !== host && !w.isDestroyed());

  if (!fenster) {
    console.error('FEHLER: Das Paletten-Fenster wurde nicht geoeffnet.');
    console.error('Fenster insgesamt: ' + BrowserWindow.getAllWindows().length);
    process.exit(1);
  }
  console.log('Das Paletten-Fenster: "' + fenster.getTitle() + '"');
  await new Promise(r => setTimeout(r, 1200));

  // Der Knopf im Paletten-Fenster.
  const info = await fenster.webContents.executeJavaScript(`(async () => {
    const out = {};
    const k = document.getElementById('schliessen');
    out.knopfDa = !!k;
    out.text = k ? k.textContent.trim() : '';
    if (k) {
      const b = k.getBoundingClientRect();
      out.x = Math.round(b.left + b.width / 2);
      out.y = Math.round(b.top + b.height / 2);
      out.breite = Math.round(b.width);
      out.hoehe = Math.round(b.height);
      const oben = document.elementFromPoint(out.x, out.y);
      out.werIstOben = oben ? (oben.id || oben.className || oben.tagName) : '?';
      out.istDerKnopf = oben === k;
    }
    // Die Liste: hat sie Eintraege?
    const liste = document.getElementById('liste');
    out.eintraege = liste ? liste.querySelectorAll('.eintrag').length : -1;
    return out;
  })()`);
  console.log('Der Knopf: ' + JSON.stringify(info));

  pruef('das Paletten-Fenster ist ein eigenes Fenster', true, fenster.getTitle());
  pruef('der Schliessen-Knopf ist da', info.knopfDa === true);
  pruef('er hat einen Text', info.text.length > 2, 'Text: "' + info.text + '"');
  pruef('er ist gross genug', info.breite >= 40 && info.hoehe >= 30,
    info.breite + 'x' + info.hoehe);
  pruef('nichts liegt ueber ihm', info.istDerKnopf === true, info.werIstOben);
  pruef('die Liste hat Eintraege', info.eintraege > 0, info.eintraege + ' Eintraege');

  // ---- der Klick auf den Knopf ----
  //
  // Wichtig: Nach dem Schliessen darf nicht mehr auf das Fenster
  // zugegriffen werden - es kann schon zerstoert sein.
  const fensterSichtbar = () => {
    try {
      return fenster && !fenster.isDestroyed() && fenster.isVisible();
    } catch (e) {
      return false;
    }
  };
  pruef('das Fenster ist sichtbar', fensterSichtbar() === true);

  fenster.webContents.sendInputEvent({ type: 'mouseMove', x: info.x, y: info.y });
  await new Promise(r => setTimeout(r, 250));
  fenster.webContents.sendInputEvent({ type: 'mouseDown', x: info.x, y: info.y, button: 'left', clickCount: 1 });
  await new Promise(r => setTimeout(r, 150));
  fenster.webContents.sendInputEvent({ type: 'mouseUp', x: info.x, y: info.y, button: 'left', clickCount: 1 });
  await new Promise(r => setTimeout(r, 900));

  pruef('der Knopf schliesst das Fenster', fensterSichtbar() === false);

  // ---- ESC schliesst das Fenster ----
  await host.webContents.executeJavaScript(
    `(async () => { document.getElementById('btnPalette').click(); await new Promise(r => setTimeout(r, 1500)); })()`);
  await new Promise(r => setTimeout(r, 1000));
  const f2 = BrowserWindow.getAllWindows().find(w => w !== host && !w.isDestroyed());
  if (f2) {
    pruef('das Fenster ist wieder offen', f2.isVisible() === true);
    f2.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
    f2.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' });
    await new Promise(r => setTimeout(r, 900));
    let nochSichtbar = true;
    try {
      nochSichtbar = !f2.isDestroyed() && f2.isVisible();
    } catch (e) {
      nochSichtbar = false;
    }
    pruef('ESC schliesst das Fenster', nochSichtbar === false);
  } else {
    pruef('das Fenster ist wieder offen', false, 'kein Fenster gefunden');
  }

  console.log('\n' + (fehler.length
    ? 'FEHLER: ' + fehler.join(' | ')
    : 'Alle Pruefungen bestanden.'));

  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* egal */ }
  await new Promise(r => setTimeout(r, 400));
  process.exit(fehler.length ? 1 : 0);
});
