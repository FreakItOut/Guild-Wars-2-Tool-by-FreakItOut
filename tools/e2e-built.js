// E2E-Bedienfluesse der gebauten App per CDP, ohne native Dateidialoge.
// Aufruf: node tools/e2e-built.js [--exe <packaged.exe>] [--artefakte <ordner>]
// Mit --artefakte bleiben Screenshots, JSON-Ergebnis und Konsolen-Auszug
// in diesem Ordner liegen (CI laedt ihn bei Fehlschlag als Artifact hoch);
// die Temp-Demo-Daten werden trotzdem aufgeraeumt.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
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
const { analysiereBild, dekodierePng } = require('./png-vergleich');

const wurzel = path.join(__dirname, '..');
const standardExe = path.join(wurzel, 'dist', 'win-unpacked', 'Guild Wars 2 Tool by FreakItOut.exe');
const paketVersion = require(path.join(__dirname, '..', 'package.json')).version;
const ergebnisse = [];

function argumente() {
  const args = process.argv.slice(2);
  const out = { exe: standardExe, artefakte: '' };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--exe' && args[i + 1]) out.exe = path.resolve(args[++i]);
    else if (args[i].startsWith('--exe=')) out.exe = path.resolve(args[i].slice(6));
    else if (args[i] === '--artefakte' && args[i + 1]) out.artefakte = path.resolve(args[++i]);
    else if (args[i].startsWith('--artefakte=')) out.artefakte = path.resolve(args[i].slice(11));
    else throw new Error('Unbekanntes Argument: ' + args[i]);
  }
  return out;
}

function pass(name, detail = '') {
  ergebnisse.push({ name, ok: true });
  console.log(`PASS ${name}${detail ? ' – ' + detail : ''}`);
}

function fail(name, fehler) {
  ergebnisse.push({ name, ok: false });
  console.error(`FAIL ${name} – ${fehler && fehler.message ? fehler.message : fehler}`);
}

async function schritt(name, funktion) {
  try {
    const detail = await funktion();
    pass(name, typeof detail === 'string' ? detail : '');
    return true;
  } catch (fehler) {
    fail(name, fehler);
    return false;
  }
}

async function sichtbar(cdp, id, erwartet = true, beschreibung = id) {
  return warteBis(cdp, `(() => {
    const el = document.getElementById(${JSON.stringify(id)});
    const sichtbar = !!el && !el.classList.contains('hidden') && getComputedStyle(el).display !== 'none';
    return { ok: sichtbar === ${JSON.stringify(erwartet)}, vorhanden: !!el, sichtbar };
  })()`, beschreibung);
}

async function capture(cdp, ordner, dateiname) {
  await cdp.js(`new Promise(resolve => {
    let fertig = false;
    const los = () => { if (!fertig) { fertig = true; resolve(true); } };
    requestAnimationFrame(() => requestAnimationFrame(los));
    setTimeout(los, 700);
  })`);
  await cdp.senden('Page.bringToFront');
  const antwort = await cdp.senden('Page.captureScreenshot', {
    format: 'png', fromSurface: true, captureBeyondViewport: false,
  });
  const png = Buffer.from(antwort.data, 'base64');
  pruefePng(png);
  const analyse = analysiereBild(dekodierePng(png));
  if (analyse.stddev <= 3 || analyse.nonBackgroundRatio <= 0.01) {
    throw new Error(`Bild wirkt leer: ${JSON.stringify(analyse)}`);
  }
  fs.writeFileSync(path.join(ordner, dateiname), png);
  return `1280x800, StdDev ${analyse.stddev.toFixed(2)}, Inhalt ${(analyse.nonBackgroundRatio * 100).toFixed(1)}%`;
}

async function einstellungsfilter(cdp, text) {
  const ergebnis = await cdp.js(`(async () => {
    const modal = document.getElementById('settingsModal');
    if (modal.classList.contains('hidden')) document.getElementById('btnSettings').click();
    await new Promise(resolve => setTimeout(resolve, 500));
    const suche = document.getElementById('setSearch');
    suche.value = ${JSON.stringify(text)};
    suche.dispatchEvent(new Event('input', { bubbles: true }));
    modal.querySelector('.modal-card').scrollTop = 0;
    await new Promise(resolve => setTimeout(resolve, 250));
    const sichtbar = [...modal.querySelectorAll('.sec')].filter(s => !s.classList.contains('hidden'));
    return { ok: sichtbar.length === 1, titel: sichtbar.map(s => s.querySelector('.sec-title')?.textContent || '') };
  })()`);
  if (!ergebnis.ok) throw new Error('Filter nicht eindeutig: ' + JSON.stringify(ergebnis));
}

