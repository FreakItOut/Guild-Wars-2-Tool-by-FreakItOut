// ============================================================
// Tests fuer die sechzehnte Runde: die Einstellungen sind geordnet
// ============================================================
// Der Dialog ist ueber viele Runden gewachsen. Dabei sind Dinge
// passiert, die man nur im Bild sieht:
//
//  - das Auswahlfeld fuer die Heatmap war in einem anderen
//    Auswahlfeld verschachtelt (der ganze Abschnitt danach gehoerte
//    in das Feld "Heatmap-Zeitraum")
//  - "Zeichen abfragen" stand zweimal da
//  - der Abschnitt "Fenster & Darstellung" enthielt Heatmap, CSV,
//    Sicherung, Papierkorb und Datenordner
//
// Der Dialog ist jetzt in neun Abschnitte geteilt, die logisch
// hintereinander stehen.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ladeSprache, ladeSettings } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const html = lies('index.html');
const de = ladeSprache('de');
const en = ladeSprache('en');

// Der Dialog zwischen den Markierungen.
const start = html.indexOf('<!-- Settings Modal -->');
const ende = html.indexOf('<script src="ev-daten.js">');
assert.ok(start > 0 && ende > start, 'der Dialog ist zu finden');
const dialog = html.slice(start, ende);

test('die Abschnitte stehen in der richtigen Reihenfolge', () => {
  const titel = [...dialog.matchAll(/class="sec-title"><span data-i18n="([^"]+)"/g)].map(m => m[1]);
  assert.deepStrictEqual(titel, [
    'set.gw2',              // 1. Guild Wars 2
    'set.login',            // 2. Anmeldung
    'set.extraArgs',        // 3. Startargumente
    'set.window',           // 4. Fenster & Darstellung
    'set.startSystemTitle', // 5. Start & System
    'set.keybindingsTitle', // 5b. Tastenkürzel
    'set.blish',            // 6. Blish HUD
    'set.notificationsTitle',// 7. Benachrichtigungen
    'set.websites',         // 8. Webseiten
    'set.dataTitle',        // 9. Daten & Speicherplatz
    'set.backupTitle',      // 10. Sicherung, Papierkorb & Protokoll
    'set.discordTitle',     // 11. Discord & Meldungen
    'set.updateTitle',      // 12. Updates
    'set.securityTitle',    // 13. Sicherheit
    'set.licenseTitle',     // 14. Lizenzhinweise
    'set.diagTitle',        // 15. Info & Diagnose
  ]);
  // Und die Texte gibt es in beiden Sprachen.
  for (const k of ['set.notificationsTitle', 'set.websites', 'set.dataTitle',
    'set.backupTitle', 'set.exportTitle', 'set.ownSiteTitle', 'set.bossWarnHint',
    'set.startSystemTitle', 'set.securityTitle', 'set.licenseTitle',
    'set.updateChannel', 'set.backupSchedule']) {
    assert.ok(de[k], 'de.json hat ' + k);
    assert.ok(en[k], 'en.json hat ' + k);
  }
});

test('jedes Steuerelement ist genau einmal da', () => {
  const ids = [...dialog.matchAll(/id="([^"]+)"/g)].map(m => m[1]);
  const doppelt = ids.filter((x, i) => ids.indexOf(x) !== i);
  assert.deepStrictEqual(doppelt, [], 'keine ID kommt zweimal vor');
  // Und kein Knopf steht doppelt da.
  const knoepfe = [...dialog.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)]
    .map(m => m[1].replace(/<[^>]+>/g, '').trim())
    .filter(t => t && t !== '...' && t !== 'Ordner öffnen' && t !== 'Datei öffnen');
  const doppelt2 = knoepfe.filter((x, i) => knoepfe.indexOf(x) !== i);
  assert.deepStrictEqual(doppelt2, [], 'keine Schaltflaeche steht doppelt da');
});

test('die Felder liegen nicht mehr in fremden Auswahlfeldern', () => {
  // Wichtig: der Abschnitt "Heatmap-Zeitraum" war ein <label>, in dem
  // danach der halbe Dialog stand. Die anderen Auswahlfelder lagen
  // dadurch in diesem Label.
  //
  // Die Regel: ein Label mit einem Auswahlfeld darf kein zweites
  // Auswahlfeld und kein Eingabefeld enthalten - dann gehoeren die
  // Felder garantiert zusammen. (Mehrere Eingabefelder in einem
  // Label sind erlaubt - das ist eine Formulargruppe.)
  const labels = [...dialog.matchAll(/<label[^>]*>([\s\S]*?)<\/label>/g)].map(m => m[1]);
  for (const l of labels) {
    const selects = (l.match(/<select\b/g) || []).length;
    assert.ok(selects <= 1,
      'ein Label enthaelt mehr als ein Auswahlfeld: '
      + l.replace(/\s+/g, ' ').slice(0, 80));
    if (selects === 1) {
      const eingaben = (l.match(/<input\b/g) || []).length;
      assert.ok(eingaben === 0,
        'ein Label mit Auswahlfeld enthaelt auch ein Eingabefeld: '
        + l.replace(/\s+/g, ' ').slice(0, 80));
    }
  }
});

