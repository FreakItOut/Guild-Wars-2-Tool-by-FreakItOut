// ============================================================
// Bildsuche: Template-Matching auf RGBA-Puffern
// ============================================================
// Reines Modul ohne Electron - laesst sich mit synthetischen Bildern
// testen. Bilder sind { width, height, data } mit RGBA-Bytes
// (data.length >= width * height * 4).
//
// Die Suche laeuft grob -> fein: Screenshot und Template werden fuer
// den ersten Durchlauf heruntergerechnet, dort werden die besten
// Kandidaten gesucht und anschliessend im Originalbild pixelgenau
// verfeinert. Bewertet wird mit normalisierter Kreuzkorrelation
// (NCC), die auch leichte Helligkeitsaenderungen und Rauschen
// toleriert. Bei einem Template ohne Kontrast wird auf normalisierte
// SAD zurueckgefallen.
const zlib = require('zlib');

const STANDARD_SCHWELLE = 0.82;

function gueltigesBild(bild) {
  return !!(bild && typeof bild === 'object'
    && Number(bild.width) > 0 && Number(bild.height) > 0
    && bild.data && typeof bild.data.length === 'number'
    && bild.data.length >= Number(bild.width) * Number(bild.height) * 4);
}

function alsBuffer(daten) {
  if (Buffer.isBuffer(daten)) return daten;
  if (ArrayBuffer.isView(daten)) return Buffer.from(daten.buffer, daten.byteOffset, daten.byteLength);
  return Buffer.from(daten);
}

// Rechteck aus einem RGBA-Bild ausschneiden. Liegt der Ausschnitt
// ausserhalb des Bildes, wird null geliefert.
function schneideBild(bild, x, y, breite, hoehe) {
  if (!gueltigesBild(bild)) return null;
  const bx = Math.trunc(Number(x));
  const by = Math.trunc(Number(y));
  const bw = Math.trunc(Number(breite));
  const bh = Math.trunc(Number(hoehe));
  if (!(bw > 0 && bh > 0 && bx >= 0 && by >= 0
    && bx + bw <= bild.width && by + bh <= bild.height)) return null;
  const quelle = alsBuffer(bild.data);
  const ziel = Buffer.alloc(bw * bh * 4);
  const zeile = bw * 4;
  for (let r = 0; r < bh; r++) {
    const von = ((by + r) * bild.width + bx) * 4;
    quelle.copy(ziel, r * zeile, von, von + zeile);
  }
  return { width: bw, height: bh, data: ziel };
}

// RGBA-Bild auf eine neue Groesse skalieren (Flächenmittelung beim
// Verkleinern, gewichtete Mittelung beim Vergroessern).
function skaliereBild(bild, neueBreite, neueHoehe) {
  if (!gueltigesBild(bild)) return null;
  const dw = Math.trunc(Number(neueBreite));
  const dh = Math.trunc(Number(neueHoehe));
  if (!(dw > 0 && dh > 0)) return null;
  const sw = bild.width;
  const sh = bild.height;
  const quelle = alsBuffer(bild.data);
  if (dw === sw && dh === sh) return { width: sw, height: sh, data: Buffer.from(quelle) };
  const ziel = Buffer.alloc(dw * dh * 4);
  const xBereiche = [];
  for (let x = 0; x < dw; x++) {
    const x0 = x * sw / dw;
    const x1 = (x + 1) * sw / dw;
    const ix0 = Math.max(0, Math.floor(x0));
    const ix1 = Math.min(sw, Math.ceil(x1));
    const teile = [];
    for (let sx = ix0; sx < ix1; sx++) {
      const ueber = Math.min(x1, sx + 1) - Math.max(x0, sx);
      if (ueber > 0) teile.push([sx, ueber]);
    }
    xBereiche.push(teile);
  }
  for (let y = 0; y < dh; y++) {
    const y0 = y * sh / dh;
    const y1 = (y + 1) * sh / dh;
    const iy0 = Math.max(0, Math.floor(y0));
    const iy1 = Math.min(sh, Math.ceil(y1));
    for (let x = 0; x < dw; x++) {
      let r = 0, g = 0, b = 0, a = 0, gew = 0;
      const xTeile = xBereiche[x];
      for (let sy = iy0; sy < iy1; sy++) {
        const gy = Math.min(y1, sy + 1) - Math.max(y0, sy);
        if (gy <= 0) continue;
        for (const [sx, gx] of xTeile) {
          const w = gx * gy;
          const i = (sy * sw + sx) * 4;
          r += quelle[i] * w;
          g += quelle[i + 1] * w;
          b += quelle[i + 2] * w;
          a += quelle[i + 3] * w;
          gew += w;
        }
      }
      const o = (y * dw + x) * 4;
      if (gew > 0) {
        ziel[o] = Math.max(0, Math.min(255, Math.round(r / gew)));
        ziel[o + 1] = Math.max(0, Math.min(255, Math.round(g / gew)));
        ziel[o + 2] = Math.max(0, Math.min(255, Math.round(b / gew)));
        ziel[o + 3] = Math.max(0, Math.min(255, Math.round(a / gew)));
      }
    }
  }
  return { width: dw, height: dh, data: ziel };
}

