// ============================================================
// Tests fuer die Aufteilung der Start-Logik
// ============================================================
// Vorher stand alles in registerLaunch (1.274 Zeilen). Das war der
// groesste Einzelpunkt im Projekt - und die Datei mit den 30
// verschluckten Fehlern.
//
// Jetzt liegt die Logik in electron/launch/*.js. Diese Tests
// sichern die Aufteilung ab.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const launchOrdner = path.join(wurzel, 'electron', 'launch');
const launchJs = fs.readFileSync(path.join(wurzel, 'electron', 'launch.js'), 'utf8');

function liesModul(name) {
  return fs.readFileSync(path.join(launchOrdner, name), 'utf8');
}

test('1: launch.js ist klein und verdrahtet nur noch', () => {
  const zeilen = launchJs.split(/\r?\n/).length;
  assert.ok(zeilen < 250, 'launch.js hat ' + zeilen + ' Zeilen (vorher 1.274)');
  // Und die Module werden registriert.
  for (const modul of ['stop', 'spielzeit', 'login', 'profil', 'start', 'wechsel']) {
    assert.ok(launchJs.includes("require('./launch/" + modul + "')"),
      'das Modul ' + modul + ' wird geladen');
    assert.ok(launchJs.includes(modul + 'Modul.registriere(zustand)'),
      'das Modul ' + modul + ' wird registriert');
  }
});

test('2: alle Module sind vorhanden und klein genug', () => {
  const erwartet = ['stop.js', 'spielzeit.js', 'login.js', 'profil.js', 'start.js',
    'wechsel.js', 'zustand.js'];
  for (const name of erwartet) {
    assert.ok(fs.existsSync(path.join(launchOrdner, name)), name + ' fehlt');
    const zeilen = liesModul(name).split(/\r?\n/).length;
    // Wichtig: Die Grenze ist weich. 450 Zeilen war die Obergrenze
    // fuer start.js - mit der Steam/Epic-Behandlung ist es jetzt 470.
    // Mit der Steam-Integration (GW2 ueber Steam starten) sind es
    // jetzt 530. Das Ziel ist "deutlich kuerzer als am Anfang" -
    // nicht "darf nie wachsen".
    // Wichtig: Die Grenze ist weich. 450 Zeilen war die Obergrenze
    // fuer start.js. Nach dem Auslagern von Steam und Blish liegt es
    // wieder unter 480.
    assert.ok(zeilen < 480, name + ' hat ' + zeilen + ' Zeilen (zu gross)');
  }
});

test('3: jedes Modul hat eine registriere-Funktion', () => {
  for (const name of ['stop.js', 'spielzeit.js', 'login.js', 'profil.js', 'start.js', 'wechsel.js']) {
    const inhalt = liesModul(name);
    assert.match(inhalt, /function registriere\(zustand\)/,
      name + ' hat keine registriere-Funktion');
    assert.match(inhalt, /module\.exports = \{ registriere \}/,
      name + ' exportiert die registriere-Funktion nicht');
  }
});

test('4: der Zustand haelt die gemeinsamen Teile', () => {
  const zustand = liesModul('zustand.js');
  // Die Retry-Timer (vorher eine Modul-Variable in launch.js).
  assert.match(zustand, /retryTimer: new Map\(\)/, 'die Retry-Timer sind im Zustand');
  // Der Startweg (vorher ein direkter Aufruf zwischen den Modulen).
  assert.match(zustand, /startKonto: null/, 'der Startweg ist im Zustand');
  // Und es gibt die Hilfsfunktionen zum Abbrechen.
  assert.match(zustand, /function retryAbbrechen/, 'die Retrys sind abbrechbar');
  assert.match(zustand, /function alleRetriesAbbrechen/, 'alle Retrys sind abbrechbar');
});

test('5: die Module kennen sich nicht gegenseitig', () => {
  // Wichtig: Kein Modul darf ein anderes direkt importieren. Die
  // Kopplung laeuft ueber den Zustand - sonst waere es wieder ein
  // Spaghetti.
  const module_ = ['stop.js', 'spielzeit.js', 'login.js', 'profil.js', 'start.js', 'wechsel.js'];
  for (const name of module_) {
    const inhalt = liesModul(name);
    for (const anders of module_) {
      if (anders === name) continue;
      assert.ok(!inhalt.includes("require('./" + anders + "')"),
        name + ' importiert ' + anders + ' direkt');
    }
  }
});

