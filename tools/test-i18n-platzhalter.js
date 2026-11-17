// ============================================================// Tests fuer die Platzhalter in den Uebersetzungen
// ============================================================
// Die Platzhalter werden mit .replace('{name}', wert) ersetzt. Mit der
// Template-Schreibweise "${name}" sieht es zwar gleich aus, ist aber
// falsch: "${name}" enthaelt den Teilstring "{name}" - es wird nur
// dieser ersetzt und das "$" bleibt stehen.
//
// Sichtbar wurde das in der Heatmap: "Letzte 7 Tage: $0 Std. $2 Min."
// statt "Letzte 7 Tage: 0 Std. 2 Min.".
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ladeSprache } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const de = ladeSprache('de');
const en = ladeSprache('en');

// Die Platzhalter eines Textes.
function platzhalter(text) {
  const out = new Set();
  for (const m of String(text || '').matchAll(/\{([A-Za-z0-9_]+)\}/g)) out.add(m[1]);
  return out;
}

test('keine Uebersetzung benutzt die $-Schreibweise', () => {
  const falsch = [];
  for (const [sprache, datei] of [['de', de], ['en', en]]) {
    for (const [k, v] of Object.entries(datei)) {
      if (typeof v === 'string' && v.includes('${')) falsch.push(sprache + ': ' + k);
    }
  }
  assert.deepStrictEqual(falsch, [],
    'Platzhalter mit $ gefunden: ' + falsch.join(', '));
});

test('beide Sprachen haben dieselben Platzhalter', () => {
  const unterschiede = [];
  for (const k of Object.keys(de)) {
    if (!(k in en)) continue;
    if (typeof de[k] !== 'string' || typeof en[k] !== 'string') continue;
    const dp = platzhalter(de[k]);
    const ep = platzhalter(en[k]);
    for (const p of dp) if (!ep.has(p)) unterschiede.push(k + ': {' + p + '} fehlt in en');
    for (const p of ep) if (!dp.has(p)) unterschiede.push(k + ': {' + p + '} fehlt in de');
  }
  assert.deepStrictEqual(unterschiede, [], unterschiede.join(', '));
});

test('die Heatmap-Zeile wird richtig zusammengesetzt', () => {
  // Der Fehler, der auffiel: "Letzte 7 Tage: $0 Std. $2 Min."
  const h = 0, m = 2, tage = 7;
  const zeile = de['acc.lastDays'].replace('{days}', tage).replace('{h}', h).replace('{m}', m)
    + de['acc.mostPlayed'].replace('{name}', 'Main');
  assert.strictEqual(zeile, 'Letzte 7 Tage: 0 Std. 2 Min. · meistgespielt: Main');
  assert.ok(!zeile.includes('$'), 'es ist kein $ mehr zu sehen');
});

test('die Heatmap-Zeile nennt den eingestellten Zeitraum', () => {
  // Der Zeitraum der Heatmap ist einstellbar - die Beschriftung muss
  // ihn nennen, sonst steht dort immer "7 Tage".
  for (const tage of [7, 30, 90]) {
    const zeile = de['acc.lastDays'].replace('{days}', tage).replace('{h}', 3).replace('{m}', 5);
    assert.ok(zeile.includes(String(tage)),
      'die Zeile nennt den Zeitraum nicht: ' + zeile);
    assert.ok(!zeile.includes('{'), 'ein Platzhalter blieb stehen: ' + zeile);
  }
});

test('die Platzhalter, die der Code ersetzt, gibt es auch', () => {
  const jsDir = path.join(wurzel, 'js');
  const alle = fs.readdirSync(jsDir).filter(f => f.endsWith('.js'))
    .map(f => fs.readFileSync(path.join(jsDir, f), 'utf8')).join('\n');
  const vorhanden = platzhalter(Object.values(de).join('\n'));
  const unbekannt = [];
  for (const m of alle.matchAll(/\.replace\('\{([A-Za-z0-9_]+)\}'/g)) {
    if (!vorhanden.has(m[1])) unbekannt.push(m[1]);
  }
  assert.deepStrictEqual([...new Set(unbekannt)], [],
    'Platzhalter ohne Uebersetzung: ' + unbekannt.join(', '));
});
