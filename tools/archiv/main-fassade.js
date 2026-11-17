// ============================================================
// main.js als Fassade bauen
// ============================================================
// Nimmt das Original, entfernt die Bereiche, die jetzt in
// electron/main/ liegen, und setzt stattdessen die Aufrufe der
// Module ein.
//
// Wichtig: Die Module bekommen ihre Helfer ueber ctx. Deshalb
// steht hier am Ende jeder Block, der sie braucht.
//
// Aufruf:  node tools/main-fassade.js
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const original = path.join(process.env.TEMP || '', 'main-original.js');
const ziel = path.join(wurzel, 'electron', 'main.js');

// Die Zeilen, die NICHT in die Fassade gehoeren.
// (1-basiert, inklusive)
const RAUS = [
  [96, 132],    // sitzung.js
  [133, 464],   // meldungen.js
  [465, 859],   // fenster.js
];

function main() {
  if (!fs.existsSync(original)) {
    console.error('FEHLT: ' + original);
    process.exit(1);
  }
  const zeilen = fs.readFileSync(original, 'utf8').split(/\r?\n/);

  // Die Bereiche markieren.
  const raus = new Array(zeilen.length).fill(false);
  for (const [von, bis] of RAUS) {
    for (let i = von - 1; i < bis; i++) raus[i] = true;
  }

  // Die Fassade zusammensetzen: alles ausser den Bereichen, aber
  // an den richtigen Stellen die Aufrufe der Module.
  const teile = [];
  let i = 0;
  while (i < zeilen.length) {
    if (!raus[i]) {
      teile.push(zeilen[i]);
      i++;
      continue;
    }
    // Hier beginnt ein Bereich. Die Zeile, an der er endet, wird
    // durch den Aufruf des Moduls ersetzt.
    const bereich = RAUS.find(([von, bis]) => i === von - 1);
    if (!bereich) { i++; continue; }
    const [, bis] = bereich;
    // Der Aufruf kommt an das ENDE des Bereichs.
    //
    // Wichtig: "bis" ist 1-basiert, der Index ist 0-basiert. Deshalb
    // zeigt "bis" auf die Zeile NACH dem Bereich - die wird als
    // naechste verarbeitet.
    teile.push(...moduleAufruf(bereich[0]));
    i = bis;
  }

  const text = teile.join('\n');
  fs.writeFileSync(ziel, text, 'utf8');
  console.log('electron/main.js: ' + text.split('\n').length + ' Zeilen');
}

// Welches Modul wird wo eingebunden?
function moduleAufruf(von) {
  if (von === 96) {
    // sitzung.js - vor der Verwendung von beendeBlishHUD.
    return [
      '',
      '// ============================================================',
      '// Die Module aus electron/main/',
      '// ============================================================',
      '// Wichtig: Die Helfer kommen ueber ctx. So muessen sich die',
      '// Module nicht untereinander importieren.',
      'const _sitzung = require(\'./main/sitzung\').registriere({',
      '  launches,',
      '});',
      'const beendeBlishHUD = _sitzung.beendeBlishHUD;',
      '',
    ];
  }
  if (von === 133) {
    return [
      '',
      'const _meldungen = require(\'./main/meldungen\').registriere({',
      '  mainWindow: () => mainWindow,',
      '  launches,',
      '});',
      'const zeigeDesktopMeldung = _meldungen.zeigeDesktopMeldung;',
      'const benachrichtigeAbsturz = _meldungen.benachrichtigeAbsturz;',
      'const isGw2Running = _meldungen.isGw2Running;',
      'const getLaunchPid = _meldungen.getLaunchPid;',
      'const processAlive = _meldungen.processAlive;',
      'const nowIso = _meldungen.nowIso;',
      'const logToRenderer = _meldungen.logToRenderer;',
      'const meldeGlobalenFehler = _meldungen.meldeGlobalenFehler;',
      'const appendLogFile = _meldungen.appendLogFile;',
      'const raeumeProtokolle = _meldungen.raeumeProtokolle;',
      'const statusToRenderer = _meldungen.statusToRenderer;',
      // Wichtig: setupGameWindow richtet das GW2-Fenster her. Der
      // Start-Block in launch.js braucht es.
      'const setupGameWindow = _meldungen.setupGameWindow;',
      '',
    ];
  }
  if (von === 465) {
    return [
      '',
      'const _fenster = require(\'./main/fenster\').registriere({',
      '  mainWindow: () => mainWindow,',
      '  appTray: () => appTray,',
      '  setAppTray: (t) => { appTray = t; },',
      '  setMainWindow: (w) => { mainWindow = w; },',
      '  launches,',
      '  logToRenderer,',
      '});',
      // Wichtig: Die Liste der erlaubten Webview-Berechtigungen ist
      // eine Konstante - sie steht nicht in der registriere-Funktion.
      'const { WEBVIEW_BERECHTIGUNGEN } = require(\'./main/fenster\');',
      'const popupModus = _fenster.popupModus;',
      'const hostVon = _fenster.hostVon;',
      'const richteDownloadsEin = _fenster.richteDownloadsEin;',
      'const allowFraming = _fenster.allowFraming;',
      'const holeFensterGroesse = _fenster.holeFensterGroesse;',
      'const sichereHauptfensterNavigation = _fenster.sichereHauptfensterNavigation;',
      'const createWindow = _fenster.createWindow;',
      'const ensureWindow = _fenster.ensureWindow;',
      'const trayAktion = _fenster.trayAktion;',
      '',
    ];
  }
  return [];
}

main();
