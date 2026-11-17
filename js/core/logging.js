// ============================================================
// Error-Logging
// ============================================================
const ERROR_LOG_KEY = 'gw2-error-log';
const MAX_LOG_ENTRIES = 100;

// Schutz vor einer Endlosschleife: scheitert das Schreiben selbst
// (z.B. weil der Speicher voll ist), darf logError nicht noch einmal
// logError aufrufen - sonst bricht der Renderer mit "Maximum call
// stack size exceeded" ab.
let _logErrorTiefe = 0;

function logError(context, error) {
  if (_logErrorTiefe > 0) {
    // Nur noch auf die Konsole schreiben.
    console.error('[' + context + ']', error);
    return;
  }
  _logErrorTiefe++;
  try {
    const raw = localStorage.getItem(ERROR_LOG_KEY);
    const log = raw ? JSON.parse(raw) : [];
    const eintrag = {
      time: new Date().toISOString(),
      context: String(context),
      message: String(error && error.message ? error.message : error),
      stack: String(error && error.stack ? error.stack : '')
    };
    log.unshift(eintrag);
    if (log.length > MAX_LOG_ENTRIES) log.length = MAX_LOG_ENTRIES;
    localStorage.setItem(ERROR_LOG_KEY, JSON.stringify(log));
    // Wichtig: der Fehler geht auch in die Datei neben der EXE.
    //
    // Vorher lagen die Renderer-Fehler nur im localStorage - fuer den
    // Nutzer unsichtbar. Die Protokolldatei, die er im Fehlerbericht
    // mitschickt, enthielt sie nicht. Deshalb waren die
    // Fehlerberichte unbrauchbar.
    try {
      if (window.api && typeof window.api.logError === 'function') {
        window.api.logError(eintrag.context, eintrag.message, eintrag.stack);
      }
    } catch (e2) { /* der Fehler darf nichts blockieren */ }
  } catch (e) {
    // Der Fehler beim Loggen darf nicht noch einmal geloggt werden.
    console.error('[' + context + ']', error);
  } finally {
    _logErrorTiefe--;
  }
  console.error('[' + context + ']', error);
}

// Nach window legen, damit die anderen Module es benutzen koennen.
//
// Wichtig: Die Dateien teilen sich den globalen Scope. logError
// wird von fast ueberall benutzt - wenn es hier versteckt bliebe,
// muessten alle Module es ueber den Zustand holen. So ist es
// ueberall verfuegbar, ohne dass etwas umgeschrieben werden muss.
if (typeof window !== 'undefined') {
  window.logError = logError;}

// Globale Fehlerbehandlung im Renderer.
//
// Wichtig: Vorher gab es hier keinen Handler. Ein Fehler in einem
// Promise ohne catch landete nur beim Hauptprozess - und dort ohne
// Stack. Im Protokoll stand dann nur noch "Cannot read
// properties of undefined (reading 'trim')" ohne Hinweis, in
// welcher Datei es passiert ist.
//
// Mit diesem Handler steht der Stack im Protokoll.
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('unhandledrejection', (e) => {
    const grund = e && e.reason;
    logError('renderer.rejection', grund && grund.stack ? grund : new Error(String(grund)));
  });
  window.addEventListener('error', (e) => {
    logError('renderer.error', e && e.error ? e.error : new Error(String(e && e.message)));
  });
}

// Nach window legen, damit die anderen Module die Funktionen finden.
//
// Wichtig: Die Dateien teilen sich den globalen Scope. Ohne das
// waeren die Funktionen nach der Aufteilung unerreichbar.
if (typeof window !== 'undefined') {
  /* __exportiert */
  window.logError = logError;
}
