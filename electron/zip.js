// ============================================================
// ZIP-Dateien schreiben und lesen
// ============================================================
// Wichtig: es gibt keine fremde Bibliothek.
//
// Die App wird ohne node_modules ausgeliefert (electron-builder
// packt nur die angegebenen Dateien). Eine ZIP-Bibliothek waere
// darum nicht dabei - also schreibt dieses Modul das Format
// selbst.
//
// Benutzt wird "deflate" (Methode 8) mit zlib. Das ist der
// Normalfall; "stored" (Methode 0) wird beim Lesen auch verstanden,
// weil manche Programme nur unkomprimierte Archive schreiben.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Die CRC32-Tabelle.
//
// Wichtig: ohne sie koennte kein Programm die Datei oeffnen.
// Windows prueft die CRC beim Entpacken und meldet einen Fehler,
// wenn sie nicht stimmt.
let _crcTabelle = null;
function crcTabelle() {
  if (_crcTabelle) return _crcTabelle;
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c;
  }
  _crcTabelle = t;
  return t;
}

function crc32(buf) {
  const t = crcTabelle();
  let c = 0 ^ (-1);
  for (let i = 0; i < buf.length; i++) {
    c = (c >>> 8) ^ t[(c ^ buf[i]) & 0xFF];
  }
  return (c ^ (-1)) >>> 0;
}

// Die Zeit in das Format der ZIP-Datei.
//
// Wichtig: die Zeit in ZIP ist die lokale Zeit, nicht UTC. Und sie
// beginnt mit dem Jahr 1980 - davor gibt es kein Jahr im Format.
function dosZeit(d) {
  const jahr = Math.max(1980, d.getFullYear());
  return {
    zeit: ((d.getHours() & 0x1f) << 11) | ((d.getMinutes() & 0x3f) << 5)
      | ((Math.floor(d.getSeconds() / 2)) & 0x1f),
    datum: (((jahr - 1980) & 0x7f) << 9) | (((d.getMonth() + 1) & 0x0f) << 5)
      | (d.getDate() & 0x1f),
  };
}

