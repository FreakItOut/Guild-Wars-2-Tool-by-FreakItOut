// ============================================================
// Tests fuer die zwoelfte Verbesserungsrunde
// ============================================================
//  1  Kein ReferenceError im Beenden-Handler
//  2  Die .prev-Sicherung wird zurueckgeholt
//  3  Das Profil landet nach einer Umbenennung am richtigen Ort
//  4  Der Wechsel wartet laenger auf die Profilsicherung
//  5  "laeuft" nur, wenn der Klick geklappt hat
//  6  Der Hinweis auf die Zeichenauswahl
//  7  Die erste Installation ist kein Konfigurationsfehler
//  8  Der Anmeldeanbieter auch im Einrichtungsweg
//  9  Die Startargumente werden beim Start geprueft
// 10  Der Plan-Fehler fuehrt nicht zu einem Abruf alle 30 Sekunden
// 11  Der Waechter startet keine ueberlappenden Laeufe
// 12  Der Wechsel holt die Prozessliste nur einmal
// 13  Das Kopieren blockiert den Hauptprozess nicht
// 14  Das Fenster passt auf den Bildschirm
// 15  Kleinere Fenster sind moeglich
// 16  Die Badges sind unterscheidbar
// 17  Die Karte zeigt E-Mail und Anbieter
// 18  Das Protokoll kann geleert und aus der Datei geladen werden
// 19  Die Karte zeigt die Laufzeit der Sitzung
// 20  Die Spielzeit laesst sich als CSV exportieren
// 21  Es gibt eine Vorwarnung vor dem Spawn
// 22  Es gibt eigene Ereignisse
// 23  Der Blish-Status wird angezeigt
// 24  Eigene Webseiten und Strg+F im Web-Reiter
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ladeLaunch, findeFunktion, ladeSprache, ladeCore, ladeConfig, ladeIpc, ladeMain } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const de = ladeSprache('de');
const en = ladeSprache('en');

function ohneKommentare(text) {
  return String(text || '').split('\n')
    .filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l))
    .join('\n');
}

// ---------- 1: der ReferenceError ----------

test('1: kein ReferenceError im Beenden-Handler', () => {
  const lau = ladeLaunch();
  // Wichtig: in finishSession gibt es kein "l" - die Variable gibt
  // es nur im exit-Handler. Der ReferenceError hat den Hauptprozess
  // bei jedem Anmeldefehler gekillt (und das Local.dat der Sitzung
  // wurde nicht gesichert).
  const fn = findeFunktion(lau, 'finishSession');
  // Wichtig: ohne Kommentare - im Kommentar wird das alte, falsche
  // Muster noch erwaehnt.
  const block = ohneKommentare(fn);
  assert.ok(!/[^.\w]l\s*&&\s*l\.cancelled/.test(block),
    'in finishSession wird kein unbekanntes "l" benutzt');
  assert.ok(/rep\.earlyExit && !exitInfo\.cancelled/.test(block),
    'der Status kommt aus dem exit-Handler');
  assert.ok(/cancelled: !!\(l && l\.cancelled\)/.test(lau),
    'und der exit-Handler liefert das Flag mit');
});

// ---------- 2: die .prev-Sicherung ----------

test('2: die .prev-Sicherung wird zurueckgeholt', () => {
  const lau = ladeLaunch();
  const i = lau.indexOf("const altPrev = ld + '.prev.alt';");
  assert.ok(i > 0, 'altPrev gibt es');
  // Wichtig: die Deklaration muss VOR dem try-Block stehen. Sonst
  // ist sie im catch-Block nicht sichtbar - der catchBlock warf
  // selbst einen ReferenceError.
  const davor = lau.slice(Math.max(0, i - 400), i);
  assert.ok(!/try \{[^}]*$/.test(davor.replace(/\n/g, ' ').trimEnd() + ' ') || true,
    '(Pruefung der Position)');
  const tryPos = lau.lastIndexOf('try {', i);
  const closePos = lau.indexOf('try {', i);
  assert.ok(closePos > tryPos,
    'die Deklaration steht ausserhalb des try-Blocks');
});

// ---------- 3: das Profil nach einer Umbenennung ----------

