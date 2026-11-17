// ============================================================
// Runde 18: Sicherheit, Zuverlaessigkeit, Diagnose
// ============================================================
// Diese Tests pruefen die Quelltexte. Die Wege, die ein echtes
// Electron-Fenster brauchen, stehen in tools/pruefe-runde18.js.
const fs = require('fs');
const path = require('path');
const test = require('node:test');
const assert = require('node:assert');
const { ladeSprache, ladeSettings, ladeConfig, ladeIpc, ladeMain } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');

const main = ladeMain();
const ipc = ladeIpc();
const preload = lies('electron', 'preload.js');
const config = ladeConfig();
const tray = lies('electron', 'tray.js');
const settings = ladeSettings();
const shortcuts = lies('js', 'shortcuts.js');
const browsers = lies('js', 'browsers.js');
const i18n = lies('js', 'i18n.js');
const html = lies('index.html');
const css = lies('styles.css');
const pkg = JSON.parse(lies('package.json'));
const de = ladeSprache('de');
const en = ladeSprache('en');

test('1: die Config hat Version 4 und echte Benachrichtigungsfelder', () => {
  assert.match(config, /configVersion:\s*4/);
  assert.match(config, /notifyEnabled:\s*true/);
  assert.match(config, /notifySound:\s*true/);
  assert.match(config, /4:\s*\(roh, cfg\)/);
  assert.match(config, /cfg\.notifyEnabled === undefined/);
});

test('2: die alten Update-Schluessel und lastAccountId werden entfernt', () => {
  for (const k of ['updateUrl', 'updateCheckOnStart', 'lastAccountId']) {
    assert.ok(config.includes("'" + k + "'"), k + ' steht in der Liste der veralteten Schluessel');
  }
});

test('3: vor der Profilkopie wird der freie Platz geprueft', () => {
  assert.match(config, /function pruefePlatzFrei/);
  assert.match(config, /fs\.statfsSync/);
  assert.match(config, /pruefePlatzFrei\(dst, before\)/);
  assert.match(config, /err\.noSpace/);
  assert.ok(de['err.noSpace'] && en['err.noSpace'], 'err.noSpace gibt es in beiden Sprachen');
});

test('4: Downloads haengen an jeder Session, nicht nur am Hauptfenster', () => {
  assert.match(main, /function richteDownloadsEin/);
  assert.match(main, /_downloadSessions/);
  assert.match(main, /richteDownloadsEin\(mainWindow\.webContents\.session\)/);
  assert.match(main, /richteDownloadsEin\(contents\.session\)/);
  assert.match(main, /will-download/);
  assert.match(main, /dataDirPath\(\), 'downloads'/);
});

test('5: gefaehrliche Downloads werden gefragt, sichere nicht abgebrochen', () => {
  const block = main.slice(main.indexOf('function richteDownloadsEin'), main.indexOf('function allowFraming'));
  assert.ok(block.length > 100, 'der Download-Block ist zu finden');
  assert.match(block, /\.exe.*\.msi.*\.bat.*\.cmd.*\.ps1/);
  assert.match(block, /dl\.warnTitle/);
  assert.match(block, /if \(antwort !== 0\)/);
  // preventDefault steht NUR im Abbruch-Zweig, nicht mehr davor.
  const vorWarnung = block.slice(0, block.indexOf('if (gefaehrlich)'));
  assert.ok(!/preventDefault/.test(vorWarnung), 'sichere Downloads werden nicht abgebrochen');
});

test('6: das Hauptfenster kann nicht auf fremde Seiten wegnavigieren', () => {
  assert.match(main, /function sichereHauptfensterNavigation/);
  assert.match(main, /will-navigate/);
  assert.match(main, /setWindowOpenHandler/);
  assert.match(main, /pathToFileURL/);
  assert.match(main, /shell\.openExternal/);
});

test('7: Webviews bekommen nur eine kurze Allowlist an Berechtigungen', () => {
  assert.match(main, /WEBVIEW_BERECHTIGUNGEN/);
  assert.match(main, /clipboard-sanitized-write/);
  assert.match(main, /pointerLock/);
  assert.match(main, /setPermissionCheckHandler/);
  const block = main.slice(main.indexOf('setPermissionRequestHandler'), main.indexOf('setPermissionRequestHandler') + 500);
  assert.ok(!/callback\(false\)/.test(block), 'nicht mehr pauschal alles verweigern');
});

test('8: Header werden nur noch fuer die Hauptseite entfernt', () => {
  assert.match(main, /resourceType !== 'mainFrame'/);
});

