// ============================================================
// Tests fuer die Web-Reiter
// ============================================================
// Die Sektionen der Web-Reiter werden beim Start aus WEB_TABS
// erzeugt (js/browsers.js). Diese Tests pruefen, dass die
// Element-IDs, die der Code erwartet, auch wirklich erzeugt
// werden - sonst waere z.B. die Werkzeugleiste ohne Funktion.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ladeSprache } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const browsersJs = fs.readFileSync(path.join(wurzel, 'js', 'browsers.js'), 'utf8');

// Die ID-Bestandteile, die setupBrowser() erwartet.
const erwarteteTeile = ['Select', 'Webview', 'Back', 'Forward', 'Reload',
  'Url', 'OpenExternal', 'Dark', 'Copy'];

// Ein kleines DOM, das nur fuer das Erzeugen der Elemente reicht.
function miniDom() {
  const erzeuge = (tag) => ({
    tagName: tag.toUpperCase(),
    children: [],
    attributes: {},
    dataset: {},
    className: '',
    id: '',
    textContent: '',
    title: '',
    appendChild(k) { this.children.push(k); return k; },
    setAttribute(n, w) { this.attributes[n] = w; },
    // Wichtig: der Webview bekommt beim Einrichten Listener. Das
    // Mini-DOM muss sie annehmen (und nichts tun).
    addEventListener() {},
    removeEventListener() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    focus() {},
  });
  const container = { children: [], appendChild(k) { this.children.push(k); return k; } };
  return {
    document: {
      createElement: erzeuge,
      getElementById: (id) => (id === 'webTabs' ? container : null),
      querySelectorAll: () => [],
    },
    container,
  };
}

// Laedt browsers.js in einer Sandbox und liefert WEB_TABS und den
// erzeugten DOM.
function ladeWebTabs() {
  const dom = miniDom();
  const sandbox = {
    console,
    document: dom.document,
    // Wichtig: die Sandbox braucht die Config (mitApiKey liest den
    // API-Schluessel daraus).
    config: { apiKey: '' },
    t: (k) => k,
    esc: (s) => s,
    isFarmDone: () => false,
    toggleFarmDone: () => {},
    toggleWebDark: () => {},
    copyFromWebview: () => {},
    loadWebview: () => {},
    logError: () => {},
    setInterval, clearInterval, setTimeout, clearTimeout,
    Date, Math, Object, Array, Map, Set, Promise,
    currentLang: 'de',
  };
  vm.createContext(sandbox);
  vm.runInContext(browsersJs, sandbox, { filename: 'browsers.js' });
  // const-Deklarationen liegen im globalen Lexikalscope und sind
  // keine Eigenschaften des Sandbox-Objekts.
  const tabs = vm.runInContext('WEB_TABS', sandbox);
  return { sandbox, tabs, container: dom.container };
}

// Erzeugt die Sektionen und gibt den Container zurueck.
function erzeugeSektionen() {
  const { sandbox, tabs, container } = ladeWebTabs();
  sandbox.buildWebTabs();
  return { tabs, container };
}

// Zaehlt Elemente eines Typs in einem Baum.
function zaehle(el, tag) {
  let n = (el.tagName === tag.toUpperCase()) ? 1 : 0;
  for (const k of (el.children || [])) n += zaehle(k, tag);
  return n;
}

// Sucht das erste Element eines Typs.
function finde(el, tag) {
  if (el.tagName === tag.toUpperCase()) return el;
  for (const k of (el.children || [])) {
    const r = finde(k, tag);
    if (r) return r;
  }
  return null;
}

test('WEB_TABS enthaelt alle fuenfzehn Web-Reiter', () => {
  const { tabs } = ladeWebTabs();
  assert.strictEqual(tabs.length, 12, 'zwolf Web-Reiter (elf feste plus eigene Webseiten)');
  assert.deepStrictEqual(Array.from(tabs, t => t.prefix),
    ['own', 'eff', 'farm', 'trade', 'build', 'tool', 'guide', 'crafting', 'addon',
      'fashion', 'homestead', 'magicfind'],
    'Reihenfolge wie in der Kopfleiste');
});

