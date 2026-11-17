// Passt die Tests an die neuen Module in electron/main/ an.
//
// Wichtig: Nach dem Aufteilen von main.js liegen viele Funktionen
// in electron/main/*.js. Die Tests suchen sie aber in main.js.
// Deshalb lesen sie jetzt "den Hauptprozess" - das ist main.js
// PLUS die Module.
//
// Aufruf:  node tools/tests-auf-main-anpassen.js
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const testOrdner = path.join(wurzel, 'tools');

let geaendert = 0;
for (const name of fs.readdirSync(testOrdner).filter(f => /^test-.*\.js$/.test(f))) {
  const datei = path.join(testOrdner, name);
  let text = fs.readFileSync(datei, 'utf8');
  const vorher = text;

  // 1. Der Import von ladeMain.
  if (text.includes("lies('electron', 'main.js')")) {
    if (!text.includes('ladeMain')) {
      // Den Import ergaenzen.
      const muster = /const \{([^}]+)\} = require\('\.\/sprach-test-helfer'\);/;
      if (muster.test(text)) {
        text = text.replace(muster, (m, namen) => {
          const liste = namen.split(',').map(x => x.trim()).filter(Boolean);
          liste.push('ladeMain');
          return 'const { ' + liste.join(', ') + " } = require('./sprach-test-helfer');";
        });
      } else {
        // Kein Import vorhanden - einen ergaenzen.
        const anker = /const\s+lies\s*=\s*\(\.\.\.teile\)\s*=>/;
        if (anker.test(text)) {
          text = text.replace(anker, "const { ladeMain } = require('./sprach-test-helfer');\n$&");
        }
      }
    }
    // 2. Das Lesen umstellen.
    text = text.replace(/lies\('electron',\s*'main\.js'\)/g, 'ladeMain()');
    text = text.replace(/lies\("electron",\s*"main\.js"\)/g, 'ladeMain()');
  }

  if (text !== vorher) {
    fs.writeFileSync(datei, text, 'utf8');
    console.log(name + ' angepasst');
    geaendert++;
  }
}
console.log('\n' + geaendert + ' Testdateien angepasst.');
