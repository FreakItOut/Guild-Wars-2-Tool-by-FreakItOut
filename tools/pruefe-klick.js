// ============================================================
// Prueft, ob die Oberflaeche nach dem Start bedienbar bleibt
// ============================================================
// Laeuft in Electron mit der echten Oberflaeche. GW2 wird durch
// cmd.exe ersetzt.
//
// Geprueft wird: Nach einem Klick auf "Start" funktionieren weitere
// Klicks weiterhin - der Start-Knopf wird nicht dauerhaft gesperrt
// und die Oberflaeche bleibt bedienbar.
if (!process.versions.electron) {
  console.log('Dieses Skript braucht Electron: electron tools/pruefe-klick.js');
  process.exit(2);
}

const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const fehler = [];
const rendererFehler = [];

// --- Testumgebung ------------------------------------------------------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2klick-'));
const datenDir = path.join(tmp, 'tool');
const gw2Dir = path.join(tmp, 'Guild Wars 2');
fs.mkdirSync(datenDir, { recursive: true });
fs.mkdirSync(gw2Dir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;

const profilName = 'Local - Testkonto.dat';
fs.writeFileSync(path.join(datenDir, profilName), 'PROFIL'.padEnd(100000, 'x'), 'utf8');
fs.writeFileSync(path.join(gw2Dir, 'Local.dat'), 'LOCAL'.padEnd(100000, 'y'), 'utf8');

fs.writeFileSync(path.join(datenDir, 'config.json'), JSON.stringify({
  gw2Exe: process.env.ComSpec || 'C:\\Windows\\System32\\cmd.exe',
  extraArgs: '/c ping -n 4 127.0.0.1',
  blishExe: '', launchBlish: false, saveProfileOnExit: true,
  credentialLoginDelayMs: 500, useAutologin: false,
  accounts: [{
    id: 'test-id', name: 'Testkonto', profileFile: profilName,
    email: 'test@example.com', 
  }],
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

function pruef(was, ok, extra) {
  console.log((ok ? '  OK   ' : '  FEHL ') + was + (extra ? '  [' + extra + ']' : ''));
  if (!ok) fehler.push(was + (extra ? ' [' + extra + ']' : ''));
}

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 3500));

  const fenster = BrowserWindow.getAllWindows()[0];
  if (!fenster) { console.log('Kein Fenster'); app.exit(1); return; }
  fenster.webContents.on('console-message', (_e, _l, msg) => {
    if (/Error|Exception|undefined is not|cannot read/i.test(msg)) rendererFehler.push(msg);
  });

  const auswerten = (code) => fenster.webContents.executeJavaScript(code);

  console.log('--- Vor dem Start ---');
  let zustand = JSON.parse(await auswerten(`JSON.stringify({
    startKnopf: !!document.querySelector('[data-action="start"]'),
    startDeaktiviert: (document.querySelector('[data-action="start"]')||{}).disabled,
    stopDeaktiviert: (document.querySelector('[data-action="stop"]')||{}).disabled,
    karten: document.querySelectorAll('.account-card').length,
    fehlerBanner: !!document.getElementById('errBanner'),
  })`));
  pruef('die Konto-Karte ist da', zustand.karten === 1, JSON.stringify(zustand));
  pruef('der Start-Knopf ist aktiv', zustand.startDeaktiviert === false);

  // --- Start klicken ----------------------------------------------------
  console.log('--- Start wird geklickt ---');
  await auswerten(`document.querySelector('[data-action="start"]').click(); 'ok'`);
  await new Promise(r => setTimeout(r, 1200));

  zustand = JSON.parse(await auswerten(`JSON.stringify({
    startDeaktiviert: (document.querySelector('[data-action="start"]')||{}).disabled,
    stopDeaktiviert: (document.querySelector('[data-action="stop"]')||{}).disabled,
    fehlerBanner: !!document.getElementById('errBanner'),
    bannerText: (document.getElementById('errBanner')||{}).textContent || '',
    protokoll: (document.getElementById('logBox')||{}).textContent || '',
  })`));
  pruef('der Start-Knopf ist waehrend des Laufs gesperrt', zustand.startDeaktiviert === true);
  pruef('der Stop-Knopf ist waehrend des Laufs aktiv', zustand.stopDeaktiviert === false);
  pruef('kein Fehlerbanner beim Start', !zustand.fehlerBanner, zustand.bannerText.slice(0, 160));

  // --- Warten, bis GW2 beendet ist --------------------------------------
  console.log('--- Warten auf das Beenden ---');
  await new Promise(r => setTimeout(r, 8000));

  zustand = JSON.parse(await auswerten(`JSON.stringify({
    startDeaktiviert: (document.querySelector('[data-action="start"]')||{}).disabled,
    stopDeaktiviert: (document.querySelector('[data-action="stop"]')||{}).disabled,
    fehlerBanner: !!document.getElementById('errBanner'),
    bannerText: (document.getElementById('errBanner')||{}).textContent || '',
    status: (statuses['test-id']||{}).state || '',
    protokoll: ((document.getElementById('logBox')||{}).textContent || '').slice(-300),
  })`));
  pruef('der Status ist wieder "stopped"', zustand.status === 'stopped', 'Status: ' + zustand.status);
  pruef('der Start-Knopf ist wieder aktiv', zustand.startDeaktiviert === false,
    'disabled=' + zustand.startDeaktiviert);
  pruef('der Stop-Knopf ist wieder gesperrt', zustand.stopDeaktiviert === true);
  pruef('kein Fehlerbanner', !zustand.fehlerBanner, zustand.bannerText.slice(0, 200));

  // --- Funktioniert ein weiterer Klick? ---------------------------------
  console.log('--- weiterer Klick (Health-Check) ---');
  const vorher = JSON.parse(await auswerten(`JSON.stringify({
    laenge: (document.getElementById('logBox')||{}).textContent.length })`));
  await auswerten(`document.querySelector('[data-action="health"]').click(); 'ok'`);
  await new Promise(r => setTimeout(r, 1500));
  const nachher = JSON.parse(await auswerten(`JSON.stringify({
    laenge: (document.getElementById('logBox')||{}).textContent.length })`));
  pruef('der Health-Knopf reagiert noch', nachher.laenge > vorher.laenge,
    'Log: ' + vorher.laenge + ' -> ' + nachher.laenge);

  // --- Und noch einmal starten? ------------------------------------------
  console.log('--- zweiter Start ---');
  await auswerten(`document.querySelector('[data-action="start"]').click(); 'ok'`);
  await new Promise(r => setTimeout(r, 2500));
  zustand = JSON.parse(await auswerten(`JSON.stringify({
    fehlerBanner: !!document.getElementById('errBanner'),
    bannerText: (document.getElementById('errBanner')||{}).textContent || '',
    status: (statuses['test-id']||{}).state || '',
    startDeaktiviert: (document.querySelector('[data-action="start"]')||{}).disabled,
  })`));
  pruef('der zweite Start meldet keinen Fehler', !zustand.fehlerBanner, zustand.bannerText.slice(0, 200));
  pruef('der zweite Start startet GW2 wirklich',
    zustand.status === 'running' || zustand.status === 'login',
    'Status: ' + zustand.status);

  console.log('--- Renderer-Fehler ---');
  if (rendererFehler.length) {
    for (const f of rendererFehler) console.log('  ! ' + f);
    fehler.push('Renderer-Fehler: ' + rendererFehler.length);
  } else {
    console.log('  keine');
  }

  console.log(fehler.length ? ('FEHLER: ' + fehler.length) : 'Alle Prüfungen bestanden.');
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(fehler.length ? 1 : 0);
});
