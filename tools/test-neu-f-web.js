// ============================================================
// Ausbau 1.3: Web-Navigationsleiste und Sitzungswiederherstellung
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const ws = require('../js/web-sitzung.js');

test('Web-Sitzung: unbekannte IDs und Dubletten werden ignoriert', () => {
  const gueltig = ['own', 'farm', 'trade', 'build'];
  const r = ws.webSitzungBereinigen({
    offen: ['farm', 'gibt-es-nicht', 'trade', 'farm', 'build'],
    aktiv: 'gibt-es-nicht',
  }, gueltig);
  assert.deepStrictEqual(r, { offen: ['farm', 'trade', 'build'], aktiv: '' });
  assert.deepStrictEqual(ws.webSitzungBereinigen({ offen: ['farm'], aktiv: 'farm' }, gueltig),
    { offen: ['farm'], aktiv: 'farm' });
  assert.deepStrictEqual(ws.webSitzungBereinigen(null, gueltig), { offen: [], aktiv: '' });
  assert.deepStrictEqual(ws.webSitzungLesen('{kaputt', gueltig), { offen: [], aktiv: '' });
});

test('Web-Sitzung: Text hin und zurueck', () => {
  const gueltig = ['own', 'eff', 'farm'];
  const text = ws.webSitzungText(['farm', 'unbekannt', 'eff', 'farm'], 'farm', gueltig);
  assert.deepStrictEqual(JSON.parse(text), { offen: ['farm', 'eff'], aktiv: 'farm' });
  assert.deepStrictEqual(ws.webSitzungLesen(text, gueltig), { offen: ['farm', 'eff'], aktiv: 'farm' });
  assert.strictEqual(ws.webRestoreAktiv(null), true, 'Standard ist an');
  assert.strictEqual(ws.webRestoreAktiv('1'), true);
  assert.strictEqual(ws.webRestoreAktiv('0'), false);
  assert.strictEqual(ws.webRestoreAktiv('off'), false);
});

test('Web-Navigationsleiste: nur bei Web-Reitern sichtbar und bedienbar', () => {
  const html = lies('index.html');
  assert.ok(/id="webNav"[^>]*class="web-nav hidden"[^>]*role="toolbar"/.test(html),
    'Leiste ist standardmaessig versteckt');
  for (const id of ['webNavBack', 'webNavForward', 'webNavReload', 'webNavHome', 'webNavExternal']) {
    const m = new RegExp('<button id="' + id + '"[^>]*>').exec(html);
    assert.ok(m, 'Knopf fehlt: ' + id);
    assert.ok(/aria-label=/.test(m[0]) && /data-i18n-aria-label=/.test(m[0]),
      id + ' hat ein uebersetztes aria-label');
    assert.ok(/data-i18n-title=/.test(m[0]), id + ' hat einen Tooltip');
  }
  const nav = lies('js', 'web-navigation.js');
  assert.ok(/function initWebNavigation/.test(nav));
  assert.ok(/function webNavAktualisieren/.test(nav));
  assert.ok(/canGoBack\(\)/.test(nav) && /canGoForward\(\)/.test(nav),
    'Zustaende canGoBack/canGoForward werden beruecksichtigt');
  assert.ok(/\.classList\.add\('hidden'\)/.test(nav) && /\.classList\.remove\('hidden'\)/.test(nav));
  assert.ok(/openExternal\(ohneApiKey\(/.test(nav), 'extern oeffnen entfernt den API-Schluessel');
  const br = lies('js', 'browsers.js');
  assert.ok(/did-navigate-in-page/.test(br), 'Zustand wird bei Navigation aktualisiert');
  assert.ok(/webNavAktualisieren\(\)/.test(br));
  const start = lies('js', 'start.js');
  assert.ok(/webNavAktualisieren/.test(start), 'Reiterwechsel aktualisiert die Leiste');
  assert.ok(/initWebNavigation/.test(start), 'die Leiste wird beim Start verdrahtet');
});

test('Web-Navigationsleiste: Startseite und externe Adresse', () => {
  const nav = lies('js', 'web-navigation.js');
  const sandbox = {
    eigeneWebseitenAlsSites: () => [{ name: 'Eigene', url: 'https://eigene.example/' }],
  };
  vm.createContext(sandbox);
  vm.runInContext(nav, sandbox, { filename: 'web-navigation.js' });
  const startUrl = vm.runInContext('webNavStartUrl', sandbox);
  assert.strictEqual(startUrl({ eigene: true }), 'https://eigene.example/');
  assert.strictEqual(startUrl({ sites: [{ url: 'https://erste.example/' }] }), 'https://erste.example/');
  assert.strictEqual(startUrl(null), '');
  assert.strictEqual(startUrl({ eigene: true, sites: [] }), 'https://eigene.example/');
});

test('Web-Reiter: Absturz-Hinweis mit Neu laden', () => {
  const br = lies('js', 'browsers.js');
  assert.ok(/function behandleWebviewAbsturz/.test(br));
  assert.ok(/web\.crashedTitle/.test(br), 'Hinweis "Seite ist abgestuerzt"');
  assert.ok(/web\.reload/.test(br), 'Knopf "Neu laden"');
  assert.ok(/classList|className = 'web-crash'/.test(br));
  assert.ok(/dom-ready/.test(br), 'Hinweis verschwindet nach dem Neuladen');
  assert.ok(/render-process-gone/.test(br) && /'crashed'/.test(br));
  const de = JSON.parse(lies('lang', 'de.json'));
  const en = JSON.parse(lies('lang', 'en.json'));
  assert.strictEqual(de.web.crashedTitle, 'Seite ist abgestürzt');
  assert.ok(en.web.crashedTitle && en.web.reload && de.web.reload);
});

test('Web-Sitzung: Speichern, Wiederherstellen und Schalter', () => {
  const nav = lies('js', 'web-navigation.js');
  assert.ok(/localStorage\.setItem\(/.test(nav) && /_webSitzungTimer/.test(nav),
    'Sitzung wird gedebounced gespeichert');
  assert.ok(/function webSitzungAktualisieren/.test(nav));
  assert.ok(/function stelleWebSitzungWiederherstellen/.test(nav));
  assert.ok(/setupBrowser\(prefix/.test(nav), 'offene Reiter werden im Hintergrund vorbereitet');
  assert.ok(/webSitzungLesen/.test(nav));
  const br = lies('js', 'browsers.js');
  assert.ok(/webSitzungAktualisieren\(prefix, prefix\)/.test(br));
  const start = lies('js', 'start.js');
  assert.ok(/stelleWebSitzungWiederherstellen\(\)/.test(start));
  const html = lies('index.html');
  assert.ok(/id="setWebRestoreTabs"/.test(html), 'Schalter in den Einstellungen');
  const sys = lies('js', 'settings', 'system.js');
  assert.ok(/gw2-restore-tabs/.test(sys) && /webRestoreAktiv/.test(sys));
  assert.ok(/setWebRestoreTabs/.test(sys));
});
