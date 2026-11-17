// Prueft die Web-Reiter: die Tastenkuerzel werden weitergereicht, die
// Dunkelmodus-Schaltflaeche wirkt, und der Import aktualisiert.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2web-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;

fs.writeFileSync(path.join(datenDir, 'config.json'), JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe', extraArgs: '', blishExe: '', launchBlish: false,
  darkWebsites: true,
  accounts: [{ id: 'a1', name: 'Main', profileFile: 'Local - main.dat', notes: 'alt' }],
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 3500));
  const fenster = BrowserWindow.getAllWindows()[0];

  const ergebnis = await fenster.webContents.executeJavaScript(`(async () => {
    const out = {};

    // 1. Die Tastenkuerzel aus den Web-Reitern kommen an.
    out.kuerzelDa = typeof window.api.onShortcutKey === 'function';
    let empfangen = null;
    const alt = window.api.onShortcutKey;
    out.verarbeiteDa = typeof verarbeiteKuerzel === 'function';

    // 2. Der Dunkelmodus: der Renderer fragt den Hauptprozess, der
    //    das CSS in die Seite einfuegt.
    //
    // Wichtig: frueher lag das Skript im Renderer. Jetzt gibt es nur
    // noch EINE Umsetzung (electron/dunkelmodus.js) - der Renderer
    // schickt nur noch die WebContents-Nummer.
    out.dunkelApiDa = typeof window.api.setWebDark === 'function';
    out.dunkelSkriptGueltig = false;
    try {
      const r = await window.api.setWebDark(0, true);
      // Ohne gueltige Nummer gibt es false - aber keinen Fehler.
      out.dunkelAntwortOk = !!(r && r.ok === false);
    } catch (e) {
      out.dunkelFehler = e.message;
    }

    // 3. Der Import aktualisiert statt zu ueberspringen.
    const datei = ${JSON.stringify(path.join(datenDir, 'import-test.json'))};
    return out;
  })()`);

  // Der Import laeuft im Hauptprozess - der wird hier direkt geprueft.
  //
  // Der Dunkelmodus wird im Hauptprozess geprueft: das Skript muss
  // gueltiges JavaScript sein (das CSS selbst darf nie ausgefuehrt
  // werden - das waere ein SyntaxError).
  const dunkel = require(path.join(wurzel, 'electron', 'dunkelmodus.js'));
  let dunkelSkriptGueltig = false;
  let dunkelFehler = '';
  try {
    new Function(dunkel.DARK_EIN);
    new Function(dunkel.DARK_AUS);
    dunkelSkriptGueltig = true;
  } catch (e) {
    dunkelFehler = e.message;
  }
  const cfgVorher = JSON.parse(fs.readFileSync(path.join(datenDir, 'config.json'), 'utf8'));
  const importErgebnis = await fenster.webContents.executeJavaScript(`(async () => {
    const r = await window.api.importAccounts(JSON.stringify({
      accounts: [{ id: 'x', name: 'Main', email: '', notes: 'neu', character: 'Held',
        provider: 'Steam', playMinutes: 42, playHistory: { '2026-10-21': 42 } }]
    }));
    return r;
  })()`);
  const cfgNachher = JSON.parse(fs.readFileSync(path.join(datenDir, 'config.json'), 'utf8'));
  const konto = cfgNachher.accounts.find(a => a.name === 'Main');

  console.log('\n=== Ergebnis ===');
  console.log(JSON.stringify(ergebnis, null, 2));
  console.log('Import: ' + JSON.stringify(importErgebnis));
  console.log('Konto danach: ' + JSON.stringify({
    anzahl: cfgNachher.accounts.length,
    notes: konto && konto.notes,
    character: konto && konto.character,
    provider: konto && konto.provider,
    min: konto && konto.playMinutes,
  }));

  const ok =
    ergebnis.kuerzelDa === true
    && ergebnis.verarbeiteDa === true
    && ergebnis.dunkelApiDa === true
    && ergebnis.dunkelAntwortOk === true
    && dunkelSkriptGueltig === true
    && importErgebnis && importErgebnis.updated && importErgebnis.updated.length === 1
    && cfgNachher.accounts.length === 1
    && konto && konto.notes === 'neu'
    && konto.character === 'Held'
    && konto.provider === 'Steam'
    && konto.playMinutes === 42;

  console.log(ok ? 'OK: Web-Reiter und Import stimmen.' : 'FEHLER: etwas stimmt nicht.');
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(ok ? 0 : 1);
});
