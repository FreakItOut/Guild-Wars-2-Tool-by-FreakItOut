// Erzeugt echte Screenshots der aktuellen App fuer die README.
//
// Aufruf (aus dem Projektordner):
//   node_modules\.bin\electron.cmd tools/erzeuge-screenshots.js
//
// Die App laeuft dabei mit einem eigenen, temporaeren Datenordner. Die
// Demo-Config enthaelt nur fiktive Konten (keine E-Mail-Adressen, keine
// Passwoerter, keine API-Schluessel). Die Bilder landen unter
// docs/screenshots/ und werden bei jedem Lauf ueberschrieben.
const { app, BrowserWindow } = require('electron');
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const zielOrdner = path.join(wurzel, 'docs', 'screenshots');
// Bevorzugt unter C:\Users\Public, damit in den Screenshots kein
// persoenlicher Windows-Benutzername im Pfad steht.
const tempBasis = process.env.PUBLIC || os.tmpdir();
const tmp = fs.mkdtempSync(path.join(tempBasis, 'gw2-screenshots-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
fs.mkdirSync(zielOrdner, { recursive: true });

// Wie in den Oberflaechen-Tests: eigene Config, eigene App-Daten.
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;

// Auf jedem Bildschirm dieselbe Pixelgroesse (1280x800 statt z.B. 1600x1000
// bei 125 % Windows-Skalierung).
app.commandLine.appendSwitch('force-device-scale-factor', '1');

const warten = (ms) => new Promise(r => setTimeout(r, ms));

function tagVor(tage) {
  const d = new Date();
  d.setDate(d.getDate() - tage);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-'
    + String(d.getDate()).padStart(2, '0');
}

function zeitVor(tage, stunde, minute) {
  const d = new Date();
  d.setDate(d.getDate() - tage);
  d.setHours(stunde, minute, 0, 0);
  return d.toISOString();
}

function demoKonten() {
  const basis = [
    {
      id: 'demo-falke',
      name: 'Falke',
      profileFile: 'Local - Falke.dat',
      profileSize: 64880640,
      character: 'Falknerin Mira',
      spielzeit: 18642,
      letzteTage: 1,
      letzteMinuten: 95,
      notiz: 'Hauptkonto · PvE & Fraktale',
      tags: ['Hauptkonto', 'PvE'],
      historie: [135, 95, 0, 180, 60, 0, 110],
      sitzungen: [
        { tage: 1, stunde: 22, minute: 10, minuten: 95, charakter: 'Falknerin Mira' },
        { tage: 3, stunde: 21, minute: 40, minuten: 180, charakter: 'Falknerin Mira' },
      ],
    },
    {
      id: 'demo-graphit',
      name: 'Graphit',
      profileFile: 'Local - Graphit.dat',
      profileSize: 63963136,
      character: 'Steinwache Toran',
      spielzeit: 9740,
      letzteTage: 2,
      letzteMinuten: 142,
      notiz: 'Twink · WvW',
      tags: ['Twink', 'WvW'],
      historie: [45, 0, 142, 70, 0, 120, 0],
      sitzungen: [
        { tage: 2, stunde: 20, minute: 5, minuten: 142, charakter: 'Steinwache Toran' },
        { tage: 5, stunde: 19, minute: 30, minuten: 120, charakter: 'Steinwache Toran' },
      ],
    },
    {
      id: 'demo-abendrot',
      name: 'Abendrot',
      profileFile: 'Local - Abendrot.dat',
      profileSize: 65536000,
      character: 'Dämmerlicht Ylva',
      spielzeit: 5125,
      letzteTage: 4,
      letzteMinuten: 48,
      notiz: 'Saisonkonto · Raids',
      tags: ['Raid'],
      historie: [0, 48, 0, 30, 95, 0, 60],
      sitzungen: [
        { tage: 4, stunde: 21, minute: 15, minuten: 48, charakter: 'Dämmerlicht Ylva' },
        { tage: 6, stunde: 20, minute: 45, minuten: 60, charakter: 'Dämmerlicht Ylva' },
      ],
    },
  ];

  return basis.map(k => {
    const historie = {};
    k.historie.forEach((min, i) => { if (min > 0) historie[tagVor(i)] = min; });
    const profileSavedAt = zeitVor(k.letzteTage, 22, 30);
    return {
      id: k.id,
      name: k.name,
      profileFile: k.profileFile,
      profileSize: k.profileSize,
      profileSavedAt,
      email: '',
      notes: k.notiz,
      tags: k.tags,
      character: k.character,
      provider: '',
      createdAt: zeitVor(120, 12, 0),
      lastPlayed: zeitVor(k.letzteTage, 21, 0),
      lastLogin: zeitVor(k.letzteTage, 20, 30),
      playMinutes: k.spielzeit,
      playHistory: historie,
      lastSession: { minutes: k.letzteMinuten, character: k.character, crashed: false },
      sessions: k.sitzungen.map(s => ({
        endedAt: zeitVor(s.tage, s.stunde, s.minute),
        minutes: s.minuten,
        character: s.charakter,
        crashed: false,
      })),
      lastPid: 0,
    };
  });
}

const config = {
  configVersion: 4,
  setupDone: true,
  lang: 'de',
  gw2Exe: 'C:\\Program Files\\Guild Wars 2\\Gw2-64.exe',
  extraArgs: '-windowed',
  steamAppId: '1284210',
  blishExe: '',
  launchBlish: false,
  saveProfileOnExit: true,
  setWindowTitle: true,
  windowPlacement: 'off',
  windowMonitor: 0,
  autoRetryLogin: false,
  useAutologin: false,
  darkWebsites: true,
  popupModus: 'blockieren',
  provider: '',
  apiKeyEnc: null,
  accounts: demoKonten(),
  activeAccountId: 'demo-falke',
  notifyEnabled: true,
  notifySound: true,
  bossWarnMinutes: 5,
  autostart: false,
  startMinimized: false,
  globalHotkeys: true,
  backupScheduleEnabled: true,
  backupScheduleDays: 1,
  updateChannel: 'stable',
  lockEnabled: false,
  lockHash: '',
  heatmapDays: 7,
  ownEvents: [],
  ownSites: [],
  eventFavorites: [],
  eventLeads: {},
  priceAlerts: [],
  discordWebhook: '',
  discordNotify: false,
};

fs.writeFileSync(path.join(datenDir, 'config.json'), JSON.stringify(config, null, 2), 'utf8');
fs.writeFileSync(path.join(datenDir, 'theme.json'), JSON.stringify({
  accent: '#d81f26', surface: '#0b0c0e', mode: 'dark',
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

// Dafuer sorgen, dass das Fenster auch dann weiter zeichnet, wenn es
// von anderen Fenstern verdeckt ist. Sonst liefert capturePage unter
// Windows manchmal noch das vorherige Bild (z.B. beim Dialog).
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-features',
  'CalculateNativeWinOcclusion,WebRTC,WebRtcHideLocalIpsWithMdns');

async function warteAufFenster() {
  const ende = Date.now() + 20000;
  while (Date.now() < ende) {
    const fenster = BrowserWindow.getAllWindows().find(w => !w.isDestroyed());
    if (fenster) return fenster;
    await warten(100);
  }
  throw new Error('Das Hauptfenster wurde nicht erstellt.');
}

async function js(win, quelltext) {
  return win.webContents.executeJavaScript(quelltext, true);
}

async function warteBis(win, pruefung, beschreibung, timeoutMs) {
  const ende = Date.now() + (timeoutMs || 15000);
  let letzter = null;
  while (Date.now() < ende) {
    try {
      letzter = await js(win, pruefung);
      if (letzter && letzter.ok) return letzter;
    } catch (e) {
      letzter = { ok: false, fehler: e && e.message ? e.message : String(e) };
    }
    await warten(150);
  }
  throw new Error('Nicht bereit (' + beschreibung + '): ' + JSON.stringify(letzter));
}

async function frischZeichnen(win) {
  try { win.webContents.invalidate(); } catch (e) { /* egal */ }
  try {
    await js(win, `new Promise(r => {
      let fertig = false;
      const los = () => { if (!fertig) { fertig = true; r(true); } };
      requestAnimationFrame(() => requestAnimationFrame(los));
      setTimeout(los, 600);
    })`);
  } catch (e) {
    await warten(250);
  }
  // Ein erster capturePage stubsst das Zeichnen an; der zweite liefert
  // dann sicher den aktuellen Stand (nicht das vorherige Bild).
  try { await win.webContents.capturePage(); } catch (e) { /* egal */ }
  try { win.webContents.invalidate(); } catch (e) { /* egal */ }
  await warten(160);
}

async function aufnehmen(win, dateiname) {
  await frischZeichnen(win);
  const bild = await win.webContents.capturePage();
  const groesse = bild.getSize();
  const png = bild.toPNG();
  if (!png || png.length < 10000) {
    throw new Error('Screenshot ' + dateiname + ' ist leer oder zu klein (' + (png ? png.length : 0) + ' Bytes).');
  }
  const ziel = path.join(zielOrdner, dateiname);
  fs.writeFileSync(ziel, png);
  const kb = (png.length / 1024).toFixed(0);
  console.log('  ' + path.relative(wurzel, ziel) + ': ' + groesse.width + 'x' + groesse.height + ', ' + kb + ' KB');
}

async function lauf() {
  const win = await warteAufFenster();
  try { win.webContents.setBackgroundThrottling(false); } catch (e) { /* egal */ }
  win.setResizable(true);
  win.setContentSize(1280, 800);
  win.center();
  win.setAlwaysOnTop(true);
  win.show();
  win.focus();
  try { win.moveTop(); } catch (e) { /* egal */ }

  // Warten, bis die Oberflaeche wirklich steht: Kontokarten gezeichnet,
  // Tagesuebersicht geladen, Assistent und Sperre geschlossen.
  await warteBis(win, `(() => {
    const sichtbar = (id) => {
      const el = document.getElementById(id);
      return !!(el && !el.classList.contains('hidden'));
    };
    const karten = document.querySelectorAll('#accountList .account-card').length;
    const konten = (typeof config !== 'undefined' && config && Array.isArray(config.accounts))
      ? config.accounts.length : -1;
    const daily = document.getElementById('dailyBox');
    const dailyText = daily ? daily.textContent.trim() : '';
    const dark = document.body.classList.contains('dark-mode')
      || !document.body.classList.contains('light-mode');
    return {
      ok: document.readyState === 'complete'
        && konten > 0 && karten === konten
        && !!dailyText && !dailyText.includes('Wird geladen')
        && !sichtbar('setupModal') && !sichtbar('lockScreen')
        && !document.getElementById('errBanner')
        && dark,
      karten, konten, dailyText, bereit: document.readyState,
    };
  })()`, 'Kontoliste und Tagesuebersicht');

  await js(win, `(async () => {
    document.querySelector('.tab-btn[data-view="accounts"]').click();
    const bereiche = document.querySelectorAll('.accounts, .sidebar');
    bereiche.forEach(el => { el.scrollTop = 0; });
    await new Promise(r => setTimeout(r, 350));
    return true;
  })()`);

  console.log('\nScreenshots:');
  await aufnehmen(win, 'main-dark.png');

  // Einstellungsdialog: eine fiktive Sicherung anlegen, damit die Liste
  // nicht leer aussieht. Dann auf "Sicherung, Papierkorb" filtern - so
  // bleiben Titel, Suchfeld und der Bereich "Sicherung, Papierkorb &
  // Protokoll" sauber lesbar im Ausschnitt.
  const einstellungen = await js(win, `(async () => {
    try { await window.api.createBackup(); } catch (e) { /* Sicherung ist nur Deko */ }
    document.getElementById('btnSettings').click();
    await new Promise(r => setTimeout(r, 700));
    const modal = document.getElementById('settingsModal');
    const karte = modal.querySelector('.modal-card');
    const suche = document.getElementById('setSearch');
    suche.value = 'Sicherung, Papierkorb';
    suche.dispatchEvent(new Event('input', { bubbles: true }));
    karte.scrollTop = 0;
    await new Promise(r => setTimeout(r, 350));
    const titel = (s) => {
      const t = s.querySelector('.sec-title');
      return t ? t.textContent.trim() : '';
    };
    const sichtbar = Array.from(modal.querySelectorAll('.sec'))
      .filter(s => !s.classList.contains('hidden'));
    const ziel = sichtbar.find(s => titel(s).startsWith('Sicherung, Papierkorb'));
    const kR = karte.getBoundingClientRect();
    const sR = ziel ? ziel.getBoundingClientRect() : null;
    return {
      ok: !modal.classList.contains('hidden')
        && sichtbar.length === 1 && !!ziel
        && sR.top >= kR.top && sR.top < kR.bottom
        && document.getElementById('setSearchInfo').textContent.includes('1'),
      titel: ziel ? titel(ziel) : '',
      sichtbar: sichtbar.map(titel),
      suchInfo: document.getElementById('setSearchInfo').textContent,
      suchfeld: suche.value,
      scrollTop: Math.round(karte.scrollTop),
      hoehe: Math.round(kR.height),
    };
  })()`);
  if (!einstellungen.ok) throw new Error('Einstellungsdialog nicht bereit: ' + JSON.stringify(einstellungen));
  console.log('  Einstellungen: Bereich "' + einstellungen.titel + '", Filter "'
    + einstellungen.suchfeld + '" (' + einstellungen.suchInfo + ')');
  await aufnehmen(win, 'einstellungen.png');

  // Dialog schliessen und in den hellen Modus wechseln (ueber die
  // vorhandene Theme-Umschaltung).
  const hell = await js(win, `(async () => {
    const cancel = document.getElementById('setCancel');
    if (cancel) cancel.click();
    await new Promise(r => setTimeout(r, 150));
    document.getElementById('btnThemeToggle').click();
    for (let i = 0; i < 40; i++) {
      if (document.body.classList.contains('light-mode')) break;
      await new Promise(r => setTimeout(r, 100));
    }
    await new Promise(r => setTimeout(r, 300));
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    const modalZu = document.getElementById('settingsModal').classList.contains('hidden');
    return {
      ok: document.body.classList.contains('light-mode') && bg.toLowerCase() === '#eef1f4' && modalZu,
      bg, modalZu,
    };
  })()`);
  if (!hell.ok) throw new Error('Heller Modus nicht aktiv: ' + JSON.stringify(hell));
  await js(win, `(async () => {
    document.querySelectorAll('.accounts, .sidebar').forEach(el => { el.scrollTop = 0; });
    await new Promise(r => setTimeout(r, 350));
    return true;
  })()`);
  await aufnehmen(win, 'hell.png');
  console.log('Fertig.');
}

function planeTempAufraeumen() {
  // Erst direkt versuchen (klappt auf Unix, unter Windows meist nicht,
  // weil Chromium Cache-Dateien bis zum Prozessende offen haelt).
  try {
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 1 });
    return;
  } catch (e) { /* Dateien noch gesperrt */ }

  const psPfad = "'" + String(tmp).replace(/'/g, "''") + "'";
  const psBefehl = 'Start-Sleep -Milliseconds 700; '
    + 'for($i=0; $i -lt 60; $i++){ '
    + 'if(-not (Test-Path -LiteralPath ' + psPfad + ')){ break }; '
    + 'Remove-Item -LiteralPath ' + psPfad + ' -Recurse -Force -ErrorAction SilentlyContinue; '
    + 'Start-Sleep -Milliseconds 200 }';

  if (process.platform === 'win32') {
    // Ueber WMI starten: so laeuft der Raeum-Helfer ausserhalb des
    // Electron-Prozessbaums und loescht den Ordner, sobald Electron
    // beendet ist und Windows die Dateisperren freigegeben hat.
    try {
      const enc = Buffer.from(psBefehl, 'utf16le').toString('base64');
      const cmd = 'powershell.exe -NoProfile -NonInteractive -WindowStyle Hidden -EncodedCommand ' + enc;
      const psWmi = 'Invoke-CimMethod -ClassName Win32_Process -MethodName Create '
        + '-Arguments @{ CommandLine = ' + "'" + cmd.replace(/'/g, "''") + "' } | Out-Null";
      const r = spawnSync('powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', psWmi],
        { windowsHide: true, timeout: 8000, stdio: 'ignore' });
      if (!r.error && r.status === 0) return;
    } catch (e) { /* unten mit normalem Start versuchen */ }
  }
  try {
    const helfer = spawn('powershell.exe',
      ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', psBefehl],
      { detached: true, stdio: 'ignore', windowsHide: true });
    helfer.unref();
  } catch (e) {
    console.warn('Hinweis: Temp-Ordner konnte nicht aufgeräumt werden: ' + tmp);
  }
}

let beendet = false;
async function beenden(code) {
  if (beendet) return;
  beendet = true;
  planeTempAufraeumen();
  app.exit(code);
}

const notAus = setTimeout(() => {
  console.error('FEHLER: Zeitüberschreitung beim Erzeugen der Screenshots.');
  beenden(1);
}, 60000);
if (notAus.unref) notAus.unref();

process.on('uncaughtException', (e) => {
  console.error('FEHLER: ' + (e && e.stack ? e.stack : e));
  beenden(1);
});
process.on('unhandledRejection', (e) => {
  console.error('FEHLER: ' + (e && e.stack ? e.stack : e));
  beenden(1);
});

app.whenReady().then(async () => {
  let code = 0;
  try {
    await lauf();
  } catch (e) {
    code = 1;
    console.error('FEHLER beim Erzeugen der Screenshots: ' + (e && e.stack ? e.stack : e));
  }
  await beenden(code);
});