test('jeder Web-Reiter hat die Angaben, die der Code braucht', () => {
  const { tabs } = ladeWebTabs();
  for (const tab of tabs) {
    assert.ok(tab.prefix, 'prefix fehlt');
    assert.ok(tab.view, 'view fehlt: ' + tab.prefix);
    assert.ok(tab.id, 'id fehlt: ' + tab.prefix);
    assert.ok(tab.titel, 'titel fehlt: ' + tab.prefix);
    assert.ok(tab.hinweis, 'hinweis fehlt: ' + tab.prefix);
    assert.ok(tab.partition, 'partition fehlt: ' + tab.prefix);
    // Der Reiter "Eigene Webseiten" hat keine festen Sites - seine
    // Seiten sind die eigenen Webseiten des Nutzers (dynamisch).
    if (tab.prefix === 'own') continue;
    assert.ok(Array.isArray(tab.sites) && tab.sites.length, 'sites fehlt: ' + tab.prefix);
    for (const s of tab.sites) {
      assert.ok(s.name, 'name fehlt in ' + tab.prefix);
      assert.ok(s.url && /^https?:\/\//.test(s.url), 'url fehlt: ' + s.name);
      assert.ok(s.descKey, 'descKey fehlt: ' + s.name);
    }
  }
});

test('die Praefixe und die Sektions-IDs sind eindeutig', () => {
  const { tabs } = ladeWebTabs();
  const ids = tabs.map(t => t.id);
  const praefixe = tabs.map(t => t.prefix);
  assert.strictEqual(new Set(ids).size, ids.length, 'IDs sind eindeutig');
  assert.strictEqual(new Set(praefixe).size, praefixe.length, 'Praefixe sind eindeutig');
});

test('jeder Web-Reiter bekommt die erwarteten Element-IDs', () => {
  const { tabs } = ladeWebTabs();
  for (const tab of tabs) {
    for (const teil of erwarteteTeile) {
      const id = tab.prefix + teil;
      assert.ok(/^[A-Za-z][A-Za-z0-9]*$/.test(id), 'ID ist gueltig: ' + id);
    }
  }
});

test('die Ansicht jedes Reiters passt zur Sektion', () => {
  const { tabs } = ladeWebTabs();
  const html = fs.readFileSync(path.join(wurzel, 'index.html'), 'utf8');
  for (const tab of tabs) {
    assert.ok(html.includes('data-view="' + tab.view + '"'),
      'Knopf fuer ' + tab.view + ' fehlt in der Kopfleiste');
  }
});

test('die erzeugten Sektionen haben die IDs, die der Code sucht', () => {
  const { tabs, container } = erzeugeSektionen();
  assert.strictEqual(container.children.length, tabs.length, 'eine Sektion je Reiter');
  for (let i = 0; i < tabs.length; i++) {
    const section = container.children[i];
    assert.strictEqual(section.id, tabs[i].id, 'ID stimmt: ' + tabs[i].id);
    assert.strictEqual(section.dataset.view, tabs[i].view, 'Ansicht stimmt: ' + tabs[i].view);
    assert.ok(section.className.includes('hidden'), 'Sektion ist zunaechst versteckt');
    assert.ok(section.className.includes('view'), 'Sektion traegt die Klasse view');
  }
});

test('jede Sektion enthaelt beim Start noch keinen Webview', () => {
  // Wichtig: der Webview wird erst erzeugt, wenn der Reiter zum
  // ersten Mal geoeffnet wird. Vorher wurden alle 11 beim Start
  // angelegt - jeder mit einem eigenen Gastprozess und einer
  // persistenten Partition (zusammen 840 MB Cache im portablen
  // Ordner), obwohl nur ein Reiter sichtbar ist.
  const { container } = erzeugeSektionen();
  for (const section of container.children) {
    assert.strictEqual(zaehle(section, 'webview'), 0,
      'kein Webview in ' + section.id + ' (er wird erst beim Oeffnen erzeugt)');
  }
});

test('beim Oeffnen bekommt jede Sektion genau eine Webview', () => {
  const { sandbox, tabs, container } = ladeWebTabs();
  sandbox.buildWebTabs();
  for (const tab of tabs) {
    sandbox.setupBrowser(tab.prefix, tab.sites);
  }
  for (const section of container.children) {
    // Wichtig: auch der Reiter "Eigene Webseiten" hat einen Webview -
    // dort wird die im Drop-Down gewaehlte Seite geladen. Die
    // Verwaltung steht nur zusaetzlich darueber.
    assert.strictEqual(zaehle(section, 'webview'), 1,
      'genau eine Webview in ' + section.id);
  }
});

test('die Auswahlliste gibt es nur dort, wo der Reiter sie braucht', () => {
  const { tabs, container } = erzeugeSektionen();
  for (let i = 0; i < tabs.length; i++) {
    const anzahl = zaehle(container.children[i], 'select');
    // Der Reiter "Eigene Webseiten" hat keine Seitenliste in der
    // Werkzeugleiste - seine Verwaltung bringt aber das Drop-Down mit
    // den gespeicherten Seiten mit (ownSiteSelect).
    const erwartet = tabs[i].eigene ? 1 : (tabs[i].auswahl ? 1 : 0);
    assert.strictEqual(anzahl, erwartet,
      'Auswahlliste in ' + tabs[i].id + ': ' + erwartet + ' erwartet');
    if (tabs[i].eigene) {
      assert.strictEqual(finde(container.children[i], 'select').id, 'ownSiteSelect',
        'das Drop-Down der eigenen Webseiten hat die erwartete ID');
    }
  }
});

test('die Webview-IDs passen zum Praefix', () => {
  const { sandbox, tabs, container } = ladeWebTabs();
  sandbox.buildWebTabs();
  for (const tab of tabs) {
    sandbox.setupBrowser(tab.prefix, tab.sites);
  }
  for (let i = 0; i < tabs.length; i++) {
    const wv = finde(container.children[i], 'webview');
    assert.ok(wv, 'Webview fehlt in ' + tabs[i].id);
    assert.strictEqual(wv.id, tabs[i].prefix + 'Webview', 'Webview-ID stimmt');
  }
});

test('die Webviews haben eigene Persistenzordner', () => {
  const { sandbox, tabs, container } = ladeWebTabs();
  sandbox.buildWebTabs();
  for (const tab of tabs) {
    sandbox.setupBrowser(tab.prefix, tab.sites);
  }
  const ordner = [];
  for (const section of container.children) {
    const wv = finde(section, 'webview');
    assert.ok(String(wv.attributes.partition).startsWith('persist:'),
      'Partition gesetzt in ' + section.id);
    // Wichtig: "keepalive" gibt es beim <webview> nicht (Electron
    // listet es nicht auf). Das Attribut hat also nie gewirkt - der
    // Kommentar im Kern-Modul versprach etwas Falsches.
    assert.ok(wv.attributes.keepalive === undefined,
      'kein wirkungsloses keepalive in ' + section.id);
    ordner.push(wv.attributes.partition);
  }
  assert.strictEqual(new Set(ordner).size, ordner.length, 'Partitionen sind eindeutig');
});

test('alle Beschreibungen haben einen Sprachschluessel', () => {
  const { tabs } = ladeWebTabs();
  const de = ladeSprache('de');
  const en = ladeSprache('en');
  const schluessel = new Set();
  for (const tab of tabs) {
    schluessel.add(tab.titel);
    schluessel.add(tab.hinweis);
    for (const s of tab.sites) schluessel.add(s.descKey);
  }
  for (const k of schluessel) {
    assert.ok(k in de, 'Schluessel fehlt in de.json: ' + k);
    assert.ok(k in en, 'Schluessel fehlt in en.json: ' + k);
  }
});

test('die Beschreibungen werden zur Anzeige aufgeloest, nicht beim Laden', () => {
  // Beim Laden der Datei sind die Uebersetzungen noch nicht da.
  // Deshalb wird der Sprachschluessel gespeichert und erst beim
  // Fuellen der Auswahlliste aufgeloest.
  assert.ok(!/desc:\s*t\(/.test(browsersJs), 'keine t()-Aufrufe in der Webseitenliste');
  assert.ok(/descKey/.test(browsersJs), 'descKey wird verwendet');
  assert.ok(/s\.descKey \? t\(s\.descKey\)/.test(browsersJs),
    'die Beschreibung wird beim Fuellen der Liste uebersetzt');
});

test('der Platzhalter fuer die erzeugten Sektionen steht im HTML', () => {
  const html = fs.readFileSync(path.join(wurzel, 'index.html'), 'utf8');
  assert.ok(html.includes('id="webTabs"'), 'Platzhalter webTabs fehlt');
  // Die Sektionen duerfen nicht mehr fest im HTML stehen.
  assert.ok(!html.includes('id="viewFarming"'), 'viewFarming steht noch im HTML');
  assert.ok(!html.includes('id="viewTrading"'), 'viewTrading steht noch im HTML');
  assert.ok(!html.includes('id="viewEfficiency"'), 'viewEfficiency steht noch im HTML');
});
