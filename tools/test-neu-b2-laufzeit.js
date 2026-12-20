// ============================================================
// Ausbau 1.3 Runde 2: Laufzeitprofil in der Diagnose
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const laufzeit = require('../electron/laufzeit.js');
const lies = (...teile) => fs.readFileSync(path.join(__dirname, '..', ...teile), 'utf8');

test('neu-b2-laufzeit: Prozess-Reduktion entfernt Pfade und behaelt nur Typ/PID/CPU/Speicher', () => {
  const roh = [
    { type: 'Browser', pid: 100, cpu: { percentCPUUsage: 12.5 }, memory: { workingSetSize: 2048 }, path: 'C:\\Users\\geheim\\app.exe' },
    { type: 'GPU', pid: '200', cpu: { percentCPUUsage: '3' }, memory: { workingSetSize: '1024' }, serviceName: 'C:\\pfad' },
    { type: 'Utility', pid: 0 },
  ];
  const r = laufzeit.reduziereProzesse(roh);
  assert.deepStrictEqual(r, [
    { type: 'Browser', pid: 100, cpuProzent: 12.5, speicherKb: 2048 },
    { type: 'GPU', pid: 200, cpuProzent: 3, speicherKb: 1024 },
    { type: 'Utility', pid: 0, cpuProzent: 0, speicherKb: 0 },
  ]);
  for (const p of r) assert.deepStrictEqual(Object.keys(p).sort(), ['cpuProzent', 'pid', 'speicherKb', 'type']);
  const text = JSON.stringify(r);
  assert.ok(!text.includes('geheim') && !text.includes('pfad'));
  assert.deepStrictEqual(laufzeit.reduziereProzesse(null), []);
});

test('neu-b2-laufzeit: Startmarken, Ringpuffer der Abstuerze und Bericht', () => {
  laufzeit.zuruecksetzen();
  const ms1 = laufzeit.markiere('appReady', Date.now());
  const ms2 = laufzeit.markiere('appReady', Date.now() + 9999);
  assert.strictEqual(ms1, ms2, 'erster Messpunkt bleibt');
  assert.ok(typeof ms1 === 'number' && ms1 >= 0);
  const marken = laufzeit.startMarken();
  assert.strictEqual(marken.modulstart, 0);
  assert.strictEqual(typeof marken.appReady, 'number');
  for (let i = 0; i < laufzeit.MAX_ABSTUERZE + 5; i++) {
    laufzeit.merkeAbsturz({ reason: 'crashed-' + i, exitCode: 1, quelle: i % 2 ? 'webview' : 'host' });
  }
  const abstuerze = laufzeit.abstuerze();
  assert.strictEqual(abstuerze.length, laufzeit.MAX_ABSTUERZE);
  assert.strictEqual(abstuerze[abstuerze.length - 1].reason, 'crashed-' + (laufzeit.MAX_ABSTUERZE + 4));
  for (const a of abstuerze) {
    assert.deepStrictEqual(Object.keys(a).sort(), ['exitCode', 'quelle', 'reason', 'zeit']);
    assert.ok(a.quelle === 'webview' || a.quelle === 'host');
    assert.strictEqual(a.exitCode, 1);
    assert.ok(!Number.isNaN(Date.parse(a.zeit)));
  }
  const bericht = laufzeit.baueBericht({ metriken: [{ type: 'Browser', pid: 1, cpu: { percentCPUUsage: 1 }, memory: { workingSetSize: 2 } }] });
  assert.deepStrictEqual(Object.keys(bericht).sort(), ['abstuerze', 'erstellt', 'prozesse', 'start']);
  assert.strictEqual(bericht.prozesse.length, 1);
  assert.strictEqual(bericht.abstuerze.length, laufzeit.MAX_ABSTUERZE);
  assert.strictEqual(typeof bericht.start.appReady, 'number');
});

test('neu-b2-laufzeit: Diagnose-ZIP enthaelt laufzeit.json, Listener erfassen beide Quellen', () => {
  const prot = lies('electron', 'ipc', 'protokoll.js');
  assert.match(prot, /laufzeit\.baueBericht\(\{ metriken \}\)/);
  assert.match(prot, /name: 'laufzeit\.json'/);
  assert.match(prot, /redigiere\(JSON\.stringify\(laufzeitBericht/);
  const main = lies('electron', 'main.js');
  assert.match(main, /laufzeit\.markiere\('appReady'\)/);
  assert.match(main, /laufzeit\.merkeAbsturz\(\{ reason: grund, exitCode: details && details\.exitCode, quelle: 'webview' \}\)/);
  const fenster = lies('electron', 'main', 'fenster.js');
  assert.match(fenster, /laufzeit\.markiere\('fensterErstellt'\)/);
  assert.match(fenster, /laufzeit\.markiere\('rendererBereit'\)/);
  assert.match(fenster, /laufzeit\.merkeAbsturz\(\{ reason: grund, exitCode: details && details\.exitCode, quelle: 'host' \}\)/);
});
