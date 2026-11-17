const fs = require('fs');
const path = require('path');
const teile = [fs.readFileSync('electron/launch.js', 'utf8')];
for (const f of fs.readdirSync('electron/launch')) {
  if (f.endsWith('.js')) teile.push(fs.readFileSync(path.join('electron/launch', f), 'utf8'));
}
const all = teile.join('\n');
console.log('gw2.on(exit):', all.indexOf("gw2.on('exit', async"));
console.log('launches.delete:', all.indexOf('launches.delete(accountId)'));
console.log('await speichereProfil:', all.indexOf('await speichereProfil('));
console.log('ipcMain launch:switch:', all.indexOf("ipcMain.handle('launch:switch'"));
console.log('warteAufEnde(:', all.indexOf('warteAufEnde('));
console.log('starteKontoOhneSperre(accountId):', all.indexOf('starteKontoOhneSperre(accountId)'));
