// Laedt alle Module, die config benutzen - und meldet die Fehler.
const fs = require('fs');
const path = require('path');
const wurzel = path.join(__dirname, '..');

function alleModule(ordner) {
  const liste = [];
  const p = path.join(wurzel, ordner);
  if (!fs.existsSync(p)) return liste;
  for (const name of fs.readdirSync(p)) {
    if (!name.endsWith('.js')) continue;
    if (name === 'main.js') continue;   // startet die App
    liste.push(path.join(p, name));
  }
  return liste;
}

const fehler = [];
for (const datei of alleModule('electron').concat(alleModule('electron/config'), alleModule('electron/launch'))) {
  try {
    require(datei);
  } catch (e) {
    fehler.push(path.relative(wurzel, datei) + ': ' + e.message);
  }
}

if (fehler.length) {
  console.log('FEHLER beim Laden:');
  for (const f of fehler) console.log('  ' + f);
} else {
  console.log('Alle Module laden fehlerfrei.');
}
