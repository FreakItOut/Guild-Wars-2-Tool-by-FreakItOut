// Prueft, ob alle IPC-Handler registriert werden.
const path = require('path');
const fs = require('fs');
const wurzel = path.join(__dirname, '..');

// Die Handler aus der Preload-Bruecke.
const preload = fs.readFileSync(path.join(wurzel, 'electron', 'preload.js'), 'utf8');
const erwartet = [...preload.matchAll(/ipcRenderer\.invoke\('([^']+)'/g)].map(m => m[1]);

// Die Handler aus dem Quelltext (alle Dateien).
const gefunden = new Set();
const ordner = [
  path.join(wurzel, 'electron'),
  path.join(wurzel, 'electron', 'ipc'),
  path.join(wurzel, 'electron', 'config'),
  path.join(wurzel, 'electron', 'launch'),
];
for (const o of ordner) {
  if (!fs.existsSync(o)) continue;
  for (const name of fs.readdirSync(o)) {
    if (!name.endsWith('.js')) continue;
    const c = fs.readFileSync(path.join(o, name), 'utf8');
    for (const m of c.matchAll(/ipcMain\.handle\('([^']+)'/g)) gefunden.add(m[1]);
  }
}

const fehlend = [...new Set(erwartet)].filter(k => !gefunden.has(k));
const verwaist = [...gefunden].filter(k => !erwartet.includes(k));

console.log('Erwartet (Preload): ' + new Set(erwartet).size);
console.log('Gefunden:           ' + gefunden.size);
console.log('Fehlend:            ' + (fehlend.length ? fehlend.join(', ') : 'keine'));
console.log('Ohne Aufruf:        ' + (verwaist.length ? verwaist.join(', ') : 'keine'));
