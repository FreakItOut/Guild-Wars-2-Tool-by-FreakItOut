// ============================================================
// Tests fuer die Aufteilung des Starts
// ============================================================
// Vorher stand der komplette Start in einer Funktion (init, 270
// Zeilen). Ein Fehler darin fiel erst zur Laufzeit auf - und weil
// die Abonnements ganz oben standen, konnte ein kleiner Fehler die
// halbe Oberflaeche lahmlegen.
//
// Jetzt steht der Start in js/start.js, aufgeteilt in Einzelschritte.
// Diese Tests sichern das ab.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const appJs = fs.readFileSync(path.join(wurzel, 'js', 'app.js'), 'utf8');
const startJs = fs.readFileSync(path.join(wurzel, 'js', 'start.js'), 'utf8');
const html = fs.readFileSync(path.join(wurzel, 'index.html'), 'utf8');

test('1: init() ist kurz und ruft nur starten()', () => {
  // Wichtig: init() darf nicht wieder wachsen. Der ganze Start
  // liegt in start.js.
  const m = appJs.match(/async function init\(\)\s*\{([\s\S]*?)\n\}/);
  assert.ok(m, 'init() gibt es');
  assert.ok(m[1].includes('starten()'), 'init() ruft starten()');
  assert.ok(m[1].split('\n').length < 8,
    'init() ist noch kurz (' + m[1].split('\n').length + ' Zeilen)');
});

test('2: app.js ist nicht mehr riesig', () => {
  // Wichtig: app.js soll die Abonnements und den Aufruf behalten -
  // nicht mehr den ganzen Start.
  const zeilen = appJs.split(/\r?\n/).length;
  assert.ok(zeilen < 200, 'app.js hat ' + zeilen + ' Zeilen (vorher 379)');
});

test('3: die Startschritte sind einzeln abgesichert', () => {
  // Wichtig: Jeder Schritt muss seinen Fehler selbst abfangen. Sonst
  // waechst die Datei wieder und ein Fehler blockiert alles.
  const schritte = [...startJs.matchAll(/\{ name: '(\w+)',\s+fn:/g)].map(m => m[1]);
  assert.ok(schritte.length >= 15, 'nur ' + schritte.length + ' Schritte');
  // Jeder Schritt muss eine eigene Funktion sein. Der Name darf
  // abweichen ("webtabs" -> "startWebTabs"), aber er muss mit
  // "start" beginnen.
  // Wichtig: Manche Schritte sind async (startSprache wartet auf die
  // Uebersetzungen). Das "async" steht deshalb davor.
  const funktionen = [...startJs.matchAll(/^(?:async\s+)?function (start\w+)/gm)].map(m => m[1]);
  assert.ok(funktionen.length >= schritte.length,
    'nur ' + funktionen.length + ' Startfunktionen fuer ' + schritte.length + ' Schritte');
  // Und die Schrittfunktionen muessen tatsaechlich benutzt werden.
  for (const name of schritte) {
    assert.ok(new RegExp('fn:\\s*start\\w*' + name.charAt(0).toUpperCase() + name.slice(1)).test(startJs)
      || new RegExp('fn:\\s*start' + name.charAt(0).toUpperCase() + name.slice(1)).test(startJs),
      'der Schritt ' + name + ' hat keine eigene Funktion');
  }
});

test('4: jeder Startschritt faengt seinen Fehler ab', () => {
  // Der zentrale starten()-Helfer macht das. Das ist der wichtigste
  // Punkt: ein Fehler in einem Schritt darf die anderen nicht
  // aufhalten.
  assert.match(startJs, /for \(const schritt of START_SCHRITTE\)/,
    'die Schritte werden durchlaufen');
  // Und jeder Fehler wird abgefangen - mit einem Kommentar, der
  // sagt, warum.
  assert.match(startJs, /catch \(e\) \{\s*\n[^}]*logError\('app\.start\.'/,
    'jeder Schritt wird abgefangen');
  // Und der Kontext nennt den Schritt.
  assert.match(startJs, /logError\('app\.start\.' \+ schritt\.name, e\)/,
    'der Kontext nennt den fehlgeschlagenen Schritt');
});

test('5: die Reihenfolge der Schritte ist richtig', () => {
  // Wichtig: Die Config muss vor den Karten kommen (die Karten
  // brauchen sie). Die Web-Reiter vor dem Uebersetzen (sonst sind
  // die Beschriftungen zuerst leer).
  const reihenfolge = [...startJs.matchAll(/\{ name: '(\w+)',\s+fn:/g)].map(m => m[1]);
  const posWebtabs = reihenfolge.indexOf('webTabs');
  const posSprache = reihenfolge.indexOf('sprache');
  const posConfig = reihenfolge.indexOf('config');
  const posKarten = reihenfolge.indexOf('karten');
  assert.ok(posWebtabs >= 0 && posSprache >= 0, 'die Schritte existieren');
  assert.ok(posWebtabs < posSprache, 'die Web-Reiter kommen vor dem Uebersetzen');
  assert.ok(posConfig < posKarten, 'die Config kommt vor den Karten');
});

test('6: start.js wird nach allen anderen Modulen geladen', () => {
  // Wichtig: start.js braucht die Funktionen der anderen Module
  // (buildWebTabs, initSprache, ...). Deshalb muss es nach ihnen
  // stehen.
  const iStart = html.indexOf('js/start.js');
  const iApp = html.indexOf('js/app.js');
  assert.ok(iStart > 0, 'start.js wird nicht geladen');
  assert.ok(iStart < iApp, 'start.js kommt vor app.js');
  // Und nach den Modulen, die es braucht.
  for (const datei of ['js/core.js', 'js/browsers.js', 'js/i18n.js']) {
    const i = html.indexOf(datei);
    assert.ok(i < iStart, datei + ' muss vor start.js kommen');
  }
});

test('7: der Blish-Status wird nach der Config geholt', () => {
  // Wichtig: Vorher war der Blish-Status VOR der Config. Dann war
  // nicht bekannt, ob Blish ueberhaupt benutzt wird - die Abfrage
  // lief also immer.
  const reihenfolge = [...startJs.matchAll(/\{ name: '(\w+)',\s+fn:/g)].map(m => m[1]);
  const posConfig = reihenfolge.indexOf('config');
  const posBlish = reihenfolge.indexOf('blish');
  assert.ok(posBlish >= 0, 'der Blish-Schritt fehlt');
  assert.ok(posConfig < posBlish, 'die Config kommt vor dem Blish-Status');
});
