// ============================================================
// GW2-Update erkennen
// ============================================================
// Nach einem Client-Update kann die eingemessene Anmelde-Position
// nicht mehr passen ("Anmeldung klappt nicht"). Die Aenderungszeit der
// EXE ist der billigste Hinweis darauf - ohne Netzwerk, ohne Version.
const fs = require('fs');

// true, wenn die EXE seit dem letzten Merken neu ist.
//
// "merken" bekommt den neuen Wert und schreibt ihn in die Config.
// Die Toleranz von einer Minute verhindert Fehlalarme durch das
// Kopieren/Entpacken beim ersten Start.
function pruefeUpdate(exe, alterWert, merken) {
  try {
    const jetzt = fs.statSync(exe).mtimeMs;
    const alt = Number(alterWert) || 0;
    if (jetzt !== alt && typeof merken === 'function') merken(jetzt);
    return !!(alt && jetzt > alt + 60000);
  } catch (e) {
    return false;
  }
}

module.exports = { pruefeUpdate };
