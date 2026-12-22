// ============================================================
// Unit-Tests fuer den Release-Selbsttest
// ============================================================
// tools/verify-release.js prueft ein echtes GitHub-Release und braucht
// "gh" plus Netzwerk. Hier wird nur die reine Logik getestet - ohne
// Release, ohne Download:
//
//   - erwartete Asset-Namen (GitHub-Normalisierung, echte Namen v1.3.1)
//   - SHA256SUMS-Parsing
//   - Asset-Listen-Pruefung (fehlend/unerwartet/Altheits-Artefakte)
//   - digest-Format der GitHub-API
//   - CLI-Argumente
//   - Zusammenspiel mit electron/update-logik.js
const test = require('node:test');
const assert = require('node:assert');
const {
  erwarteteAssetNamen,
  parseSummen,
  pruefeAssetNamen,
  digestHash,
  argumente,
} = require('./verify-release.js');
const { waehleFuerInstallation, waehleAsset, summeFuer } = require('../electron/update-logik.js');

const produkt = 'Guild Wars 2 Tool by FreakItOut';

// Die tatsaechlichen Asset-Namen des Releases v1.3.1 (per GitHub-API
// verifiziert). Falls sich die Normalisierung je aendert, faellt dieser
// Test zuerst auf.
const echteNamenV131 = [
  'Guild.Wars.2.Tool.by.FreakItOut.1.3.1.exe',
  'Guild.Wars.2.Tool.by.FreakItOut.Setup.1.3.1.exe',
  'Guild.Wars.2.Tool.by.FreakItOut.Setup.1.3.1.exe.blockmap',
  'Guild.Wars.2.Tool.by.FreakItOut-1.3.1-win.zip',
  'SHA256SUMS.txt',
];

test('erwarteteAssetNamen: Leerzeichen werden zu Punkten', () => {
  const e = erwarteteAssetNamen('1.4.0', produkt);
  assert.strictEqual(e.portabel, 'Guild.Wars.2.Tool.by.FreakItOut.1.4.0.exe');
  assert.strictEqual(e.setup, 'Guild.Wars.2.Tool.by.FreakItOut.Setup.1.4.0.exe');
  assert.strictEqual(e.blockmap, 'Guild.Wars.2.Tool.by.FreakItOut.Setup.1.4.0.exe.blockmap');
  assert.strictEqual(e.zip, 'Guild.Wars.2.Tool.by.FreakItOut-1.4.0-win.zip');
  assert.strictEqual(e.summen, 'SHA256SUMS.txt');
});

test('erwarteteAssetNamen: jeder Build-Name enthaelt die Version', () => {
  const e = erwarteteAssetNamen('1.4.0', produkt);
  for (const name of [e.portabel, e.setup, e.blockmap, e.zip]) {
    assert.ok(name.includes('1.4.0'), name + ' enthaelt nicht die Version');
  }
  assert.ok(!e.summen.includes('1.4.0'), 'SHA256SUMS.txt traegt keine Version');
});

test('erwarteteAssetNamen: blockmap haengt an der Setup-EXE', () => {
  const e = erwarteteAssetNamen('2.0.1', produkt);
  assert.strictEqual(e.blockmap, e.setup + '.blockmap');
});

test('erwarteteAssetNamen: decken die echten v1.3.1-Namen ab', () => {
  const e = erwarteteAssetNamen('1.3.1', produkt);
  assert.deepStrictEqual(
    Object.values(e).sort(),
    [...echteNamenV131].sort(),
  );
});

test('parseSummen: liest "<hash>  <name>"-Zeilen', () => {
  const hashA = 'a'.repeat(64);
  const hashB = 'B'.repeat(64).toLowerCase();
  const text = hashA + '  Guild.Wars.2.Tool.by.FreakItOut.1.4.0.exe\r\n'
    + hashB + '  Guild.Wars.2.Tool.by.FreakItOut.Setup.1.4.0.exe\n';
  const s = parseSummen(text);
  assert.strictEqual(s.eintraege.size, 2);
  assert.strictEqual(s.ungueltig.length, 0);
  assert.strictEqual(s.eintraege.get('Guild.Wars.2.Tool.by.FreakItOut.1.4.0.exe'), hashA);
  // Grossbuchstaben-Hashes werden klein normalisiert.
  assert.strictEqual(
    s.eintraege.get('Guild.Wars.2.Tool.by.FreakItOut.Setup.1.4.0.exe'),
    'b'.repeat(64));
});

test('parseSummen: Stern-Präfix und Leerzeilen sind erlaubt', () => {
  const hash = 'c'.repeat(64);
  const s = parseSummen('\n' + hash + ' *Datei.exe\r\n\n');
  assert.strictEqual(s.eintraege.size, 1);
  assert.strictEqual(s.eintraege.get('Datei.exe'), hash);
  assert.strictEqual(s.ungueltig.length, 0);
});

test('parseSummen: ungueltige Zeilen werden gemeldet, nicht geschluckt', () => {
  const s = parseSummen('kein hash\nabc setup.exe\n' + 'd'.repeat(64) + '  ok.exe');
  assert.strictEqual(s.eintraege.size, 1);
  assert.ok(s.ungueltig.includes('kein hash'));
  assert.ok(s.ungueltig.includes('abc setup.exe'));
});

test('parseSummen: leerer Text ist leer, kein Fehler', () => {
  const s = parseSummen('');
  assert.strictEqual(s.eintraege.size, 0);
  assert.strictEqual(s.ungueltig.length, 0);
});

