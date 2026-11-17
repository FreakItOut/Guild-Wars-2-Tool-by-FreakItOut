// ============================================================
// Die Protokolldatei fuer die Fehler
// ============================================================
// Wichtig: Die Datei wird bei 1 MB rotiert - die alte bleibt als
// ".1" erhalten, die neue beginnt leer.
//
// Vorher standen die Helfer in ipc.js. Nach der Aufteilung lagen
// sie in einem anderen Modul als die, die sie brauchen - dann kam
// "fehlerlogPfad is not defined".
const fs = require('fs');
const path = require('path');

const MAX_FEHLERLOG = 1024 * 1024;

// Wo liegt die Protokolldatei?
//
// Wichtig: neben der EXE (im Datenordner). Der Nutzer soll sie
// finden und mitschicken koennen.
//
// Wichtig: Der Datenordner kommt aus dem Config-Modul - nicht aus
// "./pfade". Das gibt nur "registriere" frei, und die Funktion
// braucht den Kontext.
function fehlerlogPfad(datenOrdner) {
  const ordner = datenOrdner || require('../config').dataDirPath();
  return path.join(ordner, 'rendererfehler.log');
}

// Die Datei rotieren, wenn sie zu gross geworden ist.
function rotiereFehlerlog(datei) {
  try {
    const st = fs.statSync(datei);
    if (st.size < MAX_FEHLERLOG) return;
    const alt = datei + '.1';
    try { fs.unlinkSync(alt); } catch (e) { /* gibt es nicht */ }
    fs.renameSync(datei, alt);
  } catch (e) { /* die Datei gibt es noch nicht */ }
}

module.exports = { fehlerlogPfad, rotiereFehlerlog, MAX_FEHLERLOG };
