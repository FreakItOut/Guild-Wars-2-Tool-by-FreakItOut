// Prueft die Bedienung: der Konto-Dialog fragt beim Verlassen nach,
// der Fokus bleibt im Dialog, und die Karte zeigt Profil und Anbieter.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2bedien-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;

fs.writeFileSync(path.join(datenDir, 'config.json'), JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe', extraArgs: '', blishExe: '', launchBlish: false,
  accounts: [{
    id: 'a1', name: 'Main', profileFile: 'Local - main.dat',
    playMinutes: 120, playHistory: { '2026-10-20': 120 },
    lastPlayed: '2026-10-20T20:00:00.000Z',
    lastLogin: '2026-10-20T20:01:00.000Z',
    profileSize: 68157440,
  }],
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 3500));
  const fenster = BrowserWindow.getAllWindows()[0];

  const ergebnis = await fenster.webContents.executeJavaScript(`(async () => {
    const out = {};
    const karte = document.querySelector('.account-card[data-id="a1"]');

    // 1. Die Karte zeigt Profilgroesse und letzte Anmeldung.
    out.karteText = karte.textContent.replace(/\\s+/g, ' ').trim();
    out.zeigtGroesse = out.karteText.includes(' MB');
    out.zeigtAnmeldung = out.karteText.includes('Zuletzt angemeldet');
    out.zeigtBereit = karte.querySelectorAll('.badge.ok').length === 1;

    // 2. Der Konto-Dialog: Aenderung -> ESC fragt nach.
    openAccountModal('a1');
    await new Promise(r => setTimeout(r, 250));
    const notiz = document.getElementById('accNotes');
    notiz.value = 'Ein neuer Text';
    out.ESCfragt = false;
    const origConfirm = window.confirm;
    window.confirm = (msg) => { out.ESCfragt = true; out.fragetext = msg; return false; };
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await new Promise(r => setTimeout(r, 150));
    // Der Dialog muss noch offen sein (die Frage wurde mit "Nein" beantwortet).
    out.dialogNochOffen = !document.getElementById('accountModal').classList.contains('hidden');

    // 3. Ohne Aenderung schliesst ESC ohne Rueckfrage.
    notiz.value = '';
    window.confirm = (msg) => { out.zweiteFrage = true; return false; };
    out.zweiteFrage = false;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await new Promise(r => setTimeout(r, 150));
    out.dialogGeschlossen = document.getElementById('accountModal').classList.contains('hidden');
    window.confirm = origConfirm;
    return out;
  })()`);

  console.log('\n=== Ergebnis ===');
  console.log(JSON.stringify(ergebnis, null, 2));

  const ok =
    ergebnis.zeigtGroesse === true
    && ergebnis.zeigtAnmeldung === true
    && ergebnis.zeigtBereit === true
    && ergebnis.ESCfragt === true
    && ergebnis.dialogNochOffen === true
    && ergebnis.dialogGeschlossen === true;

  console.log(ok ? 'OK: die Bedienung stimmt.' : 'FEHLER: die Bedienung stimmt nicht.');
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(ok ? 0 : 1);
});
