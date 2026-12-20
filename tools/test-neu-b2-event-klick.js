// ============================================================
// Ausbau 1.3 Runde 2: Event-Benachrichtigung -> ev:zeige
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const lies = (...teile) => fs.readFileSync(path.join(__dirname, '..', ...teile), 'utf8');

test('neu-b2-event: Klick auf Event-Benachrichtigung fokussiert und schickt ev:zeige', () => {
  const evplan = lies('electron', 'evplan.js');
  assert.match(evplan, /webContents\.send\('ev:zeige'\)/);
  assert.match(evplan, /function sendeEventZeige/);
  assert.match(evplan, /function eventFensterUndZeige/);
  const fn = evplan.slice(evplan.indexOf('function eventFensterUndZeige'));
  assert.ok(fn.indexOf('w.focus()') > 0);
  assert.ok(fn.indexOf('sendeEventZeige(w)') > fn.indexOf('w.focus()'));
  const clicks = (evplan.match(/n\.on\('click'/g) || []).length;
  assert.ok(clicks >= 2, 'Warnung und Spawn-Meldung haben Klick-Handler');
  const preload = lies('electron', 'preload.js');
  assert.match(preload, /onEventZeige: \(cb\) => ipcRenderer\.on\('ev:zeige', \(\) => cb\(\)\)/);
});

test('neu-b2-event: sendeEventZeige wartet auf fertig geladenes Fenster', () => {
  const evplan = require('../electron/evplan.js');
  let gesendet = [];
  let wartet = null;
  const w = {
    isDestroyed: () => false,
    webContents: {
      isLoading: () => true,
      once: (name, fn) => { if (name === 'did-finish-load') wartet = fn; },
      send: (ch) => gesendet.push(ch),
    },
  };
  assert.strictEqual(evplan.sendeEventZeige(w), true);
  assert.deepStrictEqual(gesendet, []);
  assert.ok(typeof wartet === 'function');
  wartet();
  assert.deepStrictEqual(gesendet, ['ev:zeige']);
  // Sofort fertiges Fenster.
  const w2 = { isDestroyed: () => false, webContents: { isLoading: () => false, send: (ch) => gesendet.push(ch) } };
  assert.strictEqual(evplan.sendeEventZeige(w2), true);
  assert.deepStrictEqual(gesendet, ['ev:zeige', 'ev:zeige']);
  // Zerstoertes Fenster liefert false.
  assert.strictEqual(evplan.sendeEventZeige({ isDestroyed: () => true }), false);

  // Reihenfolge: show/focus vor ev:zeige.
  const reihenfolge = [];
  const w3 = {
    isDestroyed: () => false,
    isMinimized: () => true,
    restore: () => reihenfolge.push('restore'),
    show: () => reihenfolge.push('show'),
    focus: () => reihenfolge.push('focus'),
    webContents: { isLoading: () => false, send: (ch) => reihenfolge.push(ch) },
  };
  evplan.eventFensterUndZeige({ getWindow: () => w3 });
  assert.deepStrictEqual(reihenfolge, ['restore', 'show', 'focus', 'ev:zeige']);
});
