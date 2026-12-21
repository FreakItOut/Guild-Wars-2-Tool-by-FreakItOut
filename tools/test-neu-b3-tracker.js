// ============================================================
// Ausbau 1.3 Runde 2 Nachtrag: Tracking-/Werbeblocker
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const tracker = require('../electron/tracker.js');
const config = require('../electron/config.js');

test('neu-b3-tracker: bekannte Tracker und Subdomains werden erkannt', () => {
  const blockiert = [
    'https://www.google-analytics.com/analytics.js',
    'https://ssl.google-analytics.com/collect',
    'https://www.googletagmanager.com/gtm.js?id=GTM-1',
    'https://googleads.g.doubleclick.net/pagead/ads',
    'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js',
    'https://www.googleadservices.com/pagead/conversion/1/',
    'https://connect.facebook.net/en_US/sdk.js',
    'https://facebook.net/en_US/sdk.js',
    'https://sb.scorecardresearch.com/beacon.js',
    'https://static.hotjar.com/c/hotjar.js',
    'https://www.clarity.ms/tag/abc',
    'https://bat.bing.com/action/0',
    'https://static.ads-twitter.com/uwt.js',
    'https://ads-twitter.com/uwt.js',
    'https://c.amazon-adsystem.com/aax2/apstag.js',
    'https://static.criteo.net/js/ld/ld.js',
    'https://criteo.com/foo',
    'https://cdn.taboola.com/libtrc/x',
    'https://widgets.outbrain.com/outbrain.js',
    'https://pixel.quantserve.com/pixel',
    'https://ib.adnxs.com/ttj',
    'https://yandex.ru/metrika/watch.js',
    'https://www.yandex.ru/metrika/tag.js',
    'https://mc.yandex.ru/metrika/tag.js',
    'HTTPS://WWW.GOOGLE-ANALYTICS.COM/ANALYTICS.JS',
  ];
  for (const url of blockiert) assert.strictEqual(tracker.istTrackerUrl(url), true, 'nicht blockiert: ' + url);
});

test('neu-b3-tracker: normale GW2-/allgemeine Seiten werden nicht blockiert', () => {
  const erlaubt = [
    'https://www.guildwars2.com/en/',
    'https://api.guildwars2.com/v2/items?ids=1',
    'https://wiki.guildwars2.com/wiki/Main_Page',
    'https://www.google.com/search?q=gw2',
    'https://mail.google.com/mail/u/0/',
    'https://www.youtube.com/watch?v=abc',
    'https://github.com/FreakItOut/Guild-Wars-2-Tool-by-FreakItOut',
    'https://api.github.com/repos/FreakItOut/Guild-Wars-2-Tool-by-FreakItOut/releases/latest',
    'https://discord.com/api/webhooks/1/abc',
    'https://yandex.ru/maps/',
    'https://www.facebook.com/guildwars2',
    'https://notgoogle-analytics.com/',
    'https://google-analytics.com.evil.example/x',
    'https://evilgoogle-analytics.com/x',
    'http://localhost:3000/',
  ];
  for (const url of erlaubt) assert.strictEqual(tracker.istTrackerUrl(url), false, 'faelschlich blockiert: ' + url);
  for (const url of ['', null, undefined, 'keine url', 'ftp://google-analytics.com/x', 'javascript:alert(1)', 'data:text/plain,hi']) {
    assert.strictEqual(tracker.istTrackerUrl(url), false, 'ungueltige URL: ' + String(url));
  }
});

test('neu-b3-tracker: Session-Handler blockiert nur Tracker und nur einmal pro Session', () => {
  let handler = null;
  let registrierungen = 0;
  const session = {
    webRequest: {
      onBeforeRequest: (fn) => { registrierungen++; handler = fn; },
    },
  };
  const logs = { hinweise: [], trotz: [] };
  const log = {
    logHinweis: (kontext, text) => logs.hinweise.push([kontext, text]),
    trotz: (e, kontext) => logs.trotz.push([kontext, e.message]),
  };
  let blockAktiv = true;
  const loadConfig = () => ({ blockTrackers: blockAktiv });
  assert.strictEqual(tracker.registriereTrackerSchutz(session, { loadConfig, log }), true);
  assert.strictEqual(tracker.registriereTrackerSchutz(session, { loadConfig, log }), false);
  assert.strictEqual(registrierungen, 1);

  function frage(url) {
    return new Promise((resolve) => {
      let antwort = null;
      handler({ url }, (wert) => { antwort = wert; resolve(wert); });
      assert.ok(antwort !== null);
    });
  }
  return (async () => {
    assert.deepStrictEqual(await frage('https://www.google-analytics.com/analytics.js'), { cancel: true });
    assert.deepStrictEqual(await frage('https://www.guildwars2.com/'), {});
    assert.deepStrictEqual(await frage('https://api.guildwars2.com/v2/items'), {});
    blockAktiv = false;
    assert.deepStrictEqual(await frage('https://www.google-analytics.com/analytics.js'), {});
    blockAktiv = true;
    assert.deepStrictEqual(await frage('https://connect.facebook.net/en_US/sdk.js'), { cancel: true });
    // Log nicht spammen: nur ein Hinweis im selben Zeitfenster.
    assert.ok(logs.hinweise.length >= 1 && logs.hinweise.length <= 1);
    assert.strictEqual(logs.hinweise[0][0], 'tracker.block');
  })();
});

test('neu-b3-tracker: Fehler in loadConfig blockieren nicht', async () => {
  let handler = null;
  const session = { webRequest: { onBeforeRequest: (fn) => { handler = fn; } } };
  const logs = [];
  const log = { logHinweis: () => {}, trotz: (e, k) => logs.push([k, e.message]) };
  tracker.registriereTrackerSchutz(session, { loadConfig: () => { throw new Error('kaputt'); }, log });
  const antwort = await new Promise((resolve) => handler({ url: 'https://www.google-analytics.com/x' }, resolve));
  assert.deepStrictEqual(antwort, {});
  assert.ok(logs.some(x => x[0] === 'tracker.schutz'));
  // Ohne passende Session still false.
  assert.strictEqual(tracker.registriereTrackerSchutz(null, {}), false);
});

test('neu-b3-tracker: Config-Default und Verdrahtung nur in der Webview-Session', () => {
  assert.strictEqual(config.DEFAULT_CONFIG.blockTrackers, true);
  const main = fs.readFileSync(path.join(__dirname, '..', 'electron', 'main.js'), 'utf8');
  assert.match(main, /require\('\.\/tracker'\)\.registriereTrackerSchutz\(contents\.session/);
  const start = main.indexOf("if (contents.getType() === 'webview')");
  const pos = main.indexOf('registriereTrackerSchutz(contents.session');
  assert.ok(start > 0 && pos > start);
  // Der Handler haengt an der Session der Webview, nicht am defaultSession.
  assert.ok(!/registriereTrackerSchutz\(session\.defaultSession/.test(main));
});
