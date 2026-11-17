// Legt die Feinheiten in das gemeinsame Skript.
//
// Wichtig: Die Korrekturen, die der Schnitt nicht liefern kann,
// muessen an einem Ort stehen. Sonst fehlen sie beim naechsten
// Neuaufbau wieder.
const fs = require('fs');
const path = require('path');

const pfad = path.join(__dirname, 'config-neu-bauen.js');
let text = fs.readFileSync(pfad, 'utf8');

const alt = /console\.log\('7\. Feinheiten anpassen\.\.\.'\);\nfeinheiten\(\);/;
const neu = [
  "console.log('7. Feinheiten anpassen...');",
  "// Wichtig: Die Korrekturen, die der Schnitt nicht liefern kann,",
  "// stehen in einem eigenen Skript. So sind sie an einem Ort.",
  "lauf('feinheiten.js');",
].join('\n');
if (!alt.test(text)) {
  console.error('Das Muster wurde nicht gefunden');
  process.exit(1);
}
text = text.replace(alt, neu);

// Die Funktion selbst entfernen (sie steht ab dem Kommentar).
const fn = text.indexOf('// Feinheiten, die nach dem Bau eingebaut werden muessen.');
if (fn > 0) {
  text = text.slice(0, fn).trimEnd() + '\n';
}
fs.writeFileSync(pfad, text, 'utf8');
console.log('Die Feinheiten liegen jetzt im eigenen Skript.');
