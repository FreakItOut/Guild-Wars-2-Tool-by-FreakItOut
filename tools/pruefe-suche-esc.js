// Prueft, dass ESC das Suchfeld leert.
//
// Wichtig: Dieser Test laeuft im echten Fenster. Er zeigt, was der
// Nutzer sieht - nicht nur, was im Code steht.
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

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2esc-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;

fs.writeFileSync(path.join(datenDir, 'config.json'), JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe',
  accounts: [{ id: 'a1', name: 'Testkonto', profileFile: 'Local - Testkonto.dat' }],
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 3500));
  const fenster = BrowserWindow.getAllWindows()[0];

  // ---- 1: das Suchfeld der Kontenliste ----
  const ergebnis = await fenster.webContents.executeJavaScript(`(async () => {
    const out = {};
    const feld = document.getElementById('accSearch');
    const liste = document.getElementById('accountList');

    // 1a: Das Feld bekommt Text.
    feld.value = 'Testkonto';
    feld.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r, 300));
    out.vorFilter = liste ? liste.children.length : -1;

    // 1b: ESC druecken.
    feld.focus();
    const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    feld.dispatchEvent(e);
    await new Promise(r => setTimeout(r, 300));

    out.wertNachEsc = feld.value;
    out.escAbgefangen = e.defaultPrevented;
    out.nachFilter = liste ? liste.children.length : -1;

    // Der Dialog (settingsModal) darf sich nicht geoeffnet haben.
    out.settingsOffen = !!document.querySelector('#settingsModal:not(.hidden)');

    return out;
  })()`);

  console.log('\n=== Ergebnis ===');
  console.log(JSON.stringify(ergebnis, null, 2));

  pruef('ESC leert das Suchfeld', ergebnis.wertNachEsc === '',
    'Wert: "' + ergebnis.wertNachEsc + '"');
  pruef('der ESC wird abgefangen', ergebnis.escAbgefangen === true);
  pruef('die Liste ist wieder voll', ergebnis.nachFilter >= ergebnis.vorFilter,
    'vorher ' + ergebnis.vorFilter + ', nachher ' + ergebnis.nachFilter);
  pruef('kein Dialog wurde geoeffnet', ergebnis.settingsOffen === false);

  // ---- 2: das Suchfeld der Einstellungen ----
  const e2 = await fenster.webContents.executeJavaScript(`(async () => {
    const out = {};
    // Die Einstellungen oeffnen.
    if (typeof openSettings === 'function') openSettings();
    else document.getElementById('btnSettings').click();
    await new Promise(r => setTimeout(r, 800));
    const modal = document.getElementById('settingsModal');
    out.modalOffen = !!(modal && !modal.classList.contains('hidden'));

    const feld = document.getElementById('setSearch');
    if (!feld) { out.FEHLER = 'kein Suchfeld'; return out; }
    feld.value = 'discord';
    feld.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r, 300));
    out.sichtbareAbschnitte = Array.from(document.querySelectorAll('#settingsModal .sec'))
      .filter(s => !s.classList.contains('hidden')).length;

    feld.focus();
    const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    feld.dispatchEvent(ev);
    await new Promise(r => setTimeout(r, 300));

    out.wertNachEsc = feld.value;
    out.modalNochOffen = !!(modal && !modal.classList.contains('hidden'));
    out.abschnitteNachEsc = Array.from(document.querySelectorAll('#settingsModal .sec'))
      .filter(s => !s.classList.contains('hidden')).length;

    return out;
  })()`);

  console.log('\n=== Einstellungen ===');
  console.log(JSON.stringify(e2, null, 2));

  pruef('der Einstellungsdialog ging auf', e2.modalOffen === true);
  pruef('ESC leert auch das Suchfeld der Einstellungen', e2.wertNachEsc === '',
    'Wert: "' + e2.wertNachEsc + '"');
  pruef('der Dialog bleibt beim ersten ESC offen', e2.modalNochOffen === true);
  pruef('alle Abschnitte sind wieder da',
    e2.abschnitteNachEsc >= e2.sichtbareAbschnitte,
    'vorher ' + e2.sichtbareAbschnitte + ', nachher ' + e2.abschnitteNachEsc);

  console.log('\n' + (fehler.length
    ? 'FEHLER: ' + fehler.join(' | ')
    : 'Alle Pruefungen bestanden.'));

  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* egal */ }
  process.exit(fehler.length ? 1 : 0);
});
