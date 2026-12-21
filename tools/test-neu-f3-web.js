// ============================================================
// Runde 3 (1.3.0): Web-Nav Stummschaltung und Reiter-Uebersicht
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const ws = require('../js/web-sitzung.js');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');

test('R3 Web: Stummschalt-Zustand lesen, schreiben und umschalten', () => {
  assert.strictEqual(ws.WEB_MUTE_KEY, 'gw2-web-mute');
  assert.deepStrictEqual(ws.webMuteLesen('', ['farm']), {});
  assert.deepStrictEqual(ws.webMuteLesen('{kaputt', ['farm']), {});
  assert.deepStrictEqual(ws.webMuteLesen('{"farm":true,"trade":false,"x":true}', ['farm', 'trade']),
    { farm: true });
  assert.deepStrictEqual(ws.webMuteLesen('{"farm":1,"trade":true}'), { trade: true });
  assert.strictEqual(ws.webMuteText({ farm: true, trade: false, weg: true }, ['farm', 'trade']),
    '{"farm":true}');
  assert.strictEqual(ws.webMuteText(null), '{}');
  // Standard ist nicht stumm.
  assert.strictEqual(ws.webMuteIstStumm({}, 'farm'), false);
  assert.strictEqual(ws.webMuteIstStumm({ farm: true }, 'farm'), true);
  const an = ws.webMuteSetzen({}, 'farm', true);
  assert.deepStrictEqual(an, { farm: true });
  const aus = ws.webMuteSetzen(an, 'farm', false);
  assert.deepStrictEqual(aus, {});
  assert.deepStrictEqual(ws.webMuteUmschalten({}, 'farm'), { farm: true });
  assert.deepStrictEqual(ws.webMuteUmschalten({ farm: true }, 'farm'), {});
});

test('R3 Web: Tab-Liste aus Session/Zustand inkl. Aktivieren und Schliessen', () => {
  const tabs = [
    { prefix: 'own', titel: 'sec.ownSites' },
    { prefix: 'farm', titel: 'sec.farming' },
    { prefix: 'trade', titel: 'sec.trading' },
  ];
  assert.deepStrictEqual(
    ws.webTabListeBauen(['trade', 'farm', 'weg'], tabs, 'farm'),
    [
      { prefix: 'farm', titel: 'sec.farming', aktiv: true },
      { prefix: 'trade', titel: 'sec.trading', aktiv: false },
    ]);
  assert.deepStrictEqual(ws.webTabListeBauen([], tabs, ''), []);
  // Schliessen eines inaktiven Reiters laesst den aktiven unberuehrt.
  assert.deepStrictEqual(ws.webTabSchliessenLogik(['farm', 'trade'], 'farm', 'trade'),
    { offen: ['farm'], aktiv: 'farm' });
  // Schliessen des aktiven Reiters waehlt den naechsten offenen.
  assert.deepStrictEqual(ws.webTabSchliessenLogik(['farm', 'trade'], 'farm', 'farm'),
    { offen: ['trade'], aktiv: 'trade' });
  // Letzter Reiter: kein aktiver Web-Reiter mehr.
  assert.deepStrictEqual(ws.webTabSchliessenLogik(['farm'], 'farm', 'farm'),
    { offen: [], aktiv: '' });
  // Unbekannter Reiter aendert nichts.
  assert.deepStrictEqual(ws.webTabSchliessenLogik(['farm'], 'farm', 'weg'),
    { offen: ['farm'], aktiv: 'farm' });
  // Aktivieren nimmt einen Reiter auf und setzt ihn aktiv.
  assert.deepStrictEqual(ws.webTabAktivierenLogik(['farm'], 'trade'),
    { offen: ['farm', 'trade'], aktiv: 'trade' });
  assert.deepStrictEqual(ws.webTabAktivierenLogik(['farm', 'farm'], 'farm'),
    { offen: ['farm'], aktiv: 'farm' });
});

