// ============================================================
// Tests fuer den Globals-Waechter
// ============================================================
// Der Waechter soll echte Probleme melden (fehlende Funktionen)
// und normale Symbole NICHT (sonst waere das Protokoll voll mit
// "unbekannte globale: config").
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const waelterJs = fs.readFileSync(path.join(wurzel, 'js', 'globals-waechter.js'), 'utf8');
const symboleJs = fs.readFileSync(path.join(wurzel, 'js', 'symbole.js'), 'utf8');

test('1: die Symbole-Datei wird vor dem Waechter geladen', () => {
  // Wichtig: Die Reihenfolge im HTML ist entscheidend. Ohne die
  // Symbole-Datei wuerde der Waechter jedes normale Symbol als
  // "unbekannt" melden.
  const html = fs.readFileSync(path.join(wurzel, 'index.html'), 'utf8');
  const iSymbole = html.indexOf('js/symbole.js');
  const iWaechter = html.indexOf('js/globals-waechter.js');
  assert.ok(iSymbole > 0, 'die Symbole-Datei wird nicht geladen');
  assert.ok(iWaechter > 0, 'der Waechter wird nicht geladen');
  assert.ok(iSymbole < iWaechter, 'die Symbole-Datei muss vor dem Waechter kommen');
});

test('2: die Symbole-Datei enthaelt alle Top-Level-Symbole', () => {
  // Der Waechter braucht die vollstaendige Liste, sonst meldet er
  // vorhandene Symbole als fehlend.
  const jsOrdner = path.join(wurzel, 'js');
  const dateien = fs.readdirSync(jsOrdner).filter(f => f.endsWith('.js') && f !== 'symbole.js');
  let fehlend = 0;
  for (const datei of dateien) {
    const text = fs.readFileSync(path.join(jsOrdner, datei), 'utf8');
    const namen = new Set();
    for (const m of text.matchAll(/^(?:async\s+)?function\s+(\w+)/gm)) namen.add(m[1]);
    for (const m of text.matchAll(/^(?:const|let|var)\s+(\w+)\s*=/gm)) namen.add(m[1]);
    for (const m of text.matchAll(/^class\s+(\w+)/gm)) namen.add(m[1]);
    for (const name of namen) {
      if (!symboleJs.includes("'" + name + "': true")) {
        fehlend++;
        console.error('  fehlt in symbole.js: ' + name + ' (' + datei + ')');
      }
    }
  }
  assert.strictEqual(fehlend, 0, fehlend + ' Symbole fehlen in symbole.js');
});

test('3: der Waechter nutzt die Symbole-Liste', () => {
  assert.match(waelterJs, /__gw2Symbole/, 'der Waechter liest die Symbole-Liste');
  assert.match(waelterJs, /sammleProjektSymbole\(\)/, 'die Funktion wird aufgerufen');
});

test('4: der Waechter meldet, aber verhindert nichts', () => {
  // Wichtig: Der Waechter darf den Renderer NICHT anhalten. Ein
  // unbekanntes Symbol ist ein Hinweis, kein Grund zum Abbruch.
  // Sonst wuerde er die App lahmlegen, wenn er selbst falsch liegt.
  assert.ok(!/throw\s+new/.test(waelterJs), 'der Waechter wirft keinen Fehler');
  assert.ok(!/delete\s+window\[/.test(waelterJs), 'der Waechter loescht nichts');
});

test('5: die Symbole-Datei ist aktuell', () => {
  // Wichtig: Die Datei wird beim Build erzeugt. Wenn sie veraltet
  // ist, meldet der Waechter neue Symbole als unbekannt. Der Test
  // prueft, dass sie zu den Quelltexten passt - das ersetzt den
  // Build-Schritt.
  const mtimeSymbole = fs.statSync(path.join(wurzel, 'js', 'symbole.js')).mtimeMs;
  const jsOrdner = path.join(wurzel, 'js');
  let neueste = 0;
  for (const datei of fs.readdirSync(jsOrdner).filter(f => f.endsWith('.js'))) {
    const t = fs.statSync(path.join(jsOrdner, datei)).mtimeMs;
    if (t > neueste) neueste = t;
  }
  assert.ok(mtimeSymbole >= neueste - 1000,
    'die Symbole-Datei ist aelter als eine der Quelldateien - "npm run build:symbole" laufen');
});