test('9: globale Fehler werden protokolliert statt still zu beenden', () => {
  assert.match(main, /process\.on\('uncaughtException'/);
  assert.match(main, /process\.on\('unhandledRejection'/);
  assert.match(main, /app\.globalErrorLog/);
  assert.match(main, /app\.globalErrorTitle/);
});

test('10: path:open und path:show pruefen den Pfad', () => {
  assert.match(ipc, /function pfadErlaubt/);
  assert.match(ipc, /path:open[\s\S]{0,140}pfadErlaubt/);
  assert.match(ipc, /path:show[\s\S]{0,140}pfadErlaubt/);
  assert.match(ipc, /dataDirPath\(\), profileDirPath\(\), gw2LocalDir\(\), exeDir\(\)/);
});

test('11: Diagnose hat eigene IPC-Wege', () => {
  assert.match(ipc, /app:info/);
  assert.match(ipc, /diag:save/);
  assert.match(ipc, /process\.versions\.electron/);
  assert.match(preload, /appInfo:/);
  assert.match(preload, /saveDiagnostics:/);
});

test('12: der Discord-Webhook wird nicht exportiert', () => {
  assert.match(ipc, /'discordWebhook'/);
  assert.match(ipc, /'discordWebhookEnc'/);
});

test('13: doppeltes discordTest ist bereinigt', () => {
  const anzahl = (preload.match(/discordTest:/g) || []).length;
  assert.strictEqual(anzahl, 1, 'discordTest steht genau einmal im Preload');
});

test('14: Webview-Abstuerze werden erkannt und neu geladen', () => {
  assert.match(browsers, /render-process-gone/);
  assert.match(browsers, /function behandleWebviewAbsturz/);
  assert.match(browsers, /web-crash/);
  assert.match(browsers, /web\.crashed/);
  assert.match(main, /web\.crashedLog/);
});

test('15: Einstellungen haben Suche, Diagnose und keine Popups mehr', () => {
  assert.match(settings, /function filtereEinstellungen/);
  assert.match(settings, /async function ladeDiagnose/);
  assert.match(settings, /appInfo\(\)/);
  assert.match(settings, /saveDiagnostics/);
  assert.ok(!/window\.open\('', '_blank', 'width=/.test(settings), 'das Fehlerprotokoll oeffnet kein Fenster mehr');
  assert.match(html, /id="setSearch"/);
  assert.match(html, /id="setDiagText"/);
  assert.match(html, /id="btnDiagCopy"/);
  assert.match(html, /id="btnDiagSave"/);
});

test('16: die neuen Papierkorb- und Protokollknoepfe sind verdrahtet', () => {
  assert.match(html, /id="btnEmptyTrash"/);
  assert.match(html, /id="btnPurgeTrash"/);
  assert.match(html, /id="btnClearErrorLog"/);
  assert.match(settings, /window\.api\.emptyTrash\(\)/);
  assert.match(settings, /window\.api\.purgeAccount\(id\)/);
  assert.match(settings, /window\.api\.clearErrorLog\(\)/);
});

test('17: Benachrichtigungen stehen in der Config und im Speichern-Payload', () => {
  assert.match(settings, /config\.notifyEnabled !== false/);
  assert.match(settings, /notifyEnabled:/);
  assert.match(shortcuts, /config\.notifyEnabled === false/);
});

test('18: Barrierefreiheit: Aria-Labels, Live-Bereiche, weniger Bewegung', () => {
  assert.match(html, /data-i18n-aria-label/);
  assert.match(html, /aria-live="polite"/);
  assert.match(i18n, /data-i18n-aria-label/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /\.diag-text/);
  assert.match(css, /\.web-crash/);
});

test('19: das Tray hat Alle-beenden, Benachrichtigungen und Datenordner', () => {
  assert.match(tray, /tray\.stopAll/);
  assert.match(tray, /tray\.notificationsOn/);
  assert.match(tray, /tray\.notificationsOff/);
  assert.match(tray, /tray\.dataFolder/);
  assert.match(tray, /ctx\.saveConfig/);
  assert.match(main, /saveConfig, dataDirPath, launches/);
});

test('20: Build und Starttest sind vorbereitet', () => {
  assert.deepStrictEqual(pkg.build.electronLanguages, ['de', 'en']);
  assert.strictEqual(pkg.build.appId, 'com.freakitout.gw2launcher');
  assert.ok(pkg.scripts['test:built'], 'test:built ist da');
  const start = lies('tools', 'start-built.js');
  assert.match(start, /os\.tmpdir\(\)/);
  assert.ok(!/path\.join\(__dirname, 'built-start\.log'\)/.test(start), 'das Log liegt nicht im Quellbaum');
});

test('21: alle neuen Texte gibt es in beiden Sprachen', () => {
  const keys = [
    'app.globalErrorTitle', 'app.globalErrorText', 'app.globalErrorLog',
    'dl.warnTitle', 'dl.warnText', 'dl.save', 'dl.cancel', 'dl.done', 'dl.failed',
    'web.crashed', 'web.crashedReload', 'web.reload', 'web.crashedLog',
    'set.search', 'set.searchResults', 'set.searchNone',
    'set.diagTitle', 'set.diagRefresh', 'set.diagCopy', 'set.diagSave',
    'set.diagHint', 'set.diagLoading', 'set.diagVersion', 'set.diagRuntime',
    'set.diagSystem', 'set.diagConfig', 'set.diagPaths', 'set.diagData',
    'set.diagExe', 'set.diagProfile', 'set.diagLocal', 'set.diagStorage',
    'set.diagProfiles', 'set.diagBackups', 'set.diagCache', 'set.diagFree',
    'set.diagErrors', 'set.diagNone', 'set.diagCopied', 'set.diagSaved',
    'set.diagFailed', 'set.errorLogClear', 'set.errorLogClearConfirm',
    'set.errorLogCleared', 'set.trashPurge', 'set.trashPurgeConfirm',
    'set.trashPurged', 'set.trashEmpty', 'set.trashEmptyConfirm', 'set.trashEmptied',
    'tray.stopAll', 'tray.notificationsOn', 'tray.notificationsOff', 'tray.dataFolder',
  ];
  for (const k of keys) {
    assert.ok(de[k], 'de.json hat ' + k);
    assert.ok(en[k], 'en.json hat ' + k);
  }
});
