// ============================================================
// Gemeinsamer Zustand der Start-Logik
// ============================================================
// Vorher stand alles in einer einzigen Funktion (registerLaunch,
// 1.274 Zeilen). Die Bereiche waren stark verzahnt - "Beenden
// auswerten" rief den "Login-Retry" aus dem Start-Bereich, beide
// teilten sich die Retry-Timer.
//
// Deshalb gibt es jetzt diesen Zustand. Er haelt das, was mehrere
// Bereiche brauchen:
//
//   ctx          - die Hilfsfunktionen aus dem Hauptprozess
//   retryTimer   - die laufenden Login-Retrys (Konto-ID -> Timer)
//   startKonto   - der Startweg (wird vom Retry und vom Wechsel
//                  gebraucht)
//
// Wichtig: Der Zustand ist ein einfaches Objekt. Die Module
// bekommen es beim Registrieren uebergeben und arbeiten damit.
// So bleibt die Kopplung sichtbar - und ein Modul laesst sich
// einzeln testen.

// Der Zustand wird beim Registrieren aufgebaut.
function erzeugeZustand(ctx) {
  return {
    ctx: ctx || {},

    // Die laufenden Login-Retrys: Konto-ID -> Timer.
    //
    // Wichtig: der Timer wird gemerkt, damit er beim Beenden des
    // Kontos abgebrochen werden kann. Vorher startete GW2 10
    // Sekunden spaeter auch dann wieder, wenn der Nutzer es in der
    // Zwischenzeit gestoppt hatte - oder wenn die App geschlossen
    // wurde.
    retryTimer: new Map(),

    // Der Startweg. Wird vom Login-Retry und vom Konto-Wechsel
    // gebraucht.
    //
    // Wichtig: Das wird von start.js gesetzt. Ohne diesen Weg gibt
    // es keinen Retry.
    startKonto: null,
  };
}

// Den Retry-Timer eines Kontos abbrechen.
//
// Wichtig: Ohne das startete GW2 nach dem Stoppen des Kontos noch
// einmal.
function retryAbbrechen(zustand, accountId) {
  const timer = zustand.retryTimer.get(accountId);
  if (!timer) return;
  try { clearTimeout(timer); } catch (e) { /* egal */ }
  zustand.retryTimer.delete(accountId);
}

// Alle Retry-Timer abbrechen (z. B. beim Beenden der App).
function alleRetriesAbbrechen(zustand) {
  for (const timer of zustand.retryTimer.values()) {
    try { clearTimeout(timer); } catch (e) { /* egal */ }
  }
  zustand.retryTimer.clear();
}

module.exports = { erzeugeZustand, retryAbbrechen, alleRetriesAbbrechen };
