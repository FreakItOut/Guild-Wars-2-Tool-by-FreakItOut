// Vertragstests fuer die Packaged-Screenshot-Hilfen. Diese Datei gehoert
// bewusst nicht zum Muster tools/test-*.js und wird einzeln ausgefuehrt.
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawnSync } = require('node:child_process');

const hilfen = require('./erzeuge-screenshots-Hilfen');

function pngMitMassen(breite, hoehe) {
  const png = Buffer.alloc(12000);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png, 0);
  png.writeUInt32BE(breite, 16);
  png.writeUInt32BE(hoehe, 20);
  return png;
}

test('der Hilfsaufruf nennt den Packaged-Start ohne Electron zu laden', () => {
  const skript = path.join(__dirname, 'erzeuge-screenshots.js');
  const lauf = spawnSync(process.execPath, [skript, '--help'], { encoding: 'utf8' });
  assert.equal(lauf.status, 0, lauf.stderr);
  assert.match(lauf.stdout, /--exe/);
  assert.match(lauf.stdout, /--out/);
  assert.match(lauf.stdout, /dist[\\/]win-unpacked/);
});

test('die Demo-Config enthaelt fiktive Konten und einen Alarm ohne Geheimnisse', () => {
  const config = hilfen.erzeugeDemoConfig();
  assert.equal(config.accounts.length, 3);
  assert.equal(config.priceAlerts.length, 1);
  assert.equal(config.setupDone, true);
  assert.equal(config.lockEnabled, false);
  const text = JSON.stringify(config);
  assert.doesNotMatch(text, /example\.com|@gmail|@web\.|geheim|passwort123/i);
  for (const konto of config.accounts) {
    assert.equal(konto.email, '');
    assert.ok(konto.id.startsWith('demo-'));
  }
});

test('die Bildliste enthaelt alle Release-Screenshots', () => {
  for (const name of ['main-dark.png', 'einstellungen.png', 'update.png', 'hell.png', 'sicherheit.png', 'preisalarme.png']) {
    assert.ok(hilfen.BILDER.includes(name), name);
  }
});

test('die PNG-Pruefung verlangt 1280x800 und weniger als 1 MB', () => {
  assert.deepEqual(hilfen.pruefePng(pngMitMassen(1280, 800)), { width: 1280, height: 800 });
  assert.throws(() => hilfen.pruefePng(pngMitMassen(1600, 1000)), /1280x800/);
  assert.throws(() => hilfen.pruefePng(Buffer.alloc(100)), /PNG/);
  assert.throws(() => hilfen.pruefePng(pngMitMassen(1280, 800).subarray(0, 9000)), /klein/);
});

test('die Renderer-Auswahl nimmt das App-Target mit WebSocket-Adresse', () => {
  const ziel = hilfen.waehleRendererZiel([
    { type: 'background_page', url: 'chrome://extensions', webSocketDebuggerUrl: 'ws:// falsch' },
    { type: 'page', url: 'file:///C:/demo/app.asar/index.html', webSocketDebuggerUrl: 'ws://127.0.0.1:1234/target' },
  ]);
  assert.equal(ziel.webSocketDebuggerUrl, 'ws://127.0.0.1:1234/target');
  assert.throws(() => hilfen.waehleRendererZiel([]), /Renderer/);
});

test('ein freier CDP-Port ist tatsaechlich bindbar', async () => {
  const port = await hilfen.findeFreienPort();
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  await new Promise(resolve => server.close(resolve));
});

test('die gemeinsame Temp-Bereinigung entfernt einen Demo-Ordner', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2-e2e-temp-test-'));
  fs.writeFileSync(path.join(tmp, 'demo.txt'), 'temp');
  await hilfen.tempEntfernen(tmp);
  assert.equal(fs.existsSync(tmp), false);
});
