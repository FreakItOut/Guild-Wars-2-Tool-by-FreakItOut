// ============================================================
// Ausbau 1.3: Mini-Fenster (gespeicherte Position/Groesse)
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const { berechneMiniBounds } = require('../electron/main/mini.js');

const display = { workArea: { x: 0, y: 0, width: 1920, height: 1080 } };

test('neu-b-mini: Standard ohne gespeicherte Werte', () => {
  assert.deepStrictEqual(berechneMiniBounds(null, [display]), { width: 340, height: 440 });
  assert.deepStrictEqual(berechneMiniBounds({}, [display]), { width: 340, height: 440 });
});

test('neu-b-mini: gueltige Werte werden uebernommen', () => {
  const b = berechneMiniBounds({ x: 100, y: 120, width: 400, height: 500 }, [display]);
  assert.deepStrictEqual(b, { x: 100, y: 120, width: 400, height: 500 });
});

test('neu-b-mini: Werte ausserhalb des Monitors werden geklemmt', () => {
  const b = berechneMiniBounds({ x: 1800, y: 1000, width: 400, height: 500 }, [display]);
  assert.deepStrictEqual(b, { x: 1520, y: 580, width: 400, height: 500 });
  const gross = berechneMiniBounds({ x: 0, y: 0, width: 3000, height: 2000 }, [display]);
  assert.deepStrictEqual(gross, { x: 0, y: 0, width: 1920, height: 1080 });
});

test('neu-b-mini: fehlender Monitor fuehrt zum Standard', () => {
  assert.deepStrictEqual(berechneMiniBounds({ x: 5000, y: 5000, width: 400, height: 500 }, [display]),
    { width: 340, height: 440 });
  assert.deepStrictEqual(berechneMiniBounds({ x: 10, y: 10, width: 400, height: 500 }, []),
    { width: 340, height: 440 });
});

test('neu-b-mini: zweiter Monitor wird gewaehlt', () => {
  const zwei = [
    { workArea: { x: 0, y: 0, width: 1920, height: 1080 } },
    { workArea: { x: 1920, y: 0, width: 1280, height: 1024 } },
  ];
  const b = berechneMiniBounds({ x: 2000, y: 100, width: 400, height: 500 }, zwei);
  assert.deepStrictEqual(b, { x: 2000, y: 100, width: 400, height: 500 });
});

test('neu-b-mini: mini.js speichert gedebounced in cfg.miniBounds', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const q = fs.readFileSync(path.join(__dirname, '..', 'electron', 'main', 'mini.js'), 'utf8');
  assert.match(q, /cfg\.miniBounds =/);
  assert.match(q, /on\('move'/);
  assert.match(q, /on\('resize'/);
  assert.match(q, /setTimeout/);
  assert.match(q, /berechneMiniBounds\(loadConfig\(\)\.miniBounds/);
});