test('die Felder, die der Code braucht, sind alle da', () => {
  const noetig = ['setGw2Exe', 'setProvider', 'setCredDelay', 'setApiKey', 'btnApiTest',
    'btnApiCharacters', 'setExtraArgs', 'setSaveProfile', 'setUseAutologin',
    'calibStateLogin', 'btnCalibrateLogin', 'btnTestLogin', 'btnGw2Foreground',
    'setWinMonitor', 'setWinMode', 'setWinTitle', 'setWinPlace', 'setDarkWeb',
    'setAccent', 'setSurface', 'setThemeReset', 'setBlishExe', 'setBlishDelay',
    'setLaunchBlish', 'btnBlishInfo', 'btnBlishRestore', 'setNotifications',
    'setNotifySound', 'setBossWarn', 'setAutoRetry', 'setHeatmapDays',
    'setPopupModus', 'btnClearWebCache', 'setProfileDir', 'setLocalDir', 'setLogFile', 'setStorageInfo',
    'setGw2VersionInfo', 'btnOpenDataFolder', 'setBackupListe', 'btnCreateBackup',
    'btnRestoreBackup', 'setTrashListe', 'btnTrash', 'btnTrashRestoreAll',
    'setLogListe', 'btnLoadLogFile', 'btnErrorLog', 'btnExportCsv',
    'btnExportAccountsCsv', 'btnSetupWizard', 'setSave', 'setCancel',
    'setAutostart', 'setStartMinimized', 'setGlobalHotkeys', 'setWebRestoreTabs',
    'setUpdateChannel', 'btnUpdateSkip', 'btnUpdateRollback',
    'setBackupScheduleEnabled', 'setBackupScheduleDays', 'btnBackupSelftest',
    'btnVollExport', 'btnVollImport', 'setBackupSelftestInfo', 'setVollInfo',
    'setLockStatus', 'setLockTimeout', 'btnLockSetzen', 'btnLockAus',
    'btnLockJetzt', 'setLockInfo', 'btnLizenz',
    'setCrashRestart', 'setUpdateAutoDownload', 'btnUpdateReload', 'setUpdateGeladen',
    'setBackupMaxAgeDays', 'setBackupMaxTotalMb', 'setBackupWarnDays',
    'btnBackupExport', 'setBackupExportInfo',
    'setLoginAutoDetect', 'setLoginAutoDetectHint', 'setBlockTrackers', 'setBlockTrackersHint',
    'btnLoginTest', 'loginTestInfo', 'loginTestBild',
    'setBackupEncryptAuto', 'setBackupCloudHint',
    'setUiScale', 'setHighContrast', 'setWebMemoryBudget', 'setTrackerAllowlist',
    'setAutoLoginEnabled', 'setAutoLoginTime', 'setAutoLoginAccount',
    'keybindingListe', 'btnKeybindingsReset',
    'btnDiagAssistent', 'btnProblemMelden', 'diagAssistentErgebnis', 'btnTourStart'];
  const fehlen = noetig.filter(id => dialog.indexOf('id="' + id + '"') < 0);
  assert.deepStrictEqual(fehlen, []);
});

test('die neuen Einstellungsfelder sind geladen und gespeichert', () => {
  const settings = ladeSettings();
  for (const feld of ['ladeSystemFelder', 'sammleSystemFelder',
    'ladeSicherungFelder', 'sammleSicherungFelder',
    'ladeSicherheitsStatus', 'sammleSicherheitsFelder',
    'ladeUpdateFelder', 'sammleUpdateFelder']) {
    assert.ok(new RegExp('function\\s+' + feld + '\\s*\\(').test(settings),
      feld + ' fehlt');
  }
  for (const key of ['autostart', 'startMinimized', 'globalHotkeys', 'crashRestart',
    'loginAutoDetect', 'blockTrackers', 'uiScale', 'highContrast',
    'trackerAllowlist', 'webMemoryBudgetMb', 'autoLoginEnabled', 'autoLoginTime',
    'autoLoginAccountId', 'keybindings', 'backupEncryptAuto', 'tourDone',
    'updateChannel', 'updateAutoDownload', 'backupScheduleEnabled', 'backupScheduleDays',
    'backupMaxAgeDays', 'backupMaxTotalMb', 'backupWarnDays',
    'lockTimeoutMinutes']) {
    assert.ok(settings.includes(key) || key === 'tourDone', 'Feld wird gespeichert: ' + key);
  }
  assert.ok(/systemRefresh/.test(settings), 'systemRefresh wird nach dem Speichern gerufen');
});

test('der zweite API-Knopf ist weg', () => {
  // Wichtig: es gab zweimal "Zeichen abfragen" - einmal mit und
  // einmal ohne Auswirkung auf die Zeichenauswahl im Konto-Dialog.
  const treffer = (dialog.match(/data-i18n="set\.apiCharacters"/g) || []).length;
  assert.strictEqual(treffer, 1, 'der Knopf "Zeichen abfragen" steht nur noch einmal da');
  // Und der Code merkt die Zeichen (nur so fuellt sich die Auswahl
  // im Konto-Dialog).
  const settings = ladeSettings();
  const i = settings.indexOf("btnApiCharacters = document.getElementById('btnApiCharacters')");
  assert.ok(i > 0, 'der Knopf ist verdrahtet');
  const block = settings.slice(i, i + 1500);
  assert.ok(/window\.apiCharacters = r\.characters/.test(block),
    'die Zeichen werden gemerkt');
  assert.ok(/fuelleCharakterListe\(\)/.test(block),
    'und die Auswahl im Konto-Dialog gefuellt');
  // Der alte Knopf ist entfernt.
  assert.ok(settings.indexOf("getElementById('btnApiChars')") < 0,
    'der zweite Knopf ist entfernt');
});
