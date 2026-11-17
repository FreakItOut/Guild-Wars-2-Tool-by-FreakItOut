// ============================================================
// Tests fuer das streamende ZIP und die Datei-Verschluesselung
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zip = require('../electron/zip.js');
const krypto = require('../electron/backup-krypto.js');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2zip-'));

test.after(() => {
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* egal */ }
});

function quelle(name, inhalt) {
  const p = path.join(tmp, name);
  fs.writeFileSync(p, inhalt);
  return p;
}

test('schreibeZipStrom: Eintraege, Manifest und Pruefsummen', async () => {
  const a = quelle('a.txt', 'A'.repeat(5000));
  const b = quelle('b.bin', Buffer.from('B'.repeat(1000)));
  const ziel = path.join(tmp, 'test.zip');
  let manifest = null;
  const r = await zip.schreibeZipStrom(
    [{ name: 'a.txt', quelle: a }, { name: 'b.bin', quelle: b }],
    ziel,
    {
      manifest: (liste) => {
        manifest = { dateien: liste };
        return Buffer.from(JSON.stringify(manifest), 'utf8');
      },
    },
  );
  assert.strictEqual(r.dateien, 3, 'zwei Dateien plus Manifest');
  assert.ok(fs.statSync(ziel).size > 0);

  const eintraege = zip.listeZip(ziel);
  assert.deepStrictEqual(eintraege.map(e => e.name).sort(),
    ['a.txt', 'b.bin', 'manifest.json']);

  const gelesen = await zip.leseZipEintrag(ziel, 'manifest.json');
  const m = JSON.parse(gelesen.toString('utf8'));
  assert.strictEqual(m.dateien.length, 2);
  assert.strictEqual(m.dateien.find(d => d.name === 'a.txt').groesse, 5000);

  const probe = await zip.pruefeZipDatei(ziel, m.dateien);
  assert.deepStrictEqual(probe, { ok: true });

  const e = eintraege.find(x => x.name === 'b.bin');
  const teile = [];
  await zip.stromEintrag(ziel, e, d => teile.push(d));
  assert.strictEqual(teile.length > 0, true);
  assert.strictEqual(Buffer.concat(teile).length, 1000);
});

test('schreibeZipStrom: beschädigte Datei wird erkannt', async () => {
  const a = quelle('c.txt', 'C'.repeat(2000));
  const ziel = path.join(tmp, 'kaputt.zip');
  await zip.schreibeZipStrom([{ name: 'c.txt', quelle: a }], ziel, {
    manifest: (liste) => Buffer.from(JSON.stringify({ dateien: liste }), 'utf8'),
  });
  const eintraege = zip.listeZip(ziel);
  const c = eintraege.find(e => e.name === 'c.txt');
  const buf = fs.readFileSync(ziel);
  // Ein Byte in den Daten von c.txt kippen (nicht im Manifest).
  buf[c.datenStart + 5] = buf[c.datenStart + 5] ^ 0xFF;
  fs.writeFileSync(ziel, buf);
  const m = JSON.parse((await zip.leseZipEintrag(ziel, 'manifest.json')).toString('utf8'));
  // Entweder CRC oder SHA256 muss anschlagen; bei Deflate kann auch
  // das Entpacken selbst fehlschlagen.
  let erkannt = false;
  try {
    const probe = await zip.pruefeZipDatei(ziel, m.dateien);
    erkannt = probe.ok === false;
  } catch (e) { erkannt = true; }
  assert.strictEqual(erkannt, true, 'die Beschaedigung muss auffallen');
});

test('verschluessleDatei/entschluessleDatei: Rundlauf', async () => {
  const quelleDatei = quelle('klar.bin', Buffer.from('geheimer Inhalt '.repeat(1000)));
  const verschlossen = path.join(tmp, 'verschlossen.bin');
  const zurueck = path.join(tmp, 'zurueck.bin');
  await krypto.verschluessleDatei(quelleDatei, verschlossen, 'geheim');
  assert.ok(krypto.istDateiVerschluesselt(verschlossen));
  await krypto.entschluessleDatei(verschlossen, zurueck, 'geheim');
  assert.strictEqual(fs.readFileSync(zurueck, 'utf8'), fs.readFileSync(quelleDatei, 'utf8'));
});

test('entschluessleDatei: falsches Passwort', async () => {
  const quelleDatei = quelle('klar2.bin', Buffer.from('geheim'));
  const verschlossen = path.join(tmp, 'verschlossen2.bin');
  const zurueck = path.join(tmp, 'zurueck2.bin');
  await krypto.verschluessleDatei(quelleDatei, verschlossen, 'richtig');
  await assert.rejects(() => krypto.entschluessleDatei(verschlossen, zurueck, 'falsch'), /passwort-falsch/);
});
