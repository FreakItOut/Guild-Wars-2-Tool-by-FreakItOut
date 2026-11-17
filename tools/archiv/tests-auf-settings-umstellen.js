// ============================================================
// Die Tests auf die neuen Settings-Module umstellen
// ============================================================
// Die Einstellungen (js/settings.js) wurden in Module aufgeteilt
// (js/settings/*.js). Die Tests, die nur settings.js gelesen
// haben, sehen den Code nicht mehr.
//
// Aufruf:  node tools/tests-auf-settings-umstellen.js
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

    text = text.replace(/lies\('js', 'settings\.js'\)/g, 'ladeSettings()');
    text = text.replace(
      /fs\.readFileSync\(path\.join\(__dirname, '\.\.', 'js', 'settings\.js'\), 'utf8'\)/g,
      'ladeSettings()'
    );
    text = text.replace(
      /fs\.readFileSync\(path\.join\(wurzel, 'js', 'settings\.js'\), 'utf8'\)/g,
      'ladeSettings()'
    );

    if (text === original) continue;

    if (text.includes('ladeSettings()')) {
      const vorhanden = text.match(/const \{ ([^}]+) \} = require\('\.\/sprach-test-helfer'\);/);
      if (vorhanden) {
        const liste = vorhanden[1].split(',').map(s => s.trim()).filter(Boolean);
        if (liste.indexOf('ladeSettings') < 0) {
          liste.push('ladeSettings');
          text = text.replace(vorhanden[0],
            "const { " + liste.join(', ') + " } = require('./sprach-test-helfer');");
        }
      } else {
        const requires = [...text.matchAll(/^const .* = require\([^)]+\);$/gm)];
        if (requires.length > 0) {
          const letzter = requires[requires.length - 1];
          const pos = letzter.index + letzter[0].length;
          text = text.slice(0, pos)
            + "\nconst { ladeSettings } = require('./sprach-test-helfer');"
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
