// ============================================================
// Runde 2 (1.3.0): Eventtimer (ev:zeige, Favoriten-Reihenfolge)
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const evLogik = require('../js/eventtimer-logik.js');

test('R2 Eventtimer: Favoriten verschieben, Position setzen, Reihenfolge sortieren', () => {
  const liste = ['a', 'b', 'c'];
  assert.deepStrictEqual(evLogik.favoritenVerschieben(liste, 'b', -1), ['b', 'a', 'c']);
  assert.deepStrictEqual(evLogik.favoritenVerschieben(liste, 'b', 1), ['a', 'c', 'b']);
  assert.deepStrictEqual(evLogik.favoritenVerschieben(liste, 'a', -1), ['a', 'b', 'c']);
  assert.deepStrictEqual(evLogik.favoritenVerschieben(liste, 'c', 1), ['a', 'b', 'c']);
  assert.deepStrictEqual(evLogik.favoritenVerschieben(liste, 'fehlt', 1), ['a', 'b', 'c']);
  assert.deepStrictEqual(evLogik.favoritenVerschieben(null, 'a', 1), []);
  assert.deepStrictEqual(evLogik.favoritenAnPositionSetzen(liste, 'a', 'c'), ['b', 'c', 'a']);
  assert.deepStrictEqual(evLogik.favoritenAnPositionSetzen(liste, 'c', 'a'), ['c', 'a', 'b']);
  assert.deepStrictEqual(evLogik.favoritenAnPositionSetzen(liste, 'a', 'a'), ['a', 'b', 'c']);
  const ereignisse = [{ key: 'x' }, { key: 'b' }, { key: 'y' }, { key: 'a' }, { key: 'c' }];
  assert.deepStrictEqual(
    evLogik.favoritenReihenfolgeSortieren(ereignisse, ['c', 'a', 'b']).map(e => e.key),
    ['c', 'a', 'b', 'x', 'y']);
  // Die gespeicherte Reihenfolge bleibt unveraendert.
  assert.deepStrictEqual(liste, ['a', 'b', 'c']);
});

test('R2 Eventtimer: ev:zeige wechselt in den Event-Reiter und fokussiert die Liste', () => {
  const et = lies('js', 'eventtimer.js');
  assert.ok(/window\.api\.onEventZeige/.test(et), 'onEventZeige wird verdrahtet');
  assert.ok(/function eventReiterAktivieren/.test(et));
  assert.ok(/\.tab-btn\[data-view="events"\]/.test(et));
  assert.ok(/modalSchliessen/.test(et), 'offene Dialoge werden geschlossen');
  assert.ok(/evListe/.test(et) && /focus\(\)/.test(et), 'Eventliste wird fokussiert');
  assert.ok(et.indexOf("onEventZeige") < et.indexOf('function eventReiterAktivieren') + 2000);
});

test('R2 Eventtimer: Favoriten zeigen Drag & Drop und Pfeil-Knoepfe', async () => {
  const et = lies('js', 'eventtimer.js');
  assert.ok(/draggable="true"/.test(et), 'Favoriten-Zeile ist ziehbar');
  assert.ok(/data-ev-fav-hoch=/.test(et) && /data-ev-fav-runter=/.test(et));
  assert.ok(/aria-label="\$\{esc\(t\('ev\.favMoveUp'\)\)\}"/.test(et));
  assert.ok(/aria-label="\$\{esc\(t\('ev\.favMoveDown'\)\)\}"/.test(et));
  assert.ok(/verschiebeEvFavorit\(/.test(et) && /verschiebeEvFavoritAuf\(/.test(et));
  assert.ok(/setConfig\(\{ eventFavorites/.test(et), 'Reihenfolge wird in config.eventFavorites gespeichert');
  assert.ok(/gruppe === 'fav'/.test(et) && /favoritenReihenfolgeSortieren/.test(et),
    'nur der Favoriten-Filter nutzt die eigene Reihenfolge');
  const start = lies('js', 'start.js');
  assert.ok(/dragstart/.test(start) && /dragover/.test(start) && /drop/.test(start));
  assert.ok(/data-ev-fav-hoch/.test(start) && /data-ev-fav-runter/.test(start));
  // Verschiebe-Aufruf mit gemocktem api.
  let gespeichert = null;
  const sandbox = {
    t: (k) => k,
    currentLang: 'de',
    EV_DATEN: [],
    config: { eventFavorites: ['a', 'b'] },
    window: { api: { setConfig: async (p) => { gespeichert = p; return p; } } },
    document: { getElementById: () => null },
    console,
    setTimeout, clearTimeout, setInterval, clearInterval,
  };
  vm.createContext(sandbox);
  vm.runInContext(lies('js', 'eventtimer-logik.js') + '\n' + et, sandbox, { filename: 'eventtimer.js' });
  await vm.runInContext("verschiebeEvFavorit('a', 1)", sandbox);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(gespeichert)), { eventFavorites: ['b', 'a'] });
  await vm.runInContext("verschiebeEvFavoritAuf('b', 'a')", sandbox);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(gespeichert)), { eventFavorites: ['a', 'b'] });
  const html = lies('index.html');
  assert.ok(/id="evListe"[^>]*tabindex="-1"/.test(html));
});
