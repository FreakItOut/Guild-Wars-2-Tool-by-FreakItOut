// ============================================================
// Die Tests auf die neuen Config-Module umstellen
// ============================================================
// Die Config des Hauptprozesses (electron/config.js) wurde in
// Module aufgeteilt (electron/config/*.js). Die Tests, die nur
// config.js gelesen haben, sehen den Code nicht mehr.
//
// Aufruf:  node tools/tests-auf-config-umstellen.js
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

    text = text.replace(/lies\('electron', 'config\.js'\)/g, 'ladeConfig()');
    text = text.replace(
      /fs\.readFileSync\(path\.join\(__dirname, '\.\.', 'electron', 'config\.js'\), 'utf8'\)/g,
      'ladeConfig()'
    );
    text = text.replace(
      /fs\.readFileSync\(path\.join\(wurzel, 'electron', 'config\.js'\), 'utf8'\)/g,
      'ladeConfig()'
    );

    if (text === original) continue;

    if (text.includes('ladeConfig()')) {
      const vorhanden = text.match(/const \{ ([^}]+) \} = require\('\.\/sprach-test-helfer'\);/);
      if (vorhanden) {
        const liste = vorhanden[1].split(',').map(s => s.trim()).filter(Boolean);
        if (liste.indexOf('ladeConfig') < 0) {
          liste.push('ladeConfig');
          text = text.replace(vorhanden[0],
            "const { " + liste.join(', ') + " } = require('./sprach-test-helfer');");
        }
      } else {
        const requires = [...text.matchAll(/^const .* = require\([^)]+\);$/gm)];
        if (requires.length > 0) {
          const letzter = requires[requires.length - 1];
          const pos = letzter.index + letzter[0].length;
          text = text.slice(0, pos)
            + "\nconst { ladeConfig } = require('./sprach-test-helfer');"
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
