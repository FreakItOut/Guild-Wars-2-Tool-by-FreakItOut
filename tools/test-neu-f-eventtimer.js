// ============================================================
// Ausbau 1.3: Eventtimer (Filter, Vorwarnzeit je Ereignis)
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const de = JSON.parse(lies('lang', 'de.json'));
const en = JSON.parse(lies('lang', 'en.json'));

function ladeEventtimer() {
  const quelltext = lies('js', 'eventtimer.js');
  let gespeichert = null;
  const sandbox = {
    t: (k) => ({
      'acc.hoursMinutes': '{h} Std. {m} Min.',
      'acc.minutesOnly': '{m} Min.',
    }[k] || k),
    currentLang: 'de',
    EV_DATEN: [],
    config: { eventLeads: {} },
    window: {
      api: {
        setConfig: async (p) => { gespeichert = p; return Object.assign({}, sandbox.config, p); },
      },
    },
    document: { getElementById: () => null },
    console,
    setTimeout, clearTimeout, setInterval, clearInterval,
  };
  vm.createContext(sandbox);
  vm.runInContext(quelltext, sandbox, { filename: 'eventtimer.js' });
  return { sandbox, gespeichert: () => gespeichert };
}

test('Eventtimer: Filter Alle/Favoriten/Eigene ist im HTML und Code', () => {
  const html = lies('index.html');
  assert.ok(/id="evGruppe"/.test(html), 'Gruppen-Auswahl vorhanden');
  assert.ok(/<option value="all"[^>]*data-i18n="ev\.groupAll"/.test(html));
  assert.ok(/<option value="fav"[^>]*data-i18n="ev\.groupFav"/.test(html));
  assert.ok(/<option value="own"[^>]*data-i18n="ev\.groupOwn"/.test(html));
  assert.ok(/data-i18n-aria-label="ev\.groupLabel"/.test(html));
  const et = lies('js', 'eventtimer.js');
  assert.ok(/document\.getElementById\('evGruppe'\)/.test(et));
  assert.ok(/gruppe === 'fav' && !istEvFavorit\(e\.key\)/.test(et),
    'Favoriten-Filter nutzt die bestehende Sternfunktion');
  assert.ok(/gruppe === 'own' && !String\(e\.key \|\| ''\)\.startsWith\('eigen:'\)/.test(et),
    'Eigene-Filter nutzt die eigenen Ereignisse');
  const start = lies('js', 'start.js');
  assert.ok(/'evGruppe'/.test(start), 'Filter ist verdrahtet');
});

test('Eventtimer: Vorwarnzeit wird je Ereignis gespeichert', async () => {
  const { sandbox, gespeichert } = ladeEventtimer();
  const lead = vm.runInContext('eventLead', sandbox);
  for (const m of [0, 5, 10, 15, 30]) {
    sandbox.config = { eventLeads: { 'Shadow Behemoth|Queensdale': m } };
    assert.strictEqual(lead('Shadow Behemoth|Queensdale'), m, 'Lead ' + m);
  }
  sandbox.config = { eventLeads: { 'a|b': 99 } };
  assert.strictEqual(lead('a|b'), 0, 'ungueltiger Wert gilt als aus');
  sandbox.config = { eventLeads: {} };
  assert.strictEqual(lead('fehlt'), 0);
  const speichern = vm.runInContext('speichereEventLead', sandbox);
  await speichern('Shadow Behemoth|Queensdale', 15);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(gespeichert())),
    { eventLeads: { 'Shadow Behemoth|Queensdale': 15 } });
  // Aus (0) wird ebenfalls gespeichert, damit der Eintrag den globalen Wert ersetzt.
  await speichern('Shadow Behemoth|Queensdale', 0);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(gespeichert())),
    { eventLeads: { 'Shadow Behemoth|Queensdale': 0 } });
});

test('Eventtimer: Lead-Auswahl in der Liste und Texte DE/EN', () => {
  const et = lies('js', 'eventtimer.js');
  assert.ok(/EV_LEAD_MINUTEN = \[0, 5, 10, 15, 30\]/.test(et));
  assert.ok(/data-ev-lead=/.test(et), 'Auswahl je Ereigniszeile');
  assert.ok(/ev\.leadLabel/.test(et));
  assert.ok(/speichereEventLead/.test(et));
  const start = lies('js', 'start.js');
  assert.ok(/data-ev-lead/.test(start), 'change-Handler speichert die Auswahl');
  for (const k of ['ev.groupLabel', 'ev.groupAll', 'ev.groupFav', 'ev.groupOwn',
    'ev.leadLabel', 'ev.leadOff', 'ev.lead5', 'ev.lead10', 'ev.lead15', 'ev.lead30']) {
    const [a, b] = k.split('.');
    assert.ok(de[a] && de[a][b], 'de fehlt: ' + k);
    assert.ok(en[a] && en[a][b], 'en fehlt: ' + k);
  }
  // Die bestehenden Kuerzel/Funktionen bleiben erhalten.
  const kurz = lies('js', 'shortcuts.js');
  assert.ok(/evSuche/.test(kurz), 'Strg+F fokussiert weiterhin die Suche');
});
