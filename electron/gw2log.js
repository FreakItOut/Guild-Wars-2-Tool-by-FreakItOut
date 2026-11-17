// Auswertung der GW2-Logdateien
//
// ArenaNet.log (offiziell dokumentiert) wird bei jedem Absturz von GW2
// angehaengt. Wir merken uns vor dem Start die Groesse/Zeitpunkt und werten
// danach aus, ob waehrend dieser Sitzung ein neuer Absturz dazugekommen ist.

const fs = require('fs');
const path = require('path');
const os = require('os');
// Zentrales Protokoll fuer Fehler, die frueher still
// verschluckt wurden.
const log = require('./logging');


function gw2AppDataDir() {
  return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Guild Wars 2');
}

function crashLogPath() {
  return path.join(gw2AppDataDir(), 'ArenaNet.log');
}

// GFXSettings wird bei jedem Start von GW2 geschrieben und eignet sich als
// Indiz, dass die Instanz wirklich hochgefahren ist.
function gfxSettingsPath() {
  return path.join(gw2AppDataDir(), 'GFXSettings.Gw2-64.exe.xml');
}

// Zustand vor dem Start festhalten
function snapshot() {
  const snap = { crashSize: 0, crashMtime: 0, gfxMtime: 0, at: Date.now() };
  try {
    const st = fs.statSync(crashLogPath());
    snap.crashSize = st.size;
    snap.crashMtime = st.mtimeMs;
  }  catch (e) { log.trotz(e, 'gw2log.lesen'); }
  try {
    const st = fs.statSync(gfxSettingsPath());
    snap.gfxMtime = st.mtimeMs;
  }  catch (e) { log.trotz(e, 'gw2log.lesen'); }
  return snap;
}

// Wie gross darf der Log werden, den wir lesen?
//
// Die ArenaNet.log wächst unbegrenzt - GW2 haengt bei jedem Absturz
// an. Ohne diese Grenze wuerde ein riesiger Block gelesen (und der
// Speicher waere blockiert). Fuer die Absturz-Erkennung reichen die
// letzten Megabytes voellig.
const MAX_LOG_BYTES = 2 * 1024 * 1024;

// Nur den neuen Teil der Datei lesen (Performance bei 130 KB+ und haeufigen Crashes)
function readAppended(before) {
  const f = crashLogPath();
  let stat;
  try { stat = fs.statSync(f); } catch (e) { return ''; }
  let start = 0;
  if (before && stat.size > before.crashSize) start = before.crashSize;
  else if (before && stat.mtimeMs === before.crashMtime) return ''; // unveraendert
  if (start >= stat.size) return '';
  // Nur die letzten MB lesen. Die Datei kann unbegrenzt wachsen -
  // ein Block von mehreren hundert MB wuerde den Speicher des
  // Hauptprozesses blockieren.
  if (stat.size - start > MAX_LOG_BYTES) start = stat.size - MAX_LOG_BYTES;
  let fd = null;
  try {
    fd = fs.openSync(f, 'r');
    const len = stat.size - start;
    const buf = Buffer.alloc(len);
    // Lesen in Bloecken und die tatsaechlich gelesene Menge prüfen:
    // readSync kann weniger liefern als angefordert.
    let gelesen = 0;
    while (gelesen < len) {
      const n = fs.readSync(fd, buf, gelesen, len - gelesen, start + gelesen);
      if (n <= 0) break;
      gelesen += n;
    }
    return buf.subarray(0, gelesen).toString('utf8');
  } catch (e) {
    return '';
  } finally {
    // Wichtig: der Handle wird immer geschlossen. Sonst bleibt bei
    // jedem Health-Check eine Datei offen - und irgendwann sind zu
    // viele Handles belegt.
    if (fd !== null) { try { fs.closeSync(fd); }  catch (e) { log.trotz(e, 'gw2log.kuerzen'); } }
  }
}