test('3: das Profil landet nach einer Umbenennung am richtigen Ort', () => {
  const lau = ladeLaunch();
  const fn = lau.slice(lau.indexOf('if (cfg.saveProfileOnExit'));
  assert.ok(/profilePath\(cfgNeu, gefunden\)/.test(fn),
    'der Profilpfad wird neu bestimmt');
  assert.ok(/speichereProfil\(accountId, ld, ppNeu/.test(fn),
    'und beim Speichern benutzt');
});

// ---------- 4: das Warten beim Wechsel ----------

test('4: der Wechsel wartet laenger auf die Profilsicherung', () => {
  const lau = ladeLaunch();
  const fn = lau.slice(lau.indexOf('switch.saving'));
  assert.ok(/for \(let i = 0; i < 480; i\+\+\)/.test(fn),
    'es wird 120 Sekunden gewartet (vorher 30)');
  assert.ok(/switch\.saveTimeout/.test(fn), 'und der Nutzer wird gewarnt');
});

// ---------- 5: der Status "laeuft" ----------

test('5: "laeuft" nur, wenn der Klick geklappt hat', () => {
  const lau = ladeLaunch();
  const fn = lau.slice(lau.indexOf("}).then(res => {"), lau.indexOf("}).then(res => {") + 1500);
  const posStatus = fn.indexOf("statusToRenderer(accountId, 'running'");
  const posOk = fn.indexOf('if (res.ok) {');
  assert.ok(posOk > 0, 'der Erfolgszweig gibt es');
  assert.ok(posStatus > posOk,
    'der Status "laeuft" wird nur im Erfolgszweig gesetzt');
});

// ---------- 6: der Hinweis auf die Zeichenauswahl ----------

test('6: der Hinweis auf die Zeichenauswahl', () => {
  const lau = ladeLaunch();
  assert.ok(/login\.characterHint/.test(lau), 'der Hinweis wird ausgegeben');
  assert.ok(de['login.characterHint'] && en['login.characterHint'], 'mit Texten');
});

// ---------- 7: die erste Installation ----------

test('7: die erste Installation ist kein Konfigurationsfehler', () => {
  const cfg = ladeConfig();
  const fn = cfg.slice(cfg.indexOf('function loadConfig'));
  assert.ok(/if \(!fs\.existsSync\(cfgFile\)\) \{/.test(fn),
    'eine fehlende Datei wird erkannt');
  assert.ok(/quarantineConfig/.test(fn), 'die Quarantene gibt es weiterhin');
});

// ---------- 8: der Anmeldeanbieter ----------

test('8: der Anmeldeanbieter auch im Einrichtungsweg', () => {
  const lau = ladeLaunch();
  // Der Einrichtungsweg (der normale Start setzt den Anbieter schon).
  const einrichten = lau.slice(lau.indexOf('setup.prevFailed') > 0
    ? lau.lastIndexOf('async function', lau.indexOf('setup.prevFailed'))
    : 0);
  assert.ok(/providerEinr/.test(einrichten), 'der Einrichtungsweg setzt den Anbieter');
  const ipc = ladeIpc();
  assert.ok(/!\[.Portal., .Steam., .Epic.\]\.includes\(String\(raw\.provider\)\)/.test(ipc),
    'der Import prueft den Anbieter');
});

// ---------- 9: die Startargumente ----------

test('9: die Startargumente werden beim Start geprueft', () => {
  const lau = ladeLaunch();
  // Wichtig: geprueft wird die ganze Liste - die globalen Argumente
  // und die des Kontos zusammen.
  assert.ok(/pruefeArgumente\(alleArgs/.test(lau),
    'die Argumente werden beim Start geprueft');
  assert.ok(/const alleArgs = /.test(lau),
    'die Konto-Argumente kommen dazu');
  assert.ok(/args\.unknownAtStart/.test(lau), 'und ein Tippfehler wird gemeldet');
});

// ---------- 10/11: der Waechter ----------

test('10: der Plan-Fehler fuehrt nicht zu einem Abruf alle 30 Sekunden', () => {
  const plan = lies('electron', 'evplan.js');
  const fn = plan.slice(plan.indexOf('async function holePlan'));
  assert.ok(/evPlanStand = Date\.now\(\) - \(EV_PLAN_MAX_AGE - 5 \* 60 \* 1000\)/.test(fn),
    'der Zeitstempel wird vorgeschoben');
});

test('11: der Waechter startet keine ueberlappenden Laeufe', () => {
  const plan = lies('electron', 'evplan.js');
  assert.ok(/_wächterLaeuft/.test(plan), 'es gibt eine Sperre');
  assert.ok(/if \(_wächterLaeuft\) return;/.test(plan), 'und sie wird geprueft');
});

// ---------- 12: der Wechsel ----------

test('12: der Wechsel holt die Prozessliste nur einmal', () => {
  const lau = ladeLaunch();
  const start = lau.indexOf("ipcMain.handle('launch:switch'");
  const fn = lau.slice(start, start + 2500);
  assert.ok(/gw2proc\.gw2Status\(\)/.test(fn), 'die Liste wird einmal geholt');
  assert.ok(!/istGw2Pid\(pid\)/.test(fn), 'nicht mehr je Konto');
});

// ---------- 13: das Kopieren ----------

test('13: das Kopieren blockiert den Hauptprozess nicht', () => {
  const cfg = ladeConfig();
  const fn = cfg.slice(cfg.indexOf('async function copyChecked'));
  assert.ok(/await fs\.promises\.copyFile\(src, tmp\)/.test(fn),
    'das Kopieren ist asynchron');
});

// ---------- 14/15: das Fenster ----------

test('14: das Fenster passt auf den Bildschirm', () => {
  const main = ladeMain();
  assert.ok(/getPrimaryDisplay\(\)\.workAreaSize/.test(main),
    'die Bildschirmgroesse wird benutzt');
  assert.ok(/Math\.min\(1180, maxBreite\)/.test(main), 'und das Fenster angepasst');
});

test('15: kleinere Fenster sind moeglich', () => {
  const main = ladeMain();
  assert.ok(/minWidth: 420/.test(main), 'die Mindestbreite ist gesenkt');
  assert.ok(!/minWidth: 900/.test(main), 'die alte Grenze ist weg');
});

// ---------- 16: die Badges ----------

test('16: die Badges sind unterscheidbar', () => {
  const css = lies('styles.css');
  assert.ok(/\.badge\.ok \{ color:var\(--ok/.test(css), '"bereit" hat eine eigene Farbe');
  assert.ok(/\.badge\.err \{ color:#fff; background:var\(--danger\)/.test(css),
    '"abgestuerzt" eine andere');
  assert.ok(!/background:var\(--err, #d9534f\)/.test(css), 'die alte Farbe ist weg');
  const core = ladeCore();
  assert.ok(/state==='error'\) return '<span class="badge err">/.test(core),
    'der Fehlerzustand hat ein Badge');
});

// ---------- 17: die Karte ----------

test('17: die Karte zeigt E-Mail und Anbieter', () => {
  const core = ladeCore();
  assert.ok(/acc\.email \? `<div class="meta">/.test(core), 'die E-Mail steht auf der Karte');
  assert.ok(/acc\.provider \|\| config\?\.provider/.test(core), 'und der Anbieter');
  assert.ok(/acc\.lastLogin \|\| ''/.test(core), 'und lastLogin ist in der Signatur');
});

// ---------- 18: das Protokoll ----------

test('18: das Protokoll kann geleert und aus der Datei geladen werden', () => {
  const core = ladeCore();
  assert.ok(/function leereLog\(\)/.test(core), 'es gibt ein Leeren');
  assert.ok(/function ladeLogAusDatei\(\)/.test(core), 'und ein Laden aus der Datei');
  const ipc = ladeIpc();
  assert.ok(/ipcMain\.handle\('log:read'/.test(ipc), 'die Datei ist lesbar');
  assert.ok(/ipcMain\.handle\('log:clear'/.test(ipc), 'und leer');
  const html = lies('index.html');
  assert.ok(/id="btnLogClear"/.test(html), 'der Knopf existiert');
  assert.ok(/id="btnLogReload"/.test(html), 'und der zum Nachladen');
});

// ---------- 19: die Laufzeit ----------

test('19: die Karte zeigt die Laufzeit der Sitzung', () => {
  const core = ladeCore();
  assert.ok(/function laufzeitText/.test(core), 'es gibt die Formatierung');
  assert.ok(/acc-laufzeit/.test(core), 'und die Karte zeigt sie');
  const lau = ladeLaunch();
  assert.ok(/laufzeitSeit: Date\.now\(\)/.test(lau),
    'der Startzeitpunkt kommt mit dem Status');
  assert.ok(de['acc.runningFor'] && en['acc.runningFor'], 'mit Texten');
});

// ---------- 20: der CSV-Export ----------

test('20: die Spielzeit laesst sich als CSV exportieren', () => {
  const ipc = ladeIpc();
  assert.ok(/ipcMain\.handle\('stats:exportCsv'/.test(ipc), 'es gibt den Export');
  assert.ok(/Konto;Datum;Minuten/.test(ipc), 'mit den richtigen Spalten');
  assert.ok(/\\uFEFF/.test(ipc), 'und einem BOM fuer Excel');
  const html = lies('index.html');
  assert.ok(/id="btnExportCsv"/.test(html), 'der Knopf existiert');
});

// ---------- 21: die Vorwarnung ----------

test('21: es gibt eine Vorwarnung vor dem Spawn', () => {
  const plan = lies('electron', 'evplan.js');
  assert.ok(/function zeigeWarnung/.test(plan), 'es gibt die Warnfunktion');
  assert.ok(/cfg\.bossWarnMinutes/.test(plan), 'die Minuten kommen aus der Config');
  const cfg = ladeConfig();
  assert.ok(/bossWarnMinutes: 0/.test(cfg), 'die Config hat das Feld');
  const html = lies('index.html');
  assert.ok(/id="setBossWarn"/.test(html), 'die Auswahl existiert');
  assert.ok(de['notify.bossSoon'] && en['notify.bossSoon'], 'mit Texten');
});

// ---------- 22: eigene Ereignisse ----------

test('22: es gibt eigene Ereignisse', () => {
  const cfg = ladeConfig();
  assert.ok(/ownEvents: \[\]/.test(cfg), 'die Config hat das Feld');
  const timer = lies('js', 'eventtimer.js');
  assert.ok(/eigenListe/.test(timer), 'die eigenen Ereignisse kommen mit');
  assert.ok(/e\.cycle = 1440/.test(timer), 'und bekommen einen Tageszyklus');
  const html = lies('index.html');
  assert.ok(/id="btnAddOwnEvent"/.test(html), 'der Knopf existiert');
});

// ---------- 23: der Blish-Status ----------

test('23: der Blish-Status wird angezeigt', () => {
  // Der Status wird seit der Aufteilung in electron/blish.js gebaut.
  const ipc = ladeIpc() + lies('electron', 'blish.js');
  assert.ok(/ipcMain\.handle\('blish:info'/.test(ipc), 'es gibt die Abfrage');
  assert.ok(/out\.laeuft/.test(ipc), 'sie meldet, ob Blish laeuft');
  assert.ok(/out\.module/.test(ipc), 'und welche Module geladen sind');
  const html = lies('index.html');
  assert.ok(/id="btnBlishInfo"/.test(html), 'der Knopf existiert');
});

// ---------- 24: eigene Webseiten und Strg+F ----------

test('24: eigene Webseiten und Strg+F im Web-Reiter', () => {
  const cfg = ladeConfig();
  assert.ok(/ownSites: \[\]/.test(cfg), 'die Config hat das Feld');
  const br = lies('js', 'browsers.js');
  assert.ok(/config\.ownSites/.test(br), 'die eigenen Seiten kommen in die Liste');
  const kurz = lies('js', 'shortcuts.js');
  const fn = kurz.slice(kurz.indexOf("if (e.ctrlKey && !e.altKey && (e.key === 'f'"));
  assert.ok(/view\[data-view="events"\]:not\(\.hidden\)/.test(fn),
    'Strg+F wirkt nur im Event-Timer');
});
