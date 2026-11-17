// ============================================================
// Tests aus dem Code-Review
// ============================================================
// Jeder Test haelt einen Fehler fest, der bei der Durchsicht gefunden
// wurde. Die Fehler waren teils kritisch (ein Konto-Import, der
// immer scheiterte), teils folgenlos (toter Code).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ladeLaunch, ladeCore, ladeSettings, ladeConfig, ladeIpc, ladeMain } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');

// ---------- 1: Im Hauptprozess genutzte Funktionen muessen existieren ---

test('im Hauptprozess gibt es eine ID-Funktion fuer neue Konten', () => {
  // Ohne sie scheiterte jeder Konto-Import mit "id is not defined".
  const main = ladeMain();
  // Der Import liegt inzwischen in ipc.js - die Funktion wird
  // ueber den Kontext dorthin gereicht.
  const ipc = ladeIpc();
  // Wichtig: die ID-Funktion liegt in js/gemeinsam.js - dort steht sie
  // einmal, nicht je einmal im Renderer und im Hauptprozess.
  const gem = lies('js', 'gemeinsam.js');
  assert.ok(/function neueId\(/.test(gem), 'neueId() gibt es');
  assert.ok(/neueId/.test(main), 'der Hauptprozess benutzt sie');
  assert.ok(/id: neueId\(\)/.test(ipc), 'der Import benutzt sie');
  assert.ok(/neueId, slugify, nowIso/.test(main),
    'die Funktionen werden an ipc.js gereicht');
  assert.ok(!/\bid: id\(\)/.test(main + ipc), 'die alte, nicht vorhandene id() ist weg');
});

test('safeStorage wird im Hauptprozess importiert', () => {
  // Ohne den Import war die Meldung "keine Verschlüsselung" immer
  // sichtbar, obwohl verschluesselt wird.
  // Wichtig: die Verschluesselung liegt in config.js. In main.js war
  // der Import unbenutzt.
  const cfg = ladeConfig();
  assert.ok(/safeStorage/.test(cfg), 'safeStorage wird in config.js importiert');
  const main = ladeMain();
  assert.ok(!/\bsafeStorage\b/.test(main.split('\n')[0]),
    'der ungenutzte safeStorage-Import ist weg');
  assert.ok(!/\bclipboard\b/.test(main.split('\n')[0]), 'der ungenutzte clipboard-Import ist weg');
});

test('tMain wird in der Konfiguration importiert', () => {
  // Ohne den Import flog bei einem unvollstaendigen Kopiervorgang
  // ein "tMain is not defined" statt der passenden Meldung.
  //
  // Wichtig: Die Config-Module liegen jetzt in electron/config/ -
  // der Pfad ist deshalb "../i18n" (eine Ebene hoeher).
  const config = ladeConfig();
  assert.ok(/require\('\.\.\/i18n'\)|require\('\.\/i18n'\)/.test(config), 'i18n wird importiert');
  assert.ok(/const \{ tMain \} = require\('\.\.\/i18n'\)|const \{ tMain \} = require\('\.\/i18n'\)/.test(config),
    'tMain wird importiert');
});

// ---------- 2: Die Uebersetzung darf keine Elemente zerstoeren ---------

test('das Uebersetzen zerstoert keine Kindelemente', () => {
  // "el.textContent = txt" hat das Kontrollkaestchen neben dem Text
  // entfernt - der Filter "nur laufende" war damit wirkungslos.
  const i18n = lies('js', 'i18n.js');
  const funktion = i18n.slice(i18n.indexOf('function applyTranslations()'));
  const textSetzen = funktion.slice(0, funktion.indexOf('// Platzhalter'));
  assert.ok(/el\.querySelector\('input, select/.test(textSetzen),
    'vor dem Ersetzen wird auf Kindelemente geprueft');
  assert.ok(/childNodes/.test(textSetzen), 'es werden nur die Textknoten ersetzt');
});

test('das Kontrollkaestchen steht nicht mehr in einem uebersetzten Label', () => {
  const html = lies('index.html');
  assert.ok(/<label class="ev-nuraktiv"><input id="evNurLaufend"/.test(html),
    'das Label traegt kein data-i18n mehr');
  assert.ok(/<span data-i18n="ev\.onlyRunning">/.test(html),
    'der Text steckt im Span');
});

test('die Reiter-Knoepfe tragen ihren eigenen Schluessel', () => {
  const html = lies('index.html');
  const knoepfe = [...html.matchAll(/<button type="button" class="tab-btn([^>]*)>([\s\S]*?)<\/button>/g)];
  assert.ok(knoepfe.length >= 13, 'alle Reiter gefunden');
  for (const [, attr, inh] of knoepfe) {
    assert.ok(/data-i18n="tab\./.test(attr), 'jeder Knopf hat seinen Schluessel');
    assert.ok(!/<span/.test(inh), 'kein Span mehr im Knopf: ' + inh.slice(0, 40));
  }
});

// ---------- 3: Der Zeitplan darf nicht verworfen werden ----------

test('der Plan-Cache wird nach dem Setzen des Plans geleert', () => {
  // Vorher wurde der Cache VOR dem Abruf geleert. While des Wartens
  // baute der Countdown ihn mit dem alten Plan neu auf - der neue
  // Plan wurde nie uebernommen.
  const timer = lies('js', 'eventtimer.js');
  const funktion = timer.slice(timer.indexOf('async function ladeEvPlan('));
  const holen = funktion.indexOf('await window.api.eventPlan');
  const setzen = funktion.indexOf('_evPlan = r.plan');
  const leeren = funktion.indexOf('invalidatePlanCache()');
  assert.ok(holen > 0 && setzen > holen, 'der Plan wird nach dem Abruf gesetzt');
  assert.ok(leeren > setzen, 'der Cache wird danach geleert');
});

// ---------- 4: Filter und Webviews ----------

test('der Filter beruecksichtigt die extern laufenden Instanzen', () => {
  const core = ladeCore();
  const funktion = core.slice(core.indexOf('function filtereKonten()'));
  const key = funktion.slice(funktion.indexOf('const key ='), funktion.indexOf('if (_filterCache'));
  assert.ok(/externalStates/.test(key), 'externalStates gehoert zum Schluessel');
  assert.ok(/lastPlayed/.test(key), 'der letzte Spieltag gehoert auch dazu');
});

test('geladene Webviews werden auch vermerkt', () => {
  // Ohne den Vermerk wurde kein Webview je entladen - alle 11 Reiter
  // blieben dauerhaft im Speicher.
  const core = ladeCore();
  assert.ok(/function markiereGeladen\(/.test(core), 'die Funktion gibt es');
  assert.ok(/_geladeneWebviews\.add\(/.test(core), 'die Liste wird befuellt');
  assert.ok((core.match(/markiereGeladen\(/g) || []).length >= 3,
    'sie wird an beiden Ladepfaden aufgerufen');
});

// ---------- 5: Beschriftungen erst zur Laufzeit ----------

test('die Beschriftung des Einmess-Knopfes wird erst beim Klick geholt', () => {
  // Beim Laden der Datei sind die Uebersetzungen noch nicht da -
  // t() lieferte den Schluessel selbst ("set.loginBtn").
  const settings = ladeSettings();
  assert.ok(/labelKey: 'set\.loginBtn'/.test(settings), 'der Schluessel wird gespeichert');
  assert.ok(!/label: t\('set\.loginBtn'\)/.test(settings),
    't() wird nicht schon beim Laden aufgerufen');
  assert.ok(/t\(cfg\.labelKey\)/.test(settings), 't() wird beim Klick aufgerufen');
});

// ---------- 6: Beenden ueber die Oberflaeche ----------

test('das Beenden meldet keinen falschen Absturz', () => {
  // Wurde der Eintrag vor dem Beenden geloescht, fehlte die
  // Momentaufnahme - dann wurde die ganze Logdatei ausgewertet und
  // jeder alte Absturz als neuer gemeldet.
  const launch = ladeLaunch();
  const stop = launch.slice(launch.indexOf("ipcMain.handle('launch:stop'"));
  const stopBlock = stop.slice(0, stop.indexOf("ipcMain.handle('launch:states'"));
  assert.ok(!/launches\.delete\(accountId\)/.test(stopBlock),
    'der Eintrag bleibt bis zum Beenden-Weg in der Liste');
  assert.ok(/playtimeGezaehlt = true/.test(stopBlock),
    'die Spielzeit wird als gezaehlt markiert');
  // Seit dem Vereinheitlichen liegt der Beenden-Weg in beendeSitzung()
  // (aufgerufen vom echten Exit und vom Steam-Polling).
  const exitStart = launch.indexOf('async function beendeSitzung');
  const exit = launch.slice(exitStart, launch.indexOf("gw2.on('error'", exitStart));
  // Der Eintrag wird nur dann aus der Liste genommen, wenn er zu
  // dieser Sitzung gehoert. Laeuft inzwischen eine neue Sitzung, waere
  // der Eintrag in der Liste der falsche (falscher Exit-Code, falsche
  // Momentaufnahme) - und er darf nicht geloescht werden.
  assert.ok(/eintragJetzt\.gw2 === gw2/.test(exit),
    'der Beenden-Weg nimmt nur seinen eigenen Eintrag');
  assert.ok(/launches\.get\(accountId\) === l/.test(exit),
    'und loescht nur seinen eigenen Eintrag');
  assert.ok(/!l\.playtimeGezaehlt/.test(exit),
    'die Spielzeit wird nicht doppelt gezaehlt');
});

test('der Login-Retry verschluckt keinen Fehler', () => {
  // Sonst wuerde die Meldung "Wiederholung fehlgeschlagen" nie erscheinen.
  const launch = ladeLaunch();
  const retry = launch.slice(launch.indexOf('async function launchRetry('));
  const block = retry.slice(0, retry.indexOf('}'));
  assert.ok(!/\.catch\(\(\) => \(\{ ok: true \}\)\)/.test(block),
    'der Fehler wird nicht geschluckt');
});

test('der Exit-Code wird gespeichert', () => {
  const launch = ladeLaunch();
  assert.ok(/l\.exitCode = code/.test(launch), 'der Code wird gespeichert');
  assert.ok(/exitCode: null/.test(launch), 'und ist im Eintrag angelegt');
});

// ---------- 7: Sicherheit ----------

test('der Profilname kann den Ordner nicht verlassen', () => {
  // "profileFile" ist ein Freitextfeld im Renderer. Ohne Pruefung
  // koennte "..\..\Windows\..." aus dem Profilordner herausfuehren.
  const config = ladeConfig();
  const funktion = config.slice(config.indexOf('function profilePath('));
  const block = funktion.slice(0, funktion.indexOf('}'));
  assert.ok(/path\.basename/.test(block), 'nur der Dateiname wird genommen');
  assert.ok(/\\\.dat\$/i.test(block), 'nur .dat-Dateien');
});

test('die Webview-Absicherung sitzt am Hauptfenster', () => {
  // "will-attach-webview" kommt vom einbettenden Inhalt, nicht vom
  // Gast - am Gast wurde der Handler nie ausgefuehrt.
  const main = ladeMain();
  const fenster = main.slice(main.indexOf('function createWindow()'));
  const block = fenster.slice(0, fenster.indexOf('\n}'));
  assert.ok(/mainWindow\.webContents\.on\('will-attach-webview'/.test(block),
    'der Handler sitzt am Hauptfenster');
});

test('das Kopieren meldet einen Fehler', () => {
  // Der Handler gab {ok:false} zurueck - der Renderer prueft das
  // nicht und meldete trotzdem Erfolg.
  const ipc = ladeIpc();
  const block = ipc.slice(ipc.indexOf("ipcMain.handle('clipboard:write'"));
  const teil = block.slice(0, block.indexOf('});'));
  assert.ok(!/ok: false/.test(teil), 'Fehler werden nicht verschluckt');
});

// ---------- 8: Zeitlimits ----------

test('die Netzabrufe haben ein Zeitlimit', () => {
  // Ohne Timeout bleibt der IPC-Handler unbegrenzt offen.
  const ipc = ladeIpc() + lies('electron', 'evplan.js');
  const plan = ipc.slice(ipc.indexOf('function holeJson'));
  const block = plan.slice(0, plan.indexOf('const liste'));
  assert.ok(/setTimeout/.test(block), 'der Planabruf hat einen Timer');
  assert.ok(/req\.on\('timeout'/.test(block), 'und reagiert auf den Timeout');
  const api = lies('electron', 'api.js');
  assert.ok(/clearTimeout/.test(api), 'der Timer der API wird abgeraeumt');
  assert.ok(/req\.on\('timeout'/.test(api), 'die API hat ein Zeitlimit');
});

// ---------- 9: Start und Protokolldateien ----------

test('der Start wird abgefangen', () => {
  // Ein Fehler in init() liess sonst die halbe Oberflaeche aus.
  const app = lies('js', 'app.js');
  assert.ok(/function initSafe\(/.test(app), 'initSafe gibt es');
  assert.ok(/initSafe\(\)/.test(app), 'und wird benutzt');
});

test('das Protokoll schreibt nicht bei jeder Zeile eine Testdatei', () => {
  // preferredDataDir() legt bei jedem Aufruf eine Testdatei an.
  // Im Aufraeumen (einmal beim Start) ist das in Ordnung - in der
  // Protokollfunktion nicht, die bei jeder Zeile laeuft.
  const main = ladeMain();
  const block = main.slice(main.indexOf('function appendLogFile('));
  const teil = block.slice(0, block.indexOf('// Alte Protokolldateien'));
  const code = teil.split('\n').filter(z => !z.trim().startsWith('//')).join('\n');
  assert.ok(!/preferredDataDir\(\)/.test(code),
    'preferredDataDir() wird nicht mehr aufgerufen');
  assert.ok(/dataDirPath\(\)/.test(code), 'der zwischengespeicherte Pfad wird genutzt');
});
