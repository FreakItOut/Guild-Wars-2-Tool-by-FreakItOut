// ============================================================
// Tests fuer die vierte Verbesserungsrunde
// ============================================================
//  1  Der Assistent richtet das richtige Konto ein
//  2  Der Assistent prueft auf Duplikate
//  3  Das Tray fragt die Prozessliste nur einmal ab
//  4  "Statistik zuruecksetzen" laesst den Dialog offen
//  5  ESC fragt nach, und der Fokus bleibt im Dialog
//  6  "Spaeter" speichert nicht
//  7  Ein abgebrochener Assistent hinterlaesst eine Markierung
//  8  Der Assistent prueft den Pfad und listet die Fundorte
//  9  Das Kontextmenue kommt nur einmal
// 10  Die Karte zeigt, ob ein Profil existiert
// 11  Die Karte zeigt die letzte Anmeldung
// 12  "Bereit" heisst nicht "kann starten"
// 13  Die Eventliste wird nicht jede Sekunde neu gebaut
// 14  Ordner und Protokolldatei lassen sich oeffnen
// 15  Das Blish-Profil laesst sich zuruecksetzen
// 17  Der Export enthaelt die Historie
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

// ---------- 1: der Assistent richtet das richtige Konto ein ----------

test('1: der Assistent richtet nicht das erste Konto ein', () => {
  const setup = lies('js', 'setup.js');
  // Der Rueckfall auf das erste Konto gilt nur bei genau einem Konto.
  assert.ok(/konten\.length === 1 \? konten\[0\] : null/.test(setup),
    'der Rueckfall ist auf ein Konto beschraenkt');
  // Und das Arbeitskonto wird beim Einmessen benutzt.
  const calib = setup.slice(setup.indexOf('async function setupEinmessen'));
  assert.ok(/setupArbeitsKonto\(\)/.test(calib.slice(0, 3000)),
    'das Einmessen benutzt das Arbeitskonto');
  assert.ok(!/accounts\) \|\| \[\]\)\[0\]/.test(calib.slice(0, 3000)),
    'nicht mehr das erste Konto der Liste');
});

// ---------- 2: die Duplikatpruefung ----------

test('2: der Assistent fragt bei Duplikaten nach', () => {
  const setup = lies('js', 'setup.js');
  const speichern = setup.slice(setup.indexOf('async function setupSpeichern'));
  assert.ok(/doppelte/.test(speichern), 'es wird nach Duplikaten gesucht');
  assert.ok(/duplicateConfirm/.test(speichern), 'und nachgefragt');
});

// ---------- 3: das Tray ----------

test('3: das Tray fragt die Prozessliste nur einmal ab', () => {
  const tray = lies('electron', 'tray.js');
  assert.ok(/frischeGw2Pids/.test(tray), 'die Liste wird geholt');
  assert.ok(/_statusCache/.test(tray), 'und zwischengespeichert');
  // Die Konten werden aus dem Cache gelesen - nicht pro Konto
  // nachgefragt.
  const konten = tray.slice(tray.indexOf('function trayKonten'));
  assert.ok(!konten.includes('gw2Status()'),
    'trayKonten startet keinen eigenen Prozess');
  assert.ok(/new Set\(_statusCache\.pids\)/.test(konten),
    'es benutzt den Cache');
});

// ---------- 4: der Knopf "Statistik zuruecksetzen" ----------

test('4: das Zuruecksetzen laesst den Dialog offen', () => {
  const acc = lies('js', 'accounts.js');
  const block = acc.slice(acc.indexOf('btnAccResetStats.addEventListener'));
  assert.ok(!/modalSchliessen/.test(block.slice(0, 600)),
    'der Dialog wird nicht mehr geschlossen');
});

// ---------- 5: ESC und Fokusfang ----------

test('5: ESC fragt nach und der Fokus bleibt im Dialog', () => {
  const core = ladeCore();
  assert.ok(/function modalGeaendert/.test(core), 'die Aenderung wird erkannt');
  assert.ok(/msg\.discardChanges/.test(core), 'und nachgefragt');
  // Der Fokusfang: Tab am letzten Feld geht zum ersten zurueck.
  assert.ok(/e\.key !== 'Tab'/.test(core), 'Tab wird abgefangen');
  assert.ok(/letzte\.focus\(\)/.test(core) && /erst\.focus\(\)/.test(core),
    'der Fokus bleibt im Dialog');
});

