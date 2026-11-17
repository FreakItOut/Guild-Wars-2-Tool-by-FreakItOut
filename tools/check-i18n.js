// Prueft die Sprachdateien: alle Schluessel in beiden Sprachen vorhanden?
// Wird vor dem Build ausgefuehrt, damit fehlende Uebersetzungen auffallen.
//
// Wichtig: Die Sprachdateien sind verschachtelt (z. B. { "tab": { ... } }).
// Hier werden sie flach geladen (Punktschreibweise), weil die
// Aufrufstellen im Programm genauso suchen.
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const langDir = path.join(wurzel, 'lang');

// Den verschachtelten Baum in einen flachen Index ueberfuehren.
function baueFlach(baum, prefix, ziel) {
  for (const name in baum) {
    if (!Object.prototype.hasOwnProperty.call(baum, name)) continue;
    const wert = baum[name];
    const schluessel = prefix ? prefix + '.' + name : name;
    if (wert && typeof wert === 'object' && !Array.isArray(wert)) {
      baueFlach(wert, schluessel, ziel);
    } else {
      ziel[schluessel] = wert;
    }
  }
  return ziel;
}

function ladeFlach(name) {
  const roh = JSON.parse(fs.readFileSync(path.join(langDir, name + '.json'), 'utf8'));
  return baueFlach(roh && typeof roh === 'object' ? roh : {}, '', {});
}

const de = ladeFlach('de');
const en = ladeFlach('en');

const fehler = [];
const warnungen = [];

// 1. Schluessel vergleichen
const deKeys = Object.keys(de).sort();
const enKeys = Object.keys(en).sort();
for (const k of deKeys) {
  if (!enKeys.includes(k)) fehler.push('Schluessel nur in de.json: ' + k);
}
for (const k of enKeys) {
  if (!deKeys.includes(k)) fehler.push('Schluessel nur in en.json: ' + k);
}

// 2. Werte pruefen
for (const k of deKeys) {
  if (!enKeys.includes(k)) continue;
  const dv = de[k];
  const ev = en[k];
  if (typeof dv !== typeof ev) {
    fehler.push(k + ': Typen unterschiedlich (' + typeof dv + ' / ' + typeof ev + ')');
    continue;
  }
  if (Array.isArray(dv)) {
    if (dv.length !== ev.length) {
      fehler.push(k + ': Laenge unterschiedlich (' + dv.length + ' / ' + ev.length + ')');
    }
    continue;
  }
  if (!dv || !String(dv).trim()) fehler.push(k + ': leerer deutscher Text');
  if (!ev || !String(ev).trim()) fehler.push(k + ': leerer englischer Text');
  if (typeof dv === 'string' && dv === ev && /[äöüß]/.test(dv)) {
    warnungen.push(k + ': deutscher und englischer Text sind gleich');
  }
}

// 3. Verwendete Schluessel pruefen
//
// Wichtig: alle Unterordner mitlesen. Vorher wurden nur js/*.js und
// electron/*.js geprueft - die Schluessel in js/core, js/settings,
// electron/ipc, electron/main, electron/launch und electron/config
// fehlten dadurch. Folge: Hunderte falsche "ungenutzter Schluessel"-
// Warnungen und keine Pruefung der Platzhalter in diesen Dateien.
function alleJsQuellen(ordner, out) {
  let eintraege = [];
  try { eintraege = fs.readdirSync(ordner, { withFileTypes: true }); }
  catch (e) { return out; }
  for (const e of eintraege) {
    if (e.name === 'node_modules' || e.name === 'dist' || e.name === 'release' || e.name === 'archive') continue;
    const voll = path.join(ordner, e.name);
    if (e.isDirectory()) alleJsQuellen(voll, out);
    // .bak-Dateien sind alte Staende und zaehlen nicht.
    else if (e.isFile() && e.name.endsWith('.js')) out.push(voll);
  }
  return out;
}

function liesAlle(ordner) {
  return alleJsQuellen(path.join(wurzel, ordner), [])
    .map(f => fs.readFileSync(f, 'utf8')).join('\n');
}

const html = fs.readFileSync(path.join(wurzel, 'index.html'), 'utf8');
const jsAlle = liesAlle('js');
// Alle Dateien des Hauptprozesses pruefen - die Meldungen koennen
// in main.js, config.js, i18n.js oder tray.js stehen.
const mainJs = liesAlle('electron');

