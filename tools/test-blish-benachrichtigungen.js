// ============================================================
// Tests fuer die zehnte Verbesserungsrunde
// ============================================================
//  1  Der Blish-Start kann das Tool nicht mehr toeten
//  2  Der GW2-Start im Einrichtungs-Pfad auch nicht
//  3  Die Tiefensuche blockiert den Hauptprozess nicht mehr
//  4  Die Blish-Sicherung findet die richtige Datei
//  5  Blish bekommt Zeit zum Speichern
//  6  Der Blish-Pfad aus dem Assistenten wird geprueft
//  7  Der Benachrichtigungs-Schalter wirkt auch im Waechter
//  8  Anmelde- und Sitzungsmeldungen kommen ohne Fenster
//  9  Der Ton-Schalter wirkt auf alle Meldungen
// 10  Die Protokolldatei wird lokal datiert
// 11  Die Farm-Haken ueberleben die Mitternacht
// 12  Die Sicherung enthaelt auch die localStorage-Daten
// 13  Die alte Config im %APPDATA% wird nicht liegen gelassen
// 14  Die Konten-Uebernahme benutzt den richtigen alten Ordner
// 15  Die Sicherung warnt vor den Anmelde-Dateien
// 16  Der API-Schluessel geht nicht an den Systembrowser
// 17  Das Passwort bleibt nicht im DOM liegen
// 18  Die Config wird nur fuer den Benutzer lesbar geschrieben
// 19  Ohne Verschluesselung wird nichts stillschweigend verworfen
// 20  Der Import liest keine beliebigen Dateien
// 21  Der API-Schluessel wird richtig geprueft
// 22  Der Farm-Haken und die Liste passen zusammen
// 23  Die Protokolldatei waechst nicht unbegrenzt
// 24  Die echten Oberflaechen-Tests laufen mit
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ladeSprache, ladeCore, ladeSettings, ladeConfig, ladeIpc, ladeMain } = require('./sprach-test-helfer');
const { ladeLaunch } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const de = ladeSprache('de');
const en = ladeSprache('en');

// Der Code ohne Kommentare. Wichtig: sonst matcht eine Pruefung den
// Kommentar, der das alte Verhalten beschreibt.
function ohneKommentare(text) {
  return String(text || '').split('\n')
    .filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l))
    .join('\n');
}

// ---------- 1/2: die Spawn-Fehlerhandler ----------

