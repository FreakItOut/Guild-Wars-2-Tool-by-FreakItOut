// ============================================================
// Automatischer Neustart nach einem GW2-Absturz (reine Logik)
// ============================================================
// Nach einem Absturz wird das Konto - wenn crashRestart aktiv ist -
// mit Backoff neu gestartet: 10 s, dann 30 s, maximal 2 Versuche.
// Diese Datei kennt kein Electron und laesst sich mit einem eigenen
// Timer (Tests) benutzen.
const BACKOFF_MS = [10000, 30000];
const MAX_VERSUCHE = 2;

// Naechsten Versuch bestimmen. "versuche" ist die Zahl der bereits
// geplanten/gestarteten Versuche in dieser Absturzreihe.
function backoffFuer(versuche) {
  const bisher = Math.max(0, Math.trunc(Number(versuche) || 0));
  if (bisher >= MAX_VERSUCHE) return null;
  return {
    versuch: bisher + 1,
    warteMs: BACKOFF_MS[bisher],
    max: MAX_VERSUCHE,
  };
}

function hinweisText(versuch, warteMs) {
  const s = Math.max(0, Math.round(Number(warteMs || 0) / 1000));
  return 'Neustart in ' + s + ' s, Versuch ' + Number(versuch || 0) + '/' + MAX_VERSUCHE;
}

// Planer mit Zustand je Konto. Die Timer werden unref()'t, damit sie
// den Prozess nicht am Beenden hindern.
function erstelleNeustartPlaner(opts) {
  const o = opts || {};
  const versuche = new Map();
  const timer = new Map();
  const setT = typeof o.setTimeout === 'function' ? o.setTimeout : setTimeout;
  const clearT = typeof o.clearTimeout === 'function' ? o.clearTimeout : clearTimeout;
  let geschlossen = false;

  function abbrechen(accountId) {
    const t = timer.get(accountId);
    if (!t) return false;
    try { clearT(t); } catch (e) { /* egal */ }
    timer.delete(accountId);
    return true;
  }

  function alleAbbrechen() {
    for (const id of Array.from(timer.keys())) abbrechen(id);
  }

  return {
    stand(accountId) { return versuche.get(accountId) || 0; },
    istGeplant(accountId) { return timer.has(accountId); },

    plane(accountId, optionen) {
      if (geschlossen) return null;
      const opt = optionen || {};
      const bisher = versuche.get(accountId) || 0;
      const plan = backoffFuer(bisher);
      if (!plan) return null;
      abbrechen(accountId);
      versuche.set(accountId, plan.versuch);
      const warteMs = opt.warteMs !== undefined ? Math.max(0, Number(opt.warteMs) || 0) : plan.warteMs;
      const t = setT(() => {
        timer.delete(accountId);
        if (geschlossen) return;
        try {
          const fn = typeof opt.onNeustart === 'function' ? opt.onNeustart : o.onNeustart;
          if (typeof fn === 'function') fn(accountId, plan.versuch, plan);
        } catch (e) {
          if (typeof o.onFehler === 'function') { try { o.onFehler(e); } catch (e2) { /* egal */ } }
        }
      }, warteMs);
      if (t && typeof t.unref === 'function') t.unref();
      timer.set(accountId, t);
      return { ...plan, warteMs };
    },

    zuruecksetzen(accountId) {
      abbrechen(accountId);
      versuche.delete(accountId);
    },

    zuruecksetzenAlle() {
      alleAbbrechen();
      versuche.clear();
    },

    abbrechen,
    alleAbbrechen,

    beenden() {
      geschlossen = true;
      alleAbbrechen();
    },
  };
}

module.exports = {
  BACKOFF_MS,
  MAX_VERSUCHE,
  backoffFuer,
  hinweisText,
  erstelleNeustartPlaner,
};
