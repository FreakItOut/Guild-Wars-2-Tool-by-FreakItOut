// ============================================================
// Tests fuer die achte Verbesserungsrunde
// ============================================================
//  1  Das Tray kennt die Konten wieder
//  2  Der Speichern-Knopf liegt im Einstellungs-Dialog
//  3  Die Sortierung der Konten wirkt
//  4  "Neues Konto" im Assistenten ueberschreibt nichts
//  5  Der Theme-Knopf schaltet wirklich um
//  6  Der API-Schluessel kommt bei den Webseiten an
//  7  Der Import gibt zwei Konten nicht dieselbe Profildatei
//  8  Der Import ueberschreibt die neuere Spielzeit nicht
//  9  Die Config wird ueberall atomar geschrieben
// 10  Der Konto-Wechsel nimmt die Start-Sperre
// 11  Die Blish-HUDs bleiben nicht als Waisenprozesse zurueck
// 12  Die Migration aus dem alten userData-Ordner funktioniert
// 13  Die vergebenen Profilnamen werden gespeichert
// 14  Ein Fehler beim Speichern der Spielzeit wird gemeldet
// 15  Export und Import melden einen Fehler
// 16  Nach dem Stoppen feuert kein Login-Klick mehr
// 17  Fehlende Eventdaten werden gemeldet
// 18  Die Navigationsbremse gilt auch bei about:blank
// 19  Der Reiterwechsel holt den Plan nicht mehr jedes Mal neu
// 20  Die Eventliste behaelt Scrollposition und Fokus
// 21  Die Zaehler-Liste waechst nicht unbegrenzt
// 22  Keine fest verdrahteten deutschen Texte mehr
// 23  Strg+1 nutzt die angezeigte Reihenfolge, Alt+1 die echte
//     Reiterliste
// 24  Der Dateivergleich blockiert den Hauptprozess nicht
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

// ---------- 1: das Tray ----------

test('1: das Tray kennt die Konten wieder', () => {
  const main = ladeMain();
  assert.ok(/trayKonten\(\{ loadConfig, launches \}\)/.test(main),
    'trayKonten bekommt den Kontext');
  const tray = lies('electron', 'tray.js');
  assert.ok(/function trayKonten\(ctx\)/.test(tray), 'und erwartet ihn');
  assert.ok(/ctx\.loadConfig\(\)/.test(tray), 'und benutzt ihn');
});

// ---------- 2: der Speichern-Knopf ----------

test('2: der Speichern-Knopf liegt im Einstellungs-Dialog', () => {
  const html = lies('index.html');
  // Die Klammern muessen ausgeglichen sein - sonst landet der Knopf
  // ausserhalb des Dialogs (und Enter im Dialog speichert nicht).
  const koerper = html.slice(html.indexOf('<body'));
  const auf = (koerper.match(/<div\b/g) || []).length;
  const zu = (koerper.match(/<\/div>/g) || []).length;
  assert.strictEqual(auf, zu, 'die div-Klammern im body sind ausgeglichen');
  // Und der Knopf muss zwischen dem Anfang des Dialogs und dem
  // modal-actions-Block liegen.
  const dialog = html.indexOf('id="settingsModal"');
  const aktionen = html.indexOf('class="modal-actions"', dialog);
  const knopf = html.indexOf('id="setSave"');
  assert.ok(dialog > 0 && aktionen > dialog && knopf > aktionen,
    'der Knopf liegt hinter dem Dialogbeginn und im Aktionsbereich');
});

// ---------- 3: die Sortierung ----------

test('3: die Sortierung der Konten wirkt', () => {
  const core = ladeCore();
  // Wichtig: die Sortierung muss im Cache-Schluessel stehen. Sonst
  // lieferte der Cache die alte Reihenfolge zurueck und das
  // Auswahlfeld war wirkungslos.
  assert.ok(/const sortierung = \(accSortEl && accSortEl\.value\) \|\| 'config';/.test(core),
    'der Sortierwert wird gelesen');
  const keyZeile = core.slice(core.indexOf('const key = all.length'), core.indexOf('if (_filterCache'));
  assert.ok(/sortierung/.test(keyZeile),
    'und steht im Cache-Schluessel');
  // Und die Karten muessen auch umgestellt werden. Das Diff-Rendering
  // ersetzt nur den Inhalt einer Karte - die Reihenfolge im Bild blieb
  // sonst die der Config.
  assert.ok(/mussSortiert/.test(core), 'die Reihenfolge wird geprueft');
  assert.ok(/accountListEl\.appendChild\(karte\)/.test(core),
    'und die Karten werden umgestellt');
});

// ---------- 4: der Assistent ----------

