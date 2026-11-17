// Prueft die Verbindungen zwischen Renderer, Preload, HTML und Sprachdateien.
const fs = require('fs');
const path = require('path');
const PROJ = path.join(__dirname, '..');

const js = fs.readdirSync(path.join(PROJ, 'js'))
  .filter(f => f.endsWith('.js'))
  .map(f => fs.readFileSync(path.join(PROJ, 'js', f), 'utf8')).join('\n');
const preload = fs.readFileSync(path.join(PROJ, 'electron', 'preload.js'), 'utf8');
const html = fs.readFileSync(path.join(PROJ, 'index.html'), 'utf8');
// Die Sprachdateien sind verschachtelt (z. B. { "tab": { ... } }).
// Hier werden sie flach geladen (Punktschreibweise), weil die
// Aufrufstellen im Programm genauso suchen.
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
  const roh = JSON.parse(fs.readFileSync(path.join(PROJ, 'lang', name + '.json'), 'utf8'));
  return baueFlach(roh && typeof roh === 'object' ? roh : {}, '', {});
}
const de = ladeFlach('de');
const en = ladeFlach('en');

// Wichtig: der Test muss einen Exit-Code liefern. Vorher endete
// er immer mit 0 - ein fehlendes Element in der Oberflaeche
// blieb dadurch unbemerkt.
const fehler = [];

console.log('--- window.api ---');
const aufrufe = new Set([...js.matchAll(/window\.api\.([A-Za-z0-9_]+)/g)].map(m => m[1]));
const vorhanden = new Set([...preload.matchAll(/^\s{2}([A-Za-z0-9_]+):/gm)].map(m => m[1]));
const fehlend = [...aufrufe].filter(a => !vorhanden.has(a)).sort();
console.log('  Aufrufe im Renderer: ' + aufrufe.size);
console.log(fehlend.length ? '  FEHLT IM PRELOAD: ' + fehlend.join(', ') : '  alle im preload vorhanden');
if (fehlend.length) fehler.push('im Preload fehlt: ' + fehlend.join(', '));
const unbenutzt = [...vorhanden].filter(a => !aufrufe.has(a)).sort();
console.log(unbenutzt.length ? '  im preload, aber nie benutzt: ' + unbenutzt.join(', ') : '  keine ungenutzten');

console.log('--- data-i18n aus index.html ---');
const keys = new Set([...html.matchAll(/data-i18n(?:-title|-placeholder)?="([^"]+)"/g)].map(m => m[1]));
console.log('  Schluessel im HTML: ' + keys.size);
const fehlendDe = [...keys].filter(k => !(k in de));
const fehlendEn = [...keys].filter(k => !(k in en));
console.log(fehlendDe.length ? '  fehlt in de.json: ' + fehlendDe.join(', ') : '  alle in de.json');
if (fehlendDe.length) fehler.push('in de.json fehlt: ' + fehlendDe.join(', '));
console.log(fehlendEn.length ? '  fehlt in en.json: ' + fehlendEn.join(', ') : '  alle in en.json');
if (fehlendEn.length) fehler.push('in en.json fehlt: ' + fehlendEn.join(', '));

console.log('--- getElementById im Renderer ---');
const htmlIds = new Set([...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]));
const aufgerufen = new Set([...js.matchAll(/getElementById\('([^']+)'\)/g)].map(m => m[1]));
// Wichtig: manche Elemente erzeugt der Renderer erst zur Laufzeit
// (die Fehlerleiste zum Beispiel). Die stehen natuerlich nicht im
// HTML - sonst wuerde der Test jedes Mal anschlagen. Erkannt werden
// beide Wege: element.id = '...' und fertiges HTML mit id="...".
const dynamisch = new Set([
  ...[...js.matchAll(/\.id\s*=\s*'([^']+)'/g)].map(m => m[1]),
  ...[...js.matchAll(/id="([^"]+)"/g)].map(m => m[1]),
]);
// Die Webviews bekommen ihre ID aus dem Praefix zusammen gesetzt
// (webViewElement: id = prefix + 'Webview'). Sie steht deshalb nie
// woertlich im HTML - der Reiter "Eigene Webseiten" fragt seine
// Webview aber mit fertigem Namen ab.
const unbekannt = [...aufgerufen]
  .filter(id => !htmlIds.has(id) && !dynamisch.has(id) && !/Webview$/.test(id))
  .sort();
console.log('  im Code: ' + aufgerufen.size + ', davon ohne Element im HTML: ' + unbekannt.length);
if (unbekannt.length) console.log('    ' + unbekannt.join(', '));
if (unbekannt.length) fehler.push('im Code, aber nicht im HTML: ' + unbekannt.join(', '));

console.log('--- querySelector im Renderer ---');
const qs = [...js.matchAll(/querySelector(?:All)?\('([^']+)'\)/g)].map(m => m[1]);
const klasseIds = [...new Set(qs.map(s => s.replace(/^\./, '').split(/[\s>[]/)[0]).filter(s => s && !s.includes('(')))];
const fehlendKlasse = klasseIds.filter(k => !htmlIds.has(k) && !html.includes('class="' + k) && !html.includes(k));
console.log('  Selektoren: ' + new Set(qs).size);
console.log(fehlendKlasse.length ? '    ohne Treffer: ' + fehlendKlasse.join(', ') : '    alle gefunden');


console.log('');
if (fehler.length) {
  console.log('FEHLER (' + fehler.length + '):');
  for (const f of fehler) console.log('  ' + f);
  process.exit(1);
}
console.log('Alle Verbindungen stimmen.');
process.exit(0);