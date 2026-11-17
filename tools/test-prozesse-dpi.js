// ============================================================
// Tests fuer die neunte Verbesserungsrunde
// ============================================================
//  1  Ein tasklist-Fehler blockiert den Start nicht mehr
//  2  Die Tray-Aktion geht nicht verloren
//  3  Der Klick prueft das aktuelle Fensterechteck
//  4  Der Vordergrund wird unmittelbar vor dem Klick geprueft
//  5  Der DPI-Fehler wird erkannt
//  6  Die Fensterplatzierung klaut nicht den Fokus
//  7  Gemischte DPI wird richtig umgerechnet
//  8  Der Waechter schreibt nicht die ganze Config zurueck
//  9  Leere Felder gelten beim Assistenten nicht als Duplikat
// 10  Der Assistent legt nicht ungefragt ein zweites Konto an
// 11  Das Loeschen der Profildatei prueft die anderen Konten
// 12  Ein Klick ist keine erfolgreiche Anmeldung
// 13  "Einrichtung abgeschlossen" nur, wenn das Konto gespeichert ist
// 14  Der Waechter meldet denselben Spawn nicht immer wieder
// 15  Der Assistent laeuft nach einem Speicherfehler nicht weiter
// 16  Die Setup-Speicherung hat eine Fehlerbehandlung
// 17  Ein Absturz ohne PID wird nicht zugeordnet
// 18  Beide Prozesssuchen filtern gleich
// 19  Die Webview-Adresse geht nicht verloren
// 20  Der helle Modus speichert keine helle Flaeche als "dunkle"
// 21  "Spaeter" verwirft den gefundenen Spielpfad nicht
// 22  "Abbrechen" stellt die Farben wieder her
// 23  Monitor und EXE-Pfad werden nicht versehentlich zurueckgesetzt
// 24  Tray, Passwort und API
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ladeSprache, ladeCore, ladeSettings, ladeIpc, ladeMain } = require('./sprach-test-helfer');
const { ladeLaunch } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const de = ladeSprache('de');
const en = ladeSprache('en');

// ---------- 1: der tasklist-Fehler ----------

test('1: ein tasklist-Fehler blockiert den Start nicht mehr', () => {
  const proc = lies('electron', 'processes.js');
  // Wichtig: der PowerShell-Rueckfall MELDET Erfolg, auch wenn er
  // keine GW2-Prozesse findet. Vorher wurde der tasklist-Fehler
  // weitergereicht - damit verweigerte das Tool jeden Start, solange
  // tasklist kaputt war.
  const fall = proc.slice(proc.indexOf('gw2PidsPerPowerShell().then('));
  assert.ok(/if \(!r\.ok\)/.test(fall), 'nur ein Fehler des Rueckfalls zaehlt');
  assert.ok(!/if \(!pids\.length\)/.test(fall),
    'eine leere Liste ist kein Fehler');
  // Und der Rueckfall meldet, ob er selbst geklappt hat.
  assert.ok(/resolve\(\{ pids, ok: true \}\)/.test(proc),
    'der Rueckfall meldet Erfolg');
});

// ---------- 2: die Tray-Aktion ----------