function graustufen(bild) {
  const n = bild.width * bild.height;
  const out = new Float32Array(n);
  const d = alsBuffer(bild.data);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    out[i] = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
  }
  return out;
}

function integral(gray, w, h) {
  const stride = w + 1;
  const sum = new Float64Array(stride * (h + 1));
  const sum2 = new Float64Array(stride * (h + 1));
  for (let y = 0; y < h; y++) {
    let zs = 0, zq = 0;
    for (let x = 0; x < w; x++) {
      const v = gray[y * w + x];
      zs += v;
      zq += v * v;
      const idx = (y + 1) * stride + (x + 1);
      sum[idx] = sum[y * stride + (x + 1)] + zs;
      sum2[idx] = sum2[y * stride + (x + 1)] + zq;
    }
  }
  return { sum, sum2, stride };
}

function fensterSumme(integ, x, y, w, h) {
  const stride = integ.stride;
  const x0 = x, y0 = y, x1 = x + w, y1 = y + h;
  const s = integ.sum[y1 * stride + x1] - integ.sum[y0 * stride + x1]
    - integ.sum[y1 * stride + x0] + integ.sum[y0 * stride + x0];
  const q = integ.sum2[y1 * stride + x1] - integ.sum2[y0 * stride + x1]
    - integ.sum2[y1 * stride + x0] + integ.sum2[y0 * stride + x0];
  return { s, q };
}

function vorbereiteTemplate(template) {
  const gray = graustufen(template);
  const n = gray.length;
  let sum = 0, sum2 = 0;
  for (let i = 0; i < n; i++) {
    sum += gray[i];
    sum2 += gray[i] * gray[i];
  }
  const mean = sum / n;
  const varianz = sum2 - n * mean * mean;
  return { gray, n, sum, sum2, mean, varianz };
}

function bewertePosition(gray, w, integ, tpl, tw, th, x, y) {
  const n = tpl.n;
  if (tpl.varianz < 1e-6) {
    // Kontrastloses Template: normalisierte SAD (0..1).
    let diff = 0;
    for (let ty = 0; ty < th; ty++) {
      const zi = (y + ty) * w + x;
      const ti = ty * tw;
      for (let tx = 0; tx < tw; tx++) {
        diff += Math.abs(gray[zi + tx] - tpl.gray[ti + tx]);
      }
    }
    return Math.max(0, Math.min(1, 1 - (diff / n) / 255));
  }
  const { s, q } = fensterSumme(integ, x, y, tw, th);
  const meanI = s / n;
  const varI = q - n * meanI * meanI;
  if (varI < 1e-6) return 0;
  let dot = 0;
  for (let ty = 0; ty < th; ty++) {
    const zi = (y + ty) * w + x;
    const ti = ty * tw;
    for (let tx = 0; tx < tw; tx++) {
      dot += gray[zi + tx] * tpl.gray[ti + tx];
    }
  }
  const num = dot - n * meanI * tpl.mean;
  const den = Math.sqrt(Math.max(0, varI) * Math.max(0, tpl.varianz));
  if (den < 1e-9) return 0;
  return Math.max(0, Math.min(1, num / den));
}

