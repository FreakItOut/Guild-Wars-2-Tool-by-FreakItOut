// ============================================================
// Fehler-Kontexte
// ============================================================
// Jeder Fehler, der protokolliert wird, bekommt einen Kontext. Der
// Kontext sagt, WO der Fehler passiert ist - nicht, in welcher
// Zeile.
//
// Wichtig: Vorher waren die Kontexte Zeilennummern
// ("config.194", "launch.576"). Die sind nutzlos, wenn sich der Code
// verschiebt - dann passen sie nicht mehr. Ausserdem haben sich
// zwei Fehler denselben Kontext geteilt, ohne dass man sie
// unterscheiden konnte.
//
// Die Konvention:
//   <datei>.<bereich>
//
// Beispiele:
//   config.laden          - beim Laden der Config
//   config.speichern      - beim Speichern der Config
//   launch.start          - beim Starten von GW2
//   launch.profilSichern  - beim Sichern des Profils
//   main.fenster          - beim Erzeugen des Fensters
//
// Die Kontexte muessen aus einem Grund kommen, nicht geraten werden.
// Deshalb gibt es unten eine Liste der erlaubten Bereiche je Datei.
// Der Test prueft, dass jeder Kontext in der Liste steht - so werden
// Tippfehler sofort sichtbar.

