// ============================================================
// Aufrufe auf den Zustand umstellen
// ============================================================
// Nach dem Aufteilen der Module braucht ein Modul die Funktionen
// der anderen. Das geht ueber den Zustand:
//   schedulePlayKey(...)   ->   zustand.schedulePlayKey(...)
//
// Wichtig: Nur Aufrufe werden umgestellt - Definitionen und
// Kommentare bleiben unberuehrt.
//
// Aufruf:  node tools/launch-aufrufe-umstellen.js [datei.js ...]
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');

// Die Funktionen, die ueber den Zustand kommen.
const UEBER_ZUSTAND = [
  'schedulePlayKey', 'doPlayKey', 'logAutoStartHint', 'launchRetry',
  'speichereProfil', 'recordPlaytime', 'finishSession', 'stoppeGw2Sanft',
  'starteKonto', 'starteKontoOhneSperre', 'mitStartSperre', 'startModus',
  'warteAufEnde',
];

function ohneKommentare(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

function main() {
  const argumente = process.argv.slice(2);
  const dateien = argumente.length
    ? argumente.map(a => path.resolve(wurzel, a))
    : fs.readdirSync(path.join(wurzel, 'electron', 'launch'))
      .filter(f => f.endsWith('.js'))
      .map(f => path.join(wurzel, 'electron', 'launch', f));

  let geaendert = 0;
  for (const datei of dateien) {
    if (!fs.existsSync(datei)) continue;
    const text = fs.readFileSync(datei, 'utf8');
    const zeilen = text.split('\n');
    let treffer = 0;

    for (let i = 0; i < zeilen.length; i++) {
      const zeile = zeilen[i];
      // Keine Definitionen anfassen ("function name(").
      if (/^\s*(?:async\s+)?function\s/.test(zeile)) continue;
      // Keine Kommentarzeilen.
      const ohneKommentar = zeile.replace(/\/\/.*$/, '');
      for (const name of UEBER_ZUSTAND) {
        // Aufruf finden: nicht "function name", nicht "name.x", nicht
        // "zustand.name" und nicht ".name" (Eigenschaft).
        const muster = new RegExp('(^|[^.\\w$])' + name + '\\s*\\(', 'g');
        if (!muster.test(ohneKommentar)) continue;
        // "function name(" ausschliessen.
        if (new RegExp('function\\s+' + name + '\\s*\\(').test(ohneKommentar)) continue;
        const neu = ohneKommentar.replace(
          new RegExp('(^|[^.\\w$])' + name + '\\s*\\(', 'g'),
          '$1zustand.' + name + '('
        );
        zeilen[i] = zeile.replace(ohneKommentar, neu);
        treffer++;
      }
    }

    if (treffer > 0) {
      fs.writeFileSync(datei, zeilen.join('\n'), 'utf8');
      console.log(path.relative(wurzel, datei) + ': ' + treffer + ' Aufrufe umgestellt');
      geaendert += treffer;
    }
  }
  console.log('\n' + geaendert + ' Aufrufe umgestellt.');
}

main();
