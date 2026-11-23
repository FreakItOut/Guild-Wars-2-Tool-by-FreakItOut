// Findet die Namen, die ein Modul von aussen braucht.
//
// Wichtig: Nach dem Aufteilen kommen die Helfer ueber ctx. Ohne
// diese Liste fehlt beim Start irgendein Name - und der Fehler
// kommt erst zur Laufzeit.
//
// Aufruf:  node tools/check-main-importe.js
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const ordner = path.join(wurzel, 'electron', 'main');

// Die Standardnamen, die JavaScript selbst bringt.
const STANDARD = new Set([
  'require', 'String', 'Number', 'Boolean', 'Object', 'Array', 'JSON', 'Math',
  'Date', 'Promise', 'Set', 'Map', 'WeakSet', 'WeakMap', 'RegExp', 'Error',
  'parseInt', 'parseFloat', 'isFinite', 'isNaN', 'encodeURIComponent',
  'decodeURIComponent', 'if', 'for', 'while', 'switch', 'catch', 'return',
  'typeof', 'new', 'function', 'else', 'do', 'try', 'finally', 'throw',
  'delete', 'void', 'in', 'of', 'instanceof', 'await', 'async', 'yield',
  'case', 'break', 'continue', 'default', 'extends', 'super', 'this',
  'true', 'false', 'null', 'undefined', 'class', 'static', 'get', 'set',
  'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'URL',
  'URLSearchParams', 'TextEncoder', 'TextDecoder', 'structuredClone',
  'queueMicrotask', 'AbortController', 'Intl',
]);

let fehler = 0;
for (const name of fs.readdirSync(ordner).filter(f => f.endsWith('.js') && !f.endsWith('-fenster.js'))) {
  let c = fs.readFileSync(path.join(ordner, name), 'utf8');

  // Wichtig: Die Reihenfolge ist entscheidend. Zuerst die Strings
  // ausblenden, dann die Kommentare. Sonst frisst das Kommentar-Muster
  // die "//" in einer URL (z. B. "https://...") und die Anfuehrungs-
  // zeichen geraten danach - dann wird der halbe Code verschluckt.
  c = c.replace(/'(?:[^'\\\n]|\\.)*'/g, "''").replace(/"(?:[^"\\\n]|\\.)*"/g, '""');
  c = c.replace(/\/\*[\s\S]*?\*\//g, '');
  c = c.replace(/(^|[^:])\/\/.*$/gm, '$1');

  // Was wird aufgerufen?
  const aufrufe = new Set();
  for (const m of c.matchAll(/(^|[^.\w$])([A-Za-z_$][\w$]*)\s*\(/g)) aufrufe.add(m[2]);

  // Was ist lokal definiert?
  const lokal = new Set();
  for (const m of c.matchAll(/(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g)) lokal.add(m[1]);
  for (const m of c.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/g)) lokal.add(m[1]);
  for (const m of c.matchAll(/(?:const|let|var)\s*\{([^}]+)\}\s*=/g)) {
    for (const teil of m[1].split(',')) {
      const n = teil.trim().split(':')[0].trim();
      if (n) lokal.add(n);
    }
  }
  // Die requires.
  for (const m of c.matchAll(/const\s+([A-Za-z_$][\w$]*)\s*=\s*require\(/g)) lokal.add(m[1]);
  for (const m of c.matchAll(/const\s*\{([^}]+)\}\s*=\s*require\(/g)) {
    for (const teil of m[1].split(',')) {
      const n = teil.trim().split(':')[0].trim();
      if (n) lokal.add(n);
    }
  }
  // Die Argumente der Funktionen sind auch lokal.
  for (const m of c.matchAll(/(?:async\s+)?function\s*\*?\s*[A-Za-z_$][\w$]*\s*\(([^)]*)\)/g)) {
    for (const teil of m[1].split(',')) {
      const n = teil.trim().split('=')[0].trim().replace(/^\.\.\./, '').trim();
      if (/^[A-Za-z_$][\w$]*$/.test(n)) lokal.add(n);
    }
  }
  // Die Argumente der Pfeilfunktionen: (a, b) => ...
  for (const m of c.matchAll(/\(([^()]*)\)\s*=>/g)) {
    for (const teil of m[1].split(',')) {
      const n = teil.trim().split('=')[0].trim().replace(/^\.\.\./, '').trim();
      if (/^[A-Za-z_$][\w$]*$/.test(n)) lokal.add(n);
    }
  }
  // Die Argumente von registriere(ctx).
  for (const m of c.matchAll(/(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*ctx\./g)) lokal.add(m[1]);
  // Die Schleifenvariablen: for (const key of ...) und for (const x in ...)
  for (const m of c.matchAll(/for\s*\(\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s+(?:of|in)\b/g)) lokal.add(m[1]);
  // Die Destrukturierung: for (const { a, b } of ...)
  for (const m of c.matchAll(/for\s*\(\s*(?:const|let|var)\s*\{([^}]*)\}\s+(?:of|in)\b/g)) {
    for (const teil of m[1].split(',')) {
      const n = teil.trim().split(':')[0].trim();
      if (n) lokal.add(n);
    }
  }

  const fehlt = [...aufrufe].filter(x => !lokal.has(x) && !STANDARD.has(x));
  if (fehlt.length) {
    console.log(name + ': ' + fehlt.join(', '));
    fehler += fehlt.length;
  }

  // Wichtig: Auch die Zugriffe auf ein Objekt pruefen
  // ("gw2proc.laeuft()"). Ein fehlender Import faellt hier sonst
  // nicht auf - der Fehler kommt erst zur Laufzeit.
  const eigenschaften = new Set();
  for (const m of c.matchAll(/(^|[^.\w$])([A-Za-z_$][\w$]*)\s*\.\s*[A-Za-z_$]/g)) {
    eigenschaften.add(m[2]);
  }
  for (const n of eigenschaften) {
    if (lokal.has(n) || STANDARD.has(n)) continue;
    // Wichtig: "ctx.name" ist ein Zugriff auf ctx - der ist immer da.
    if (n === 'ctx') continue;
    // "module.exports" ist Node - das ist immer da.
    if (n === 'module' || n === 'exports' || n === 'process' || n === 'console') continue;
    // Ein einzelner Buchstabe ist meistens eine Abkuerzung in einer
    // Klammer ("({ url }) => ..." oder "(v) => ...").
    if (n.length <= 2) continue;
    // Sonst: ein require-Ausdruck direkt davor?
    if (new RegExp('const\\s+' + n + '\\s*=\\s*require\\(').test(c)) continue;
    console.log(name + ': ' + n + ' fehlt (Eigenschaft)');
    fehler++;
  }
}
console.log(fehler ? '\n' + fehler + ' fehlende Namen' : '\nAlle Namen vorhanden.');