// Die ArenaNet.log kuerzen.
//
// Wichtig: GW2 haengt bei jedem Absturz einen vollstaendigen
// Crash-Block an die Datei an (20-40 KB). Ohne Kuerzung wird sie
// ueber die Jahre mehrere hundert MB gross - auf der Systemplatte,
// also nicht auffaellig.
//
// Gleichzeitig wird sie synchron gelesen (bis 2 MB). Das blockiert
// den Hauptprozess - und solange GW2 die Datei anfasst, schlaegt
// das Lesen fehl und ein Absturz wird gar nicht erkannt.
function kuerzeLog(maxBytes = 4 * 1024 * 1024) {
  try {
    const datei = crashLogPath();
    const st = fs.statSync(datei);
    if (st.size <= maxBytes) return false;
    // Die letzten maxBytes Bytes behalten.
    const fd = fs.openSync(datei, 'r+');
    try {
      const puffer = Buffer.alloc(maxBytes);
      fs.readSync(fd, puffer, 0, maxBytes, st.size - maxBytes);
      fs.ftruncateSync(fd, 0);
      fs.writeSync(fd, puffer, 0, maxBytes, 0);
    } finally {
      try { fs.closeSync(fd); } catch (e) { /* egal */ }
    }
    return true;
  } catch (e) {
    return false;
  }
}

// Die Build-Nummer aus dem ArenaNet.log.
//
// Wichtig: GW2 nennt seine Build-Nummer nur nach einem Absturz
// im Log ("Build: 12345"). Das ist die einzige Nummer, die die
// Spiel selbst nennt - und damit die beste Anhaltsstelle, wenn
// nach einem Patch etwas nicht mehr klappt.
function leseBuild() {
  try {
    const datei = crashLogPath();
    const st = fs.statSync(datei);
    if (st.size > MAX_LOG_BYTES) {
      // Nur das Ende lesen - die Datei kann riesig sein.
      const fd = fs.openSync(datei, 'r');
      try {
        const puffer = Buffer.alloc(MAX_LOG_BYTES);
        fs.readSync(fd, puffer, 0, MAX_LOG_BYTES, st.size - MAX_LOG_BYTES);
        const treffer = puffer.toString('utf8').match(/Build:\s*(\d+)/ig);
        if (treffer && treffer.length) {
          const letzte = treffer[treffer.length - 1];
          const m = /Build:\s*(\d+)/i.exec(letzte);
          return m ? m[1] : '';
        }
        return '';
      } finally {
        try { fs.closeSync(fd); } catch (e) { /* egal */ }
      }
    }
    const inhalt = fs.readFileSync(datei, 'utf8');
    const treffer = inhalt.match(/Build:\s*(\d+)/ig);
    if (!treffer || !treffer.length) return '';
    const m = /Build:\s*(\d+)/i.exec(treffer[treffer.length - 1]);
    return m ? m[1] : '';
  } catch (e) {
    return '';
  }
}

// Absturzinfos aus einem Logabschnitt ziehen
function parseCrashes(text) {
  if (!text) return [];
  const out = [];
  const blocks = text.split('*--> Crash <--*');
  for (let i = 1; i < blocks.length; i++) {
    const b = blocks[i];
    const pick = re => { const m = re.exec(b); return m ? m[1].trim() : ''; };
    out.push({
      exception: pick(/Exception:\s*(\S+)/i),
      app: pick(/App:\s*([^\r\n]+)/i),
      pid: pick(/Pid:\s*(\d+)/i),
      build: pick(/Build:\s*(\d+)/i),
      when: pick(/When:\s*([^\r\n]+)/i),
      uptime: pick(/Uptime:\s*([^\r\n]+)/i),
      dump: pick(/DumpFile:\s*([^\r\n]+)/i)
    });
  }
  return out;
}

// Uptime-Text wie "0 days  0:01:06" in Minuten umrechnen
function uptimeToMinutes(uptime) {
  if (!uptime) return 0;
  const m = /(\d+)\s*days?\s*(\d+):(\d+):(\d+)/i.exec(uptime);
  if (!m) return 0;
  const days = Number(m[1]) || 0, h = Number(m[2]) || 0, mi = Number(m[3]) || 0, s = Number(m[4]) || 0;
  return days * 1440 + h * 60 + mi + Math.round(s / 60);
}

