// ============================================================
// Sprachdateien verschachteln
// ============================================================
// Die Sprachdateien lagen flach vor: "tab.trading": "...".
// Das ist bei ueber 800 Schluesseln unuebersichtlich - die Datei
// laesst sich nicht mehr sinnvoll durchsuchen.
//
// Dieses Skript konvertiert sie in die verschachtelte Form:
//   { "tab": { "trading": "..." } }
//
// Wichtig: Die Aufrufstellen benutzen weiterhin die flache Form
// ("tab.trading"). Der Renderer baut aus dem verschachtelten Baum
// einen flachen Index (siehe js/i18n.js). Deshalb muss hier NICHTS
// am Code geaendert werden.
//
// Das Skript ist idempotent: laeuft man es zweimal, passiert nichts.
//
// Aufruf:  node tools/migriere-sprachen.js [--pruefen]

const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const sprachOrdner = path.join(wurzel, 'lang');
const dateien = ['de.json', 'en.json'];

const nurPruefen = process.argv.includes('--pruefen');

// "a.b.c" -> { a: { b: { c: ... } } }
function verschachtele(flach) {
  const baum = {};
  for (const schluessel of Object.keys(flach)) {
    const teile = schluessel.split('.');
    let ebene = baum;
    for (let i = 0; i < teile.length - 1; i++) {
      const teil = teile[i];
      if (!ebene[teil] || typeof ebene[teil] !== 'object' || Array.isArray(ebene[teil])) {
        ebene[teil] = {};
      }
      ebene = ebene[teil];
    }
    ebene[teile[teile.length - 1]] = flach[schluessel];
  }
  return baum;
}

// Verschachtelt -> flach (fuer die Pruefung)
function flache(baum, prefix, ziel) {
  for (const name in baum) {
    if (!Object.prototype.hasOwnProperty.call(baum, name)) continue;
    const wert = baum[name];
    const schluessel = prefix ? prefix + '.' + name : name;
    if (wert && typeof wert === 'object' && !Array.isArray(wert)) {
      flache(wert, schluessel, ziel);
    } else {
      ziel[schluessel] = wert;
    }
  }
  return ziel;
}

function main() {
  let fehler = 0;
  for (const datei of dateien) {
    const pfad = path.join(sprachOrdner, datei);
    if (!fs.existsSync(pfad)) {
      console.error('FEHLT: ' + datei);
      fehler++;
      continue;
    }
    let roh;
    try {
      roh = JSON.parse(fs.readFileSync(pfad, 'utf8'));
    } catch (e) {
      console.error('FEHLER in ' + datei + ': ' + e.message);
      fehler++;
      continue;
    }
    // Ist die Datei schon verschachtelt?
    const istFlach = Object.keys(roh).some(k => k.includes('.'));
    if (!istFlach) {
      console.log(datei + ': ist bereits verschachtelt - nichts zu tun.');
      continue;
    }
    const neu = verschachtele(roh);
    // Gegenprobe: der flache Index muss identisch sein.
    const altFlach = flache(neu, '', {});
    const altKeys = Object.keys(roh).sort();
    const neuKeys = Object.keys(altFlach).sort();
    if (altKeys.length !== neuKeys.length || altKeys.some((k, i) => k !== neuKeys[i])) {
      console.error('FEHLER in ' + datei + ': die Verschachtelung verliert Schluessel!');
      fehler++;
      continue;
    }
    if (nurPruefen) {
      console.log(datei + ': ' + altKeys.length + ' Schluessel - Verschachtelung moeglich.');
      continue;
    }
    const text = JSON.stringify(neu, null, 2) + '\n';
    fs.writeFileSync(pfad, text, 'utf8');
    console.log(datei + ': ' + altKeys.length + ' Schluessel verschachtelt.');
  }
  if (fehler > 0) {
    console.error('\n' + fehler + ' Datei(en) mit Fehlern.');
    process.exit(1);
  }
  console.log('\nFertig.');
}

main();
