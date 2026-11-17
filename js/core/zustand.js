// ============================================================
// Der gemeinsame Zustand des Renderers
// ============================================================
// Die Renderer-Dateien teilten sich den globalen Scope. Nach der
// Aufteilung von core.js brauchen die Module die Zustandsvariablen
// (config, statuses) und die DOM-Referenzen.
//
// Sie bekommen sie ueber dieses Objekt. Damit ist die Abhaengigkeit
// sichtbar - und ein Modul laesst sich einzeln testen.
//
// Wichtig: Die Datei wird VOR allen anderen Modulen geladen. Sie
// enthaelt nur die Definition - die Werte kommen aus core.js.

// Der Zustand. Wird von core.js gefuellt.
const _zustand = {
  // Die geladene Konfiguration.
  config: null,
  // Der Status je Konto (vom Hauptprozess).
  statuses: {},
  // Das Konto, das gerade bearbeitet wird.
  editingAccountId: null,
  // Der Laufstatus von Konten, die ausserhalb dieser Sitzung laufen.
  externalStates: null,
  // Die DOM-Referenzen (siehe core.js).
  el: {},

  // Die Fehler-Protokollierung (aus core/logging.js).
  logError: null,
  // Das HTML-Escaping (aus core/webviews.js).
  esc: null,
};

// Gibt den Zustand zurueck.
//
// Wichtig: Es wird immer dasselbe Objekt zurueckgegeben - die
// Module duerfen es also veraendern (z. B. config setzen).
function zustand() {
  return _zustand;
}

// Den Zustand fuellen.
//
// Wichtig: Das passiert in core.js, direkt nach dem Laden. So
// haben die Module die Werte, sobald sie gebraucht werden.
function setzeZustand(werte) {
  Object.assign(_zustand, werte || {});
  return _zustand;
}

if (typeof window !== 'undefined') {
  window.__zustand = zustand;
  window.__setzeZustand = setzeZustand;
}
