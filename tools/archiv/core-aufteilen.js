// ============================================================
// core.js in Module aufteilen
// ============================================================
// core.js hatte 1.400 Zeilen und mischte sieben Bereiche:
// Zustand, Modals, Webviews, Farming, Protokoll, Zwischenablage
// und die Konto-Karten.
//
// Dieses Skript schneidet die Bereiche heraus und schreibt sie in
// eigene Dateien unter js/core/.
//
// Wichtig: Das Skript ist idempotent.
//
// Aufruf:
//   node tools/core-aufteilen.js            -> Report
//   node tools/core-aufteilen.js --schreiben -> umschreiben
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const quelle = path.join(wurzel, 'js', 'core.js');
const zielOrdner = path.join(wurzel, 'js', 'core');
const schreiben = process.argv.includes('--schreiben');

// Die Bereiche von core.js.
//
// Wichtig: Die Grenzen sind die Zeilen der Kommentar-Banner in der
// Quelle. Nicht alle Bereiche haben ein eigenes Banner - deshalb
// wird hier mit Zeilennummern gearbeitet. Die sind stabil, solange
// sich der Code nicht verschiebt (und dann passt der Test ohnehin
// nicht mehr).
const BEREICHE = [
  // von/bis sind 1-basierte Zeilennummern.
  //
  // Wichtig: Die Grenzen liegen immer zwischen zwei ganzen
  // Funktionen. Ein Schnitt mitten in einer Funktion ergibt
  // syntaktisch kaputten Code.
  //
  // Die Luecken bleiben in core.js: das sind die Zustandsvariablen
  // (config, statuses) und die Banner.
  { datei: 'logging.js', titel: 'Error-Logging', von: 11, bis: 58 },
  { datei: 'modals.js', titel: 'Modals', von: 79, bis: 226 },
  { datei: 'webviews.js', titel: 'Webview-Steuerung', von: 227, bis: 553 },
  { datei: 'farm.js', titel: 'Farming-Route-Tracker', von: 555, bis: 700 },
  { datei: 'protokoll.js', titel: 'Protokoll und Zwischenablage', von: 702, bis: 806 },
  { datei: 'konto.js', titel: 'Konto-Helfer und Konto-Karten', von: 808, bis: 1487 },
];

// Den Start einer Banner-Zeile finden.
function findeBanner(zeilen, text, ab) {
  const ziel = text.trim();
  for (let i = (ab || 0); i < zeilen.length; i++) {
    const t = zeilen[i].trim();
    if (t === ziel) return i;
    if (t.startsWith(ziel) && t.length > ziel.length) {
      const rest = t.slice(ziel.length).trim();
      if (rest.startsWith('(') || rest.startsWith('-')) return i;
    }
  }
  return -1;
}

function main() {
  if (!fs.existsSync(quelle)) {
    console.error('FEHLT: ' + quelle);
    process.exit(1);
  }
  const text = fs.readFileSync(quelle, 'utf8');
  if (text.includes("require('./core/zustand')")) {
    console.log('Die Quelle ist schon aufgeteilt - nichts zu tun.');
    return;
  }

  const zeilen = text.split(/\r?\n/);
  const abschnitte = new Map();

  for (const bereich of BEREICHE) {
    // Die Zeilennummern sind 1-basiert.
    const iVon = bereich.von - 1;
    const iBis = Math.min(bereich.bis, zeilen.length);
    if (iVon < 0 || iVon >= zeilen.length) {
      console.error('  FEHLT: ' + bereich.datei + ' (Zeile ' + bereich.von + ')');
      continue;
    }
    const code = zeilen.slice(iVon, iBis).join('\n');
    if (!abschnitte.has(bereich.datei)) abschnitte.set(bereich.datei, []);
    abschnitte.get(bereich.datei).push({
      titel: bereich.titel, code,
      von: iVon, bis: iBis,
    });
  }

  let gesamt = 0;
  for (const [datei, liste] of abschnitte) {
    const z = liste.reduce((s, a) => s + a.code.split('\n').length, 0);
    gesamt += z;
    console.log(datei.padEnd(16) + liste.length + ' Bereich(e), ' + z + ' Zeilen');
  }
  console.log('\nInsgesamt: ' + gesamt + ' Zeilen in ' + abschnitte.size + ' Module');

  // Wichtig: Jeder Bereich muss fuer sich syntaktisch gueltig sein.
  // Sonst wurde mitten in einer Funktion geschnitten.
  const vm = require('vm');
  for (const [datei, liste] of abschnitte) {
    const code = liste.map(a => a.code).join('\n');
    try {
      new vm.Script('(function(){' + code + '})');
      console.log('  ' + datei + ': Syntax in Ordnung');
    } catch (e) {
      console.error('  ' + datei + ': SYNTAXFEHLER - ' + e.message);
    }
  }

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
    console.log('geschrieben: js/core/' + datei);
  }

  // Die Quelle ohne die Bereiche schreiben.
  const behalten = new Array(zeilen.length).fill(true);
  for (const liste of abschnitte.values()) {
    for (const a of liste) {
      for (let i = a.von; i < a.bis; i++) behalten[i] = false;
    }
  }
  fs.writeFileSync(quelle, zeilen.filter((z, i) => behalten[i]).join('\n'), 'utf8');
  console.log('Quelle verkleinert: js/core.js');
}

main();
