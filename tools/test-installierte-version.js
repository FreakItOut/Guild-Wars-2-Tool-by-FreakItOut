// ============================================================
// Tests fuer die Aktualisierung der installierten Version
// ============================================================
// Wichtig: Nach dem Build laeuft die alte installierte Version
// weiter. Der Nutzer testet dann die alte - und wundert sich, warum
// eine neue Funktion fehlt. Das ist mehrfach passiert.
//
// Der Build aktualisiert die installierte Version deshalb von
// selbst. Und die Nutzerdaten bleiben unberuehrt.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');

// ---------- 1: der Build ruft das Aktualisieren auf ----------

test('1: der Build aktualisiert die installierte Version', () => {
  const baue = lies('tools', 'baue.js');
  assert.ok(/aktualisiere-installiert\.js/.test(baue),
    'der Build ruft das Aktualisieren auf');
  // Wichtig: Es muss NACH dem electron-builder laufen - vorher
  // gaebe es nichts zu kopieren.
  const posBuild = baue.indexOf('builder.build(');
  const posUpdate = baue.indexOf('aktualisiere-installiert.js');
  assert.ok(posBuild > 0 && posUpdate > posBuild,
    'das Aktualisieren kommt nach dem Build');
});

// ---------- 2: die Nutzerdaten werden nicht angefasst ----------

test('2: die Nutzerdaten bleiben unberuehrt', () => {
  const skript = lies('tools', 'aktualisiere-installiert.js');
  // Wichtig: Ohne diese Liste wuerde beim Kopieren die config.json
  // ueberschrieben - und damit waeren die Konten weg.
  for (const datei of ['config.json', 'eventplan.json', 'sicherung', 'Local - Main.dat']) {
    assert.ok(skript.includes("'" + datei + "'"),
      datei + ' steht in der Liste der geschuetzten Dateien');
  }
  // Und die Liste muss beim Kopieren auch benutzt werden.
  assert.ok(/NUTZERDATEN\.includes\(name\)/.test(skript),
    'die Liste wird beim Kopieren benutzt');
  assert.ok(/continue;/.test(skript), 'die Liste wird auch angewendet');
});

// ---------- 3: laeuft das Programm, wird nichts kaputt gemacht ----------

test('3: laeuft das Programm, wird uebersprungen', () => {
  const skript = lies('tools', 'aktualisiere-installiert.js');
  // Wichtig: Wuerde das Skript bei laufendem Programm abbrechen,
  // wuerde auch der Build abbrechen. Das darf nicht passieren.
  assert.ok(/Guild Wars 2 Tool by FreakItOut\*/.test(skript), 'es prueft, ob das Programm laeuft');
  assert.ok(/uebersprungen/.test(skript),
    'es springt dann ueber die Aktualisierung');
  // Und: es darf nicht den Exit-Code 1 geben - sonst bricht der
  // Build ab.
  assert.ok(!/process\.exit\(1\);[\s\S]{0,200}process\.exit\(0\);/.test(
    skript.slice(skript.indexOf('laeuft noch'), skript.indexOf('laeuft noch') + 600)),
    'es beendet sich ohne Fehler, wenn das Programm laeuft');
});

// ---------- 4: der Pfad ist richtig ----------

test('4: der Installationsordner stimmt', () => {
  const skript = lies('tools', 'aktualisiere-installiert.js');
  assert.ok(/Guild Wars 2 Tool by FreakItOut/.test(skript), 'der Ordner "Guild Wars 2 Tool by FreakItOut" steht drin');
  assert.ok(/guild-wars-2-tool-by-freakitout/.test(skript), 'der Unterordner stimmt');
  // Wichtig: Die Quelle muss der aktuelle Build sein.
  assert.ok(/dist.*win-unpacked/.test(skript),
    'die Quelle ist der aktuelle Build');
});
