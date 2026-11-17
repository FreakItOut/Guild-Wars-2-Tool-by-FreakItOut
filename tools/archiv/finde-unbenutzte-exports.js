// Findet unbenutzte Exporte in den electron-Modulen.
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const electronOrdner = path.join(wurzel, 'electron');
const jsOrdner = path.join(wurzel, 'js');

const dateien = fs.readdirSync(electronOrdner).filter(f => f.endsWith('.js'));
const quellen = [];
for (const ordner of [jsOrdner, electronOrdner]) {
  for (const f of fs.readdirSync(ordner)) {
    if (!f.endsWith('.js')) continue;
    quellen.push(fs.readFileSync(path.join(ordner, f), 'utf8'));
  }
}
const alles = quellen.join('\n');

function esc(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

for (const f of dateien) {
  const c = fs.readFileSync(path.join(electronOrdner, f), 'utf8');
  const m = c.match(/module\.exports\s*=\s*\{([\s\S]*?)\n\};/);
  if (!m) continue;
  const namen = m[1].split(',')
    .map(s => s.split(':')[0].trim())
    .filter(s => s && /^[A-Za-z_$][\w$]*$/.test(s));
  const unbenutzt = namen.filter(n => {
    const anzahl = (alles.match(new RegExp('\\b' + esc(n) + '\\b', 'g')) || []).length;
    // 2 = Definition + Export. Alles darueber = benutzt.
    return anzahl <= 2;
  });
  if (unbenutzt.length) {
    console.log(f.padEnd(22) + unbenutzt.join(', '));
  }
}
