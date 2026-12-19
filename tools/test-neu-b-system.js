// ============================================================
// Ausbau 1.3: System (Autostart, CLI, Jump List, Hotkeys)
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const system = require('../electron/system.js');

test('neu-b-system: Autostart-Optionen mit portabler EXE', () => {
  const o = system.autostartOptionen(
    { autostart: true, startMinimized: true },
    { PORTABLE_EXECUTABLE_FILE: 'C:\\Tools\\gw2-tool.exe' },
    'C:\\Temp\\app.exe',
  );
  assert.strictEqual(o.openAtLogin, true);
  assert.strictEqual(o.path, 'C:\\Tools\\gw2-tool.exe');
  assert.deepStrictEqual(o.args, ['--minimiert']);

  const ohne = system.autostartOptionen({ autostart: false, startMinimized: false }, {}, 'C:\\App\\app.exe');
  assert.strictEqual(ohne.openAtLogin, false);
  assert.strictEqual(ohne.path, 'C:\\App\\app.exe');
  assert.deepStrictEqual(ohne.args, []);
});

test('neu-b-system: setzeAutostart nutzt app.setLoginItemSettings', () => {
  const aufrufe = [];
  const app = { setLoginItemSettings: (o) => aufrufe.push(o) };
  const r = system.setzeAutostart(
    { autostart: true, startMinimized: true },
    { app, plattform: 'win32', env: { PORTABLE_EXECUTABLE_FILE: 'C:\\Port\\tool.exe' }, execPath: 'C:\\x.exe' },
  );
  assert.strictEqual(r.ok, true);
  assert.strictEqual(aufrufe.length, 1);
  assert.deepStrictEqual(aufrufe[0], { openAtLogin: true, path: 'C:\\Port\\tool.exe', args: ['--minimiert'] });
});

test('neu-b-system: parseStartKonto erkennt beide Schreibweisen', () => {
  assert.strictEqual(system.parseStartKonto(['app.exe', '--start-konto', 'Mein Konto']), 'Mein Konto');
  assert.strictEqual(system.parseStartKonto(['app.exe', '--start-konto=Konto2']), 'Konto2');
  assert.strictEqual(system.parseStartKonto(['app.exe', '--start-konto', '"Konto 3"']), 'Konto 3');
  assert.strictEqual(system.parseStartKonto(['app.exe']), '');
  assert.strictEqual(system.parseStartKonto(['app.exe', '--start-konto']), '');
});

test('neu-b-system: minimiertStarten beruecksichtigt Argument und Config', () => {
  assert.strictEqual(system.minimiertStarten(['app.exe', '--minimiert'], { startMinimized: false }), true);
  assert.strictEqual(system.minimiertStarten(['app.exe'], { startMinimized: true }), true);
  assert.strictEqual(system.minimiertStarten(['app.exe'], { startMinimized: false }), false);
});

test('neu-b-system: findeKonto nach ID und Name, Papierkorb ignoriert', () => {
  const cfg = { accounts: [
    { id: 'a1', name: 'Alpha' },
    { id: 'a2', name: 'Beta', deletedAt: '2026-01-01' },
  ] };
  assert.strictEqual(system.findeKonto(cfg, 'a1').name, 'Alpha');
  assert.strictEqual(system.findeKonto(cfg, 'alpha').id, 'a1');
  assert.strictEqual(system.findeKonto(cfg, 'Beta'), null);
  assert.strictEqual(system.findeKonto(cfg, 'gibt-es-nicht'), null);
});

test('neu-b-system: Jump-List-Aufgaben', () => {
  const eintraege = system.jumpListEintraege([
    { id: '1', name: 'Alpha' },
    { id: '2', name: 'Beta' },
    { id: '3', name: 'Geloescht', deletedAt: 'x' },
  ], 'C:\\Tool\\tool.exe');
  assert.strictEqual(eintraege.length, 2);
  assert.strictEqual(eintraege[0].title, 'Alpha');
  assert.strictEqual(eintraege[0].program, 'C:\\Tool\\tool.exe');
  assert.strictEqual(eintraege[0].args, '--start-konto "Alpha"');
  assert.strictEqual(eintraege[1].title, 'Beta');
});

