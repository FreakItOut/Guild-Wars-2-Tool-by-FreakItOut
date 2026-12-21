// ============================================================
// Ausbau 1.3: Neue Einstellungen und ihre Verdrahtung
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const de = JSON.parse(lies('lang', 'de.json'));
const en = JSON.parse(lies('lang', 'en.json'));
const html = lies('index.html');
const settings = [
  lies('js', 'settings', 'dialog.js'),
  lies('js', 'settings', 'theme.js'),
  lies('js', 'settings', 'update.js'),
  lies('js', 'settings', 'sicherung.js'),
  lies('js', 'settings', 'system.js'),
  lies('js', 'settings', 'sicherheit.js'),
].join('\n');

test('Einstellungen: Start & System Felder und systemRefresh', () => {
  for (const id of ['setAutostart', 'setStartMinimized', 'setGlobalHotkeys', 'setCrashRestart',
    'setLoginAutoDetect', 'setBlockTrackers']) {
    assert.ok(html.includes('id="' + id + '"'), 'Feld fehlt: ' + id);
  }
  assert.ok(/set\.globalHotkeysHint/.test(html));
  assert.ok(/set\.crashRestart/.test(html) && /set\.crashRestartHint/.test(html));
  assert.ok(/set\.loginAutoDetect/.test(html) && /set\.loginAutoDetectHint/.test(html));
  assert.ok(/set\.blockTrackers/.test(html) && /set\.blockTrackersHint/.test(html));
  assert.ok(/autostart:/.test(settings) && /startMinimized:/.test(settings) && /globalHotkeys:/.test(settings)
    && /crashRestart:/.test(settings) && /loginAutoDetect:/.test(settings) && /blockTrackers:/.test(settings));
  assert.ok(/typeof window\.api\.systemRefresh === 'function'/.test(lies('js', 'settings', 'system.js')),
    'systemRefresh wird mit typeof geprueft');
  assert.ok(/systemRefreshAufrufen\(\)/.test(lies('js', 'settings', 'theme.js')),
    'systemRefresh wird nach dem Speichern aufgerufen');
  assert.ok(/systemRefreshNachKontoAenderung\(\)/.test(lies('js', 'accounts.js')),
    'systemRefresh wird auch nach Kontoaenderungen aufgerufen');
  assert.ok(/setWebRestoreTabs/.test(html));
});

test('Einstellungen: Updates mit Kanal, Skip und Rollback', () => {
  const update = lies('js', 'settings', 'update.js');
  assert.ok(/id="setUpdateChannel"/.test(html));
  assert.ok(/value="stable"/.test(html) && /value="beta"/.test(html));
  assert.ok(/id="setUpdateBetaHint"/.test(html));
  assert.ok(/checkUpdate\(opts\)/.test(update) && /manuell: true/.test(update),
    'manuelle Suche schickt {manuell:true}');
  assert.ok(/id="btnUpdateSkip"/.test(html));
  assert.ok(/skipUpdateVersion: version/.test(update), 'Version ueberspringen speichert in Config');
  assert.ok(/r\.grund === 'uebersprungen'/.test(update));
  assert.ok(/id="btnUpdateRollback"/.test(html));
  assert.ok(/typeof window\.api\.updateRollbackInfo !== 'function'/.test(update));
  assert.ok(/typeof window\.api\.updateRollback !== 'function'/.test(update));
  assert.ok(/bestaetigenDialog\(t\('set\.updateRollbackConfirm'\)\)/.test(update),
    'Rollback fragt ueber den modalen Dialog nach');
  assert.ok(/btnUpdateSkip/.test(html) && /style="display:none"/.test(
    html.slice(html.indexOf('id="btnUpdateSkip"') - 120, html.indexOf('id="btnUpdateSkip"') + 160)));
  assert.ok(/updateChannel/.test(update));
  assert.ok(/id="setUpdateAutoDownload"/.test(html));
  assert.ok(/updateAutoDownload/.test(update), 'Update-Auto-Download wird gespeichert');
  assert.ok(/updateDownloaded/.test(update) && /id="setUpdateGeladen"/.test(html),
    'geladenes Update hat sichtbaren Zustand');
  assert.ok(/btnUpdateReload/.test(html) && /updateStatusAktualisieren/.test(update),
    'Update-Status laesst sich neu laden');
});

