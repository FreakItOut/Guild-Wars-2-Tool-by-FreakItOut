// Findet doppelt registrierte IPC-Handler.
//
// Wichtig: Nach der Aufteilung der Module kann derselbe Kanal in
// zwei Dateien gelandet sein. Electron wirft dann beim Registrieren
// einen Fehler - oder der zweite Handler verdeckt den ersten.
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const ORDNER = ['electron/ipc', 'electron/config', 'electron/launch'];

const gefunden = new Map();
for (const ordner of ORDNER) {
  const pfad = path.join(wurzel, ordner);
  if (!fs.existsSync(pfad)) continue;
  for (const name of fs.readdirSync(pfad).filter(f => f.endsWith('.js'))) {
    const c = fs.readFileSync(path.join(pfad, name), 'utf8');
    for (const m of c.matchAll(/ipcMain\.handle\('([^']+)'/g)) {
      const kanal = m[1];
      if (!gefunden.has(kanal)) gefunden.set(kanal, []);
      gefunden.get(kanal).push(ordner + '/' + name);
    }
  }
}

// Auch die Fassade (electron/ipc.js) pruefen.
const fassade = path.join(wurzel, 'electron', 'ipc.js');
if (fs.existsSync(fassade)) {
  const c = fs.readFileSync(fassade, 'utf8');
  for (const m of c.matchAll(/ipcMain\.handle\('([^']+)'/g)) {
    const kanal = m[1];
    if (!gefunden.has(kanal)) gefunden.set(kanal, []);
    gefunden.get(kanal).push('electron/ipc.js');
  }
}

let doppelt = 0;
for (const [kanal, dateien] of gefunden) {
  if (dateien.length > 1) {
    console.log('DOPPELT: ' + kanal + ' -> ' + dateien.join(', '));
    doppelt++;
  }
}
console.log(doppelt ? '\n' + doppelt + ' doppelt registrierte Handler' : '\nKeine Dubletten.');
