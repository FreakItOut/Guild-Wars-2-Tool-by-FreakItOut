// Tests fuer die Startargument-Pruefung
//
// Die Pruefung liegt im Hauptprozess (electron/config.js) - dort werden
// die Argumente auch angewendet. Der Renderer fragt ueber IPC nach, so
// dass es nur eine Liste der bekannten Argumente gibt.
const test = require('node:test');
const assert = require('node:assert');
const { pruefeArgumente, splitArgs } = require('../electron/config.js');

test('pruefeArgumente: erkennt keine unbekannten Argumente', () => {
  const r = pruefeArgumente('-windowed -fps 60 -log');
  assert.deepStrictEqual(r.unbekannt, []);
  assert.deepStrictEqual(r.doppelt, []);
  assert.strictEqual(r.anzahl, 4);   // -fps und 60 sind zwei Teile
});

test('pruefeArgumente: meldet unbekannte Argumente', () => {
  const r = pruefeArgumente('-windowd -fps 60');
  assert.deepStrictEqual(r.unbekannt, ['-windowd']);
});

test('pruefeArgumente: meldet Argumente, die das Tool selbst setzt', () => {
  const r = pruefeArgumente('-autologin -windowed');
  assert.deepStrictEqual(r.doppelt, ['-autologin']);
});

test('pruefeArgumente: Werte in Anfuehrungszeichen bleiben zusammen', () => {
  const teile = splitArgs('"-map load info" -fps 60');
  assert.strictEqual(teile.length, 3);  // -fps und 60 sind zwei Teile
  assert.strictEqual(teile[0], '-map load info');
});

test('pruefeArgumente: leere Eingabe ist unauffaellig', () => {
  const r = pruefeArgumente('');
  assert.deepStrictEqual(r.unbekannt, []);
  assert.deepStrictEqual(r.doppelt, []);
  assert.strictEqual(r.anzahl, 0);
});

test('pruefeArgumente: jedes Argument wird nur einmal gemeldet', () => {
  const r = pruefeArgumente('-quatsch -quatsch');
  assert.deepStrictEqual(r.unbekannt, ['-quatsch']);
});

test('pruefeArgumente: alle Beispiel-Argumente aus den Einstellungen sind bekannt', () => {
  // Die Argumente, die das Tool selbst anbietet, muessen auch erkannt werden.
  const beispiele = [
    '-windowed', '-fps 60', '-maploadinfo', '-log', '-shareArchive',
    '-forwardrenderer', '-nomusic', '-nosound', '-uispanallmonitors',
    '-bmp', '-useOldFov', '-ignorecoherentgpucrash',
  ];
  for (const b of beispiele) {
    const r = pruefeArgumente(b);
    assert.deepStrictEqual(r.unbekannt, [], b + ' wird als unbekannt gemeldet');
  }
});

test('die Argumentliste ist an einer Stelle', () => {
  // Es gibt nur noch eine Liste - im Renderer gab es vorher eine
  // zweite, inzwischen auseinandergelaufene Kopie.
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(!html.includes('argumente.js'), 'der Renderer laedt keine eigene Argumentliste mehr');
  // Die Liste ist lang genug und wirkt: bekannte Argumente werden nicht
  // gemeldet, das Tool-eigene -autologin schon.
  assert.deepStrictEqual(pruefeArgumente('-windowed -fps 60').unbekannt, [],
    'bekannte Argumente werden nicht gemeldet');
  assert.deepStrictEqual(pruefeArgumente('-autologin').doppelt, ['-autologin'],
    '-autologin gehoert zu den Tool-Argumenten');
});