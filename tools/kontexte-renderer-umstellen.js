// ============================================================
// Renderer-Kontexte umstellen
// ============================================================
// Wie tools/kontexte-umstellen.js, aber fuer die Renderer-Dateien.
//
// Aufruf:
//   node tools/kontexte-renderer-umstellen.js            -> Report
//   node tools/kontexte-renderer-umstellen.js --schreiben -> umschreiben
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const jsOrdner = path.join(wurzel, 'js');
const schreiben = process.argv.includes('--schreiben');

// Das Mapping: alter Kontext -> neuer Kontext.
const MAPPING = {
  'accounts.276': 'accounts.aktion',
  'app.50': 'app.status',
  'app.131': 'app.reiter',
  'app.252': 'app.sicht',
  'browsers.252': 'browsers.sektion',
  'browsers.695': 'browsers.webview',
  'browsers.697': 'browsers.webview',
  'browsers.713': 'browsers.webview',
  'settings.95': 'settings.felder',
  'settings.859': 'settings.speichern',
  'settings.860': 'settings.speichern',
  'shortcuts.107': 'shortcuts.handler',
  'shortcuts.119': 'shortcuts.handler',
  // Ohne Bereich - die Datei allein reicht nicht, der Bereich
  // macht die Aussage klarer.
  'accounts': 'accounts.liste',
  'addons': 'addons.karte',
  'alerts': 'alerts.karte',
  'app': 'app.start',
  'browsers': 'browsers.auswahl',
  'core': 'core.zustand',
  'eventtimer': 'eventtimer.plan',
  'i18n': 'i18n.laden',
  'items': 'items.suche',
  'palette': 'palette.oeffnen',
  'settings': 'settings.dialog',
  'setup': 'setup.assistent',
  'shortcuts': 'shortcuts.speichern',
  'uebersicht': 'uebersicht.laden',
};

function main() {
  let ersetzt = 0;
  const dateien = fs.readdirSync(jsOrdner).filter(f => f.endsWith('.js'));

  for (const datei of dateien) {
    const pfad = path.join(jsOrdner, datei);
    const text = fs.readFileSync(pfad, 'utf8');
    let neu = text;
    let inDieserDatei = 0;

    for (const [alt, neuKontext] of Object.entries(MAPPING)) {
      const muster = new RegExp("logError\\('" + alt.replace('.', '\\.') + "'", 'g');
      const treffer = neu.match(muster);
      if (!treffer) continue;
      neu = neu.replace(muster, "logError('" + neuKontext + "'");
      ersetzt += treffer.length;
      inDieserDatei += treffer.length;
    }

    if (inDieserDatei > 0) {
      console.log(datei.padEnd(22) + inDieserDatei + ' Kontexte umgestellt');
      if (schreiben) fs.writeFileSync(pfad, neu, 'utf8');
    }
  }

  // Welche Kontexte gibt es noch?
  const rest = [];
  for (const datei of dateien) {
    const text = fs.readFileSync(path.join(jsOrdner, datei), 'utf8');
    for (const m of text.matchAll(/logError\('([^']+)'/g)) {
      const k = m[1];
      if (!/\.\d+$/.test(k) && !rest.includes(k)) rest.push(k);
    }
  }
  if (rest.length) {
    console.log('\nWeitere Kontexte (ohne Bereich): ' + rest.join(', '));
  }
  console.log('\n' + (schreiben ? ersetzt : 0) + ' Stellen ' + (schreiben ? 'ersetzt' : 'wuerden ersetzt') + '.');
}

main();