test('pruefeAssetNamen: vollstaendiges Release ist ok', () => {
  const e = erwarteteAssetNamen('1.4.0', produkt);
  const assets = Object.values(e).map(name => ({ name }));
  const r = pruefeAssetNamen(assets, e);
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.fehlt, []);
  assert.deepStrictEqual(r.unerwartet, []);
});

test('pruefeAssetNamen: fehlendes Asset wird gemeldet', () => {
  const e = erwarteteAssetNamen('1.4.0', produkt);
  const assets = Object.values(e).filter(n => n !== e.zip).map(name => ({ name }));
  const r = pruefeAssetNamen(assets, e);
  assert.strictEqual(r.ok, false);
  assert.deepStrictEqual(r.fehlt, [e.zip]);
});

test('pruefeAssetNamen: latest.yml und Altheits-Artefakte sind unerwartet', () => {
  const e = erwarteteAssetNamen('1.4.0', produkt);
  const fremd = [
    ...Object.values(e),
    'latest.yml',
    'Guild.Wars.2.Tool.by.FreakItOut.1.3.0.exe',
    'Guild.Wars.2.Tool.by.FreakItOut.Setup.1.3.0.exe',
    'fremd-tool.exe',
  ];
  const r = pruefeAssetNamen(fremd.map(name => ({ name })), e);
  assert.strictEqual(r.ok, false);
  assert.deepStrictEqual(r.fehlt, []);
  assert.deepStrictEqual(r.unerwartet.sort(), [
    'Guild.Wars.2.Tool.by.FreakItOut.1.3.0.exe',
    'Guild.Wars.2.Tool.by.FreakItOut.Setup.1.3.0.exe',
    'fremd-tool.exe',
    'latest.yml',
  ]);
});

test('pruefeAssetNamen: leere/defekte Assets sind ok, solange nichts fehlt', () => {
  const e = erwarteteAssetNamen('1.4.0', produkt);
  const r = pruefeAssetNamen([null, { name: '' }, ...Object.values(e).map(name => ({ name }))], e);
  assert.strictEqual(r.ok, true);
});

test('digestHash: "sha256:HEX" wird erkannt, alles andere nicht', () => {
  const hex = 'e'.repeat(64);
  assert.strictEqual(digestHash({ digest: 'sha256:' + hex }), hex);
  assert.strictEqual(digestHash({ digest: 'SHA256:' + hex.toUpperCase() }), hex);
  assert.strictEqual(digestHash({ digest: 'md5:' + 'f'.repeat(32) }), '');
  assert.strictEqual(digestHash({ digest: '' }), '');
  assert.strictEqual(digestHash({}), '');
  assert.strictEqual(digestHash(null), '');
});

test('argumente: Standard-Tag ist v<package.json-Version>', () => {
  const pkg = require('../package.json');
  const a = argumente([]);
  assert.strictEqual(a.tag, 'v' + pkg.version);
  assert.strictEqual(a.schnell, false);
});

test('argumente: --tag mit und ohne "v", --schnell, --alle', () => {
  assert.strictEqual(argumente(['--tag', 'v1.4.0']).tag, 'v1.4.0');
  assert.strictEqual(argumente(['--tag=1.4.0']).tag, 'v1.4.0');
  assert.strictEqual(argumente(['--schnell']).schnell, true);
  assert.strictEqual(argumente(['--schnell', '--alle']).schnell, false);
});

test('argumente: unbekannte Argumente und fehlende Werte werfen', () => {
  assert.throws(() => argumente(['-- Unexpected']), /Unbekanntes Argument/);
  assert.throws(() => argumente(['--tag']), /Wert fehlt: --tag/);
});

test('Update-Logik findet in den erwarteten Assets alles wieder', () => {
  // So wie der Release-Selbsttest es gegen das echte Release prueft:
  // portable EXE fuer portable Installationen, Setup-EXE fuer
  // installierte, Summen und ZIP ueber waehleAsset.
  const e = erwarteteAssetNamen('1.4.0', produkt);
  const assets = Object.values(e).map(name => ({ name }));
  const portabel = waehleFuerInstallation(assets, true);
  assert.strictEqual(portabel.asset.name, e.portabel);
  assert.strictEqual(portabel.art, 'portable');
  const setup = waehleFuerInstallation(assets, false);
  assert.strictEqual(setup.asset.name, e.setup);
  assert.strictEqual(setup.art, 'setup');
  const wahl = waehleAsset(assets);
  assert.strictEqual(wahl.sums.name, e.summen);
  assert.strictEqual(wahl.zip.name, e.zip);
});

test('summeFuer findet jeden erwarteten Namen in SHA256SUMS.txt', () => {
  // Der Skript-Schritt 2 schreibt die Summen nicht selbst - aber die
  // App muss sie spaeter mit denselben Namen finden. Das Format hier
  // entspricht tools/veroeffentliche-github.js (CRLF, zwei Leerzeichen).
  const e = erwarteteAssetNamen('1.4.0', produkt);
  const artefakte = [e.portabel, e.setup, e.blockmap, e.zip];
  const zeilen = artefakte.map((name, i) => String(i + 1).repeat(64) + '  ' + name);
  const text = zeilen.join('\r\n') + '\r\n';
  for (let i = 0; i < artefakte.length; i++) {
    assert.strictEqual(summeFuer(text, artefakte[i]), String(i + 1).repeat(64));
  }
  // Die nicht normalisierten Namen (mit Leerzeichen) duerfen nicht
  // gefunden werden - GitHub speichert die Namen mit Punkten.
  assert.strictEqual(
    summeFuer(text, 'Guild Wars 2 Tool by FreakItOut 1.4.0.exe'), '');
});
