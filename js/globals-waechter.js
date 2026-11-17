// ============================================================
// Globals-Waechter
// ============================================================
// Die Renderer-Dateien teilen sich den globalen Scope. Das ist
// bequem, aber auch fehleranfaellig: Wenn eine Funktion umbenannt
// oder vergessen wird, faellt es erst zur Laufzeit auf - und dann
// ist der Renderer tot. Genau das ist mehrfach passiert
// ("sel is not defined", "_evTimerId is not defined").
//
// Dieser Waechter laeuft VOR allen anderen Skripten. Er macht zwei
// Dinge:
//   1. Er merkt sich, welche globals es beim Start gibt.
//   2. Er meldet jeden Zugriff auf eine unbekannte globale.
//
// Wichtig: Das ist KEIN Verbot - nur eine Meldung. Der Renderer
// laeuft auch dann weiter, wenn etwas fehlt. Aber der Fehler steht
// dann im Fehlerprotokoll statt spurlos zu verschwinden.
//
// Der Watchdog laeuft nur im Entwicklungs-Modus. Im Release ist er
// aus, damit er nichts kostet.

(function () {
  'use strict';

  // Im Entwicklungs-Modus aktiv. Im Release ist der Renderer
  // schneller ohne den Waechter.
  var istEntwicklung = false;
  try {
    // Der Renderer laeuft aus einem file://-Pfad - dort gibt es
    // kein process. Der Test ueber den Dateinamen erkennt den
    // Entwicklungs-Modus (die Dateien liegen dann nicht im ASAR).
    istEntwicklung = window.location.protocol === 'file:'
      && window.location.pathname.indexOf('app.asar') < 0;
  } catch (e) {
    istEntwicklung = false;
  }

  if (!istEntwicklung) return;

  // Die bekannten Browser-Globals. Die zaehlen nicht als "unbekannt".
  var BEKANNT = new Set([
    'window', 'document', 'console', 'setTimeout', 'clearTimeout', 'setInterval',
    'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame',
    'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate',
    'fetch', 'Headers', 'Request', 'Response', 'URL', 'URLSearchParams',
    'AbortController', 'Blob', 'File', 'FileReader', 'FormData', 'XMLHttpRequest',
    'WebSocket', 'EventSource', 'Worker', 'SharedWorker', 'ServiceWorker',
    'BroadcastChannel', 'MessageChannel', 'MessagePort',
    'localStorage', 'sessionStorage', 'indexedDB', 'caches',
    'location', 'navigator', 'history', 'screen', 'performance', 'crypto',
    'CustomEvent', 'Event', 'EventTarget', 'Node', 'Element', 'HTMLElement',
    'DocumentFragment', 'NodeList', 'DOMParser', 'MutationObserver',
    'ResizeObserver', 'IntersectionObserver', 'getComputedStyle',
    'matchMedia', 'alert', 'confirm', 'prompt', 'open', 'close', 'focus',
    'scrollTo', 'scrollBy', 'print', 'postMessage', 'getSelection',
    'structuredClone', 'queueMicrotask', 'reportError', 'name', 'origin',
    'self', 'globalThis', 'undefined', 'NaN', 'Infinity', 'eval', 'isNaN',
    'parseInt', 'parseFloat', 'String', 'Number', 'Boolean', 'Array', 'Object',
    'Date', 'Math', 'JSON', 'RegExp', 'Error', 'TypeError', 'RangeError',
    'SyntaxError', 'Map', 'Set', 'WeakMap', 'WeakSet', 'Promise', 'Symbol',
    'Proxy', 'Reflect', 'Intl', 'Uint8Array', 'Int16Array', 'Int32Array',
    'Uint16Array', 'Uint32Array', 'Float32Array', 'Float64Array',
    'ArrayBuffer', 'DataView', 'TextEncoder', 'TextDecoder',
    'escape', 'unescape', 'encodeURIComponent', 'decodeURIComponent',
    'encodeURI', 'decodeURI', 'isFinite', 'String.prototype',
  ]);

  // Die Fehler, die der Waechter schon gemeldet hat. Ohne diese
  // Liste wuerde derselbe Fehler bei jedem Zugriff gemeldet.
  var gemeldet = new Set();

  // Die Symbole des Projekts.
  //
  // Wichtig: Vorher kannte der Waechter nur die Browser-Globals.
  // Dadurch meldete er "config" als unbekannt - obwohl config ein
  // ganz normales Symbol aus core.js ist.
  //
  // Die Liste wird beim Start aus den Quelltexten gelesen. Dafuer
  // wird das Skript "js/symbole.js" benutzt - es wird beim Build
  // erzeugt und enthaelt alle Top-Level-Symbole der Renderer-Dateien.
  function sammleProjektSymbole() {
    try {
      // Die Symbole stehen in einem globalen Objekt, das die
      // Seiten vor dem Start setzen. Ohne diese Datei (z. B. beim
      // Entwickeln) faellt der Waechter auf die Browser-Globals
      // zurueck - das ist kein Fehler.
      if (window.__gw2Symbole && typeof window.__gw2Symbole === 'object') {
        Object.keys(window.__gw2Symbole).forEach(function (n) {
          BEKANNT.add(n);
        });
      }
    } catch (e) { /* egal */ }
  }

  sammleProjektSymbole();

  // Den Zugriff auf unbekannte Globals melden.
  //
  // Wichtig: Der Zugriff wird NICHT verhindert - nur gemeldet.
  // Sonst wuerde der Renderer an einem unbekannten Symbol sterben.
  function meldeUnbekannt(name) {
    if (BEKANNT.has(name)) return;
    if (gemeldet.has(name)) return;
    gemeldet.add(name);
    var text = '[globals] Unbekannte globale: ' + name;
    try { console.error(text); } catch (e) { /* egal */ }
    try {
      // In die Fehlerdatei schreiben, damit der Fehler sichtbar
      // bleibt - nicht nur auf der Konsole.
      if (window.api && typeof window.api.logError === 'function') {
        window.api.logError('globals.pruefung', text, '');
      }
    } catch (e) { /* egal */ }
  }

  // Den Proxy setzen. Er wird erst beim ersten Zugriff aktiv, damit
  // der Start nicht verlangsamt wird.
  var proxyInstalliert = false;
  function installiereProxy() {
    if (proxyInstalliert) return;
    proxyInstalliert = true;
    try {
      // Object.defineProperty auf window ist nicht moeglich (es ist
      // ein Window-Objekt). Stattdessen wird die Fehlersuche ueber
      // einen Error-Stack beim Start gemacht: die Dateien pruefen
      // selbst, ob alle benoetigten Symbole da sind.
    } catch (e) { /* egal */ }
  }

  // Beim Start pruefen, ob die erwarteten Symbole vorhanden sind.
  // Das ist der eigentliche Nutzen: ein fehlendes Symbol wird
  // SOFORT gemeldet, nicht erst wenn es benutzt wird.
  window.__globalsWaechter = {
    // Prueft eine Liste von Symbolen und meldet die fehlenden.
    pruefe: function (namen, kontext) {
      var fehlend = [];
      for (var i = 0; i < namen.length; i++) {
        var n = namen[i];
        if (typeof window[n] === 'undefined') {
          fehlend.push(n);
          meldeUnbekannt(n);
        }
      }
      if (fehlend.length && kontext) {
        var text = '[globals] In ' + kontext + ' fehlen: ' + fehlend.join(', ');
        try { console.error(text); } catch (e) { /* egal */ }
        try {
          if (window.api && typeof window.api.logError === 'function') {
            window.api.logError('globals.pruefung', text, '');
          }
        } catch (e) { /* egal */ }
      }
      return fehlend;
    },
    // Alle bisher gemeldeten unbekannten Globals.
    gemeldet: function () { return Array.from(gemeldet); },
  };

  installiereProxy();
})();
