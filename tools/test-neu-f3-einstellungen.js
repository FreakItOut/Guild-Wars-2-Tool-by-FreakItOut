// ============================================================
// Runde 3 (1.3.0): Bildvergleich- und Tracker-Schalter + Texte
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ladeSprache } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const de = ladeSprache('de');
const en = ladeSprache('en');

test('R3 Einstellungen: loginAutoDetect und blockTrackers laden/speichern', () => {
  const html = lies('index.html');
  for (const id of ['setLoginAutoDetect', 'setLoginAutoDetectHint', 'setBlockTrackers', 'setBlockTrackersHint']) {
    assert.ok(html.includes('id="' + id + '"'), 'Element fehlt: ' + id);
  }
  assert.ok(html.includes('data-i18n="set.loginAutoDetect"'));
  assert.ok(html.includes('data-i18n="set.loginAutoDetectHint"'));
  assert.ok(html.includes('data-i18n="set.blockTrackers"'));
  assert.ok(html.includes('data-i18n="set.blockTrackersHint"'));
  // Standardmaessig angehakt (Default true im Backend).
  assert.ok(/id="setLoginAutoDetect"[^>]*checked/.test(html));
  assert.ok(/id="setBlockTrackers"[^>]*checked/.test(html));

  const elemente = {};
  const felder = (id, wert) => {
    elemente[id] = { checked: false, value: wert === undefined ? '' : String(wert) };
    return elemente[id];
  };
  const login = felder('setLoginAutoDetect');
  const tracker = felder('setBlockTrackers');
  const auto = felder('setAutostart');
  const mini = felder('setStartMinimized');
  const hotkeys = felder('setGlobalHotkeys');
  const crash = felder('setCrashRestart');
  const restore = felder('setWebRestoreTabs');
  const sandbox = {
    document: { getElementById: (id) => elemente[id] || null },
    window: {},
    localStorage: { getItem: () => '1', setItem() {} },
    config: {},
    logError() {},
    webRestoreAktiv: () => true,
    console,
  };
  vm.createContext(sandbox);
  vm.runInContext(lies('js', 'settings', 'system.js'), sandbox, { filename: 'system.js' });
  // Fehlende Config-Werte -> Standard true.
  sandbox.config = {};
  sandbox.ladeSystemFelder();
  assert.strictEqual(login.checked, true);
  assert.strictEqual(tracker.checked, true);
  // Explizit false wird uebernommen.
  sandbox.config = { loginAutoDetect: false, blockTrackers: false };
  sandbox.ladeSystemFelder();
  assert.strictEqual(login.checked, false);
  assert.strictEqual(tracker.checked, false);
  // Speichern liefert beide Felder.
  login.checked = true; tracker.checked = false;
  const gespeichert = sandbox.sammleSystemFelder();
  assert.strictEqual(gespeichert.loginAutoDetect, true);
  assert.strictEqual(gespeichert.blockTrackers, false);
  assert.strictEqual(typeof gespeichert.crashRestart, 'boolean');
});

test('R3 i18n: neue Web-Nav- und Einstellungs-Texte DE/EN', () => {
  const neu = [
    'webnav.tabs', 'webnav.tabsTitle', 'webnav.tabsListLabel', 'webnav.tabsClose',
    'webnav.mute', 'webnav.unmute', 'webnav.activate', 'webnav.reload', 'webnav.close',
    'webnav.activateTab', 'webnav.reloadTab', 'webnav.closeTab', 'webnav.active', 'webnav.noTabs',
    'set.loginAutoDetect', 'set.loginAutoDetectHint', 'set.blockTrackers', 'set.blockTrackersHint',
  ];
  for (const k of neu) {
    assert.ok(de[k], 'de fehlt: ' + k);
    assert.ok(en[k], 'en fehlt: ' + k);
  }
  assert.strictEqual(de['set.loginAutoDetect'], 'Anmeldung automatisch per Bildvergleich erkennen');
  assert.strictEqual(de['webnav.mute'], 'Ton stummschalten');
  assert.strictEqual(de['webnav.unmute'], 'Ton einschalten');
  assert.strictEqual(de['set.blockTrackers'],
    'Tracking- und Werbedienste in eingebetteten Webseiten blockieren (kann einzelne Seitenfunktionen einschränken)');
  assert.ok(de['set.loginAutoDetectHint'].includes('Kalibrierung'));
  assert.ok(de['set.loginAutoDetectHint'].includes('eingemessene Position'));
  assert.ok(en['webnav.activateTab'].includes('{name}'));
  assert.ok(de['webnav.activateTab'].includes('{name}'));
});