function sucheGrob(gray, w, h, tpl, tw, th) {
  if (tw > w || th > h) return [];
  const integ = integral(gray, w, h);
  const kandidaten = [];
  const maxK = 16;
  for (let y = 0; y <= h - th; y++) {
    for (let x = 0; x <= w - tw; x++) {
      const score = bewertePosition(gray, w, integ, tpl, tw, th, x, y);
      if (kandidaten.length < maxK || score > kandidaten[kandidaten.length - 1].score) {
        kandidaten.push({ x, y, score });
        kandidaten.sort((a, b) => b.score - a.score);
        if (kandidaten.length > maxK) kandidaten.pop();
      }
    }
  }
  return kandidaten;
}

function verfeinere(gray, w, h, tpl, tw, th, startX, startY, radius, integ) {
  const minX = Math.max(0, startX - radius);
  const maxX = Math.min(w - tw, startX + radius);
  const minY = Math.max(0, startY - radius);
  const maxY = Math.min(h - th, startY + radius);
  let best = { x: Math.max(0, Math.min(w - tw, startX)), y: Math.max(0, Math.min(h - th, startY)), score: -1 };
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const score = bewertePosition(gray, w, integ, tpl, tw, th, x, y);
      if (score > best.score) best = { x, y, score };
    }
  }
  return best;
}

/**
 * Template in einem Screenshot suchen.
 *
 * @param {{width:number,height:number,data:Buffer}} screenshot RGBA-Screenshot
 * @param {{width:number,height:number,data:Buffer}} template RGBA-Template
 * @param {{schwelle?:number}} [opts] Schwelle (Standard 0.82)
 * @returns {{gefunden:boolean,x:number,y:number,score:number,hinweis:string}}
 */
