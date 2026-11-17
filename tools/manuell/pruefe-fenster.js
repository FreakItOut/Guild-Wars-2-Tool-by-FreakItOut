// WICHTIG: nur von Hand laufen lassen.
// Prueft die Fensterplatzierung: sind Monitore sichtbar, und findet
// das Skript das Fenster?
const { app } = require('electron');
const path = require('path');

const gw2window = require(path.join(__dirname, '..', '..', 'electron', 'gw2window.js'));

app.whenReady().then(async () => {
  const ds = gw2window.displays();
  console.log('Monitore: ' + JSON.stringify(ds));
  if (!ds.length) {
    console.log('-> displays() liefert KEINE Monitore. place() gibt dann immer {ok:false} zurueck.');
  }

  // Das Skript mit einer erfundenen PID laufen lassen - dann sieht man,
  // ob die Antwort des Skripts korrekt ausgewertet wird.
  const r = await gw2window.act(999999, { probe: true });
  console.log('act() mit nicht existierender PID: ' + JSON.stringify(r));

  // Und mit Modus/Position (wie place() es macht)
  const r2 = await gw2window.act(999999, { title: '', mode: 'max', x: 0, y: 0, w: 1920, h: 1080 });
  console.log('act() mit Modus: ' + JSON.stringify(r2));

  const p = await gw2window.place(999999, { monitor: 0, mode: 'max', title: '' });
  console.log('place(): ' + JSON.stringify(p));

  app.quit();
});
