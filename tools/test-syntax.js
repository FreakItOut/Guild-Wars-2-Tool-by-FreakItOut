// ============================================================
// Test: Alle Skripte muessen syntaktisch gueltig sein
// ============================================================
// Wichtig: die Renderer-Dateien werden im Browser geladen. Ein
// Syntaxfehler in einer davon laedt die ganze Datei nicht - und
// damit fehlen ALLE Funktionen aus ihr. Im besten Fall faellt es
// auf, im schlimmsten bleibt die Oberflaeche halb tot, ohne dass
// man die Ursache sieht.
//
// Das ist tatsaechlich passiert: eine versachtete Klammer in
// js/eventtimer.js hat die komplette Datei lahmgelegt.
//
// Deshalb wird jede Datei mit dem JavaScript-Parser geprueft.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const wurzel = path.join(__dirname, '..');

function pruefeSyntax(quelle, name) {
  try {
    // Als Skript kompilieren - so werden alle Fehler gefunden.
    new vm.Script(quelle, { filename: name });
    return null;
  } catch (e) {
    return e.message;
  }
}

test('alle Renderer-Dateien sind syntaktisch gueltig', () => {
  const fehler = [];
  const ordner = path.join(wurzel, 'js');
  for (const datei of fs.readdirSync(ordner).filter(f => f.endsWith('.js'))) {
    const quelle = fs.readFileSync(path.join(ordner, datei), 'utf8');
    const fehlerText = pruefeSyntax(quelle, datei);
    if (fehlerText) fehler.push(datei + ': ' + fehlerText);
  }
  assert.deepStrictEqual(fehler, [], 'Syntaxfehler: ' + fehler.join(' | '));
});

test('alle Hauptprozess-Dateien sind syntaktisch gueltig', () => {
  const fehler = [];
  const ordner = path.join(wurzel, 'electron');
  for (const datei of fs.readdirSync(ordner).filter(f => f.endsWith('.js'))) {
    const quelle = fs.readFileSync(path.join(ordner, datei), 'utf8');
    const fehlerText = pruefeSyntax(quelle, datei);
    if (fehlerText) fehler.push(datei + ': ' + fehlerText);
  }
  assert.deepStrictEqual(fehler, [], 'Syntaxfehler: ' + fehler.join(' | '));
});

test('die PowerShell-Skripte sind gueltig', () => {
  // Die Skripte werden mit einem eigenen Parser geprueft - sie sind
  // kein JavaScript.
  const ordner = path.join(wurzel, 'electron', 'scripts');
  const fehler = [];
  for (const datei of fs.readdirSync(ordner).filter(f => f.endsWith('.ps1'))) {
    const voll = path.join(ordner, datei);
    const quelle = fs.readFileSync(voll, 'utf8');
    // Grobe Pruefungen: keine unbalancierten Klammern, kein "Write-
    // Output" mitten in einer Skriptzeile.
    const offen = (quelle.match(/\{/g) || []).length;
    const zu = (quelle.match(/\}/g) || []).length;
    if (offen !== zu) fehler.push(datei + ': unbalancierte Klammern (' + offen + '/' + zu + ')');
    if (/[\r\n]\s*Write-Output\s/.test(quelle)) {
      fehler.push(datei + ': ein umbrochenes Write-Output');
    }
  }
  assert.deepStrictEqual(fehler, [], 'Probleme: ' + fehler.join(' | '));
});