test('Einstellungen: Sicherung, Selbsttest und Komplett-Transfer', () => {
  for (const id of ['setBackupScheduleEnabled', 'setBackupScheduleDays',
    'setBackupMaxAgeDays', 'setBackupMaxTotalMb', 'setBackupWarnDays',
    'btnBackupSelftest', 'btnBackupExport', 'setBackupExportInfo',
    'btnVollExport', 'btnVollImport']) {
    assert.ok(html.includes('id="' + id + '"'), 'Element fehlt: ' + id);
  }
  const theme = lies('js', 'settings', 'theme.js');
  assert.ok(/Number\.isInteger\(backupTage\) \|\| backupTage < 1 \|\| backupTage > 14/.test(theme),
    'Tagesanzahl wird auf 1-14 geprueft');
  assert.ok(/backupScheduleInvalid/.test(theme));
  const sicherung = lies('js', 'settings', 'sicherung.js');
  assert.ok(/backupMaxAgeDays/.test(sicherung) && /backupMaxTotalMb/.test(sicherung)
    && /backupWarnDays/.test(sicherung) && /backupExportListe/.test(sicherung),
    'Aufbewahrungsgrenzen, Warnschwelle und Export sind verdrahtet');
  assert.ok(/typeof window\.api\.backupSelftest !== 'function'/.test(sicherung));
  assert.ok(/typeof window\.api\.backupExportListe !== 'function'/.test(sicherung));
  assert.ok(/backupSelftestResult/.test(sicherung));
  assert.ok(/typeof window\.api\.vollExport !== 'function'/.test(sicherung));
  assert.ok(/typeof window\.api\.vollImport !== 'function'/.test(sicherung));
  assert.ok(/vollExportDone/.test(sicherung) && /vollImportDone/.test(sicherung));
  assert.ok(/abgebrochen: true/.test(sicherung), 'Abbruch des Dateidialogs wird sauber behandelt');
  assert.ok(/passwortDialog\(/.test(sicherung), 'nutzt den wiederverwendbaren Passwort-Dialog');
});

test('Einstellungen: Sicherheit (Schloss) und Lizenzhinweise', () => {
  for (const id of ['setLockStatus', 'setLockTimeout', 'btnLockSetzen',
    'btnLockAus', 'btnLockJetzt', 'btnLizenz', 'licenseModal', 'licenseText']) {
    assert.ok(html.includes('id="' + id + '"'), 'Element fehlt: ' + id);
  }
  for (const m of ['5', '15', '30', '60', '120']) {
    assert.ok(new RegExp('<option value="' + m + '"').test(html), 'Timeout-Option fehlt: ' + m);
  }
  const sec = lies('js', 'settings', 'sicherheit.js');
  assert.ok(/window\.api\.lockStatus/.test(sec));
  assert.ok(/window\.api\.lockEinrichten/.test(sec));
  assert.ok(/window\.api\.lockAendern/.test(sec));
  assert.ok(/window\.api\.lockAus/.test(sec));
  assert.ok(/window\.api\.lizenzen/.test(sec));
  assert.ok(/modalOeffnen\(modal, close\)/.test(sec), 'Lizenzdialog oeffnet mit Fokus');
  assert.ok(/modalSchliessen\(document\.getElementById\('licenseModal'\)\)/.test(sec));
  assert.ok(/textContent = teile\.length \? teile\.join/.test(sec), 'Lizenz und Hinweise werden angezeigt');
  assert.ok(/sammleSicherheitsFelder/.test(sec) && /lockTimeoutMinutes/.test(sec));
  assert.ok(/lockStatusAktualisieren/.test(sec) || /lockStatusAktualisieren/.test(lies('js', 'lock.js')));
});

test('Einstellungen: neue Texte sind in DE und EN vorhanden', () => {
  for (const k of ['set.startSystemTitle', 'set.autostart', 'set.startMinimized',
    'set.globalHotkeys', 'set.globalHotkeysHint', 'set.webRestoreTabs',
    'set.updateChannel', 'set.updateChannelStable', 'set.updateChannelBeta',
    'set.updateBetaHint', 'set.updateSkip', 'set.updateSkipped', 'set.updateRollback',
    'set.updateRollbackConfirm', 'set.backupSchedule', 'set.backupScheduleDays',
    'set.backupScheduleInvalid', 'set.backupSelftest', 'set.vollExport', 'set.vollImport',
    'set.securityTitle', 'set.lockLabel', 'set.lockStatusOn', 'set.lockStatusOff',
    'set.lockSet', 'set.lockChange', 'set.lockDisable', 'set.lockNow',
    'set.licenseTitle', 'set.licenseOpen', 'set.licenseLoading']) {
    const [a, b] = k.split('.');
    assert.ok(de[a] && de[a][b], 'de fehlt: ' + k);
    assert.ok(en[a] && en[a][b], 'en fehlt: ' + k);
  }
});
