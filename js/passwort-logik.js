// ============================================================
// Passwort-Dialog: reine Pruef- und Fehlerlogik
// ============================================================
// Die Logik ist ohne DOM gehalten, damit sie testbar bleibt.
// Der Dialog selbst steht in js/core/modals.js.

// Uebersetzungs-Schluessel zu einem Fehlercode aus dem Hauptprozess.
function passwortFehlerSchluessel(fehler) {
  const code = String(fehler || '').toLowerCase();
  if (code === 'passwort-kurz') return 'pass.tooShort';
  if (code === 'falsch' || code === 'passwort_falsch') return 'pass.wrong';
  if (code === 'kein-safestorage') return 'pass.noSafeStorage';
  if (code === 'gesperrt') return 'pass.gesperrt';
  if (code === 'vault-fehler') return 'pass.vaultError';
  if (code === 'format' || code === 'datei-format') return 'pass.badFormat';
  if (code === 'nicht-eingerichtet') return 'pass.notConfigured';
  return '';
}

// Die Eingaben vor dem Absenden pruefen.
// modus: 'eins' | 'zwei' | 'aendern'
function passwortEingabenPruefen(eingaben) {
  const e = eingaben && typeof eingaben === 'object' ? eingaben : {};
  const modus = (e.modus === 'zwei' || e.modus === 'aendern') ? e.modus : 'eins';
  const alt = String(e.alt || '');
  const passwort = String(e.passwort || '');
  const wiederholung = String(e.wiederholung || '');
  if (modus === 'aendern' && !alt) {
    return { ok: false, feld: 'alt', key: 'pass.missing' };
  }
  if (!passwort) {
    return { ok: false, feld: 'passwort', key: 'pass.missing' };
  }
  if ((modus === 'zwei' || modus === 'aendern') && wiederholung !== passwort) {
    return { ok: false, feld: 'wiederholung', key: 'pass.mismatch' };
  }
  if (modus === 'aendern' && alt === passwort) {
    return { ok: false, feld: 'passwort', key: 'pass.same' };
  }
  return { ok: true, feld: '', key: '' };
}

// Passwort-Dialog: sichtbare Felder je Modus.
function passwortDialogFelder(modus) {
  const m = (modus === 'zwei' || modus === 'aendern') ? modus : 'eins';
  return {
    alt: m === 'aendern',
    passwort: true,
    wiederholung: m === 'zwei' || m === 'aendern',
  };
}

if (typeof window !== 'undefined') {
  /* __exportiert */
  window.passwortFehlerSchluessel = passwortFehlerSchluessel;
  window.passwortEingabenPruefen = passwortEingabenPruefen;
  window.passwortDialogFelder = passwortDialogFelder;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { passwortFehlerSchluessel, passwortEingabenPruefen, passwortDialogFelder };
}
