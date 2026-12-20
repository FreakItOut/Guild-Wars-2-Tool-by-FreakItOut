// ============================================================
// Ausbau 1.3 Runde 2: Update automatisch laden
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const L = require('../electron/update-logik.js');
const lies = (...teile) => fs.readFileSync(path.join(__dirname, '..', ...teile), 'utf8');

test('neu-b2-update: sollAutoDownload prueft Schalter, Skip und geladene Version', () => {
  const info = { ok: true, verfuegbar: true, version: '1.4.0' };
  assert.strictEqual(L.sollAutoDownload(info, {}), false);
  assert.strictEqual(L.sollAutoDownload(info, { updateAutoDownload: false }), false);
  assert.strictEqual(L.sollAutoDownload(info, { updateAutoDownload: true }), true);
  assert.strictEqual(L.sollAutoDownload({ ...info, verfuegbar: false }, { updateAutoDownload: true }), false);
  assert.strictEqual(L.sollAutoDownload(null, { updateAutoDownload: true }), false);
  assert.strictEqual(L.sollAutoDownload(info, {
    updateAutoDownload: true, updateDownloaded: { version: '1.4.0', pfad: 'x' },
  }), false, 'bereits geladene Version nicht erneut laden');
  assert.strictEqual(L.sollAutoDownload(info, {
    updateAutoDownload: true, updateDownloaded: { version: '1.3.9', pfad: 'x' },
  }), true);
  assert.strictEqual(L.sollAutoDownload(info, {
    updateAutoDownload: true, skipUpdateVersion: '1.4.0',
  }), false);
});

test('neu-b2-update: update.js laedt im Hintergrund, nicht doppelt, ohne Auto-Installation', () => {
  const u = lies('electron', 'update.js');
  assert.match(u, /sollAutoDownload/);
  assert.match(u, /starteAutoDownload/);
  assert.match(u, /if \(_downloadPromise\) return _downloadPromise/);
  assert.match(u, /_autoDownloadAktiv/);
  assert.match(u, /meldeUpdateBereit/);
  assert.match(u, /oeffneFensterBeiUpdate/);
  assert.match(u, /n\.on\('click', \(\) => \{ oeffneFensterBeiUpdate\(\); \}\)/);
  const auto = u.slice(u.indexOf('async function starteAutoDownload'), u.indexOf('// Ein Update herunterladen'));
  assert.ok(!/starteUpdateInstallation/.test(auto), 'kein automatisches Installieren');
  assert.match(lies('electron', 'main.js'), /oeffneFenster: \(\) => ensureWindow\(\)/);
  assert.strictEqual(require('../electron/config.js').DEFAULT_CONFIG.updateAutoDownload, false);
});

test('neu-b2-update: Tray bietet Update installieren nur mit geladenem Update', () => {
  const tray = lies('electron', 'tray.js');
  assert.match(tray, /tray\.updateInstall/);
  assert.match(tray, /Update installieren/);
  assert.match(tray, /starteUpdateInstallation\(\)/);
  assert.match(tray, /updateDownloaded/);
  assert.match(tray, /downloadGeladen/);
  assert.match(tray, /setContextMenu\(menueBauen\(\)\)/);
});