// Gesamtbewertung einer beendeten Sitzung
function analyze(before, exitInfo) {
  let appended = readAppended(before);

  // Nur Abstuerze zaehlen, die NACH dem Start passiert sind. ArenaNet.log
  // ist 130 KB gross und enthaelt uralte Eintraege. Kam die Dateigroesse
  // beim Start nicht mit (Datei gesperrt o.ae.), wird sie vollstaendig
  // gelesen - und sonst jeder alte Absturz gemeldet. Im Protokoll stand so
  // ein Absturz vom 29.09. bei einem Lauf am 18.10.
  if (before && before.at) {
    const teile = String(appended || '').split('*--> Crash <--*');
    appended = teile.filter((blk, i) => {
      if (i === 0) return true;                       // Text vor dem ersten Crash
      const m = /When:\s*([^\r\n]+)/i.exec(blk);
      if (!m) return false;
      // GW2 schreibt ZWEI Zeitstempel: "2026-09-29T16:35:13Z 2026-09-29T18:35:13+02:00".
      // Date.parse() scheitert daran, deshalb nur den ersten nehmen.
      const t = Date.parse(m[1].trim().split(/\s+/)[0]);
      if (!isFinite(t)) return false;
      return t >= before.at - 60000;                  // 60s Toleranz
    }).join('*--> Crash <--*');
  }

  let crashes = parseCrashes(appended);
  const code = exitInfo && typeof exitInfo.code === 'number' ? exitInfo.code : null;
  const signal = exitInfo && exitInfo.signal ? exitInfo.signal : null;
  const pid = exitInfo && exitInfo.pid ? String(exitInfo.pid) : '';
  const elapsed = before ? Date.now() - before.at : 0;

  // Die ArenaNet.log ist eine gemeinsame Datei fuer alle Instanzen.
  // Ein Absturz gehoert nur dann zu dieser Sitzung, wenn seine PID
  // zu ihr passt. Sonst wuerde der Absturz des einen Kontos beim
  // anderen landen - und eine sauber beendete Instanz als abgestuerzt
  // gemeldet.
  //
  // Steht keine PID im Log, wird der Absturz genommen (dann gibt es
  // keinen besseren Hinweis).
  if (pid) {
    // Wichtig: ein Absturz OHNE PID wird NICHT zugeordnet.
    //
    // Die ArenaNet.log ist eine gemeinsame Datei fuer alle
    // Instanzen - ohne PID koennen wir nicht sagen, zu welcher
    // Instanz der Absturz gehoert. Vorher wurde er pauschal diesem
    // Konto zugeschlagen: ein fremder Absturz verfaelschte den
    // Status ("abgestuerzt") und die Statistik.
    const eigene = crashes.filter(c => c.pid && String(c.pid) === pid);
    crashes = eigene;
  }

  // Absturz = neuer Log-Eintrag
  const crashed = crashes.length > 0;

  // Ist GW2 ueberhaupt gestartet?
  //
  // Das GFXSettings-File wird beim Hochfahren geschrieben. Fehlt diese
  // Spur, ist GW2 gar nicht richtig hochgekommen - ein frueher Ausstieg
  // ist dann kein Anmeldefehler, sondern ein Abbruch von aussen (der
  // Nutzer hat GW2 im Task-Manager beendet).
  let gestartet = true;
  try {
    const st = fs.statSync(gfxSettingsPath());
    if (before && before.gfxMtime) gestartet = st.mtimeMs > before.gfxMtime;
  } catch (e) { /* keine Spur - dann wird es als gestartet gewertet */ }

  // Ein durch ein Signal beendeter Prozess wurde von aussen beendet
  // (Task-Manager, Taskkill) - das ist kein Anmeldefehler.
  const externBeendet = !!signal;

  // Sauber beendet: Exitcode 0 und kein neuer Crash-Eintrag
  const clean = !crashed && (code === 0 || code === null || externBeendet);

  // Early-Exit: GW2 ist kurz nach dem Start von selbst beendet worden -
  // das ist der typische Anmeldefehler (das Programm startet, der
  // Login-Screen erscheint, dann beendet sich GW2 wieder).
  //
  // Wichtig: der Exitcode 1 wird NICHT als Anmeldefehler gewertet.
  // Unter Windows liefert ein Beenden ueber den Task-Manager den
  // Code 1 - das wurde vorher als Anmeldefehler gewertet: die
  // Kartenkarte wurde rot, und mit aktiviertem Auto-Retry startete
  // das Tool GW2 von selbst neu, obwohl der Nutzer es gerade
  // bewusst beendet hatte. Ein Absturz hat ebenfalls den Code 1 -
  // der wird ueber den ArenaNet-Log erkannt (und nicht hier).
  const earlyExit = elapsed < 45000 && !crashed && !clean && gestartet
    && !externBeendet && code !== 1;

  return {
    crashed,
    clean,
    code,
    signal,
    crashes,
    exception: crashed ? crashes[crashes.length - 1].exception : '',
    crashWhen: crashed ? crashes[crashes.length - 1].when : '',
    crashUptimeMin: crashed ? uptimeToMinutes(crashes[crashes.length - 1].uptime) : 0,
    elapsedMs: elapsed,
    earlyExit,
  };
}

module.exports = {
  leseBuild,
  snapshot,
  analyze,
  kuerzeLog
};