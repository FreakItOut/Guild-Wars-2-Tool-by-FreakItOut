// Setzt den Text fuer ESC in den Sprachdateien.
//
// Wichtig: ESC macht jetzt zwei Dinge - es leert zuerst das
// Suchfeld und schliesst erst beim zweiten ESC den Dialog. Das
// gehoert in die Kuerzelliste, sonst weiss der Nutzer nicht, was
// passiert.
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');

const TEXTE = {
  'lang/de.json': {
    esc: 'Offenes Fenster schließen (im Suchfeld: erst den Text löschen)',
    closeModal: 'Offenen Dialog schließen',
  },
  'lang/en.json': {
    esc: 'Close the open window (in a search field: clears the text first)',
    closeModal: 'Close the open dialog',
  },
};

for (const [datei, werte] of Object.entries(TEXTE)) {
  const pfad = path.join(wurzel, datei);
  if (!fs.existsSync(pfad)) {
    console.error('FEHLT: ' + datei);
    process.exit(1);
  }
  const text = fs.readFileSync(pfad, 'utf8');
  const daten = JSON.parse(text);

  // Wichtig: Die Sprachdateien sind verschachtelt. "shortcut.esc"
  // liegt in der Gruppe "shortcut".
  if (!daten.shortcut) daten.shortcut = {};
  for (const [schluessel, wert] of Object.entries(werte)) {
    if (daten.shortcut[schluessel] === wert) continue;
    daten.shortcut[schluessel] = wert;
    console.log(datei + ': shortcut.' + schluessel + ' = ' + wert);
  }

  // Wichtig: Die Datei wird mit zwei Leerzeichen eingerueckt
  // geschrieben - so sehen die anderen Eintraege aus.
  fs.writeFileSync(pfad, JSON.stringify(daten, null, 2) + '\n', 'utf8');
}
console.log('Fertig.');
