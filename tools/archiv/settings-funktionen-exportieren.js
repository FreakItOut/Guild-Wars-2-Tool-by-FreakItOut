// ============================================================
// Die Funktionen der Settings-Module nach window legen
// ============================================================
// Die Dateien teilen sich den globalen Scope. Nach der Aufteilung
// von settings.js liegt jede Funktion in einem Modul.
//
// Aufruf:  node tools/settings-funktionen-exportieren.js
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const ordner = path.join(wurzel, 'js', 'settings');

// Alle Funktionen, die exportiert werden sollen.
//
// Wichtig: Es werden ALLE Funktionen exportiert, die im Modul
// stehen - nicht nur eine Auswahl. So kann nichts fehlen.
function sammleFunktionen(text) {
  const namen = new Set();
  for (const m of text.matchAll(/^(?:async\s+)?function\s+(\w+)/gm)) namen.add(m[1]);
  return [...namen].sort();
}

function main() {
  let geaendert = 0;
  for (const datei of fs.readdirSync(ordner).filter(f => f.endsWith('.js'))) {
    const pfad = path.join(ordner, datei);
    let text = fs.readFileSync(pfad, 'utf8');
    if (text.includes('__exportiert')) {
      console.log(datei.padEnd(18) + 'schon exportiert');
      continue;
    }
    const funktionen = sammleFunktionen(text);
    if (!funktionen.length) {
      console.log(datei.padEnd(18) + 'keine Funktionen');
      continue;
    }

    const block = [
      '',
      '// Nach window legen, damit die anderen Dateien die Funktionen finden.',
      '//',
      '// Wichtig: Die Dateien teilen sich den globalen Scope. Ohne das',
      '// waeren die Funktionen nach der Aufteilung unerreichbar.',
      'if (typeof window !== \'undefined\') {',
      '  /* __exportiert */',
      ...funktionen.map(f => '  window.' + f + ' = ' + f + ';'),
      '}',
      '',
    ].join('\n');

    fs.writeFileSync(pfad, text + block, 'utf8');
    console.log(datei.padEnd(18) + funktionen.length + ' Funktionen exportiert');
    geaendert++;
  }
  console.log('\n' + geaendert + ' Module erweitert.');
}

main();