test('2: die Tray-Aktion geht nicht verloren', () => {
  const main = ladeMain();
  const fn = main.slice(main.indexOf('function trayAktion'), main.indexOf('function trayAktion') + 900);
  assert.ok(/isLoading\(\)/.test(fn), 'der Ladezustand wird geprueft');
  assert.ok(/did-finish-load/.test(fn), 'und auf das Laden gewartet');
  assert.ok(/webContents\.send\('tray:action'/.test(fn), 'die Aktion wird gesendet');
});

// ---------- 3: das Fensterechteck ----------

test('3: der Klick prueft das aktuelle Fensterechteck', () => {
  const ps = lies('electron', 'scripts', 'auto.ps1');
  // Wichtig: das Rechteck wird VOR dem Klick neu gelesen - vorher
  // stand dort das alte Rechteck vom Anfang. Verschiebt das Tool in
  // dieser Zeit sein eigenes Fenster, ging der Klick ins falsche
  // Fenster.
  const idxKlick = ps.indexOf('mouse_event(0x0002');
  const idxNeu = ps.indexOf('GetWindowRect($hwnd2, [ref]$rcNeu)');
  assert.ok(idxNeu > 0, 'das Rechteck wird neu gelesen');
  assert.ok(idxNeu < idxKlick, 'und zwar vor dem Klick');
});

// ---------- 4: der Vordergrund ----------

test('4: der Vordergrund wird unmittelbar vor dem Klick geprueft', () => {
  const ps = lies('electron', 'scripts', 'auto.ps1');
  const idxKlick = ps.indexOf('mouse_event(0x0002');
  const idxFg = ps.indexOf('GetForegroundWindow() -ne $hwnd2');
  assert.ok(idxFg > 0, 'der Vordergrund wird noch einmal geprueft');
  assert.ok(idxFg < idxKlick, 'und zwar unmittelbar vor dem Klick');
});

// ---------- 5: der DPI-Fehler ----------

test('5: der DPI-Fehler wird erkannt', () => {
  for (const datei of [['electron', 'scripts', 'auto.ps1'], ['electron', 'gw2window.js']]) {
    const q = lies(...datei);
    // Wichtig: SetProcessDpiAwareness gibt einen HRESULT zurueck -
    // es wirft nicht. Der alte try/catch griff nie.
    assert.ok(/SetProcessDpiAwareness\(2\)\s*\n?\s*if \(\$hr -eq 0\)/.test(q)
      || /\$hr = \[GW2Dpi\]::SetProcessDpiAwareness\(2\)/.test(q),
      datei.join('/') + ': der HRESULT wird geprueft');
    assert.ok(/SetProcessDPIAware\(\)\)/.test(q),
      datei.join('/') + ': der Rueckfall wird aufgerufen');
  }
});

// ---------- 6: der Fokus ----------

test('6: die Fensterplatzierung klaut nicht den Fokus', () => {
  const win = lies('electron', 'gw2window.js');
  // 0x0010 = SWP_NOACTIVATE, 0x0004 = SWP_NOZORDER, 0x0040 = SWP_SHOWWINDOW
  assert.ok(/SetWindowPos\(.*\[uint32\]0x0054\)/.test(win),
    'SWP_NOACTIVATE und SWP_NOZORDER sind gesetzt');
  assert.ok(!/\[uint32\]0x0040\)/.test(win),
    'die alten Flags (mit Aktivierung) sind weg');
});

// ---------- 7: gemischte DPI ----------

test('7: gemischte DPI wird richtig umgerechnet', () => {
  const win = lies('electron', 'gw2window.js');
  assert.ok(/dipToScreenPoint/.test(win),
    'der Dip-Versatz wird ueber die Bildschirm-API umgerechnet');
});

// ---------- 8: der Waechter schreibt nicht die ganze Config ----------

