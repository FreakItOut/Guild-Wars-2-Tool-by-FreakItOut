// ============================================================
// Tests fuer die vierzehnte Verbesserungsrunde
// ============================================================
//  1  Die Fehlerfenster sind uebersetzt
//  2  Die Sicherung der Config ist atomar
//  3  Der Ereignisplan liegt auch auf der Platte
//  4  Hoechstens 10 Protokolldateien
//  5  Der Browser-Cache wird beim Beenden aufgeraeumt
//  7  Fensterlage und Groesse werden gemerkt
//  8  Das Konto kann neu gestartet werden
//  9  Der Blish-Status steht auf der Konto-Karte
// 10  Die Tastenkuerzel stehen im Tool
// 13  Jedes Konto kann eigene Startargumente haben
// 14  Jedes Konto kann eine eigene Verzoegerung haben
// 15  Der Papierkorb kann alles zurueckholen
// 16  Die Sicherung ist eine Datei (ZIP)
// 17  Es gibt eine automatische taegliche Sicherung
// 19  Ein Absturz wird gemeldet
// 20  Die GW2-Version wird angezeigt
// 21  Die eigenen Ereignisse erinnern
// 22  Die Web-Reiter merken sich ihre Adresse
// 23  Die Farm-Routen haben eine Wochenuebersicht
// 24  Der Speicherplatz wird angezeigt
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeSprache, ladeCore, ladeSettings, ladeConfig, ladeIpc, ladeMain } = require('./sprach-test-helfer');
const { ladeLaunch } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const de = ladeSprache('de');
const en = ladeSprache('en');

function ohneKommentare(text) {
  return String(text || '').split('\n')
    .filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l))
    .join('\n');
}

// ---------- 1: die Fehlerfenster ----------

