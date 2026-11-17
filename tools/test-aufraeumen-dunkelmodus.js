// ============================================================
// Tests fuer die siebte Verbesserungsrunde
// ============================================================
//  1  Der ReferenceError im Login-Retry ist weg
//  2  "session" wird importiert - der Cache-Knopf wirkt
//  3  "npm test" gibt es - npm run check laeuft durch
//  4  Der Dunkelmodus gibt es nur noch einmal
//  5  Die Build-Reste sind weg und es gibt eine .gitignore
//  6  Die toten Stellen sind entfernt
//  7  Die verwaisten Kommentarfragmente sind weg
//  8  Die Kommentare widersprechen der Wirklichkeit nicht mehr
//  9  Die englischen Texte sind uebersetzt
// 10  Die toten CSS-Klassen und die leere Sektion sind weg
// 11  Der tote "Spielen"-Kalibrier-Pfad ist weg
// 12  Die Helfer gibt es nur noch einmal
// 14  Die Daten liegen an einem Ort, und es gibt eine Sicherung
// 15  Der Nutzer erfaehrt, wenn ein Konto fertig ist
// 17  Die Web-Reiter haben eine Adresszeile
// 19  Umbenennen zieht das Profil mit, die Suche ist breiter, es
//     gibt eine Sortierung
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ladeSprache, ladeCore, ladeSettings, ladeConfig, ladeIpc, ladeMain } = require('./sprach-test-helfer');
const { ladeLaunch } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const de = ladeSprache('de');
const en = ladeSprache('en');

// ---------- 1: der ReferenceError ----------

test('1: der Login-Retry setzt Zeitpunkt und Zaehler', () => {
  const lau = ladeLaunch();
  // Wichtig: vorher stand hier "const a = (acc && ...)" - "acc" gibt es
  // in dieser Funktion nicht. Der ReferenceError wurde verschluckt und
  // "Letzte Anmeldung" blieb immer leer.
  assert.ok(!/\(acc && typeof acc === 'object'\)/.test(lau),
    'der Fehler mit dem undefinierten "acc" ist weg');
  assert.ok(/speichereKonto\(accountId, \{ lastLogin: nowIso\(\) \}\)/.test(lau),
    'der Zeitpunkt wird gespeichert');
  // Wichtig: der Zaehler der Anmeldeversuche wird NICHT beim Klick
  // zurueckgesetzt - der Klick ist nicht dasselbe wie eine
  // erfolgreiche Anmeldung. Sonst kam der automatische Retry nie
  // zum Zug, obwohl die Anmeldung fehlschlug.
  const klickBlock = lau.slice(lau.indexOf('if (res.ok) {'), lau.indexOf('if (res.ok) {') + 1200);
  assert.ok(!/loginRetries/.test(klickBlock),
    'der Zaehler wird beim Klick nicht zurueckgesetzt');
  // Sondern erst, wenn die Sitzung wirklich lief.
  assert.ok(/!rep\.earlyExit && acc\.loginRetries/.test(lau),
    'er wird beim Beenden einer gelaufenen Sitzung zurueckgesetzt');
});

// ---------- 2: der session-Import ----------

test('2: der Webseiten-Cache laesst sich wirklich leeren', () => {
  const ipc = ladeIpc();
  // Wichtig: Die Handler liegen jetzt in electron/ipc/*.js. Der
  // Import von "session" steht in einem dieser Module.
  const importZeile = ipc.split('\n').find(z => z.includes("require('electron')") && /\bsession\b/.test(z)) || '';
  assert.ok(/\bsession\b/.test(importZeile),
    'session wird importiert: ' + importZeile);
  assert.ok(/session\.fromPartition/.test(ipc), 'die Partitionen werden geoeffnet');
});

// ---------- 3: npm test ----------

test('3: es gibt ein test-Skript', () => {
  const p = JSON.parse(lies('package.json'));
  assert.ok(p.scripts.test, 'es gibt ein test-Skript');
  assert.ok(/test-\*\.js/.test(p.scripts.test), 'es laesst die Testdateien laufen');
  assert.ok(p.scripts.check.includes('npm test'), 'und check benutzt es');
});

// ---------- 4: der Dunkelmodus nur einmal ----------

