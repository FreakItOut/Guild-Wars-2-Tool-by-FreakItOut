// ============================================================
// main.js komplett neu bauen
// ============================================================
// Das Aufteilen schneidet die Bereiche aus main.js. Danach muss
// die Fassade wiederhergestellt werden.
//
// Wichtig: GESCHNITTEN wird immer aus dem Original
// (main-original.js im Temp-Ordner). Nimmt man die aktuelle
// main.js, ist das schon die Fassade - und es entsteht Muell.
//
// Aufruf:  node tools/main-neu-bauen.js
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
const original = path.join(process.env.TEMP || '', 'main-original.js');
if (!fs.existsSync(original)) {
  lauf('main-original-sichern.js');
}

console.log('2. Die Bereiche schneiden...');
// Wichtig: Der Ordner wird vorher geleert. Sonst erkennt das
// Modul-Bau-Skript die schon fertigen Module und ueberspringt sie -
// und die Aenderungen an den Importen wuerden nicht uebernommen.
try {
  fs.rmSync(path.join(wurzel, 'electron', 'main'), { recursive: true, force: true });
} catch (e) { /* egal */ }
lauf('main-aufteilen.js', ['--schreiben']);

console.log('3. Die Module in Registrierungsfunktionen kapseln...');
lauf('main-module-bauen.js', ['--schreiben']);

console.log('4. Die Fassade einsetzen...');
lauf('main-fassade.js');

console.log('5. Die Namen pruefen...');
for (const pruefer of ['check-main-importe.js', 'check-main-fassade.js']) {
  try {
    execFileSync(process.execPath, [path.join(toolsOrdner, pruefer)], {
      cwd: wurzel, stdio: 'inherit',
    });
  } catch (e) {
    console.error('FEHLER: ' + pruefer + ' hat etwas gefunden.');
    process.exit(1);
  }
}

console.log('6. Feinheiten anpassen...');
// Wichtig: Die Korrekturen, die der Schnitt nicht liefern kann,
// stehen in einem eigenen Skript. So sind sie an einem Ort.
lauf('feinheiten.js');

console.log('Fertig.');
