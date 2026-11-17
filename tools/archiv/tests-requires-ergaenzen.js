// ============================================================
// Fehlende Requires fuer ladeLaunch ergaenzen
// ============================================================
// Beim Umstellen der Tests wurde der Aufruf "ladeLaunch()"
// eingefuegt, aber der passende Require fehlte in vielen Dateien.
//
// Dieses Skript ergaenzt ihn - oder erweitert einen vorhandenen
// Require um "ladeLaunch".
//
// Aufruf:  node tools/tests-requires-ergaenzen.js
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

    if (text.includes('ladeLaunch()')) {
      if (text.includes("const { ladeLaunch } = require('./sprach-test-helfer');")) {
        // Schon da - nichts zu tun.
      } else if (text.includes("require('./sprach-test-helper')")) {
        // Der Require ist da, aber ohne ladeLaunch. Erweitern.
        text = text.replace(
          /const \{ ([^}]+) \} = require\('\.\/sprach-test-helfer'\);/,
          (m, namen) => {
            const liste = namen.split(',').map(s => s.trim()).filter(Boolean);
            if (liste.indexOf('ladeLaunch') < 0) liste.push('ladeLaunch');
            return "const { " + liste.join(', ') + " } = require('./sprach-test-helper');";
          }
        );
      } else {
        // Neuer Require.
        const requires = [...text.matchAll(/^const .* = require\([^)]+\);$/gm)];
        if (requires.length > 0) {
          const letzter = requires[requires.length - 1];
          const pos = letzter.index + letzter[0].length;
          text = text.slice(0, pos)
            + "\nconst { ladeLaunch } = require('./sprach-test-helper');"
            + text.slice(pos);
        }
      }
    }

    // Auch findeFunktion pruefen.
    if (text.includes('findeFunktion(') && !/findeFunktion[^=]*=\s*require/.test(text)) {
      if (text.includes("require('./sprach-test-helper')")) {
        text = text.replace(
          /const \{ ([^}]+) \} = require\('\.\/sprach-test-helfer'\);/,
          (m, namen) => {
            const liste = namen.split(',').map(s => s.trim()).filter(Boolean);
            if (liste.indexOf('findeFunktion') < 0) liste.push('findeFunktion');
            return "const { " + liste.join(', ') + " } = require('./sprach-test-helfer');";
          }
        );
      }
    }

    if (text === original) continue;
    fs.writeFileSync(pfad, text, 'utf8');
    console.log(datei + ' angepasst');
    geaendert++;
  }
  console.log('\n' + geaendert + ' Test-Dateien angepasst.');
}

main();
