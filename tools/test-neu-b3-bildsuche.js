// ============================================================
// Ausbau 1.3 Runde 2 Nachtrag: Bildsuche (Template-Matching)
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const bild = require('../electron/bildsuche.js');

function lcg(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function muster(width, height, seed) {
  const rnd = lcg(seed || 1);
  const data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const welle = 80 + 60 * Math.sin((x + seed) * 0.35) + 40 * Math.cos((y - seed) * 0.5);
      data[i] = Math.max(0, Math.min(255, Math.round(welle + rnd() * 90)));
      data[i + 1] = Math.max(0, Math.min(255, Math.round(180 - x * 0.4 + rnd() * 70)));
      data[i + 2] = Math.max(0, Math.min(255, Math.round(60 + y * 0.6 + rnd() * 110)));
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}

function kopiereRegion(bildObj, x, y, w, h) {
  const data = Buffer.alloc(w * h * 4);
  for (let r = 0; r < h; r++) {
    bildObj.data.copy(data, r * w * 4, ((y + r) * bildObj.width + x) * 4, ((y + r) * bildObj.width + x + w) * 4);
  }
  return { width: w, height: h, data };
}

function aendereHelligkeitUndRauschen(bildObj, delta, rauschen, seed) {
  const rnd = lcg(seed || 7);
  const data = Buffer.from(bildObj.data);
  for (let i = 0; i < data.length; i += 4) {
    for (let k = 0; k < 3; k++) {
      const r = Math.round((rnd() - 0.5) * 2 * rauschen);
      data[i + k] = Math.max(0, Math.min(255, data[i + k] + delta + r));
    }
  }
  return { width: bildObj.width, height: bildObj.height, data };
}

test('neu-b3-bildsuche: Ausschneiden, Skalieren und PNG-Rundlauf', () => {
  const b = muster(20, 12, 3);
  const teil = bild.schneideBild(b, 5, 4, 8, 5);
  assert.ok(teil);
  assert.strictEqual(teil.width, 8);
  assert.strictEqual(teil.height, 5);
  for (let y = 0; y < 5; y++) {
    for (let x = 0; x < 8; x++) {
      const si = ((4 + y) * 20 + (5 + x)) * 4;
      const di = (y * 8 + x) * 4;
      for (let k = 0; k < 4; k++) assert.strictEqual(teil.data[di + k], b.data[si + k]);
    }
  }
  assert.strictEqual(bild.schneideBild(b, -1, 0, 5, 5), null);
  assert.strictEqual(bild.schneideBild(b, 18, 0, 5, 5), null);
  assert.strictEqual(bild.schneideBild(b, 0, 0, 0, 5), null);

  const klein = bild.skaliereBild(b, 10, 6);
  assert.strictEqual(klein.width, 10);
  assert.strictEqual(klein.height, 6);
  assert.strictEqual(klein.data.length, 10 * 6 * 4);
  const gross = bild.skaliereBild(teil, 16, 10);
  assert.strictEqual(gross.width, 16);
  assert.strictEqual(gross.height, 10);
  const einfarbig = { width: 4, height: 4, data: Buffer.alloc(4 * 4 * 4, 200) };
  const skaliert = bild.skaliereBild(einfarbig, 2, 2);
  assert.strictEqual(skaliert.data[0], 200);
  assert.strictEqual(skaliert.data[3], 200);

  const png = bild.schreibePng(teil);
  assert.ok(Buffer.isBuffer(png));
  assert.deepStrictEqual(png.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const zurueck = bild.lesePng(png);
  assert.ok(zurueck);
  assert.strictEqual(zurueck.width, teil.width);
  assert.strictEqual(zurueck.height, teil.height);
  assert.ok(zurueck.data.equals(teil.data));
  assert.strictEqual(bild.lesePng(Buffer.from('kein png')), null);
  assert.strictEqual(bild.schreibePng(null), null);
});

test('neu-b3-bildsuche: Template an bekannter Stelle und verschoben finden', () => {
  const shot = muster(220, 140, 11);
  const tpl = kopiereRegion(shot, 83, 47, 32, 18);
  const r = bild.findeTemplate(shot, tpl);
  assert.strictEqual(r.gefunden, true);
  assert.strictEqual(r.x, 83);
  assert.strictEqual(r.y, 47);
  assert.ok(r.score > 0.99, 'Score bei identischem Ausschnitt: ' + r.score);
  assert.ok(typeof r.hinweis === 'string');

  // Andere Stelle im selben Screenshot.
  const shot2 = muster(220, 140, 11);
  const tpl2 = kopiereRegion(shot2, 12, 99, 32, 18);
  const r2 = bild.findeTemplate(shot2, tpl2);
  assert.strictEqual(r2.gefunden, true);
  assert.strictEqual(r2.x, 12);
  assert.strictEqual(r2.y, 99);
});

test('neu-b3-bildsuche: Rauschen und leichte Helligkeitsaenderung werden toleriert', () => {
  const shot = muster(200, 120, 21);
  const tpl = kopiereRegion(shot, 70, 40, 32, 18);
  const veraendert = aendereHelligkeitUndRauschen(tpl, 18, 9, 5);
  const r = bild.findeTemplate(shot, veraendert, { schwelle: 0.82 });
  assert.strictEqual(r.gefunden, true);
  assert.ok(Math.abs(r.x - 70) <= 1 && Math.abs(r.y - 40) <= 1, 'Position: ' + r.x + '/' + r.y);
  assert.ok(r.score > 0.82, 'Score: ' + r.score);
  // Auch bei veraendertem Screenshot (Helligkeit).
  const shotHell = aendereHelligkeitUndRauschen(shot, 25, 4, 9);
  const r2 = bild.findeTemplate(shotHell, tpl);
  assert.strictEqual(r2.gefunden, true);
  assert.ok(Math.abs(r2.x - 70) <= 1 && Math.abs(r2.y - 40) <= 1);
});

test('neu-b3-bildsuche: Nicht-Treffer und zu kleines Bild', () => {
  const shot = muster(160, 100, 31);
  const anderes = muster(32, 18, 99);
  const r = bild.findeTemplate(shot, anderes);
  assert.strictEqual(r.gefunden, false);
  assert.ok(r.score < 0.82, 'Score bei Nicht-Treffer: ' + r.score);
  assert.ok(typeof r.hinweis === 'string');
  const klein = muster(20, 10, 1);
  const r2 = bild.findeTemplate(klein, anderes);
  assert.strictEqual(r2.gefunden, false);
  assert.match(r2.hinweis, /klein/i);
  assert.strictEqual(bild.findeTemplate(null, anderes).gefunden, false);
});

test('neu-b3-bildsuche: grobes Template 64x36 in 640x360 bleibt schnell', () => {
  const shot = muster(640, 360, 41);
  const tpl = kopiereRegion(shot, 301, 207, 64, 36);
  const start = Date.now();
  const r = bild.findeTemplate(shot, tpl);
  const dauer = Date.now() - start;
  assert.strictEqual(r.gefunden, true);
  assert.ok(Math.abs(r.x - 301) <= 1 && Math.abs(r.y - 207) <= 1, 'Position: ' + r.x + '/' + r.y);
  assert.ok(dauer < 3000, 'Bildsuche zu langsam: ' + dauer + ' ms');
});
