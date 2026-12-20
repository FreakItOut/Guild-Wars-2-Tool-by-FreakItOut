// ============================================================
// Sicherungsstatus: reine Warn- und Anzeige-Logik
// ============================================================
// Der Hauptprozess liefert backupStatus() mit Anzahl, letzter
// Sicherung, Defekt-Erkennung usw. Hier wird ohne DOM entschieden,
// ob die Tagesuebersicht warnen muss. Dadurch ist die Regel testbar.

const BACKUP_WARN_STANDARD_TAGE = 14;

function backupWarnTageNormalisieren(wert) {
  if (wert === undefined || wert === null || String(wert).trim() === '') {
    return BACKUP_WARN_STANDARD_TAGE;
  }
  const n = Number(wert);
  if (!Number.isInteger(n) || n < 0 || n > 365) return BACKUP_WARN_STANDARD_TAGE;
  return n;
}

// status: Ergebnis von backupStatus(), darf fehlen/kaputt sein.
// backupWarnDays: 0 = keine Alterswarnung, 1-365 = Schwelle.
// jetztMs: optionaler Zeitpunkt fuer Tests (Standard: Date.now()).
function backupStatusBewerten(status, backupWarnDays, jetztMs) {
  if (!status || typeof status !== 'object') return null;
  const anzahl = Math.max(0, Math.floor(Number(status.anzahl) || 0));
  const warnTage = backupWarnTageNormalisieren(backupWarnDays);
  const defekt = status.defekt === true;
  const defektName = status.defektName ? String(status.defektName) : null;
  const jetzt = Number.isFinite(Number(jetztMs)) ? Number(jetztMs) : Date.now();
  let alterTage = null;
  if (status.alterTage !== undefined && status.alterTage !== null && status.alterTage !== '') {
    const a = Number(status.alterTage);
    if (Number.isFinite(a)) alterTage = Math.max(0, a);
  } else if (status.letzteMs !== undefined && status.letzteMs !== null) {
    const ms = Number(status.letzteMs);
    if (Number.isFinite(ms)) alterTage = Math.max(0, Math.floor((jetzt - ms) / 86400000));
  }
  const keine = !defekt && (anzahl === 0 || status.letzteMs === null || status.letzteMs === undefined) && alterTage === null;
  let grund = '';
  if (defekt) grund = 'defekt';
  else if (anzahl === 0 || status.letzteMs === null || status.letzteMs === undefined) grund = 'keine';
  else if (warnTage > 0 && alterTage !== null && alterTage >= warnTage) grund = 'alt';
  return {
    anzahl,
    defekt,
    defektName,
    alterTage,
    warnTage,
    keine,
    grund,
    warnung: !!grund,
  };
}

if (typeof window !== 'undefined') {
  /* __exportiert */
  window.BACKUP_WARN_STANDARD_TAGE = BACKUP_WARN_STANDARD_TAGE;
  window.backupWarnTageNormalisieren = backupWarnTageNormalisieren;
  window.backupStatusBewerten = backupStatusBewerten;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    BACKUP_WARN_STANDARD_TAGE,
    backupWarnTageNormalisieren,
    backupStatusBewerten,
  };
}
