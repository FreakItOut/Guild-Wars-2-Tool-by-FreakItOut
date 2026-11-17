// ============================================================
// Eventdaten fuer den Hauptprozess
// ============================================================
// ev-daten.js ist eine Renderer-Datei (eine Konstante im globalen
// Scope). Der Hauptprozess braucht die Daten aber auch: die
// Benachrichtigung ueber Welt-Bosse soll auch dann kommen, wenn das
// Fenster zu ist.
//
// Deshalb wird die Datei hier einmal gelesen und ausgewertet.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let _daten = null;
// Die letzte Fehlermeldung. Wichtig: ohne sie fielen die
// Welt-Boss-Meldungen lautlos aus - der Waelter lief alle 30 Sekunden
// ins Leere, ohne dass der Nutzer etwas gemerkt haette.
let _fehler = '';

// Liest die Eventdaten (einmalig).
function ladeEvDaten() {
  if (_daten) return _daten;
  try {
    const datei = path.join(__dirname, '..', 'ev-daten.js');
    const quelle = fs.readFileSync(datei, 'utf8');
    const sandbox = {};
    vm.createContext(sandbox);
    // "const" landet nicht im Sandbox-Objekt - deshalb haengen wir
    // das Ergebnis an.
    vm.runInContext(quelle + '\n;globalThis.__evDaten = EV_DATEN;', sandbox);
    _daten = Array.isArray(sandbox.__evDaten) ? sandbox.__evDaten : [];
    if (!_daten.length) {
      _fehler = 'ev-daten.js enthaelt keine Ereignisse';
      console.error('[evdaten] ' + _fehler);
    }
  } catch (e) {
    _daten = [];
    // Wichtig: der Fehler darf nicht verschluckt werden. Dann fallen
    // die Welt-Boss-Meldungen aus, ohne dass jemand etwas merkt.
    _fehler = e && e.message ? e.message : String(e);
    console.error('[evdaten] Die Eventdaten konnten nicht gelesen werden: ' + _fehler);
  }
  return _daten;
}

// Der letzte Fehler beim Laden der Eventdaten (oder '').
function evDatenFehler() {
  return _fehler;
}

module.exports = { ladeEvDaten, evDatenFehler };