test('neu-b-system: aktualisiereJumpList meldet an Electron', () => {
  const aufrufe = [];
  const app = { setJumpList: (x) => aufrufe.push(x) };
  const r = system.aktualisiereJumpList(
    { accounts: [{ id: '1', name: 'Alpha' }] },
    { app, plattform: 'win32', exe: 'C:\\Tool\\tool.exe' },
  );
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.anzahl, 1);
  assert.strictEqual(aufrufe.length, 1);
  assert.strictEqual(aufrufe[0][0].type, 'tasks');
  assert.strictEqual(aufrufe[0][0].items[0].title, 'Alpha');
});

test('neu-b-system: globale Hotkeys 1-9 registrieren und abmelden', () => {
  assert.strictEqual(system.hotkeyFuer(0), 'Control+Alt+1');
  assert.strictEqual(system.hotkeyFuer(8), 'Control+Alt+9');
  assert.strictEqual(system.hotkeyFuer(9), '');
  const registriert = new Map();
  let abgemeldet = 0;
  const globalShortcut = {
    register: (taste, fn) => { registriert.set(taste, fn); return true; },
    unregisterAll: () => { abgemeldet++; registriert.clear(); },
  };
  const gestartet = [];
  const konten = [];
  for (let i = 1; i <= 11; i++) konten.push({ id: 'id' + i, name: 'K' + i });
  const ctx = {
    loadConfig: () => ({ accounts: konten, globalHotkeys: true }),
    kontoUmschalten: (id) => gestartet.push(id),
  };
  const r = system.registriereHotkeys(ctx, { globalShortcut });
  assert.strictEqual(r.anzahl, 9);
  assert.ok(registriert.has('Control+Alt+1'));
  assert.ok(registriert.has('Control+Alt+9'));
  assert.ok(!registriert.has('Control+Alt+10'));
  registriert.get('Control+Alt+2')();
  assert.deepStrictEqual(gestartet, ['id2']);
  assert.strictEqual(abgemeldet, 1);
  // Ausgeschaltet: keine Registrierung.
  const r2 = system.registriereHotkeys({ loadConfig: () => ({ accounts: konten, globalHotkeys: false }) }, { globalShortcut });
  assert.strictEqual(r2.anzahl, 0);
  assert.strictEqual(abgemeldet, 2);
  // Belegter Shortcut wird still uebergangen.
  const gsBelegt = { register: () => false, unregisterAll: () => {} };
  const r3 = system.registriereHotkeys(ctx, { globalShortcut: gsBelegt });
  assert.strictEqual(r3.anzahl, 0);
});

test('neu-b-system: starteKontoAusArgumenten startet und ignoriert Unbekanntes', () => {
  const gestartet = [];
  const ctx = {
    loadConfig: () => ({ accounts: [{ id: 'a1', name: 'Alpha' }] }),
    trayAktion: (id, aktion) => gestartet.push([id, aktion]),
  };
  const r = system.starteKontoAusArgumenten(['app.exe', '--start-konto', 'Alpha'], ctx);
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(gestartet, [['a1', 'start']]);
  const r2 = system.starteKontoAusArgumenten(['app.exe', '--start-konto=Unbekannt'], ctx);
  assert.strictEqual(r2.ok, false);
  assert.strictEqual(r2.grund, 'unbekannt');
  assert.strictEqual(gestartet.length, 1);
  assert.strictEqual(system.starteKontoAusArgumenten(['app.exe'], ctx).grund, 'kein-argument');
});

test('neu-b-system: nachConfigGespeichert ist ohne Initialisierung still', () => {
  const r = system.nachConfigGespeichert({ accounts: [] });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.uebersprungen, true);
});
