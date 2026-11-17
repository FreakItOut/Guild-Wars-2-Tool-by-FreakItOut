// ============================================================
// Die Requires an die richtige Stelle setzen
// ============================================================
// Beim Umstellen der Tests wurde der Require fuer ladeLaunch an
// das ENDE der Datei gesetzt. Wird die Funktion aber schon oben
// benutzt, gibt es einen ReferenceError ("Cannot access before
// initialization").
//
// Dieses Skript setzt den Require an den Anfang - direkt nach den
// anderen Requires.
//
// Aufruf:  node tools/tests-requires-vorziehen.js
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

    // Den Require-Block finden (eine oder mehrere Zeilen).
    const muster = /^const \{ ladeLaunch \} = require\('\.\/sprach-test-helfer'\);$/m;
    const m = muster.exec(text);
    if (!m) continue;

    // Wird ladeLaunch VOR dem Require benutzt? Dann muss er nach oben.
    const vor = text.slice(0, m.index);
    const nach = text.slice(m.index + m[0].length);
    const brauchtNachOben = /ladeLaunch\s*\(/.test(vor);

    if (!brauchtNachOben) continue;

    // Den Require entfernen und an die richtige Stelle setzen: nach
    // dem letzten anderen Require ganz oben.
    text = text.slice(0, m.index) + text.slice(m.index + m[0].length + 1);

    // Die Einfuegestelle: nach dem letzten "require(...)" in den
    // ersten 40 Zeilen.
    const zeilen = text.split('\n');
    let letzteRequire = -1;
    for (let i = 0; i < Math.min(40, zeilen.length); i++) {
      if (/^const .* = require\([^)]+\);$/.test(zeilen[i])) letzteRequire = i;
    }
    if (letzteRequire < 0) continue;
    zeilen.splice(letzteRequire + 1, 0, "const { ladeLaunch } = require('./sprach-test-helfer');");
    text = zeilen.join('\n');

    fs.writeFileSync(pfad, text, 'utf8');
    console.log(datei + ' - Require vorgezogen');
    geaendert++;
  }
  console.log('\n' + geaendert + ' Test-Dateien angepasst.');
}

main();
