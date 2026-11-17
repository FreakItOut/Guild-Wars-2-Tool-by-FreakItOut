// ============================================================
// ipc.js komplett neu bauen
// ============================================================
// Das Aufteilen schneidet die Bereiche aus ipc.js. Danach muss
// die Fassade wiederhergestellt werden.
//
// Wichtig: GESCHNITTEN wird immer aus dem Original
// (ipc-original.js im Temp-Ordner). Nimmt man die aktuelle
// ipc.js, ist das schon die Fassade - und es entsteht Muell.
//
// Aufruf:  node tools/ipc-neu-bauen.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const wurzel = path.join(__dirname, '..');
const toolsOrdner = path.join(wurzel, 'tools');

function lauf(befehl, argumente) {
  try {
    execFileSync(process.execPath, [path.join(toolsOrdner, befehl)].concat(argumente || []), {
      cwd: wurzel, stdio: 'pipe',
    });
  } catch (e) {
    console.error('FEHLER bei ' + befehl + ': ' + (e.stdout || e.message));
    process.exit(1);
  }
}

console.log('1. Das Original sicherstellen...');
// Wenn das Original fehlt, wird es aus dem letzten Build geholt.
const original = path.join(process.env.TEMP || '', 'ipc-original.js');
if (!fs.existsSync(original)) {
  lauf('ipc-original-sichern.js');
}

console.log('2. Die Bereiche schneiden...');
// Wichtig: Der Ordner wird vorher geleert. Sonst erkennt das
// Modul-Bau-Skript die schon fertigen Module und ueberspringt sie -
// und die Aenderungen an den Importen wuerden nicht uebernommen.
//
// Ausgenommen ist fehlerlog.js: das ist handgeschrieben und wird
// nach dem Bau wiederhergestellt.
const fehlerlogSichern = path.join(wurzel, 'electron', 'ipc', 'fehlerlog.js');
let fehlerlogText = '';
if (fs.existsSync(fehlerlogSichern)) {
  fehlerlogText = fs.readFileSync(fehlerlogSichern, 'utf8');
}
try {
  fs.rmSync(path.join(wurzel, 'electron', 'ipc'), { recursive: true, force: true });
} catch (e) { /* egal */ }
lauf('ipc-aufteilen.js', ['--schreiben']);

console.log('3. Die Module in Registrierungsfunktionen kapseln...');
lauf('ipc-module-bauen.js', ['--schreiben']);

console.log('3b. fehlerlog.js wiederherstellen (handgeschrieben)...');
if (fehlerlogText) {
  fs.writeFileSync(fehlerlogSichern, fehlerlogText, 'utf8');
  console.log('   electron/ipc/fehlerlog.js wiederhergestellt');
}

console.log('3c. Feinheiten anpassen...');
// Wichtig: Die Korrekturen, die der Schnitt nicht liefern kann,
// stehen in einem eigenen Skript. So sind sie an einem Ort.
lauf('feinheiten.js');

console.log('4. Die Fassade einsetzen...');
fs.copyFileSync(path.join(toolsOrdner, 'ipc-fassade.js'), path.join(wurzel, 'electron', 'ipc.js'));

console.log('Fertig.');
