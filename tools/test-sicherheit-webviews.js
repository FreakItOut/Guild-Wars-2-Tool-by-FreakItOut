// ============================================================
// Tests fuer die fuenfte Verbesserungsrunde
// ============================================================
//  1  Der Dunkelmodus der Webseiten funktioniert
//  2  Die GW2-API-Adresse stimmt
//  3  Die Tastenkuerzel gehen auch in den Web-Reitern
//  4  Die Webview bleibt auf ihrer Seite
//  5  Die Profilkopie ist atomar
//  6  Die Sicherung des Profils ist ein echter Ruecksprungpunkt
//  7  Beim Beenden mit laufendem GW2 wird nachgefragt
//  8  Der Import aktualisiert statt zu ueberspringen
//  9  Enter bestaetigt die Dialoge
// 10  setupDone wird erst am Ende gesetzt
// 11  Der Login-Retry zaehlt zurueck und ist abbrechbar
// 12  Blish HUD wird sanft beendet
// 13  Der Speicher der Web-Reiter kann geleert werden
// 14  Die .prev-Datei wird nicht vorher geloescht
// 15  Die Einzelsperre gilt fuer die Daten der Kopie
// 16  Die wirkungslose Einstellung wird nicht mehr geschickt
// 17  Der Einrichtungs-Eintrag wird aufgeraeumt
// 18  Der Erledigt-Haken haengt an der Basis-Adresse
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

// ---------- 1: der Dunkelmodus ----------

