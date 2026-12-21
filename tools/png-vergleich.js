// Minimaler PNG-Decoder und Bildvergleich fuer CI-Screenshots.
// Unterstuetzt 8-Bit-PNG ohne Interlace (Graustufen, RGB, Palette, Alpha).
const zlib = require('node:zlib');

const SIGNATUR = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const STANDARD_TOLERANZ = Object.freeze({ meanDiff: 6, maxChangedRatio: 0.08 });

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

function dekodierePng(puffer) {
  if (!Buffer.isBuffer(puffer) || puffer.length < 45 || !puffer.subarray(0, 8).equals(SIGNATUR)) {
    throw new Error('PNG-Signatur fehlt oder Datei ist zu kurz.');
  }
  let position = 8;
  let ihdr = null;
  let palette = null;
  let transparenz = null;
  const idat = [];
  while (position + 12 <= puffer.length) {
    const laenge = puffer.readUInt32BE(position);
    const typ = puffer.toString('ascii', position + 4, position + 8);
    const start = position + 8;
    const ende = start + laenge;
    if (ende + 4 > puffer.length) throw new Error('PNG-Chunk ueberschreitet die Dateigroesse.');
    const daten = puffer.subarray(start, ende);
    if (typ === 'IHDR') ihdr = daten;
    if (typ === 'PLTE') palette = daten;
    if (typ === 'tRNS') transparenz = daten;
    if (typ === 'IDAT') idat.push(daten);
    position = ende + 4;
    if (typ === 'IEND') break;
  }
  if (!ihdr || ihdr.length !== 13 || !idat.length) throw new Error('PNG-IHDR oder IDAT fehlt.');
  const width = ihdr.readUInt32BE(0);
  const height = ihdr.readUInt32BE(4);
  const tiefe = ihdr[8];
  const farbtyp = ihdr[9];
  if (!width || !height || tiefe !== 8 || ihdr[10] !== 0 || ihdr[11] !== 0 || ihdr[12] !== 0) {
    throw new Error('Nur nicht-interlaced 8-Bit-PNG wird unterstuetzt.');
  }
  const kanaele = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[farbtyp];
  if (!kanaele) throw new Error('Nicht unterstuetzter PNG-Farbtyp: ' + farbtyp);
  if (farbtyp === 3 && !palette) throw new Error('PNG-Palette fehlt.');
  const roh = zlib.inflateSync(Buffer.concat(idat));
  const zeilenBytes = width * kanaele;
  const erwartet = (zeilenBytes + 1) * height;
  if (roh.length !== erwartet) {
    throw new Error(`PNG-Datenlaenge ${roh.length} statt ${erwartet}.`);
  }
  const scanlines = Buffer.alloc(zeilenBytes * height);
  for (let y = 0; y < height; y++) {
    const filter = roh[y * (zeilenBytes + 1)];
    if (filter > 4) throw new Error('Unbekannter PNG-Filter: ' + filter);
    for (let x = 0; x < zeilenBytes; x++) {
      const quelle = roh[y * (zeilenBytes + 1) + 1 + x];
      const ziel = y * zeilenBytes + x;
      const links = x >= kanaele ? scanlines[ziel - kanaele] : 0;
      const oben = y > 0 ? scanlines[ziel - zeilenBytes] : 0;
      const diagonal = y > 0 && x >= kanaele ? scanlines[ziel - zeilenBytes - kanaele] : 0;
      let summand = 0;
      if (filter === 1) summand = links;
      if (filter === 2) summand = oben;
      if (filter === 3) summand = Math.floor((links + oben) / 2);
      if (filter === 4) summand = paeth(links, oben, diagonal);
      scanlines[ziel] = (quelle + summand) & 255;
    }
  }

  const data = Buffer.alloc(width * height * 4);
  for (let pixel = 0; pixel < width * height; pixel++) {
    const quelle = pixel * kanaele;
    const ziel = pixel * 4;
    if (farbtyp === 6) {
      data[ziel] = scanlines[quelle];
      data[ziel + 1] = scanlines[quelle + 1];
      data[ziel + 2] = scanlines[quelle + 2];
      data[ziel + 3] = scanlines[quelle + 3];
    } else if (farbtyp === 2) {
      data[ziel] = scanlines[quelle];
      data[ziel + 1] = scanlines[quelle + 1];
      data[ziel + 2] = scanlines[quelle + 2];
      data[ziel + 3] = 255;
    } else if (farbtyp === 0 || farbtyp === 4) {
      data[ziel] = scanlines[quelle];
      data[ziel + 1] = scanlines[quelle];
      data[ziel + 2] = scanlines[quelle];
      data[ziel + 3] = farbtyp === 4 ? scanlines[quelle + 1] : 255;
    } else {
      const index = scanlines[quelle];
      if (index * 3 + 2 >= palette.length) throw new Error('PNG-Palettenindex ausserhalb der Palette.');
      data[ziel] = palette[index * 3];
      data[ziel + 1] = palette[index * 3 + 1];
      data[ziel + 2] = palette[index * 3 + 2];
      data[ziel + 3] = transparenz && index < transparenz.length ? transparenz[index] : 255;
    }
  }
  return { width, height, data };
}