const verwendet = new Set();
for (const m of html.matchAll(/data-i18n(?:-title|-placeholder|-aria-label)?="([^"]+)"/g)) verwendet.add(m[1]);
// Nur echte Aufrufe von t(...) und tMain(...) - kein querySelector('div')
for (const m of jsAlle.matchAll(/(?:^|[^.\w])t\('([^']+)'\)/g)) verwendet.add(m[1]);
for (const m of mainJs.matchAll(/(?:^|[^.\w])tMain\('([^']+)'\)/g)) verwendet.add(m[1]);
// Schluessel, die im Code als Zeichenkette stehen und nicht ueber t()
// aufgeloest werden - zum Beispiel descKey: 'desc.efficiency' oder
// titel: 'sec.tools'. Solche Schluessel werden an einer Stelle
// gesammelt und spaeter uebersetzt. Es werden nur solche gefunden, die
// es in den Sprachdateien auch gibt - sonst waere jeder Aufruf von
// z.B. querySelector('div') ein Treffer.
for (const m of jsAlle.matchAll(/'([a-z][a-zA-Z0-9]*\.[a-zA-Z0-9._]+)'/g)) {
  if (deKeys.includes(m[1])) verwendet.add(m[1]);
}

for (const k of verwendet) {
  if (!deKeys.includes(k)) fehler.push('Verwendeter Schluessel fehlt: ' + k);
}
for (const k of deKeys) {
  if (!verwendet.has(k)) warnungen.push('Ungenutzter Schluessel: ' + k);
}

// 4. Platzhalter pruefen
//
// Die Platzhalter werden mit .replace('{name}', wert) ersetzt. Die
// Template-Schreibweise "${name}" sieht zwar gleich aus, ist aber
// falsch: "${name}" enthaelt den Teilstring "{name}" - es wird also
// nur dieser ersetzt und das "$" bleibt stehen. Im Protokoll und in
// der Oberflaeche stand dann "Letzte 7 Tage: $0 Std.".
//
// Ausserdem muessen beide Sprachen dieselben Platzhalter haben,
// sonst fehlt in einer Sprache ein Wert.
const platzhalter = (text) => {
  const out = new Set();
  for (const m of String(text || '').matchAll(/\{([A-Za-z0-9_]+)\}/g)) out.add(m[1]);
  return out;
};

for (const k of deKeys) {
  if (!enKeys.includes(k)) continue;
  const dv = de[k];
  const ev = en[k];
  if (typeof dv !== 'string' || typeof ev !== 'string') continue;

  if (dv.includes('${') || ev.includes('${')) {
    fehler.push(k + ': Platzhalter mit $ geschrieben - richtig ist {name} ohne $');
  }

  const dp = platzhalter(dv);
  const ep = platzhalter(ev);
  for (const p of dp) {
    if (!ep.has(p)) fehler.push(k + ': Platzhalter {' + p + '} fehlt in en.json');
  }
  for (const p of ep) {
    if (!dp.has(p)) fehler.push(k + ': Platzhalter {' + p + '} fehlt in de.json');
  }
}

// 5. Platzhalter, die der Code ersetzt, aber die in keiner
//    Uebersetzung vorkommen - meist ein Tippfehler im Code.
const alleUebersetzungen = Object.values(de).filter(v => typeof v === 'string').join('\n');
const imCodeErsetzt = new Set();
for (const m of jsAlle.matchAll(/\.replace\('\{([A-Za-z0-9_]+)\}'/g)) imCodeErsetzt.add(m[1]);
for (const m of mainJs.matchAll(/\.replace\('\{([A-Za-z0-9_]+)\}'/g)) imCodeErsetzt.add(m[1]);

for (const name of imCodeErsetzt) {
  if (!platzhalter(alleUebersetzungen).has(name)) {
    warnungen.push('Der Code ersetzt {' + name + '}, aber keine Uebersetzung enthaelt diesen Platzhalter');
  }
}

// 6. Platzhalter in Uebersetzungen, die der Code nirgends fuellt -
//    die wuerden als Text sichtbar bleiben ("{name}" in der Oberflaeche).
for (const k of deKeys) {
  const dv = de[k];
  if (typeof dv !== 'string') continue;
  for (const name of platzhalter(dv)) {
    if (!imCodeErsetzt.has(name)) {
      warnungen.push(k + ': der Platzhalter {' + name + '} wird nirgends gefuellt');
    }
  }
}

console.log('Sprachdateien geprueft: de=' + deKeys.length + ', en=' + enKeys.length);
console.log('Verwendete Schluessel: ' + verwendet.size);

if (warnungen.length) {
  console.log('\nWarnungen (' + warnungen.length + '):');
  for (const w of warnungen) console.log('  ' + w);
}

if (fehler.length) {
  console.log('\nFEHLER (' + fehler.length + '):');
  for (const f of fehler) console.log('  ' + f);
  process.exit(1);
}
console.log('\nAlle Sprachdateien sind in Ordnung.');