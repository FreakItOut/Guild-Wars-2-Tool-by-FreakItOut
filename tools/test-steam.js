// ============================================================
// Tests fuer den Start ueber Steam
// ============================================================
// Die letzten Fehler lagen alle in diesem Weg: EACCES beim Start,
// falsche PID, blinde Wartezeit. Deshalb sind die Teile hier als
// reine Funktionen testbar - ohne echtes Steam und ohne GW2.
const test = require('node:test');
const assert = require('node:assert');
const steam = require('../electron/launch/steam');

// ---------- PID-Diff ----------

test('neuePid findet die neue PID', () => {
  assert.strictEqual(steam.neuePid([], [111]), 111);
  assert.strictEqual(steam.neuePid([111], [111, 222]), 222);
  assert.strictEqual(steam.neuePid([111, 222], [111, 222]), 0);
  // Die Reihenfolge in der Prozessliste ist nicht garantiert.
  assert.strictEqual(steam.neuePid([222], [111, 222]), 111);
  // Unsinn wird ignoriert.
  assert.strictEqual(steam.neuePid(null, null), 0);
  assert.strictEqual(steam.neuePid([0, ''], [0, 5]), 5);
});

// ---------- Quoting ----------

test('quoteArg schuetzt Leerzeichen und cmd-Metazeichen', () => {
  assert.strictEqual(steam.quoteArg('abc'), 'abc');
  assert.strictEqual(steam.quoteArg('-fps'), '-fps');
  assert.strictEqual(steam.quoteArg('a b'), '"a b"');
  assert.strictEqual(steam.quoteArg('a&b'), '"a&b"');
  assert.strictEqual(steam.quoteArg('a|b'), '"a|b"');
  assert.strictEqual(steam.quoteArg(''), '""');
  // Eingebettete Quotes werden verdoppelt (cmd-Regel).
  assert.strictEqual(steam.quoteArg('a"b'), '"a""b"');
});

test('steamStartBefehl quotet Exe, App-ID und Argumente', () => {
  const cmd = steam.steamStartBefehl('C:\\Program Files (x86)\\Steam\\steam.exe', '1284210',
    ['-windowed', '-fps', '60', '-a b']);
  assert.ok(cmd.startsWith('cmd /c start "" "C:\\Program Files (x86)\\Steam\\steam.exe" -applaunch 1284210'),
    cmd);
  assert.ok(cmd.includes('"-a b"'), 'Argument mit Leerzeichen wird gequotet: ' + cmd);
  assert.ok(cmd.includes('-windowed'), 'einfache Argumente bleiben: ' + cmd);
});

// ---------- Warten mit Mocks ----------

test('warteAufSteam merkt, wenn Steam sofort laeuft', async () => {
  let aufrufe = 0;
  const r = await steam.warteAufSteam(() => { aufrufe++; return true; },
    { maxMs: 50, schrittMs: 10 });
  assert.strictEqual(r, true);
  assert.strictEqual(aufrufe, 1);
});

test('warteAufSteam wartet, bis Steam da ist', async () => {
  let n = 0;
  const r = await steam.warteAufSteam(() => { n++; return n >= 3; },
    { maxMs: 200, schrittMs: 5 });
  assert.strictEqual(r, true);
  assert.ok(n >= 3, 'mehrfach geprueft: ' + n);
});

test('warteAufSteam gibt nach der Frist auf', async () => {
  const r = await steam.warteAufSteam(() => false, { maxMs: 30, schrittMs: 5 });
  assert.strictEqual(r, false);
});

test('warteAufSteam verschluckt Fehler der Pruefung', async () => {
  const r = await steam.warteAufSteam(() => { throw new Error('weg'); },
    { maxMs: 20, schrittMs: 5 });
  assert.strictEqual(r, false);
});

test('warteAufGw2Pid liefert die neue PID', async () => {
  let n = 0;
  const status = async () => {
    n++;
    return { pids: n < 2 ? [100] : [100, 200] };
  };
  const pid = await steam.warteAufGw2Pid(status, [100], { maxMs: 200, schrittMs: 5 });
  assert.strictEqual(pid, 200);
});

test('warteAufGw2Pid ignoriert fremde PIDs', async () => {
  // Es laeuft nur die alte Instanz - keine neue PID.
  const pid = await steam.warteAufGw2Pid(async () => ({ pids: [100] }), [100],
    { maxMs: 30, schrittMs: 5 });
  assert.strictEqual(pid, 0);
});

// ---------- der komplette Steam-Weg ----------

function sammler() {
  const texte = [];
  const befehle = [];
  return {
    texte,
    befehle,
    meldung: (t) => texte.push(t),
    oeffnen: (befehl) => befehle.push(befehl),
  };
}

test('starteGw2UeberSteam ohne Steam-Pfad wirft', async () => {
  await assert.rejects(
    () => steam.starteGw2UeberSteam({ steamExe: '', istLaufend: async () => true }),
    /Steam not found/);
});

