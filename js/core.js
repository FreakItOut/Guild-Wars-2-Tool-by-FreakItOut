// ============================================================
// Kern: der gemeinsame Zustand des Renderers
// ============================================================
// Vorher stand hier alles: die Zustandsvariablen, die Modals, die
// Webview-Steuerung, der Farming-Tracker, das Protokoll und die
// Konto-Karten (1.487 Zeilen).
//
// Jetzt liegen die Bereiche in js/core/:
//   logging.js    das Fehlerprotokoll
//   modals.js     die Dialoge
//   webviews.js   die Webview-Steuerung
//   farm.js       der Farming-Route-Tracker
//   protokoll.js  das Protokoll und die Zwischenablage
//   konto.js      die Konto-Helfer und die Konto-Karten
//
// Hier bleibt nur der Zustand - die Daten, die mehrere Bereiche
// brauchen. Die Module bekommen ihn ueber zustand().

// Die DOM-Referenzen.
//
// Wichtig: Die wurden vorher beim Laden der Datei geholt. Das ist
// problematisch, wenn die Datei VOR dem DOM geladen wird - dann
// sind alle null. Der Start wartet auf DOMContentLoaded, also passt
// es. Fuer die Testfenster (ohne Preload) ist es aber ein Stolper-
// stein. Deshalb werden sie hier geholt - und die Module fragen
// sie ueber den Zustand ab.
const _el = {
  accountList: document.getElementById('accountList'),
  runningBox: document.getElementById('runningBox'),
  logBox: document.getElementById('logBox'),
  statusHint: document.getElementById('statusHint'),
  accSearch: document.getElementById('accSearch'),
  accFilter: document.getElementById('accFilter'),
  accSort: document.getElementById('accSort'),
  accCount: document.getElementById('accCount'),
};

// Der Zustand.
const _zustand = {
  config: null,
  statuses: {},
  editingAccountId: null,
  externalStates: null,
  el: _el,
  // Die Funktionen, die mehrere Module brauchen.
  logError: null,
  esc: null,
};

// Gibt den Zustand zurueck.
//
// Wichtig: Es ist immer dasselbe Objekt - die Module duerfen es
// also veraendern (z. B. config setzen).
function zustand() {
  return _zustand;
}

// Den Zustand fuellen (von core.js beim Start).
function setzeZustand(werte) {
  Object.assign(_zustand, werte || {});
  return _zustand;
}

// Kurzformen fuer die haeufigsten Zugriffe. Die Module benutzen
// sie, damit der Code lesbar bleibt.
function config() { return _zustand.config; }
function setzeConfig(wert) { _zustand.config = wert; }
function statuses() { return _zustand.statuses; }
function setzeStatuses(wert) { _zustand.statuses = wert; }
function editingAccountId() { return _zustand.editingAccountId; }
function setzeEditingAccountId(wert) { _zustand.editingAccountId = wert; }
function externalStates() { return _zustand.externalStates; }
function setzeExternalStates(wert) { _zustand.externalStates = wert; }
function el(name) { return _zustand.el[name]; }

// Die Zustandsvariablen als Getter/Setter auf window.
//
// Wichtig: Die Dateien im globalen Scope benutzen "config" direkt -
// sie lesen es ("config.accounts") und schreiben es ("config = await
// window.api.getConfig()"). Beides muss weiterhin klappen.
//
// Deshalb wird hier kein Wert kopiert, sondern eine Property
// definiert: der Getter liest aus dem Zustand, der Setter schreibt
// hinein. So gibt es nur EINE Quelle der Wahrheit.
//
// Wichtig: Die Definition passiert hier, im ersten Modul, das
// geladen wird. Die anderen Module lesen dann dieselbe Property.
function installiereZustandsProperties() {
  const zuordnungen = [
    ['config', 'config'],
    ['statuses', 'statuses'],
    ['editingAccountId', 'editingAccountId'],
    ['externalStates', 'externalStates'],
  ];
  for (const [name, schluessel] of zuordnungen) {
    try {
      Object.defineProperty(window, name, {
        configurable: true,
        enumerable: true,
        get() { return _zustand[schluessel]; },
        set(wert) {
          _zustand[schluessel] = wert;
        },
      });
    } catch (e) {
      // Geht nicht (z. B. im Testfenster) - dann wird direkt
      // geschrieben. Das ist nur ein Rueckfall.
      try { window[name] = _zustand[schluessel]; } catch (e2) { /* egal */ }
    }
  }
}

// Die DOM-Referenzen als Getter auf window.
//
// Wichtig: Die Elemente werden erst geholt, wenn sie gebraucht
// werden. Vorher standen die Zugriffe an den Anfang der Datei -
// dann waren sie null, wenn die Datei vor dem DOM geladen wurde.
const DOM_NAMEN = {
  accountListEl: 'accountList',
  runningBox: 'runningBox',
  logBox: 'logBox',
  statusHint: 'statusHint',
  accSearchEl: 'accSearch',
  accFilterEl: 'accFilter',
  accSortEl: 'accSort',
  accCountEl: 'accCount',
};

function installiereDomProperties() {
  for (const [name, schluessel] of Object.entries(DOM_NAMEN)) {
    try {
      Object.defineProperty(window, name, {
        configurable: true,
        enumerable: true,
        get() {
          if (!_zustand.el[schluessel]) {
            _zustand.el[schluessel] = document.getElementById(schluessel);
          }
          return _zustand.el[schluessel];
        },
        set(wert) { _zustand.el[schluessel] = wert; },
      });
    } catch (e) { /* egal */ }
  }
}

// Beides installieren. Wird beim Laden von core.js aufgerufen.
(function initialisiere() {
  installiereZustandsProperties();
  installiereDomProperties();
})();
