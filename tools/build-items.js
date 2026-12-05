// ============================================================
// Artikel-Index fuer die Namenssuche bauen
// ============================================================
// Die GW2-API hat keinen Namenssuch-Endpunkt. Sie liefert Artikel
// aber in Bloecken von 200 IDs. Dieses Skript holt die ID-Liste von
// gw2efficiency, fragt die Namen in Bloecken ab und schreibt einen
// kompakten Index (id, deutscher Name, englischer Name).
//
// Der Index ist eine Build-Datei. Er wird nicht bei jedem Start
// erzeugt - das waeren fast 500 API-Aufrufe.
const fs = require('fs');
const https = require('https');
const path = require('path');
const zlib = require('zlib');

// Der Index wird zweimal geschrieben: einmal als normales JSON und
// einmal gzip-komprimiert.
//
// Wichtig: Die unkomprimierte Datei ist 4,5 MB - das sind 80 % der
// App-Groesse. Gzip bringt sie auf 0,9 MB (79,7 % kleiner). Beim
// Start wird die komprimierte Datei gelesen und entpackt - das
// dauert wenige Millisekunden und spart 3,6 MB pro Installation.
//
// Die unkomprimierte Datei bleibt erhalten: sie ist lesbar (z. B.
// fuer die Suche mit grep) und der Fallback, falls die .gz-Datei
// kaputt ist.
const ZIEL = path.join(__dirname, '..', 'item-index.json');
const ZIEL_GZ = ZIEL + '.gz';
const ID_URL = 'https://api.gw2efficiency.com/items';
const API = 'https://api.guildwars2.com/v2/items?ids=';
const BLOCK = 200;
const PARALLEL = 4;

function hole(url) {
  return new Promise((resolve, reject) => {
    let req = null;
    let erledigt = false;
    const fertig = (fn, wert) => { if (!erledigt) { erledigt = true; fn(wert); } };
    try {
      req = https.get(url, { headers: { 'User-Agent': 'Guild-Wars-2-Tool-by-FreakItOut' }, timeout: 30000 }, (res) => {
        if (res.statusCode === 429) {
          res.resume();
          fertig(reject, new Error('429'));
          return;
        }
        if (res.statusCode !== 200 && res.statusCode !== 206) {
          res.resume();
          fertig(reject, new Error('HTTP ' + res.statusCode));
          return;
        }
        let d = '';
        res.on('data', c => { d += c; });
        res.on('end', () => {
          try { fertig(resolve, JSON.parse(d)); }
          catch (e) { fertig(reject, new Error('unlesbares JSON')); }
        });
      });
    } catch (e) { fertig(reject, e); return; }
    req.on('error', e => fertig(reject, e));
    req.on('timeout', () => { try { req.destroy(); } catch (e) {} fertig(reject, new Error('Timeout')); });
  });
}

async function mitWiederholung(url, versuche) {
  for (let i = 0; i < versuche; i++) {
    try { return await hole(url); }
    catch (e) {
      if (e.message !== '429' || i === versuche - 1) throw e;
      await new Promise(r => setTimeout(r, 1500 * (i + 1)));
    }
  }
  return null;
}

async function namen(ids, sprache) {
  const ergebnis = new Map();
  let index = 0;
  let fertig = 0;
  async function arbeiter() {
    while (index < ids.length) {
      const block = ids.slice(index, index + BLOCK);
      index += BLOCK;
      const url = API + block.join(',') + '&lang=' + sprache;
      let liste = null;
      try { liste = await mitWiederholung(url, 4); }
      catch (e) { console.error('  Block ' + fertig + ' fehlgeschlagen: ' + e.message); }
      if (Array.isArray(liste)) {
        for (const it of liste) {
          if (it && it.id && it.name) ergebnis.set(Number(it.id), String(it.name));
        }
      }
      fertig++;
      if (fertig % 20 === 0) console.log('  ' + sprache + ': ' + fertig + '/' + Math.ceil(ids.length / BLOCK) + ' Bloecke');
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, arbeiter));
  return ergebnis;
}

async function main() {
  console.log('ID-Liste laden ...');
  const roh = await mitWiederholung(ID_URL, 4);
  if (!Array.isArray(roh)) throw new Error('ID-Liste unbrauchbar');
  const ids = Array.from(new Set(roh.map(Number).filter(n => Number.isInteger(n) && n > 0)));
  console.log('  ' + ids.length + ' IDs');

  console.log('Deutsche Namen laden ...');
  const de = await namen(ids, 'de');
  console.log('  ' + de.size + ' deutsche Namen');

  console.log('Englische Namen laden ...');
  const en = await namen(ids, 'en');
  console.log('  ' + en.size + ' englische Namen');

  const items = [];
  for (const id of ids) {
    const d = de.get(id) || '';
    const e = en.get(id) || '';
    if (!d && !e) continue;
    items.push([id, d, e]);
  }
  const daten = { stand: new Date().toISOString(), items };
  const text = JSON.stringify(daten);
  fs.writeFileSync(ZIEL, text, 'utf8');
  console.log('Geschrieben: ' + ZIEL + ' (' + items.length + ' Artikel, ' + fs.statSync(ZIEL).size + ' Bytes)');

  // Die komprimierte Variante. Sie ist die, die die App benutzt.
  const komprimiert = zlib.gzipSync(Buffer.from(text, 'utf8'), { level: 9 });
  fs.writeFileSync(ZIEL_GZ, komprimiert);
  const prozent = (100 - (komprimiert.length / Buffer.byteLength(text)) * 100).toFixed(1);
  console.log('Geschrieben: ' + ZIEL_GZ + ' (' + komprimiert.length + ' Bytes, ' + prozent + '% kleiner)');
}

main().catch(e => { console.error('FEHLER: ' + e.message); process.exit(1); });
