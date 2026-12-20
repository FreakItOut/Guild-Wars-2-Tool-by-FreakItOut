// ============================================================
// Oberflaechen-Test Runde 18
// ============================================================
// Suchfeld, Diagnosebericht, Aria-Labels, Papierkorb-Knoepfe und
// die Pfad-Allowlist. Der Test laeuft in einem eigenen Datenordner.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2r18-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;
fs.writeFileSync(path.join(datenDir, 'config.json'), JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe', accounts: [],
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 3500));
  const fenster = BrowserWindow.getAllWindows()[0];

  const out = await fenster.webContents.executeJavaScript(`(async () => {
    const r = {};
    const warte = (ms) => new Promise(x => setTimeout(x, ms));
    openSettings();
    await warte(1200);
    const modal = document.getElementById('settingsModal');

    // 1. Diagnosebericht wird gefuellt.
    const pre = document.getElementById('setDiagText');
    for (let i = 0; i < 30; i++) {
      if (pre && /Version/.test(pre.textContent) && /Pfade/.test(pre.textContent)) break;
      await warte(200);
    }
    r.diagDa = !!pre;
    r.diagVersion = !!(pre && /Version/.test(pre.textContent));
    r.diagPfade = !!(pre && /Pfade/.test(pre.textContent));
    r.diagKeineKontodaten = !!(pre && !/apiKey/i.test(pre.textContent));

    // 2. Suche filtert die Abschnitte.
    const suche = document.getElementById('setSearch');
    const secs = Array.from(modal.querySelectorAll('.sec'));
    suche.value = 'Webhook';
    suche.dispatchEvent(new Event('input', { bubbles: true }));
    await warte(100);
    r.sucheSichtbar = secs.filter(s => !s.classList.contains('hidden')).length;
    r.discordSichtbar = !document.getElementById('setDiscordWebhook').closest('.sec').classList.contains('hidden');
    // "Webhook" steht inzwischen auch im Vault-Hinweis des Sicherheits-
    // Abschnitts ("Discord-Webhook"). Beide Abschnitte gehoeren sichtbar.
    r.sicherheitSichtbar = !document.getElementById('setLockStatus').closest('.sec').classList.contains('hidden');
    r.diagVersteckt = document.getElementById('setDiagText').closest('.sec').classList.contains('hidden');
    r.suchInfo = (document.getElementById('setSearchInfo') || {}).textContent || '';
    suche.value = '';
    suche.dispatchEvent(new Event('input', { bubbles: true }));
    await warte(100);
    r.alleWiederDa = secs.filter(s => !s.classList.contains('hidden')).length;
    r.abschnitte = secs.length;

    // 3. Aria-Labels und Live-Bereiche.
    r.ariaPalette = (document.getElementById('btnPalette') || {}).getAttribute('aria-label') || '';
    r.ariaTheme = (document.getElementById('btnThemeToggle') || {}).getAttribute('aria-label') || '';
    r.liveLog = (document.getElementById('logBox') || {}).getAttribute('aria-live') || '';
    r.liveStatus = (document.getElementById('statusHint') || {}).getAttribute('aria-live') || '';

    // 4. Die neuen Knoepfe sind da.
    r.knoepfe = ['btnEmptyTrash', 'btnPurgeTrash', 'btnClearErrorLog',
      'btnDiagRefresh', 'btnDiagCopy', 'btnDiagSave']
      .every(id => !!document.getElementById(id));

    // 5. Die neuen IPC-Wege antworten.
    const info = await window.api.appInfo();
    r.appInfo = !!(info && info.ok && info.version && info.electron && info.chrome);
    r.configVersion = info && info.configVersion;
    const pfade = await window.api.appPaths();
    r.pfade = !!(pfade && pfade.dataDir && pfade.config && pfade.profileDir);
    const st = await window.api.storageInfo();
    r.speicher = !!(st && st.ok);

    // 6. Die Pfad-Allowlist blockt fremde Programme.
    r.fremderPfad = await window.api.openPath('C:/Windows/System32/calc.exe');

    // 7. Benachrichtigungen haben echte Standardwerte.
    const cfg = await window.api.getConfig();
    r.notifyEnabled = cfg.notifyEnabled;
    r.notifySound = cfg.notifySound;

    document.getElementById('setCancel').click();
    return r;
  })()`);

  console.log('\n=== Runde 18 ===');
  console.log('Diagnose:        ' + (out.diagDa ? 'da' : 'FEHLT')
    + ' / Version ' + out.diagVersion + ' / Pfade ' + out.diagPfade
    + ' / ohne Kontodaten ' + out.diagKeineKontodaten);
  console.log('Suche:           ' + out.sucheSichtbar + ' von ' + out.abschnitte
    + ' sichtbar, Discord ' + out.discordSichtbar
    + ', Sicherheit ' + out.sicherheitSichtbar
    + ', Diagnose versteckt ' + out.diagVersteckt);
  console.log('Suchinfo:        ' + out.suchInfo);
  console.log('Nach dem Leeren: ' + out.alleWiederDa + ' Abschnitte');
  console.log('Aria:            Palette "' + out.ariaPalette + '", Theme "' + out.ariaTheme + '"');
  console.log('Live-Bereiche:   Log "' + out.liveLog + '", Status "' + out.liveStatus + '"');
  console.log('Knoepfe:         ' + out.knoepfe);
  console.log('appInfo:         ' + out.appInfo + ' (Config v' + out.configVersion + ')');
  console.log('Pfade/Speicher:  ' + out.pfade + ' / ' + out.speicher);
  console.log('Fremder Pfad:    ' + out.fremderPfad + ' (muss false sein)');
  console.log('Notify:          ' + out.notifyEnabled + ' / Ton ' + out.notifySound);

  const ok = out.diagDa && out.diagVersion && out.diagPfade && out.diagKeineKontodaten
    && out.sucheSichtbar === 2 && out.discordSichtbar && out.sicherheitSichtbar && out.diagVersteckt
    && out.alleWiederDa === out.abschnitte
    && !!out.ariaPalette && !!out.ariaTheme
    && out.liveLog === 'polite' && out.liveStatus === 'polite'
    && out.knoepfe
    && out.appInfo && out.configVersion === 4
    && out.pfade && out.speicher
    && out.fremderPfad === false
    && out.notifyEnabled !== false && out.notifySound !== false;

  console.log('\n' + (ok ? 'BESTANDEN: Runde 18 ist in der Oberflaeche angekommen'
    : 'FEHLGESCHLAGEN: Runde 18 hat Mucken'));

  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(ok ? 0 : 1);
});
