// Setzt die Beschreibungen fuer die neuen Webseiten.
//
// Wichtig: Die Texte stehen in den Sprachdateien - nicht im Code.
// Sonst muesste der Code bei jedem Sprachwechsel angefasst werden.
//
// Aufruf:  node tools/beschreibung-neu.js
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');

// Die Beschreibungen der neuen Seiten.
const TEXTE = {
  'lang/de.json': {
    wvwPipTally: 'WvW-Belohnung: Pips, Tickets, Platzierung, Rang und Boni.',
    gw2Ninja: 'WvW-Anzeige, Handelsposten-Rechner nach Steuern, Meta-Timer. API-Schlüssel in den Seiteneinstellungen eintragen.',
    offizielleDatenbank: 'Rezepte, Fertigkeitswerte, Preise, Marken, Buys vs. Craft.',
  },
  'lang/en.json': {
    wvwPipTally: 'WvW reward: pips, tickets, placement, rank and bonuses.',
    gw2Ninja: 'WvW scoreboard, trading post profit after taxes, meta timer. Enter the API key in the site settings.',
    offizielleDatenbank: 'Recipes, skill values, prices, marks, buy vs. craft.',
  },
};

for (const [datei, werte] of Object.entries(TEXTE)) {
  const pfad = path.join(wurzel, datei);
  if (!fs.existsSync(pfad)) {
    console.error('FEHLT: ' + datei);
    continue;
  }
  const daten = JSON.parse(fs.readFileSync(pfad, 'utf8'));
  if (!daten.desc) daten.desc = {};
  for (const [schluessel, wert] of Object.entries(werte)) {
    if (daten.desc[schluessel] === wert) continue;
    daten.desc[schluessel] = wert;
    console.log(datei + ': desc.' + schluessel + ' = ' + wert);
  }
  // Wichtig: Die Datei wird mit zwei Leerzeichen eingerueckt
  // geschrieben - so sehen die anderen Eintraege aus.
  fs.writeFileSync(pfad, JSON.stringify(daten, null, 2) + '\n', 'utf8');
}
console.log('Fertig.');
