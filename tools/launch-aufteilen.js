// ============================================================
// launch.js in Module aufteilen
// ============================================================
// Vorher stand alles in registerLaunch (1.274 Zeilen). Das war der
// groesste Einzelpunkt im Projekt - und die Datei mit den 30
// verschluckten Fehlern.
//
// Dieses Skript zerlegt die Funktion in Module. Es arbeitet mit
// Zeilenbereichen, damit kein Code verloren geht: die Abschnitte
// werden aus der Datei GESCHNITTEN und in die neuen Dateien
// EINGEFUEGT.
//
// Wichtig: Das Skript ist idempotent. Laeuft man es zweimal, passiert
// nichts (die Quelle ist dann schon aufgeteilt).
//
// Aufruf:
//   node tools/launch-aufteilen.js            -> Report
//   node tools/launch-aufteilen.js --schreiben -> umschreiben
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const quelle = path.join(wurzel, 'electron', 'launch.js');
const zielOrdner = path.join(wurzel, 'electron', 'launch');
const schreiben = process.argv.includes('--schreiben');

// Die Bereiche von registerLaunch.
//
// Wichtig: Jeder Bereich bekommt seine eigene Datei. Die Grenzen
// sind die Kommentar-Banner in der Quelle - die "// ---"-Zeilen.
const BEREICHE = [
  {
    datei: 'stop.js',
    titel: 'GW2 beenden',
    von: '  // GW2 beenden',
    bis: '  // Beenden einer Sitzung auswerten',
  },
  {
    datei: 'stop.js',
    titel: 'Beenden einer Sitzung auswerten',
    von: '  // Beenden einer Sitzung auswerten',
    bis: '  // Spielzeit',
  },
  {
    datei: 'spielzeit.js',
    titel: 'Spielzeit',
    von: '  // Spielzeit',
    bis: '  // Start eines Kontos erneut anstossen',
  },
  {
    datei: 'login.js',
    titel: 'Start erneut anstossen und Automatische Startoption',
    von: '  // Start eines Kontos erneut anstossen',
    bis: '  // Anmelde-Knopf druecken',
  },
  {
    datei: 'login.js',
    titel: 'Anmelde-Knopf druecken',
    von: '  // Anmelde-Knopf druecken',
    bis: '  // Startmodus',
  },
  {
    datei: 'start.js',
    titel: 'Startmodus',
    von: '  // Startmodus',
    bis: '  // Profil beim Beenden sichern',
  },
  {
    datei: 'profil.js',
    titel: 'Profil beim Beenden sichern',
    von: '  // Profil beim Beenden sichern',
    bis: '  // GW2 starten',
  },
  {
    datei: 'start.js',
    titel: 'GW2 starten',
    von: '  // GW2 starten',
    bis: '  // Auf ein anderes Konto wechseln',
  },
  {
    datei: 'wechsel.js',
    titel: 'Auf ein anderes Konto wechseln',
    von: '  // Auf ein anderes Konto wechseln',
    bis: '  // Konto einrichten',
  },
  {
    datei: 'wechsel.js',
    titel: 'Konto einrichten',
    von: '  // Konto einrichten',
    bis: '  // GW2 beenden',
  },
];

// Die Quelle zerlegen.
function zerlege(text) {
  const zeilen = text.split(/\r?\n/);
  const abschnitte = new Map();   // datei -> [{titel, code}]

  for (const bereich of BEREICHE) {
    const iVon = findeBanner(zeilen, bereich.von);
    if (iVon < 0) {
      console.error('  FEHLT: ' + bereich.von.trim());
      continue;
    }
    // Das Banner besteht aus drei Zeilen: "// ---", "// Titel",
    // "// ---". Gesucht wird der naechste Bereich.
    const iBis = findeBanner(zeilen, bereich.bis, iVon + 1);
    if (iBis < 0) {
      console.error('  FEHLT (Ende): ' + bereich.bis.trim());
      continue;
    }
    // Der Code ist der Bereich zwischen den Bannern.
    const code = zeilen.slice(iVon + 3, iBis - 2).join('\n');
    if (!abschnitte.has(bereich.datei)) abschnitte.set(bereich.datei, []);
    abschnitte.get(bereich.datei).push({ titel: bereich.titel, code });
  }
  return abschnitte;
}