function analysiereBild(bild) {
  const anzahl = bild.width * bild.height;
  const hintergrund = [bild.data[0], bild.data[1], bild.data[2]];
  let summe = 0;
  let quadrate = 0;
  let nichtHintergrund = 0;
  for (let i = 0; i < anzahl; i++) {
    const p = i * 4;
    const r = bild.data[p];
    const g = bild.data[p + 1];
    const b = bild.data[p + 2];
    const helligkeit = 0.299 * r + 0.587 * g + 0.114 * b;
    summe += helligkeit;
    quadrate += helligkeit * helligkeit;
    const delta = Math.max(
      Math.abs(r - hintergrund[0]),
      Math.abs(g - hintergrund[1]),
      Math.abs(b - hintergrund[2]),
    );
    if (delta > 12) nichtHintergrund++;
  }
  const mittel = summe / anzahl;
  return {
    mean: mittel,
    stddev: Math.sqrt(Math.max(0, quadrate / anzahl - mittel * mittel)),
    nonBackgroundRatio: nichtHintergrund / anzahl,
  };
}

function vergleicheBilder(erwartet, tatsaechlich) {
  if (erwartet.width !== tatsaechlich.width || erwartet.height !== tatsaechlich.height) {
    throw new Error(`Dimension unterscheidet sich: ${erwartet.width}x${erwartet.height} vs ${tatsaechlich.width}x${tatsaechlich.height}.`);
  }
  const anzahl = erwartet.width * erwartet.height;
  let summe = 0;
  let deutlich = 0;
  for (let i = 0; i < anzahl; i++) {
    const p = i * 4;
    const dr = Math.abs(erwartet.data[p] - tatsaechlich.data[p]);
    const dg = Math.abs(erwartet.data[p + 1] - tatsaechlich.data[p + 1]);
    const db = Math.abs(erwartet.data[p + 2] - tatsaechlich.data[p + 2]);
    summe += dr + dg + db;
    if (Math.max(dr, dg, db) > 32) deutlich++;
  }
  return {
    width: erwartet.width,
    height: erwartet.height,
    meanDiff: summe / (anzahl * 3),
    changedRatio: deutlich / anzahl,
  };
}

function bewerteVergleich(diff, toleranz = {}) {
  const meanDiff = toleranz.meanDiff === undefined ? STANDARD_TOLERANZ.meanDiff : toleranz.meanDiff;
  const maxChangedRatio = toleranz.maxChangedRatio === undefined
    ? STANDARD_TOLERANZ.maxChangedRatio : toleranz.maxChangedRatio;
  return diff.meanDiff <= meanDiff && diff.changedRatio <= maxChangedRatio;
}

module.exports = {
  STANDARD_TOLERANZ,
  analysiereBild,
  bewerteVergleich,
  dekodierePng,
  vergleicheBilder,
};
