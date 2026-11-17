// ============================================================
// Tests fuer die Verbesserungen 1, 2, 3, 4, 5, 7 und 8
// ============================================================
//  1  Der Zustand "laeuft" bekommt einen farbigen Badge
//  2  Die Art-Liste des Event-Timers steht in der richtigen Sprache
//  3  Der Fenstertitel steht in der richtigen Sprache
//  4  Das Protokoll nennt beim Loeschen das Konto
//  5  Ein Konto-Wechsel beendet die laufende Instanz und startet die andere
//  7  Das Blish-HUD-Profil wird gesichert
//  8  Der Zeitraum der Nutzungs-Heatmap ist einstellbar
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { ladeSprache, ladeCore, ladeSettings, ladeConfig, ladeMain } = require('./sprach-test-helfer');
const { ladeLaunch } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const de = ladeSprache('de');
const en = ladeSprache('en');

// Eine frische Kopie von config.js - ohne den Cache aus dem Lauf davor.
function frischesConfig() {
  const p = require.resolve('../electron/config.js');
  delete require.cache[p];
  return require(p);
}

// Holt eine Funktion aus einer Quelldatei und wertet sie aus.
// Wird fuer die Renderer-Dateien benutzt: dort gibt es kein Modul-
// System, die Dateien teilen sich den globalen Scope.
function holeFunktion(quelle, name, globale = {}) {
  const start = quelle.indexOf('function ' + name + '(');
  assert.ok(start >= 0, 'die Funktion ' + name + ' gibt es');
  let tiefe = 0, ende = -1;
  for (let i = quelle.indexOf('{', start); i < quelle.length; i++) {
    const c = quelle[i];
    if (c === '{') tiefe++;
    else if (c === '}') { tiefe--; if (tiefe === 0) { ende = i; break; } }
  }
  const quelltext = quelle.slice(start, ende + 1);
  const sandbox = Object.assign({ console }, globale);
  vm.createContext(sandbox);
  vm.runInContext(quelltext + '\nthis.funktion = ' + name + ';', sandbox);
  return sandbox.funktion;
}

// ---------- 1: der Badge fuer den Zustand "laeuft" ----------