test('R3 Web: DOM und Verdrahtung fuer Mute und Reiter-Uebersicht', () => {
  const html = lies('index.html');
  const mute = /<button[^>]*id="webNavMute"[^>]*>/.exec(html);
  assert.ok(mute, 'Stummschalt-Knopf fehlt');
  assert.ok(/aria-pressed="false"/.test(mute[0]));
  assert.ok(/aria-label="[^"]+"/.test(mute[0]) && /data-i18n-aria-label="webnav\.mute"/.test(mute[0]));
  assert.ok(/data-i18n-title="webnav\.mute"/.test(mute[0]));
  assert.ok(/class="[^"]*mute-slash/.test(html), 'Lautsprecher-Icon mit Schraegstrich');
  const tabsBtn = /<button[^>]*id="webNavTabs"[^>]*>/.exec(html);
  assert.ok(tabsBtn, 'Knopf fuer offene Web-Reiter fehlt');
  assert.ok(/aria-expanded="false"/.test(tabsBtn[0]));
  assert.ok(/aria-controls="webTabPopover"/.test(tabsBtn[0]));
  assert.ok(/aria-haspopup="dialog"/.test(tabsBtn[0]));
  assert.ok(/id="webTabPopover"[^>]*class="web-tab-popover hidden"[^>]*role="dialog"/.test(html));
  assert.ok(/id="webTabListe"[^>]*aria-label="[^"]+"/.test(html));
  assert.ok(/id="webTabPopoverClose"[^>]*aria-label="[^"]+"/.test(html));

  const nav = lies('js', 'web-navigation.js');
  assert.ok(/function webNavMuteUmschalten/.test(nav));
  assert.ok(/setAudioMuted\(stumm\)/.test(nav), 'nutzt setAudioMuted');
  assert.ok(/typeof wv\.setAudioMuted === 'function'/.test(nav), 'defensiv bei fehlendem setAudioMuted');
  assert.ok(/WEB_MUTE_KEY/.test(nav) && /localStorage\.setItem\(webMuteSpeicherKey\(\)/.test(nav));
  assert.ok(/function wendeWebMuteAn/.test(nav));
  assert.ok(/function webTabListeAktualisieren/.test(nav));
  assert.ok(/function webTabUebersichtOeffnen/.test(nav));
  assert.ok(/function webTabUebersichtSchliessen/.test(nav));
  assert.ok(/function webTabAktivieren/.test(nav));
  assert.ok(/function webTabNeuLaden/.test(nav));
  assert.ok(/function webTabSchliessen/.test(nav));
  assert.ok(/e\.key !== 'Escape'/.test(nav) && /webTabUebersichtSchliessen\(true\)/.test(nav),
    'Escape schliesst und setzt den Fokus zurueck');
  assert.ok(/setAttribute\('aria-expanded', 'true'\)/.test(nav));
  assert.ok(/setAttribute\('aria-expanded', 'false'\)/.test(nav));
  assert.ok(/data-web-tab-action/.test(nav));
  assert.ok(/entladeWebview\(wv, true\)/.test(nav), 'Schliessen entlaedt ueber die bestehende Logik');
  assert.ok(/webSitzungSpeichernJetzt/.test(nav), 'Sitzung wird beim Schliessen sofort gespeichert');
  assert.ok(/webSitzungAktualisieren/.test(nav));

  const br = lies('js', 'browsers.js');
  assert.ok(/wendeWebMuteAn\(wv, tab\.prefix\)/.test(br), 'Mute beim Erzeugen anwenden');
  assert.ok(/wendeWebMuteAn\(wv, prefix\)/.test(br), 'Mute beim Einrichten/Reaktivieren anwenden');
  const core = lies('js', 'core', 'webviews.js');
  assert.ok(/function entladeWebview\(wv, erzwingen\)/.test(core));
  assert.ok(/if \(erzwingen && _aktiverWebview === wv\) _aktiverWebview = null/.test(core));
});
