// Prueft, ob eine installierte Kopie den Schliessen-Knopf hat.
//
// Wichtig: Der Nutzer startet die INSTALLIERTE Version
// (im Installationsordner der installierten Kopie). Die kann aelter sein
// als der letzte Build - und dann fehlt der Knopf.
//
// Aufruf:  node tools/check-installiert.js "<Pfad zum app.asar>"
const fs = require('fs');

const pfad = process.argv[2];
if (!pfad) {
  console.error('FEHLT: der Pfad zum app.asar');
  process.exit(1);
}

const roh = fs.readFileSync(pfad);
const hs = 16, hl = roh.readUInt32LE(8);
const ht = roh.slice(hs, hs + hl).toString('utf8');
const header = JSON.parse(ht.slice(ht.indexOf('{'), ht.lastIndexOf('}') + 1));
const ds = hs + Math.ceil(hl / 4) * 4;
function hole(p) {
  let e = header.files;
  for (const t of p.split('/')) { const m = e.files || e; e = m[t]; if (!e) return null; }
  if (!e.size) return null;
  const s = ds + Number(e.offset);
  return roh.slice(s, s + e.size).toString('utf8');
}

const pal = hole('js/befehlspalette.js') || '';
const css = hole('styles.css') || '';
const de = hole('lang/de.json') || '';

console.log('app.asar: ' + pfad);
console.log('Groesse:  ' + fs.statSync(pfad).size + ' Bytes');
console.log('');
console.log('paletteClose im Code:  ' + pal.includes('paletteClose'));
console.log('palette-close im CSS:  ' + css.includes('.palette-close'));
console.log('palette-kopf im CSS:   ' + css.includes('.palette-kopf'));
// Der Text des Knopfes in der Sprachdatei.
let text = '(nicht gefunden)';
try {
  const d = JSON.parse(de);
  if (d.palette && d.palette.close) text = d.palette.close;
} catch (e) { /* egal */ }
console.log('palette.close:         ' + text);
// Und: steht im Code ein Malzeichen oder ein Text?
const z = pal.split('\n');
for (const l of z) {
  if (l.includes('paletteClose') && l.includes('button')) {
    console.log('Der Knopf: ' + l.trim().slice(0, 120));
    break;
  }
}