// ---------- 6: "Spaeter" speichert nicht ----------

test('6: "Spaeter" im Assistenten speichert nicht', () => {
  const setup = lies('js', 'setup.js');
  // Nur der Block des Knopfes selbst - weiter unten steht der Knopf
  // "Schliessen", der speichern soll.
  const start = setup.indexOf("el('setupCancel')");
  const block = setup.slice(start, setup.indexOf("el('setupStart')", start));
  assert.ok(!/setupFertig\(\)/.test(block),
    'der Knopf ruft setupFertig nicht mehr auf');
  assert.ok(/modalSchliessen/.test(block),
    'er schliesst nur den Dialog');
});

// ---------- 7: das halbfertige Konto ----------

test('7: ein abgebrochener Assistent hinterlaesst eine Markierung', () => {
  const setup = lies('js', 'setup.js');
  assert.ok(/setupOffen: !fertig/.test(setup),
    'das Konto wird als unvollstaendig markiert');
  const core = ladeCore();
  assert.ok(/status\.setupOpen/.test(core), 'die Karte zeigt den Hinweis');
  // Und der Hauptprozess muss das Feld annehmen.
  assert.ok(/'setupOffen'/.test(ladeIpc()),
    'der Hauptprozess nimmt das Feld an');
});

// ---------- 8: der Pfad und die Fundorte ----------

test('8: der Assistent prueft den Pfad und listet die Fundorte', () => {
  const setup = lies('js', 'setup.js');
  assert.ok(/function setupPfadOk/.test(setup), 'der Pfad wird geprueft');
  assert.ok(/fileExists/.test(setup), 'auch, ob es die Datei gibt');
  assert.ok(/function setupFundorteFuellen/.test(setup), 'die Fundorte werden gelistet');
  const html = lies('index.html');
  assert.ok(/id="setupExeListe"/.test(html), 'die Liste gibt es');
});

// ---------- 9: das Kontextmenue ----------

test('9: das Kontextmenue kommt nur einmal', () => {
  const main = ladeMain();
  const anzahl = (main.match(/context-menu/g) || []).length;
  assert.ok(anzahl <= 2, 'es gibt hoechstens eine Registrierung: ' + anzahl);
  // Der Handler in createWindow ist weg.
  assert.ok(!/mainWindow\.webContents\.on\('context-menu'/.test(main),
    'der zweite Handler im Hauptfenster ist entfernt');
  // Und die Webviews bekommen kein Menue.
  assert.ok(/getType\(\) === 'webview'\) return;/.test(main),
    'die Webviews bekommen kein Kontextmenue');
});

// ---------- 10, 11, 12: die Konto-Karte ----------

test('10: die Karte zeigt die Profilgroesse', () => {
  const core = ladeCore();
  assert.ok(/acc\.profileSize/.test(core), 'die Groesse wird angezeigt');
  // Der Hauptprozess merkt sie sich.
  assert.ok(/profileSize: cp\.size/.test(ladeLaunch()),
    'der Hauptprozess speichert die Groesse');
});

test('11: die Karte zeigt die letzte Anmeldung', () => {
  const core = ladeCore();
  assert.ok(/acc\.lastLogin/.test(core), 'die Anmeldung wird angezeigt');
  // Und der Hauptprozess merkt sie sich - erst nach erfolgreicher
  // Anmeldung, nicht beim Start.
  const lau = ladeLaunch();
  assert.ok(/lastLogin: nowIso\(\)/.test(lau), 'der Zeitpunkt wird gespeichert');
});

test('12: "Bereit" heisst nicht "kann starten"', () => {
  const core = ladeCore();
  assert.ok(/status\.neverPlayed/.test(core), 'ein nie gespieltes Konto');
  assert.ok(/status\.noProfile/.test(core), 'ein Konto ohne Profil');
  assert.ok(/status\.setupOpen/.test(core), 'ein unfertig eingerichtetes Konto');
  // Und der Badge bekommt das Konto, um es unterscheiden zu koennen.
  assert.ok(/function statusBadge\(state, acc\)/.test(core),
    'der Badge bekommt das Konto');
});

