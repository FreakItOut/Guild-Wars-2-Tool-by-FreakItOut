// Prueft, warum die Kurzformen fehlen.
const fs = require('fs');
const path = require('path');
const wurzel = path.join(__dirname, '..');

const text = fs.readFileSync(path.join(wurzel, 'electron', 'config', 'konto.js'), 'utf8');
const zeilen = text.split(/\r?\n/);

// Der Start: nach dem Banner.
let start = -1;
for (let i = 0; i < zeilen.length; i++) {
  if (/^\/\/ ={10,}$/.test(zeilen[i])) { start = i + 3; break; }
}
let ende = zeilen.length;
for (let i = start; i < zeilen.length; i++) {
  if (/^module\.exports/.test(zeilen[i])) { ende = i; break; }
}
const innen = zeilen.slice(start, ende).join('\n');
const innenKorrigiert = innen
  .replace("require('./i18n')", "require('../i18n')")
  .replace("require('./logging')", "require('../logging')")
  .replace("require('./config')", "require('../config')")
  .replace("require('../js/gemeinsam.js')", "require('../../js/gemeinsam.js')");

const moeglich = [
  ['loadConfig', 'g.loadConfig'],
  ['saveConfig', 'g.saveConfig'],
  ['leereConfigCache', 'g.leereConfigCache'],
];
for (const [name] of moeglich) {
  const def = new RegExp('^(?:async\\s+)?function\\s+' + name + '\\b', 'm').test(innenKorrigiert);
  const kon = new RegExp('^\\s*const ' + name + '\\s*=', 'm').test(innenKorrigiert);
  console.log(name + ': funktion=' + def + ' const=' + kon + ' -> ' + (!def && !kon));
}
console.log('--- erste 3 Zeilen von innenKorrigiert ---');
console.log(innenKorrigiert.split('\n').slice(0, 3).join('\n'));
