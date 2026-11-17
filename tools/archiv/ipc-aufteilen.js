// ============================================================
// ipc.js in Module aufteilen
// ============================================================
// ipc.js hatte 1.588 Zeilen und 60 IPC-Handler. Die Bereiche:
// die Pfade, die Konten, der Import/Export, das Protokoll, die
// Diagnose, die Preisalarme, die Einstellungen und das Update.
//
// Die Bereiche werden an den Kommentar-Bannern getrennt. Jeder
// Schnitt wird geprueft - ein Schnitt mitten in einem Handler
// ergibt kaputten Code.
//
// Aufruf:
//   node tools/ipc-aufteilen.js            -> Report
//   node tools/ipc-aufteilen.js --schreiben -> umschreiben
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const wurzel = path.join(__dirname, '..');
const quelle = path.join(wurzel, 'electron', 'ipc.js');
const zielOrdner = path.join(wurzel, 'electron', 'ipc');
const schreiben = process.argv.includes('--schreiben');

// Die Bereiche.
//
// Wichtig: "von" und "bis" sind 1-basierte Zeilennummern. "bis" ist
// die LETZTE Zeile des Bereichs (die Banner-Zeilen dazwischen
// bleiben in ipc.js).
const BEREICHE = [
  { datei: 'pfade.js', titel: 'Dateien, Pfade und GW2', von: 51, bis: 231 },
  { datei: 'benachrichtigung.js', titel: 'Benachrichtigungen und Setup', von: 235, bis: 817 },
  { datei: 'konten.js', titel: 'Konten, Profile und die Config', von: 821, bis: 1240 },
  // Wichtig: Der Bereich beginnt bei 1266. Die Zeilen 1251-1265
  // (fehlerlogPfad, rotiereFehlerlog und MAX_FEHLERLOG) stehen jetzt
  // in electron/ipc/fehlerlog.js - sonst waeren sie doppelt.
  { datei: 'protokoll.js', titel: 'Protokoll, Diagnose und die App', von: 1266, bis: 1436 },
  { datei: 'erweiterungen.js', titel: 'AddOns, Artikel, Preisalarme und die Uebersicht', von: 1440, bis: 1478 },
  // Wichtig: Zeile 1576 ist das "}" von registerIpc - die gehoert
  // nicht in den Bereich.
  { datei: 'einstellungen.js', titel: 'Discord, Einstellungen und das Update', von: 1482, bis: 1575 },
];

// Zeilen, die in KEIN Modul landen.
//
// Wichtig: Die Helfer fuer die Fehlerprotokolldatei stehen jetzt in
// electron/ipc/fehlerlog.js. Sie werden hier ausgeschnitten, damit
// sie nicht doppelt sind.
const AUSSCHNEIDEN = [
  { von: 1244, bis: 1265 },
];

function main() {
  if (!fs.existsSync(quelle)) {
    console.error('FEHLT: ' + quelle);
    process.exit(1);
  }
  // Wichtig: Geschnitten wird immer aus dem Original. Nimmt man die
  // aktuelle ipc.js, ist das schon die Fassade - und es entsteht
  // Muell.
  const original = path.join(process.env.TEMP || '', 'ipc-original.js');
  if (!fs.existsSync(original)) {
    console.error('FEHLT: ' + original);
    console.error('Ohne das Original kann nicht neu geschnitten werden.');
    console.error('Mit "node tools/ipc-original-sichern.js" holen (aus dem letzten Build).');
    process.exit(1);
  }
  const text = fs.readFileSync(original, 'utf8');

  const zeilen = text.split(/\r?\n/);
  const abschnitte = new Map();
  let fehler = 0;

  for (const bereich of BEREICHE) {
    const iVon = bereich.von - 1;
    const iBis = Math.min(bereich.bis, zeilen.length);
    if (iVon < 0 || iVon >= zeilen.length) {
      console.error('  FEHLT: ' + bereich.datei + ' (Zeile ' + bereich.von + ')');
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
    console.log(datei.padEnd(20) + z + ' Zeilen  (Syntax in Ordnung)');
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
    console.log('geschrieben: electron/ipc/' + datei);
  }

  // Die Quelle ohne die Bereiche schreiben.
  const behalten = new Array(zeilen.length).fill(true);
  for (const liste of abschnitte.values()) {
    for (const a of liste) {
      for (let i = a.von; i < a.bis; i++) behalten[i] = false;
    }
  }
  // Wichtig: Die ausgeschnittenen Zeilen kommen in KEIN Modul und
  // auch nicht in die Fassade. Sonst waeren die Helfer doppelt
  // (einmal in electron/ipc/fehlerlog.js, einmal in der Fassade).
  for (const a of AUSSCHNEIDEN) {
    for (let i = a.von; i < a.bis; i++) behalten[i] = false;
  }
  // Wichtig: Hier wird nur der REST geschrieben. Die Fassade
  // (tools/ipc-fassade.js) wird danach von tools/ipc-neu-bauen.js
  // eingesetzt.
  fs.writeFileSync(quelle, zeilen.filter((z, i) => behalten[i]).join('\n'), 'utf8');
  console.log('Quelle verkleinert: electron/ipc.js');
}

main();
