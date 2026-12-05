// ============================================================
// Tests fuer die Release-Namen
// ============================================================
// GitHub ersetzt beim Asset-Upload Leerzeichen durch Punkte. Wird
// SHA256SUMS.txt mit den lokalen Namen geschrieben, findet
// electron/update-logik.js summeFuer() keinen Eintrag und die
// Pruefsummenpruefung wird still uebersprungen.
//
// Geprueft wird nur die reine Namensfunktion - ohne Netzwerk, ohne
// "gh" und ohne echte Uploads.
const test = require('node:test');
const assert = require('node:assert');
const { githubName } = require('./veroeffentliche-github.js');
const { summeFuer } = require('../electron/update-logik.js');

test('githubName: Leerzeichen werden zu Punkten', () => {
  assert.strictEqual(
    githubName('Guild Wars 2 Tool by FreakItOut 1.2.0.exe'),
    'Guild.Wars.2.Tool.by.FreakItOut.1.2.0.exe');
  assert.strictEqual(
    githubName('Guild Wars 2 Tool by FreakItOut Setup 1.2.0.exe'),
    'Guild.Wars.2.Tool.by.FreakItOut.Setup.1.2.0.exe');
  assert.strictEqual(
    githubName('Guild Wars 2 Tool by FreakItOut Setup 1.2.0.exe.blockmap'),
    'Guild.Wars.2.Tool.by.FreakItOut.Setup.1.2.0.exe.blockmap');
});

test('githubName: jedes Leerzeichen wird einzeln ersetzt', () => {
  assert.strictEqual(githubName('a b c.exe'), 'a.b.c.exe');
  assert.strictEqual(githubName('Doppel  Leerzeichen.exe'), 'Doppel..Leerzeichen.exe');
});

test('githubName: Namen ohne Leerzeichen bleiben unveraendert', () => {
  assert.strictEqual(githubName('Guild.Wars.2.Tool.by.FreakItOut-1.2.0-win.zip'),
    'Guild.Wars.2.Tool.by.FreakItOut-1.2.0-win.zip');
  assert.strictEqual(githubName('SHA256SUMS.txt'), 'SHA256SUMS.txt');
  assert.strictEqual(githubName(''), '');
  assert.strictEqual(githubName(null), '');
});

test('normalisierte Namen passen zu SHA256SUMS.txt', () => {
  // So schreibt tools/veroeffentliche-github.js die Summen. Der von
  // GitHub gelieferte Asset-Name ist bereits normalisiert.
  const summe = 'a'.repeat(64);
  const assetName = githubName('Guild Wars 2 Tool by FreakItOut 1.2.0.exe');
  const text = summe + '  ' + assetName;
  assert.strictEqual(summeFuer(text, assetName), summe);
  assert.strictEqual(summeFuer(text, 'Guild Wars 2 Tool by FreakItOut 1.2.0.exe'), '');
});
