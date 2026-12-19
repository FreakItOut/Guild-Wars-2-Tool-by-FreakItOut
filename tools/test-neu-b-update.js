// ============================================================
// Ausbau 1.3: Update-Logik (Kanaele, Skip, Fortsetzen, Rollback)
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const L = require('../electron/update-logik.js');

test('neu-b-update: Kanal und API-Adresse', () => {
  assert.strictEqual(L.kanalFuer({ updateChannel: 'beta' }), 'beta');
  assert.strictEqual(L.kanalFuer({ updateChannel: 'stable' }), 'stable');
  assert.strictEqual(L.kanalFuer({}), 'stable');
  assert.ok(/\/releases\/latest$/.test(L.releasesApiUrl('a/b', 'stable')));
  assert.ok(/\/releases\?per_page=20$/.test(L.releasesApiUrl('a/b', 'beta')));
});

test('neu-b-update: Beta-Liste waehlt neueste Nicht-Draft-Version inkl. Prerelease', () => {
  const releases = [
    { tag_name: 'v1.3.0-beta.2', draft: false, prerelease: true, published_at: '2026-02-02T00:00:00Z' },
    { tag_name: 'v1.3.0-beta.1', draft: false, prerelease: true, published_at: '2026-02-01T00:00:00Z' },
    { tag_name: 'v1.4.0', draft: true, published_at: '2026-03-01T00:00:00Z' },
    { tag_name: 'v1.2.0', draft: false, published_at: '2026-01-01T00:00:00Z' },
    { name: '' },
  ];
  const r = L.waehleNeuesteRelease(releases);
  assert.strictEqual(L.releaseVersion(r), '1.3.0-beta.2');
  assert.strictEqual(L.waehleNeuesteRelease([]), null);
  assert.strictEqual(L.waehleNeuesteRelease([{ tag_name: 'x', draft: true }]), null);
});

test('neu-b-update: skipUpdateVersion gilt nur fuer automatische Pruefung', () => {
  const cfg = { skipUpdateVersion: '1.4.0' };
  assert.strictEqual(L.istUebersprungen('1.4.0', cfg, false), true);
  assert.strictEqual(L.istUebersprungen('v1.4.0', cfg, false), true);
  assert.strictEqual(L.istUebersprungen('1.4.0', cfg, true), false);
  assert.strictEqual(L.istUebersprungen('1.5.0', cfg, false), false);
  assert.strictEqual(L.istUebersprungen('1.4.0', { skipUpdateVersion: '' }, false), false);
});

test('neu-b-update: Dateinamen und Range-Anfrage', () => {
  assert.strictEqual(L.teilDatei('C:\\x\\a.exe'), 'C:\\x\\a.exe.part');
  assert.deepStrictEqual(L.rangeAnfrage(0), {});
  assert.deepStrictEqual(L.rangeAnfrage(1234), { Range: 'bytes=1234-' });
  const ziel = L.portableUpdateZiel('C:\\Tool\\gw2-tool.exe', '1.4.0');
  assert.strictEqual(path.basename(ziel), 'gw2-tool 1.4.0.new.exe');
  assert.ok(L.istEigeneUpdateDatei('gw2-tool 1.4.0.new.exe', 'gw2-tool.exe'));
  assert.ok(L.istEigeneUpdateDatei('gw2-tool 1.4.0.new.exe.part', 'gw2-tool.exe'));
  assert.ok(!L.istEigeneUpdateDatei('fremd.exe', 'gw2-tool.exe'));
  assert.ok(!L.istEigeneUpdateDatei('gw2-tool 1.4.0.new.exe', 'anderes.exe'));
});

test('neu-b-update: Content-Range und Gesamtgroesse', () => {
  assert.deepStrictEqual(L.parseContentRange('bytes 100-199/200'), { start: 100, end: 199, total: 200 });
  assert.deepStrictEqual(L.parseContentRange('bytes */200'), { start: null, end: null, total: 200 });
  assert.strictEqual(L.parseContentRange('quatsch'), null);
  assert.strictEqual(L.gesamtGroesse(206, 'bytes 100-199/200', '100', 100), 200);
  assert.strictEqual(L.gesamtGroesse(206, '', '100', 100), 200);
  assert.strictEqual(L.gesamtGroesse(200, '', '500', 100), 500);
  assert.strictEqual(L.gesamtGroesse(200, '', '', 0), 0);
});

test('neu-b-update: Fortschritt und Rollback-Bedingung', () => {
  assert.strictEqual(L.fortschrittAnteil(50, 100), 0.5);
  assert.strictEqual(L.fortschrittAnteil(150, 100), 1);
  assert.strictEqual(L.fortschrittAnteil(1, 0), 0);
  assert.strictEqual(L.rollbackBakSchreiben(false, '1.5.0', ''), true);
  assert.strictEqual(L.rollbackBakSchreiben(true, '1.5.0', ''), false);
  assert.strictEqual(L.rollbackBakSchreiben(true, '1.5.0', '1.4.0'), true);
  assert.strictEqual(L.rollbackBakSchreiben(true, '1.4.0', '1.4.0'), false);
  assert.strictEqual(L.rollbackBakSchreiben(true, '1.3.0', '1.4.0'), false);
});

test('neu-b-update: Download-Aufraeumung nur eigene Dateien', () => {
  assert.ok(L.istEigenerDownload('Guild.Wars.2.Tool.by.FreakItOut.Setup.1.2.0.exe'));
  assert.ok(L.istEigenerDownload('Guild.Wars.2.Tool.by.FreakItOut.1.2.0.exe.part'));
  assert.ok(!L.istEigenerDownload('wichtige-datei.exe'));
  assert.ok(!L.istEigenerDownload('Guild.Wars.2.Tool.txt'));
});

test('neu-b-update: Update-Modul verdrahtet Fortsetzen, Taskleiste, Rollback', () => {
  const q = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'electron', 'update.js'), 'utf8');
  assert.match(q, /Range/);
  assert.match(q, /\.part/);
  assert.match(q, /setProgressBar/);
  assert.match(q, /setzeTaskleistenFortschritt\(-1\)/);
  assert.match(q, /update-rollback\.json/);
  assert.match(q, /beimStartFehlgeschlagen/);
  assert.match(q, /rolleUpdateZurueck/);
  assert.match(q, /sichereFallsNoetig/);
});
