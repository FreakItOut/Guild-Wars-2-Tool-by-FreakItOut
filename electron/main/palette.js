// ============================================================
// Die Befehlspalette als eigenes Fenster
// ============================================================
// Wichtig: Die Palette war vorher ein Overlay im Hauptfenster. Der
// "Schliessen"-Knopf und ESC haben dort nicht zuverlaessig
// gewirkt - auf manchen Rechnern kam der Klick nicht an.
//
// Grund: Ein Overlay liegt im selben Layer wie der Rest. Ein
// <webview> darunter (oder ein anderes Element) kann den Klick
// abfangen - auch wenn es sichtbar ist.
//
// Als eigenes Fenster gibt es das Problem nicht mehr: Das Fenster
// ist immer oben, und der Knopf kann nicht von etwas verdeckt
// werden.
//
// Wichtig: Die Liste der Befehle bleibt im Hauptfenster. Sie
// braucht den Zustand (config, WEB_TABS, t()). Das Hauptfenster
// berechnet die Treffer und schickt sie an dieses Fenster.
//
// Aufruf:  require('./main/palette').registriere(ctx)
const { BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const log = require('../logging');
const { tMain } = require('../i18n');

// Das Fenster der Palette.
let fenster = null;
// Die zuletzt gesuchte Zeichenfolge.
let suche = '';
// Der Rueckruf, wenn ein Eintrag gewaehlt wurde.
let beimWaehlen = null;
// Der Rueckruf, der das Hauptfenster die Treffer berechnen laesst.
let beimSuchen = null;
// Die zuletzt berechnete Liste.
//
// Wichtig: Sie wird gemerkt, bis das Fenster bereit ist. Sonst
// geht die erste Liste verloren - das Fenster laedt noch.
let eintraege = [];

/**
 * Das Modul registrieren.
 *
 * @param {object} ctx die gemeinsamen Werte (siehe main.js)
 * @returns {object} die Funktionen des Moduls
 */
function registriere(ctx) {
  // Wichtig: Der Host rechnet die Treffer aus. Er kennt den Zustand.
  if (typeof ctx.paletteSuchen === 'function') beimSuchen = ctx.paletteSuchen;
  // Und: Der Host fuehrt die Aktion aus, wenn ein Eintrag gewaehlt
  // wurde.
  if (typeof ctx.paletteWahl === 'function') beimWaehlen = ctx.paletteWahl;

  // Wichtig: Die Handler gehoeren zum Paletten-Modul - nicht in die
  // ipc-Module.
  ipcMain.on('palette:open', () => paletteOeffnen());
  ipcMain.on('palette:close', () => paletteSchliessen());
  ipcMain.on('palette:wahl', (_e, id) => paletteWahl(id));
  // Wichtig: Das Hauptfenster schickt die Liste der Treffer. Das
  // Fenster der Palette kennt den Zustand nicht (config, WEB_TABS).
  ipcMain.on('palette:liste', (_e, liste) => paletteEintraegeSetzen(liste));
  // Und: Der Host holt die Liste beim Hauptfenster, wenn sich die
  // Suche aendert.
  //
  // Wichtig: Der Weg laeuft ueber den Hauptprozess, weil die beiden
  // Fenster getrennte Prozesse sind. Das Hauptfenster rechnet die
  // Treffer aus und schickt sie per "palette:liste" zurueck.
  ipcMain.on('palette:frage', (_e, text) => {
    suche = String(text || '');
    const host = ctx.hostFenster && ctx.hostFenster();
    if (host && !host.isDestroyed()) {
      try {
        // Wichtig: Ein anderer Kanal als "palette:frage" - der
        // laeuft in die Gegenrichtung (Prozess -> Host).
        host.webContents.send('palette:berechne', suche);
      } catch (e) {
        log.trotz(e, 'main.paletteFrage');
      }
    }
  });
  return {
    paletteOeffnen,
    paletteSchliessen,
    paletteSuchen,
    paletteWahl,
    paletteEintraegeSetzen,
  };
}

// Die Eintraege vom Renderer bekommen.
//
// Wichtig: Der Renderer kennt den Zustand (config, WEB_TABS). Er
// berechnet die Liste und schickt sie hierher. Das Fenster der
// Palette kennt nur die IDs und Titel.
//
// Wichtig: Die Liste wird gemerkt, bis das Fenster bereit ist. Der
// schickt sie sofort, wenn die Seite geladen ist - sonst geht die
// erste Liste verloren (das Fenster ist noch nicht da).
function paletteEintraegeSetzen(liste) {
  eintraege = Array.isArray(liste) ? liste : [];
  if (!fenster || fenster.isDestroyed()) return;
  paletteListeSenden();
}

// Die Liste an das Fenster schicken.
function paletteListeSenden() {
  if (!fenster || fenster.isDestroyed()) return;
  try {
    fenster.webContents.send('palette:eintraege', { liste: eintraege });
  } catch (e) {
    log.trotz(e, 'main.paletteEintraege');
  }
}

// Die Texte der Oberflaeche an das Fenster schicken.
//
// Wichtig: Das Paletten-Fenster hat keinen Zugriff auf tMain(). Ohne
// diese Texte waere die Palette auch in der englischen Oberflaeche
// deutsch - und die vier Schluessel in den Sprachdateien waeren
// ungenutzt.
function paletteTexteSenden() {
  if (!fenster || fenster.isDestroyed()) return;
  try {
    fenster.webContents.send('palette:texte', {
      title: tMain('palette.title'),
      placeholder: tMain('palette.placeholder'),
      foot: tMain('palette.foot'),
      empty: tMain('palette.empty'),
      close: tMain('palette.close'),
    });
  } catch (e) {
    log.trotz(e, 'main.paletteTexte');
  }
}

// Das Fenster der Palette erzeugen (oder zeigen).
//
// Wichtig: Einmal erzeugen und dann nur noch ein- und ausblenden.
// So springt das Fenster nicht bei jedem Oeffnen herum.
function paletteOeffnen() {
  if (!fenster || fenster.isDestroyed()) {
    fenster = new BrowserWindow({
      width: 620,
      height: 520,
      // Wichtig: Das Fenster liegt immer oben. Sonst waere es hinter
      // dem Hauptfenster und man wuesste nicht, wo es ist.
      alwaysOnTop: true,
      // Wichtig: Ohne Rahmen sieht es wie das alte Overlay aus.
      frame: false,
      resizable: false,
      skipTaskbar: true,
      show: false,
      backgroundColor: '#12141a',
      title: 'Befehlspalette',
      icon: path.join(__dirname, '..', '..', 'logo.png'),
      webPreferences: {
        preload: path.join(__dirname, '..', 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    fenster.setMenuBarVisibility(false);
    // Wichtig: Das Fenster muss den Fokus bekommen koennen. Ohne das
    // gehen weder die Tastatur noch die Klicks an das Fenster - und
    // der Knopf tut gar nichts.
    //
    // "focusable" ist unter Windows noetig, weil das Fenster ohne
    // Rahmen sonst kein aktives Fenster ist.
    fenster.setFocusable(true);
    // Wichtig: "skipTaskbar" nimmt dem Fenster auch den Vordergrund.
    // "focusable" holt ihn zurueck.
    fenster.setAlwaysOnTop(true, 'screen-saver');
    // Und: Das Fenster soll den Fokus bekommen, wenn der Nutzer
    // hineinklickt.
    fenster.on('focus', () => {
      try { fenster.webContents.focus(); } catch (e) { /* egal */ }
    });
    // Wichtig: ESC schliesst das Fenster. Das kommt hier im
    // Hauptprozess an - im Renderer wuerde es der Gast abfangen.
    //
    // Wichtig: "keydown" ist ein Ereignis des WebContents, nicht des
    // Fensters. Deshalb der Hinweis auf "any" - sonst meldet der
    // Compiler einen Fehler, den es nicht gibt.
    /** @type {any} */ (fenster).on('keydown', (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        e.preventDefault();
        paletteSchliessen();
      }
    });
    // Und: Klickt man aus dem Fenster heraus, geht es zu.
    //
    // Wichtig: Der Timer ist wichtig. Beim Oeffnen verliert das
    // Fenster kurz den Fokus (es wird ja gerade erst in den
    // Vordergrund geholt). Ohne den Timer wuerde es sofort wieder
    // zugehen.
    fenster.on('blur', () => {
      setTimeout(() => {
        try {
          if (fenster && !fenster.isDestroyed() && !fenster.isFocused()) {
            paletteSchliessen();
          }
        } catch (e) { /* egal */ }
      }, 200);
    });
    fenster.loadFile(path.join(__dirname, 'palette.html')).catch((e) => {
      log.trotz(e, 'main.paletteLaden');
    });
    // Wichtig: Wenn die Seite geladen ist, kommt die Liste. Vorher
    // wuerde sie ins Leere gehen.
    fenster.webContents.on('did-finish-load', () => {
      // Und: Der Host soll die Treffer fuer den aktuellen Text
      // berechnen.
      paletteTexteSenden();
      paletteSuchen(suche);
      paletteListeSenden();
    });
  }
  fenster.show();
  // Wichtig: Der Fokus muss ausdruecklich gesetzt werden. Ein
  // rahmenloses Fenster im Vordergrund bekommt ihn nicht
  // automatisch - ohne Fokus gehen weder die Tastatur noch die
  // Klicks an das Fenster.
  fenster.focus();
  // Und: Der Fokus gehoert in das Eingabefeld, nicht auf den Knopf.
  // Sonst wuerde ein Tastendruck (z. B. ESC) am Knopf landen.
  try {
    fenster.webContents.focus();
  } catch (e) {
    log.trotz(e, 'main.paletteFokus');
  }
  // Die aktuelle Suche schicken - das Hauptfenster rechnet daraus
  // die Treffer.
  paletteTexteSenden();
  paletteSuchen(suche);
}

// Das Fenster schliessen.
function paletteSchliessen() {
  try {
    if (fenster && !fenster.isDestroyed()) fenster.hide();
  } catch (e) {
    log.trotz(e, 'main.paletteSchliessen');
  }
}

// Die Suche an das Hauptfenster geben.
//
// Wichtig: Das Hauptfenster kennt den Zustand (config, WEB_TABS,
// die Sprache) - das Paletten-Fenster nicht. Deshalb rechnet der
// Host die Treffer aus und schickt sie zurueck.
function paletteSuchen(text) {
  suche = String(text || '');
  if (typeof beimSuchen === 'function') {
    try { beimSuchen(suche); } catch (e) { log.trotz(e, 'main.paletteSuchen'); }
  }
}

// Ein Eintrag wurde gewaehlt.
//
// Wichtig: Die Ausfuehrung passiert im Hauptfenster - es kennt die
// Funktionen, die zum Eintrag gehoeren.
function paletteWahl(id) {
  const cb = beimWaehlen;
  // Wichtig: Erst ausfuehren, dann schliessen.
  //
  // Vorher war es umgekehrt. Das Schliessen nimmt dem Fenster den
  // Fokus - und die Nachricht an das Hauptfenster kam dann nicht
  // mehr an (der Host hatte den Fokus verloren).
  if (typeof cb === 'function') {
    try { cb(id); } catch (e) { log.trotz(e, 'main.paletteWahl'); }
  }
  paletteSchliessen();
}

module.exports = { registriere };