test('starteGw2UeberSteam nutzt eine bereits laufende Instanz', async () => {
  const s = sammler();
  let phase = 0;
  const r = await steam.starteGw2UeberSteam({
    steamExe: 'C:\\Steam\\steam.exe',
    appId: '1284210',
    args: ['-windowed'],
    istLaufend: async () => true,
    gw2Status: async () => { phase++; return { pids: phase < 2 ? [10] : [10, 20] }; },
    oeffnen: s.oeffnen,
    meldung: s.meldung,
    schrittMs: 5,
    steamMaxMs: 50,
    gw2MaxMs: 300,
  });
  assert.strictEqual(r.pid, 20);
  // Steam wird nicht gestartet - nur GW2.
  assert.strictEqual(s.befehle.length, 1, 'nur der GW2-Start: ' + s.befehle.join(' | '));
  assert.ok(s.befehle[0].includes('-applaunch 1284210'), s.befehle[0]);
  assert.strictEqual(s.texte.length, 0, 'keine "Steam wird gestartet"-Meldung');
});

test('starteGw2UeberSteam startet Steam und meldet es', async () => {
  const s = sammler();
  let steamDa = false;
  let phase = 0;
  const r = await steam.starteGw2UeberSteam({
    steamExe: 'C:\\Steam\\steam.exe',
    appId: '1284210',
    args: [],
    istLaufend: async () => { const v = steamDa; steamDa = true; return v; },
    gw2Status: async () => { phase++; return { pids: phase < 2 ? [] : [77] }; },
    oeffnen: s.oeffnen,
    meldung: s.meldung,
    textStarting: 'Steam startet',
    schrittMs: 5,
    steamMaxMs: 200,
    gw2MaxMs: 300,
  });
  assert.strictEqual(r.pid, 77);
  assert.deepStrictEqual(s.texte, ['Steam startet']);
  assert.strictEqual(s.befehle.length, 2, 'Steam-Start und GW2-Start');
});

test('starteGw2UeberSteam wirft, wenn Steam nicht startet', async () => {
  const s = sammler();
  await assert.rejects(
    () => steam.starteGw2UeberSteam({
      steamExe: 'C:\\Steam\\steam.exe',
      istLaufend: async () => false,
      gw2Status: async () => ({ pids: [] }),
      oeffnen: s.oeffnen,
      textNotRunning: 'Steam kam nicht',
      schrittMs: 5,
      steamMaxMs: 20,
    }),
    /Steam kam nicht/);
  assert.strictEqual(s.befehle.length, 1, 'nur der Steam-Start');
});

test('starteGw2UeberSteam wirft, wenn GW2 nicht erscheint', async () => {
  const s = sammler();
  await assert.rejects(
    () => steam.starteGw2UeberSteam({
      steamExe: 'C:\\Steam\\steam.exe',
      istLaufend: async () => true,
      gw2Status: async () => ({ pids: [1] }),
      oeffnen: s.oeffnen,
      textGw2: 'GW2 kam nicht',
      schrittMs: 5,
      gw2MaxMs: 20,
    }),
    /GW2 kam nicht/);
});

// ---------- das Sitzungsende ----------
//
// Der wichtigste Punkt: Eine ueber Steam gestartete Sitzung hat keinen
// echten ChildProcess. Ohne gemeinsamen Beenden-Weg wurde das Profil
// nie gesichert - das Konto musste sich neu anmelden.

test('die Steam-Sitzung laeuft durch denselben Beenden-Weg', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const lau = fs.readFileSync(path.join(__dirname, '..', 'electron', 'launch', 'start.js'), 'utf8');
  const start = lau.indexOf('async function beendeSitzung');
  assert.ok(start > 0, 'es gibt eine gemeinsame Beenden-Funktion');
  const fn = lau.slice(start, lau.indexOf("gw2.on('error'", start));
  assert.ok(fn.indexOf('speichereProfil') > 0, 'das Profil wird gesichert');
  assert.ok(fn.indexOf('beendeBlishHUD') > 0, 'Blish wird beendet');
  assert.ok(fn.indexOf('finishSession') > 0, 'die Sitzung wird ausgewertet');
  // Beide Wege rufen sie auf: der echte Exit und das Steam-Polling.
  assert.match(lau, /gw2\.on\('exit'[^\n]*beendeSitzung/);
  assert.match(lau, /if \(!gw2proc\.lebt\(gw2\.pid\)\)[\s\S]{0,160}beendeSitzung/);
  // Und sie laeuft nur einmal.
  assert.match(fn, /sitzungBeendet/);
});

test('das Steam-Objekt verhaelt sich wie ein laufender Prozess', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const lau = fs.readFileSync(path.join(__dirname, '..', 'electron', 'launch', 'start.js'), 'utf8');
  const zeile = lau.split(/\r?\n/).find(z => z.includes('gw2 = { pid: r.pid'));
  assert.ok(zeile, 'das Steam-Prozessobjekt existiert');
  // Wichtig: main.js erkennt "laeuft noch" an exitCode/signalCode.
  assert.match(zeile, /exitCode:\s*null/);
  assert.match(zeile, /signalCode:\s*null/);
  assert.match(zeile, /killed:\s*false/);
});
