// ============================================================
// Undefinierte Referenzen finden
// ============================================================
// Nach dem Aufteilen der Module kommt es leicht vor, dass eine
// Funktion benutzt wird, die es im Modul nicht gibt (zum Beispiel
// "starteKonto" statt "zustand.startKonto").
//
// Dieses Skript sucht alle Bezeichner, die in einer Funktion
// benutzt werden, aber weder dort definiert noch in der Umgebung
// (Parameter, Importe, globale) vorhanden sind.
//
// Aufruf:  node tools/finde-undefiniert.js [datei.js ...]
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');

// Die globalen Namen, die es im Hauptprozess gibt.
const GLOBALE = new Set([
  'require', 'module', 'exports', 'process', 'console', 'Buffer', '__dirname',
  '__filename', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
  'setImmediate', 'clearImmediate', 'Promise', 'JSON', 'Math', 'Date', 'Object',
  'Array', 'String', 'Number', 'Boolean', 'Error', 'TypeError', 'RangeError',
  'Map', 'Set', 'WeakMap', 'WeakSet', 'Symbol', 'RegExp', 'Proxy', 'Reflect',
  'parseInt', 'parseFloat', 'isNaN', 'isFinite', 'encodeURIComponent',
  'decodeURIComponent', 'encodeURI', 'decodeURI', 'undefined', 'NaN', 'Infinity',
  'URL', 'URLSearchParams', 'TextEncoder', 'TextDecoder', 'Uint8Array',
  'ArrayBuffer', 'DataView', 'Int32Array', 'Float64Array', 'BigInt',
]);

// Die Argumente einer Funktion und ihre lokalen Variablen finden.
function lokaleNamen(text) {
  const namen = new Set();
  // Parameter
  for (const m of text.matchAll(/function\s*\w*\s*\(([^)]*)\)/g)) {
    for (const teil of m[1].split(',')) {
      const n = teil.trim().split('=')[0].trim().replace(/[^\w$]/g, '');
      if (n) namen.add(n);
    }
  }
  // const/let/var (auch mit Destructuring)
  for (const m of text.matchAll(/\b(?:const|let|var)\s+([\w$]+)/g)) namen.add(m[1]);
  // Funktionen
  for (const m of text.matchAll(/function\s+(\w+)/g)) namen.add(m[1]);
  // Klassen
  for (const m of text.matchAll(/class\s+(\w+)/g)) namen.add(m[1]);
  // Catch-Variablen
  for (const m of text.matchAll(/catch\s*\((\w+)\)/g)) namen.add(m[1]);
  // Importe
  for (const m of text.matchAll(/const\s*\{([^}]+)\}\s*=\s*require/g)) {
    for (const teil of m[1].split(',')) {
      const n = teil.trim().split(':').pop().trim();
      if (n) namen.add(n);
    }
  }
  for (const m of text.matchAll(/const\s+(\w+)\s*=\s*require/g)) namen.add(m[1]);
  return namen;
}

// Alle Bezeichner finden, die benutzt werden.
function benutzteNamen(text) {
  const namen = new Set();
  // Zuweisungen an bekannte Namen: "x = ..." und "x.y = ..."
  for (const m of text.matchAll(/([\w$]+)\s*=[^=]/g)) namen.add(m[1]);
  // Aufrufe
  for (const m of text.matchAll(/\b([\w$]+)\s*\(/g)) namen.add(m[1]);
  // Kurzschreibungen
  for (const m of text.matchAll(/\b([\w$]+)\s*:/g)) namen.add(m[1]);
  return namen;
}

function pruefe(datei) {
  const text = fs.readFileSync(datei, 'utf8');
  const lokal = lokaleNamen(text);
  const benutzt = benutzteNamen(text);
  const undef = [];
  for (const name of benutzt) {
    if (lokal.has(name)) continue;
    if (GLOBALE.has(name)) continue;
    // Fenster-/Eigenschaften-Namen (nach einem Punkt) sind egal.
    undef.push(name);
  }
  return undef;
}

function main() {
  const argumente = process.argv.slice(2);
  const dateien = argumente.length
    ? argumente.map(a => path.resolve(wurzel, a))
    : [
      path.join(wurzel, 'electron', 'launch.js'),
      ...fs.readdirSync(path.join(wurzel, 'electron', 'launch'))
        .filter(f => f.endsWith('.js'))
        .map(f => path.join(wurzel, 'electron', 'launch', f)),
    ];

  let treffer = 0;
  for (const datei of dateien) {
    if (!fs.existsSync(datei)) continue;
    const undef = pruefe(datei);
    // Die wahrscheinlichsten Kandidaten herausfiltern (Eigenschaften
    // von Objekten, die als Parameter uebergeben werden).
    const echt = undef.filter(n => !/^(?:ctx|zustand|opts|cfg|acc|rep|e|l|k|o|options|config|params|args)$/.test(n));
    if (echt.length) {
      treffer += echt.length;
      console.log(path.relative(wurzel, datei) + ': ' + echt.join(', '));
    }
  }
  if (!treffer) console.log('Keine undefinierten Referenzen gefunden.');
}

main();
