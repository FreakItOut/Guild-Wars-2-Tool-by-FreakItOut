// ============================================================
// Die Tests auf die neuen Kern-Module umstellen
// ============================================================
// Der Kern des Renderers (js/core.js) wurde in Module aufgeteilt
// (js/core/*.js). Die Tests, die nur core.js gelesen haben, sehen
// den Code nicht mehr.
//
// Dieses Skript ersetzt "lies('js', 'core.js')" durch "ladeCore()"
// und ergaenzt den passenden Require.
//
// Aufruf:  node tools/tests-auf-core-umstellen.js
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const toolsOrdner = path.join(wurzel, 'tools');

function main() {
  let geaendert = 0;
  const dateien = fs.readdirSync(toolsOrdner).filter(f => f.startsWith('test-') && f.endsWith('.js'));

  for (const datei of dateien) {
    const pfad = path.join(toolsOrdner, datei);
    let text = fs.readFileSync(pfad, 'utf8');
    const original = text;

    // Das Lesen von core.js ersetzen.
    text = text.replace(/lies\('js', 'core\.js'\)/g, 'ladeCore()');
    text = text.replace(
      /fs\.readFileSync\(path\.join\(__dirname, '\.\.', 'js', 'core\.js'\), 'utf8'\)/g,
      'ladeCore()'
    );
    text = text.replace(
      /fs\.readFileSync\(path\.join\(wurzel, 'js', 'core\.js'\), 'utf8'\)/g,
      'ladeCore()'
    );

    if (text === original) continue;

    // Den Require ergaenzen.
    if (text.includes('ladeCore()')) {
      const vorhanden = text.match(/const \{ ([^}]+) \} = require\('\.\/sprach-test-helfer'\);/);
      if (vorhanden) {
        const liste = vorhanden[1].split(',').map(s => s.trim()).filter(Boolean);
        if (liste.indexOf('ladeCore') < 0) {
          liste.push('ladeCore');
          text = text.replace(vorhanden[0],
            "const { " + liste.join(', ') + " } = require('./sprach-test-helfer');");
        }
      } else {
        const requires = [...text.matchAll(/^const .* = require\([^)]+\);$/gm)];
        if (requires.length > 0) {
          const letzter = requires[requires.length - 1];
          const pos = letzter.index + letzter[0].length;
          text = text.slice(0, pos)
            + "\nconst { ladeCore } = require('./sprach-test-helfer');"
            + text.slice(pos);
        }
      }
    }

    fs.writeFileSync(pfad, text, 'utf8');
    console.log(datei + ' angepasst');
    geaendert++;
  }
  console.log('\n' + geaendert + ' Test-Dateien angepasst.');
}

main();
