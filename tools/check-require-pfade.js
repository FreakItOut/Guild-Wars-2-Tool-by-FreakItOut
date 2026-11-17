// Prueft die relativen Requires in den Modulen.
//
// Wichtig: Nach dem Aufteilen liegen die Module eine Ebene tiefer.
// Ein "require('./backup')" zeigt dann ins Leere - der Fehler wird
// verschluckt und die Funktion liefert "nichts".
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const ORDNER = ['electron/ipc', 'electron/config', 'electron/launch'];

let fehler = 0;
for (const ordner of ORDNER) {
  const pfad = path.join(wurzel, ordner);
  if (!fs.existsSync(pfad)) continue;
  for (const name of fs.readdirSync(pfad).filter(f => f.endsWith('.js'))) {
    const c = fs.readFileSync(path.join(pfad, name), 'utf8');
    for (const m of c.matchAll(/require\('(\.[^']+)'\)/g)) {
      const ziel = m[1];
      // Der Pfad wird relativ zum Modul-Ordner aufgeloest.
      const voll = path.resolve(pfad, ziel);
      const moeglich = [voll, voll + '.js', path.join(voll, 'index.js')];
      if (!moeglich.some(p => fs.existsSync(p))) {
        console.log(ordner + '/' + name + ": require('" + ziel + "') zeigt ins Leere");
        fehler++;
      }
    }
  }
}
console.log(fehler ? '\n' + fehler + ' falsche Pfade' : '\nAlle Pfade stimmen.');
