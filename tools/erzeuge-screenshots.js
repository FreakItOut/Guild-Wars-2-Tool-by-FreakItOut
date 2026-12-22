// Erzeugt echte Screenshots der gebauten App aus package.json fuer README und Pages.
//
// Voraussetzung: node node_modules/electron-builder/cli.js --win --dir
// Aufruf:      node tools/erzeuge-screenshots.js [--exe <packaged.exe>]
//
// Die Packaged-EXE wird mit einem eigenen Demo- und userData-Ordner sowie
// einem freien CDP-Port gestartet. Es werden keine echten Nutzerdaten
// gelesen oder veraendert und keine zusaetzlichen npm-Pakete benoetigt.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  BILDER,
  CdpVerbindung,
  erzeugeDemoConfig,
  findeFreienPort,
  pruefePng,
  prozessBaumBeenden,
  tempEntfernen,
  warteAufRenderer,
  warteBis,
  warten,
} = require('./erzeuge-screenshots-Hilfen');

const wurzel = path.join(__dirname, '..');
const standardExe = path.join(wurzel, 'dist', 'win-unpacked', 'Guild Wars 2 Tool by FreakItOut.exe');
const paketVersion = require(path.join(__dirname, '..', 'package.json')).version;
let zielOrdner = path.join(wurzel, 'docs', 'screenshots');

function hilfe() {
  console.log(`Packaged-Screenshots ${paketVersion} (1280x800)\n\n`
    + `Aufruf: node tools/erzeuge-screenshots.js [--exe <packaged.exe>] [--out <ordner>]\n\n`
    + `Standard: ${standardExe}\n`
    + `Bilder:   ${BILDER.join(', ')}\n`);
}

function argumente() {
  let exe = standardExe;
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--exe' && args[i + 1]) exe = path.resolve(args[++i]);
    else if (args[i].startsWith('--exe=')) exe = path.resolve(args[i].slice(6));
    else if (args[i] === '--out' && args[i + 1]) zielOrdner = path.resolve(args[++i]);
    else if (args[i].startsWith('--out=')) zielOrdner = path.resolve(args[i].slice(6));
    else throw new Error('Unbekanntes Argument: ' + args[i]);
  }
  return { exe };
}

async function js(cdp, ausdruck) {
  return cdp.js(ausdruck);
}

async function zeichnen(cdp) {
  await js(cdp, `new Promise(resolve => {
    let fertig = false;
    const los = () => { if (!fertig) { fertig = true; resolve(true); } };
    requestAnimationFrame(() => requestAnimationFrame(los));
    setTimeout(los, 700);
  })`);
  await warten(180);
}

async function aufnehmen(cdp, dateiname) {
  await zeichnen(cdp);
  await cdp.senden('Page.bringToFront');
  const antwort = await cdp.senden('Page.captureScreenshot', {
    format: 'png',
    fromSurface: true,
    captureBeyondViewport: false,
  });
  const png = Buffer.from(antwort.data, 'base64');
  const masse = pruefePng(png);
  const ziel = path.join(zielOrdner, dateiname);
  fs.writeFileSync(ziel, png);
  console.log(`  ${path.relative(wurzel, ziel)}: ${masse.width}x${masse.height}, ${(png.length / 1024).toFixed(0)} KB`);
}

async function oeffneEinstellungen(cdp, filter) {
  const ergebnis = await js(cdp, `(async () => {
    const modal = document.getElementById('settingsModal');
    if (modal.classList.contains('hidden')) document.getElementById('btnSettings').click();
    await new Promise(resolve => setTimeout(resolve, 650));
    const suche = document.getElementById('setSearch');
    suche.value = ${JSON.stringify(filter)};
    suche.dispatchEvent(new Event('input', { bubbles: true }));
    const karte = modal.querySelector('.modal-card');
    karte.scrollTop = 0;
    await new Promise(resolve => setTimeout(resolve, 350));
    const sichtbar = [...modal.querySelectorAll('.sec')].filter(s => !s.classList.contains('hidden'));
    return {
      ok: !modal.classList.contains('hidden') && sichtbar.length === 1,
      titel: sichtbar.map(s => s.querySelector('.sec-title')?.textContent.trim() || ''),
      filter: suche.value,
    };
  })()`);
  if (!ergebnis.ok) throw new Error('Einstellungsbereich nicht bereit: ' + JSON.stringify(ergebnis));
  console.log(`  Einstellungen: ${ergebnis.titel[0]} (${filter})`);
}

