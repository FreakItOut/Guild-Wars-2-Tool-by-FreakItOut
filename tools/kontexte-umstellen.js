// ============================================================
// Fehler-Kontexte umstellen
// ============================================================
// Vorher hatten die Fehler-Kontexte Zeilennummern ("config.194").
// Die sind nutzlos, wenn sich der Code verschiebt.
//
// Dieses Skript ersetzt sie durch aussagekraeftige IDs
// ("config.laden"). Das Mapping steht unten - es wurde von Hand
// gesetzt, weil nur der Programmierer weiss, was die Stelle tut.
//
// Aufruf:
//   node tools/kontexte-umstellen.js            -> Report
//   node tools/kontexte-umstellen.js --schreiben -> umschreiben
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const electronOrdner = path.join(wurzel, 'electron');
const schreiben = process.argv.includes('--schreiben');

// Das Mapping: alter Kontext -> neuer Kontext.
const MAPPING = {
  // addons.js
  'addons.56': 'addons.pruefen',
  'addons.85': 'addons.installieren',
  // arc-install.js
  'arc-install.46': 'arc-install.laden',
  'arc-install.47': 'arc-install.laden',
  'arc-install.48': 'arc-install.laden',
  'arc-install.58': 'arc-install.schreiben',
  'arc-install.108': 'arc-install.installieren',
  'arc-install.111': 'arc-install.installieren',
  // config.js
  'config.34': 'config.cache',
  'config.194': 'config.laden',
  'config.245': 'config.laden',
  'config.504': 'config.speichern',
  'config.560': 'config.speichern',
  // discord.js
  'discord.53': 'discord.senden',
  // evplan.js
  'evplan.453': 'evplan.boss',
  'evplan.489': 'evplan.waechter',
  'evplan.492': 'evplan.waechter',
  // gw2auto.js
  'gw2auto.46': 'gw2auto.skript',
  'gw2auto.62': 'gw2auto.skript',
  'gw2auto.99': 'gw2auto.login',
  // gw2log.js
  'gw2log.32': 'gw2log.lesen',
  'gw2log.36': 'gw2log.lesen',
  'gw2log.81': 'gw2log.kuerzen',
  // gw2window.js
  'gw2window.154': 'gw2window.skript',
  // ipc.js
  'ipc.256': 'ipc.konten',
  'ipc.541': 'ipc.import',
  // launch.js
  'launch.402': 'launch.klick',
  'launch.576': 'launch.profilWiederherstellen',
  'launch.599': 'launch.profilSichern',
  'launch.755': 'launch.blish',
  'launch.1116': 'launch.profilSichern',
  'launch.1265': 'launch.zustand',
  'launch.1276': 'launch.zustand',
  'launch.1301': 'launch.zustand',
  'launch.1311': 'launch.zustand',
  // main.js
  'main.36': 'main.dunkelmodus',
  'main.42': 'main.dunkelmodus',
  'main.47': 'main.dunkelmodus',
  'main.123': 'main.blish',
  'main.257': 'main.fenster',
  'main.272': 'main.fenster',
  'main.301': 'main.crash',
  'main.306': 'main.crash',
  'main.314': 'main.crash',
  'main.495': 'main.download',
  'main.512': 'main.download',
  'main.517': 'main.download',
  'main.537': 'main.dialog',
  'main.552': 'main.dialog',
  'main.584': 'main.dialog',
  'main.668': 'main.browserKuerzel',
  'main.674': 'main.browserKuerzel',
  'main.874': 'main.migration',
  'main.897': 'main.tray',
  'main.900': 'main.tray',
  'main.901': 'main.tray',
  'main.903': 'main.tray',
  'main.1011': 'main.start',
  'main.1054': 'main.webview',
  'main.1066': 'main.webview',
  'main.1068': 'main.webview',
  'main.1086': 'main.webviewSicherheit',
  'main.1090': 'main.webviewSicherheit',
  'main.1098': 'main.webviewSicherheit',
  'main.1103': 'main.download',
  'main.1111': 'main.browserKuerzel',
  // quit.js
  'quit.165': 'quit.cache',
  'quit.166': 'quit.cache',
  'quit.170': 'quit.beenden',
  'quit.183': 'quit.beenden',
  // tray.js
  'tray.94': 'tray.erzeugen',
  'tray.97': 'tray.erzeugen',
  'tray.98': 'tray.erzeugen',
  'tray.131': 'tray.menue',
  'tray.148': 'tray.aktion',
  'tray.155': 'tray.aktion',
  'tray.158': 'tray.ordner',
};

function main() {
  let ersetzt = 0;
  let unbekannt = [];
  const dateien = fs.readdirSync(electronOrdner).filter(f => f.endsWith('.js'));

  for (const datei of dateien) {
    const pfad = path.join(electronOrdner, datei);
    let text = fs.readFileSync(pfad, 'utf8');
    let neu = text;
    let inDieserDatei = 0;

    for (const [alt, neuKontext] of Object.entries(MAPPING)) {
      // Nur in der passenden Datei ersetzen.
      if (!alt.startsWith(datei.replace(/\.js$/, '') + '.')) continue;
      const muster = new RegExp("'(" + alt.replace('.', '\\.') + ")'", 'g');
      const treffer = neu.match(muster);
      if (!treffer) continue;
      neu = neu.replace(muster, "'" + neuKontext + "'");
      ersetzt += treffer.length;
      inDieserDatei += treffer.length;
    }

    if (inDieserDatei > 0) {
      console.log(datei.padEnd(20) + inDieserDatei + ' Kontexte umgestellt');
      if (schreiben) fs.writeFileSync(pfad, neu, 'utf8');
    }
  }

  // Welche alten Kontexte gibt es noch?
  for (const datei of dateien) {
    const text = fs.readFileSync(path.join(electronOrdner, datei), 'utf8');
    for (const m of text.matchAll(/log\.trotz\([^,]+,\s*'([^']+)'/g)) {
      const k = m[1];
      if (/\.\d+$/.test(k) && !unbekannt.includes(k)) unbekannt.push(k);
    }
  }
  if (unbekannt.length) {
    console.log('\nNoch nicht umgestellt (' + unbekannt.length + '):');
    for (const k of unbekannt) console.log('  ' + k);
  } else {
    console.log('\nAlle Kontexte sind aussagekraeftig.');
  }
  console.log('\n' + (schreiben ? ersetzt : 0) + ' Stellen ' + (schreiben ? 'ersetzt' : 'wuerden ersetzt') + '.');
}

main();
