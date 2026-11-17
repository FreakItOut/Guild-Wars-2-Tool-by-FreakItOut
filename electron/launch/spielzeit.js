// ============================================================
// Spielzeit buchen
// ============================================================
// Die Spielzeit wird gebucht, wenn ein Konto beendet wird. Sie
// landet im Konto (Gesamtzeit) und in der Historie (fuer die
// Heatmap).
const { loadConfig, saveConfig } = require('../config');
const { tMain } = require('../i18n');

/**
 * Die Spielzeit-Funktion registrieren.
 *
 * @param {object} zustand der gemeinsame Zustand (siehe zustand.js)
 * @returns {object} die Funktionen fuer die anderen Module
 */
function registriere(zustand) {
  const ctx = zustand.ctx;
  const { logToRenderer } = ctx;

  // Spielzeit buchen.
  //
  // Abgerundet, nicht gerundet: Math.round() machte aus 40 Sekunden eine
  // volle Minute. Bei kurzen Starts (Einrichtung, Login-Retry, Absturz)
  // ergab das im Protokoll staendig "Spielzeit: 1 Min." fuer Sitzungen, die
  // keine halbe Minute gedauert hatten.
  //
  // Unter einer Minute wird gar nichts gebucht, aber protokolliert - sonst
  // entsteht der Eindruck, die Zeit waere verschwunden.
  function recordPlaytime(accountId, startedAt) {
    if (!startedAt) return;
    const dauerMs = Math.max(0, Date.now() - startedAt);
    const minuten = Math.floor(dauerMs / 60000);
    const sekunden = Math.floor((dauerMs % 60000) / 1000);
    try {
      const cfg = loadConfig();
      const acc = (cfg.accounts || []).find(a => a.id === accountId);
      if (!acc) return;
      if (minuten < 1) {
        logToRenderer(accountId,
          `Sitzung nach ${sekunden} s beendet - unter einer Minute, nicht auf die Spielzeit angerechnet.`);
        return;
      }
      acc.playMinutes = (Number(acc.playMinutes) || 0) + minuten;
      // Lokales Datum verwenden, nicht UTC: eine Sitzung ueber Mitternacht
      // (MEZ) soll im Heatmap am richtigen Tag landen.
      const jetzt = new Date();
      const heute = [jetzt.getFullYear(),
        String(jetzt.getMonth() + 1).padStart(2, '0'),
        String(jetzt.getDate()).padStart(2, '0')].join('-');
      if (!acc.playHistory || typeof acc.playHistory !== 'object') acc.playHistory = {};
      acc.playHistory[heute] = (Number(acc.playHistory[heute]) || 0) + minuten;
      // Die Historie begrenzen.
      //
      // Sie waechst sonst mit jedem Tag weiter. Die config.json wird
      // bei jedem Lesen und Schreiben komplett gelesen und geschrieben
      // - nach ein paar Jahren waere das eine Datei im Megabytebereich
      // und jeder Vorgang spuerbar langsamer.
      //
      // Zwei Jahre sind mehr als genug: die Heatmap zeigt hoechstens
      // 90 Tage, und fuer den Vergleich ueber Jahre hinweg reicht das.
      const grenze = new Date();
      grenze.setDate(grenze.getDate() - 730);
      const grenzTag = [grenze.getFullYear(),
        String(grenze.getMonth() + 1).padStart(2, '0'),
        String(grenze.getDate()).padStart(2, '0')].join('-');
      for (const tag of Object.keys(acc.playHistory)) {
        if (tag < grenzTag) delete acc.playHistory[tag];
      }
      saveConfig(cfg);
      const std = acc.playMinutes / 60;
      const stdText = std >= 1
        ? `${std.toFixed(1).replace('.', ',')} Std.`
        : `${acc.playMinutes} Min.`;
      logToRenderer(accountId, tMain('acc.playtime').replace('{min}', minuten).replace('{total}', stdText));
    } catch (e) {
      // Wichtig: der Fehler darf nicht verschluckt werden. Ist die
      // Config einmal gesperrt (Virenscan, Netzwerklaufwerk), geht
      // die Spielzeit sonst ohne jede Meldung verloren - die Heatmap
      // bleibt einfach still, und der Nutzer glaubt, GW2 haette
      // nicht gespielt.
      const text = tMain('err.playtimeSaveFailed').replace('{error}',
        e && e.message ? e.message : String(e));
      try { logToRenderer(accountId, text); } catch (e2) { /* egal */ }
      console.error('[launch] ' + text);
    }
  }

  // Sitzungslimit setzen: nach X Minuten freundlich beenden.
  function setzeSitzungslimit(accountId, launch, minuten) {
    const min = Number(minuten) || 0;
    if (min <= 0 || !launch) return;
    launch.limitTimer = setTimeout(() => {
      const l = zustand.ctx && zustand.ctx.launches && zustand.ctx.launches.get(accountId);
      if (!l || l !== launch || l.cancelled) return;
      logToRenderer(accountId, tMain('acc.sessionLimitReached').replace('{min}', min));
      try {
        if (typeof zustand.stoppeGw2Sanft === 'function') {
          zustand.stoppeGw2Sanft(accountId).catch(() => {});
        }
      } catch (e) { /* der Timer ist nur eine Erinnerung */ }
    }, min * 60000);
    if (typeof launch.limitTimer.unref === 'function') launch.limitTimer.unref();
  }

  // In den Zustand legen, damit die anderen Module sie nutzen koennen.
  zustand.recordPlaytime = recordPlaytime;
  zustand.setzeSitzungslimit = setzeSitzungslimit;

  return { recordPlaytime, setzeSitzungslimit };
}

module.exports = { registriere };
