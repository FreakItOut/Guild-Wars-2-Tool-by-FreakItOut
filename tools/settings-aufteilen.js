// ============================================================
// settings.js in Module aufteilen
// ============================================================
// settings.js hatte 1.569 Zeilen und mischte neun Bereiche:
// den Dialog, die Arg-Presets, die Suche, die Diagnose, das
// Update, die Datenpfade, das Protokoll, die Kalibrierung und
// das Theme.
//
// Die Grenzen sind die Zeilen, an denen ein Top-Block endet.
// Das Skript prueft jeden Schnitt - ein Schnitt mitten in einer
// Funktion ergibt kaputten Code.
//
// Aufruf:
//   node tools/settings-aufteilen.js            -> Report
//   node tools/settings-aufteilen.js --schreiben -> umschreiben
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const wurzel = path.join(__dirname, '..');
const quelle = path.join(wurzel, 'js', 'settings.js');
const zielOrdner = path.join(wurzel, 'js', 'settings');
const schreiben = process.argv.includes('--schreiben');

// Die Bereiche.
//
// Wichtig: "bis" ist die LETZTE Zeile des Bereichs. Die Zeilen
// dazwischen (Kommentare, Leerzeilen) bleiben in settings.js.
const BEREICHE = [
  { datei: 'dialog.js', titel: 'Der Einstellungs-Dialog', von: 20, bis: 255 },
  { datei: 'suche.js', titel: 'Suche und Diagnose', von: 256, bis: 341 },
  { datei: 'update.js', titel: 'Updates', von: 342, bis: 427 },
  { datei: 'daten.js', titel: 'Ordner, Cache, Sicherung und Papierkorb', von: 428, bis: 697 },
  { datei: 'protokoll.js', titel: 'Protokoll und Fehlerprotokoll', von: 698, bis: 783 },
  { datei: 'blish.js', titel: 'Blish, Backup und API', von: 784, bis: 1051 },
  { datei: 'kalibrieren.js', titel: 'Die Anmeldung einmessen', von: 1052, bis: 1237 },
  { datei: 'theme.js', titel: 'Die Farben und der helle Modus', von: 1238, bis: 1569 },
];

function main() {
  if (!fs.existsSync(quelle)) {
    console.error('FEHLT: ' + quelle);
    process.exit(1);
  }
  const text = fs.readFileSync(quelle, 'utf8');
  if (text.includes("require('./settings/zustand')")) {
    console.log('Die Quelle ist schon aufgeteilt - nichts zu tun.');
    return;
  }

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
    console.log(datei.padEnd(18) + z + ' Zeilen  (Syntax in Ordnung)');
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
    console.log('geschrieben: js/settings/' + datei);
  }

  // Die Quelle ohne die Bereiche schreiben.
  const behalten = new Array(zeilen.length).fill(true);
  for (const liste of abschnitte.values()) {
    for (const a of liste) {
      for (let i = a.von; i < a.bis; i++) behalten[i] = false;
    }
  }
  fs.writeFileSync(quelle, zeilen.filter((z, i) => behalten[i]).join('\n'), 'utf8');
  console.log('Quelle verkleinert: js/settings.js');
}

main();
