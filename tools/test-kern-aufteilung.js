// ============================================================
// Tests fuer die Aufteilung des Kerns und der Einstellungen
// ============================================================
// Vorher:
//   js/core.js      1.487 Zeilen (Zustand, Modals, Webviews, Farm,
//                   Protokoll, Zwischenablage, Konto-Karten)
//   js/settings.js  1.569 Zeilen (Dialog, Suche, Diagnose, Update,
//                   Daten, Protokoll, Blish, Kalibrierung, Theme)
//
// Jetzt liegen die Bereiche in js/core/ und js/settings/.
//
// Diese Tests sichern die Aufteilung ab.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const coreOrdner = path.join(wurzel, 'js', 'core');
const settingsOrdner = path.join(wurzel, 'js', 'settings');

function liesOrdner(ordner, name) {
  return fs.readFileSync(path.join(ordner, name), 'utf8');
}

test('1: core.js ist klein und installiert den Zustand', () => {
  const coreJs = fs.readFileSync(path.join(wurzel, 'js', 'core.js'), 'utf8');
  const zeilen = coreJs.split(/\r?\n/).length;
  assert.ok(zeilen < 200, 'core.js hat ' + zeilen + ' Zeilen (vorher 1.487)');
  // Der Zustand wird installiert.
  assert.match(coreJs, /installiereZustandsProperties/, 'der Zustand wird installiert');
  assert.match(coreJs, /installiereDomProperties/, 'die DOM-Referenzen werden installiert');
  // Und config ist eine Property (damit "config = ..." weiter klappt).
  assert.match(coreJs, /defineProperty\(window, name/, 'config ist eine Property');
});

test('2: alle Kern-Module sind vorhanden und klein genug', () => {
  const erwartet = ['logging.js', 'modals.js', 'webviews.js', 'farm.js',
    'protokoll.js', 'konto.js', 'zustand.js'];
  for (const name of erwartet) {
    assert.ok(fs.existsSync(path.join(coreOrdner, name)), name + ' fehlt');
    const zeilen = liesOrdner(coreOrdner, name).split(/\r?\n/).length;
    assert.ok(zeilen < 700, name + ' hat ' + zeilen + ' Zeilen (zu gross)');
  }
});

test('3: settings.js ist klein', () => {
  const settingsJs = fs.readFileSync(path.join(wurzel, 'js', 'settings.js'), 'utf8');
  const zeilen = settingsJs.split(/\r?\n/).length;
  assert.ok(zeilen < 60, 'settings.js hat ' + zeilen + ' Zeilen (vorher 1.569)');
});

test('4: alle Settings-Module sind vorhanden und klein genug', () => {
  const erwartet = ['dialog.js', 'suche.js', 'update.js', 'daten.js', 'sicherung.js',
    'protokoll.js', 'blish.js', 'kalibrieren.js', 'theme.js'];
  for (const name of erwartet) {
    assert.ok(fs.existsSync(path.join(settingsOrdner, name)), name + ' fehlt');
    const zeilen = liesOrdner(settingsOrdner, name).split(/\r?\n/).length;
    assert.ok(zeilen < 400, name + ' hat ' + zeilen + ' Zeilen (zu gross)');
  }
});

test('5: die Module werden in der richtigen Reihenfolge geladen', () => {
  const html = fs.readFileSync(path.join(wurzel, 'index.html'), 'utf8');
  // core.js muss vor den core-Modulen stehen (der Zustand zuerst).
  const iCore = html.indexOf('js/core.js');
  const iLogging = html.indexOf('js/core/logging.js');
  assert.ok(iCore > 0 && iLogging > 0, 'die Dateien werden geladen');
  assert.ok(iCore < iLogging, 'core.js kommt vor den Modulen');
  // Und die Module in der Reihenfolge, in der sie sich benutzen.
  const reihenfolge = ['dialog.js', 'suche.js', 'update.js', 'daten.js',
    'protokoll.js', 'blish.js', 'kalibrieren.js', 'theme.js'];
  let letzte = -1;
  for (const name of reihenfolge) {
    const pos = html.indexOf('js/settings/' + name);
    assert.ok(pos > letzte, name + ' wird zu spaet geladen');
    letzte = pos;
  }
});

test('6: jedes Modul exportiert seine Funktionen nach window', () => {
  // Wichtig: Die Dateien teilen sich den globalen Scope. Ohne die
  // Exporte wuerden die Funktionen nach der Aufteilung
  // unerreichbar.
  for (const ordner of [coreOrdner, settingsOrdner]) {
    for (const name of fs.readdirSync(ordner).filter(f => f.endsWith('.js'))) {
      const inhalt = liesOrdner(ordner, name);
      if (name === 'zustand.js') continue;   // der Zustand ist eine Sonderrolle
      assert.match(inhalt, /__exportiert/, name + ' exportiert nichts');
      const funktionen = [...inhalt.matchAll(/^(?:async\s+)?function\s+(\w+)/gm)].map(m => m[1]);
      for (const f of funktionen) {
        assert.ok(inhalt.includes('window.' + f + ' = ' + f + ';'),
          name + ': die Funktion ' + f + ' wird nicht exportiert');
      }
    }
  }
});

test('7: der Zustand ist eine einzige Quelle der Wahrheit', () => {
  // Wichtig: "config" wird an vielen Stellen zugewiesen. Deshalb
  // muss es eine Property sein und kein Wert.
  const coreJs = fs.readFileSync(path.join(wurzel, 'js', 'core.js'), 'utf8');
  assert.match(coreJs, /get\(\) \{ return _zustand\[schluessel\]; \}/,
    'der Getter liest aus dem Zustand');
  assert.match(coreJs, /set\(wert\) \{\s*\n\s*_zustand\[schluessel\] = wert;/,
    'der Setter schreibt in den Zustand');
  // Und die DOM-Referenzen werden erst beim Zugriff geholt.
  assert.match(coreJs, /document\.getElementById\(schluessel\)/,
    'die Elemente werden erst bei Bedarf geholt');
});

test('8: die Dateien bleiben klein', () => {
  // Wichtig: Das ist der eigentliche Zweck der Aufteilung. Keine
  // Datei darf wieder zur Riese werden.
  //
  // WICHTIG: Die drei Dateien des Hauptprozesses (config.js,
  // ipc.js, main.js) sind noch zu gross. Sie werden in einer
  // spaeteren Runde aufgeteilt. Der Test merkt sich das - er
  // erlaubt sie aber, damit die anderen Pruefungen laufen.
  const grenze = 1100;
  const erlaubtNoch = ['electron/config.js', 'electron/ipc.js', 'electron/main.js'];
  const zuGross = [];
  for (const ordner of ['js', 'js/core', 'js/settings', 'electron', 'electron/launch']) {
    const pfad = path.join(wurzel, ordner);
    if (!fs.existsSync(pfad)) continue;
    for (const name of fs.readdirSync(pfad)) {
      if (!name.endsWith('.js')) continue;
      const zeilen = fs.readFileSync(path.join(pfad, name), 'utf8').split(/\r?\n/).length;
      if (zeilen > grenze) {
        const voll = ordner + '/' + name;
        if (erlaubtNoch.indexOf(voll) >= 0) continue;
        zuGross.push(voll + ' (' + zeilen + ')');
      }
    }
  }
  assert.deepStrictEqual(zuGross, [],
    'diese Dateien sind noch zu gross: ' + zuGross.join(', '));
});
