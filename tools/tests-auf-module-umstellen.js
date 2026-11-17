// ============================================================
// Die Tests auf die neuen Module umstellen
// ============================================================
// Die Start-Logik liegt jetzt auf mehreren Dateien. Die Tests, die
// nur electron/launch.js gelesen haben, sehen den Code nicht mehr.
//
// Dieses Skript ersetzt "lies('electron', 'launch.js')" durch
// "ladeLaunch()" und ergaenzt den passenden Require.
//
// Aufruf:  node tools/tests-auf-module-umstellen.js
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

    // Das Lesen von launch.js ersetzen.
    text = text.replace(/lies\('electron', 'launch\.js'\)/g, 'ladeLaunch()');
    text = text.replace(
      /fs\.readFileSync\(path\.join\(__dirname, '\.\.', 'electron', 'launch\.js'\), 'utf8'\)/g,
      'ladeLaunch()'
    );
    text = text.replace(
      /fs\.readFileSync\(path\.join\(wurzel, 'electron', 'launch\.js'\), 'utf8'\)/g,
      'ladeLaunch()'
    );

    if (text === original) continue;

    // Den Require ergaenzen, falls er fehlt.
    if (text.includes('ladeLaunch()') && !text.includes("require('./sprach-test-helfer')")) {
      const requires = [...text.matchAll(/^const .* = require\([^)]+\);$/gm)];
      if (requires.length > 0) {
        const letzter = requires[requires.length - 1];
        const pos = letzter.index + letzter[0].length;
        text = text.slice(0, pos)
          + "\nconst { ladeLaunch } = require('./sprach-test-helfer');"
          + text.slice(pos);
      }
    }

    fs.writeFileSync(pfad, text, 'utf8');
    console.log(datei + ' angepasst');
    geaendert++;
  }
  console.log('\n' + geaendert + ' Test-Dateien angepasst.');
}

main();