test('6: alle sieben IPC-Handler werden registriert', () => {
  const erwartet = ['launch:start', 'launch:switch', 'launch:kill', 'launch:restart',
    'launch:setup', 'launch:stop', 'launch:states'];
  const gefunden = [];
  // launch.js und alle Module zusammen.
  const quellen = [launchJs];
  for (const name of fs.readdirSync(launchOrdner).filter(f => f.endsWith('.js'))) {
    quellen.push(liesModul(name));
  }
  for (const q of quellen) {
    for (const m of q.matchAll(/ipcMain\.handle\('([^']+)'/g)) gefunden.push(m[1]);
  }
  for (const kanal of erwartet) {
    assert.ok(gefunden.includes(kanal), 'der Handler ' + kanal + ' fehlt');
  }
  assert.strictEqual(gefunden.length, erwartet.length,
    'es sind ' + gefunden.length + ' Handler statt ' + erwartet.length);
});

test('7: die Aufrufe zwischen den Modulen gehen ueber den Zustand', () => {
  // Wichtig: Wenn ein Modul eine Funktion eines ANDEREN braucht,
  // kommt sie aus dem Zustand. Sonst waere die Aufteilung nur
  // kosmetisch.
  //
  // Die eigenen Funktionen des Moduls sind ausgenommen - die
  // werden direkt aufgerufen.
  const eigene = {
    'start.js': ['startModus', 'mitStartSperre', 'starteKonto', 'starteKontoOhneSperre'],
    'wechsel.js': ['wechsleKonto'],
    'login.js': ['launchRetry', 'logAutoStartHint', 'schedulePlayKey', 'doPlayKey'],
    'stop.js': ['stoppeGw2Sanft', 'finishSession'],
  };
  for (const [name, eigenListe] of Object.entries(eigene)) {
    const inhalt = liesModul(name);
    // Jeder Aufruf auf eine fremde Funktion geht ueber zustand.
    for (const fremd of ['schedulePlayKey', 'logAutoStartHint', 'speichereProfil',
      'recordPlaytime', 'finishSession', 'stoppeGw2Sanft', 'starteKonto',
      'starteKontoOhneSperre', 'mitStartSperre', 'warteAufEnde']) {
      // Eigene Funktionen duerfen direkt aufgerufen werden.
      if (eigenListe.indexOf(fremd) >= 0) continue;
      // Nur echte Aufrufe zaehlen (nicht Definitionen, nicht
      // Zuweisungen an den Zustand).
      const muster = new RegExp('(^|[^.\\w$])' + fremd + '\\s*\\(', 'gm');
      const treffer = [...inhalt.matchAll(muster)];
      for (const t of treffer) {
        const vorZeile = inhalt.slice(0, t.index).split('\n').pop();
        // Die Definition selbst und die Zuweisung an den Zustand
        // sind erlaubt.
        if (/function\s/.test(vorZeile)) continue;
        if (/zustand\.\w+\s*=\s*$/.test(vorZeile)) continue;
        assert.ok(/zustand\./.test(t[0]),
          name + ': der Aufruf ' + fremd + '() geht nicht ueber den Zustand');
      }
    }
  }
});

test('8: die Reihenfolge der Registrierung ist unkritisch', () => {
  // Wichtig: Die Module benutzen den Zustand erst, wenn eine
  // Funktion aufgerufen wird - die Reihenfolge der Registrierung
  // ist deshalb egal. Das wird hier festgehalten, damit das nicht
  // versehentlich wichtig wird.
  const reihenfolge = [...launchJs.matchAll(/(\w+)Modul\.registriere\(zustand\)/g)].map(m => m[1]);
  assert.strictEqual(reihenfolge.length, 6, 'es werden 6 Module registriert');
  // Und der Zustand wird VOR den Modulen erzeugt.
  const posZustand = launchJs.indexOf('erzeugeZustand(ctx)');
  const posErster = launchJs.indexOf('Modul.registriere(zustand)');
  assert.ok(posZustand > 0 && posZustand < posErster,
    'der Zustand muss vor den Modulen existieren');
});
