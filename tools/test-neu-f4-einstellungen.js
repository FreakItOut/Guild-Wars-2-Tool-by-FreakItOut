// ============================================================
// Runde 4 (1.4.0): Einstellungen und Vorschau-Ablauf mit injizierbarem api
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');

test('R4 Systemfelder: uiScale, Kontrast, Tracker, Budget und Auto-Login laden/speichern', () => {
  const elemente = {};
  const felder = (id, extra) => {
    elemente[id] = Object.assign({
      checked: false, value: '', innerHTML: '', textContent: '', dataset: {},
      classList: { add() {}, remove() {}, toggle() {} },
      addEventListener() {}, getAttribute() { return ''; }, setAttribute() {},
    }, extra || {});
    return elemente[id];
  };
  for (const id of ['setAutostart', 'setStartMinimized', 'setGlobalHotkeys', 'setCrashRestart',
    'setLoginAutoDetect', 'setBlockTrackers', 'setUiScale', 'setHighContrast',
    'setTrackerAllowlist', 'setWebMemoryBudget', 'setAutoLoginEnabled', 'setAutoLoginTime',
    'setAutoLoginAccount', 'setWebRestoreTabs', 'setAutoLoginStatus', 'setTrackerAllowlistInfo']) felder(id);
  let configStatus = null;
  const sandbox = {
    document: { getElementById: (id) => elemente[id] || null },
    window: { api: { scheduleStatus: async () => ({ enabled: true, time: '00:05', accountId: '', naechsteMs: Date.now() + 3600000 }) } },
    localStorage: { getItem: () => '1', setItem() {} },
    config: {
      uiScale: 120, highContrast: true, trackerAllowlist: ['Example.com', 'cdn.example.org'],
      webMemoryBudgetMb: 500, autoLoginEnabled: true, autoLoginTime: '7:30', autoLoginAccountId: 'a1',
      accounts: [{ id: 'a1', name: 'Main' }],
    },
    logError() {}, t: (k) => ({
      'set.trackerAllowlistInvalid': 'Ungueltig: {list}',
      'set.autoLoginAccountActive': 'Aktives Konto',
      'set.autoLoginNext': 'Naechste: {time}',
      'set.autoLoginOff': 'aus',
    }[k] || k), esc: (s) => String(s), webRestoreAktiv: () => true,
    console, setTimeout, clearTimeout,
  };
  vm.createContext(sandbox);
  vm.runInContext(lies('js', 'f4-logik.js') + '\n' + lies('js', 'settings', 'system.js'), sandbox, { filename: 'system.js' });
  sandbox.window.ladeSystemFelder();
  assert.strictEqual(elemente.setUiScale.value, '120');
  assert.strictEqual(elemente.setHighContrast.checked, true);
  assert.strictEqual(elemente.setTrackerAllowlist.value, 'example.com, cdn.example.org');
  assert.strictEqual(elemente.setWebMemoryBudget.value, '500');
  assert.strictEqual(elemente.setAutoLoginEnabled.checked, true);
  assert.strictEqual(elemente.setAutoLoginTime.value, '07:30');
  assert.strictEqual(elemente.setAutoLoginAccount.value, 'a1');
  elemente.setUiScale.value = '90';
  elemente.setHighContrast.checked = false;
  elemente.setTrackerAllowlist.value = 'Example.COM, https://foo.example/path, example.com, bad host';
  elemente.setWebMemoryBudget.value = '200';
  elemente.setAutoLoginTime.value = '23:59';
  const r = sandbox.window.sammleSystemFelder();
  assert.strictEqual(r.uiScale, 90);
  assert.strictEqual(r.highContrast, false);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(r.trackerAllowlist)), ['example.com', 'foo.example']);
  assert.ok(elemente.setTrackerAllowlistInfo.textContent.includes('bad host'));
  assert.strictEqual(r.webMemoryBudgetMb, 200);
  assert.strictEqual(r.autoLoginTime, '23:59');
  // Ungueltiges Budget blockiert.
  elemente.setWebMemoryBudget.value = '150';
  assert.strictEqual(sandbox.window.systemNeueFelderPruefen().ok, false);
  elemente.setWebMemoryBudget.value = '0';
  assert.strictEqual(sandbox.window.systemNeueFelderPruefen().ok, true);
});

test('R4 Vorschau: bestaetigenDialog mit Details, Abbruch und Fehlermeldung', async () => {
  const elemente = {};
  const texte = [];
  let antwort = true;
  const sandbox = {
    document: {
      getElementById: (id) => elemente[id] || null,
      querySelectorAll: () => [],
    },
    window: {
      api: {
        backupVorschau: async () => ({
          ok: true, dateien: 4, konten: ['Main', 'Alt'], configAenderungen: ['extraArgs', 'uiScale'],
          verschluesselt: true, typ: 'zip',
        }),
      },
    },
    t: (k) => ({
      'set.backupPreviewFiles': 'Dateien: {count}',
      'set.backupPreviewAccounts': 'Konten: {list}',
      'set.backupPreviewConfig': 'Einstellungen: {list}',
      'set.backupPreviewEncrypted': 'Verschluesselt: {value}',
      'set.backupPreviewNone': 'keine',
      'set.backupPreviewYes': 'ja',
      'set.backupPreviewNo': 'nein',
      'set.backupPreviewTitle': 'set.backupPreviewTitle',
    }[k] || k),
    bestaetigenDialog: async (text, opts) => { texte.push({ text, opts }); return antwort; },
    logError() {},
    console,
  };
  vm.createContext(sandbox);
  vm.runInContext(lies('js', 'f4-logik.js') + '\n' + lies('js', 'settings', 'vorschau.js'), sandbox, { filename: 'vorschau.js' });
  let info = { textContent: '' };
  sandbox.document.getElementById = (id) => (id === 'setBackupCloudHint' ? elemente.cloud || null : null);
  const r = await sandbox.window.backupVorschauVorRestore('ordner', 'pw', info);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(texte.length, 1);
  assert.ok(texte[0].text.includes('Dateien: 4'));
  assert.ok(texte[0].text.includes('Main, Alt'));
  assert.ok(texte[0].text.includes('extraArgs, uiScale'));
  assert.ok(texte[0].text.includes('Verschluesselt: ja'));
  assert.strictEqual(texte[0].opts.titel, 'set.backupPreviewTitle');
  antwort = false;
  const ab = await sandbox.window.backupVorschauVorRestore('ordner', 'pw', info);
  assert.strictEqual(ab.ok, false);
  assert.strictEqual(ab.abgebrochen, true);
  // Vorschau-Fehler zeigt Meldung und bestaetigt nicht.
  sandbox.window.api.backupVorschau = async () => ({ ok: false, fehler: 'PASSWORT_FALSCH' });
  const anzahlVorher = texte.length;
  const fehler = await sandbox.window.backupVorschauVorRestore('ordner', 'falsch', info);
  assert.strictEqual(fehler.ok, false);
  assert.strictEqual(texte.length, anzahlVorher);
  assert.strictEqual(info.textContent, 'set.backupPreviewWrongPass');
  // Cloud-Hinweis ein/aus.
  const cloud = { style: { display: 'none' } };
  elemente.cloud = cloud;
  sandbox.window.backupCloudHinweisAnwenden({ cloudPfad: true });
  assert.strictEqual(cloud.style.display, '');
  sandbox.window.backupCloudHinweisAnwenden({ cloudPfad: false });
  assert.strictEqual(cloud.style.display, 'none');
});
