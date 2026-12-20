// ============================================================
// Runde 2 (1.3.0): Neue i18n-Schluessel und Tray-Texte
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ladeSprache } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const de = ladeSprache('de');
const en = ladeSprache('en');

test('R2 i18n: Schluesselanzahl identisch und alle neuen Schluessel vorhanden', () => {
  assert.strictEqual(Object.keys(de).length, Object.keys(en).length);
  const neu = [
    'tray.tooltipLocked', 'tray.updateInstall',
    'lock.gesperrt', 'lock.vaultError', 'pass.gesperrt', 'pass.vaultError',
    'set.lockVaultHint', 'set.lockBackgroundHint',
    'set.crashRestart', 'set.crashRestartHint',
    'set.updateAutoDownload', 'set.updateAutoDownloadHint',
    'set.updateDownloadedReady', 'set.updateReload', 'set.updateReloadDone',
    'set.backupMaxAgeDays', 'set.backupMaxAgeDaysHint',
    'set.backupMaxTotalMb', 'set.backupMaxTotalMbHint',
    'set.backupWarnDays', 'set.backupWarnDaysHint',
    'set.backupLimitsInvalid', 'set.backupExport',
    'set.backupExportDone', 'set.backupExportCanceled', 'set.backupExportFailed',
    'dash.backupToday', 'dash.backupDays', 'dash.backupNone',
    'dash.backupDefekt', 'dash.backupOld',
    'alerts.rangeLabel', 'alerts.range24', 'alerts.range7d', 'alerts.historyNone',
    'alerts.rearmLabel', 'alerts.rearmOff', 'alerts.rearm05', 'alerts.rearm1',
    'alerts.rearm2', 'alerts.rearm5', 'alerts.rearmHint', 'alerts.rearmHintOff',
    'alerts.rearmSaved',
    'ev.favMoveUp', 'ev.favMoveDown', 'ev.favDragTitle',
  ];
  for (const k of neu) {
    assert.ok(de[k], 'de fehlt: ' + k);
    assert.ok(en[k], 'en fehlt: ' + k);
  }
});

test('R2 i18n: Tray-Texte exakt und neue UI-Texte DE/EN', () => {
  assert.strictEqual(de['tray.tooltipLocked'], 'Guild Wars 2 Tool by FreakItOut – gesperrt');
  assert.strictEqual(en['tray.tooltipLocked'], 'Guild Wars 2 Tool by FreakItOut – locked');
  assert.strictEqual(de['tray.updateInstall'], 'Update installieren');
  assert.strictEqual(en['tray.updateInstall'], 'Install update');
  assert.strictEqual(de['set.crashRestart'], 'Nach einem Absturz automatisch neu starten (max. 2 Versuche)');
  assert.strictEqual(de['set.updateAutoDownload'], 'Update automatisch im Hintergrund herunterladen');
  assert.strictEqual(de['set.backupExport'], 'Sicherungsliste exportieren');
  assert.strictEqual(de['alerts.historyNone'], 'Noch kein Verlauf');
  assert.ok(/Erneut melden, wenn sich der Preis um \{percent\} % von der Schwelle entfernt hat/.test(de['alerts.rearmHint']));
  assert.ok(/\{percent\}/.test(en['alerts.rearmHint']));
  assert.strictEqual(de['set.updateDownloadedReady'], 'Update geladen – Installation beim Beenden/über Knopf');
  const html = lies('index.html');
  for (const k of ['set.crashRestart', 'set.updateAutoDownload', 'set.backupMaxAgeDays',
    'set.backupMaxTotalMb', 'set.backupWarnDays', 'set.backupExport',
    'set.lockVaultHint', 'set.lockBackgroundHint']) {
    assert.ok(html.includes('data-i18n="' + k + '"'), 'index.html nutzt ' + k);
  }
});
