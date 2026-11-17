// ============================================================
// config.js in Module aufteilen
// ============================================================
// config.js hatte 1.257 Zeilen: die Pfade, die Defaults, das Laden,
// die Migration, das Sichern, die Argumente, die Verschluesselung
// und die Profil-Verwaltung.
//
// Dieses Skript schneidet die Bereiche heraus. Jeder Schnitt wird
// geprueft - ein Schnitt mitten in einer Funktion ergibt kaputten
// Code.
//
// Aufruf:
//   node tools/config-aufteilen.js            -> Report
//   node tools/config-aufteilen.js --schreiben -> umschreiben
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const wurzel = path.join(__dirname, '..');
const quelle = path.join(wurzel, 'electron', 'config.js');
const zielOrdner = path.join(wurzel, 'electron', 'config');
const schreiben = process.argv.includes('--schreiben');

// Die Bereiche.
//
// Wichtig: "bis" ist die LETZTE Zeile des Bereichs. Die Zeilen
// dazwischen bleiben in config.js.
const BEREICHE = [
  { datei: 'pfade.js', titel: 'Die Pfade und die Standardwerte', von: 5, bis: 141 },
  // Wichtig: Der Bereich endet bei Zeile 424 (nach "echterDateiname").
  // Zeile 425 ist der Kommentar zu "gleicheProfileNamen" - der gehoert
  // zur naechsten Funktion.
  //
  // "gleicheProfileNamen" und "uebernehmKonten" liegen in sichern.js:
  // dort werden sie aufgerufen. Vorher lag die Definition in laden.js
  // und der Aufruf in sichern.js - dann war es "nicht definiert".
  // Wichtig: Der Bereich endet bei Zeile 410 (nach "leseConfigSicherung").
  //
  // "echterDateiname" (ab 411), "gleicheProfileNamen" (ab 425) und
  // "uebernehmKonten" (ab 438) gehoeren zu sichern.js - dort werden
  // sie aufgerufen. Vorher lag die Definition in laden.js und der
  // Aufruf in sichern.js - dann war sie "nicht definiert".
  { datei: 'laden.js', titel: 'Die Config laden und migrieren', von: 142, bis: 410 },
  { datei: 'sichern.js', titel: 'Die Config sichern', von: 411, bis: 667 },
  { datei: 'argumente.js', titel: 'Startargumente und Verschluesselung', von: 668, bis: 805 },
  { datei: 'profile.js', titel: 'Die Profile der Konten', von: 806, bis: 923 },
  { datei: 'kopieren.js', titel: 'Dateien kopieren', von: 924, bis: 1070 },
  { datei: 'konto.js', titel: 'Die Konto-Felder', von: 1071, bis: 1257 },
];

function main() {
  if (!fs.existsSync(quelle)) {
    console.error('FEHLT: ' + quelle);
    process.exit(1);
  }
  // Wichtig: Geschnitten wird immer aus dem Original. Nimmt man die
  // aktuelle config.js, ist das schon die Fassade - und es entsteht
  // Muell.
  const original = path.join(process.env.TEMP || '', 'config.js.bak');
  if (!fs.existsSync(original)) {
    console.error('FEHLT: ' + original);
    console.error('Ohne das Original kann die Config nicht neu geschnitten werden.');
    process.exit(1);
  }
  const text = fs.readFileSync(original, 'utf8');

  const zeilen = text.split(/\r?\n/);
  const abschnitte = new Map();
  let fehler = 0;

  for (const bereich of BEREICHE) {
    const von = bereich.von;
    const iVon = von - 1;
    const iBis = Math.min(bereich.bis, zeilen.length);
    if (iVon < 0 || iVon >= zeilen.length) {
      console.error('  FEHLT: ' + bereich.datei + ' (Zeile ' + von + ')');
      fehler++;
      continue;
    }
    const code = zeilen.slice(iVon, iBis).join('\n');
    // Wichtig: Jeder Bereich muss fuer sich gueltig sein.
    try {
      new vm.Script('(function(){' + code + '})');
    } catch (e) {
      console.error('  ' + bereich.datei + ': SYNTAXFEHLER - ' + e.message);
      fehler++;
      continue;
    }
    if (!abschnitte.has(bereich.datei)) abschnitte.set(bereich.datei, []);
    abschnitte.get(bereich.datei).push({
      titel: bereich.titel, code, von: iVon, bis: iBis,
    });
  }

  if (fehler > 0) {
    console.error('\n' + fehler + ' Bereich(e) mit Fehlern - nichts geschrieben.');
    process.exit(1);
  }

  let gesamt = 0;
  for (const [datei, liste] of abschnitte) {
    const z = liste.reduce((s, a) => s + a.code.split('\n').length, 0);
    gesamt += z;
    console.log(datei.padEnd(16) + z + ' Zeilen  (Syntax in Ordnung)');
  }
  console.log('\nInsgesamt: ' + gesamt + ' Zeilen in ' + abschnitte.size + ' Module');

  if (!schreiben) {
    console.log('\nNichts geaendert. Mit --schreiben werden die Dateien geschrieben.');
    return;
  }

  fs.mkdirSync(zielOrdner, { recursive: true });
  for (const [datei, liste] of abschnitte) {
    const inhalt = liste.map(a =>
      '// ============================================================\n'
      + '// ' + a.titel + '\n'
      + '// ============================================================\n'
      + a.code).join('\n\n');
    fs.writeFileSync(path.join(zielOrdner, datei), inhalt, 'utf8');
    console.log('geschrieben: electron/config/' + datei);
  }

  // Die Quelle ohne die Bereiche schreiben.
  const behalten = new Array(zeilen.length).fill(true);
  for (const liste of abschnitte.values()) {
    for (const a of liste) {
      for (let i = a.von; i < a.bis; i++) behalten[i] = false;
    }
  }
  fs.writeFileSync(quelle, zeilen.filter((z, i) => behalten[i]).join('\n'), 'utf8');
  console.log('Quelle verkleinert: electron/config.js');
}

main();
