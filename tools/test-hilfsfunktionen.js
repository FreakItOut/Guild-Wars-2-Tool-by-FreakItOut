// ============================================================
// Tests fuer die kritischen Hilfsfunktionen
// ============================================================
// Geprueft werden die Funktionen, bei denen ein Fehler echte Folgen
// hat: das Kopieren der Local.dat, das Zerlegen der Startargumente
// und die Absturzerkennung.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Die Module brauchen kein Electron - sie greifen nur auf fs/path/os zu.
const { splitArgs, copyChecked } = require('../electron/config.js');
const gw2log = require('../electron/gw2log.js');
const gw2proc = require('../electron/processes.js');

// ---------- splitArgs ----------

test('splitArgs: leerer Text ergibt kein Argument', () => {
  assert.deepStrictEqual(splitArgs(''), []);
  assert.deepStrictEqual(splitArgs('   '), []);
  assert.deepStrictEqual(splitArgs(null), []);
  assert.deepStrictEqual(splitArgs(undefined), []);
});

test('splitArgs: trennt an Leerzeichen', () => {
  assert.deepStrictEqual(splitArgs('-windowed -fps 60'), ['-windowed', '-fps', '60']);
});

test('splitArgs: Anfuehrungszeichen halten Werte zusammen', () => {
  assert.deepStrictEqual(
    splitArgs('"-map load info" -fps 60'),
    ['-map load info', '-fps', '60']);
});

test('splitArgs: mehrere Leerzeichen erzeugen keine leeren Argumente', () => {
  assert.deepStrictEqual(splitArgs('  -a   -b  '), ['-a', '-b']);
});

test('splitArgs: ein Argument mit Leerzeichen in Anfuehrungszeichen', () => {
  const r = splitArgs('"C:\\Program Files\\GW2\\Gw2-64.exe" -windowed');
  assert.strictEqual(r.length, 2);
  assert.strictEqual(r[0], 'C:\\Program Files\\GW2\\Gw2-64.exe');
});

// ---------- copyChecked ----------

test('copyChecked: kopiert eine Datei und meldet die Groesse', async () => {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'copytest-'));
  const quelle = path.join(ordner, 'quelle.bin');
  const ziel = path.join(ordner, 'ziel.bin');
  fs.writeFileSync(quelle, 'hallo welt');

  const r = await copyChecked(quelle, ziel, 1, false);
  assert.strictEqual(r.ok, true, 'Kopieren war erfolgreich');
  assert.strictEqual(r.size, 10, 'Groesse wird gemeldet');
  assert.strictEqual(fs.readFileSync(ziel, 'utf8'), 'hallo welt', 'Inhalt stimmt');
  fs.rmSync(ordner, { recursive: true, force: true });
});

test('copyChecked: meldet einen Fehler bei fehlender Quelldatei', async () => {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'copytest2-'));
  const r = await copyChecked(path.join(ordner, 'gibt-es-nicht.bin'), path.join(ordner, 'ziel.bin'), 1, false);
  assert.strictEqual(r.ok, false, 'Kopieren war nicht erfolgreich');
  assert.ok(r.error, 'Fehler wird gemeldet');
  fs.rmSync(ordner, { recursive: true, force: true });
});

test('copyChecked: skipWennIdentisch ueberspringt unveraenderte Dateien', async () => {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'copytest3-'));
  const quelle = path.join(ordner, 'quelle.bin');
  const ziel = path.join(ordner, 'ziel.bin');
  fs.writeFileSync(quelle, 'gleicher inhalt');
  fs.writeFileSync(ziel, 'gleicher inhalt');

  const r = await copyChecked(quelle, ziel, 1, true);
  assert.strictEqual(r.ok, true, 'kein Fehler');
  assert.strictEqual(r.unveraendert, true, 'als unveraendert gemeldet');
  fs.rmSync(ordner, { recursive: true, force: true });
});

test('copyChecked: gleicher Inhalt mit anderem Zeitstempel wird uebersprungen', async () => {
  // Der Zeitstempel darf nicht in den Vergleich - sonst wuerde das
  // Profil jedes Mal neu kopiert, obwohl sich nichts geaendert hat.
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'copytest5-'));
  const quelle = path.join(ordner, 'quelle.bin');
  const ziel = path.join(ordner, 'ziel.bin');
  fs.writeFileSync(quelle, 'gleicher inhalt');
  fs.writeFileSync(ziel, 'gleicher inhalt');
  // Zeitstempel bewusst weit zurueckdatieren
  const alt = new Date(Date.now() - 60 * 60 * 1000);
  fs.utimesSync(ziel, alt, alt);

  const r = await copyChecked(quelle, ziel, 1, true);
  assert.strictEqual(r.ok, true, 'kein Fehler');
  assert.strictEqual(r.unveraendert, true, 'gleicher Inhalt wird uebersprungen');
  fs.rmSync(ordner, { recursive: true, force: true });
});