// Die erlaubten Kontexte je Datei.
//
// Wichtig: Hier stehen nur die BEREICHE, nicht die konkreten
// Stellen. Mehrere Stellen im selben Bereich duerfen denselben
// Kontext benutzen - das ist gewollt: "in config.speichern" ist
// aussagekraeftiger als "config.594".
const KONTEXTE = {
  'addons': ['pruefen', 'installieren'],
  'arc-install': ['laden', 'schreiben', 'installieren'],
  'backup': ['erstellen', 'wiederherstellen', 'listen', 'vorher', 'plan', 'aufraeumen', 'startpruefung', 'verschluesseln'],
  'blish': ['info', 'start', 'stop', 'profil'],
  'config': [
    'laden', 'speichern', 'sicherung', 'sicherungWeiter', 'sichereBeimBeenden',
    'migrieren', 'verschluesseln', 'profile', 'uebernehmen', 'namen',
    'backupLesen', 'backupSchreiben', 'quarantäne', 'cache', 'angepasst',
    'system',
  ],
  'discord': ['senden', 'test'],
  'evplan': ['laden', 'pruefen', 'speichern', 'waechter', 'boss', 'zeige'],
  'gw2auto': ['skript', 'login', 'ausfuehren'],
  'gw2patch': ['pruefen', 'status', 'quittieren'],
  'zeitplan': ['pruefen', 'speichern', 'start', 'auto'],
  'gw2log': ['lesen', 'analysieren', 'kuerzen'],
  'gw2window': ['skript', 'fenster', 'titel'],
  'ipc': ['konten', 'passwort', 'apikey', 'import', 'export', 'einstellungen', 'diagnose',
    'system', 'vollExport', 'vollImport',
    // Wichtig: Die Kontexte liegen jetzt in electron/ipc/*.js.
    // 'pfade', 'benachrichtigung', 'protokoll' und 'erweiterungen'
    // sind Module, aber sie melden keine eigenen Fehler.
  ],
  'items': ['index'],
  'launch': [
    'start', 'stop', 'wechsel', 'setup', 'kill', 'restart',
    'profil', 'profilSichern', 'profilLaden', 'profilWiederherstellen',
    'login', 'loginRetry', 'klick', 'blish', 'spielzeit', 'zustand', 'watcher',
    'steamStart', 'neustart',
  ],
  'logging': ['schreiben', 'rotation'],
  'main': [
    'start', 'fenster', 'dunkelmodus', 'webview', 'webviewSicherheit',
    'download', 'tray', 'migration', 'beenden', 'updatePlan', 'zweiteInstanz',
    'crash', 'dialog', 'browserKuerzel', 'datenSperre', 'blish',
    // Die Befehlspalette (eigenes Fenster).
    'paletteSuchen', 'paletteWahl', 'paletteFrage', 'paletteEintraege',
    'paletteLaden', 'paletteFokus', 'paletteSchliessen', 'paletteTexte',
    'system', 'updateStart', 'meldungKlick', 'mini',
  ],
  'system': ['autostart', 'jumplist', 'hotkey', 'startkonto', 'speichern'],
  'tracker': ['schutz', 'block'],
  'menu': ['aufbauen'],
  'processes': ['liste', 'pruefen'],
  'quit': ['fragen', 'beenden', 'cache', 'sperre'],
  'setup': ['pfad', 'assistent'],
  'tray': ['erzeugen', 'menue', 'aktion', 'ordner', 'anzeigen', 'tooltip'],
  'update': ['pruefen', 'download', 'install', 'release', 'plan', 'summen',
    'aufraeumen', 'rollback', 'backup', 'meldung', 'auto'],
  'vault': ['speichern', 'einrichten'],
  'zip': ['lesen', 'schreiben'],
  // Die Renderer-Dateien. Sie haben ihr eigenes Kuerzel-Namen-
  // schema, damit sie sich nicht mit dem Hauptprozess mischen.
  'accounts': ['liste', 'aktion', 'wechsel', 'loeschen', 'speichern'],
  'alerts': ['karte', 'pruefen', 'suche', 'rechner'],
  'app': ['start', 'abonnement', 'reiter', 'status', 'meldung', 'sicht',
    'init',
    // Die einzelnen Startschritte (js/start.js). Der Kontext sagt,
    // welcher Schritt fehlgeschlagen ist.
    'start.waechter', 'start.webTabs', 'start.sprache', 'start.config',
    'start.blish', 'start.karten', 'start.reiter', 'start.webAuswahl',
    'start.kopfzeile', 'start.protokollSuche', 'start.eventtimer',
    'start.eventliste', 'start.kontoliste', 'start.zwischenablage',
    'start.assistent', 'start.theme', 'start.laufstatus', 'start.gw2Laufend',
    'start.ansicht', 'start.patchBanner', 'start.tour',
    // Die Versionsanzeige in der Kopfzeile.
    'start.version'],  'browsers': ['sektion', 'toolbar', 'webview', 'zoom', 'auswahl', 'karten'],
  'core': ['zustand', 'webviews', 'heatmap', 'clipboard', 'lokal', 'tracker'],
  'eventtimer': ['plan', 'liste', 'erinnerung', 'filter', 'zeichnen'],
  'globals': ['pruefung'],
  'addons': ['karte', 'pruefen', 'installieren'],
  'i18n': ['laden', 'anwenden', 'wechsel'],
  'items': ['suche', 'index'],
  'palette': ['oeffnen', 'suche', 'ausfuehren'],
  'settings': ['dialog', 'felder', 'speichern', 'diagnose', 'update', 'kalibrieren'],
  'setup': ['assistent', 'pfad', 'speichern'],
  'shortcuts': ['handler', 'speichern', 'font'],
  'uebersicht': ['laden', 'api', 'werte'],
};

// Ist der Kontext erlaubt?
function istErlaubt(kontext) {
  const text = String(kontext || '');
  const punkt = text.indexOf('.');
  if (punkt < 1) return false;
  const datei = text.slice(0, punkt);
  const bereich = text.slice(punkt + 1);
  const erlaubt = KONTEXTE[datei];
  if (!erlaubt) return false;
  return erlaubt.indexOf(bereich) >= 0;
}

// Alle erlaubten Kontexte als Liste (fuer den Test).
function alleKontEXTE() {
  const liste = [];
  for (const datei of Object.keys(KONTEXTE)) {
    for (const bereich of KONTEXTE[datei]) {
      liste.push(datei + '.' + bereich);
    }
  }
  return liste;
}

// Kontext aus einem Dateinamen und einem Bereich bauen.
//
// Wichtig: Wird beim Umschreiben der alten Zeilennummern benutzt.
function kontext(datei, bereich) {
  return String(datei).replace(/\.js$/, '') + '.' + String(bereich);
}

module.exports = { KONTEXTE, istErlaubt, alleKontEXTE, kontext };