// Ein Banner finden.
//
// Wichtig: Der Titel darf einen Zusatz haben ("Start eines Kontos
// erneut anstossen (fuer den Login-Retry)"). Deshalb wird nur der
// Anfang verglichen.
function findeBanner(zeilen, text, ab) {
  const ziel = text.trim();
  for (let i = (ab || 0); i < zeilen.length; i++) {
    const t = zeilen[i].trim();
    if (t === ziel) return i;
    if (t.startsWith(ziel) && t.length > ziel.length) {
      // Der Zusatz muss in Klammern stehen - sonst waere es ein
      // anderer Banner.
      const rest = t.slice(ziel.length).trim();
      if (rest.startsWith('(') || rest.startsWith('-')) return i;
    }
  }
  return -1;
}

// Den Rest der Datei (was NICHT zu einem Bereich gehoert).
function rest(text) {
  const zeilen = text.split(/\r?\n/);
  const behalten = new Array(zeilen.length).fill(true);
  for (const bereich of BEREICHE) {
    const iVon = findeBanner(zeilen, bereich.von);
    if (iVon < 0) continue;
    const iBis = findeBanner(zeilen, bereich.bis, iVon + 1);
    if (iBis < 0) continue;
    for (let i = iVon; i < iBis; i++) behalten[i] = false;
  }
  return zeilen.filter((z, i) => behalten[i]).join('\n');
}

function main() {
  if (!fs.existsSync(quelle)) {
    console.error('FEHLT: ' + quelle);
    process.exit(1);
  }
  const text = fs.readFileSync(quelle, 'utf8');

  if (text.includes("require('./launch/zustand')")) {
    console.log('Die Quelle ist schon aufgeteilt - nichts zu tun.');
    return;
  }

  const abschnitte = zerlege(text);
  let gesamt = 0;
  for (const [datei, liste] of abschnitte) {
    const zeilen = liste.reduce((s, a) => s + a.code.split('\n').length, 0);
    gesamt += zeilen;
    console.log(datei.padEnd(18) + liste.length + ' Bereich(e), ' + zeilen + ' Zeilen');
    for (const a of liste) {
      console.log('   - ' + a.titel + ' (' + a.code.split('\n').length + ' Zeilen)');
    }
  }
  console.log('\nInsgesamt: ' + gesamt + ' Zeilen in ' + abschnitte.size + ' Module');

  if (!schreiben) {
    console.log('\nNichts geaendert. Mit --schreiben werden die Dateien geschrieben.');
    return;
  }

  fs.mkdirSync(zielOrdner, { recursive: true });
  for (const [datei, liste] of abschnitte) {
    const pfad = path.join(zielOrdner, datei);
    const vorhanden = fs.existsSync(pfad) ? fs.readFileSync(pfad, 'utf8') : '';
    // Die Kopfzeile behalten, wenn es die Datei schon gibt.
    const kopf = vorhanden ? vorhanden.split('\n// ====')[0] : '';
    const inhalt = (kopf ? kopf + '\n' : '') + liste.map(a =>
      '// ' + '-'.repeat(60) + '\n'
      + '// ' + a.titel + '\n'
      + '// ' + '-'.repeat(60) + '\n'
      + a.code).join('\n\n');
    fs.writeFileSync(pfad, inhalt, 'utf8');
    console.log('geschrieben: ' + path.relative(wurzel, pfad));
  }

  // Die Quelle ohne die Bereiche schreiben.
  const restText = rest(text);
  fs.writeFileSync(quelle, restText, 'utf8');
  console.log('Quelle verkleinert: ' + path.relative(wurzel, quelle));
}

main();