async function ablauf(cdp, bilder) {
  await cdp.senden('Page.enable');
  cdp.on('Page.javascriptDialogOpening', nachricht => {
    console.log('  JavaScript-Dialog wird automatisch bestätigt: ' + (nachricht.message || ''));
    cdp.senden('Page.handleJavaScriptDialog', { accept: true }).catch(fehler => {
      console.error('  Dialog konnte nicht bestätigt werden: ' + fehler.message);
    });
  });
  await cdp.senden('Runtime.enable');
  await cdp.senden('Emulation.setDeviceMetricsOverride', {
    width: 1280, height: 800, deviceScaleFactor: 1, mobile: false,
    screenWidth: 1280, screenHeight: 800,
  });
  try { await cdp.senden('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch (e) { /* optional */ }

  await schritt(`Fenster, Version ${paketVersion} und kein Assistent`, async () => {
    const start = await warteBis(cdp, `(() => {
      const version = document.getElementById('appVersion')?.textContent || '';
      const setup = document.getElementById('setupModal');
      const karten = document.querySelectorAll('#accountList .account-card').length;
      return {
        ok: document.readyState === 'complete' && version.includes(${JSON.stringify(paketVersion)})
          && !version.includes('Entwicklungsmodus') && karten === 1
          && !!setup && setup.classList.contains('hidden'),
        version, karten, setupOffen: setup ? !setup.classList.contains('hidden') : null,
      };
    })()`, 'Hauptfenster', 45000);
    return start.version.trim();
  });

  await schritt('Schloss: Sperren, falsches/richtiges Passwort, Deaktivieren', async () => {
    try {
      const eingerichtet = await cdp.js(`(async () => {
        const r = await window.api.lockEinrichten('testpass123');
        await lockStatusAktualisieren();
        jetztSperren(15);
        return r || { ok: true };
      })()`);
      if (eingerichtet && eingerichtet.ok === false) throw new Error(JSON.stringify(eingerichtet));
      await sichtbar(cdp, 'lockScreen', true, 'Sperr-Overlay');

      await cdp.js(`(() => {
        const feld = document.getElementById('lockPasswort');
        feld.value = 'falsch123';
        feld.dispatchEvent(new Event('input', { bubbles: true }));
        document.getElementById('btnLockEntsperren').click();
        return true;
      })()`);
      await warteBis(cdp, `(() => {
        const overlay = document.getElementById('lockScreen');
        const fehler = document.getElementById('lockFehler')?.textContent.trim() || '';
        return { ok: fehler.length > 0 && !overlay.classList.contains('hidden'), fehler };
      })()`, 'Fehlermeldung bei falschem Passwort');

      await cdp.js(`(() => {
        const feld = document.getElementById('lockPasswort');
        feld.value = 'testpass123';
        feld.dispatchEvent(new Event('input', { bubbles: true }));
        document.getElementById('btnLockEntsperren').click();
        return true;
      })()`);
      await sichtbar(cdp, 'lockScreen', false, 'Entsperren mit richtigem Passwort');

      const deaktiviert = await cdp.js(`(async () => {
        const r = await window.api.lockAus('testpass123');
        await lockStatusAktualisieren();
        const cfg = await window.api.getConfig();
        return { ok: cfg.lockEnabled !== true && (!r || r.ok !== false), ergebnis: r };
      })()`);
      if (!deaktiviert.ok) throw new Error(JSON.stringify(deaktiviert));
      return 'Vault im Packaged-Build entsperrt und deaktiviert';
    } finally {
      await cdp.js(`(async () => {
        try {
          const feld = document.getElementById('lockPasswort');
          if (feld) {
            feld.value = 'testpass123';
            feld.dispatchEvent(new Event('input', { bubbles: true }));
            document.getElementById('btnLockEntsperren')?.click();
          }
          await window.api.lockAus('testpass123');
          await lockStatusAktualisieren();
        } catch (e) { /* Bereinigung nach einem bereits fehlgeschlagenen Schritt */ }
        return true;
      })()`).catch(() => {});
    }
  });

  await schritt('Backup-Selbsttest und Status in der Tagesübersicht', async () => {
    const ergebnis = await cdp.js(`(async () => {
      await window.api.createBackup({ mitProfilen: false });
      const status = await window.api.backupStatus();
      const selbsttest = await window.api.backupSelftest();
      await ladeBackupStatus(true);
      const zeile = document.getElementById('dailyBackupStatus')?.textContent.trim() || '';
      return {
        ok: status.anzahl >= 1 && selbsttest.gesamt >= 1 && selbsttest.ok >= 1
          && Array.isArray(selbsttest.fehler) && selbsttest.fehler.length === 0
          && zeile.length > 0 && !zeile.toLowerCase().includes('keine sicherung'),
        status, selbsttest, zeile,
      };
    })()`);
    if (!ergebnis.ok) throw new Error(JSON.stringify(ergebnis));
    return `${ergebnis.selbsttest.ok}/${ergebnis.selbsttest.gesamt} Sicherungen ok; ${ergebnis.zeile}`;
  });

  await schritt('Komplett-Export/Import nur API-Erreichbarkeit', async () => {
    const api = await cdp.js(`({
      ok: typeof window.api.vollExport === 'function' && typeof window.api.vollImport === 'function',
    })`);
    if (!api.ok) throw new Error('vollExport/vollImport fehlt');
    console.log('SKIP Verschlüsselter Komplett-Export/Import: native Save-/Open-Dialoge werden nicht E2E-getestet.');
    return 'vollExport/vollImport vorhanden; kein Dialog geöffnet';
  });

  await schritt('Einstellungen und Escape', async () => {
    console.log('  Einstellungen: öffne Dialog');
    await cdp.js(`document.getElementById('btnSettings').click()`);
    await sichtbar(cdp, 'settingsModal', true, 'Einstellungen öffnen');
    console.log('  Einstellungen: prüfe Felder');
    const felder = await cdp.js(`(() => {
      const kern = ['setUpdateAutoDownload', 'setCrashRestart', 'setBackupMaxAgeDays',
        'setBackupMaxTotalMb', 'setBackupWarnDays'];
      const optional = ['loginAutoDetect', 'blockTrackers', 'setLoginAutoDetect', 'setBlockTrackers'];
      return {
        ok: kern.every(id => !!document.getElementById(id)),
        fehlt: kern.filter(id => !document.getElementById(id)),
        optional: optional.filter(id => !!document.getElementById(id)),
      };
    })()`);
    if (!felder.ok) throw new Error(JSON.stringify(felder));
    console.log('  Einstellungen: sende Escape');
    await cdp.js(`(() => {
      for (const type of ['keydown', 'keyup']) {
        document.dispatchEvent(new KeyboardEvent(type, {
          key: 'Escape', code: 'Escape', keyCode: 27, which: 27,
          bubbles: true, cancelable: true,
        }));
      }
      return true;
    })()`);
    await sichtbar(cdp, 'settingsModal', false, 'Einstellungen per Escape schließen');
    return felder.optional.length ? 'Kernfelder; optional: ' + felder.optional.join(', ') : 'alle Kernfelder';
  });

  await schritt('Web-Navigationsleiste', async () => {
    await cdp.js(`document.querySelector('.tab-btn[data-view="trading"]').click()`);
    await sichtbar(cdp, 'webNav', true, 'Web-Navigation nach Reiterwechsel');
    return '#webNav sichtbar';
  });

  await schritt('Screenshot main-dark.png', async () => {
    await cdp.js(`document.querySelector('.tab-btn[data-view="accounts"]').click()`);
    return capture(cdp, bilder, 'main-dark.png');
  });
  await schritt('Screenshot einstellungen.png', async () => {
    await einstellungsfilter(cdp, 'Sicherung, Papierkorb');
    return capture(cdp, bilder, 'einstellungen.png');
  });
  await schritt('Screenshot sicherheit.png', async () => {
    await einstellungsfilter(cdp, 'Sicherheit');
    return capture(cdp, bilder, 'sicherheit.png');
  });
  await schritt('Screenshot hell.png', async () => {
    await cdp.js(`(async () => {
      document.getElementById('setCancel').click();
      await window.api.loadTheme();
      document.querySelector('.tab-btn[data-view="accounts"]').click();
      if (!document.body.classList.contains('light-mode')) document.getElementById('btnThemeToggle').click();
      await new Promise(resolve => setTimeout(resolve, 350));
      return true;
    })()`);
    await warteBis(cdp, `({
      ok: document.body.classList.contains('light-mode'),
      klassen: document.body.className,
      modalGeschlossen: document.getElementById('settingsModal').classList.contains('hidden'),
    })`, 'Heller Modus');
    return capture(cdp, bilder, 'hell.png');
  });
}

async function lauf() {
  const optionen = argumente();
  const exe = optionen.exe;
  if (!fs.existsSync(exe)) throw new Error('Packaged-EXE fehlt: ' + exe);
  const tmp = fs.mkdtempSync(path.join(process.env.PUBLIC || os.tmpdir(), 'gw2-e2e-built-'));
  const datenDir = path.join(tmp, 'tool');
  const userDataDir = path.join(tmp, 'user-data');
  fs.mkdirSync(datenDir, { recursive: true });
  fs.mkdirSync(userDataDir, { recursive: true });
  const config = erzeugeDemoConfig();
  config.accounts = config.accounts.slice(0, 1);
  config.activeAccountId = config.accounts[0].id;
  config.priceAlerts = [];
  config.globalHotkeys = false;
  config.notifyEnabled = false;
  config.backupScheduleEnabled = false;
  config.updateAutoDownload = false;
  // Die neue UI kann eine Onboarding-Tour mitbringen. Als "done"
  // markiert blockiert sie den E2E-Lauf nicht - egal ob das Feld
  // bereits existiert oder erst spaeter dazukommt.
  config.tourDone = true;
  fs.writeFileSync(path.join(datenDir, 'config.json'), JSON.stringify(config, null, 2), 'utf8');
  fs.writeFileSync(path.join(datenDir, 'theme.json'), JSON.stringify({
    accent: '#d81f26', surface: '#0b0c0e', mode: 'dark',
  }, null, 2), 'utf8');

  // Screenshots: mit --artefakte in den CI-Ordner (bleibt dort bei
  // Fehlschlag als Artifact erhalten), sonst nur im Temp.
  const bilder = optionen.artefakte
    ? path.join(optionen.artefakte, 'screenshots')
    : path.join(tmp, 'bilder');
  fs.mkdirSync(bilder, { recursive: true });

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
  const sammeln = daten => { ausgabe = (ausgabe + daten).slice(-65536); };
  kind.stdout.on('data', sammeln);
  kind.stderr.on('data', sammeln);
  kind.on('error', fehler => { ausgabe += '\n' + fehler.message; });

  let cdp = null;
  let aufgeraeumt = false;
  const aufraeumen = async () => {
    if (aufgeraeumt) return;
    aufgeraeumt = true;
    if (cdp) cdp.schliessen();
    await prozessBaumBeenden(kind);
    await tempEntfernen(tmp);
  };
  // Screenshots und Diagnose in den --artefakte-Ordner schreiben
  // (falls angegeben). Bewusst eine Funktion: Auch der globale
  // Not-Aus schreibt noch, damit die CI bei einem Haenger die
  // bisherigen Ergebnisse als Artifact hochladen kann.
  const schreibeArtefakte = () => {
    if (!optionen.artefakte) return;
    try {
      fs.mkdirSync(optionen.artefakte, { recursive: true });
      fs.writeFileSync(path.join(optionen.artefakte, 'e2e-ergebnis.json'), JSON.stringify({
        version: paketVersion,
        exe,
        zeit: new Date().toISOString(),
        ergebnisse,
      }, null, 2), 'utf8');
      if (ausgabe.trim()) {
        fs.writeFileSync(path.join(optionen.artefakte, 'konsolen-auszug.txt'), ausgabe.trim(), 'utf8');
      }
    } catch (fehler) {
      console.error('WARNUNG: E2E-Artefakte konnten nicht geschrieben werden: ' + fehler.message);
    }
  };
  const notAus = setTimeout(() => {
    console.error('FAIL Globaler E2E-Timeout.');
    schreibeArtefakte();
    aufraeumen().finally(() => process.exit(1));
  }, 240000);

  try {
    const ziel = await warteAufRenderer(port);
    cdp = await CdpVerbindung.verbinden(ziel.webSocketDebuggerUrl);
    await ablauf(cdp, bilder);
  } catch (fehler) {
    fail('Packaged-Ablauf', fehler);
    if (ausgabe.trim()) console.error(ausgabe.trim());
  } finally {
    clearTimeout(notAus);
    try { await aufraeumen(); } catch (fehler) { fail('Temp-/Prozess-Bereinigung', fehler); }
  }

  schreibeArtefakte();

  const fehler = ergebnisse.filter(e => !e.ok).length;
  console.log(`E2E-Ergebnis: ${ergebnisse.length - fehler} PASS, ${fehler} FAIL`);
  if (fehler) process.exitCode = 1;
  else console.log('Temp-Demo-Daten entfernt und Packaged-Prozess beendet.');
}

lauf().catch(fehler => {
  console.error('FAIL E2E-Hauptfehler: ' + (fehler && fehler.stack ? fehler.stack : fehler));
  process.exitCode = 1;
});
