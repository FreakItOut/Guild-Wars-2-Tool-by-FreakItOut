// Setzt die Bereichsgrenzen im config-aufteilen.js.
//
// Wichtig: Die Grenzen muessen zwischen ganzen Funktionen liegen.
// "echterDateiname", "gleicheProfileNamen" und "uebernehmKonten"
// werden in sichern.js aufgerufen - ihre Definitionen muessen
// also auch dort liegen.
const fs = require('fs');
const path = require('path');

const pfad = path.join(__dirname, 'config-aufteilen.js');
let text = fs.readFileSync(pfad, 'utf8');

const alt = /  \{ datei: 'laden\.js',[\s\S]*?\n  \{ datei: 'sichern\.js',[^\n]*\n/;
const neu = [
  '  // Wichtig: Der Bereich endet bei Zeile 410 (nach "leseConfigSicherung").',
  '  //',
  '  // "echterDateiname" (ab 411), "gleicheProfileNamen" (ab 425) und',
  '  // "uebernehmKonten" (ab 438) gehoeren zu sichern.js - dort werden',
  '  // sie aufgerufen. Vorher lag die Definition in laden.js und der',
  '  // Aufruf in sichern.js - dann war sie "nicht definiert".',
  "  { datei: 'laden.js', titel: 'Die Config laden und migrieren', von: 142, bis: 410 },",
  "  { datei: 'sichern.js', titel: 'Die Config sichern', von: 411, bis: 667 },",
  '',
].join('\n');

if (!alt.test(text)) {
  console.error('Das Muster wurde nicht gefunden');
  process.exit(1);
}
text = text.replace(alt, neu);
fs.writeFileSync(pfad, text, 'utf8');
console.log('Die Grenzen sind angepasst.');