// Eine ZIP-Datei schreiben.
//
// "dateien" ist eine Liste von { name, inhalt } - name ist der
// Eintrag im Archiv (mit "/"), inhalt ein Buffer.
function schreibeZip(dateien, ziel) {
  const teile = [];
  const zentral = [];
  let offset = 0;

  for (const eintrag of dateien) {
    const name = String(eintrag.name || '').replace(/\\/g, '/');
    const roh = Buffer.isBuffer(eintrag.inhalt) ? eintrag.inhalt : Buffer.from(String(eintrag.inhalt || ''), 'utf8');
    const komprimiert = zlib.deflateRawSync(roh, { level: 6 });
    // Wichtig: wenn das Komprimieren nichts bringt (bei kleinen oder
    // schon komprimierten Dateien), das Original nehmen. Sonst waere
    // die Datei groesser als der Inhalt.
    const nutzen = komprimiert.length < roh.length ? komprimiert : roh;
    const methode = nutzen === komprimiert ? 8 : 0;
    const crc = crc32(roh);
    const { zeit, datum } = dosZeit(new Date());

    const kopf = Buffer.alloc(30);
    kopf.writeUInt32LE(0x04034b50, 0);   // Signatur
    kopf.writeUInt16LE(20, 4);         // Version 2.0
    kopf.writeUInt16LE(0, 6);          // keine Flags
    kopf.writeUInt16LE(methode, 8);
    kopf.writeUInt16LE(zeit, 10);
    kopf.writeUInt16LE(datum, 12);
    kopf.writeUInt32LE(crc, 14);
    kopf.writeUInt32LE(nutzen.length, 18);
    kopf.writeUInt32LE(roh.length, 22);
    kopf.writeUInt16LE(name.length, 26);
    kopf.writeUInt16LE(0, 28);         // kein Zusatzfeld

    const namenBuf = Buffer.from(name, 'utf8');
    teile.push(kopf, namenBuf, nutzen);

    // Der Eintrag im central directory merkt sich, wo die Datei im
    // Archiv steht - ohne ihn kann niemand die Datei wiederfinden.
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);    // Signatur
    cd.writeUInt16LE(20, 4);           // Version, erstellt mit
    cd.writeUInt16LE(20, 6);           // Version, benoetigt
    cd.writeUInt16LE(0, 8);            // keine Flags
    cd.writeUInt16LE(methode, 10);
    cd.writeUInt16LE(zeit, 12);
    cd.writeUInt16LE(datum, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(nutzen.length, 20);
    cd.writeUInt32LE(roh.length, 24);
    cd.writeUInt16LE(name.length, 28);
    cd.writeUInt16LE(0, 30);           // Zusatzfeld
    cd.writeUInt16LE(0, 32);           // Kommentar
    cd.writeUInt16LE(0, 34);           // Platte
    cd.writeUInt16LE(0, 36);           // interne Merkmale
    cd.writeUInt32LE(0, 38);           // externe Merkmale
    cd.writeUInt32LE(offset, 42);      // wo die Datei beginnt
    zentral.push(cd, namenBuf);

    offset += kopf.length + namenBuf.length + nutzen.length;
  }

  const zentralBuf = Buffer.concat(zentral);
  const ende = Buffer.alloc(22);
  ende.writeUInt32LE(0x06054b50, 0);   // Signatur
  ende.writeUInt16LE(0, 4);            // Platte
  ende.writeUInt16LE(0, 6);            // Platte mit dem Verzeichnis
  ende.writeUInt16LE(dateien.length, 8);
  ende.writeUInt16LE(dateien.length, 10);
  ende.writeUInt32LE(zentralBuf.length, 12);
  ende.writeUInt32LE(offset, 16);
  ende.writeUInt16LE(0, 20);           // kein Kommentar

  fs.mkdirSync(path.dirname(ziel), { recursive: true });
  fs.writeFileSync(ziel, Buffer.concat([...teile, zentralBuf, ende]));
  return { ok: true, datei: ziel, dateien: dateien.length, groesse: fs.statSync(ziel).size };
}

// Eine ZIP-Datei lesen.
//
// Es werden nur die Dateien im central directory gelesen - nicht die
// ganze Datei im Speicher. Sonst waere eine Sicherung mit einem
// 60-MB-Profil zu gross fuer den Speicher.
function leseZip(datei) {
  const fd = fs.openSync(datei, 'r');
  try {
    const groesse = fs.fstatSync(fd).size;
    // Das central directory steht am Ende. Es ist hoechstens so gross
    // wie die Datei - im Normalfall aber ein paar Kilobyte.
    const hoechstens = Math.min(groesse, 1024 * 1024 * 64);
    const endeBuf = Buffer.alloc(22);
    fs.readSync(fd, endeBuf, 0, 22, groesse - 22);
    if (endeBuf.readUInt32LE(0) !== 0x06054b50) {
      throw new Error('keine ZIP-Datei (das Ende fehlt)');
    }
    const anzahl = endeBuf.readUInt16LE(10);
    const cdGroesse = endeBuf.readUInt32LE(12);
    const cdStart = endeBuf.readUInt32LE(16);
    const cdBuf = Buffer.alloc(cdGroesse);
    fs.readSync(fd, cdBuf, 0, cdGroesse, cdStart);

    const out = [];
    let p = 0;
    for (let i = 0; i < anzahl; i++) {
      if (cdBuf.readUInt32LE(p) !== 0x02014b50) throw new Error('das Verzeichnis ist kaputt');
      const methode = cdBuf.readUInt16LE(p + 10);
      const komprGroesse = cdBuf.readUInt32LE(p + 20);
      const rohGroesse = cdBuf.readUInt32LE(p + 24);
      const nameLaenge = cdBuf.readUInt16LE(p + 28);
      const zusatzLaenge = cdBuf.readUInt16LE(p + 30);
      const kommentarLaenge = cdBuf.readUInt16LE(p + 32);
      const lokal = cdBuf.readUInt32LE(p + 42);
      const name = cdBuf.slice(p + 46, p + 46 + nameLaenge).toString('utf8');
      p += 46 + nameLaenge + zusatzLaenge + kommentarLaenge;

      // Der lokale Kopf steht noch einmal vor den Daten. Er enthaelt
      // den Namen - der kann dort anders lauten (Pfade).
      const kopf = Buffer.alloc(30);
      fs.readSync(fd, kopf, 0, 30, lokal);
      if (kopf.readUInt32LE(0) !== 0x04034b50) throw new Error('der Eintrag ' + name + ' ist kaputt');
      const lokalName = kopf.readUInt16LE(26);
      const lokalZusatz = kopf.readUInt16LE(28);
      const datenStart = lokal + 30 + lokalName + lokalZusatz;
      const roh = Buffer.alloc(komprGroesse);
      fs.readSync(fd, roh, 0, komprGroesse, datenStart);

      let inhalt;
      if (methode === 0) inhalt = roh;
      else if (methode === 8) inhalt = zlib.inflateRawSync(roh);
      else throw new Error('unbekanntes Verfahren in ' + name);

      out.push({ name, inhalt, groesse: rohGroesse });
    }
    return out;
  } finally {
    try { fs.closeSync(fd); } catch (e) { /* egal */ }
  }
}

