// WICHTIG: nur von Hand laufen lassen.
// Prueft die Suche nach dem Spiel.
const { app } = require('electron');
const path = require('path');
const setup = require(path.join(__dirname, '..', '..', 'electron', 'setup.js'));

app.whenReady().then(async () => {
  console.log('Laufwerke: ' + JSON.stringify(await setup.laufwerke()));
  const r = await setup.findeGw2Exe('D:\\Guild Wars 2\\Gw2-64.exe');
  console.log('Schnellsuche: ' + JSON.stringify(r, null, 2));
  const tief = await setup.findeTief();
  console.log('Tiefensuche: ' + JSON.stringify(tief));
  app.exit(0);
});