test('4: "Neues Konto" im Assistenten ueberschreibt nichts', () => {
  const setup = lies('js', 'setup.js');
  const idx = setup.indexOf('// Neues Konto:');
  assert.ok(idx > 0, 'der Zweig fuer ein neues Konto gibt es');
  const block = setup.slice(idx, idx + 600);
  assert.ok(/_setupKontoId\s*=\s*''/.test(block),
    'die Konto-ID wird zurueckgesetzt');
});

// ---------- 5: der Theme-Knopf ----------

test('5: der Theme-Knopf schaltet wirklich um', () => {
  const css = lies('styles.css');
  assert.ok(/body\.light-mode\s*\{/.test(css),
    'es gibt Regeln fuer den hellen Modus');
  assert.ok(/--text:/.test(css.slice(css.indexOf('body.light-mode'))),
    'mit eigenen Textfarben');
  const settings = ladeSettings();
  assert.ok(/function setzeThemeModus/.test(settings), 'der Modus wird gesetzt');
  assert.ok(/istHellModus/.test(settings), 'und beim Setzen benutzt');
  assert.ok(/saveTheme\(\{[\s\S]{0,200}mode:/.test(settings),
    'und gespeichert');
  const ipc = ladeIpc();
  assert.ok(/mode: \(theme && theme\.mode === 'light'\) \? 'light' : 'dark'/.test(ipc),
    'der Hauptprozess speichert ihn mit');
});

// ---------- 6: der API-Schluessel ----------

test('6: der API-Schluessel kommt bei den Webseiten an', () => {
  const app = lies('js', 'app.js') + lies('js', 'start.js');
  // Wichtig: die Config muss VOR dem Einrichten der Web-Reiter
  // geladen werden - sonst war config noch null und mitApiKey()
  // liess den Schluessel weg.
  const cfgPos = app.indexOf('config = await window.api.getConfig();');
  const browserPos = app.indexOf('setupBrowser(tab.prefix');
  assert.ok(cfgPos > 0 && browserPos > 0, 'beide Stellen gibt es');
  assert.ok(cfgPos < browserPos, 'die Config wird zuerst geladen');
});

// ---------- 7: die Profildatei beim Import ----------

test('7: der Import gibt zwei Konten nicht dieselbe Profildatei', () => {
  const ipc = ladeIpc();
  const dup = ipc.slice(ipc.indexOf('if (dup) {'), ipc.indexOf('const slugged'));
  assert.ok(/profilIstFremd/.test(dup), 'der Import prueft die Profildatei');
  assert.ok(/benutzteProfile\.has\(fremdesProfil\)/.test(dup),
    'und vergleicht sie mit den benutzten Profilen');
  assert.ok(/if \(feld === 'profileFile' && profilIstFremd\) continue;/.test(dup),
    'und uebernimmt sie dann nicht');
});

// ---------- 8: die Spielzeit beim Import ----------

test('8: der Import ueberschreibt die neuere Spielzeit nicht', () => {
  const ipc = ladeIpc();
  const dup = ipc.slice(ipc.indexOf('if (dup) {'), ipc.indexOf('const slugged'));
  assert.ok(/importIstNeuer/.test(dup), 'es gibt den Vergleich');
  assert.ok(/importNeu > lokalNeu/.test(dup), 'der neuere Stand gewinnt');
  assert.ok(/if \(importIstNeuer\)/.test(dup),
    'nur dann wird die Spielzeit uebernommen');
});

// ---------- 9: die atomare Config ----------

test('9: die Config wird ueberall atomar geschrieben', () => {
  const ipc = ladeIpc();
  const cfgGet = ipc.slice(ipc.indexOf("ipcMain.handle('cfg:get'"), ipc.indexOf("ipcMain.handle('cfg:set'"));
  assert.ok(/saveConfig\(cfg\)/.test(cfgGet),
    'cfg:get schreibt ueber saveConfig()');
  assert.ok(!/writeFileSync\(datei, JSON\.stringify\(aktuell/.test(cfgGet),
    'nicht mehr direkt auf die Datei');
});

// ---------- 10: die Start-Sperre beim Wechsel ----------

test('10: der Konto-Wechsel nimmt die Start-Sperre', () => {
  const lau = ladeLaunch();
  assert.ok(/mitStartSperre\(\(\) => wechsleKonto\(accountId\)\)/.test(lau),
    'der Wechsel laeuft in der Sperre');
  assert.ok(/async function wechsleKonto/.test(lau), 'es gibt die Wechsel-Funktion');
  // Und innerhalb wird nicht noch einmal gesperrt (das waere ein
  // Deadlock).
  // Wichtig: nur die Wechsel-Funktion selbst. Der Neustart
  // (launch:restart) ist eine eigene Funktion und nimmt die
  // Sperre ganz normal.
  const wechsel = lau.slice(lau.indexOf('async function wechsleKonto'),
    lau.indexOf('async function wechsleKonto') + 6000);
  const bisEnde = lau.indexOf('// Konto einrichten');
  const nurWechsel = bisEnde > 0 ? wechsel.slice(0, bisEnde - lau.indexOf('async function wechsleKonto')) : wechsel;
  assert.ok(!/mitStartSperre\(/.test(nurWechsel),
    'innerhalb wird nicht noch einmal gesperrt');
});

// ---------- 11: die Waisenprozesse ----------

test('11: die Blish-HUDs bleiben nicht als Waisenprozesse zurueck', () => {
  const main = ladeMain();
  assert.ok(/beendeVerwaisteBlishHuds,/.test(main),
    'der Beenden-Handler bekommt die Funktion');
  const quit = lies('electron', 'quit.js');
  assert.ok(/beendeVerwaisteBlishHuds/.test(quit), 'und ruft sie auf');
  assert.ok(/will-quit/.test(quit), 'sogar beim endgueltigen Beenden');
});

// ---------- 12: die Migration ----------

test('12: die Migration aus dem alten userData-Ordner funktioniert', () => {
  const cfg = ladeConfig();
  assert.ok(/function merkeAltenUserData/.test(cfg), 'der alte Ordner wird gemerkt');
  assert.ok(/_alterUserData/.test(cfg), 'und in der Migration benutzt');
  const main = ladeMain();
  assert.ok(/merkeAltenUserData\(app\.getPath\('userData'\)\)/.test(main),
    'und VOR dem Umsetzen gesichert');
  // Reihenfolge: merken vor setPath.
  const merken = main.indexOf("merkeAltenUserData(app.getPath('userData'))");
  const setzen = main.indexOf("app.setPath('userData'");
  assert.ok(merken > 0 && setzen > merken, 'das Merken kommt zuerst');
});

// ---------- 13: die gespeicherten Profilnamen ----------

test('13: die vergebenen Profilnamen werden gespeichert', () => {
  const main = ladeMain();
  assert.ok(/migrateProfiles\(cfgMig/.test(main), 'die Migration bekommt die Config');
  assert.ok(/if \(geaendert\) saveConfig\(cfgMig\)/.test(main),
    'und die Config wird gespeichert');
  const cfg = ladeConfig();
  assert.ok(/return geaendert;/.test(cfg), 'die Migration meldet die Aenderung');
});

// ---------- 14: die Spielzeit meldet Fehler ----------

test('14: ein Fehler beim Speichern der Spielzeit wird gemeldet', () => {
  const lau = ladeLaunch();
  const fn = lau.slice(lau.indexOf('function recordPlaytime'), lau.indexOf('function recordPlaytime') + 4000);
  assert.ok(!/catch \(e\) \{\}/.test(fn), 'der Fehler wird nicht verschluckt');
  assert.ok(/err\.playtimeSaveFailed/.test(fn), 'und gemeldet');
  assert.ok(/logToRenderer/.test(fn), 'im Protokoll');
});

// ---------- 15: Export und Import ----------

test('15: Export und Import melden einen Fehler', () => {
  const acc = lies('js', 'accounts.js');
  const exp = acc.slice(acc.indexOf('btnExport'), acc.indexOf('btnImport'));
  assert.ok(/r && r\.ok/.test(exp), 'der Export prueft das Ergebnis');
  assert.ok(/acc\.exportFailed/.test(exp), 'und meldet einen Fehler');
  const imp = acc.slice(acc.indexOf('accImportFile.addEventListener'));
  assert.ok(/acc\.importFailed/.test(imp), 'der Import meldet einen Fehler');
  assert.ok(/showError/.test(imp), 'sichtbar');
});

// ---------- 16: der Login-Klick nach dem Stoppen ----------

test('16: nach dem Stoppen feuert kein Login-Klick mehr', () => {
  const lau = ladeLaunch();
  // Der Abbruch-Flag darf beim Beenden nicht zurueckgesetzt werden.
  assert.ok(!/l\.cancelled = false;/.test(lau),
    'der Abbruch-Flag bleibt gesetzt');
  assert.ok(/l\.cancelled = true;/.test(lau), 'und wird gesetzt');
  // Die Timer werden abgebrochen.
  assert.ok(/clearTimeout\(l\.clickTimer\)/.test(lau), 'der Login-Timer wird abgebrochen');
  assert.ok(/clearTimeout\(l\.blishTimer\)/.test(lau), 'der Blish-Timer auch');
});

// ---------- 17: die Eventdaten ----------

test('17: fehlende Eventdaten werden gemeldet', () => {
  const ev = lies('electron', 'evdaten.js');
  assert.ok(/function evDatenFehler/.test(ev), 'der Fehler wird gespeichert');
  assert.ok(/console\.error/.test(ev), 'und auf die Konsole geschrieben');
  const plan = lies('electron', 'evplan.js');
  assert.ok(/evDatenFehler\(\)/.test(plan), 'der Waelter fragt danach');
  assert.ok(/err\.evDaten/.test(plan), 'und meldet es im Protokoll');
});

// ---------- 18: die Navigationsbremse ----------

test('18: die Navigationsbremse gilt auch bei about:blank', () => {
  const web = lies('electron', 'webview.js');
  const fn = web.slice(web.indexOf('function gleicheDomain'));
  assert.ok(/if \(!a \|\| !b\) return false;/.test(fn),
    'ein leerer Host ist nicht "gleich"');
  assert.ok(/if \(!zielHost\) return;/.test(web),
    'about:blank merkt keine Domain');
});

// ---------- 19: der Reiterwechsel ----------

test('19: der Reiterwechsel holt den Plan nicht mehr jedes Mal neu', () => {
  const timer = lies('js', 'eventtimer.js');
  const start = timer.slice(timer.indexOf('function startEventTimer'));
  assert.ok(/ladeEventtimer\(false\)/.test(start.slice(0, 300)),
    'der Reiterwechsel nutzt den Cache');
});

// ---------- 20: Scrollposition und Fokus ----------

test('20: die Eventliste behaelt Scrollposition und Fokus', () => {
  const timer = lies('js', 'eventtimer.js');
  const fn = timer.slice(timer.indexOf('function zeichneEventliste'),
    timer.indexOf('function tickEventliste'));
  assert.ok(/scrollTop/.test(fn), 'die Scrollposition wird gesichert');
  assert.ok(/ziel\.scrollTop = scrollTop/.test(fn), 'und wiederhergestellt');
  assert.ok(/fokusKey/.test(fn), 'der Fokus wird gesichert');
});

// ---------- 21: der Speicher ----------

test('21: die Zaehler-Liste waechst nicht unbegrenzt', () => {
  const timer = lies('js', 'eventtimer.js');
  assert.ok(/_evCountElems\.clear\(\)/.test(timer),
    'die Map wird vor dem Neuaufbau geleert');
});

// ---------- 22: die fest verdrahteten Texte ----------

test('22: keine fest verdrahteten deutschen Texte mehr', () => {
  const app = lies('js', 'app.js') + lies('js', 'start.js');
  assert.ok(!/'âœ“ kopiert'/.test(app), 'der Kopiertext kommt aus der Sprachdatei');
  assert.ok(/t\('msg\.copied'\)/.test(app), 'und wird uebersetzt');
  const i18n = lies('js', 'i18n.js');
  assert.ok(/documentElement\.setAttribute\('lang'/.test(i18n),
    'die Sprache steht im HTML-Dokument');
  const html = lies('index.html');
  assert.ok(/data-i18n-title="ev\.refreshTitle"/.test(html), 'der Tooltip ist uebersetzt');
  assert.ok(/data-i18n-title="acc\.autoTitle"/.test(html), 'und der andere auch');
  assert.ok(/data-i18n="set\.apiKeyLabel"/.test(html), 'und die Beschriftung');
  assert.ok(de['msg.copied'] && en['msg.copied'], 'mit Texten');
});

// ---------- 23: die Tastenkuerzel ----------

test('23: die Tastenkuerzel nutzen die angezeigte Reihenfolge', () => {
  const kurz = lies('js', 'shortcuts.js');
  assert.ok(!/const TAB_REIHE/.test(kurz),
    'die Reiterliste steht nicht mehr als Kopie im Code');
  assert.ok(/function tabReihe/.test(kurz), 'sie kommt aus dem DOM');
  assert.ok(/filtereKonten\(\)/.test(kurz),
    'Strg+1 nutzt die angezeigte Reihenfolge');
  // Und Alt+0 ist der zehnte Reiter.
  assert.ok(/\^\[0-9\]\$/.test(kurz), 'Alt+0 ist der zehnte Reiter');
});

// ---------- 24: der Dateivergleich ----------

test('24: der Dateivergleich blockiert den Hauptprozess nicht', () => {
  const cfg = ladeConfig();
  assert.ok(/async function dateiFingerabdruck/.test(cfg),
    'der Fingerabdruck ist asynchron');
  assert.ok(/createReadStream/.test(cfg), 'und liest streamend');
  assert.ok(!/fs\.readSync\(fd, puffer/.test(cfg),
    'nicht mehr blockierend');
  assert.ok(/await dateiFingerabdruck\(src\)/.test(cfg),
    'und wird awaited');
});
