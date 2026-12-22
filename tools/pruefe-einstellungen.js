// Prueft den Aufbau des Einstellungsdialogs.
//
// Wichtig: der Dialog ist ueber viele Runden gewachsen. dabei sind
// Dinge passiert, die man nur im Bild sieht: ein Auswahlfeld war
// in einem anderen Auswahlfeld verschachtelt, ein Button stand
// doppelt da, und die Abschnitte waren gemischt.
//
// Dieser Test prueft die Struktur: die Abschnitte in der richtigen
// Reihenfolge, jedes Steuerelement sichtbar (nicht in einem
// falsch verschachtelten Label) und keine doppelten Schaltflaechen.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2set-'));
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
    // Wichtig: zuerst eine Sicherung anlegen. Sonst ist die Liste
    // leer - und genau der lange Name in der Liste war die Ursache
    // fuer den Ueberhang.
    try { await window.api.createBackup(); } catch (e) { r.sicherungFehler = e.message; }
    try { await window.api.createBackup(); } catch (e) { }
    openSettings();
    await new Promise(x => setTimeout(x, 1200));
    const modal = document.getElementById('settingsModal');

    // Der Dunkelmodus der Webseiten ist Standard (die Test-Config
    // enthaelt den Schluessel nicht - der Standardwert muss greifen).
    r.dunkelStandard = (document.getElementById('setDarkWeb') || {}).checked === true;
    // Runde 2: neue Felder und Hinweise sind vorhanden.
    r.neuFelderDa = ['setCrashRestart', 'setUpdateAutoDownload', 'btnUpdateReload',
      'setUpdateGeladen', 'setBackupMaxAgeDays', 'setBackupMaxTotalMb',
      'setBackupWarnDays', 'btnBackupExport', 'setBackupExportInfo',
      'setLoginAutoDetect', 'setBlockTrackers']
      .filter(id => !document.getElementById(id));
    r.autoUpdateDa = !!document.getElementById('setUpdateAutoDownload');
    r.crashDa = !!document.getElementById('setCrashRestart');
    r.loginAutoDa = !!document.getElementById('setLoginAutoDetect');
    r.blockTrackersDa = !!document.getElementById('setBlockTrackers');
    r.f4FelderDa = ['btnLoginTest', 'loginTestInfo', 'loginTestBild', 'setBackupEncryptAuto',
      'setBackupCloudHint', 'setUiScale', 'setHighContrast', 'setWebMemoryBudget',
      'setTrackerAllowlist', 'setAutoLoginEnabled', 'setAutoLoginTime', 'setAutoLoginAccount',
      'btnDiagAssistent', 'btnProblemMelden', 'diagAssistentErgebnis', 'btnTourStart',
      'keybindingListe', 'btnKeybindingsReset', 'patchBanner', 'tourOverlay']
      .filter(id => !document.getElementById(id));
    r.keybindingsDa = modal.querySelectorAll('[data-kb-change]').length === 5;
    r.kbResetDa = modal.querySelectorAll('[data-kb-reset]').length === 5;
    const lockStatusEl = document.getElementById('setLockStatus');
    r.lockVaultHinweis = !!(lockStatusEl && lockStatusEl.closest('.sec')
      && /vault/i.test(lockStatusEl.closest('.sec').textContent || ''));

    // 1. Die Abschnitte und ihre Reihenfolge.
    const abschnitte = Array.from(modal.querySelectorAll('.sec')).map(s => {
      const t = s.querySelector('.sec-title');
      return t ? t.textContent.trim() : '(ohne Titel)';
    });
    r.abschnitte = abschnitte;
    r.abschnittAnzahl = abschnitte.length;

    // 2. Jedes Steuerelement muss sichtbar sein.
    // Wichtig: ein Steuerelement in einem falsch verschachtelten
    // Label hat keine Hoehe - so faellt der Fehler auf.
    //
    // Ausnahme: Die Update-Aktionen ("Update laden", "Update
    // installieren", "Release-Seite oeffnen") sind erst sichtbar,
    // wenn ein Update gefunden wurde. Das ist gewollt - vorher
    // wuerden sie den Nutzer zu Klicks auf nichts verleiten.
    const bedingtSichtbar = ['btnUpdateDownload', 'btnUpdateInstall', 'btnUpdateReleases',
      'btnUpdateSkip', 'btnUpdateRollback', 'btnLockAus', 'btnLockJetzt'];
    const unsichtbar = [];
    for (const el of modal.querySelectorAll('input, select, button')) {
      const b = el.getBoundingClientRect();
      if (b.width >= 1 && b.height >= 1) continue;
      if (bedingtSichtbar.indexOf(el.id) >= 0) continue;
      unsichtbar.push(el.id || el.tagName);
    }
    r.unsichtbar = unsichtbar;

    // 3. Keine doppelten Schaltflaechen.
    //
    // Wichtig: "..." (zwei Datei-Knöpfe) und "Ordner öffnen" (zwei
    // Ordner) kommen mehrfach vor - das ist gewollt. Doppelte
    // Schaltflaechen mit demselben Zweck (z.B. zweimal "Zeichen
    // abfragen") sind der Fehler, nach dem hier gesucht wird.
    const erlaubt = ['...', 'Ordner öffnen', 'Datei öffnen', 'Ändern', 'Zurücksetzen'];
    const knoepfe = {};
    for (const b of modal.querySelectorAll('button')) {
      const text = (b.textContent || '').trim();
      if (!text || erlaubt.indexOf(text) >= 0) continue;
      knoepfe[text] = (knoepfe[text] || 0) + 1;
    }
    r.doppelt = Object.keys(knoepfe).filter(k => knoepfe[k] > 1);

    // 4. Jedes Feld, das der Code braucht, muss im Dialog sein.
    const noetig = ['setGw2Exe', 'setProvider', 'setCredDelay', 'setApiKey', 'btnApiTest',
      'btnApiCharacters', 'setExtraArgs', 'setSaveProfile', 'setUseAutologin',
      'calibStateLogin', 'btnCalibrateLogin', 'btnTestLogin', 'btnGw2Foreground',
      'setWinMonitor', 'setWinMode', 'setWinTitle', 'setWinPlace', 'setDarkWeb',
      'setAccent', 'setSurface', 'setThemeReset', 'setBlishExe', 'setBlishDelay',
      'setLaunchBlish', 'btnBlishInfo', 'btnBlishRestore', 'setNotifications',
      'setNotifySound', 'setBossWarn', 'setAutoRetry', 'setHeatmapDays',
      'setPopupModus', 'setOwnSiteHint',
      'btnClearWebCache', 'setProfileDir', 'setLocalDir', 'setLogFile', 'setStorageInfo',
      'setGw2VersionInfo', 'btnOpenDataFolder', 'setBackupListe', 'btnCreateBackup',
      'btnRestoreBackup', 'setTrashListe', 'btnTrash', 'btnTrashRestoreAll',
      'btnPurgeTrash', 'btnEmptyTrash',
      'setLogListe', 'btnLoadLogFile', 'btnErrorLog', 'btnClearErrorLog', 'btnExportCsv',
      'btnExportAccountsCsv', 'btnSetupWizard', 'setSave', 'setCancel',
      'setSearch', 'setDiagText', 'btnDiagRefresh', 'btnDiagCopy', 'btnDiagSave',
      'btnUpdateCheck', 'setUpdateInfo', 'setUpdateAktionen',
      'btnUpdateDownload', 'btnUpdateInstall', 'btnUpdateReleases',
      'setAutostart', 'setStartMinimized', 'setGlobalHotkeys', 'setWebRestoreTabs',
      'setUpdateChannel', 'btnUpdateSkip', 'btnUpdateRollback',
      'setBackupScheduleEnabled', 'setBackupScheduleDays',
      'setBackupMaxAgeDays', 'setBackupMaxTotalMb', 'setBackupWarnDays',
      'btnBackupExport', 'setBackupExportInfo', 'btnBackupSelftest',
      'btnVollExport', 'btnVollImport', 'setLockStatus', 'setLockTimeout',
      'btnLockSetzen', 'btnLockAus', 'btnLockJetzt', 'btnLizenz',
      'setCrashRestart', 'setUpdateAutoDownload', 'btnUpdateReload', 'setUpdateGeladen',
      'setLoginAutoDetect', 'setBlockTrackers', 'btnLoginTest', 'setBackupEncryptAuto',
      'setBackupCloudHint', 'setUiScale', 'setHighContrast', 'setWebMemoryBudget',
      'setTrackerAllowlist', 'setAutoLoginEnabled', 'setAutoLoginTime', 'setAutoLoginAccount',
      'btnDiagAssistent', 'btnProblemMelden', 'diagAssistentErgebnis', 'btnTourStart',
      'keybindingListe', 'btnKeybindingsReset', 'patchBanner', 'tourOverlay'];
    r.fehlend = noetig.filter(id => !document.getElementById(id));

    // 5. Die Abschnitte: die wichtigen Dinge muessen im richtigen
    //    Abschnitt stehen.
    const abschnittVon = (id) => {
      const el = document.getElementById(id);
      if (!el) return '(fehlt)';
      const s = el.closest('.sec');
      if (!s) return '(kein Abschnitt)';
      const t = s.querySelector('.sec-title');
      return t ? t.textContent.trim() : '?';
    };
    r.wo = {
      gw2: abschnittVon('setGw2Exe'),
      anmeldung: abschnittVon('btnCalibrateLogin'),
      argumente: abschnittVon('setExtraArgs'),
      fenster: abschnittVon('setWinMonitor'),
      blish: abschnittVon('setBlishExe'),
      meldungen: abschnittVon('setBossWarn'),
      webseiten: abschnittVon('setPopupModus'),
      daten: abschnittVon('setProfileDir'),
      sicherung: abschnittVon('btnCreateBackup'),
      discord: abschnittVon('setDiscordWebhook'),
      update: abschnittVon('btnUpdateCheck'),
      system: abschnittVon('setAutostart'),
      sicherheit: abschnittVon('setLockStatus'),
      lizenz: abschnittVon('btnLizenz'),
      diag: abschnittVon('setDiagText'),
    };

    // 6. Nichts darf ueber den Rahmen des Abschnitts hinausgehen.
    //
    // Wichtig: das war der gemeldete Fehler - der Knopf "Alle
    // wiederherstellen" ragte aus dem Abschnitt heraus. Ursache: die
    // Zeile (.row) kann nicht umbrechen, und das Auswahlfeld mit
    // den langen Dateinamen war breiter als die Spalte.
    const ueberragend = [];
    for (const s of modal.querySelectorAll('.sec')) {
      const rahmen = s.getBoundingClientRect();
      for (const el of s.querySelectorAll('input, select, button')) {
        const b = el.getBoundingClientRect();
        if (b.width < 1) continue;
        if (b.right > rahmen.right + 1 || b.left < rahmen.left - 1) {
          ueberragend.push((el.id || el.tagName) + ' (+' + Math.round(b.right - rahmen.right) + 'px)');
        }
      }
    }
    r.ueberragend = ueberragend;

    document.getElementById('setCancel').click();
    return r;
  })()`);

  console.log('\n=== Ergebnis ===');
  console.log('Abschnitte (' + out.abschnittAnzahl + '):');
  out.abschnitte.forEach((a, i) => console.log('  ' + (i + 1) + '. ' + a));
  console.log('Unsichtbare Steuerelemente: ' + (out.unsichtbar.join(', ') || '(keine)'));
  console.log('Doppelte Knoepfe:          ' + (out.doppelt.join(', ') || '(keine)'));
  console.log('Fehlende Felder:           ' + (out.fehlend.join(', ') || '(keine)'));
  console.log('Ueber den Rahmen:         ' + (out.ueberragend.join(', ') || '(keines)'));
  console.log('Die Zuordnung:');
  for (const k of Object.keys(out.wo)) {
    console.log('  ' + k.padEnd(12) + ' -> ' + out.wo[k]);
  }

  const ok = out.unsichtbar.length === 0
    && out.dunkelStandard === true
    && out.neuFelderDa.length === 0
    && out.autoUpdateDa === true
    && out.crashDa === true
    && out.loginAutoDa === true
    && out.blockTrackersDa === true
    && out.f4FelderDa.length === 0
    && out.keybindingsDa === true
    && out.kbResetDa === true
    && out.lockVaultHinweis === true
    && out.doppelt.length === 0
    && out.fehlend.length === 0
    && out.ueberragend.length === 0
    && out.abschnittAnzahl === 16
    && out.wo.gw2 === 'Guild Wars 2'
    && out.wo.anmeldung === 'Anmeldung'
    && out.wo.argumente === 'Zusätzliche Startargumente'
    && out.wo.fenster === 'Fenster & Darstellung'
    && out.wo.system === 'Start & System'
    && out.wo.blish === 'Blish HUD'
    && out.wo.meldungen === 'Benachrichtigungen'
    && out.wo.webseiten === 'Webseiten'
    && out.wo.daten === 'Daten & Speicherplatz'
    && out.wo.sicherung === 'Sicherung, Papierkorb & Protokoll'
    && out.wo.discord === 'Discord & Meldungen'
    && out.wo.update === 'Updates'
    && out.wo.sicherheit === 'Sicherheit'
    && out.wo.lizenz === 'Lizenzhinweise'
    && out.wo.diag === 'Info & Diagnose';

  console.log('\n' + (ok
    ? 'BESTANDEN: der Dialog ist ordentlich aufgebaut'
    : 'FEHLGESCHLAGEN: der Dialog hat noch Mucken'));

  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(ok ? 0 : 1);
});
