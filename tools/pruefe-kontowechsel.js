// Prueft die Konto-Karte: der Zustand "laeuft" bekommt einen farbigen
// Badge und der Knopf "Wechseln" erscheint, wenn ein anderes Konto
// laeuft.
//
// Braucht eine Electron-Instanz, laeuft also nicht ueber "npm test":
//   node node_modules/electron/cli.js tools/pruefe-kontowechsel.js
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2wechsel-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;

fs.writeFileSync(path.join(datenDir, 'config.json'), JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe', extraArgs: '', blishExe: '', launchBlish: false,
  accounts: [
    { id: 'a1', name: 'Erstes', profileFile: 'Local - Erstes.dat', playMinutes: 10, playHistory: {} },
    { id: 'a2', name: 'Zweites', profileFile: 'Local - Zweites.dat', playMinutes: 0, playHistory: {} },
  ],
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 3500));
  const fenster = BrowserWindow.getAllWindows()[0];

  const ergebnis = await fenster.webContents.executeJavaScript(`(async () => {
    const out = {};
    const liste = document.getElementById('accountList');
    const karte = (id) => liste.querySelector('.account-card[data-id="' + id + '"]');

    // 1. Nichts laeuft: kein Wechsel-Knopf, kein Badge "laeuft"
    renderAccounts();
    await new Promise(r => setTimeout(r, 200));
    out.knopfOhneLauf = karte('a2').querySelectorAll('[data-action="switch"]').length;
    out.badgeOhneLauf = karte('a1').querySelectorAll('.badge.run').length;

    // 2. Das erste Konto laeuft
    statuses['a1'] = { state: 'running' };
    renderAccounts();
    await new Promise(r => setTimeout(r, 200));

    out.badgeLauf = karte('a1').querySelectorAll('.badge.run').length;
    out.knopfBeimLaufenden = karte('a1').querySelectorAll('[data-action="switch"]').length;
    out.knopfBeimAnderen = karte('a2').querySelectorAll('[data-action="switch"]').length;
    out.knopfText = (karte('a2').querySelector('[data-action="switch"]')||{}).textContent || '';
    out.knopfTitel = (karte('a2').querySelector('[data-action="switch"]')||{}).title || '';

    // 3. Beide laufen - dann darf kein Wechsel angeboten werden
    statuses['a2'] = { state: 'running' };
    renderAccounts();
    await new Promise(r => setTimeout(r, 200));
    out.knopfBeideLaufen = karte('a2').querySelectorAll('[data-action="switch"]').length;

    // 4. Ein Absturz bekommt einen eigenen Badge
    delete statuses['a2'];
    statuses['a1'] = { state: 'crashed' };
    renderAccounts();
    await new Promise(r => setTimeout(r, 200));
    out.badgeAbsturz = karte('a1').querySelectorAll('.badge.err').length;
    out.badgeAbsturzText = (karte('a1').querySelector('.badge.err')||{}).textContent || '';

    // 5. Die Zwischenablage-History ist sichtbar
    const clipBox = document.getElementById('clipBox');
    out.clipBoxDa = !!clipBox;
    out.clipLeer = clipBox ? clipBox.textContent.trim() : '';
    merkeClip('[123,456] Wegpunkt');
    await new Promise(r => setTimeout(r, 200));
    out.clipEintraege = clipBox ? clipBox.querySelectorAll('[data-clip-index]').length : 0;
    out.clipText = clipBox ? clipBox.textContent.trim() : '';

    // Aufraeumen
    delete statuses['a1'];
    delete statuses['a2'];
    leereClipHistory();
    renderAccounts();
    return out;
  })()`);

  console.log('\n=== Ergebnis ===');
  console.log(JSON.stringify(ergebnis, null, 2));

  const ok =
    ergebnis.knopfOhneLauf === 0
    && ergebnis.badgeOhneLauf === 0
    && ergebnis.badgeLauf === 1
    && ergebnis.knopfBeimLaufenden === 0
    && ergebnis.knopfBeimAnderen === 1
    && ergebnis.knopfText.trim().length > 0
    && ergebnis.knopfTitel.length > 0
    && ergebnis.knopfBeideLaufen === 0
    && ergebnis.badgeAbsturz === 1
    && ergebnis.badgeAbsturzText.length > 0
    && ergebnis.clipBoxDa === true
    && ergebnis.clipEintraege === 1
    && ergebnis.clipText.includes('123,456');

  console.log(ok ? 'OK: Badge, Absturz und Zwischenablage stimmen.' : 'FEHLER: etwas stimmt nicht.');
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(ok ? 0 : 1);
});
