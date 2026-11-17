const log = require('../logging');

/**
 * Das Modul registrieren.
 *
 * @param {object} ctx die gemeinsamen Werte (siehe main.js)
 * @returns {object} die Funktionen des Moduls
 */
function registriere(ctx) {
  const launches = ctx.launches;
  // ============================================================
  // Die GW2-Sitzung, das Fenster und der Absturz
  // ============================================================
  // Blish HUD sauber beenden: erst SIGTERM (damit Blish sein Profil
  // speichern kann), nach 2 Sekunden notfalls SIGKILL. Ein sofortiges
  // kill() waere ein Hard-Kill - Blish wuerde die Aenderungen verlieren.
  function beendeBlishHUD(blish) {
    if (!blish || blish.killed) return;
    // Wichtig: unter Windows kennt Node keine Signale.
    // child.kill('SIGTERM') ruft TerminateProcess auf - Blish bekommt
    // also KEINE Chance, sein Profil ("Blish HUD.xml") zu schreiben.
    // Die Einstellungen dieser Sitzung gehen verloren.
    //
    // Der sanfte Weg: taskkill ohne /F schickt WM_CLOSE an das Fenster
    // - die Anwendung kann sich sauber beenden und speichern. Erst wenn
    // das nicht hilft, wird hart gekillt.
    const pid = blish.pid;
    if (pid) {
      try {
        require('child_process').execFile('taskkill', ['/PID', String(pid)],
          { windowsHide: true, timeout: 5000 }, () => {});
      } catch (e) { /* der harte Weg bleibt als Rueckfall */ }
    } else {
      try { blish.kill('SIGTERM'); } catch (e) { return; }
    }
    const timer = setTimeout(() => {
      // Wichtig: 10 Sekunden statt 3. Blish liegt im Tray und nimmt
      // ein WM_CLOSE nicht immer an - nach 3 Sekunden wurde es hart
      // gekillt und konnte seine Einstellungen nicht mehr schreiben.
      // Die Moduleinstellungen des Blish sprangen dadurch bei jedem
      // zweiten Mal zurueck.
      try { if (!blish.killed) blish.kill('SIGKILL'); }  catch (e) { log.trotz(e, 'main.blish'); }
    }, 10000);
    // Der Timer darf den Prozess nicht am Leben halten.
    if (typeof timer.unref === 'function') timer.unref();
    try {
      blish.once('exit', () => { clearTimeout(timer); });
    }  catch (e) { /* clearTimeout wirft nie */ }
  }

  return { beendeBlishHUD };
}

module.exports = { registriere };
