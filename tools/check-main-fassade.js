// Findet die Namen, die main.js aus den Modulen braucht.
//
// Wichtig: Nach dem Aufteilen von main.js liegen viele Funktionen
// in electron/main/*.js. Die Fassade holt sie ueber "_modul.name".
// Fehlt eine, ist sie beim Start nicht da - und der Fehler kommt
// erst zur Laufzeit.
//
// Aufruf:  node tools/check-main-fassade.js
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const mainPfad = path.join(wurzel, 'electron', 'main.js');
const ordner = path.join(wurzel, 'electron', 'main');

// Die Standardnamen, die JavaScript selbst bringt.
const STANDARD = new Set([
  'require', 'String', 'Number', 'Boolean', 'Object', 'Array', 'JSON', 'Math',
  'Date', 'Promise', 'Set', 'Map', 'WeakSet', 'WeakMap', 'RegExp', 'Error',
  'parseInt', 'parseFloat', 'isFinite', 'isNaN', 'encodeURIComponent',
  'decodeURIComponent', 'setTimeout', 'clearTimeout', 'setInterval',
  'clearInterval', 'URL', 'URLSearchParams', 'TextEncoder', 'TextDecoder',
  'if', 'for', 'while', 'switch', 'catch', 'return', 'typeof', 'new',
  'function', 'else', 'do', 'try', 'finally', 'throw', 'delete', 'void',
  'in', 'of', 'instanceof', 'await', 'async', 'yield', 'case', 'break',
  'continue', 'default', 'extends', 'super', 'this', 'true', 'false',
  'null', 'undefined', 'class', 'static', 'get', 'set',
]);

let c = fs.readFileSync(mainPfad, 'utf8');