test('1: der Zustand "laeuft" bekommt einen Badge', () => {
  const core = ladeCore();
  const badge = holeFunktion(core, 'statusBadge', { t: (k) => k, esc: (s) => String(s) });
  const laeuft = badge('running');
  assert.ok(laeuft.includes('badge run'),
    'der Zustand laeuft benutzt die Klasse .badge.run: ' + laeuft);
  // Die anderen Zustaende duerfen nicht darunter leiden.
  assert.ok(badge('login').includes('badge warn'), 'der Login-Zustand bleibt');
  assert.ok(badge('setup').includes('badge warn'), 'der Einrichtungs-Zustand bleibt');
  assert.ok(badge('error').includes('status.error'), 'der Fehler-Zustand bleibt Text');
  // Und die CSS-Klasse muss es geben.
  assert.ok(/\.badge\.run\s*\{/.test(lies('styles.css')),
    'die Klasse .badge.run ist im CSS definiert');
});

// ---------- 2: die Art-Liste in der richtigen Sprache ----------

test('2: die Art-Liste des Event-Timers zeigt die uebersetzten Namen', () => {
  const et = lies('js', 'eventtimer.js');
  assert.ok(/evTyp\(\{ typ: typ \}\)/.test(et),
    'der Name wird uebersetzt');
  // Der Wert muss der deutsche Typ bleiben - danach wird gefiltert.
  assert.ok(/value="\$\{esc\(typ\)\}"/.test(et),
    'der Wert bleibt der deutsche Typ');
  // Sonst passt die Liste nicht mehr zu den Eintraege darunter.
  assert.ok(!/typs\.map\(t => `<option value="\$\{esc\(t\)\}">\$\{esc\(t\)\}<\/option>`/.test(et),
    'es steht nicht mehr zweimal der deutsche Typ drin');
});

test('2: ein Sprachwechsel fuellt die Art-Liste neu', () => {
  const i18n = lies('js', 'i18n.js');
  assert.ok(/delete typSel\.dataset\.aufgefuellt/.test(i18n),
    'die Marke "gefuellt" wird entfernt');
  assert.ok(/fuelleEvFilter\(\)/.test(i18n),
    'die Liste wird neu gefuellt');
});

// ---------- 3: der Fenstertitel in der richtigen Sprache ----------

test('3: der Fenstertitel steht in der Sprache der Oberflaeche', () => {
  const br = lies('js', 'browsers.js');
  assert.ok(/evName\(erstes\.e\)/.test(br),
    'der Name kommt aus evName()');
  // Nicht mehr der deutsche Name direkt.
  assert.ok(!/document\.title = erstes\.e\.de/.test(br),
    'der deutsche Name steht nicht mehr im Titel');
});

// ---------- 4: das Protokoll nennt das geloeschte Konto ----------

test('4: das Protokoll nennt beim Loeschen das Konto', () => {
  const acc = lies('js', 'accounts.js');
  assert.ok(/geloeschterName = accName\(accountId\)/.test(acc),
    'der Name wird vor dem Loeschen gesichert');
  assert.ok(/t\('msg\.deleted'\)\.replace\('\{name\}', geloeschterName\)/.test(acc),
    'der Name steht in der Meldung');
  assert.ok(de['msg.deleted'].includes('{name}'), 'die Uebersetzung hat den Platzhalter');
  assert.ok(en['msg.deleted'].includes('{name}'), 'und die englische auch');
  // Der Platzhalter muss in beiden Sprachen vorkommen.
  assert.ok(!de['msg.deleted'].includes('$'), 'keine $-Schreibweise');
});

// ---------- 5: der Konto-Wechsel ----------

test('5: der Konto-Wechsel ist in allen Teilen verdrahtet', () => {
  const lau = ladeLaunch();
  assert.ok(/ipcMain\.handle\('launch:switch'/.test(lau),
    'der Hauptprozess hat den Handler');
  assert.ok(/launchSwitch/.test(lies('electron', 'preload.js')),
    'der Preload gibt ihn frei');
  assert.ok(/window\.api\.launchSwitch\(accountId\)/.test(lies('js', 'accounts.js')),
    'der Renderer ruft ihn auf');
  assert.ok(/data-action="switch"/.test(ladeCore()),
    'die Konto-Karte hat den Knopf');
  assert.ok(/action === 'switch'/.test(lies('js', 'accounts.js')),
    'die Aktion wird behandelt');
});

test('5: der Wechsel beendet erst, dann startet er', () => {
  const lau = ladeLaunch();
  const handler = lau.slice(lau.indexOf("ipcMain.handle('launch:switch'"));
  // Wichtig: GW2 wird sanft beendet (WM_CLOSE). kill() waere ein
  // sofortiges TerminateProcess - GW2 koennte seine Local.dat nicht
  // fertig schreiben.
  const beenden = handler.indexOf('stoppeGw2Sanft(l.gw2 && l.gw2.pid)');
  const warten = handler.indexOf('warteAufEnde(');
  // Der erste Aufruf von starteKontoOhneSperre ist der Sonderfall
  // "laeuft gar nichts" - gesucht ist der Aufruf nach dem Warten.
  const starten = handler.indexOf('starteKontoOhneSperre(accountId)', warten);
  assert.ok(beenden > 0, 'die laufende Instanz wird beendet');
  assert.ok(warten > beenden, 'erst danach wird gewartet');
  assert.ok(starten > warten, 'und erst danach wird gestartet');
  // Sonst wuerde das Local.dat noch gesperrt sein.
  assert.ok(/localDatPath|Local\.dat/.test(handler),
    'der Grund fuer das Warten steht beim Handler');
  // Und der Wechsel nimmt die Start-Sperre - sonst koennte waehrend
  // des Wechsels eine zweite Instanz starten.
  assert.ok(/mitStartSperre\(\(\) => wechsleKonto\(accountId\)\)/.test(handler),
    'der Wechsel nimmt die Start-Sperre');
});

test('5: gewartet wird, bis der Prozess wirklich weg ist', async () => {
  const { warteAufEnde } = require('../electron/launch.js');
  const sofort = await warteAufEnde(1, () => false, 1000, 5);
  assert.strictEqual(sofort, true, 'ein beendeter Prozess wird erkannt');

  let lebend = true;
  let pruefungen = 0;
  const warte = warteAufEnde(1, () => { pruefungen++; return lebend; }, 2000, 5);
  setTimeout(() => { lebend = false; }, 25);
  const ende = await warte;
  assert.strictEqual(ende, true, 'das Ende wurde abgewartet');
  assert.ok(pruefungen >= 2, 'es wurde mehr als einmal nachgesehen');
});

test('5: die Karte wird neu gebaut, wenn ein anderes Konto laeuft', () => {
  // Die Karten werden nur neu aufgebaut, wenn sich ihre Signatur
  // aendert. Ohne den Zustand der anderen Konten in der Signatur
  // kaeme der Knopf "Wechseln" nie zum Vorschein.
  const core = ladeCore();
  const sig = core.slice(core.indexOf('function signatur('), core.indexOf('function htmlKarte('));
  assert.ok(/laeuftAnderesKonto\(acc\)/.test(sig),
    'die Signatur enthaelt den Zustand der anderen Konten');
});

test('5: ein zweiter Wechsel wird waehrend des ersten blockiert', () => {
  // Ein Wechsel dauert mehrere Sekunden. Ohne Sperre wuerde ein
  // zweiter Klick GW2 noch einmal starten.
  const acc = lies('js', 'accounts.js');
  assert.ok(/let _wechselLaeuft = false/.test(acc), 'die Sperre gibt es');
  assert.ok(/if \(_wechselLaeuft\) return;/.test(acc), 'sie wird geprueft');
  assert.ok(/_wechselLaeuft = true;/.test(acc), 'und gesetzt');
  assert.ok(/_wechselLaeuft = false;/.test(acc), 'und wieder freigegeben');
});

// ---------- 7: das Blish-HUD-Profil ----------
test('7: das Blish-Profil wird gesichert', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'blishtest-'));
  const vorher = process.env.PORTABLE_EXECUTABLE_DIR;
  process.env.PORTABLE_EXECUTABLE_DIR = tmp;
  try {
    const ordner = path.join(tmp, 'Blish.HUD');
    fs.mkdirSync(ordner, { recursive: true });
    // Wichtig: moderne Blish-Versionen schreiben ihre Einstellungen
    // als "settings.json" - die alte Datei "Blish HUD.xml" neben dem
    // Programm ist die XML-Dokumentation der Assembly. Das Tool
    // sichert jetzt beides (was zuerst da ist).
    fs.writeFileSync(path.join(ordner, 'settings.json'), '{"a":1}', 'utf8');
    fs.writeFileSync(path.join(ordner, 'Blish HUD.xml'), '<settings/>', 'utf8');
    const exe = path.join(ordner, 'Blish HUD.exe');

    const cfgMod = frischesConfig();
    const r = cfgMod.sichereBlishProfil(exe);
    assert.ok(r.ok, 'die Sicherung klappt: ' + JSON.stringify(r));
    // Der Name richtet sich nach der gefundenen Datei.
    const ziel = path.join(tmp, r.ziel.endsWith('.xml') ? 'blish-profil.xml' : 'blish-profil.json');
    assert.ok(fs.existsSync(ziel), 'die Sicherung liegt im Profil-Ordner: ' + r.ziel);
    assert.ok(fs.readFileSync(ziel, 'utf8').length > 0, 'der Inhalt stimmt');

    // Fehlt die Datei, ist das kein Fehler - nur nichts zu sichern.
    fs.unlinkSync(path.join(ordner, 'settings.json'));
    fs.unlinkSync(path.join(ordner, 'Blish HUD.xml'));
    const r2 = cfgMod.sichereBlishProfil(exe);
    assert.strictEqual(r2.ok, false, 'ohne Datei wird nichts gemeldet');
    assert.strictEqual(r2.fehlt, true, 'und es steht dabei, dass sie fehlt');
  } finally {
    if (vorher === undefined) delete process.env.PORTABLE_EXECUTABLE_DIR;
    else process.env.PORTABLE_EXECUTABLE_DIR = vorher;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('7: die Sicherung wird beim Start und vor dem Blish-Start gemacht', () => {
  const lau = ladeLaunch();
  // Der Blish-Start liegt seit dem Auslagern in launch/blishStart.js.
  // start.js uebergibt die Sicherung, blishStart.js ruft sie vor dem
  // Start auf.
  const block = lau.slice(lau.indexOf('if (cfg.launchBlish'));
  assert.ok(/sichereProfil:\s*sichereBlishProfil/.test(block),
    'start.js uebergibt die Profil-Sicherung');
  const blishStart = require('node:fs').readFileSync(
    require('node:path').join(__dirname, '..', 'electron', 'launch', 'blishStart.js'), 'utf8');
  const sicherung = blishStart.indexOf('o.sichereProfil(o.blishExe)');
  const start = blishStart.indexOf('await starteBlish(');
  assert.ok(sicherung > 0, 'die Sicherung steht im Blish-Start');
  assert.ok(start > 0, 'der Start von Blish steht im Blish-Start');
  assert.ok(sicherung < start, 'vor dem Start von Blish wird gesichert');
  // Und beim Start der App - dann ist der Stand der letzten Sitzung da.
  assert.ok(/sichereBlishProfil\(cfgStart\.blishExe\)/.test(ladeMain()),
    'beim Start der App wird gesichert');
});

// ---------- 8: der Zeitraum der Heatmap ----------

test('8: der Zeitraum der Heatmap ist einstellbar', () => {
  // Die Config kennt den Wert.
  assert.ok(/heatmapDays: 7/.test(ladeConfig()),
    'die Config hat den Standardwert');
  // Die Oberflaeche hat die Auswahl.
  assert.ok(/id="setHeatmapDays"/.test(lies('index.html')),
    'die Auswahl gibt es');
  for (const wert of ['7', '30', '90']) {
    assert.ok(lies('index.html').includes('value="' + wert + '"'),
      'die Auswahl bietet ' + wert + ' Tage');
  }
  // Und der Renderer liest und schreibt sie.
  const st = ladeSettings();
  assert.ok(/getElementById\('setHeatmapDays'\)\.value/.test(st),
    'der Wert wird gelesen');
  assert.ok(/heatmapDays:/.test(st), 'der Wert wird gespeichert');
});

test('8: die Heatmap zeigt den eingestellten Zeitraum', () => {
  const core = ladeCore();
  const tage = holeFunktion(core, 'heatmapTage', { config: null });
  assert.strictEqual(tage(), 7, 'ohne Einstellung sind es 7 Tage');
  for (const wert of [7, 30, 90]) {
    const fn = holeFunktion(core, 'heatmapTage', { config: { heatmapDays: wert } });
    assert.strictEqual(fn(), wert, wert + ' Tage werden uebernommen');
  }
  // Unsinnige Werte fallen auf 7 zurueck.
  for (const wert of [0, 14, 365, -3, 'x']) {
    const fn = holeFunktion(core, 'heatmapTage', { config: { heatmapDays: wert } });
    assert.strictEqual(fn(), 7, 'der Wert ' + wert + ' faellt auf 7 zurueck');
  }
});

test('8: die Heatmap rechnet mit dem eingestellten Zeitraum', () => {
  const core = ladeCore();
  // Der Zeitraum steckt in der Signatur - sonst wuerde die Heatmap
  // nach dem Umstellen nicht neu gezeichnet.
  const signatur = core.slice(core.indexOf('const signatur ='), core.indexOf('const signatur =') + 200);
  assert.ok(/tage/.test(signatur), 'der Zeitraum steht in der Signatur');
  // Der Zeitraum wird auch beim Rechnen benutzt.
  assert.ok(/cutoff\.setDate\(cutoff\.getDate\(\) - \(tage - 1\)\)/.test(core),
    'der Zeitraum bestimmt den Anfang');
  assert.ok(/i < tage/.test(core), 'und die Anzahl der Spalten');
  // Die Zusammenfassung nennt den Zeitraum.
  assert.ok(/t\('acc\.lastDays'\)\.replace\('\{days\}', tage\)/.test(core),
    'die Zusammenfassung nennt den Zeitraum');
  assert.ok(!core.includes("t('acc.last7Days')"), 'der alte Text wird nicht mehr benutzt');
});
