// ============================================================
// Protokollierung fuer den Hauptprozess
// ============================================================
// Vorher gab es ueber 200 leere catch-Bloecke. Ein echter Fehler
// (defekte Config, fehlende Datei, blockierter Start) wurde dort
// still ignoriert - genau die Art von Bug, die zu "nichts passiert"
// fuehrt.
//
// Dieses Modul ist die zentrale Stelle:
//   - logFehler(kontext, fehler)  - protokolliert einen Fehler
//   - logHinweis(kontext, text)   - protokolliert einen Hinweis
//   - trotz(fehler, kontext)      - macht aus einem Fehler nichts,
//                                   schreibt ihn aber ins Protokoll
//                                   (fuer den Catch-Block)
//
// Wichtig: Das Protokoll landet in derselben Datei wie die
// Renderer-Fehler ("rendererfehler.log"). So steht alles an einem
// Ort - der Nutzer muss nicht zwei Dateien pruefen.
//
// Die Datei wird rotiert, damit sie nicht unbegrenzt waechst.

const fs = require('fs');
const path = require('path');
const { redigiere } = require('./redaktion');

const MAX_BYTES = 1024 * 1024;      // 1 MB
const MAX_DATEIEN = 5;               // 5 rotierte Dateien
const LOG_NAME = 'rendererfehler.log';

// Wo liegt die Logdatei? Neben der EXE (portable) oder im
// userData-Ordner (installiert). Fuer den portablen Build ist das
// wichtig: der Nutzer erwartet die Datei neben dem Programm.
function logPfad() {
  try {
    // Portable Builds: der Ordner der EXE. process.execPath zeigt
    // bei portablen Builds in einen Temp-Ordner - deshalb wird
    // dort nicht gesucht.
    const exe = process.execPath;
    if (exe && !/\{app\.asar\}|resources[\\/]app\.asar/i.test(exe)) {
      const ordner = path.dirname(exe);
      // Nur wenn der Ordner wirklich beschreibbar ist.
      try {
        fs.accessSync(ordner, fs.constants.W_OK);
        return path.join(ordner, LOG_NAME);
      } catch (e) { /* nicht schreibbar - naechster Versuch */ }
    }
  } catch (e) { /* egal */ }
  try {
    const { app } = require('electron');
    if (app && app.getPath) return path.join(app.getPath('userData'), LOG_NAME);
  } catch (e) { /* vor app.ready geht das noch nicht */ }
  return path.join(process.cwd(), LOG_NAME);
}

let _pfad = null;
function pfad() {
  if (!_pfad) _pfad = logPfad();
  return _pfad;
}

// Die Datei rotieren, bevor sie zu gross wird.
// Die Rotation passiert nur einmal pro Schreibvorgang und ist
// deshalb auch bei vielen Fehlern nicht teuer.
function rotiereWennNoetig(datei) {
  try {
    const stat = fs.statSync(datei);
    if (stat.size < MAX_BYTES) return;
    // Die aeltesten zuerst entfernen.
    for (let i = MAX_DATEIEN - 1; i >= 0; i--) {
      const alt = datei + '.' + i;
      try { fs.unlinkSync(alt); } catch (e) { /* gab es nicht */ }
    }
    for (let i = MAX_DATEIEN - 1; i > 0; i--) {
      const von = datei + '.' + (i - 1);
      const nach = datei + '.' + i;
      try { fs.renameSync(von, nach); } catch (e) { /* gab es nicht */ }
    }
    fs.renameSync(datei, datei + '.0');
  } catch (e) { /* Datei gibt es noch nicht - das ist normal */ }
}

function schreibe(text) {
  const datei = pfad();
  try {
    rotiereWennNoetig(datei);
    fs.appendFileSync(datei, redigiere(text), 'utf8');
  } catch (e) {
    // Wenn das Log nicht schreibbar ist, bleibt zumindest die
    // Konsole. Sonst geht der Fehler vollstaendig verloren.
    try { console.error('[log]', e.message); } catch (e2) { /* nichts mehr geht */ }
  }
}

// Ein Fehler mit Kontext protokollieren.
function logFehler(kontext, fehler) {
  const zeit = new Date().toISOString();
  const nachricht = redigiere(fehler && fehler.message ? fehler.message : String(fehler));
  const stack = fehler && fehler.stack ? redigiere(String(fehler.stack)) : '';
  const zeilen = [zeit + '  [' + String(kontext) + ']  ' + nachricht];
  if (stack) zeilen.push(stack);
  schreibe(zeilen.join('\n') + '\n');
  return nachricht;
}

// Ein Hinweis (kein Fehler) - z. B. "3 Konten uebernommen".
function logHinweis(kontext, text) {
  const zeit = new Date().toISOString();
  schreibe(zeit + '  [' + String(kontext) + ']  ' + String(text) + '\n');
}

// Fuer leere catch-Bloecke: faengt den Fehler, schreibt ihn ins
// Protokoll und gibt ihn NICHT weiter.
//
//   try { tuWas(); } catch (e) { trotz(e, 'config.laden'); }
//
// So bleibt der Ablauf unveraendert, aber der Fehler ist nicht
// mehr spurlos verschwunden.
function trotz(fehler, kontext) {
  try { logFehler(kontext, fehler); } catch (e) { /* Log selbst kaputt */ }
  return fehler;
}

// Nur protokollieren, wenn wirklich etwas passiert ist. Fuer
// Stellen, an denen ein Fehler normal ist (z. B. "die Datei gibt
// es nicht - dann ist alles gut").
function trotzWenn(bedingung, fehler, kontext) {
  if (!bedingung) return fehler;
  return trotz(fehler, kontext);
}

module.exports = { logFehler, logHinweis, trotz, trotzWenn, pfad };
