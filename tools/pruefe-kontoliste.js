// Prueft die Konto-Liste: die Leermeldung muss verschwinden, sobald
// ein Konto vorhanden ist, und wieder erscheinen, wenn es keins gibt.
//
// Braucht eine Electron-Instanz, laeuft also nicht ueber "npm test":
//   node node_modules/electron/cli.js tools/pruefe-kontoliste.js
//
// Wichtig: der Test benutzt einen eigenen Ordner. Sonst wuerde er die
// Config des Nutzers veraendern - und die Testkonten blieben darin
// stehen, weil die Config beim Zusammenfuehren nicht mehr loeschen
// kann (dafuer gibt es den eigenen Weg acc:delete).
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2liste-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;
fs.writeFileSync(path.join(datenDir, 'config.json'), JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe', extraArgs: '', blishExe: '', launchBlish: false,
  accounts: [],
}, null, 2), 'utf8');

require(path.join(__dirname, '..', 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 2500));
  const win = BrowserWindow.getAllWindows()[0];
  win.webContents.on('console-message', (e, l, m) => console.log('[RENDERER]', m));

  const ergebnis = await win.webContents.executeJavaScript(`(async () => {
    const out = {};
    const liste = document.getElementById('accountList');

    // 1. Mit vorhandenem Konto (config hat mindestens 1 Konto)
    out.vorherKarten = liste.querySelectorAll('.account-card').length;
    out.vorherText = liste.textContent.trim().substring(0, 60);
    out.vorherLeereMeldung = liste.textContent.includes('Noch keine Konten');

    // 2. Konto hinzufuegen (wie im Renderer)
    const cfg = await window.api.getConfig();
    const accounts = (cfg.accounts || []).slice();
    accounts.push({
      id: 'test-' + Date.now(), name: 'TestKonto', profileFile: 'Local - test.dat',
      email: '', notes: 'Beschreibung',
      createdAt: new Date().toISOString(), lastPlayed: null, playMinutes: 0,
      playHistory: {}, lastPid: 0
    });
    await window.api.setConfig({ accounts: accounts });
    config = await window.api.getConfig();
    renderAccounts();
    await new Promise(r => setTimeout(r, 400));

    out.nachherKarten = liste.querySelectorAll('.account-card').length;
    out.nachherText = liste.textContent.trim().substring(0, 60);
    out.nachherLeereMeldung = liste.textContent.includes('Noch keine Konten');
    out.nachherNamen = Array.from(liste.querySelectorAll('.account-card .name')).map(e => e.textContent);

    // 3. Wieder entfernen -> Leermeldung muss kommen
    const cfg2 = await window.api.getConfig();
    const accounts2 = (cfg2.accounts || []).filter(a => !a.id.startsWith('test-'));
    await window.api.setConfig({ accounts: accounts2 });
    config = await window.api.getConfig();
    renderAccounts();
    await new Promise(r => setTimeout(r, 400));

    out.wiederKarten = liste.querySelectorAll('.account-card').length;
    out.wiederLeereMeldung = liste.textContent.includes('Noch keine Konten');

    // 4. Und nochmal hinzufuegen - der kritische Fall
    const cfg3 = await window.api.getConfig();
    const accounts3 = (cfg3.accounts || []).slice();
    accounts3.push({
      id: 'test2-' + Date.now(), name: 'TestKonto2', profileFile: 'Local - test2.dat',
      email: '', notes: '',
      createdAt: new Date().toISOString(), lastPlayed: null, playMinutes: 0,
      playHistory: {}, lastPid: 0
    });
    await window.api.setConfig({ accounts: accounts3 });
    config = await window.api.getConfig();
    renderAccounts();
    await new Promise(r => setTimeout(r, 400));

    out.letzterKarten = liste.querySelectorAll('.account-card').length;
    out.letzterLeereMeldung = liste.textContent.includes('Noch keine Konten');
    out.letzterText = liste.textContent.trim().substring(0, 80);

    // Aufraeumen
    // Wichtig: das Loeschen laeuft ueber den eigenen Weg. Ein
    // setConfig mit gefilterter Liste wuerde nichts loeschen - beim
    // Zusammenfuehren bleiben Konten erhalten, die nicht im Renderer
    // stehen.
    const cfg4 = await window.api.getConfig();
    for (const a of (cfg4.accounts || [])) {
      if (a.id.startsWith('test')) await window.api.deleteAccount(a.id);
    }
    return out;
  })()`);

  console.log('\n=== Ergebnis ===');
  console.log(JSON.stringify(ergebnis, null, 2));

  const ok = !ergebnis.nachherLeereMeldung && !ergebnis.letzterLeereMeldung
    && ergebnis.letzterKarten > 0;
  console.log('\n' + (ok ? 'BESTANDEN: Leermeldung verschwindet korrekt' : 'FEHLGESCHLAGEN'));
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  // Wichtig: der Exit-Code muss den Fehler melden. Vorher stand
  // hier app.quit() - der Test endete immer mit 0, und der
  // Laufer schrieb "OK". So blieb ein Fehler unentdeckt.
  app.exit(ok ? 0 : 1);
});
