// ============================================================
// Tests fuer den Trade-Tools-Toggle
// ============================================================
// Der Button klappt die Zusatz-Karten im Handelsreiter ein und aus.
//
// Wichtig: Ein Fehler, der hier passiert ist - der Button wurde in
// den Header der ERSTEN Feature-Karte gehaengt. Die Karten starten
// offen, nach dem Einklappen war der Button mit weg - und die
// Karten kamen nicht mehr zurueck.
//
// Der Button muss deshalb im Header der BROWSER-Karte sitzen. Die
// ist immer sichtbar. Zusaetzlich muss der Button NACH dem
// Anhängen der Browser-Karte erzeugt werden - vorher gibt es sie
// noch nicht.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const browsersJs = fs.readFileSync(path.join(wurzel, 'js', 'browsers.js'), 'utf8');

test('der Toggle-Button sitzt in der Browser-Karte, nicht in einer Feature-Karte', () => {
  // Der Button wird an "karte" (die Browser-Karte) angehaengt -
  // nicht an "section". Sonst landet er im Header der ersten
  // Feature-Karte und verschwindet mit den Karten.
  assert.match(browsersJs, /const head = karte\.querySelector\('\.section-head'\)/,
    'der Button gehoert in den Header der Browser-Karte');
  assert.ok(!/section\.querySelector\('\.farm-browser'\)/.test(browsersJs),
    'die Browser-Karte wird nicht mehr gesucht (sie existiert da noch nicht)');
});

test('der Button wird nach dem Anhängen der Browser-Karte erzeugt', () => {
  const iKarte = browsersJs.indexOf('section.appendChild(karte);');
  const iButton = browsersJs.indexOf("btn.id = 'btnToggleTradeTools';");
  assert.ok(iKarte > 0, 'die Browser-Karte wird angehaengt');
  assert.ok(iButton > 0, 'der Button wird erzeugt');
  assert.ok(iButton > iKarte,
    'der Button wird NACH dem Anhängen der Browser-Karte erzeugt');
});

test('der Toggle schaltet nur die Feature-Karten um', () => {
  // Die Browser-Karte darf nicht mit weggeklappt werden - sonst
  // waere die Webseite im Reiter unsichtbar.
  assert.match(browsersJs, /querySelectorAll\('\.feature-card'\)/,
    'nur die Feature-Karten werden umgeschaltet');
  assert.ok(!/querySelectorAll\('\.card, \.feature-card'\)/.test(browsersJs),
    'die Browser-Karte wird nicht mit eingeklappt');
});

test('die Toggle-Logik ist richtig herum', () => {
  // Wenn alle Karten offen sind, werden sie eingeklappt
  // (collapsed-tools wird gesetzt). Sonst werden sie ausgeklappt.
  assert.match(browsersJs, /classList\.toggle\('collapsed-tools',\s*alleOffen\)/,
    'alle offen -> alle einklappen');
});

test('der Button-Text beschreibt, was der Klick tun wird', () => {
  // Beim Start sind die Karten offen -> der Text muss "Weniger
  // anzeigen" sein (der Klick klappt sie ein).
  assert.match(browsersJs, /btn\.textContent = t\('trade\.toolsHide'\)/,
    'der Starttext ist "Weniger anzeigen"');
  // Nach dem Klick auf "offen" muss der Text "Zusatzliche Tools"
  // sein (der Klick klappt sie aus).
  assert.match(browsersJs, /alleOffen\s*\?\s*\(t\('trade\.toolsToggle'\)/,
    'nach dem Einklappen steht "Zusaetzliche Tools"');
});