test('1: der Dunkelmodus wird als CSS eingefuegt, nicht als JavaScript', () => {
  // Die Umsetzung liegt in electron/dunkelmodus.js - sie wird an zwei
  // Stellen gebraucht (Hauptprozess und Renderer). Vorher gab es zwei
  // Kopien mit zwei verschiedenen CSS-Varianten, und im Hauptprozess
  // fehlte das Ausschalten ganz.
  const dm = lies('electron', 'dunkelmodus.js');
  // Wichtig: das CSS darf NICHT mit executeJavaScript(DARK_CSS)
  // laufen - das waere JavaScript und damit ein SyntaxError.
  // Wichtig: ausgefuehrt wird nur EIN oder AUS - niemals das CSS
  // selbst (das waere JavaScript und damit ein SyntaxError).
  assert.ok(/executeJavaScript\(an \? DARK_EIN : DARK_AUS/.test(dm),
    'nur EIN und AUS werden ausgefuehrt');
  assert.ok(/DARK_EIN/.test(dm), 'es gibt ein Einfuegen-Skript');
  assert.ok(/createElement\('style'\)/.test(dm), 'ein style-Element wird erzeugt');
  assert.ok(/DARK_AUS/.test(dm), 'und eines zum Ausschalten');
  const core = ladeCore();
  assert.ok(!/DARK_CSS/.test(core), 'der Renderer hat keine eigene Kopie mehr');
  assert.ok(/setWebDark/.test(core), 'der Renderer fragt den Hauptprozess');
});

// ---------- 2: die API-Adresse ----------

test('2: die GW2-API-Adresse stimmt', () => {
  const api = lies('electron', 'api.js');
  // Wichtig: /v2/characters liefert ein ARRAY mit den Zeichen.
  // /v2/account liefert ein einzelnes Objekt - damit war
  // "Zeichen abfragen" immer tot.
  assert.ok(api.includes('https://api.guildwars2.com/v2/characters'),
    'die echte API-Adresse steht drin');
  // Die alte Adresse darf nicht mehr als URL benutzt werden (im
  // Kommentar darf sie zur Erklaerung stehen).
  assert.ok(!/API_URL = 'https:\/\/api\.guild2\.com/.test(api),
    'die Domain-Parking-Adresse wird nicht mehr benutzt');
  // Und ein 401 bekommt eine eigene Meldung.
  assert.ok(/401/.test(api), 'ein abgelehnter Schluessel wird gemeldet');
});

// ---------- 3: die Kuerzel in den Web-Reitern ----------

test('3: die Tastenkuerzel gehen auch in den Web-Reitern', () => {
  const wv = lies('electron', 'webview.js');
  assert.ok(/before-input-event/.test(wv),
    'die Tasten des Gasts werden abgefangen');
  assert.ok(/shortcut:key/.test(wv), 'und an den Renderer weitergereicht');
  const preload = lies('electron', 'preload.js');
  assert.ok(/onShortcutKey/.test(preload), 'der Renderer bekommt sie');
  const sc = lies('js', 'shortcuts.js');
  assert.ok(/onShortcutKey/.test(sc), 'der Renderer verarbeitet sie');
  assert.ok(/function verarbeiteKuerzel/.test(sc),
    'die Logik ist ausgelagert und wird benutzt');
});

// ---------- 4: die Navigation ----------

test('4: die Webview bleibt auf ihrer Seite', () => {
  const wv = lies('electron', 'webview.js');
  assert.ok(/will-navigate/.test(wv), 'die Navigation wird gefangen');
  assert.ok(/event\.preventDefault\(\)/.test(wv), 'und verhindert');
  // Wichtig: seit Runde 15 gehen fremde Seiten NICHT mehr in den
  // externen Browser. Sie oeffnen sich in einem Fenster im Tool (mit
  // derselben Partition) - sonst landete die Cookie-Zustimmung im
  // falschen Eimer und das Banner blieb fuer immer stehen.
  assert.ok(!/shell\.openExternal/.test(wv),
    'fremde Seiten oeffnen sich nicht im externen Browser');
  assert.ok(/blockiereNavigation/.test(wv),
    'sondern gar nicht - die Seite bleibt stehen');
  // Im Renderer war der preventDefault wirkungslos.
  const br = lies('js', 'browsers.js');
  assert.ok(!/ev\.preventDefault\(\)/.test(br),
    'im Renderer gibt es kein wirkungsloses preventDefault mehr');
});

// ---------- 5: die Profilkopie ist atomar ----------

test('5: die Profilkopie ist atomar', () => {
  const cfg = ladeConfig();
  const block = cfg.slice(cfg.indexOf('async function copyChecked'));
  assert.ok(/renameSync\(tmp, dst\)/.test(block),
    'es wird ueber eine tmp-Datei umbenannt');
  assert.ok(!/fs\.copyFileSync\(src, dst\)/.test(block),
    'es wird nicht direkt auf die Zieldatei kopiert');
  assert.ok(/\.tmp/.test(block), 'die tmp-Datei wird benutzt');
});

// ---------- 6: die Sicherung ist ein Ruecksprungpunkt ----------

test('6: die Sicherung des Profils ist der vorherige Stand', () => {
  const lau = ladeLaunch();
  const fn = lau.slice(lau.indexOf('async function speichereProfil'));
  const sicherung = fn.indexOf("fs.copyFileSync(pp, pp + '.bak')");
  const kopieren = fn.indexOf('await copyChecked(ld, pp');
  assert.ok(sicherung > 0, 'die Sicherung wird angelegt');
  assert.ok(kopieren > 0, 'das neue Profil wird geschrieben');
  assert.ok(sicherung < kopieren,
    'die Sicherung enthaelt den vorherigen Stand');
  // Und ein unvollstaendiges Profil wird ersetzt.
  const start = lau.slice(lau.indexOf('async function starteKonto'));
  assert.ok(/sicherung \* 0\.6/.test(start),
    'ein abgeschnittenes Profil wird aus der Sicherung ersetzt');
});

// ---------- 7: die Rueckfrage beim Beenden ----------

test('7: beim Beenden mit laufendem GW2 wird nachgefragt', () => {
  const main = ladeMain() + lies('electron', 'quit.js');
  const block = main.slice(main.indexOf("app.on('before-quit'"));
  assert.ok(/showMessageBoxSync/.test(block), 'es wird gefragt');
  assert.ok(/preventDefault/.test(block), 'das Beenden wartet auf die Antwort');
  assert.ok(/lastPid = 0/.test(block), 'die PID wird nicht stehen gelassen');
});

// ---------- 8: der Import aktualisiert ----------

test('8: der Import aktualisiert statt zu ueberspringen', () => {
  const ipc = ladeIpc();
  const imp = ipc.slice(ipc.indexOf("ipcMain.handle('acc:import'"));
  assert.ok(/updated/.test(imp), 'die aktualisierten Konten werden gemeldet');
  assert.ok(!/skipped\.push\(name \|\| email \|\| '\(ohne Namen\)'\); continue;/.test(imp),
    'ein Duplikat wird nicht mehr uebersprungen');
  // Und die Profildatei darf nicht doppelt vergeben werden.
  assert.ok(/benutzteProfile/.test(imp),
    'die Profildateien werden auf Doppelbelegung geprueft');
});

// ---------- 9: Enter bestaetigt ----------

test('9: Enter bestaetigt die Dialoge', () => {
  const core = ladeCore();
  assert.ok(/e\.key !== 'Enter'/.test(core), 'Enter wird abgefangen');
  assert.ok(/btn-primary/.test(core), 'der Hauptknopf wird ausgeloest');
});

// ---------- 10: setupDone ----------

test('10: setupDone wird erst am Ende gesetzt', () => {
  const setup = lies('js', 'setup.js');
  const sp = setup.slice(setup.indexOf('async function setupSpeichern'));
  assert.ok(/setupDone: !!\(config && config\.setupDone\)/.test(sp),
    'beim Zwischenspeichern wird setupDone nicht gesetzt');
  const fertig = setup.slice(setup.indexOf('async function setupFertig'));
  assert.ok(/setupDone: true/.test(fertig),
    'erst am Ende wird setupDone gesetzt');
});

// ---------- 11: der Login-Retry ----------

test('11: der Login-Retry zaehlt zurueck und ist abbrechbar', () => {
  const lau = ladeLaunch();
  // Der Zaehler wird zurueckgesetzt, wenn die Sitzung wirklich lief
  // (nicht schon beim Klick - der Klick ist nicht dasselbe wie eine
  // erfolgreiche Anmeldung).
  assert.ok(/!rep\.earlyExit && acc\.loginRetries/.test(lau),
    'der Zaehler wird zurueckgesetzt');
  assert.ok(/acc\.loginRetries = 0;/.test(lau), 'und auf 0 gesetzt');
  // Und der Timer wird gemerkt, damit er abbrechbar ist.
  //
  // Wichtig: der Timer liegt jetzt im Zustand (zustand.retryTimer) -
  // vorher war es eine Modul-Variable (_retryTimer).
  assert.ok(/retryTimer/.test(lau), 'der Timer wird gemerkt');
  assert.ok(/clearTimeout\(timer\)/.test(lau), 'und beim Stoppen abgebrochen');
});

// ---------- 12: Blish sanft beenden ----------

test('12: Blish HUD wird sanft beendet', () => {
  const main = ladeMain();
  const fn = main.slice(main.indexOf('function beendeBlishHUD'));
  assert.ok(/taskkill/.test(fn),
    'taskkill ohne /F schickt WM_CLOSE - Blish kann dann speichern');
  // Der Aufruf darf das harte Beenden (/F) nicht enthalten.
  const aufruf = /execFile\('taskkill',\s*\[([^\]]*)\]/.exec(fn);
  assert.ok(aufruf, 'der taskkill-Aufruf ist zu finden');
  assert.ok(!aufruf[1].includes('/F'),
    'ohne /F (das waere das harte Beenden): ' + aufruf[1]);
});

// ---------- 13: den Webseiten-Speicher leeren ----------

test('13: der Speicher der Web-Reiter kann geleert werden', () => {
  const ipc = ladeIpc();
  assert.ok(/web:clearCache/.test(ipc), 'der Handler gibt es');
  assert.ok(/clearStorageData/.test(ipc), 'der Speicher wird geleert');
  assert.ok(/clearCache/.test(ipc), 'der Zwischenspeicher wird geleert');
  const html = lies('index.html');
  assert.ok(/id="btnClearWebCache"/.test(html), 'der Knopf gibt es');
  // Und das wirkungslose keepalive ist weg (nicht mehr gesetzt).
  const br = lies('js', 'browsers.js');
  assert.ok(!/setAttribute\('keepalive'/.test(br),
    'das wirkungslose keepalive wird nicht mehr gesetzt');
});

// ---------- 14: die .prev-Datei ----------

test('14: die .prev-Datei wird nicht vorher geloescht', () => {
  const lau = ladeLaunch();
  const block = lau.slice(lau.indexOf("ipcMain.handle('launch:setup'"));
  const prev = block.slice(0, block.indexOf('const args ='));
  assert.ok(!/unlinkSync\(ld \+ '\.prev'\)/.test(prev),
    'die alte .prev wird nicht vorher geloescht');
  assert.ok(/\.prev\.alt/.test(prev), 'die alte .prev wird erst sicher umbenannt');
  assert.ok(/setup\.prevFailed/.test(prev),
    'scheitert das Umbenennen, wird gemeldet');
});

// ---------- 15: die Einzelsperre ----------

test('15: der Datenordner ist gegen eine zweite Instanz gesperrt', () => {
  const main = ladeMain() + lies('electron', 'quit.js');
  assert.ok(/function pruefeDatenSperre/.test(main), 'es gibt eine Sperre im Datenordner');
  assert.ok(/SPERRE_DATEI/.test(main), 'mit einer Sperrdatei');
  // Und der userData-Ordner bleibt beim Standard - dort liegen die
  // 840 MB der Web-Reiter; im portablen Ordner waeren sie Ballast.
  // Wichtig: der userData-Ordner wird auf den Datenordner neben der
  // EXE gelegt. Sonst liegen die Daten an zwei Orten: der localStorage
  // des Renderers (Erledigt-Haekchen, Zwischenablage-History, Theme,
  // Sprache) und die Webview-Partitionen waeren im %APPDATA% - beim
  // Kopieren des portablen Ordners waere die Haelfte weg.
  assert.ok(/app\.setPath\('userData'/.test(main),
    'der userData-Ordner liegt neben der EXE');
  assert.ok(main.indexOf("app.setPath('userData'") < main.indexOf('requestSingleInstanceLock'),
    'und zwar vor der Einzelsperre (die haengt daran)');
  assert.ok(/flag: 'wx'/.test(main),
    'die Sperre schlaegt fehl, wenn sie schon belegt ist');
  // Wichtig: die Meldung kommt aus der Sprachdatei (Runde 13, Punkt 15).
  assert.ok(/tMain\('app\.alreadyRunning'\)/.test(main),
    'der Nutzer bekommt eine klare Meldung');
});

// ---------- 16: die wirkungslose Einstellung ----------

test('16: die wirkungslose Einstellung wird nicht mehr geschickt', () => {
  const st = ladeSettings();
  const payload = st.slice(st.indexOf('const payload = {'));
  assert.ok(!/localDatDir:/.test(payload),
    'der Wert wird nicht mehr mitgeschickt');
});

// ---------- 17: der Einrichtungs-Eintrag ----------

test('17: der Einrichtungs-Eintrag wird aufgeraeumt', () => {
  const lau = ladeLaunch();
  const setup = lau.slice(lau.indexOf("ipcMain.handle('launch:setup'"));
  assert.ok(/crashSnap: gw2log\.snapshot\(\)/.test(setup),
    'der Eintrag bekommt einen Snapshot (der Health-Check war blind)');
  assert.ok(/launches\.delete\(accountId\)/.test(setup),
    'der Eintrag wird beim Beenden geloescht');
});

// ---------- 18: der Erledigt-Haken ----------

test('18: der Erledigt-Haken haengt an der Basis-Adresse', () => {
  const br = lies('js', 'browsers.js');
  const block = br.slice(br.indexOf("const doneBtn = document.getElementById(prefix + 'Done')"));
  assert.ok(/function basisUrl|const basisUrl/.test(block),
    'es gibt die Basis-Adresse');
  assert.ok(/isFarmDone\(basisUrl\(\)\)/.test(block),
    'der Haken wird an der Basis-Adresse geprueft');
  assert.ok(/toggleFarmDone\(url\)/.test(block),
    'und dort gesetzt');
});

// ---------- die Texte ----------

test('die neuen Texte gibt es in beiden Sprachen', () => {
  const keys = [
    'web.darkFailed', 'acc.importUpdated', 'setup.prevFailed',
    'set.clearWebCache', 'set.clearWebCacheConfirm', 'set.clearWebCacheDone', 'set.clearWebCacheFailed',
    'btn.doneWhen', 'btn.doneTitle',
  ];
  for (const k of keys) {
    assert.ok(de[k], 'DE fehlt: ' + k);
    assert.ok(en[k], 'EN fehlt: ' + k);
  }
});
