// ============================================================
// main.js aufteilen
// ============================================================
// Schneidet die grossen Bloecke aus main.js und legt sie als
// Module in electron/main/ ab.
//
// Wichtig: GESCHNITTEN wird immer aus dem Original
// (main-original.js im Temp-Ordner). Nimmt man die aktuelle
// main.js, ist das schon die Fassade - und es entsteht Muell.
//
// Aufruf:  node tools/main-aufteilen.js [--schreiben]
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const quelle = path.join(wurzel, 'electron', 'main.js');
const original = path.join(process.env.TEMP || '', 'main-original.js');
const zielOrdner = path.join(wurzel, 'electron', 'main');

// Die Bereiche, die in eigene Module kommen.
//
// Wichtig: Die Grenzen liegen zwischen ganzen Funktionen. Wer die
// Definition in einem Modul und den Aufruf in einem anderen hat,
// bekommt "x is not defined".
const BEREICHE = [
  {
    datei: 'meldungen.js',
    titel: 'Meldungen, Fehler und das Protokoll',
    von: 133, bis: 464,
  },
  {
    datei: 'fenster.js',
    titel: 'Das Hauptfenster, die Webviews und die Downloads',
    von: 465, bis: 859,
  },
  {
    datei: 'sitzung.js',
    titel: 'Die GW2-Sitzung, das Fenster und der Absturz',
    von: 96, bis: 132,
  },
];

function main() {
  if (!fs.existsSync(original)) {
    console.error('FEHLT: ' + original);
    console.error('Ohne das Original kann main.js nicht neu geschnitten werden.');
    process.exit(1);
  }
  const text = fs.readFileSync(original, 'utf8');
  const zeilen = text.split(/\r?\n/);

  // Jeden Bereich prüfen: der Code muss für sich allein gültig sein.
  const abschnitte = new Map();
  for (const b of BEREICHE) {
    const code = zeilen.slice(b.von - 1, b.bis).join('\n');
    const ok = syntaxOk(code);
    if (!ok) {
      console.error('FEHLER in ' + b.datei + ': ' + ok);
      process.exit(1);
    }
    if (!abschnitte.has(b.datei)) abschnitte.set(b.datei, []);
    abschnitte.get(b.datei).push({ ...b, code });
  }

  let gesamt = 0;
  for (const [datei, liste] of abschnitte) {
    const z = liste.reduce((s, a) => s + a.code.split('\n').length, 0);
    gesamt += z;
    console.log(datei.padEnd(20) + z + ' Zeilen  (Syntax in Ordnung)');
  }
  console.log('\nInsgesamt: ' + gesamt + ' Zeilen in ' + abschnitte.size + ' Module');

  if (!process.argv.includes('--schreiben')) {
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
    console.log('geschrieben: electron/main/' + datei);
  }
}

// Prueft, ob der Code als JavaScript gültig ist.
function syntaxOk(code) {
  const vm = require('vm');
  try {
    new vm.Script('(function(){\n' + code + '\n})');
    return true;
  } catch (e) {
    return e.message;
  }
}

main();