// Eine ZIP-Datei aus dem Speicher lesen.
//
// Wichtig: fuer verschluesselte Sicherungen. Die entschluesselte
// Fassung soll nicht als Klartext-Zwischendatei auf die Platte.
function leseZipPuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 22) throw new Error('keine ZIP-Datei');
  const ende = buf.length - 22;
  if (buf.readUInt32LE(ende) !== 0x06054b50) throw new Error('keine ZIP-Datei (das Ende fehlt)');
  const anzahl = buf.readUInt16LE(ende + 10);
  const cdGroesse = buf.readUInt32LE(ende + 12);
  const cdStart = buf.readUInt32LE(ende + 16);
  if (cdStart + cdGroesse > buf.length) throw new Error('das Verzeichnis ist kaputt');
  const cdBuf = buf.subarray(cdStart, cdStart + cdGroesse);
  const out = [];
  let p = 0;
  for (let i = 0; i < anzahl; i++) {
    if (cdBuf.readUInt32LE(p) !== 0x02014b50) throw new Error('das Verzeichnis ist kaputt');
    const methode = cdBuf.readUInt16LE(p + 10);
    const komprGroesse = cdBuf.readUInt32LE(p + 20);
    const rohGroesse = cdBuf.readUInt32LE(p + 24);
    const nameLaenge = cdBuf.readUInt16LE(p + 28);
    const zusatzLaenge = cdBuf.readUInt16LE(p + 30);
    const kommentarLaenge = cdBuf.readUInt16LE(p + 32);
    const lokal = cdBuf.readUInt32LE(p + 42);
    const name = cdBuf.subarray(p + 46, p + 46 + nameLaenge).toString('utf8');
    p += 46 + nameLaenge + zusatzLaenge + kommentarLaenge;

    if (lokal + 30 > buf.length || buf.readUInt32LE(lokal) !== 0x04034b50) {
      throw new Error('der Eintrag ' + name + ' ist kaputt');
    }
    const lokalName = buf.readUInt16LE(lokal + 26);
    const lokalZusatz = buf.readUInt16LE(lokal + 28);
    const datenStart = lokal + 30 + lokalName + lokalZusatz;
    const roh = buf.subarray(datenStart, datenStart + komprGroesse);
    let inhalt;
    if (methode === 0) inhalt = Buffer.from(roh);
    else if (methode === 8) inhalt = zlib.inflateRawSync(roh);
    else throw new Error('unbekanntes Verfahren in ' + name);
    out.push({ name, inhalt, groesse: rohGroesse });
  }
  return out;
}

module.exports = { schreibeZip, leseZip, leseZipPuffer, crc32 };