// Die Kommentare und Strings ausblenden.
//
// Wichtig: Die Reihenfolge ist entscheidend. Zuerst die Strings
// ausblenden, dann die Kommentare. Sonst frisst das Kommentar-Muster
// die "//" in einer URL (z. B. "https://...") und die Anfuehrungs-
// zeichen geraten danach - dann wird der halbe Code verschluckt.
//
// Wichtig: Die Template-Strings (mit Backtick) muessen auch weg -
// sonst zaehlt jedes Wort aus einem Text als Name.
c = c.replace(/`(?:[^`\\]|\\.)*`/g, '``');
c = c.replace(/'(?:[^'\\\n]|\\.)*'/g, "''").replace(/"(?:[^"\\\n]|\\.)*"/g, '""');
c = c.replace(/\/\*[\s\S]*?\*\//g, '');
c = c.replace(/(^|[^:])\/\/.*$/gm, '$1');

// Was wird aufgerufen?
//
// Wichtig: Die Zeichenklasse muss auch Umlaute zulassen - sonst
// wird aus "startWaechter" (mit ae) nur der Teil danach gelesen.
//
// Wichtig: Nach einem Punkt wird NICHT gesucht - "evplan.start"
// ist ein Zugriff, kein Aufruf von "start".
const aufrufe = new Set();
for (const m of c.matchAll(/(^|[^.\p{L}\p{N}_$])([\p{L}_$][\p{L}\p{N}_$]*)\s*\(/gu)) aufrufe.add(m[2]);

// Was ist lokal definiert (auch durch require)?
const lokal = new Set();
for (const m of c.matchAll(/(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g)) lokal.add(m[1]);
for (const m of c.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/g)) lokal.add(m[1]);
for (const m of c.matchAll(/(?:const|let|var)\s*\{([^}]+)\}\s*=/g)) {
  for (const teil of m[1].split(',')) {
    const n = teil.trim().split(':')[0].trim();
    if (n) lokal.add(n);
  }
}
for (const m of c.matchAll(/const\s+([A-Za-z_$][\w$]*)\s*=\s*require\(/g)) lokal.add(m[1]);
for (const m of c.matchAll(/const\s*\{([^}]+)\}\s*=\s*require\(/g)) {
  for (const teil of m[1].split(',')) {
    const n = teil.trim().split(':')[0].trim();
    if (n) lokal.add(n);
  }
}
// Die Argumente der Funktionen.
for (const m of c.matchAll(/(?:async\s+)?function\s*\*?\s*[A-Za-z_$][\w$]*\s*\(([^)]*)\)/g)) {
  for (const teil of m[1].split(',')) {
    const n = teil.trim().split('=')[0].trim().replace(/^\.\.\./, '').trim();
    if (/^[A-Za-z_$][\w$]*$/.test(n)) lokal.add(n);
  }
}
for (const m of c.matchAll(/\(([^()]*)\)\s*=>/g)) {
  for (const teil of m[1].split(',')) {
    const n = teil.trim().split('=')[0].trim().replace(/^\.\.\./, '').trim();
    if (/^[A-Za-z_$][\w$]*$/.test(n)) lokal.add(n);
  }
}

// Die exportierten Namen der Module.
const modulNamen = new Map();
for (const name of fs.readdirSync(ordner).filter(f => f.endsWith('.js'))) {
  const text = fs.readFileSync(path.join(ordner, name), 'utf8');
  // Wichtig: Der Export ist das LETZTE "return { ... }" - davor gibt
  // es noch welche in den Funktionen (z. B. "return { ok: true }").
  const treffer = [...text.matchAll(/return\s*\{([^}]*)\}\s*;/g)];
  const namen = [];
  if (treffer.length) {
    const m = treffer[treffer.length - 1];
    for (const teil of m[1].split(',')) {
      const n = teil.trim().split(':')[0].trim();
      if (/^[A-Za-z_$][\w$]*$/.test(n)) namen.push(n);
    }
  }
  modulNamen.set(name.replace(/\.js$/, ''), namen);
}

// Was die Fassade aus den Modulen holt.
const geholt = new Set();
for (const m of c.matchAll(/const\s+([A-Za-z_$][\w$]*)\s*=\s*_\w+\.(\w+)\s*;/g)) {
  geholt.add(m[1]);
  if (m[1] !== m[2]) {
    console.log('ACHTUNG: ' + m[1] + ' kommt aus ' + m[2] + ' - der Name ist anders.');
  }
  // Der Name muss im Modul stehen.
  for (const [modul, namen] of modulNamen) {
    if (namen.includes(m[2])) break;
    if (modulNamen.size && !namen.includes(m[2]) && c.includes("require('./main/" + modul + "')")) {
      // Der Name wird aus mehreren Modulen geholt - das ist in Ordnung.
    }
  }
}

// Welche exportierten Namen werden nicht geholt?
let fehler = 0;
// Module, deren Rueckgabe nur intern benutzt wird (Fenster registrieren
// ihre IPC-Handler selbst).
const NUR_INTERN = new Set(['palette', 'mini']);
for (const [modul, namen] of modulNamen) {
  if (NUR_INTERN.has(modul)) continue;
  const imModul = new Set();
  const text = fs.readFileSync(path.join(ordner, modul + '.js'), 'utf8');
  for (const m of text.matchAll(/(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g)) imModul.add(m[1]);
  for (const n of namen) {
    if (!geholt.has(n)) {
      console.log('NICHT GEHOLT: ' + modul + ' -> ' + n + ' (im Modul: ' + imModul.has(n) + ')');
      fehler++;
    }
  }
}

// Welche Namen fehlen in main.js (und sind nicht exportiert)?
for (const n of aufrufe) {
  if (lokal.has(n) || STANDARD.has(n)) continue;
  let inModul = false;
  for (const namen of modulNamen.values()) if (namen.includes(n)) inModul = true;
  if (inModul) {
    console.log('NICHT EINGEBUNDEN: ' + n + ' (kommt aus einem Modul)');
    fehler++;
    continue;
  }
  console.log('UNBEKANNT: ' + n);
  fehler++;
}
console.log(fehler ? '\n' + fehler + ' Probleme' : '\nAlles in Ordnung.');