function findeTemplate(screenshot, template, opts) {
  const o = opts || {};
  const schwelleRoh = o.schwelle !== undefined ? Number(o.schwelle) : (o.threshold !== undefined ? Number(o.threshold) : STANDARD_SCHWELLE);
  const schwelle = Number.isFinite(schwelleRoh) ? schwelleRoh : STANDARD_SCHWELLE;
  if (!gueltigesBild(screenshot) || !gueltigesBild(template)) {
    return { gefunden: false, x: 0, y: 0, score: 0, hinweis: 'ungueltiges Bild' };
  }
  const sw = screenshot.width, sh = screenshot.height;
  const tw = template.width, th = template.height;
  if (tw > sw || th > sh) {
    return { gefunden: false, x: 0, y: 0, score: 0, hinweis: 'Bild zu klein' };
  }
  const vollGray = graustufen(screenshot);
  const tplVoll = vorbereiteTemplate(template);
  // Grob-Faktor so waehlen, dass die grobe Suche schnell bleibt und das
  // grobe Template trotzdem genug Struktur behaelt. Kleine Bilder werden
  // direkt in voller Aufloesung durchsucht.
  let faktor = 1;
  const budget = 25000000;
  let gewaehlt = null;
  for (let f = 1; f <= 8; f++) {
    const cw = Math.max(1, Math.floor(sw / f));
    const ch = Math.max(1, Math.floor(sh / f));
    const ctw = Math.floor(tw / f);
    const cth = Math.floor(th / f);
    if (ctw < 12 || cth < 8 || ctw > cw || cth > ch) continue;
    const ops = (cw - ctw + 1) * (ch - cth + 1) * ctw * cth;
    if (ops <= budget) { gewaehlt = f; break; }
  }
  if (gewaehlt !== null) faktor = gewaehlt;
  else if (tw >= 12 && th >= 8) faktor = 8;
  else faktor = 1;

  let best = null;
  if (faktor <= 1) {
    const integ = integral(vollGray, sw, sh);
    for (let y = 0; y <= sh - th; y++) {
      for (let x = 0; x <= sw - tw; x++) {
        const score = bewertePosition(vollGray, sw, integ, tplVoll, tw, th, x, y);
        if (!best || score > best.score) best = { x, y, score };
      }
    }
  } else {
    const cw = Math.max(1, Math.floor(sw / faktor));
    const ch = Math.max(1, Math.floor(sh / faktor));
    const ctw = Math.max(1, Math.floor(tw / faktor));
    const cth = Math.max(1, Math.floor(th / faktor));
    if (ctw > cw || cth > ch) {
      // Sehr kleines Bild: doch direkt im Original suchen.
      const integ = integral(vollGray, sw, sh);
      for (let y = 0; y <= sh - th; y++) {
        for (let x = 0; x <= sw - tw; x++) {
          const score = bewertePosition(vollGray, sw, integ, tplVoll, tw, th, x, y);
          if (!best || score > best.score) best = { x, y, score };
        }
      }
    } else {
      const shotKlein = skaliereBild(screenshot, cw, ch);
      const tplKlein = skaliereBild(template, ctw, cth);
      const kleinGray = graustufen(shotKlein);
      const tplKleinPrep = vorbereiteTemplate(tplKlein);
      const kandidaten = sucheGrob(kleinGray, cw, ch, tplKleinPrep, ctw, cth);
      const integVoll = integral(vollGray, sw, sh);
      const radius = Math.max(2, Math.min(10, faktor + 1));
      const benutzt = [];
      for (const k of kandidaten) {
        const sx = Math.round(k.x * sw / cw);
        const sy = Math.round(k.y * sh / ch);
        if (benutzt.some(b => Math.abs(b.x - sx) <= Math.max(1, ctw / 2) && Math.abs(b.y - sy) <= Math.max(1, cth / 2))) continue;
        benutzt.push({ x: sx, y: sy });
        const r = verfeinere(vollGray, sw, sh, tplVoll, tw, th, sx, sy, radius, integVoll);
        if (!best || r.score > best.score) best = r;
        if (benutzt.length >= 8) break;
      }
    }
  }
  if (!best) best = { x: 0, y: 0, score: 0 };
  const gefunden = best.score >= schwelle;
  return {
    gefunden,
    x: best.x,
    y: best.y,
    score: best.score,
    hinweis: gefunden ? 'Treffer' : 'unter Schwelle',
  };
}

// ============================================================
// PNG (RGBA, 8 Bit, nicht interlaced) - fuer das Login-Template
// ============================================================
let _crcTabelle = null;
function crcTabelle() {
  if (_crcTabelle) return _crcTabelle;
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  _crcTabelle = t;
  return t;
}
function crc32(buf) {
  const t = crcTabelle();
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = t[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function pngChunk(typ, daten) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(daten.length, 0);
  const typBuf = Buffer.from(typ, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typBuf, daten])), 0);
  return Buffer.concat([len, typBuf, daten, crcBuf]);
}

