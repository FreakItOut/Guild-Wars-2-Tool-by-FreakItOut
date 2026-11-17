// Prueft den Anmeldeanbieter pro Konto: er muss in der Oberflaeche
// sichtbar, im Dialog aenderbar und in der Datei gespeichert sein.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2prov-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;

const configDatei = path.join(datenDir, 'config.json');
fs.writeFileSync(configDatei, JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe', extraArgs: '', blishExe: '', launchBlish: false,
  accounts: [
    { id: 'a1', name: 'SteamKonto', profileFile: 'Local - SteamKonto.dat', provider: 'Steam' },
    { id: 'a2', name: 'PortalKonto', profileFile: 'Local - PortalKonto.dat' },
  ],
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 3500));
  const fenster = BrowserWindow.getAllWindows()[0];

  const ergebnis = await fenster.webContents.executeJavaScript(`(async () => {
    const out = {};
    const karte = (id) => document.querySelector('.account-card[data-id="' + id + '"]');

    // 1. Die Karte zeigt den Anbieter - aber nur, wenn einer gesetzt ist.
    out.steamText = karte('a1').textContent;
    out.steamAnzeigen = karte('a1').textContent.includes('Anbieter: Steam');
    out.portalOhneAnbieter = !karte('a2').textContent.includes('Anbieter:');

    // 2. Der Konto-Dialog zeigt den gespeicherten Wert.
    openAccountModal('a1');
    await new Promise(r => setTimeout(r, 200));
    const auswahl = document.getElementById('accProvider');
    out.auswahlDa = !!auswahl;
    out.auswahlWert = auswahl ? auswahl.value : '';
    const optionen = auswahl ? Array.from(auswahl.options).map(o => o.value) : [];
    out.optionen = optionen.join(',');

    // 3. Aendern und speichern.
    auswahl.value = 'Epic';
    document.getElementById('accSave').click();
    await new Promise(r => setTimeout(r, 600));
    const cfg = await window.api.getConfig();
    out.gespeichert = cfg.accounts.find(a => a.id === 'a1').provider;
    out.anderesUnberuehrt = cfg.accounts.find(a => a.id === 'a2').provider;

    // 4. Und die Karte zeigt den neuen Wert.
    out.karteNeu = karte('a1').textContent.includes('Anbieter: Epic');
    return out;
  })()`);

  console.log('\n=== Ergebnis ===');
  console.log(JSON.stringify(ergebnis, null, 2));

  const datei = JSON.parse(fs.readFileSync(configDatei, 'utf8'));
  const gespeichert = datei.accounts.find(a => a.id === 'a1').provider;

  const ok =
    ergebnis.steamAnzeigen === true
    && ergebnis.portalOhneAnbieter === true
    && ergebnis.auswahlDa === true
    && ergebnis.auswahlWert === 'Steam'
    && ergebnis.optionen.includes('Steam')
    && ergebnis.gespeichert === 'Epic'
    && !ergebnis.anderesUnberuehrt
    && ergebnis.karteNeu === true
    && gespeichert === 'Epic';

  console.log(ok ? 'OK: der Anmeldeanbieter wird pro Konto gespeichert.' : 'FEHLER: der Anmeldeanbieter stimmt nicht.');
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(ok ? 0 : 1);
});