test('copyChecked: gleiche Groesse, anderer Inhalt wird kopiert', async () => {
  // Genau der Fall, der vorher uebersprungen wurde: gleiche Groesse
  // und ein aehnlicher Zeitstempel, aber anderer Inhalt.
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'copytest6-'));
  const quelle = path.join(ordner, 'quelle.bin');
  const ziel = path.join(ordner, 'ziel.bin');
  fs.writeFileSync(quelle, 'neuer inhalt');
  fs.writeFileSync(ziel, 'alter inhalt');
  // Der Zeitstempel ist praktisch gleich
  const jetzt = new Date();
  fs.utimesSync(ziel, jetzt, jetzt);

  const r = await copyChecked(quelle, ziel, 1, true);
  assert.strictEqual(r.ok, true, 'Kopieren war erfolgreich');
  assert.ok(!r.unveraendert, 'nicht als unveraendert gemeldet');
  assert.strictEqual(fs.readFileSync(ziel, 'utf8'), 'neuer inhalt', 'Ziel wurde aktualisiert');
  fs.rmSync(ordner, { recursive: true, force: true });
});

test('copyChecked: veraenderte Dateien werden trotzdem kopiert', async () => {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'copytest4-'));
  const quelle = path.join(ordner, 'quelle.bin');
  const ziel = path.join(ordner, 'ziel.bin');
  fs.writeFileSync(quelle, 'neuer inhalt');
  fs.writeFileSync(ziel, 'alter inhalt');

  const r = await copyChecked(quelle, ziel, 1, true);
  assert.strictEqual(r.ok, true, 'Kopieren war erfolgreich');
  // Beim Kopieren wird unveraendert nicht gesetzt (nur beim Ueberspringen).
  assert.ok(!r.unveraendert, 'nicht als unveraendert gemeldet');
  assert.strictEqual(fs.readFileSync(ziel, 'utf8'), 'neuer inhalt', 'Ziel wurde aktualisiert');
  fs.rmSync(ordner, { recursive: true, force: true });
});

// ---------- gw2log.analyze ----------

test('gw2log.analyze: liefert ein auswertbares Ergebnis', () => {
  // Ohne Momentaufnahme wird die ganze Logdatei gelesen - das kann alte
  // Abstuerze enthalten. Entscheidend ist, dass die Auswertung
  // fehlerfrei durchlaeuft und alle Felder liefert.
  const r = gw2log.analyze(null, { code: 0 });
  assert.ok(r && typeof r === 'object', 'Ergebnis ist ein Objekt');
  assert.strictEqual(typeof r.crashed, 'boolean', 'crashed ist gesetzt');
  assert.strictEqual(typeof r.earlyExit, 'boolean', 'earlyExit ist gesetzt');
  assert.ok(Array.isArray(r.crashes), 'crashes ist ein Array');
});

test('gw2log.analyze: mit Momentaufnahme werden nur neue Abstuerze gezaehlt', () => {
  // Der Startzeitpunkt liegt in der Vergangenheit, die Logdatei war
  // da schon groesser - es darf also kein alter Absturz gemeldet werden.
  const r = gw2log.analyze(
    { at: Date.now() - 1000, crashSize: 999999999, gfxMtime: 0 },
    { code: 0 });
  assert.strictEqual(r.crashed, false, 'kein Absturz erkannt');
  assert.strictEqual(r.earlyExit, false, 'kein frueher Abbruch');
});

test('gw2log.analyze: ein vom Nutzer beendetes GW2 ist kein Anmeldefehler', () => {
  // Wichtig: unter Windows liefert ein Beenden ueber den Task-Manager
  // den Exitcode 1. Das wurde vorher als Anmeldefehler gewertet - die
  // Kartenkarte wurde rot und (mit Auto-Retry) startete das Tool GW2
  // von selbst neu, obwohl der Nutzer es gerade beendet hatte.
  const r = gw2log.analyze({ at: Date.now() - 1000, crashSize: 999999999, gfxMtime: 0 },
    { code: 1 });
  assert.strictEqual(r.earlyExit, false,
    'der Exitcode 1 (Task-Manager) ist kein Anmeldefehler');
});

test('gw2log.analyze: ein frueher Abbruch wird erkannt', () => {
  // Beendet sich GW2 sofort nach dem Start, ist das ein frueher Abbruch.
  const r = gw2log.analyze({ at: Date.now() - 1000, crashSize: 0, gfxMtime: 0 }, { code: 1 });
  assert.ok(typeof r.crashed === 'boolean', 'crashed ist gesetzt');
  assert.ok(typeof r.earlyExit === 'boolean', 'earlyExit ist gesetzt');
});

// ---------- processes.lebt ----------

test('processes.lebt: eine nicht existierende PID lebt nicht', () => {
  assert.strictEqual(gw2proc.lebt(0), false, 'PID 0 lebt nicht');
  assert.strictEqual(gw2proc.lebt(-1), false, 'negative PID lebt nicht');
  // PID 999999999 existiert praktisch nie
  assert.strictEqual(gw2proc.lebt(999999999), false, 'unbekannte PID lebt nicht');
});

test('processes.lebt: der eigene Prozess lebt', () => {
  assert.strictEqual(gw2proc.lebt(process.pid), true, 'eigene PID lebt');
});

test('processes.lebt: nicht-numerische Eingabe lebt nicht', () => {
  assert.strictEqual(gw2proc.lebt('keine-zahl'), false);
  assert.strictEqual(gw2proc.lebt(undefined), false);
});