// ============================================================
// Die Funktionen der Module nach window legen
// ============================================================
// Die Dateien teilen sich den globalen Scope. Nach der Aufteilung
// von core.js liegt jede Funktion in einem Modul - die anderen
// Module (und die anderen Renderer-Dateien) muessen sie aber
// finden koennen.
//
// Deshalb legt jedes Modul seine Funktionen nach window.
//
// Aufruf:  node tools/core-funktionen-exportieren.js
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const ordner = path.join(wurzel, 'js', 'core');

// Die Funktionen je Modul, die nach window gelegt werden.
const EXPORTE = {
  'logging.js': ['logError'],
  'modals.js': ['modalOeffnen', 'modalSchliessen', 'modalGeaendert', 'dialogSchliessenMitFrage'],
  'webviews.js': ['esc', 'webviewAktuelleUrl', 'assignWebviewSrc', 'webviewGrenze',
    'entladeWebview', 'setzeAktivenWebview', 'entladeAlteWebviews', 'markiereGeladen',
    'merkeWebviewUrl', 'merkeWebviewUrlDauerhaft', 'webviewUrl', 'loadWebview',
    'toggleWebDark', 'copyFromWebview'],
  'farm.js': ['heuteLokal', 'gesternLokal', 'loadFarmTracker', 'saveFarmTracker',
    'sichereLocalDaten', 'normFarmUrl', 'isFarmDone', 'toggleFarmDone', 'farmWochenUebersicht'],
  'protokoll.js': ['leereLog', 'ladeLogAusDatei', 'ladeClipHistory', 'merkeClip',
    'renderClipHistory', 'leereClipHistory', 'setzeLogFilter', 'wendeLogFilterAn', 'appendLog'],
  'konto.js': ['accName', 'statusBadge', 'accIsRunning', 'laeuftAnderesKonto', 'playtimeText',
    'sessionText', 'heatmapTage', 'historieKennzahl', 'renderHeatmap', 'wochentagText',
    'signatur', 'ladeApiZeichen', 'zeichenZusatz', 'ladeBlishStatus', 'blishHinweis',
    'sitzungsVerlauf', 'htmlKarte', 'filtereKonten', 'laufzeitText', 'anzahlText', 'renderAccounts'],
};

function main() {
  let geaendert = 0;
  for (const [datei, funktionen] of Object.entries(EXPORTE)) {
    const pfad = path.join(ordner, datei);
    if (!fs.existsSync(pfad)) {
      console.error('FEHLT: ' + datei);
      continue;
    }
    let text = fs.readFileSync(pfad, 'utf8');
    if (text.includes('__exportiert')) {
      console.log(datei.padEnd(16) + 'schon exportiert');
      continue;
    }

    // Nur die Funktionen, die es in der Datei auch gibt.
    const vorhanden = funktionen.filter(f =>
      new RegExp('^(?:async\\s+)?function\\s+' + f + '\\s*\\(', 'm').test(text));
    const fehlend = funktionen.filter(f => !vorhanden.includes(f));
    if (fehlend.length) {
      console.warn(datei + ': nicht gefunden - ' + fehlend.join(', '));
    }
    if (!vorhanden.length) continue;

    const block = [
      '',
      '// Nach window legen, damit die anderen Module die Funktionen finden.',
      '//',
      '// Wichtig: Die Dateien teilen sich den globalen Scope. Ohne das',
      '// waeren die Funktionen nach der Aufteilung unerreichbar.',
      'if (typeof window !== \'undefined\') {',
      '  /* __exportiert */',
      ...vorhanden.map(f => '  window.' + f + ' = ' + f + ';'),
      '}',
      '',
    ].join('\n');

    fs.writeFileSync(pfad, text + block, 'utf8');
    console.log(datei.padEnd(16) + vorhanden.length + ' Funktionen exportiert');
    geaendert++;
  }
  console.log('\n' + geaendert + ' Module erweitert.');
}

main();
