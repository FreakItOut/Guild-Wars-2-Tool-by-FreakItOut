// ============================================================
// ES-Module vorbereiten
// ============================================================
// Die Renderer-Dateien teilen sich aktuell den globalen Scope:
// 16 <script>-Tags, 351 Top-Level-Symbole. Jede Datei kann jede
// Funktion jeder anderen benutzen - ohne Import, ohne Warnung.
//
// Das ist die Ursache fuer echte Fehler: Wenn eine Datei umbenannt
// oder eine Funktion umgestellt wird, faellt es erst zur Laufzeit
// auf ("x is not defined") - und der Renderer stirbt dann komplett.
//
// Dieses Skript bereitet die Umstellung auf ES-Module vor. Es
// analysiert die Dateien und erzeugt:
//   1. Eine Import-/Export-Liste je Datei (als Report)
//   2. Ein Skript, das die Dateien tatsaechlich umwandelt
//
// Wichtig: Das Skript aendert NICHHT von selbst. Die Umstellung
// muss von Hand geprueft werden - ein halb umgestellter Renderer
// waere schlimmer als der jetzige Zustand.
//
// Aufruf:
//   node tools/es-module-vorbereiten.js            -> Report
//   node tools/es-module-vorbereiten.js --export    -> Dateien schreiben
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const jsOrdner = path.join(wurzel, 'js');
const exportieren = process.argv.includes('--export');
const ausgabeOrdner = path.join(wurzel, 'tools', 'es-module-plan');

// Die Reihenfolge ist wichtig (siehe index.html).
const DATEIEN = [
  'gemeinsam.js',
  'i18n.js',
  'core.js',
  'accounts.js',
  'setup.js',
  'settings.js',
  'browsers.js',
  'uebersicht.js',
  'alerts.js',
  'addons.js',
  'befehlspalette.js',
  'eventtimer-logik.js',
  'eventtimer.js',
  'shortcuts.js',
  'start.js',
  'app.js',
];

// Alles, was auf der obersten Ebene steht, ist ein Export-Kandidat.
function sammleExporte(text) {
  const namen = new Set();
  // Funktionen
  for (const m of text.matchAll(/^(?:async\s+)?function\s+(\w+)/gm)) {
    namen.add(m[1]);
  }
  // const/let/var
  for (const m of text.matchAll(/^(?:const|let|var)\s+(\w+)\s*=/gm)) {
    namen.add(m[1]);
  }
  // Klassen
  for (const m of text.matchAll(/^class\s+(\w+)/gm)) {
    namen.add(m[1]);
  }
  return [...namen].sort();
}

// Alle Symbole, die in der Datei benutzt werden (grob).
function benutzteSymbole(text) {
  const gefunden = new Set();
  // Funktionsaufrufe: name(
  for (const m of text.matchAll(/\b([a-zA-Z_$][\w$]*)\s*\(/g)) {
    gefunden.add(m[1]);
  }
  // Zuweisungen: name = (aber keine Deklaration)
  for (const m of text.matchAll(/(?<![.\w$])([a-zA-Z_$][\w$]*)\s*=(?!=)/g)) {
    gefunden.add(m[1]);
  }
  return gefunden;
}

// Baut einen Plan, welche Datei welche Symbole von wo bekommt.
function bauePlan() {
  const dateien = {};
  for (const name of DATEIEN) {
    const pfad = path.join(jsOrdner, name);
    if (!fs.existsSync(pfad)) {
      console.error('FEHLT: ' + name);
      continue;
    }
    const text = fs.readFileSync(pfad, 'utf8');
    dateien[name] = {
      text,
      exporte: sammleExporte(text),
      benutzt: benutzteSymbole(text),
    };
  }

  // Wer besitzt welches Symbol?
  const besitzer = new Map();
  for (const [name, info] of Object.entries(dateien)) {
    for (const symbol of info.exporte) {
      if (!besitzer.has(symbol)) besitzer.set(symbol, []);
      besitzer.get(symbol).push(name);
    }
  }

  // Je Datei: die benutzten Symbole, die woanders wohnen.
  const importzeilen = {};
  for (const [name, info] of Object.entries(dateien)) {
    const proQuelle = new Map();
    for (const symbol of info.benutzt) {
      const quelle = besitzer.get(symbol);
      if (!quelle) continue;                 // nicht im Projekt (window, console ...)
      if (quelle.length === 1 && quelle[0] === name) continue;  // selbst
      if (quelle.includes(name)) continue;   // auch selbst definiert
      for (const q of quelle) {
        if (!proQuelle.has(q)) proQuelle.set(q, []);
        proQuelle.get(q).push(symbol);
      }
    }
    importzeilen[name] = proQuelle;
  }

  return { dateien, importzeilen, besitzer };
}

function main() {
  const plan = bauePlan();
  let gesamtImport = 0;

  console.log('=== ES-Module-Plan ===\n');
  for (const [name, proQuelle] of Object.entries(plan.importzeilen)) {
    const anzahl = [...proQuelle.values()].reduce((s, a) => s + a.length, 0);
    gesamtImport += anzahl;
    console.log(name + '  (' + plan.dateien[name].exporte.length + ' Exporte, ' + anzahl + ' Importe)');
    for (const [quelle, symbole] of proQuelle) {
      console.log('   aus ' + quelle + ': ' + symbole.join(', '));
    }
  }
  console.log('\nGesamt: ' + gesamtImport + ' Importe, ' + Object.keys(plan.dateien).length + ' Dateien');

  if (!exportieren) {
    console.log('\nNichts geaendert. Mit --export werden die Dateien geschrieben.');
    return;
  }

  // Die vorbereiteten Dateien schreiben. Die Originale bleiben
  // unangetastet - der Vergleich ist moeglich.
  fs.mkdirSync(ausgabeOrdner, { recursive: true });
  for (const [name, info] of Object.entries(plan.dateien)) {
    let neu = info.text;

    // 1) Die Exporte anhaengen.
    if (info.exporte.length) {
      neu += '\n// ============================================================\n'
        + '// Exporte (fuer die ES-Module-Umstellung)\n'
        + '// ============================================================\n'
        + 'export { ' + info.exporte.join(', ') + ' };\n';
    }

    // 2) Die Imports an den Anfang.
    const proQuelle = plan.importzeilen[name];
    const importZeilen = [];
    for (const [quelle, symbole] of proQuelle) {
      const modul = './' + quelle.replace(/\.js$/, '.mjs');
      importZeilen.push("import { " + symbole.join(', ') + " } from '" + modul + "';");
    }
    if (importZeilen.length) {
      neu = importZeilen.join('\n') + '\n\n' + neu;
    }

    const ziel = path.join(ausgabeOrdner, name.replace(/\.js$/, '.mjs'));
    fs.writeFileSync(ziel, neu, 'utf8');
  }
  console.log('\nGeschrieben nach: ' + path.relative(wurzel, ausgabeOrdner));
  console.log('Die Originale sind unveraendert - der Vergleich ist moeglich.');
}

main();
