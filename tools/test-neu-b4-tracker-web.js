// ============================================================
// Ausbau 1.4: Tracker-Allowlist und Speicher der Web-Reiter
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const tracker = require('../electron/tracker.js');
const web = require('../electron/web-speicher.js');

test('neu-b4-tracker: bekannte Tracker werden blockiert, normale Seiten nicht', () => {
  assert.strictEqual(tracker.istTrackerUrl('https://www.google-analytics.com/collect?v=1'), true);
  assert.strictEqual(tracker.istTrackerUrl('https://stats.g.doubleclick.net/x'), true);
  assert.strictEqual(tracker.istTrackerUrl('https://static.criteo.net/js/ld/ld.js'), true);
  assert.strictEqual(tracker.istTrackerUrl('https://www.facebook.com/tr?id=1'), true);
  assert.strictEqual(tracker.istTrackerUrl('https://guildwars2.com/'), false);
  assert.strictEqual(tracker.istTrackerUrl('https://wiki.guildwars2.com/wiki/Main'), false);
  assert.strictEqual(tracker.istTrackerUrl('https://www.google.com/search?q=x'), false);
  assert.strictEqual(tracker.istTrackerUrl('file:///C:/x'), false);
  assert.strictEqual(tracker.istTrackerUrl('kein url'), false);
});

test('neu-b4-tracker: Allowlist normalisiert und hebt Blockierung nur fuer Host/Subhost auf', () => {
  const norm = tracker.normalisiereAllowlist([
    'Example.com', 'https://Sub.Tracker.test/pfad?x=1', '*.Wild.example:8443',
    123, '', ' '.repeat(3), 'http://', 'bad host', '../etc', 'a..b', 'ok-domain.de.',
  ]);
  assert.deepStrictEqual(Array.from(norm).sort(), ['example.com', 'ok-domain.de', 'sub.tracker.test', 'wild.example'].sort());

  const liste = ['analytics.google-analytics.com', '*.doubleclick.net'];
  assert.strictEqual(tracker.istTrackerUrl('https://analytics.google-analytics.com/collect', liste), false);
  assert.strictEqual(tracker.istTrackerUrl('https://sub.analytics.google-analytics.com/collect', liste), false);
  assert.strictEqual(tracker.istTrackerUrl('https://notanalytics.google-analytics.com/collect', liste), true);
  assert.strictEqual(tracker.istTrackerUrl('https://ad.doubleclick.net/x', liste), false);
  assert.strictEqual(tracker.istTrackerUrl('https://www.google-analytics.com/collect', liste), true, 'andere Tracker bleiben');
  assert.strictEqual(tracker.istTrackerUrl('https://www.google-analytics.com/collect', new Set(['example.com'])), true);
  // Ohne Allowlist bleibt alles wie vorher.
  assert.strictEqual(tracker.istTrackerUrl('https://analytics.example.com/collect'), false);
  assert.strictEqual(tracker.istTrackerUrl('https://www.google-analytics.com/collect', []), true);

  // Leere/ungueltige Werte heben nichts auf.
  const leer = tracker.normalisiereAllowlist(null);
  assert.strictEqual(leer.size, 0);
  assert.strictEqual(tracker.istTrackerUrl('https://www.google-analytics.com/collect', ['']), true);
});

test('neu-b4-web: Speicher-Summe rundet auf MB und ignoriert Ungueltiges', () => {
  const s = web.summiereSpeicher([
    { id: 1, pid: 10, kb: 102400 },
    { id: 2, pid: 11, kb: 51200 },
    { id: 3, pid: 12, kb: 0 },
    { id: 4, pid: 13, kb: -5 },
    { id: 5, pid: 14, kb: 'kein' },
    { id: 6, pid: 15, workingSetSize: 2048 },
  ]);
  assert.strictEqual(s.anzahl, 6);
  assert.strictEqual(s.gesamtMb, 152);
  assert.deepStrictEqual(s.reiter.map(r => r.mb), [100, 50, 0, 0, 0, 2]);
  assert.strictEqual(web.runde1(12.345), 12.3);
  assert.strictEqual(web.runde1(NaN), 0);
  const leer = web.summiereSpeicher(null);
  assert.deepStrictEqual(leer, { gesamtMb: 0, anzahl: 0, reiter: [] });
});

test('neu-b4-web: nur Web-Reiter werden gezaehlt, Cache funktioniert', async () => {
  web.setzeCacheZurueck();
  let anzahl = 0;
  const fake = {
    getAllWebContents: () => [
      {
        id: 7, getType: () => 'webview', getOSProcessId: () => 100,
        getProcessMemoryInfo: async () => { anzahl++; return { workingSetSize: 307200, privateBytes: 1 }; },
      },
      {
        id: 8, getType: () => 'window', getOSProcessId: () => 101,
        getProcessMemoryInfo: async () => ({ workingSetSize: 999999 }),
      },
      {
        id: 9, getType: () => 'webview', getProcessId: () => 102,
        getProcessMemoryInfo: async () => ({ privateBytes: 51200 }),
      },
      {
        id: 10, getType: () => 'webview', getOSProcessId: () => 103,
        getProcessMemoryInfo: async () => { throw new Error('weg'); },
      },
    ],
  };
  const r1 = await web.ermittleWebSpeicher({ webContents: fake, cacheMs: 60000 });
  assert.strictEqual(r1.anzahl, 3, 'nur webview');
  assert.strictEqual(r1.gesamtMb, 350);
  assert.strictEqual(r1.reiter[0].id, 7);
  assert.strictEqual(r1.reiter[0].pid, 100);
  assert.strictEqual(r1.reiter[2].mb, 0);
  assert.ok(!('url' in r1.reiter[0]) && !('pfad' in r1.reiter[0]));
  assert.strictEqual(anzahl, 1);

  // Zweiter Aufruf innerhalb des Cache liefert dasselbe Ergebnis ohne Abfrage.
  const r2 = await web.ermittleWebSpeicher({ webContents: fake, cacheMs: 60000 });
  assert.strictEqual(r2, r1);
  assert.strictEqual(anzahl, 1);

  // Kein Cache oder abgelaufen: neu abfragen.
  const r3 = await web.ermittleWebSpeicher({ webContents: fake, cacheMs: 0, keinCache: true });
  assert.notStrictEqual(r3, r1);
  assert.strictEqual(r3.anzahl, 3);
  assert.strictEqual(anzahl, 2);

  // Fehlende Electron-Schnittstelle stuerzt nicht ab.
  const r4 = await web.ermittleWebSpeicher({ webContents: {}, keinCache: true });
  assert.deepStrictEqual(r4, { gesamtMb: 0, anzahl: 0, reiter: [] });
  web.setzeCacheZurueck();
});

test('neu-b4-tracker-web: Verdrahtung in IPC, Preload und Tracker-Schutz', () => {
  const lies = (...teile) => fs.readFileSync(path.join(__dirname, '..', ...teile), 'utf8');
  const ipc = lies('electron', 'ipc', 'benachrichtigung.js');
  assert.match(ipc, /ipcMain\.handle\('web:speicher'/);
  const preload = lies('electron', 'preload.js');
  assert.match(preload, /webSpeicher: \(\) => ipcRenderer\.invoke\('web:speicher'\)/);
  const src = lies('electron', 'tracker.js');
  assert.match(src, /istTrackerUrl\(details\.url, cfg && cfg\.trackerAllowlist\)/);
  assert.match(lies('electron', 'config', 'pfade.js'), /trackerAllowlist: \[\]/);
});
