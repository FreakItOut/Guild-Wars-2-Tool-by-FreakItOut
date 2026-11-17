// ============================================================.
// Funktionsaufrufe finden, die es im Modul nicht gibt
// ============================================================
// Nach dem Aufteilen der Module kommt es leicht vor, dass eine
// Funktion benutzt wird, die es im Modul nicht gibt (zum Beispiel
// "starteKonto" statt "zustand.startKonto").
//
// Wichtig: Es werden nur AUFRUFE gesucht (also "name("), keine
// blossen Bezeichner. So fallen Kommentar-Woerter und
// Objekt-Eigenschaften weg.
//
// Aufruf:  node tools/finde-fehlende-aufrufe.js
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');

function lokaleNamen(text) {
  const namen = new Set();
  for (const m of text.matchAll(/function\s*\w*\s*\(([^)]*)\)/g)) {
    for (const teil of m[1].split(',')) {
      const n = teil.trim().split('=')[0].trim().replace(/[^\w$]/g, '');
      if (n) namen.add(n);
    }
  }
  for (const m of text.matchAll(/\b(?:const|let|var)\s+([\w$]+)/g)) namen.add(m[1]);
  for (const m of text.matchAll(/function\s+(\w+)/g)) namen.add(m[1]);
  for (const m of text.matchAll(/class\s+(\w+)/g)) namen.add(m[1]);
  for (const m of text.matchAll(/catch\s*\((\w+)\)/g)) namen.add(m[1]);
  for (const m of text.matchAll(/const\s*\{([^}]+)\}\s*=\s*require/g)) {
    for (const teil of m[1].split(',')) {
      const n = teil.trim().split(':').pop().trim();
      if (n) namen.add(n);
    }
  }
  for (const m of text.matchAll(/const\s+(\w+)\s*=\s*require/g)) namen.add(m[1]);
  // Zuweisungen an Kurzformen: "const { a, b } = x"
  for (const m of text.matchAll(/\b(?:const|let|var)\s*\{([^}]+)\}\s*=/g)) {
    for (const teil of m[1].split(',')) {
      const n = teil.trim().split(':').pop().trim().replace(/[^\w$]/g, '');
      if (n) namen.add(n);
    }
  }
  return namen;
}

// Die Kommentare entfernen - dort stehen viele Woerter, die wie
// Aufrufe aussehen.
function ohneKommentare(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

function pruefe(datei) {
  const roh = fs.readFileSync(datei, 'utf8');
  const text = ohneKommentare(roh);
  const lokal = lokaleNamen(text);
  const fehlend = [];
  // Aufrufe: "name(" - aber keine Eigenschaften ("x.name(")
  for (const m of text.matchAll(/(^|[^.\w$])([A-Za-z_$][\w$]*)\s*\(/g)) {
    const name = m[2];
    if (lokal.has(name)) continue;
    // Bekannte globale
    if (['require', 'if', 'for', 'while', 'switch', 'catch', 'return', 'typeof',
      'function', 'new', 'await', 'of', 'in', 'do', 'else', 'try', 'throw',
      'delete', 'void', 'instanceof', 'super', 'this', 'arguments', 'parseInt',
      'parseFloat', 'isNaN', 'isFinite', 'setTimeout', 'clearTimeout',
      'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate',
      'String', 'Number', 'Boolean', 'Array', 'Object', 'JSON', 'Math', 'Date',
      'Error', 'TypeError', 'RangeError', 'Map', 'Set', 'Promise', 'RegExp',
      'Symbol', 'Buffer', 'process', 'console', 'encodeURIComponent',
      'decodeURIComponent', 'Symbol'].indexOf(name) >= 0) continue;
    // Methoden auf Objekten (z. B. "cfg.accounts.find") - der Name
    // wurde durch die Regex ohne den Punkt gefangen, ist aber eine
    // Methode. Das erkennt man daran, dass davor ein Punkt steht.
    if (m[1] === '.') continue;
    fehlend.push(name);
  }
  return [...new Set(fehlend)];
}

function main() {
  const dateien = [
    path.join(wurzel, 'electron', 'launch.js'),
    ...fs.readdirSync(path.join(wurzel, 'electron', 'launch'))
      .filter(f => f.endsWith('.js'))
      .map(f => path.join(wurzel, 'electron', 'launch', f)),
  ];
  let treffer = 0;
  for (const datei of dateien) {
    const fehlend = pruefe(datei);
    if (fehlend.length) {
      treffer += fehlend.length;
      console.log(path.relative(wurzel, datei) + ':');
      for (const n of fehlend) console.log('   ' + n);
    }
  }
  if (!treffer) console.log('Keine fehlenden Aufrufe gefunden.');
}

main();