async function screenshotLauf(cdp) {
  await cdp.senden('Page.enable');
  await cdp.senden('Runtime.enable');
  await cdp.senden('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false,
    screenWidth: 1280,
    screenHeight: 800,
  });
  try { await cdp.senden('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch (e) { /* optional */ }

  await warteBis(cdp, `(() => {
    const sichtbar = id => {
      const el = document.getElementById(id);
      return !!(el && !el.classList.contains('hidden'));
    };
    const karten = document.querySelectorAll('#accountList .account-card').length;
    const konten = typeof config !== 'undefined' && Array.isArray(config.accounts) ? config.accounts.length : -1;
    const daily = document.getElementById('dailyBox');
    const version = document.getElementById('appVersion')?.textContent || '';
    return {
      ok: document.readyState === 'complete' && konten === 3 && karten === 3
        && !!daily?.textContent.trim() && !daily.textContent.includes('Wird geladen')
        && !sichtbar('setupModal') && !sichtbar('lockScreen')
        && version.includes(${JSON.stringify(paketVersion)}) && !version.includes('Entwicklungsmodus')
        && !document.body.innerText.includes('Entwicklungsmodus'),
      karten, konten, version, bereit: document.readyState,
    };
  })()`, `Packaged-App ${paketVersion} ohne Entwicklungsmodus`, 45000);

  await js(cdp, `(async () => {
    document.querySelector('.tab-btn[data-view="accounts"]').click();
    document.querySelectorAll('.accounts, .sidebar').forEach(el => { el.scrollTop = 0; });
    await new Promise(resolve => setTimeout(resolve, 350));
    return true;
  })()`);
  console.log('\nScreenshots aus der Packaged-App:');
  await aufnehmen(cdp, 'main-dark.png');

  await js(cdp, `(async () => {
    await window.api.createBackup({ mitProfilen: false });
    await new Promise(resolve => setTimeout(resolve, 500));
    return true;
  })()`);
  await oeffneEinstellungen(cdp, 'Sicherung, Papierkorb');
  await warteBis(cdp, `(() => ({
    ok: !!document.getElementById('setBackupMaxAgeDays')
      && !!document.getElementById('setBackupMaxTotalMb')
      && !!document.getElementById('setBackupExport')
      || !!document.getElementById('btnBackupExport'),
  }))()`, 'neue Backup-Felder');
  await aufnehmen(cdp, 'einstellungen.png');

  await oeffneEinstellungen(cdp, 'Updates');
  await warteBis(cdp, `(() => ({
    ok: document.getElementById('setUpdateAutoDownload')?.checked === true
      && !!document.getElementById('setUpdateChannel'),
  }))()`, 'Auto-Update-Felder');
  await aufnehmen(cdp, 'update.png');

  await oeffneEinstellungen(cdp, 'Sicherheit');
  await warteBis(cdp, `(() => ({
    ok: !!document.getElementById('setLockStatus')
      && !!document.getElementById('setLockTimeout')
      && !!document.querySelector('[data-i18n="set.lockVaultHint"]'),
  }))()`, 'Vault- und Sperrbereich');
  await aufnehmen(cdp, 'sicherheit.png');

  // Diagnose-Assistent: ausfuehren und auf die Ergebnisliste warten, damit
  // die Aufnahme Status, Werte und Aktionen zeigt.
  await oeffneEinstellungen(cdp, 'Diagnose');
  await warteBis(cdp, `(() => ({
    ok: !!document.getElementById('btnDiagAssistent')
      && !!document.getElementById('btnProblemMelden')
      && !!document.getElementById('btnDiagBundle'),
  }))()`, 'Diagnose-Bereich');
  await js(cdp, `(() => {
    document.getElementById('btnDiagAssistent').click();
    return true;
  })()`);
  await warteBis(cdp, `(() => {
    const liste = document.querySelectorAll('#diagAssistentErgebnis .diag-list li');
    const text = document.getElementById('diagAssistentInfo')?.textContent || '';
    return { ok: liste.length >= 5 && !text.includes('Wird'), anzahl: liste.length };
  })()`, 'Diagnose-Assistent-Ergebnis');
  await js(cdp, `(() => {
    const karte = document.querySelector('#settingsModal .modal-card');
    if (karte) karte.scrollTop = 0;
    return true;
  })()`);
  await aufnehmen(cdp, 'diagnose.png');

  // Der Handelsbereich laedt die Preisalarmkarte asynchron (erst der
  // Ladehinweis, dann die Alarmzeilen). Feste Wartezeiten waren auf
  // einem langsamen CI-Runner zu kurz (Karte noch "Wird geladen") -
  // deshalb wird auf die eigentlichen DOM-Signale gewartet.
  await js(cdp, `(async () => {
    document.getElementById('setCancel').click();
    await new Promise(resolve => setTimeout(resolve, 200));
    document.querySelector('.tab-btn[data-view="trading"]').click();
    return true;
  })()`);
  await warteBis(cdp, `(() => {
    const karte = document.getElementById('alertKarte');
    return {
      ok: !!karte && !karte.classList.contains('hidden')
        && !!document.querySelector('.alert-row[data-alert-id]'),
    };
  })()`, 'Preisalarmkarte geladen');
  await js(cdp, `(() => {
    const toggle = document.getElementById('btnToggleTradeTools');
    if (toggle && toggle.getAttribute('aria-expanded') !== 'true') toggle.click();
    document.getElementById('btnAlertRange7d')?.click();
    return true;
  })()`);
  // Nach dem Klick auf "7 Tage" laedt die Karte neu - warten, bis die
  // Alarmzeile wieder da und die 7-Tage-Spanne aktiv ist.
  await warteBis(cdp, `(() => ({
    ok: !!document.querySelector('.alert-row[data-alert-id]')
      && document.getElementById('btnAlertRange7d')?.getAttribute('aria-pressed') === 'true',
  }))()`, 'Preisalarme und 7-Tage-Spanne');
  await js(cdp, `(() => {
    document.getElementById('alertKarte')?.scrollIntoView({ block: 'start' });
    return true;
  })()`);
  await aufnehmen(cdp, 'preisalarme.png');

  const hell = await js(cdp, `(async () => {
    document.querySelector('.tab-btn[data-view="accounts"]').click();
    document.getElementById('btnThemeToggle').click();
    for (let i = 0; i < 40; i++) {
      if (document.body.classList.contains('light-mode')) break;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    document.querySelectorAll('.accounts, .sidebar').forEach(el => { el.scrollTop = 0; });
    await new Promise(resolve => setTimeout(resolve, 350));
    return {
      ok: document.body.classList.contains('light-mode')
        && document.getElementById('settingsModal').classList.contains('hidden'),
    };
  })()`);
  if (!hell.ok) throw new Error('Heller Modus nicht aktiv: ' + JSON.stringify(hell));
  await aufnehmen(cdp, 'hell.png');

  for (const name of BILDER) {
    const datei = path.join(zielOrdner, name);
    if (!fs.existsSync(datei)) throw new Error('Screenshot fehlt: ' + name);
    pruefePng(fs.readFileSync(datei));
  }
  console.log('Alle Packaged-Screenshots erfolgreich erzeugt.');
}

async function lauf() {
  const { exe } = argumente();
  if (!fs.existsSync(exe)) throw new Error('Packaged-EXE fehlt: ' + exe + '\nZuerst electron-builder --win --dir ausführen.');
  fs.mkdirSync(zielOrdner, { recursive: true });
  const tempBasis = process.env.PUBLIC || os.tmpdir();
  const tmp = fs.mkdtempSync(path.join(tempBasis, 'gw2-screenshots-'));
  const datenDir = path.join(tmp, 'tool');
  const userDataDir = path.join(tmp, 'user-data');
  fs.mkdirSync(datenDir, { recursive: true });
  fs.mkdirSync(userDataDir, { recursive: true });
  fs.writeFileSync(path.join(datenDir, 'config.json'), JSON.stringify(erzeugeDemoConfig(), null, 2), 'utf8');
  fs.writeFileSync(path.join(datenDir, 'theme.json'), JSON.stringify({
    accent: '#d81f26', surface: '#0b0c0e', mode: 'dark',
  }, null, 2), 'utf8');

  const port = await findeFreienPort();
  const kind = spawn(exe, [
    `--remote-debugging-port=${port}`,
    '--remote-allow-origins=*',
    `--user-data-dir=${userDataDir}`,
    '--force-device-scale-factor=1',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
  ], {
    cwd: datenDir,
    env: {
      ...process.env,
      PORTABLE_EXECUTABLE_DIR: datenDir,
      APPDATA: tmp,
      ELECTRON_DISABLE_SECURITY_WARNINGS: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: false,
  });
  let ausgabe = '';
  kind.stdout.on('data', daten => { ausgabe = (ausgabe + daten).slice(-65536); });
  kind.stderr.on('data', daten => { ausgabe = (ausgabe + daten).slice(-65536); });

  let cdp = null;
  let aufgeraeumt = false;
  const aufraeumen = async () => {
    if (aufgeraeumt) return;
    aufgeraeumt = true;
    if (cdp) cdp.schliessen();
    await prozessBaumBeenden(kind);
    await tempEntfernen(tmp);
  };
  const notAus = setTimeout(() => {
    console.error('FEHLER: Zeitüberschreitung beim Erzeugen der Packaged-Screenshots.');
    aufraeumen().finally(() => process.exit(1));
  }, 180000);

  try {
    const ziel = await warteAufRenderer(port);
    cdp = await CdpVerbindung.verbinden(ziel.webSocketDebuggerUrl);
    await screenshotLauf(cdp);
  } catch (fehler) {
    if (ausgabe.trim()) console.error('Packaged-Ausgabe:\n' + ausgabe.trim());
    throw fehler;
  } finally {
    clearTimeout(notAus);
    await aufraeumen();
  }
}

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  hilfe();
} else {
  lauf().then(() => {
    console.log('Temp-Demo-Daten entfernt und Packaged-Prozess beendet.');
  }).catch(fehler => {
    console.error('FEHLER beim Erzeugen der Screenshots: ' + (fehler && fehler.stack ? fehler.stack : fehler));
    process.exitCode = 1;
  });
}