test('1: der Blish-Start kann das Tool nicht mehr toeten', () => {
  const lau = ladeLaunch();
  // Wichtig: spawn() meldet Fehler ueber das 'error'-Ereignis - ein
  // try/catch faengt sie nicht. Ohne Handler stuerzte der
  // Hauptprozess ab (unhandled error) und das Profil der Sitzung
  // wurde nicht gesichert.
  //
  // Der Blish-Start liegt seit dem Auslagern in launch/blishStart.js.
  const blishStart = require('node:fs').readFileSync(
    require('node:path').join(__dirname, '..', 'electron', 'launch', 'blishStart.js'), 'utf8');
  const start = blishStart.indexOf('await starteBlish(');
  const blish = blishStart.slice(start, start + 700);
  assert.ok(/bp\.on\('error'/.test(blish), 'der Blish-Process hat einen Fehler-Handler');
  assert.ok(/meldungFehler/.test(blish), 'und meldet den Fehler');
  assert.ok(/spawn\(o\.blishExe/.test(blishStart), 'der Blish-Process kommt aus spawn()');
  // Seit Runde 18 gibt es zusaetzlich einen globalen Fang. Er ersetzt
  // die lokalen Handler NICHT: ein Fehler beim Spawn wird weiterhin
  // dort gemeldet. Der globale Handler protokolliert nur, was sonst
  // das ganze Tool beenden wuerde.
  const main = ladeMain();
  assert.ok(/process\.on\('uncaughtException'/.test(main), 'es gibt einen globalen Fang');
  assert.ok(/process\.on\('unhandledRejection'/.test(main), 'auch Rejections werden protokolliert');
  assert.ok(/app\.globalErrorLog/.test(main), 'der globale Fehler landet im Protokoll');
});

test('2: der GW2-Start im Einrichtungs-Pfad auch nicht', () => {
  const lau = ladeLaunch();
  const setupPfad = lau.slice(lau.indexOf('async function starteKontoEinrichten')
    || 0, lau.length);
  const idx = lau.lastIndexOf("spawn(cfg.gw2Exe");
  const block = lau.slice(idx, idx + 1200);
  assert.ok(/\.on\('error'/.test(block), 'der GW2-Process hat einen Fehler-Handler');
});

// ---------- 3: die Tiefensuche ----------

test('3: die Tiefensuche blockiert den Hauptprozess nicht mehr', () => {
  const setup = lies('electron', 'setup.js');
  const fn = setup.slice(setup.indexOf('async function sucheVerzeichnis'));
  assert.ok(/fs\.promises\.readdir/.test(fn), 'die Ordner werden asynchron gelesen');
  assert.ok(!/fs\.readdirSync\(ordner/.test(fn), 'nicht mehr blockierend');
  assert.ok(/SUCHE_MAX_ORDNER/.test(setup), 'und die Suche hat eine Grenze');
  assert.ok(/setImmediate/.test(fn), 'zwischen den Ordnern wird Luft geholt');
});

// ---------- 4: die Blish-Sicherung ----------

test('4: die Blish-Sicherung findet die richtige Datei', () => {
  const cfg = ladeConfig();
  assert.ok(/function blishProfilKandidaten/.test(cfg), 'es gibt eine Kandidatenliste');
  assert.ok(/settings\.json/.test(cfg), 'die moderne Datei wird gesucht');
  assert.ok(/Blish HUD\\\.xml|'Blish HUD\.xml'/.test(cfg), 'und die alte');
  // Eine leere Datei darf die gute Sicherung nicht ersetzen.
  const fn = cfg.slice(cfg.indexOf('function sichereBlishProfil'));
  assert.ok(/!groesse/.test(fn), 'eine leere Datei wird abgelehnt');
});

// ---------- 5: die Blish-Frist ----------

test('5: Blish bekommt Zeit zum Speichern', () => {
  const main = ladeMain();
  const fn = main.slice(main.indexOf('function beendeBlishHUD'));
  const m = /SIGKILL[\s\S]{0,120}?(\d+)\s*\)/.exec(fn);
  assert.ok(m, 'der harte Kill ist zu finden');
  assert.ok(Number(m[1]) >= 8000,
    'der harte Kill kommt erst nach mindestens 8 Sekunden (war: 3)');
});

// ---------- 6: der Blish-Pfad im Assistenten ----------

test('6: der Blish-Pfad aus dem Assistenten wird geprueft', () => {
  const setup = lies('js', 'setup.js');
  assert.ok(/fileExists\(blish\)/.test(setup), 'der Pfad wird geprueft');
  assert.ok(/setup\.blishNotFound/.test(setup), 'und ein Fehler wird gemeldet');
  // Und die globale Einstellung bleibt erhalten.
  assert.ok(/payload\.launchBlish = !!\(config && config\.launchBlish\)/.test(setup),
    'ohne Blish wird die globale Einstellung nicht abgeschaltet');
});

// ---------- 7: der Benachrichtigungs-Schalter ----------

test('7: der Benachrichtigungs-Schalter wirkt auch im Waechter', () => {
  const plan = lies('electron', 'evplan.js');
  assert.ok(/ctx\.notifyEnabled/.test(plan), 'der Waechter fragt die Einstellung ab');
  const main = ladeMain();
  assert.ok(/notifyEnabled: \(\) =>/.test(main), 'der Hauptprozess liefert sie');
  const kurz = lies('js', 'shortcuts.js');
  assert.ok(/setConfig\(\{ notifyEnabled/.test(kurz),
    'und der Renderer schreibt sie in die Config');
});

// ---------- 8: die Meldungen ohne Fenster ----------

test('8: Anmelde- und Sitzungsmeldungen kommen ohne Fenster', () => {
  const main = ladeMain();
  const fn = main.slice(main.indexOf('function statusToRenderer'));
  assert.ok(/notify\.loginDone/.test(fn), 'die Erfolgsmeldung ist im Hauptprozess');
  assert.ok(/notify\.loginFailed/.test(fn), 'und die Fehlermeldung');
  assert.ok(/isMinimized\(\)/.test(fn),
    'bei offenem Fenster macht der Renderer die Meldung (nicht doppelt)');
});

// ---------- 9: der Ton-Schalter ----------

test('9: der Ton-Schalter wirkt auf alle Meldungen', () => {
  const ipc = ladeIpc();
  const fn = ipc.slice(ipc.indexOf("ipcMain.handle('notify:show'"));
  assert.ok(!/silent: true/.test(fn), 'die Meldung ist nicht mehr immer stumm');
  assert.ok(/silent: !ton/.test(fn), 'sondern folgt der Einstellung');
});

// ---------- 10: das lokale Datum ----------

test('10: die Protokolldatei wird lokal datiert', () => {
  const ipc = ladeIpc();
  const start = ipc.indexOf("ipcMain.handle('log:file'");
  const fn = ohneKommentare(ipc.slice(start, ipc.indexOf('});', start) + 3));
  assert.ok(!/toISOString\(\)/.test(fn),
    'der Pfad benutzt das lokale Datum (nicht UTC)');
  assert.ok(/getFullYear\(\)/.test(fn), 'sondern das lokale');
});

// ---------- 11: die Farm-Haken ----------

test('11: die Farm-Haken ueberleben die Mitternacht', () => {
  const core = ladeCore();
  assert.ok(/function gesternLokal/.test(core), 'es gibt das gestrige Datum');
  const fn = core.slice(core.indexOf('function loadFarmTracker'));
  assert.ok(/data\.date !== gesternLokal\(\)/.test(fn),
    'die Haken vom Vortag bleiben einen Tag stehen');
});

// ---------- 12: die Sicherung ----------

test('12: die Sicherung enthaelt auch die localStorage-Daten', () => {
  const ipc = ladeIpc();
  assert.ok(/localdaten\.json/.test(ipc), 'die Datei wird mitgesichert');
  assert.ok(/ipcMain\.handle\('local:save'/.test(ipc), 'und der Renderer kann sie schreiben');
  const core = ladeCore();
  assert.ok(/function sichereLocalDaten/.test(core), 'der Renderer uebergibt sie');
  const preload = lies('electron', 'preload.js');
  assert.ok(/saveLocalData/.test(preload), 'ueber das Preload');
});

// ---------- 13/14: die Migration ----------

test('13: die alte Config im %APPDATA% wird nicht liegen gelassen', () => {
  const cfg = ladeConfig();
  const fn = cfg.slice(cfg.indexOf('function loadConfig'));
  assert.ok(/legacy \+ '\.migriert'/.test(fn),
    'die alte Datei wird umbenannt (nicht einfach liegen gelassen)');
});

test('14: die Konten-Uebernahme benutzt den richtigen alten Ordner', () => {
  const cfg = ladeConfig();
  const start = cfg.indexOf('function uebernehmKonten');
  const fn = ohneKommentare(cfg.slice(start, cfg.indexOf('\n}', start) + 2));
  assert.ok(/_alterUserData/.test(fn),
    'der alte Ordner ist der gemerkte (nicht der aktuelle userData)');
  assert.ok(!/app\.getPath\('userData'\)/.test(fn),
    'app.getPath wird hier nicht mehr benutzt');
});

// ---------- 15: der Hinweis zur Sicherung ----------

test('15: die Sicherung warnt vor den Anmelde-Dateien', () => {
  const html = lies('index.html');
  assert.ok(/data-i18n="set\.backupHint"/.test(html), 'der Hinweis steht im Dialog');
  assert.ok(de['set.backupHint'] && en['set.backupHint'], 'mit Texten');
});

// ---------- 16: der API-Schluessel in der URL ----------

test('16: der API-Schluessel geht nicht an den Systembrowser', () => {
  const br = lies('js', 'browsers.js');
  assert.ok(/function ohneApiKey/.test(br), 'es gibt einen Helfer, der ihn entfernt');
  const fn = br.slice(br.indexOf('openExtBtn.addEventListener'));
  assert.ok(/openExternal\(ohneApiKey\(url\)\)/.test(fn),
    'beim externen Oeffnen wird er entfernt');
  const urlFn = br.slice(br.indexOf('const updateUrl'));
  assert.ok(/ohneApiKey\(aktuell\)/.test(urlFn),
    'und er wird nicht angezeigt');
});

// ---------- 17: das Passwort im DOM ----------

test('17: das Passwort bleibt nicht im DOM liegen', () => {
  const core = ladeCore();
  const oeffnen = core.slice(core.indexOf('function modalOeffnen'));
  assert.ok(/el\.type === 'password'\) continue/.test(oeffnen),
    'Passwortfelder werden nicht gemerkt');
  const schliessen = core.slice(core.indexOf('function modalSchliessen'));
  assert.ok(/input\[type="password"\]/.test(schliessen),
    'und beim Schliessen geleert');
  const acc = lies('js', 'accounts.js');
  assert.ok(/accPassword'\)\.value = ''/.test(acc),
    'auch nach dem Speichern');
});

// ---------- 18: die Dateirechte ----------

test('18: die Config wird nur fuer den Benutzer lesbar geschrieben', () => {
  const cfg = ladeConfig();
  const fn = cfg.slice(cfg.indexOf('function saveConfig'));
  assert.ok(/mode: 0o600/.test(fn), 'die Datei wird mit 0600 angelegt');
});

// ---------- 19: ohne Verschluesselung ----------

test('19: ohne Verschluesselung wird nichts stillschweigend verworfen', () => {
  const ipc = ladeIpc();
  const fn = ipc.slice(ipc.indexOf("ipcMain.handle('cfg:set'"));
  assert.ok(/schluesselFehler/.test(fn), 'der Fehler wird gemeldet');
  const main = ladeMain();
  const pw = main.slice(main.indexOf("ipcMain.handle('account:setPassword'"));
  assert.ok(/if \(!enc\)/.test(pw), 'das Passwort wird nicht ueberschrieben');
  assert.ok(/hasPassword: !!acc\.passwordEnc/.test(pw), 'das alte bleibt erhalten');
});

// ---------- 20: der Import ----------

test('20: der Import liest keine beliebigen Dateien', () => {
  const ipc = ladeIpc();
  const fn = ipc.slice(ipc.indexOf("ipcMain.handle('acc:import'"));
  assert.ok(/nur Dateien aus dem Datenordner/.test(fn),
    'ein Dateipfad wird nur im Datenordner gelesen');
  assert.ok(/startsWith\(ordner \+ path\.sep\)/.test(fn), 'mit einer Pfadpruefung');
});

// ---------- 21: die Schluesselpruefung ----------

test('21: der API-Schluessel wird richtig geprueft', () => {
  const st = ladeSettings();
  // Wichtig: 40 Hex-Zeichen - nicht 36 (eine GUID) und nicht
  // 64-72 (das war eine Annahme aus Runde 10).
  assert.ok(/\{40\}/.test(st), 'die Pruefung erwartet 40 Hex-Zeichen');
  assert.ok(!/\[A-F0-9\]\{4\}-\[A-F0-9\]\{4\}-\[A-F0-9\]\{4\}-\[A-F0-9\]\{12\}/.test(st),
    'die alte GUID-Pruefung ist weg');
});

// ---------- 22: der Farm-Haken und die Liste ----------

test('22: der Farm-Haken und die Liste passen zusammen', () => {
  const core = ladeCore();
  assert.ok(/function normFarmUrl/.test(core), 'die Adresse wird vereinheitlicht');
  const fn = core.slice(core.indexOf('function isFarmDone'));
  assert.ok(/normFarmUrl\(url\)/.test(fn), 'und fuer den Marker benutzt');
});

// ---------- 23: die Protokolldatei ----------

test('23: die Protokolldatei waechst nicht unbegrenzt', () => {
  const main = ladeMain();
  assert.ok(/PROTOKOLL_MAX_BYTES/.test(main), 'es gibt eine Obergrenze');
  const start = main.indexOf('function appendLogFile');
  const fn = ohneKommentare(main.slice(start, main.indexOf('\n}', start) + 2));
  assert.ok(/fs\.renameSync\(pfad, alt\)/.test(fn), 'die Datei wird umbenannt');
  // Und das Aufraeumen schaut in denselben Ordner wie das Schreiben.
  const start2 = main.indexOf('function raeumeProtokolle');
  const raeum = ohneKommentare(main.slice(start2, main.indexOf('\n}', start2) + 2));
  assert.ok(/dataDirPath\(\)/.test(raeum), 'das Aufraeumen nutzt den Datenordner');
  assert.ok(!/preferredDataDir\(\)/.test(raeum), 'nicht mehr den wechselnden');
});

// ---------- 24: die echten Tests ----------

test('24: die echten Oberflaechen-Tests laufen mit', () => {
  const p = JSON.parse(lies('package.json'));
  assert.ok(p.scripts['test:ui'], 'es gibt ein Skript dafuer');
  assert.ok(/test:ui/.test(p.scripts.check), 'und es laeuft in der Pruefkette mit');
  assert.ok(fs.existsSync(path.join(wurzel, 'tools', 'oberflaeche-tests.js')),
    'der Runner existiert');
  const runner = lies('tools', 'oberflaeche-tests.js');
  assert.ok(/pruefe-/.test(runner), 'er startet die Oberflaechen-Tests');
});