// ---------- 13: die Eventliste ----------

test('13: die Eventliste wird nicht jede Sekunde neu gebaut', () => {
  const et = lies('js', 'eventtimer.js');
  // Die Reset-Box nur bei Aenderung.
  assert.ok(/dataset\.html === html/.test(et), 'die Reset-Box wird nur bei Aenderung gebaut');
  // Die Zaehler-Elemente werden gemerkt.
  assert.ok(/_evCountElems/.test(et), 'die Zaehler werden gemerkt');
  // Der Titel nur bei Aenderung.
  const br = lies('js', 'browsers.js');
  assert.ok(/document\.title !== titel/.test(br), 'der Titel wird nur bei Aenderung gesetzt');
});

// ---------- 14: Ordner und Datei oeffnen ----------

test('14: Ordner und Protokolldatei lassen sich oeffnen', () => {
  const html = lies('index.html');
  for (const id of ['btnOpenProfileDir', 'btnOpenLocalDir', 'btnOpenLog']) {
    assert.ok(html.includes('id="' + id + '"'), 'der Knopf fehlt: ' + id);
  }
  const st = ladeSettings();
  assert.ok(/openPath/.test(st), 'der Ordner wird geoeffnet');
  assert.ok(/showInFolder/.test(st), 'die Datei wird im Explorer markiert');
  assert.ok(/logFile\(\)/.test(st), 'der Pfad der Protokolldatei wird geholt');
  // Und der Hauptprozess kennt die Datei.
  assert.ok(/log:file/.test(ladeIpc()), 'der Handler gibt es');
});

// ---------- 15: das Blish-Profil zuruecksetzen ----------

test('15: das Blish-Profil laesst sich zuruecksetzen', () => {
  const ipc = ladeIpc();
  // Die Umsetzung liegt seit der Aufteilung in electron/blish.js.
  const blish = lies('electron', 'blish.js');
  assert.ok(/blish:restoreProfile/.test(ipc), 'der Handler gibt es');
  assert.ok(/blish-hud\.xml/.test(ipc + blish), 'er nutzt die Sicherung');
  assert.ok(/Blish HUD\.xml/.test(ipc + blish), 'und stellt sie wieder her');
  const html = lies('index.html');
  assert.ok(/id="btnBlishRestore"/.test(html), 'der Knopf gibt es');
});

// ---------- 17: der Export mit Historie ----------

test('17: der Export enthaelt die Historie', () => {
  const main = ladeMain() + ladeIpc();
  const m = /acc:export[\s\S]{0,2000}?accounts/.exec(main);
  assert.ok(m, 'der Export gibt es');
  const block = main.slice(main.indexOf("ipcMain.handle('acc:export'"));
  for (const feld of ['playMinutes', 'playHistory', 'lastSession', 'lastPlayed', 'lastLogin']) {
    assert.ok(block.includes(feld + ':'), 'im Export fehlt: ' + feld);
  }
  // Der Import nimmt sie wieder an.
  const imp = main.slice(main.indexOf("ipcMain.handle('acc:import'"));
  for (const feld of ['playMinutes', 'playHistory', 'lastSession']) {
    assert.ok(imp.includes(feld + ':'), 'im Import fehlt: ' + feld);
  }
  // Und der Hinweis auf die Profile fehlt nicht.
  assert.ok(/hinweis/.test(block), 'der Hinweis auf die Profile fehlt nicht');
});

// ---------- die Texte ----------

test('die neuen Texte gibt es in beiden Sprachen', () => {
  const keys = [
    'msg.discardChanges', 'setup.laterSaved', 'status.setupOpen',
    'status.neverPlayed', 'status.noProfile', 'acc.lastLogin',
    'setup.exeMissing', 'setup.exeNotExe', 'setup.exeNotFound', 'setup.foundList',
    'set.openFolder', 'set.openFile', 'set.openFailed', 'set.logFile', 'set.logFileHint',
    'set.blishRestore', 'set.blishRestoreConfirm', 'set.blishRestoreDone', 'set.blishRestoreFailed',
  ];
  for (const k of keys) {
    assert.ok(de[k], 'DE fehlt: ' + k);
    assert.ok(en[k], 'EN fehlt: ' + k);
  }
});
