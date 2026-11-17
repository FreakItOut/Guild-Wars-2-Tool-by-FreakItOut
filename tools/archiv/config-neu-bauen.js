// ============================================================
// config.js komplett neu bauen
// ============================================================
// Das Aufteilen schneidet die Bereiche aus config.js. Danach muss
// die Fassade (das, was am Ende zurueckbleibt) wiederhergestellt
// werden.
//
// Wichtig: GESCHNITTEN wird immer aus dem Original
// (electron/config.js.bak im Temp-Ordner). Nimmt man die aktuelle
// config.js, ist das schon die Fassade - und es entsteht Muell.
//
// Aufruf:  node tools/config-neu-bauen.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const wurzel = path.join(__dirname, '..');
const toolsOrdner = path.join(wurzel, 'tools');
const original = path.join(process.env.TEMP || '', 'config.js.bak');

if (!fs.existsSync(original)) {
  console.error('FEHLT: ' + original);
  console.error('Ohne das Original kann die Config nicht neu geschnitten werden.');
  process.exit(1);
}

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

console.log('1. Das Original herstellen...');
fs.copyFileSync(original, path.join(wurzel, 'electron', 'config.js'));

console.log('2. Die Bereiche schneiden...');
// Wichtig: Der Ordner wird vorher geleert. Sonst erkennt das
// Modul-Bau-Skript die schon fertigen Module und ueberspringt sie -
// und die Aenderungen an den Exportern wuerden nicht uebernommen.
try {
  fs.rmSync(path.join(wurzel, 'electron', 'config'), { recursive: true, force: true });
} catch (e) { /* egal */ }
lauf('config-aufteilen.js', ['--schreiben']);

console.log('3. pfade.js wiederherstellen...');
lauf('config-pfade-wiederherstellen.js');

console.log('4. Die Module in Registrierungsfunktionen kapseln...');
lauf('config-module-bauen.js', ['--schreiben']);

console.log('5. pfade.js wiederherstellen (das Skript ueberschreibt es)...');
lauf('config-pfade-wiederherstellen.js');

console.log('6. Die Fassade einsetzen...');
fs.copyFileSync(path.join(toolsOrdner, 'config-fassade.js'), path.join(wurzel, 'electron', 'config.js'));

console.log('7. Feinheiten anpassen...');
// Wichtig: Die Korrekturen, die der Schnitt nicht liefern kann,
// stehen in einem eigenen Skript. So sind sie an einem Ort.
lauf('feinheiten.js');

console.log('Fertig.');