function schreibePng(bild) {
  if (!gueltigesBild(bild)) return null;
  const { width, height } = bild;
  const daten = alsBuffer(bild.data);
  const roh = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const ziel = y * (width * 4 + 1);
    roh[ziel] = 0; // Filter: none
    daten.copy(roh, ziel + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(roh)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function lesePng(buffer) {
  try {
    if (!buffer) return null;
    const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
    if (buf.length < 33) return null;
    if (!buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return null;
    let pos = 8;
    let width = 0, height = 0, bitTiefe = 0, farbTyp = 0, interlace = 0;
    const idat = [];
    while (pos + 12 <= buf.length) {
      const len = buf.readUInt32BE(pos);
      const typ = buf.toString('ascii', pos + 4, pos + 8);
      const start = pos + 8;
      const ende = start + len;
      if (ende + 4 > buf.length) return null;
      if (typ === 'IHDR') {
        if (len < 13) return null;
        width = buf.readUInt32BE(start);
        height = buf.readUInt32BE(start + 4);
        bitTiefe = buf[start + 8];
        farbTyp = buf[start + 9];
        interlace = buf[start + 12];
      } else if (typ === 'IDAT') {
        idat.push(buf.subarray(start, ende));
      } else if (typ === 'IEND') {
        break;
      }
      pos = ende + 4;
    }
    if (!(width > 0 && height > 0) || bitTiefe !== 8 || interlace !== 0) return null;
    const kanaele = farbTyp === 6 ? 4 : farbTyp === 2 ? 3 : farbTyp === 4 ? 2 : farbTyp === 0 ? 1 : 0;
    if (!kanaele) return null;
    const roh = zlib.inflateSync(Buffer.concat(idat));
    const bpp = kanaele;
    const zeilenLaenge = width * kanaele;
    if (roh.length < (zeilenLaenge + 1) * height) return null;
    const entpackt = Buffer.alloc(zeilenLaenge * height);
    let rpos = 0;
    for (let y = 0; y < height; y++) {
      const filter = roh[rpos++];
      const ziel = y * zeilenLaenge;
      for (let x = 0; x < zeilenLaenge; x++) {
        const rohWert = roh[rpos++];
        const a = x >= bpp ? entpackt[ziel + x - bpp] : 0;
        const b = y > 0 ? entpackt[ziel - zeilenLaenge + x] : 0;
        const c = (x >= bpp && y > 0) ? entpackt[ziel - zeilenLaenge + x - bpp] : 0;
        let wert = rohWert;
        if (filter === 1) wert = (rohWert + a) & 255;
        else if (filter === 2) wert = (rohWert + b) & 255;
        else if (filter === 3) wert = (rohWert + ((a + b) >> 1)) & 255;
        else if (filter === 4) {
          const p = a + b - c;
          const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
          const pr = (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
          wert = (rohWert + pr) & 255;
        } else if (filter !== 0) return null;
        entpackt[ziel + x] = wert;
      }
    }
    const rgba = Buffer.alloc(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      const q = i * kanaele;
      const o = i * 4;
      if (farbTyp === 6) {
        rgba[o] = entpackt[q]; rgba[o + 1] = entpackt[q + 1]; rgba[o + 2] = entpackt[q + 2]; rgba[o + 3] = entpackt[q + 3];
      } else if (farbTyp === 2) {
        rgba[o] = entpackt[q]; rgba[o + 1] = entpackt[q + 1]; rgba[o + 2] = entpackt[q + 2]; rgba[o + 3] = 255;
      } else if (farbTyp === 4) {
        rgba[o] = rgba[o + 1] = rgba[o + 2] = entpackt[q]; rgba[o + 3] = entpackt[q + 1];
      } else {
        rgba[o] = rgba[o + 1] = rgba[o + 2] = entpackt[q]; rgba[o + 3] = 255;
      }
    }
    return { width, height, data: rgba };
  } catch (e) {
    return null;
  }
}

module.exports = {
  STANDARD_SCHWELLE,
  findeTemplate,
  schneideBild,
  skaliereBild,
  schreibePng,
  lesePng,
  // Englische Aliase
  findTemplate: findeTemplate,
  cropImage: schneideBild,
  scaleImage: skaliereBild,
  encodePng: schreibePng,
  decodePng: lesePng,
};
