// ============================================================
// HELFER FUER DEN START UEBER STEAM
// ============================================================
// Das ist KEIN Launch-Modul: es registriert keinen IPC-Handler und
// kennt den Zustand nicht. Es sind reine Funktionen, die ihre
// Abhaengigkeiten (Prozessliste, Uhr) als Parameter bekommen.
//
// Warum: Der Start ueber Steam hat vier Fehlerquellen, die sich ohne
// echtes Steam nicht nachstellen lassen - deshalb sind die Teile hier
// als reine Funktionen testbar.
const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');

// Liegt die Local.dat im Steam-Cloud-Ordner?
//
// Wichtig: Steam synchronisiert diesen Ordner. Existiert er, kann Steam
// das gerade kopierte Konto-Profil ueberschreiben. Das ist kein Fehler
// des Tools, aber der Nutzer muss es wissen.
function steamCloudPfad(steamExe, appId) {
  const userdata = path.join(path.dirname(steamExe || ''), 'userdata');
  try {
    for (const id of fs.readdirSync(userdata)) {
      const p = path.join(userdata, id, String(appId || '1284210'), 'remote');
      if (fs.existsSync(p)) return p;
    }
  } catch (e) { /* kein userdata-Ordner - das ist normal */ }
  return '';
}

// Wartet, bis Steam laeuft.
//
// Wichtig: feste Wartezeiten waren der Fehler. Acht Sekunden reichen
// auf einem schnellen Rechner, auf einem langsamen mit Update nicht.
// Jetzt wird gepollt und bei Zeitueberschreitung ehrlich "nein"
// gemeldet, statt blind weiterzumachen.
async function warteAufSteam(istLaufend, opts) {
  const o = opts || {};
  const maxMs = Number(o.maxMs) > 0 ? Number(o.maxMs) : 30000;
  const schrittMs = Number(o.schrittMs) > 0 ? Number(o.schrittMs) : 1000;
  const schritte = Math.max(1, Math.ceil(maxMs / schrittMs));
  for (let i = 0; i < schritte; i++) {
    try { if (await istLaufend()) return true; } catch (e) { /* weiter warten */ }
    await new Promise(r => setTimeout(r, schrittMs));
  }
  try { return !!(await istLaufend()); } catch (e) { return false; }
}

// Die neue PID aus zwei Prozesslisten bestimmen.
//
// Wichtig: vorher wurde einfach die LETZTE PID der Liste genommen.
// Laeuft schon ein zweites GW2 (anderes Konto oder von Hand gestartet),
// gehoert diese PID zu einer fremden Sitzung - das Fenster-Management,
// das Sichern des Profils und "Beenden" trafen dann den falschen
// Prozess.
function neuePid(vorher, nachher) {
  const alt = new Set((vorher || []).map(Number).filter(Boolean));
  const neu = (nachher || []).map(Number).filter(n => n && !alt.has(n));
  return neu.length ? neu[neu.length - 1] : 0;
}

// Wartet, bis GW2 nach dem Start in der Prozessliste auftaucht.
async function warteAufGw2Pid(gw2Status, vorherPids, opts) {
  const o = opts || {};
  const maxMs = Number(o.maxMs) > 0 ? Number(o.maxMs) : 90000;
  const schrittMs = Number(o.schrittMs) > 0 ? Number(o.schrittMs) : 1000;
  const schritte = Math.max(1, Math.ceil(maxMs / schrittMs));
  for (let i = 0; i < schritte; i++) {
    await new Promise(r => setTimeout(r, schrittMs));
    let status = null;
    try { status = await gw2Status(); } catch (e) { continue; }
    const pid = neuePid(vorherPids, (status && status.pids) || []);
    if (pid) return pid;
  }
  return 0;
}

// Die Prozessliste VOR dem Start holen (leer, wenn sie nicht kommt).
async function holePids(gw2Status) {
  try {
    const s = await gw2Status();
    if (s && s.fehler) return [];
    return (s && s.pids) || [];
  } catch (e) {
    return [];
  }
}

