// Prueft die Sortierung der Konten und den Hell/Dunkel-Knopf.
//
// Beides ist erst in dieser Runde wirklich funktionsfaehig geworden:
// - das Auswahlfeld stand in der Konfiguration, wirkte aber nicht
//   (der Filter-Cache lieferte die alte Reihenfolge, und das
//   Diff-Rendering stellte die Karten nicht um)
// - der Theme-Knopf setzte Klassen, fuer die es im CSS keine Regeln gab
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2sort-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;

fs.writeFileSync(path.join(datenDir, 'config.json'), JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe', extraArgs: '', blishExe: '', launchBlish: false,
  accounts: [
    { id: 'a3', name: 'Zeta', profileFile: 'Local - Zeta.dat', playMinutes: 30 },
    { id: 'a1', name: 'Alpha', profileFile: 'Local - Alpha.dat', playMinutes: 10 },
    { id: 'a2', name: 'Mitte', profileFile: 'Local - Mitte.dat', playMinutes: 20 },
  ],
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 3500));
  const fenster = BrowserWindow.getAllWindows()[0];

  const ergebnis = await fenster.webContents.executeJavaScript(`(async () => {
    const out = {};
    const namen = () => Array.from(
      document.querySelectorAll('#accountList .account-card .name'))
      .map(e => e.textContent.trim());

    // 1. Die Reihenfolge aus der Config.
    out.folgeVorher = namen();

    // 2. Nach Name sortieren.
    const sel = document.getElementById('accSort');
    out.auswahlDa = !!sel;
    sel.value = 'name';
    sel.dispatchEvent(new Event('change'));
    await new Promise(r => setTimeout(r, 400));
    out.folgeNachName = namen();

    // 3. Nach Spielzeit sortieren.
    sel.value = 'time';
    sel.dispatchEvent(new Event('change'));
    await new Promise(r => setTimeout(r, 400));
    out.folgeNachZeit = namen();

    // 4. Der Theme-Knopf.
    const bg = () => getComputedStyle(document.documentElement)
      .getPropertyValue('--bg').trim();
    out.bgDunkel = bg();
    document.getElementById('btnThemeToggle').click();
    await new Promise(r => setTimeout(r, 400));
    out.bgHell = bg();
    out.hellKlasse = document.body.classList.contains('light-mode');
    out.textHell = getComputedStyle(document.body).color;
    // Und wieder zurueck.
    document.getElementById('btnThemeToggle').click();
    await new Promise(r => setTimeout(r, 400));
    out.bgZurueck = bg();

    // 5) Fehler im Protokoll?
    let roh = '';
    try { roh = localStorage.getItem('gw2-error-log') || ''; } catch (e) {}
    out.fehler = roh.slice(0, 500);
    return out;
  })()`);

  console.log('\n=== Ergebnis ===');
  console.log(JSON.stringify(ergebnis, null, 2));

  let theme = null;
  try { theme = JSON.parse(fs.readFileSync(path.join(datenDir, 'theme.json'), 'utf8')); } catch (e) {}
  console.log('theme.json: ' + JSON.stringify(theme));

  const ok =
    ergebnis.auswahlDa === true
    && ergebnis.folgeVorher.join(',') === 'Zeta,Alpha,Mitte'
    && ergebnis.folgeNachName.join(',') === 'Alpha,Mitte,Zeta'
    && ergebnis.folgeNachZeit.join(',') === 'Zeta,Mitte,Alpha'
    && ergebnis.bgDunkel !== ergebnis.bgHell
    && ergebnis.hellKlasse === true
    && ergebnis.bgZurueck === ergebnis.bgDunkel
    && theme && theme.mode === 'dark'
    && ergebnis.fehler === '';

  console.log(ok ? 'OK: Sortierung und Theme stimmen.' : 'FEHLER: etwas stimmt nicht.');
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(ok ? 0 : 1);
});
