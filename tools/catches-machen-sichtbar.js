// ============================================================
// Leere catch-Bloecke mit Logging versehen
// ============================================================
// Vorher gab es ueber 200 leere catch-Bloecke. Ein echter Fehler
// (defekte Config, fehlende Datei, blockierter Start) wurde still
// ignoriert - genau die Art von Bug, die zu "nichts passiert" fuehrt.
//
// Wichtig: NICHT jeder leere Catch ist ein Fehler. Viele sind
// gutartig:
//   try { clearTimeout(t) } catch (e) {}   - clearTimeout wirft nie
//   try { fs.unlinkSync(x) } catch (e) {}  - Datei darf fehlen
//
// Deshalb unterscheidet dieses Skript:
//   - "harmlos"  - bekannte Muster (Timer, optionale Dateien)
//   - "kritisch" - alles andere -> bekommt log.trotz(e, 'kontext')
//
// Aufruf:  node tools/catches-machen-sichtbar.js [--pruefen] [--datei=electron/launch.js]

const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const nurPruefen = process.argv.includes('--pruefen');
const dateiArg = process.argv.find(a => a.startsWith('--datei='));

// Muster, bei denen ein Fehler normal ist.
// Das sind Regexe auf dem Inhalt des try-Blocks.
const HARMLOS = [
  { muster: /clearTimeout\(/, grund: 'clearTimeout wirft nie' },
  { muster: /clearInterval\(/, grund: 'clearInterval wirft nie' },
  { muster: /fs\.unlinkSync\(.*\.bak/, grund: 'die Sicherung darf fehlen' },
  { muster: /fs\.unlinkSync\(.*\.prev/, grund: 'die Vorversion darf fehlen' },
  { muster: /fs\.unlinkSync\(.*altPrev/, grund: 'die alte Vorversion darf fehlen' },
  { muster: /fs\.renameSync\(.*\.prev/, grund: 'die Vorversion darf fehlen' },
  { muster: /fs\.existsSync\(/, grund: 'existsSync wirft praktisch nie' },
  { muster: /statusToRenderer\(/, grund: 'das Fenster kann schon weg sein' },
  { muster: /beendeBlishHUD\(/, grund: 'der Prozess kann schon weg sein' },
  { muster: /gw2proc\.abmelde\(/, grund: 'der Prozess kann schon beendet sein' },
  { muster: /benachrichtigeAbsturz\(/, grund: 'die Meldung ist nicht wichtig' },
  { muster: /fs\.statSync\(pp\)/, grund: 'die alte Datei darf fehlen' },
  { muster: /speichereKonto\(.*profileSize/, grund: 'die Groesse ist nur Kosmetik' },
];

// Sammelt die Dateien, die bearbeitet werden sollen.
//
// Wichtig: auch die Unterordner (electron/ipc, electron/main, js/core,
// js/settings ...). Vorher blieben genau die Dateien aussen vor, in
// denen die meisten Fehler still verschluckt wurden.
function sammleJs(ordner, out) {
  let eintraege = [];
  try { eintraege = fs.readdirSync(ordner, { withFileTypes: true }); }
  catch (e) { return out; }
  for (const e of eintraege) {
    if (e.name === 'node_modules' || e.name === 'dist' || e.name === 'release') continue;
    const voll = path.join(ordner, e.name);
    if (e.isDirectory()) sammleJs(voll, out);
    else if (e.isFile() && e.name.endsWith('.js')) out.push(voll);
  }
  return out;
}

function sammleDateien() {
  if (dateiArg) {
    return [path.join(wurzel, dateiArg.slice('--datei='.length))];
  }
  return [
    ...sammleJs(path.join(wurzel, 'electron'), []),
    ...sammleJs(path.join(wurzel, 'js'), []),
  ];
}

// Ist der Catch harmlos?
function istHarmlos(tryInhalt) {
  for (const regel of HARMLOS) {
    if (regel.muster.test(tryInhalt)) return regel.grund;
  }
  return null;
}

// Alle leeren catch-Bloecke finden.
// Ein leerer Catch sieht so aus: catch (e) { }  - auch mit Zeilenumbruch.
function findeLeereCatches(text) {
  const treffer = [];
  const muster = /catch\s*\(\s*(\w+)\s*\)\s*\{\s*\}/g;
  let m;
  while ((m = muster.exec(text)) !== null) {
    treffer.push({
      start: m.index,
      ende: m.index + m[0].length,
      text: m[0],
      variable: m[1],
    });
  }
  return treffer;
}

// Den try-Block finden, zu dem ein Catch gehoert.
function findeTryBlock(text, catchStart) {
  // Von hinten suchen: das letzte 'try {' vor dem Catch.
  const davor = text.slice(0, catchStart);
  const idx = davor.lastIndexOf('try {');
  if (idx < 0) return '';
  // Klammern zaehlen, um das Ende des try-Blocks zu finden.
  let tiefe = 0;
  for (let i = idx + 3; i < davor.length; i++) {
    if (davor[i] === '{') tiefe++;
    else if (davor[i] === '}') {
      tiefe--;
      if (tiefe === 0) return davor.slice(idx, i + 1);
    }
  }
  return davor.slice(idx);
}

// Den Kontext fuer den Log-Aufruf ableiten (Dateiname + Zeilennummer).
function kontextFuer(datei, position) {
  const zeile = textZeilenBis(datei, position);
  return path.basename(datei, '.js') + '.' + zeile;
}

function textZeilenBis(datei, position) {
  try {
    const inhalt = fs.readFileSync(datei, 'utf8');
    return inhalt.slice(0, position).split('\n').length;
  } catch (e) {
    return 0;
  }
}

function main() {
  const statistik = { harmlos: 0, kritisch: 0, dateien: 0 };
  const detail = [];

  for (const datei of sammleDateien()) {
    if (!fs.existsSync(datei)) continue;
    const text = fs.readFileSync(datei, 'utf8');
    const leer = findeLeereCatches(text);
    if (leer.length === 0) continue;

    statistik.dateien++;
    // Von hinten nach vorn arbeiten, damit die Positionen gueltig bleiben.
    const neueParts = [];
    let letztePos = 0;
    let geaendert = false;

    for (const c of leer) {
      const tryBlock = findeTryBlock(text.slice(0, c.start), c.start);
      const grund = istHarmlos(tryBlock);

      if (grund) {
        statistik.harmlos++;
        detail.push('  harmlos  ' + kontextFuer(datei, c.start) + '  (' + grund + ')');
        // Kommentar einfuegen, damit klar ist, warum der Fehler egal ist.
        const kommentar = ' catch (' + c.variable + ') { /* ' + grund + ' */ }';
        neueParts.push(text.slice(letztePos, c.start));
        neueParts.push(kommentar);
        letztePos = c.ende;
        geaendert = true;
      } else {
        statistik.kritisch++;
        detail.push('  KRITISCH ' + kontextFuer(datei, c.start));
        // Mit Logging versehen.
        const kontext = kontextFuer(datei, c.start);
        const ersatz = ' catch (' + c.variable + ') { log.trotz(' + c.variable + ", '" + kontext + "'); }";
        neueParts.push(text.slice(letztePos, c.start));
        neueParts.push(ersatz);
        letztePos = c.ende;
        geaendert = true;
      }
    }
    neueParts.push(text.slice(letztePos));
    let neu = neueParts.join('');

    // Das Logging-Modul einbinden, wenn es gebraucht wird.
    // Im Renderer gibt es logError() - dort wird das benutzt.
    // Im Hauptprozess gibt es das logging-Modul.
    const istRenderer = datei.includes(path.sep + 'js' + path.sep);
    if (istRenderer) {
      // Im Renderer: logError(kontext, fehler) statt log.trotz().
      neu = neu.replace(/log\.trotz\(/g, 'logError(');
      // Der Kontext ist bei logError der erste Parameter.
      neu = neu.replace(/logError\((\w+), '([^']+)'\)/g, "logError('$2', $1)");
    } else {
      const brauchtLog = neu.includes('log.trotz(');
      if (brauchtLog && !/require\([^)]*logging'\)/.test(neu)) {
        // Nach dem letzten require einfuegen. Der Pfad muss relativ
        // zur Datei stimmen - sonst findet Node das Modul nicht.
        const requires = [...neu.matchAll(/^const .* = require\([^)]+\);$/gm)];
        if (requires.length > 0) {
          const letzter = requires[requires.length - 1];
          const pos = letzter.index + letzter[0].length;
          let rel = path.relative(path.dirname(datei), path.join(wurzel, 'electron', 'logging'))
            .replace(/\\/g, '/');
          if (!rel.startsWith('.')) rel = './' + rel;
          const einrueckung = '// Zentrales Protokoll fuer Fehler, die frueher still\n'
            + '// verschluckt wurden.\n'
            + "const log = require('" + rel + "');\n";
          neu = neu.slice(0, pos) + '\n' + einrueckung + neu.slice(pos);
        }
      }
    }

    if (geaendert && !nurPruefen) {
      fs.writeFileSync(datei, neu, 'utf8');
    }
  }

  console.log('Dateien mit leeren Catches: ' + statistik.dateien);
  console.log('  harmlos  (bekanntes Muster): ' + statistik.harmlos);
  console.log('  kritisch (bekommt Logging):   ' + statistik.kritisch);
  if (nurPruefen) {
    console.log('\nDetails:');
    for (const d of detail) console.log(d);
  }
}

main();