test('1: die Fehlerfenster kommen aus der Sprachdatei', () => {
  const main = ohneKommentare(ladeMain());
  assert.ok(!/showErrorBox\('Start fehlgeschlagen'/.test(main),
    'der Startfehler ist nicht mehr fest eingetragen');
  assert.ok(!/showErrorBox\('Ladefehler'/.test(main), 'der Ladefehler auch nicht');
  assert.ok(!/showErrorBox\('Absturz'/.test(main), 'der Absturz auch nicht');
  assert.ok(/showErrorBox\(tMain\('app\.startFailedTitle'\)/.test(main),
    'der Startfehler kommt aus der Sprachdatei');
  assert.ok(/showErrorBox\(tMain\('app\.crashTitle'\)/.test(main),
    'der Absturz auch');
  for (const k of ['app.startFailedTitle', 'app.startFailedText', 'app.startFailedLog',
    'app.loadErrorTitle', 'app.crashTitle', 'app.crashText', 'app.crashedLog',
    'app.unresponsiveLog']) {
    assert.ok(de[k], 'de.json hat ' + k);
    assert.ok(en[k], 'en.json hat ' + k);
  }
});

// ---------- 2: die Sicherung der Config ----------

test('2: die Sicherung der Config wird atomar geschrieben', () => {
  const cfg = ladeConfig();
  assert.ok(/bakTmp/.test(cfg), 'die Sicherung geht ueber eine temporaere Datei');
  assert.ok(/renameSync\(bakTmp, configPath\(\) \+ '\.bak'\)/.test(cfg),
    'und wird dann umbenannt - so ist sie nie halb geschrieben');
  // Die echte Probe: die Sicherung bekommt den Stand von vorher.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2cfg-'));
  const vorher = process.env.PORTABLE_EXECUTABLE_DIR;
  try {
    process.env.PORTABLE_EXECUTABLE_DIR = tmp;
    const cfgMod = require(path.join(wurzel, 'electron', 'config.js'));
    const stand = { gw2Exe: 'x', accounts: [{ id: '1', name: 'Main' }] };
    cfgMod.saveConfig(stand);
    cfgMod.saveConfig(stand);
    fs.writeFileSync(path.join(tmp, 'config.json'), '{ kaputt', 'utf8');
    const gelesen = cfgMod.loadConfig();
    assert.strictEqual(gelesen.accounts.length, 1,
      'die Konten kommen aus der Sicherung');
    assert.strictEqual(gelesen.accounts[0].name, 'Main', 'und sind vollstaendig');
  } finally {
    if (vorher === undefined) delete process.env.PORTABLE_EXECUTABLE_DIR;
    else process.env.PORTABLE_EXECUTABLE_DIR = vorher;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// ---------- 3: der Ereignisplan auf der Platte ----------

test('3: der Ereignisplan liegt auch auf der Platte', () => {
  const ev = lies('electron', 'evplan.js');
  assert.ok(/eventplan\.json/.test(ev),
    'der Plan wird in eine Datei geschrieben - sonst ist die Eventliste nach einem Neustart ohne Internet leer');
  assert.ok(/lesePlanDatei|planDatei/.test(ev), 'und er wird von dort gelesen');
});

// ---------- 4: die Protokolldateien ----------

test('4: hoechstens 10 Protokolldateien bleiben', () => {
  const main = ladeMain();
  assert.ok(/PROTOKOLL_MAX_DATEIEN = 10/.test(main),
    'die Zahl der Dateien ist begrenzt');
  assert.ok(/gefunden\.length - PROTOKOLL_MAX_DATEIEN/.test(main),
    'und die alten werden entfernt');
});

// ---------- 5: der Browser-Cache ----------

test('5: der Browser-Cache wird beim Beenden aufgeraeumt', () => {
  const quit = lies('electron', 'quit.js');
  assert.ok(/function raeumeCache/.test(quit), 'die Funktion gibt es');
  assert.ok(/'Cache'/.test(quit) && /'Code Cache'/.test(quit),
    'die Caches werden entfernt');
  // Wichtig: die Partitions selbst bleiben - dort liegen die Cookies
  // der Webseiten. Nur die Caches darin werden entfernt.
  const cacheBlock = (quit.match(/const CACHE_ORDNER = \[[\s\S]*?\];/) || [''])[0];
  assert.ok(!/Partitions/.test(cacheBlock),
    'die Partitions selbst werden nicht entfernt - dort liegen die Cookies');
  assert.ok(/Partitions/.test(quit),
    'die Caches in den Partitions werden aber entfernt');
  assert.ok(/raeumeCache\(datenOrdner\)/.test(quit), 'und sie laeuft beim Beenden');
});

// ---------- 7: die Fensterlage ----------

test('7: Fensterlage und Groesse werden gemerkt', () => {
  const main = ladeMain();
  assert.ok(/function holeFensterGroesse/.test(main), 'die Groesse wird gelesen');
  assert.ok(/windowBounds/.test(main), 'und gemerkt');
  assert.ok(/getAllDisplays\(\)\.some/.test(main),
    'ein Stand von einem anderen Monitor wird ignoriert - sonst waere das Fenster aus dem Bild');
  assert.ok(/mainWindow\.on\('close'/.test(main),
    'gespeichert wird erst beim Schliessen - bei jedem "move" wuerde die Config dauernd geschrieben');
});

// ---------- 8: der Neustart ----------

test('8: das Konto kann neu gestartet werden', () => {
  const lau = ladeLaunch();
  assert.ok(/ipcMain\.handle\('launch:restart'/.test(lau), 'der Neustart gibt es');
  assert.ok(/mitStartSperre/.test(lau.slice(lau.indexOf("launch:restart'"), lau.indexOf("launch:restart'") + 2000)),
    'er nimmt die Start-Sperre - sonst koennten zwei Instanzen laufen');
  assert.ok(/warteAufEnde/.test(lau.slice(lau.indexOf("launch:restart'"), lau.indexOf("launch:restart'") + 3000)),
    'und wartet, bis GW2 beendet ist');
  const core = ladeCore();
  assert.ok(/data-action="restart"/.test(core), 'die Karte hat den Knopf');
  const acc = lies('js', 'accounts.js');
  assert.ok(/launchRestart/.test(acc), 'und der Knopf ist verdrahtet');
  assert.ok(/launchRestart: /.test(lies('electron', 'preload.js')),
    'der Weg existiert im Preload');
});

// ---------- 9: der Blish-Status ----------

test('9: der Blish-Status steht auf der Konto-Karte', () => {
  const core = ladeCore();
  assert.ok(/function blishHinweis/.test(core), 'der Hinweis gibt es');
  assert.ok(/blishStatus\.laeuft/.test(core), 'er nennt den Zustand');
  assert.ok(/!config\.launchBlish \|\| !config\.blishExe/.test(core),
    'er steht nur da, wenn Blish ueberhaupt benutzt wird');
  assert.ok(/ladeBlishStatus/.test(lies('js', 'app.js')),
    'der Status wird beim Start geholt');
  assert.ok(de['acc.blishRunning'] && de['acc.blishMissing'], 'die Texte gibt es');
});

// ---------- 10: die Tastenkuerzel ----------

test('10: die Tastenkuerzel stehen im Tool', () => {
  const html = lies('index.html');
  assert.ok(/id="shortcutModal"/.test(html), 'der Dialog gibt es');
  assert.ok(/id="shortcutList"/.test(html), 'und eine Liste');
  assert.ok(/id="btnShortcuts"/.test(html), 'und einen Knopf dafuer');
  const sh = lies('js', 'shortcuts.js');
  assert.ok(/const KURZEL_LISTE/.test(sh), 'die Liste steht im Code');
  assert.ok(/Strg\+R/.test(sh), 'auch Strg+R');
  assert.ok(/Alt\+0/.test(sh), 'und Alt+0');
  for (const k of ['shortcut.acc1', 'shortcut.tab1', 'shortcut.save', 'shortcut.find',
    'shortcut.refresh', 'shortcut.reload', 'shortcut.closeModal', 'shortcut.esc']) {
    assert.ok(de[k] && en[k], k + ' gibt es in beiden Sprachen');
  }
});

// ---------- 13/14: die Konto-Eigenheiten ----------

test('13: jedes Konto kann eigene Startargumente haben', () => {
  const ipc = ladeIpc();
  assert.ok(/'extraArgs'/.test(ipc), 'das Feld wird gespeichert');
  const lau = ladeLaunch();
  assert.ok(/acc\.extraArgs/.test(lau), 'und beim Start benutzt');
  assert.ok(/const alleArgs = /.test(lau), 'zusammen mit den globalen Argumenten');
  const html = lies('index.html');
  assert.ok(/id="accExtraArgs"/.test(html), 'das Feld gibt es im Dialog');
  const acc = lies('js', 'accounts.js');
  assert.ok(/accExtraArgs/.test(acc), 'und es wird gefuellt und gespeichert');
});

test('14: jedes Konto kann eine eigene Verzoegerung haben', () => {
  const ipc = ladeIpc();
  assert.ok(/'credDelayMs'/.test(ipc), 'das Feld wird gespeichert');
  const lau = ladeLaunch();
  assert.ok(/acc\.credDelayMs/.test(lau), 'und beim Start benutzt');
  assert.ok(/kontoDelay \|\| Number\(cfg\.credentialLoginDelayMs\)/.test(lau),
    'das Konto hat Vorrang vor der globalen Einstellung');
  const html = lies('index.html');
  assert.ok(/id="accCredDelay"/.test(html), 'das Feld gibt es im Dialog');
});

// ---------- 15: der Papierkorb ----------

test('15: der Papierkorb kann alles zurueckholen', () => {
  const ipc = ladeIpc();
  assert.ok(/ipcMain\.handle\('acc:restoreAll'/.test(ipc), 'der Weg gibt es');
  assert.ok(/delete acc\.deletedAt/.test(ipc), 'und hebt die Loeschung auf');
  assert.ok(/id="btnTrashRestoreAll"/.test(lies('index.html')), 'der Knopf gibt es');
  assert.ok(/restoreAllAccounts/.test(ladeSettings()), 'und ist verdrahtet');
});

// ---------- 16: die Sicherung als Datei ----------

test('16: die Sicherung ist eine ZIP-Datei', () => {
  const zip = lies('electron', 'zip.js');
  assert.ok(/function schreibeZip/.test(zip), 'das Schreiben gibt es');
  assert.ok(/function leseZip/.test(zip), 'und das Lesen');
  assert.ok(/0x04034b50/.test(zip) && /0x02014b50/.test(zip),
    'die Datei hat den ZIP-Header');
  const backup = lies('electron', 'backup.js');
  assert.ok(/erstelleZip/.test(backup), 'das Backup-Modul nutzt die ZIP-Datei');
  // Und ein echter Rundlauf.
  const { schreibeZip, leseZip } = require(path.join(wurzel, 'electron', 'zip.js'));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2zip-'));
  try {
    const ziel = path.join(tmp, 'test.zip');
    const gross = Buffer.alloc(50000, 7);
    schreibeZip([
      { name: 'config.json', inhalt: Buffer.from('{"a":1}', 'utf8') },
      { name: 'Local - main.dat', inhalt: gross },
    ], ziel);
    const gelesen = leseZip(ziel);
    assert.strictEqual(gelesen.length, 2, 'beide Dateien sind drin');
    assert.strictEqual(gelesen[0].inhalt.toString('utf8'), '{"a":1}', 'der Inhalt stimmt');
    assert.ok(gelesen[1].inhalt.equals(gross), 'auch bei der grossen Datei');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// ---------- 17: die automatische Sicherung ----------

test('17: es gibt eine automatische taegliche Sicherung', () => {
  const main = ladeMain();
  assert.ok(/backup\.automatischeSicherung\(\)/.test(main),
    'beim Start wird gesichert');
  const backup = lies('electron', 'backup.js');
  assert.ok(/MAX_AUTOSICHERUNGEN = 5/.test(backup),
    'die Zahl der automatischen Sicherungen ist begrenzt');
  assert.ok(/function automatischeSicherung/.test(backup), 'die Funktion gibt es');
  // Wichtig: ohne die Profile - die sind je 60 MB.
  assert.ok(/erstelleZip\(false, true\)/.test(backup),
    'die automatische Sicherung enthaelt nur die kleinen Dateien');
});

// ---------- 19: die Absturzmeldung ----------

test('19: ein Absturz wird gemeldet', () => {
  const lau = ladeLaunch();
  assert.ok(/benachrichtigeAbsturz\(accountId/.test(lau),
    'der Absturz meldet sich - vorher stand er nur im Protokoll');
  const main = ladeMain();
  assert.ok(/function benachrichtigeAbsturz/.test(main), 'die Meldung gibt es');
  assert.ok(/zeigeDesktopMeldung/.test(main), 'und sie ist eine Desktop-Meldung');
  assert.ok(de['notify.crashed'] && en['notify.crashed'], 'der Text gibt es');
});

// ---------- 20: die GW2-Version ----------

test('20: die GW2-Version wird angezeigt', () => {
  const ipc = ladeIpc();
  assert.ok(/ipcMain\.handle\('gw2:version'/.test(ipc), 'der Weg gibt es');
  assert.ok(/leseBuild/.test(ipc), 'die Build-Nummer wird gelesen');
  assert.ok(/function leseBuild/.test(lies('electron', 'gw2log.js')),
    'und es gibt eine Funktion dafuer');
  assert.ok(/id="setGw2VersionInfo"/.test(lies('index.html')), 'das Feld gibt es');
  assert.ok(/gw2Version\(\)/.test(ladeSettings()), 'und es wird gefuellt');
});

// ---------- 21: die Erinnerung ----------

test('21: die eigenen Ereignisse erinnern', () => {
  const ev = lies('js', 'eventtimer.js');
  assert.ok(/function pruefeEigeneErinnerungen/.test(ev), 'die Pruefung gibt es');
  assert.ok(/window\.api\.notify/.test(ev), 'und sie meldet sich');
  assert.ok(/differenz > 5/.test(ev), 'fuenf Minuten vorher');
  assert.ok(/starteEigeneErinnerungen\(\)/.test(ev), 'und der Wecker laeuft');
  assert.ok(de['ev.ownRemindTitle'] && de['ev.ownRemindText'], 'die Texte gibt es');
});

// ---------- 22: die letzte Adresse ----------

test('22: die Web-Reiter merken sich ihre Adresse', () => {
  const core = ladeCore();
  assert.ok(/function merkeWebviewUrlDauerhaft/.test(core), 'die Funktion gibt es');
  assert.ok(/webUrls/.test(core), 'die Adressen kommen in die Config');
  const browsers = lies('js', 'browsers.js');
  assert.ok(/config\.webUrls/.test(browsers), 'und werden beim Laden genommen');
});

// ---------- 23: die Wochenuebersicht ----------

test('23: die Farm-Routen haben eine Wochenuebersicht', () => {
  const core = ladeCore();
  assert.ok(/historie/.test(core), 'der Tracker merkt sich die Historie');
  assert.ok(/function farmWochenUebersicht/.test(core), 'die Uebersicht gibt es');
  assert.ok(/data\.historie/.test(core), 'und sie liest die Historie');
  const browsers = lies('js', 'browsers.js');
  assert.ok(/farmWochenUebersicht/.test(browsers), 'sie wird angezeigt');
  assert.ok(de['farm.weekSummary'], 'der Text gibt es');
});

// ---------- 24: der Speicherplatz ----------

test('24: der Speicherplatz wird angezeigt', () => {
  const ipc = ladeIpc();
  assert.ok(/ipcMain\.handle\('app:storage'/.test(ipc), 'der Weg gibt es');
  const backup = lies('electron', 'backup.js');
  assert.ok(/function speicherplatz/.test(backup), 'die Auswertung gibt es');
  assert.ok(/profile[\s\S]{0,400}sicherungen/.test(backup),
    'und sie zaehlt die Profile und die Sicherungen getrennt');
  assert.ok(/id="setStorageInfo"/.test(lies('index.html')), 'das Feld gibt es');
  assert.ok(/storageInfo\(\)/.test(ladeSettings()), 'und es wird gefuellt');
});
