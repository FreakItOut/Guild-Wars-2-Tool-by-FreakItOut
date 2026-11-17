// ============================================================
// ev-daten.js aus ev-daten.ts erzeugen
// ============================================================
// Wird vor dem Build ausgefuehrt. Zwei Aufgaben:
//   1. Die Typen pruefen (tsc --noEmit)
//   2. Das Daten-Array nach ev-daten.js schreiben - aber nur, wenn
//      sich der Inhalt geaendert hat. Sonst aendert sich der
//      Zeitstempel ohne Grund.
//
// Zusaetzlich wird das Ergebnis geprueft: es muss sich parsen
// lassen und dieselbe Anzahl Eintraege haben wie die Quelle.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const wurzel = path.join(__dirname, '..');
const tsc = path.join(wurzel, 'node_modules', 'typescript', 'bin', 'tsc');

// ---------- 1. Typen pruefen ----------
console.log('1/3 TypeScript wird geprueft ...');
try {
  execFileSync(process.execPath, [tsc, '--noEmit', '-p', path.join(wurzel, 'tsconfig.json')], {
    cwd: wurzel,
    stdio: 'inherit',
  });
} catch (e) {
  console.error('\nTypeScript-Pruefung fehlgeschlagen. Build abgebrochen.');
  process.exit(1);
}

// ---------- 2. Daten uebernehmen ----------
console.log('2/3 ev-daten.js wird erzeugt ...');
const quelle = path.join(wurzel, 'ev-daten.ts');
const ziel = path.join(wurzel, 'ev-daten.js');

const inhalt = fs.readFileSync(quelle, 'utf8');
const start = inhalt.indexOf('export const EV_DATEN: EvEintrag[] = [');
if (start < 0) {
  console.error('FEHLER: EV_DATEN nicht in ev-daten.ts gefunden');
  process.exit(1);
}
const datenTeil = inhalt.slice(start)
  .replace('export const EV_DATEN: EvEintrag[] = [', 'const EV_DATEN = [')
  .replace(/;?\s*$/, ';\n');

const kopf = `// Erzeugt von join/Generator. Deutsche Namen und Zonen von
// wiki-de.guildwars2.com bzw. der GW2-Karten-API, englische Namen und Zonen
// vom englischen GW2-Wiki und der englischen Karten-API. Zeitplan aus dem
// GuildJen-Endpunkt. Zyklus ist auf Mitternacht UTC verankert:
//   Spawn, wenn (Minuten seit Mitternacht - offset) mod cycle == 0
// Automatisch aus ev-daten.ts erzeugt - nicht direkt bearbeiten.
`;

const neu = kopf + datenTeil;

// ---------- 3. Ergebnis pruefen ----------
console.log('3/3 Ergebnis wird geprueft ...');
try {
  // const-Deklarationen landen im lexikalischen Scope, nicht im
  // globalen Objekt - deshalb haengen wir den Ausdruck an, damit
  // runInNewContext sein Ergebnis zurueckgibt.
  const sandbox = {};
  const ergebnis = vm.runInNewContext(neu + '\n;EV_DATEN', sandbox, { filename: 'ev-daten.js' });
  const anzahl = Array.isArray(ergebnis) ? ergebnis.length : 0;

  // Sollzahl aus der Quelldatei zaehlen
  const soll = (datenTeil.match(/\{ de: /g) || []).length;
  if (anzahl !== soll) {
    console.error('FEHLER: ' + anzahl + ' Eintraege erzeugt, aber ' + soll + ' erwartet');
    process.exit(1);
  }
  if (anzahl === 0) {
    console.error('FEHLER: keine Eintraege erzeugt');
    process.exit(1);
  }
  console.log('  ' + anzahl + ' Eintraege, Syntax in Ordnung');
} catch (e) {
  console.error('FEHLER: erzeugtes ev-daten.js ist nicht parsebar - ' + e.message);
  process.exit(1);
}

// Nur schreiben, wenn sich etwas geaendert hat
const alt = fs.existsSync(ziel) ? fs.readFileSync(ziel, 'utf8') : null;
if (alt === neu) {
  console.log('  ev-daten.js ist unveraendert - nicht neu geschrieben');
} else {
  fs.writeFileSync(ziel, neu, 'utf8');
  console.log('  ev-daten.js geschrieben (' + fs.statSync(ziel).size + ' Bytes)');
}