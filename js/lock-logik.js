// ============================================================
// App-Sperre: reine Logik mit injizierbarem api
// ============================================================
// Die Oberflaeche (js/lock.js) benutzt diese Logik. Weil hier
// kein DOM und kein electron gebraucht wird, laesst sie sich mit
// einem nachgebauten api testen (tools/test-neu-f-lock.js).

const LOCK_TIMEOUTS = [5, 15, 30, 60, 120];
const LOCK_STANDARD_MINUTEN = 15;

function lockTimeoutNormalisieren(wert) {
  const n = Number(wert);
  return LOCK_TIMEOUTS.includes(n) ? n : LOCK_STANDARD_MINUTEN;
}

// Status aus lockStatus() bzw. Config in eine feste Form bringen.
function lockStatusNormalisieren(roh, cfg) {
  const quelle = roh && typeof roh === 'object' ? roh : null;
  const config = cfg && typeof cfg === 'object' ? cfg : null;
  let eingerichtet = false;
  if (quelle && typeof quelle.eingerichtet === 'boolean') eingerichtet = quelle.eingerichtet;
  else if (config && typeof config.lockEnabled === 'boolean') eingerichtet = config.lockEnabled;
  const timeoutQuelle = (quelle && quelle.timeoutMinuten !== undefined)
    ? quelle.timeoutMinuten
    : (config ? config.lockTimeoutMinutes : undefined);
  // Neu in 1.3: Der Hauptprozess meldet mit "entsperrt", ob der Vault
  // bereits offen ist. Fehlt das Feld (aeltere Antwort), gilt die App
  // wie bisher als entsperrt; ohne eingerichtetes Schloss immer.
  let entsperrt = true;
  if (quelle && typeof quelle.entsperrt === 'boolean') entsperrt = quelle.entsperrt;
  if (!eingerichtet) entsperrt = true;
  return {
    eingerichtet: !!eingerichtet,
    timeoutMinuten: lockTimeoutNormalisieren(timeoutQuelle),
    entsperrt: !!entsperrt,
  };
}

// Soll bei diesem Zeitpunkt gesperrt werden?
function lockSollSperren(zustand, jetzt, letzteAktivitaet) {
  if (!zustand || !zustand.eingerichtet || zustand.gesperrt) return false;
  const timeoutMs = lockTimeoutNormalisieren(zustand.timeoutMinuten) * 60000;
  const nun = Number(jetzt);
  const zuletzt = Number(letzteAktivitaet);
  if (!Number.isFinite(nun) || !Number.isFinite(zuletzt)) return false;
  return (nun - zuletzt) >= timeoutMs;
}

// Eine Sperr-Logik mit eigenem Zustand erzeugen.
// optionen: { jetzt, config, onSperren, onEntsperren, onFehler }
function erstelleLockLogik(api, optionen) {
  const opt = optionen && typeof optionen === 'object' ? optionen : {};
  const jetztFn = typeof opt.jetzt === 'function' ? opt.jetzt : () => Date.now();
  const zustand = {
    eingerichtet: false,
    timeoutMinuten: LOCK_STANDARD_MINUTEN,
    gesperrt: false,
    letzteAktivitaet: jetztFn(),
  };
  const logik = {
    zustand() { return Object.assign({}, zustand); },
    istGesperrt() { return zustand.gesperrt === true; },
    statusSetzen(status) {
      const norm = lockStatusNormalisieren(status, opt.config);
      zustand.eingerichtet = norm.eingerichtet;
      zustand.timeoutMinuten = norm.timeoutMinuten;
      if (!norm.eingerichtet) zustand.gesperrt = false;
      return Object.assign({}, norm);
    },
    async statusLaden() {
      let roh = null;
      try {
        if (api && typeof api.lockStatus === 'function') roh = await api.lockStatus();
      } catch (e) {
        if (typeof opt.onFehler === 'function') opt.onFehler(e);
      }
      const norm = lockStatusNormalisieren(roh, opt.config);
      zustand.eingerichtet = norm.eingerichtet;
      zustand.timeoutMinuten = norm.timeoutMinuten;
      if (!norm.eingerichtet) zustand.gesperrt = false;
      // App-Start mit eingerichtetem Schloss und noch gesperrtem Vault:
      // sofort sperren (inklusive Meldung an den Hauptprozess).
      if (norm.eingerichtet && norm.entsperrt === false && !zustand.gesperrt) {
        logik.sperren();
      }
      return norm;
    },
    aktivitaetMerken(zeit) {
      if (zustand.gesperrt) return;
      const t = Number(zeit);
      zustand.letzteAktivitaet = Number.isFinite(t) ? t : jetztFn();
    },
    sollSperren(zeit) {
      const nun = Number.isFinite(Number(zeit)) ? Number(zeit) : jetztFn();
      return lockSollSperren(zustand, nun, zustand.letzteAktivitaet);
    },
    sperren() {
      if (!zustand.eingerichtet || zustand.gesperrt) return false;
      zustand.gesperrt = true;
      // Zuerst/parallel den Hauptprozess sperren lassen: er unterdrueckt
      // dann Meldungen mit Kontobezug, Tray-Konten, Hotkeys und CLI.
      if (api && typeof api.lockSperren === 'function') {
        try {
          const r = api.lockSperren();
          if (r && typeof r.catch === 'function') {
            r.catch(e => { if (typeof opt.onFehler === 'function') opt.onFehler(e); });
          }
        } catch (e) {
          if (typeof opt.onFehler === 'function') opt.onFehler(e);
        }
      }
      if (typeof opt.onSperren === 'function') {
        try { opt.onSperren(); } catch (e) { if (typeof opt.onFehler === 'function') opt.onFehler(e); }
      }
      return true;
    },
    async entsperren(passwort) {
      const pw = String(passwort || '');
      if (!pw) return { ok: false, fehler: 'passwort-kurz' };
      try {
        if (!api || typeof api.lockPruefen !== 'function') {
          // Ohne eingerichtetes Schloss gibt es nichts zu pruefen.
          zustand.gesperrt = false;
          return { ok: true };
        }
        const r = await api.lockPruefen(pw);
        if (r && r.ok) {
          zustand.gesperrt = false;
          zustand.letzteAktivitaet = jetztFn();
          if (typeof opt.onEntsperren === 'function') {
            try { opt.onEntsperren(); } catch (e) { if (typeof opt.onFehler === 'function') opt.onFehler(e); }
          }
          return { ok: true };
        }
        return { ok: false, fehler: (r && r.fehler) || 'falsch' };
      } catch (e) {
        if (typeof opt.onFehler === 'function') opt.onFehler(e);
        return { ok: false, fehler: 'falsch' };
      }
    },
  };
  return logik;
}

if (typeof window !== 'undefined') {
  /* __exportiert */
  window.LOCK_TIMEOUTS = LOCK_TIMEOUTS;
  window.LOCK_STANDARD_MINUTEN = LOCK_STANDARD_MINUTEN;
  window.lockTimeoutNormalisieren = lockTimeoutNormalisieren;
  window.lockStatusNormalisieren = lockStatusNormalisieren;
  window.lockSollSperren = lockSollSperren;
  window.erstelleLockLogik = erstelleLockLogik;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    LOCK_TIMEOUTS,
    LOCK_STANDARD_MINUTEN,
    lockTimeoutNormalisieren,
    lockStatusNormalisieren,
    lockSollSperren,
    erstelleLockLogik,
  };
}
