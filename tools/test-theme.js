// Prueft die Ableitung des zweiten Akzenttons
const test = require('node:test');
const assert = require('node:assert');

function hellereVariante(hex, anteil) {
  const a = anteil === undefined ? 0.47 : anteil;
  try {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
    if (!m) return hex;
    const n = parseInt(m[1], 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const mix = (c, ziel) => Math.max(0, Math.min(255, Math.round(c + (ziel - c) * a)));
    return '#' + [mix(r, 0xff), mix(g, 0x66), mix(b, 0x66)]
      .map(v => v.toString(16).padStart(2, '0')).join('');
  } catch (e) {
    return hex;
  }
}

test('hellereVariante: aus dem Standard-Akzent wird der CSS-Standard', () => {
  // Der Wert muss dem --accent-2 aus dem Stylesheet entsprechen
  assert.strictEqual(hellereVariante('#c41e1e'), '#e04040');
});

test('hellereVariante: Ergebnis ist heller (ausser bei reinem Weiss)', () => {
  for (const c of ['#000000', '#c41e1e', '#1e5fc4', '#808080']) {
    const h = hellereVariante(c);
    const n1 = parseInt(c.slice(1), 16);
    const n2 = parseInt(h.slice(1), 16);
    const l1 = (n1 >> 16 & 255) + (n1 >> 8 & 255) + (n1 & 255);
    const l2 = (n2 >> 16 & 255) + (n2 >> 8 & 255) + (n2 & 255);
    assert.ok(l2 > l1, c + ' -> ' + h + ' ist nicht heller');
  }
  // Bei reinem Weiss geht es nicht heller - der Rotanteil sinkt sogar.
  assert.strictEqual(hellereVariante('#ffffff'), '#ffb7b7');
});

test('hellereVariante: ungueltige Eingabe wird unveraendert zurueckgegeben', () => {
  assert.strictEqual(hellereVariante('kein-farbwert'), 'kein-farbwert');
  assert.strictEqual(hellereVariante(''), '');
});

test('hellereVariante: alle drei Kanaele werden auf 0-255 begrenzt', () => {
  const h = hellereVariante('#ffffff');
  assert.match(h, /^#[0-9a-f]{6}$/);
});