test('4: der Dunkelmodus gibt es nur noch einmal', () => {
  const dm = lies('electron', 'dunkelmodus.js');
  assert.ok(/DARK_EIN/.test(dm) && /DARK_AUS/.test(dm), 'beide Richtungen gibt es');
  const core = ladeCore();
  assert.ok(!/DARK_CSS/.test(core), 'der Renderer hat keine eigene Kopie');
  assert.ok(!/DARK_EIN/.test(core), 'und auch kein eigenes Skript');
  const main = ladeMain();
  assert.ok(!/DARK_EIN/.test(main), 'der Hauptprozess auch nicht');
  assert.ok(/dunkel\.schalte/.test(main), 'er nutzt das gemeinsame Modul');
});

// ---------- 5: die Build-Reste ----------

test('5: die Build-Reste sind weg und es gibt eine .gitignore', () => {
  assert.ok(!fs.existsSync(path.join(wurzel, 'check2')),
    'der Ordner check2 (268 MB) ist entfernt');
  assert.ok(fs.existsSync(path.join(wurzel, '.gitignore')),
    'es gibt eine .gitignore im Projekt');
  const gi = lies('.gitignore');
  assert.ok(/release\//.test(gi), 'die Nutzerdaten sind ausgenommen');
  // Und das Aufraeumen erfasst auch so einen Ordner.
  const clean = lies('tools', 'clean.js');
  assert.ok(/\|\s*check\|/.test(clean) || /check\[/.test(clean),
    'clean.js raeumt auch "check2" auf');
});

// ---------- 6: die toten Stellen ----------

test('6: die toten Stellen sind entfernt', () => {
  const main = ladeMain();
  assert.ok(!/function guestOf/.test(main), 'guestOf ist weg');
  assert.ok(!/\bsafeStorage\b/.test(main.split('\n')[0]), 'der ungenutzte safeStorage-Import ist weg');
  const proc = lies('electron', 'processes.js');
  assert.ok(!/function alleGw2Pids/.test(proc), 'alleGw2Pids ist weg');
  const timer = lies('js', 'eventtimer.js');
  assert.ok(!/function istWeltBoss/.test(timer), 'istWeltBoss ist weg');
  assert.ok(!/_planVersion/.test(timer), '_planVersion ist weg');
  assert.ok(!/function stoppePlanAktualisierung/.test(timer),
    'stoppePlanAktualisierung ist weg');
  const cfg = ladeConfig();
  // Der Schluessel wird nicht mehr gelesen, steht aber in der Liste der
  // veralteten Schluessel - damit er beim naechsten Speichern verschwindet.
  assert.ok(!/cfg\.lastAccountId|lastAccountId\s*:/.test(cfg), 'lastAccountId wird nicht mehr benutzt');
  assert.ok(/'lastAccountId'/.test(cfg), 'lastAccountId wird als veraltet entfernt');
  const win = lies('electron', 'gw2window.js');
  assert.ok(!/mode === 'tile'/.test(win), 'der tote tile-Zweig ist weg');
});

// ---------- 7: die verwaisten Kommentarfragmente ----------

test('7: keine verwaisten Kommentarfragmente mehr', () => {
  const config = ladeConfig();
  assert.ok(!/WICHTIG: GW2 braucht nach dem Start oft 20-40s, bis ueberhaupt ein Fenster/.test(config),
    'der abgeschnittene Satz in config.js ist weg');
  const main = ladeMain();
  assert.ok(!/^\/\/ existiert\. Ein einzelner Versuch/m.test(main),
    'der Satzanfang in main.js ist weg');
});

// ---------- 8: die Kommentare ----------

test('8: die Kommentare stimmen mit der Wirklichkeit ueberein', () => {
  const main = ladeMain();
  assert.ok(!/Nur als Rueckfall \(fremd gestartetes GW2\)/.test(main),
    'isGw2Running wird richtig beschrieben');
  const core = ladeCore();
  assert.ok(!/Dank\s*\n?\s*keepalive/.test(core),
    'der falsche keepalive-Kommentar ist weg');
  const html = lies('index.html');
  assert.ok(!/GW2 startet mit -autologin/.test(html),
    'der Konto-Dialog beschreibt den Anmelde-Klick richtig');
});

// ---------- 9: die englischen Texte ----------

test('9: die englischen Texte sind uebersetzt', () => {
  const html = lies('index.html');
  assert.ok(!/A screen position is clicked/.test(html), 'der Kalibrier-Hinweis ist deutsch');
  assert.ok(!/A screen click on "SPIELEN"/.test(html), 'der Spiel-Hinweis ist weg');
  assert.ok(!/and -provider are set by the tool/.test(html), 'der Argument-Hinweis ist deutsch');
  assert.ok(de['set.noteCalibrate'].includes('Anmeldebildschirm'), 'im Deutschen steht es drin');
});

// ---------- 10: die toten Klassen ----------

test('10: die toten CSS-Klassen und die leere Sektion sind weg', () => {
  const css = lies('styles.css');
  for (const k of ['checks', 'subview', 'ev-box-hinweis', 'sec-body']) {
    assert.ok(!css.includes('.' + k + ' '), 'die Klasse .' + k + ' ist weg');
  }
  const html = lies('index.html');
  assert.ok(!/configpath/.test(html), 'die leere Sektion ist weg');
  assert.ok(!/id="loginClickNote"/.test(html), 'die tote ID ist weg');
});

// ---------- 11: der tote Kalibrier-Pfad ----------

test('11: der tote "Spielen"-Kalibrier-Pfad ist weg', () => {
  const html = lies('index.html');
  assert.ok(!/set\.playHint/.test(html), 'die zweite Box ohne Bedienelemente ist weg');
  const st = ladeSettings();
  assert.ok(!/r\.playFx/.test(st), 'die toten Zweige sind weg');
  assert.ok(!/r\.playFy/.test(st), 'und die auch');
});

// ---------- 12: die Helfer nur einmal ----------

test('12: die Helfer gibt es nur noch einmal', () => {
  const gem = lies('js', 'gemeinsam.js');
  assert.ok(/function groesseText/.test(gem), 'groesseText liegt in gemeinsam.js');
  assert.ok(/function neueId/.test(gem), 'neueId auch');
  assert.ok(/function profilName/.test(gem), 'profilName auch');
  // Und nirgends sonst.
  for (const datei of ['js/accounts.js', 'js/core.js', 'electron/launch.js', 'electron/main.js']) {
    const q = lies(datei);
    assert.ok(!/function groesseText/.test(q), datei + ': kein eigenes groesseText');
    assert.ok(!/function neueId/.test(q), datei + ': kein eigenes neueId');
    assert.ok(!/function id\(\)/.test(q), datei + ': keine eigene id()');
  }
  // Der Profilname auch nicht mehr hartkodiert.
  const acc = lies('js', 'accounts.js');
  assert.ok(!/'Local - ' \+/.test(acc), 'accounts.js: der Profilname ist zentral');
});

// ---------- 14: ein Datenordner und eine Sicherung ----------

test('14: die Daten liegen an einem Ort, und es gibt eine Sicherung', () => {
  const main = ladeMain();
  assert.ok(/app\.setPath\('userData'/.test(main), 'der userData-Ordner liegt neben der EXE');
  const ipc = ladeIpc();
  assert.ok(/backup:create/.test(ipc), 'es gibt eine Sicherung');
  assert.ok(/sicherung/.test(ipc), 'sie landet in einem eigenen Ordner');
  const settings = ladeSettings();
  assert.ok(/createBackup/.test(settings), 'der Knopf ist verdrahtet');
});

// ---------- 15: die Fertig-Meldung ----------

test('15: der Nutzer erfaehrt, wenn ein Konto fertig ist', () => {
  const app = lies('js', 'app.js');
  assert.ok(/notify\.sessionDone/.test(app), 'die Meldung gibt es');
  assert.ok(/zeigeMeldung/.test(app), 'und wird gezeigt');
  assert.ok(de['notify.sessionDone'] && en['notify.sessionDone'], 'mit Texten');
});

// ---------- 17: die Adresszeile ----------

test('17: die Web-Reiter haben eine Adresszeile', () => {
  const br = lies('js', 'browsers.js');
  assert.ok(/createElement\('input'\)/.test(br), 'die Adresse ist ein Eingabefeld');
  assert.ok(/keydown/.test(br), 'mit Enter wird geladen');
  const css = lies('styles.css');
  assert.ok(/\.web-url/.test(css), 'und sie hat eine eigene Formatierung');
});

// ---------- 19: Umbenennen, Suche, Sortierung ----------

test('19: Umbenennen zieht das Profil mit, die Suche ist breiter', () => {
  const ipc = ladeIpc();
  assert.ok(/umbenannt/.test(ipc), 'das Umbenennen wird erkannt');
  assert.ok(/renameSync\(alt, neu2\)/.test(ipc), 'die Profildatei wandert mit');
  const core = ladeCore();
  assert.ok(/acc\.character, acc\.provider/.test(core),
    'die Suche findet auch Zeichen und Anbieter');
  assert.ok(/accSortEl/.test(core), 'es gibt eine Sortierung');
  const html = lies('index.html');
  assert.ok(/id="accSort"/.test(html), 'mit einer Auswahl in der Werkzeugleiste');
  assert.ok(de['acc.sort.name'] && en['acc.sort.name'], 'mit Texten');
});

// ---------- 20: der Event-Timer darf nicht still ausfallen ----------
//
// Wichtig: bei einer Aufraeumaktion sind in js/eventtimer.js
// versehentlich die Helfer evTyp, evZone, evName, spracheIstEn und
// gebiet sowie die Deklarationen der Timer-IDs verschwunden. Die
// Datei war syntaktisch in Ordnung - der Renderer meldete nur
// "evZone is not defined" im Fehlerlog, und ueber den Weg
// applyTranslations -> zeichneEventliste brach der ganze Start ab
// (die Config wurde nie geladen).
//
// Deshalb wird die Datei hier wirklich ausgefuehrt - nicht nur
// gelesen.

test('20: der Event-Timer laedt und rechnet ohne Fehler', () => {
  const quelltext = lies('js', 'eventtimer.js');
  const sandbox = {
    // Die Uebersetzungen, die der Timer braucht.
    t: (k) => ({
      'acc.hoursMinutes': '{h} Std. {m} Min.',
      'acc.minutesOnly': '{m} Min.',
    }[k] || k),
    currentLang: 'de',
    console,
    EV_DATEN: [],
    document: { getElementById: () => null },
    setTimeout, clearTimeout, setInterval, clearInterval,
  };
  vm.createContext(sandbox);
  // Das Laden darf keinen Fehler werfen.
  vm.runInContext(quelltext, sandbox);

  for (const fn of ['evTyp', 'evZone', 'evName', 'spracheIstEn', 'gebiet',
    'dauerBis', 'zeitAnzeige', 'zeichneEventliste', 'ladeEvPlan']) {
    assert.equal(typeof sandbox[fn], 'function', fn + ' gibt es');
  }

  // Und sie liefern das Richtige.
  const e = { de: 'Käse', en: 'Cheese', zone: 'Zone', zoneEn: 'Area', typ: 'Welt-Boss' };
  assert.equal(sandbox.evName(e), 'Käse', 'deutscher Name');
  assert.equal(sandbox.evZone(e), 'Zone', 'deutsche Zone');
  assert.equal(sandbox.evTyp(e), 'Welt-Boss', 'deutsche Art');
  assert.equal(sandbox.gebiet(), 'de-DE', 'deutsches Gebiet');

  sandbox.currentLang = 'en';
  assert.equal(sandbox.evName(e), 'Cheese', 'englischer Name');
  assert.equal(sandbox.evZone(e), 'Area', 'englische Zone');
  assert.equal(sandbox.evTyp(e), 'World boss', 'englische Art');
  assert.equal(sandbox.gebiet(), 'en-GB', 'englisches Gebiet');
  assert.equal(sandbox.spracheIstEn(), true, 'die Sprache wird erkannt');

  // Die Restlaufzeit wird als Text ausgegeben.
  const in90Minuten = new Date(Date.now() + 90 * 60000);
  assert.ok(/1 Std\. 30 Min\./.test(sandbox.dauerBis(in90Minuten)),
    'die Dauer wird angezeigt: ' + sandbox.dauerBis(in90Minuten));
  assert.ok(/45 Min\./.test(sandbox.dauerBis(new Date(Date.now() + 45 * 60000))),
    'unter einer Stunde: ' + sandbox.dauerBis(new Date(Date.now() + 45 * 60000)));
  assert.ok(/^\d{2}:\d{2}/.test(sandbox.zeitAnzeige(new Date())),
    'die Uhrzeit wird angezeigt: ' + sandbox.zeitAnzeige(new Date()));
});

test('20: die Timer-IDs sind deklariert', () => {
  const quelltext = lies('js', 'eventtimer.js');
  assert.ok(/let _evTimerId\s*=/.test(quelltext), '_evTimerId ist deklariert');
  assert.ok(/let _evPlanTimerId\s*=/.test(quelltext), '_evPlanTimerId ist deklariert');
});
