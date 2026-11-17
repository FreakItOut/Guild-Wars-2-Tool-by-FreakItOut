// Prueft, dass die Monitorliste gefuellt ist und das Fenster
// platziert werden kann.
//
// Vorher lieferte displays() immer [] - screen.isAvailable gibt es in
// Electron 33 nicht mehr. Damit scheiterte die Platzierung des
// GW2-Fensters bei jedem Start.
const { app } = require('electron');
const path = require('path');

const gw2window = require(path.join(__dirname, '..', 'electron', 'gw2window.js'));

let fehler = 0;
function pruef(was, ok, extra) {
  console.log((ok ? '  OK   ' : '  FEHL ') + was + (extra ? '  [' + extra + ']' : ''));
  if (!ok) fehler++;
}

app.whenReady().then(async () => {
  console.log('--- Monitorliste ---');
  const ds = gw2window.displays();
  console.log('  ' + JSON.stringify(ds));
  pruef('es werden Monitore gefunden', ds.length > 0, ds.length + ' Monitore');
  if (ds.length) {
    pruef('der erste Monitor hat eine Position',
      typeof ds[0].x === 'number' && typeof ds[0].width === 'number',
      JSON.stringify(ds[0]));
    pruef('die Monitore sind eindeutig',
      new Set(ds.map(d => d.x + 'x' + d.y)).size === ds.length);
  }

  console.log('--- Platzierung ---');
  // Ohne laufendes GW2 kann das Fenster nicht gefunden werden - die
  // Meldung muss aber "kein Fenster" sein und nicht "keine Monitore".
  const r = await gw2window.place(999999, { monitor: 0, mode: 'max', title: '' });
  console.log('  ' + JSON.stringify(r));
  pruef('die Platzierung scheitert am fehlenden Fenster, nicht an den Monitoren',
    !r.reason || r.reason !== 'keine Monitore', r.reason || '(kein Grund)');

  console.log(fehler ? ('FEHLER: ' + fehler) : 'Alle Prüfungen bestanden.');
  app.exit(fehler ? 1 : 0);
});
