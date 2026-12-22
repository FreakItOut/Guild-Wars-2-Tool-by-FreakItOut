// Tests fuer PNG-Decodierung, Bildanalyse und Screenshot-Diff ohne Fremdpakete.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { spawnSync } = require('node:child_process');
const {
  analysiereBild,
  bewerteVergleich,
  dekodierePng,
  vergleicheBilder,
} = require('./png-vergleich');
const { BILDER } = require('./erzeuge-screenshots-Hilfen');

function chunk(typ, daten) {
  const puffer = Buffer.alloc(12 + daten.length);
  puffer.writeUInt32BE(daten.length, 0);
  puffer.write(typ, 4, 4, 'ascii');
  daten.copy(puffer, 8);
  return puffer;
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

function zeilenFilter(roh, vorher, position, bpp, filter) {
  const out = [];
  for (let i = 0; i < roh.length; i++) {
    const links = i >= bpp ? roh[i - bpp] : 0;
    const oben = vorher ? vorher[i] : 0;
    const diagonal = vorher && i >= bpp ? vorher[i - bpp] : 0;
    if (filter === 0) out.push(roh[i]);
    if (filter === 1) out.push((roh[i] - links) & 255);
    if (filter === 2) out.push((roh[i] - oben) & 255);
    if (filter === 3) out.push((roh[i] - Math.floor((links + oben) / 2)) & 255);
    if (filter === 4) out.push((roh[i] - paeth(links, oben, diagonal)) & 255);
  }
  return out;
}

function pngAusBild(bild, filter = null) {
  const bpp = 4;
  const zeilen = [];
  for (let y = 0; y < bild.height; y++) {
    const roh = [...bild.data.subarray(y * bild.width * bpp, (y + 1) * bild.width * bpp)];
    const vorher = y > 0
      ? [...bild.data.subarray((y - 1) * bild.width * bpp, y * bild.width * bpp)] : null;
    const art = filter ? filter[y % filter.length] : 0;
    zeilen.push(art, ...zeilenFilter(roh, vorher, y * bild.width * bpp, bpp, art));
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(bild.width, 0);
  ihdr.writeUInt32BE(bild.height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(Buffer.from(zeilen))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function beispielBild() {
  const width = 4;
  const height = 4;
  const data = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = 20 + i * 7;
    data[i * 4 + 1] = 80 + i * 3;
    data[i * 4 + 2] = 200 - i * 5;
    data[i * 4 + 3] = 255;
  }
  return { width, height, data };
}

test('der Decoder liest alle fuenf PNG-Zeilenfilter', () => {
  const bild = beispielBild();
  const dekodiert = dekodierePng(pngAusBild(bild, [0, 1, 2, 3, 4]));
  assert.equal(dekodiert.width, 4);
  assert.equal(dekodiert.height, 4);
  assert.deepEqual(dekodiert.data, bild.data);
});

test('identische Bilder haben Diff null und bestehen die Toleranz', () => {
  const bild = beispielBild();
  const diff = vergleicheBilder(bild, bild);
  assert.equal(diff.meanDiff, 0);
  assert.equal(diff.changedRatio, 0);
  assert.equal(bewerteVergleich(diff), true);
});

test('50 Prozent schwarze Pixel scheitern an der Diff-Toleranz', () => {
  const original = beispielBild();
  const geaendert = { ...original, data: Buffer.from(original.data) };
  for (let i = 0; i < geaendert.data.length / 2; i += 4) {
    geaendert.data[i] = 0;
    geaendert.data[i + 1] = 0;
    geaendert.data[i + 2] = 0;
  }
  const diff = vergleicheBilder(original, geaendert);
  assert.equal(diff.changedRatio, 0.5);
  assert.ok(diff.meanDiff > 32);
  assert.equal(bewerteVergleich(diff), false);
});

test('eine schwarze Flaeche ist als leeres Bild erkennbar', () => {
  const schwarz = { width: 2, height: 2, data: Buffer.alloc(16, 0) };
  const analyse = analysiereBild(schwarz);
  assert.equal(analyse.stddev, 0);
  assert.equal(analyse.nonBackgroundRatio, 0);
});

test('die echten Referenzbilder sind dekodierbar und nicht leer', () => {
  const datei = path.join(__dirname, '..', 'docs', 'screenshots', 'main-dark.png');
  const analyse = analysiereBild(dekodierePng(fs.readFileSync(datei)));
  assert.ok(analyse.stddev > 3);
  assert.ok(analyse.nonBackgroundRatio > 0.01);
});

test('unterschiedliche Dimensionen werden nicht verglichen', () => {
  assert.throws(() => vergleicheBilder(beispielBild(), { width: 1, height: 1, data: Buffer.alloc(4) }), /Dimension/);
});

test('die Vergleichs-CLI akzeptiert die Referenz gegen sich selbst', () => {
  const lauf = spawnSync(process.execPath, [
    path.join(__dirname, 'vergleiche-screenshots.js'),
    '--generated', path.join(__dirname, '..', 'docs', 'screenshots'),
  ], { encoding: 'utf8' });
  assert.equal(lauf.status, 0, lauf.stderr + lauf.stdout);
  assert.match(lauf.stdout, /mean=0\.000\/255/);
  assert.match(lauf.stdout, new RegExp(BILDER.length + ' PASS, 0 FAIL'));
});
