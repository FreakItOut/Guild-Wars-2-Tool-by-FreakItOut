// ============================================================
// Tests fuer die Update-Logik
// ============================================================
// Ausgefuehrt mit:  node --test "tools/test-*.js"
//
// Geprueft wird electron/update-logik.js - das Modul ohne Electron.
// Der Netzwerk- und Dateiteil (electron/update.js) bleibt aussen vor;
// er wird von Hand gegen die Release-Seite geprueft.
const test = require('node:test');
const assert = require('node:assert');
const {
  vergleicheVersionen,
  waehleAsset,
  waehleFuerInstallation,
  summeFuer,
} = require('../electron/update-logik.js');

test('vergleicheVersionen: erkennt eine neuere Version', () => {
  assert.strictEqual(vergleicheVersionen('1.2.0', '1.1.9'), 1);
  assert.strictEqual(vergleicheVersionen('1.10.0', '1.9.9'), 1);
  assert.strictEqual(vergleicheVersionen('2.0', '1.99.99'), 1);
});

test('vergleicheVersionen: gleiche Version in verschiedenen Schreibweisen', () => {
  assert.strictEqual(vergleicheVersionen('v1.1.2', '1.1.2'), 0);
  assert.strictEqual(vergleicheVersionen('1.1.2-beta.1', '1.1.2'), 0);
  assert.strictEqual(vergleicheVersionen('1.1', '1.1.0'), 0);
});

test('vergleicheVersionen: aeltere Version', () => {
  assert.strictEqual(vergleicheVersionen('1.1.1', '1.1.2'), -1);
  assert.strictEqual(vergleicheVersionen('0.9.9', '1.0.0'), -1);
});

test('vergleicheVersionen: leere und unsinnige Werte sind 0.0.0', () => {
  assert.strictEqual(vergleicheVersionen('', '0.0.0'), 0);
  assert.strictEqual(vergleicheVersionen(null, '0'), 0);
  assert.strictEqual(vergleicheVersionen('abc', '0.0.0'), 0);
});

test('waehleAsset: Setup hat Vorrang vor portabel und ZIP', () => {
  const assets = [
    { name: 'Tool-1.2.0-win.zip' },
    { name: 'Tool 1.2.0.exe' },
    { name: 'Tool Setup 1.2.0.exe' },
  ];
  const a = waehleAsset(assets);
  assert.strictEqual(a.setup.name, 'Tool Setup 1.2.0.exe');
  assert.strictEqual(a.portabel.name, 'Tool 1.2.0.exe');
  assert.strictEqual(a.zip.name, 'Tool-1.2.0-win.zip');
});

test('waehleAsset: ohne Setup gewinnt die portable EXE', () => {
  const a = waehleAsset([
    { name: 'Tool-1.2.0-win.zip' },
    { name: 'Tool 1.2.0.exe' },
  ]);
  assert.strictEqual(a.setup, undefined);
  assert.strictEqual(a.portabel.name, 'Tool 1.2.0.exe');
});

test('waehleAsset: Uninstall-Programm wird nicht als portable erkannt', () => {
  const a = waehleAsset([{ name: 'Uninstall Tool.exe' }]);
  assert.strictEqual(a.portabel, undefined);
});

test('waehleAsset: leere oder fehlende Liste', () => {
  assert.deepStrictEqual(waehleAsset(null), {
    setup: undefined, portabel: undefined, zip: undefined, sums: undefined,
  });
});

test('waehleFuerInstallation: portable bekommt die portable EXE', () => {
  const assets = [
    { name: 'Tool Setup 1.2.0.exe' },
    { name: 'Tool 1.2.0.exe' },
    { name: 'Tool-1.2.0-win.zip' },
  ];
  const a = waehleFuerInstallation(assets, true);
  assert.strictEqual(a.art, 'portable');
  assert.strictEqual(a.asset.name, 'Tool 1.2.0.exe');
});

test('waehleFuerInstallation: installierte Version bekommt den Installer', () => {
  const assets = [
    { name: 'Tool Setup 1.2.0.exe' },
    { name: 'Tool 1.2.0.exe' },
  ];
  const a = waehleFuerInstallation(assets, false);
  assert.strictEqual(a.art, 'setup');
  assert.strictEqual(a.asset.name, 'Tool Setup 1.2.0.exe');
});

test('summeFuer: findet die Zeile mit dem Dateinamen', () => {
  const a = 'a'.repeat(64);
  const b = 'b'.repeat(64);
  const c = 'c'.repeat(64);
  const text = [
    a + '  Tool Setup 1.2.0.exe',
    b + '  Tool 1.2.0.exe',
    c + ' *Tool-1.2.0-win.zip',
  ].join('\r\n');
  assert.strictEqual(summeFuer(text, 'Tool 1.2.0.exe'), b);
  assert.strictEqual(summeFuer(text, 'Tool-1.2.0-win.zip'), c);
  assert.strictEqual(summeFuer(text, 'gibt-es-nicht.exe'), '');
  assert.strictEqual(summeFuer(text, ''), '');
});
