// ============================================================
// Mojibake reparieren
// ============================================================
// Beim Bearbeiten mit Windows-PowerShell (Set-Content -Encoding UTF8)
// werden die Umlaute und Sonderzeichen doppelt kodiert:
//   "ä"  -> "Ã¤"  -> "Ã\u0083Â¤"  usw.
//
// Der Trick: Der Text ist UTF-8, wurde aber als Latin-1 gelesen und
// wieder als UTF-8 geschrieben. Wenn man ihn jetzt als UTF-8 liest und
// als Latin-1 zurueckschreibt, kommt der Originaltext heraus.
//
// Das Skript macht das fuer alle Dateien, die betroffen sind. Es
// prueft vorher, ob eine Datei ueberhaupt betroffen ist, und legt
// eine Sicherung an.
//
// Aufruf:  node tools/repariere-encoding.js [--pruefen]

const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const zielordner = ['tools', 'js', 'electron', 'lang'];
const nurPruefen = process.argv.includes('--pruefen');

// Zeichen, die typischerweise durch die Doppelkodierung entstehen.
const MOJIBAKE = /Ã[\x80-\xBF]|Â[\x80-\xBF]|â€[\x80-\xBF]/;

function sammleDateien() {
  const liste = [];
  for (const ordner of zielordner) {
    const pfad = path.join(wurzel, ordner);
    if (!fs.existsSync(pfad)) continue;
    for (const name of fs.readdirSync(pfad)) {
      if (!/\.(js|json|css|html)$/i.test(name)) continue;
      liste.push(path.join(pfad, name));
    }
  }
  return liste;
}

// Einen UTF-8-Text, der einmal als Latin-1 gelesen wurde, zurueckdrehen.
function repariere(text) {
  // Nur reparieren, wenn wirklich Mojibake drin ist.
  if (!MOJIBAKE.test(text)) return null;
  // Jedes Zeichen > 127 zurueck auf ein Byte. Der Buffer enthaelt
  // dann genau die Bytes, die das Original hatten.
  const bytes = Buffer.from(text, 'latin1');
  const original = bytes.toString('utf8');
  // Nur uebernehmen, wenn das Ergebnis keine Replacement-Zeichen hat
  // (sonst war es doch kein Mojibake).
  if (original.includes('\uFFFD')) return null;
  // Und nur wenn es wieder Mojibake-frei ist.
  if (MOJIBAKE.test(original)) return null;
  return original;
}

function main() {
  let geaendert = 0;
  let betroffen = 0;
  for (const datei of sammleDateien()) {
    let text;
    try {
      text = fs.readFileSync(datei, 'utf8');
    } catch (e) {
      console.warn('Kann nicht lesen: ' + datei + ' (' + e.message + ')');
      continue;
    }
    const original = repariere(text);
    if (original === null) continue;
    betroffen++;
    const name = path.relative(wurzel, datei);
    if (nurPruefen) {
      console.log('BETROFFEN: ' + name);
      continue;
    }
    // Sicherung anlegen, bevor etwas geaendert wird.
    const sicherung = datei + '.bak';
    try {
      if (!fs.existsSync(sicherung)) fs.copyFileSync(datei, sicherung);
    } catch (e) { /* Sicherung ist optional */ }
    fs.writeFileSync(datei, original, 'utf8');
    console.log('REPARIERT: ' + name);
    geaendert++;
  }
  if (nurPruefen) {
    console.log('\n' + betroffen + ' Datei(en) betroffen.');
  } else {
    console.log('\n' + geaendert + ' Datei(en) repariert.');
  }
}

main();