test('8: der Waechter schreibt nicht die ganze Config zurueck', () => {
  const plan = lies('electron', 'evplan.js');
  const fn = plan.slice(plan.indexOf('async function pruefeSpawns'));
  assert.ok(!/saveConfig\(Object\.assign\(\{\}, cfg/.test(fn),
    'der Schnappschuss wird nicht zurueckgeschrieben');
  assert.ok(/const cfgNeu = ctx\.loadConfig\(\)/.test(fn),
    'die Config wird frisch geladen');
  assert.ok(/cfgNeu\.gemeldeteSpawns = gemeldet/.test(fn),
    'und nur der Marker geschrieben');
});

// ---------- 9: die Dublettenpruefung ----------

test('9: leere Felder gelten beim Assistenten nicht als Duplikat', () => {
  const setup = lies('js', 'setup.js');
  const fn = setup.slice(setup.indexOf('const gleichWenn'), setup.indexOf('const slugged'));
  assert.ok(/gleichWenn/.test(fn), 'es gibt einen Vergleich, der leere Werte ausschliesst');
  assert.ok(/const gleichWenn = \(a, b\) => !!a && !!b/.test(fn),
    'leere Werte zaehlen nie als gleich');
  assert.ok(/gleichWenn\(a\.email, email\)/.test(fn),
    'und er wird fuer das E-Mail benutzt');
});

// ---------- 10: kein zweites Konto ----------

test('10: der Assistent legt nicht ungefragt ein zweites Konto an', () => {
  const setup = lies('js', 'setup.js');
  // Der Vorgabename "Main" nur, wenn es ihn noch nicht gibt.
  assert.ok(/nameFrei/.test(setup), 'der Vorgabename wird geprueft');
  assert.ok(/konten\.some\(a => String\(a\.name \|\| ''\)/.test(setup),
    'und nur gesetzt, wenn der Name frei ist');
  // Und ein vorhandenes Konto ist voreingestellt.
  const fn = setup.slice(setup.indexOf('function setupKontenFuellen'));
  assert.ok(/auswahl\.value = erstes\.id/.test(fn),
    'das vorhandene Konto ist voreingestellt');
});

// ---------- 11: das Loeschen der Profildatei ----------

test('11: das Loeschen der Profildatei prueft die anderen Konten', () => {
  const ipc = ladeIpc();
  const fn = ipc.slice(ipc.indexOf("ipcMain.handle('profile:delete'"));
  assert.ok(/benutztVon/.test(fn), 'die anderen Konten werden geprueft');
  assert.ok(/a\.profileFile \|\| ''\)\.toLowerCase\(\) === name\.toLowerCase\(\)/.test(fn),
    'und das Profil verglichen');
});

// ---------- 12: der Klick ist keine Anmeldung ----------

test('12: ein Klick ist keine erfolgreiche Anmeldung', () => {
  const lau = ladeLaunch();
  const klick = lau.slice(lau.indexOf('if (res.ok) {'), lau.indexOf('if (res.ok) {') + 1400);
  assert.ok(!/loginRetries/.test(klick),
    'der Zaehler wird beim Klick nicht zurueckgesetzt');
  assert.ok(/!rep\.earlyExit && acc\.loginRetries/.test(lau),
    'sondern erst nach einer gelaufenen Sitzung');
});

// ---------- 13: die Fertig-Meldung ----------

test('13: "Einrichtung abgeschlossen" nur, wenn das Konto gespeichert ist', () => {
  const setup = lies('js', 'setup.js');
  const fn = setup.slice(setup.indexOf('async function setupFertig'));
  assert.ok(/if \(cfg === null\)/.test(fn), 'das Ergebnis wird geprueft');
  assert.ok(/setup\.notSaved/.test(fn), 'und der Nutzer wird informiert');
});

// ---------- 14: die wiederholte Meldung ----------

test('14: der Waechter meldet denselben Spawn nicht immer wieder', () => {
  const plan = lies('electron', 'evplan.js');
  const fn = plan.slice(plan.indexOf('async function pruefeSpawns'));
  assert.ok(/zuMelden\.push/.test(fn), 'die Meldungen werden gesammelt');
  assert.ok(/if \(gespeichert\)/.test(fn),
    'und erst nach dem Speichern abgesetzt');
  assert.ok(/Marker konnte nicht gespeichert werden/.test(fn),
    'der Fehler beim Speichern wird gemeldet');
});

// ---------- 15: nach einem Speicherfehler ----------

test('15: der Assistent laeuft nach einem Speicherfehler nicht weiter', () => {
  const setup = lies('js', 'setup.js');
  const fn = setup.slice(setup.indexOf('const erg = await setupSpeichern();'),
    setup.indexOf('const erg = await setupSpeichern();') + 700);
  assert.ok(/showError/.test(fn), 'der Fehler wird angezeigt');
  assert.ok(/return;/.test(fn), 'und es wird nicht weitergemacht');
});

// ---------- 16: die Fehlerbehandlung ----------

test('16: die Setup-Speicherung hat eine Fehlerbehandlung', () => {
  const setup = lies('js', 'setup.js');
  const fn = setup.slice(setup.indexOf('async function setupSpeichern'));
  assert.ok(/try \{\s*config = await window\.api\.setConfig\(payload\)/.test(fn),
    'das Speichern wird abgefangen');
  assert.ok(/setupFertig\(\)\.catch\(/.test(setup),
    'und der Aufruf ebenfalls');
});

// ---------- 17: der Absturz ohne PID ----------

test('17: ein Absturz ohne PID wird nicht zugeordnet', () => {
  const log = lies('electron', 'gw2log.js');
  assert.ok(/crashes\.filter\(c => c\.pid && String\(c\.pid\) === pid\)/.test(log),
    'nur Abstuerze mit passender PID werden genommen');
  assert.ok(!/!c\.pid \|\| String\(c\.pid\) === pid/.test(log),
    'ein Absturz ohne PID wird nicht mehr pauschal genommen');
});

// ---------- 18: die beiden Suchwege ----------

test('18: beide Prozesssuchen filtern gleich', () => {
  const proc = lies('electron', 'processes.js');
  assert.ok(!/ProcessName -like 'Gw2\*'/.test(proc),
    'das Wildcard-Muster ist weg');
  assert.ok(/GW2_NAMEN\.map/.test(proc),
    'es wird dieselbe Liste benutzt wie beim tasklist');
});

// ---------- 19: die Webview-Adresse ----------

test('19: die Webview-Adresse geht nicht verloren', () => {
  const core = ladeCore();
  const fn = core.slice(core.indexOf('function merkeWebviewUrl'));
  assert.ok(/about:blank/.test(fn), 'about:blank wird nicht gemerkt');
});

// ---------- 20: die helle Flaeche ----------

test('20: der helle Modus speichert keine helle Flaeche als "dunkle"', () => {
  const settings = ladeSettings();
  const fn = settings.slice(settings.indexOf('function applyThemeToInputs'));
  assert.ok(/_theme\.surface/.test(fn), 'der gespeicherte Wert wird genommen');
  assert.ok(!/getPropertyValue\('--bg'\)/.test(fn),
    'nicht der berechnete Hintergrund');
});

// ---------- 21: "Spaeter" ----------

test('21: "Spaeter" verwirft den gefundenen Spielpfad nicht', () => {
  const setup = lies('js', 'setup.js');
  const fn = setup.slice(setup.indexOf("el('setupCancel')"), setup.indexOf("el('setupCancel')") + 1200);
  assert.ok(/setConfig\(\{ gw2Exe: pfad/.test(fn),
    'der Pfad wird gesichert');
});

// ---------- 22: Abbrechen und Farben ----------

test('22: "Abbrechen" stellt die Farben wieder her', () => {
  const settings = ladeSettings();
  const fn = settings.slice(settings.indexOf("getElementById('setCancel')"),
    settings.indexOf("getElementById('setCancel')") + 900);
  assert.ok(/loadTheme\(\)/.test(fn), 'das gespeicherte Theme wird geladen');
  assert.ok(/applyTheme\(t\.theme\)/.test(fn), 'und wieder angewendet');
});

// ---------- 23: Monitor und EXE-Pfad ----------

test('23: Monitor und EXE-Pfad werden nicht versehentlich zurueckgesetzt', () => {
  const settings = ladeSettings();
  assert.ok(/if \(!Number\.isFinite\(v\) \|\| v < 0\) return Number\(config && config\.windowMonitor\)/.test(settings),
    'der Monitor faellt auf den gespeicherten Wert zurueck');
  assert.ok(/gw2Exe: \(document\.getElementById\('setGw2Exe'\)\.value\.trim\(\)\s*\n?\s*\|\| \(config && config\.gw2Exe\)/.test(settings),
    'ein leerer Pfad loescht den gespeicherten nicht');
});

// ---------- 24: Tray, Passwort, API ----------

test('24: Tray, Passwort und API sind in Ordnung', () => {
  const tray = lies('electron', 'tray.js');
  // Das Menue wird nicht mehr alle 20 Sekunden ersetzt - ein offenes
  // Menue schloss sich dadurch von selbst.
  assert.ok(!/setInterval\(\(\) => \{\s*try \{ appTray\.setContextMenu/.test(tray),
    'das Menue wird nicht mehr im Timer ersetzt');
  assert.ok(/right-click/.test(tray), 'sondern beim Rechtsklick gebaut');

  // Das Passwort geht nicht als Umgebungsvariable an den Kindprozess.
  const auto = lies('electron', 'gw2auto.js');
  assert.ok(!/GW2_PASS/.test(auto), 'das Passwort wird nicht uebergeben');
  assert.ok(!/GW2_EMAIL/.test(auto), 'die E-Mail auch nicht');

  // Die API meldet 429 und 5xx verstaendlich.
  const api = lies('electron', 'api.js');
  assert.ok(/statusCode === 429/.test(api), '429 wird erkannt');
  assert.ok(/statusCode >= 500/.test(api), '5xx auch');
  assert.ok(!/gold: Number\(c\.gold\)/.test(api),
    'das Gold-Feld gibt es beim Endpunkt nicht');
  assert.ok(de['api.tooMany'] && en['api.tooMany'], 'mit Texten');
});