// Ein Argument fuer die Windows-Kommandozeile quoten.
//
// Wichtig: die Argumente gingen vorher ungeschuetzt durch "cmd /c
// start". Ein Argument mit Leerzeichen zerfiel in zwei, ein Argument
// mit & oder | wurde von cmd als Befehlstrenner gelesen. Die
// Argumente kommen aus der Config - auch aus einer importierten
// fremden Config.
function quoteArg(wert) {
  const s = String(wert == null ? '' : wert);
  if (s === '') return '""';
  // Unkritisch: keine Leerzeichen, keine cmd-Metazeichen, keine Quotes.
  if (!/[\s"&|<>^()]/.test(s)) return s;
  // Doppelte Quotes fuer cmd verdoppeln, dann in Quotes setzen.
  return '"' + s.replace(/"/g, '""') + '"';
}

// Die ganze Kommandozeile fuer "cmd /c start" bauen.
function steamStartBefehl(steamExe, appId, args) {
  const teile = ['cmd', '/c', 'start', '""', quoteArg(steamExe), '-applaunch', quoteArg(appId)];
  for (const a of (args || [])) teile.push(quoteArg(a));
  return teile.join(' ');
}

// Steam ueber "cmd /c start" oeffnen.
//
// Wichtig: spawn() scheitert bei "C:\Program Files (x86)\Steam\..."
// unter Windows mit EACCES (Leerzeichen + Klammern). "cmd /c start"
// funktioniert und kehrt sofort zurueck.
function oeffneSteam(befehl, onFehler) {
  try {
    exec(befehl, { windowsHide: true }, (e) => { if (e && onFehler) onFehler(e); });
  } catch (e) {
    if (onFehler) onFehler(e);
  }
}

// Ist Steam im Offline-Modus?
//
// Wichtig: dann schlaegt die GW2-Anmeldung ueber Steam fehl (9999).
// Der Zustand steht in Steam\config\config.vdf. Fehlt die Datei oder
// der Schluessel, wird NICHT gewarnt (lieber kein Fehlalarm).
function istSteamOffline(steamExe) {
  const p = path.join(path.dirname(steamExe || ''), 'config', 'config.vdf');
  try {
    const treffer = /"OfflineMode"\s+"(\d)"/i.exec(fs.readFileSync(p, 'utf8'));
    if (treffer) return treffer[1] === '1';
  } catch (e) { /* keine config.vdf - dann unbekannt */ }
  return false;
}

// Startet GW2 ueber Steam und liefert die neue GW2-PID.
//
// opts: steamExe, appId, args, istLaufend, gw2Status, meldung,
//       onFehler, textStarting/NotFound/NotRunning/Gw2, *MaxMs
//
// Wirft mit einer sprechenden Meldung, wenn Steam fehlt, nicht
// startet oder GW2 nicht erscheint. Die Texte kommen als Parameter
// herein - die Uebersetzung bleibt beim Aufrufer.
async function starteGw2UeberSteam(opts) {
  const o = opts || {};
  const meldung = typeof o.meldung === 'function' ? o.meldung : () => {};
  const onFehler = typeof o.onFehler === 'function' ? o.onFehler : () => {};
  // Wichtig: injizierbar, damit der Test kein Steam startet.
  const oeffnen = typeof o.oeffnen === 'function' ? o.oeffnen : oeffneSteam;
  const steamExe = o.steamExe || '';
  if (!steamExe) throw new Error(o.textNotFound || 'Steam not found');
  if (!(await o.istLaufend())) {
    meldung(o.textStarting || 'Starting Steam');
    oeffnen(steamStartBefehl(steamExe, '', []), onFehler);
  }
  // Offline-Modus: dann scheitert die Anmeldung sicher. Warnen, aber
  // nicht blockieren - die Erkennung ist nur ein Hinweis.
  if (typeof o.meldungOffline === 'function' && istSteamOffline(steamExe)) {
    o.meldungOffline();
  }
  const laeuft = await warteAufSteam(o.istLaufend, { maxMs: o.steamMaxMs, schrittMs: o.schrittMs });
  if (!laeuft) throw new Error(o.textNotRunning || 'Steam did not start');
  // Cloud-Daten vorhanden? Dann kann Steam die Local.dat ueberschreiben.
  if (typeof o.meldungCloud === 'function' && steamCloudPfad(steamExe, o.appId)) {
    o.meldungCloud();
  }
  // Wichtig: die Liste VOR dem GW2-Start merken (PID-Diff).
  const vorher = await holePids(o.gw2Status);
  oeffnen(steamStartBefehl(steamExe, o.appId, o.args), onFehler);
  const pid = await warteAufGw2Pid(o.gw2Status, vorher, { maxMs: o.gw2MaxMs, schrittMs: o.schrittMs });
  if (!pid) throw new Error(o.textGw2 || 'GW2 did not start');
  return { pid };
}

module.exports = {
  warteAufSteam, neuePid, warteAufGw2Pid, holePids,
  quoteArg, steamStartBefehl, oeffneSteam, starteGw2UeberSteam,
  steamCloudPfad, istSteamOffline,
};
