// ============================================================
// BLISH HUD STARTEN
// ============================================================
// Ausgelagert aus start.js: der Block war der groesste Einzelteil
// dort. Hier ist er testbar und start.js bleibt lesbar.
//
// Der Kern: laeuft GW2 mit Administratorrechten, muss Blish HUD
// ebenfalls erhoeht starten - sonst darf es nicht auf den GW2-Prozess
// zugreifen ("Blish HUD konnte nicht auf den Prozess zugreifen").
const { spawn, execFile } = require('child_process');
const path = require('path');

// Blish HUD erhoeht starten (UAC-Abfrage).
//
// Wichtig: Start-Process -PassThru liefert die PID. Ohne sie koennte
// das Tool Blish beim Beenden nicht sauber schliessen.
function starteBlishErhoeht(blishExe) {
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      'Start-Process -FilePath "' + blishExe + '" -Verb RunAs -PassThru | Select-Object -ExpandProperty Id'],
      { encoding: 'utf8', windowsHide: true, timeout: 10000 },
      (err, stdout) => {
        if (err) { reject(err); return; }
        const pid = Number(String(stdout || '').trim());
        if (!pid) { reject(new Error('Keine PID erhalten')); return; }
        // Pseudo-ChildProcess: dieselbe Form wie spawn(), damit der
        // Rest des Codes (blish.killed, blish.pid, blish.kill) passt.
        resolve({ pid, killed: false, kill: () => {}, on: () => {}, unref: () => {} });
      });
  });
}

// Blish HUD starten - erhoeht oder normal.
async function starteBlish(opts) {
  const o = opts || {};
  if (o.alsAdmin) {
    if (typeof o.meldungAdmin === 'function') o.meldungAdmin();
    return await starteBlishErhoeht(o.blishExe);
  }
  return spawn(o.blishExe, [], {
    cwd: path.dirname(o.blishExe),
    detached: false,
    stdio: 'ignore',
    windowsHide: false,
  });
}

// Plant den Blish-Start nach der eingestellten Verzoegerung.
//
// opts: delayMs, blishExe, gw2Pid, holeLaunch, istProzessAdmin,
//       sichereProfil, meldungProfil/Admin/Fehler/Gestartet
//
// Der Timer wird zurueckgegeben - der Aufrufer merkt ihn sich, damit
// er beim Stoppen abgebrochen werden kann.
function planeBlishStart(opts) {
  const o = opts || {};
  const ruf = (fn, arg) => { try { if (typeof fn === 'function') fn(arg); } catch (e) { /* egal */ } };
  const timer = setTimeout(async () => {
    const l = o.holeLaunch();
    if (!l || l.cancelled) return;
    try {
      // Profil sichern, bevor Blish startet: Blish schreibt seine
      // Datei beim Beenden neu - ist sie dann kaputt, gibt es keine
      // zweite Fassung mehr.
      const r = o.sichereProfil(o.blishExe);
      if (r && r.ok) ruf(o.meldungProfil);
      const bp = await starteBlish({
        blishExe: o.blishExe,
        alsAdmin: await o.istProzessAdmin(o.gw2Pid),
        meldungAdmin: o.meldungAdmin,
      });
      // Fehler-Handler: spawn() meldet nur ueber 'error'.
      bp.on('error', (e) => {
        try { l.blish = null; } catch (e2) { /* egal */ }
        ruf(o.meldungFehler, e);
      });
      bp.unref();
      l.blish = bp;
      ruf(o.meldungGestartet, bp.pid);
    } catch (e) {
      ruf(o.meldungFehler, e);
    }
  }, Math.max(0, Number(o.delayMs) || 0));
  return timer;
}

module.exports = { starteBlish, starteBlishErhoeht, planeBlishStart };
