// Prueft die neuen Oberflaechen-Teile aus Runde 14:
//   - der Dialog mit den Tastenkuerzeln
//   - die neuen Felder im Konto-Dialog (Argumente, Verzoegerung)
//   - der Neustart-Knopf auf der Karte
//   - die Speicherplatz-Uebersicht und die GW2-Version in den Einstellungen
//   - der Papierkorb: alle wiederherstellen
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2r14-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;

const configDatei = path.join(datenDir, 'config.json');
fs.writeFileSync(configDatei, JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe', extraArgs: '', blishExe: '', launchBlish: false,
  accounts: [
    { id: 'a1', name: 'TestKonto', profileFile: 'Local - TestKonto.dat' },
  ],
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 3500));
  const fenster = BrowserWindow.getAllWindows()[0];

  const ergebnis = await fenster.webContents.executeJavaScript(`(async () => {
    const out = {};

    // 1. Der Dialog mit den Tastenkuerzeln.
    const knopf = document.getElementById('btnShortcuts');
    out.knopfDa = !!knopf;
    if (knopf) knopf.click();
    await new Promise(r => setTimeout(r, 200));
    const modal = document.getElementById('shortcutModal');
    out.modalOffen = modal ? !modal.classList.contains('hidden') : false;
    const zeilen = document.querySelectorAll('#shortcutList tr');
    out.zeilen = zeilen.length;
    out.enthaeltStrgR = document.getElementById('shortcutList').textContent.includes('Strg+R');
    out.enthaeltAlt0 = document.getElementById('shortcutList').textContent.includes('Alt+0');
    const schliessen = document.getElementById('shortcutClose');
    if (schliessen) schliessen.click();
    await new Promise(r => setTimeout(r, 200));
    out.modalZu = modal ? modal.classList.contains('hidden') : false;

    // 2. Die neuen Felder im Konto-Dialog.
    openAccountModal('a1');
    await new Promise(r => setTimeout(r, 200));
    const argsFeld = document.getElementById('accExtraArgs');
    const delayFeld = document.getElementById('accCredDelay');
    out.argsDa = !!argsFeld;
    out.delayDa = !!delayFeld;
    if (argsFeld) argsFeld.value = '-maploadinfo';
    if (delayFeld) delayFeld.value = '15000';
    document.getElementById('accSave').click();
    await new Promise(r => setTimeout(r, 700));
    const cfg = await window.api.getConfig();
    const acc = cfg.accounts.find(a => a.id === 'a1');
    out.argsGespeichert = acc ? (acc.extraArgs || '') : '';
    out.delayGespeichert = acc ? String(acc.credDelayMs || '') : '';

    // 3. Der Neustart-Knopf auf der Karte.
    const karte = document.querySelector('.account-card[data-id="a1"]');
    out.karteDa = !!karte;
    out.neustartDa = !!(karte && karte.querySelector('[data-action="restart"]'));

    // 4. Die Einstellungen: Speicherplatz und GW2-Version.
    openSettings();
    await new Promise(r => setTimeout(r, 900));
    const speicher = document.getElementById('setStorageInfo');
    out.speicherDa = !!speicher;
    out.speicherText = speicher ? speicher.textContent.trim() : '';
    const version = document.getElementById('setGw2VersionInfo');
    out.versionDa = !!version;
    document.getElementById('setCancel').click();
    await new Promise(r => setTimeout(r, 200));

    // 5. Der Papierkorb: ein Konto loeschen und alle zurueckholen.
    const cfg2 = await window.api.getConfig();
    await window.api.updateAccount({ id: 'a1', name: 'TestKonto' });
    await window.api.deleteAccount('a1');
    await new Promise(r => setTimeout(r, 300));
    const muell = await window.api.listTrash();
    out.imPapierkorb = muell && muell.konten ? muell.konten.length : 0;
    const alle = await window.api.restoreAllAccounts();
    out.wiederhergestellt = alle && alle.ok ? alle.anzahl : -1;
    const cfg3 = await window.api.getConfig();
    out.wiederDa = (cfg3.accounts || []).some(a => a.id === 'a1' && !a.deletedAt);

    return out;
  })()`);

  console.log('\n=== Ergebnis ===');
  console.log(JSON.stringify(ergebnis, null, 2));

  const ok =
    ergebnis.knopfDa === true
    && ergebnis.modalOffen === true
    && ergebnis.modalZu === true
    && ergebnis.zeilen >= 8
    && ergebnis.enthaeltStrgR === true
    && ergebnis.enthaeltAlt0 === true
    && ergebnis.argsDa === true
    && ergebnis.delayDa === true
    && ergebnis.argsGespeichert === '-maploadinfo'
    && ergebnis.delayGespeichert === '15000'
    && ergebnis.karteDa === true
    && ergebnis.speicherDa === true
    && ergebnis.speicherText.length > 0
    && ergebnis.versionDa === true
    && ergebnis.imPapierkorb === 1
    && ergebnis.wiederhergestellt === 1
    && ergebnis.wiederDa === true;

  console.log('\n' + (ok ? 'BESTANDEN: die neuen Oberflaechen-Teile stimmen' : 'FEHLGESCHLAGEN'));
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(ok ? 0 : 1);
});
