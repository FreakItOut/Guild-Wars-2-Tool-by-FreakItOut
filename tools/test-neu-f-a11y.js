// ============================================================
// Ausbau 1.3: Barrierefreiheit und Tastatur
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');

function luminanz(hex) {
  const h = String(hex).replace('#', '');
  const teile = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
    .map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * teile[0] + 0.7152 * teile[1] + 0.0722 * teile[2];
}
function kontrast(a, b) {
  const x = luminanz(a), y = luminanz(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

test('A11y: Icon-Knoepfe in der Kopf- und Web-Leiste haben aria-label', () => {
  const html = lies('index.html');
  for (const id of ['btnPalette', 'btnThemeToggle', 'btnCopyApiKey', 'tabPrev', 'tabNext',
    'dashRefresh', 'dailyRefresh', 'webNavBack', 'webNavForward', 'webNavReload',
    'webNavHome', 'webNavExternal', 'setupExePick', 'setupBlishPick',
    'setGw2ExePick', 'setBlishExePick']) {
    const m = new RegExp('<button[^>]*id="' + id + '"[^>]*>').exec(html);
    assert.ok(m, 'Knopf fehlt: ' + id);
    assert.ok(/aria-label="[^"]+"/.test(m[0]) && /data-i18n-aria-label="[^"]+"/.test(m[0]),
      id + ' hat kein uebersetztes aria-label');
  }
  // Generierte Web-Knoepfe bekommen aria-label in browsers.js.
  const br = lies('js', 'browsers.js');
  assert.ok(/knopf\.dataset\.i18nAriaLabel = sprachschluessel/.test(br));
  assert.ok(/setAttribute\('aria-label', symbol\)/.test(br));
  assert.ok(/data-i18n-aria-label/.test(lies('js', 'i18n.js')));
});

test('A11y: Dialoge haben role, aria-modal, labelledby und Fokusfalle', () => {
  const html = lies('index.html');
  for (const id of ['shortcutModal', 'passModal', 'confirmModal', 'licenseModal',
    'accountModal', 'setupModal', 'settingsModal', 'lockScreen']) {
    const m = new RegExp('<div id="' + id + '"[^>]*>').exec(html);
    assert.ok(m, 'Dialog fehlt: ' + id);
    assert.ok(/role="dialog"/.test(m[0]) && /aria-modal="true"/.test(m[0]),
      id + ': role/aria-modal fehlt');
    assert.ok(/aria-labelledby="[^"]+"/.test(m[0]), id + ': aria-labelledby fehlt');
  }
  for (const id of ['shortcutModal', 'passModal', 'confirmModal', 'licenseModal',
    'accountModal', 'setupModal', 'settingsModal', 'lockScreen']) {
    const m = new RegExp('<div id="' + id + '"[^>]*>').exec(html);
    assert.ok(/aria-describedby="[^"]+"/.test(m[0]), id + ': aria-describedby fehlt');
  }
  const modals = lies('js', 'core', 'modals.js');
  assert.ok(/function fokusierbareElemente/.test(modals));
  assert.ok(/function fokusFalleBehandeln/.test(modals));
  assert.ok(/_modalFokusVorher\.set\(modal, vorher\)/.test(modals));
  assert.ok(/_modalFokusVorher\.get\(modal\)/.test(modals));
  assert.ok(/e\.key !== 'Tab'/.test(modals) && /e\.key !== 'Escape'/.test(modals));
});

test('A11y: Fokusfalle haelt Tab und Shift+Tab im Dialog', () => {
  const modals = lies('js', 'core', 'modals.js');
  const sandbox = {
    document: { addEventListener() {}, activeElement: null, querySelectorAll: () => [] },
    window: {},
    logError: () => {},
    confirm: () => true,
    Event: function () {},
    setTimeout,
  };
  vm.createContext(sandbox);
  vm.runInContext(modals, sandbox, { filename: 'modals.js' });
  const falle = vm.runInContext('fokusFalleBehandeln', sandbox);
  const feldA = { disabled: false, tabIndex: 0, offsetParent: {}, focused: false, focus() { this.focused = true; } };
  const feldB = { disabled: false, tabIndex: 0, offsetParent: {}, focused: false, focus() { this.focused = true; } };
  const container = {
    querySelectorAll: () => [feldA, feldB],
    contains: (el) => el === feldA || el === feldB,
  };
  sandbox.document.activeElement = feldB;
  const e1 = { key: 'Tab', shiftKey: false, prevented: false, preventDefault() { this.prevented = true; } };
  assert.strictEqual(falle(container, e1), true);
  assert.ok(e1.prevented && feldA.focused, 'Tab am letzten Feld springt zum ersten');
  sandbox.document.activeElement = feldA;
  const e2 = { key: 'Tab', shiftKey: true, prevented: false, preventDefault() { this.prevented = true; } };
  assert.strictEqual(falle(container, e2), true);
  assert.ok(e2.prevented && feldB.focused, 'Shift+Tab am ersten Feld springt zum letzten');
  sandbox.document.activeElement = feldA;
  const e3 = { key: 'Tab', shiftKey: false, prevented: false, preventDefault() { this.prevented = true; } };
  assert.strictEqual(falle(container, e3), false, 'mitten im Dialog greift die Falle nicht ein');
});

test('A11y: Live-Bereiche, aria-expanded und aufklappbare Menues', () => {
  const html = lies('index.html');
  for (const id of ['setUpdateInfo', 'setBackupSelftestInfo', 'setVollInfo',
    'setLockStatus', 'setLockInfo', 'evUpdated', 'evOwnInfo']) {
    const m = new RegExp('id="' + id + '"[^>]*>').exec(html);
    assert.ok(m && /aria-live="polite"/.test(m[0]), id + ': aria-live=polite fehlt');
  }
  assert.ok(/id="lockFehler"[^>]*aria-live="assertive"/.test(html));
  const alertJs = lies('js', 'alerts.js');
  assert.ok(/id="alertInfo"[^>]*aria-live="polite"/.test(alertJs));
  const br = lies('js', 'browsers.js');
  assert.ok(/aria-controls', 'alertKarte tpKarte itemKarte'/.test(br));
  assert.ok(/aria-expanded/.test(br) && /aria-expanded/.test(lies('js', 'core', 'konto.js')));
  // Karten-Buttons sind echte Buttons (keine div-Klickfallen).
  const konto = lies('js', 'core', 'konto.js');
  assert.ok(/<button class="btn btn-primary btn-sm" data-action="start"/.test(konto));
  assert.ok(/<summary[^>]*aria-label=/.test(konto));
  // Reiterleiste: aktiver Reiter markiert aria-current.
  assert.ok(/aria-current="page"/.test(html));
  assert.ok(/setAttribute\('aria-current', 'page'\)/.test(lies('js', 'start.js')));
});

test('A11y: Fokusring, reduzierte Bewegung und Kontrast', () => {
  const css = lies('styles.css');
  assert.ok(/:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--accent-2\)/.test(css),
    'sichtbarer Fokusring in Theme-Farbe');
  assert.ok(/input:focus-visible/.test(css) && /textarea:focus-visible/.test(css)
    && /summary:focus-visible/.test(css), 'alle Bedienelemente haben Fokusring');
  const rm = /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\n\}/.exec(css);
  assert.ok(rm, 'prefers-reduced-motion fehlt');
  assert.ok(/animation-duration:\s*\.001ms|animation:\s*none/.test(rm[1]));
  assert.ok(/transition-duration:\s*\.001ms|transition:\s*none/.test(rm[1]));
  // Kontrast der Grau-Texte (WCAG AA 4.5:1) auf dunklen und hellen Flaechen.
  assert.ok(kontrast('#98a2ac', '#0b0c0e') >= 4.5);
  assert.ok(kontrast('#98a2ac', '#181b20') >= 4.5);
  assert.ok(kontrast('#98a2ac', '#0e1013') >= 4.5);
  assert.ok(kontrast('#56606c', '#eef1f4') >= 4.5);
  assert.ok(kontrast('#56606c', '#ffffff') >= 4.5);
  // Status unterscheidet sich nicht nur ueber Farbe: Badges tragen Text.
  const de = JSON.parse(lies('lang', 'de.json'));
  for (const k of ['status.running', 'status.ready', 'status.error', 'status.crashed']) {
    const [a, b] = k.split('.');
    assert.ok(de[a] && de[a][b], 'Statustext fehlt: ' + k);
  }
});
