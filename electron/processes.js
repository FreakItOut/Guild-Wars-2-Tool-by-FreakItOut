// ============================================================
// GW2-Prozesse
// ============================================================
// Frueher wurde ueber "tasklist" geprueft, ob GW2 laeuft. Das war
// ein synchroner Kindprozess-Aufruf im Hauptprozess und blockierte
// die Oberflaeche fuer mehrere hundert Millisekunden - und es war
// nicht moeglich, mehrere Instanzen auseinanderzuhalten.
//
// Jetzt werden die PIDs der vom Tool gestarteten Instanzen
// verfolgt. Die Pruefung selbst kostet keinen Prozessstart.
const { execFile } = require('child_process');

/** Bekannte GW2-Prozesse: pid -> { accountId, seit } */
const bekannte = new Map();

// Die Namen, unter denen GW2 laeuft. Der 32-Bit-Client heisst
// "Gw2.exe", der 64-Bit "Gw2-64.exe".
const GW2_NAMEN = ['gw2-64.exe', 'gw2.exe'];

// Die GW2-Prozesse per PowerShell suchen.
//
// Wichtig: der Rueckfall fuer tasklist. Ein Fehler bei tasklist
// (Virenscan blockiert die Datei, reduzierte Umgebung ohne PATH,
// Timeout bei belastetem System) blockierte sonst JEDEN Start - auch
// dann, wenn gar kein GW2 laeuft. Nach einem Virenscan-Update startete
// das Tool so ueber Tage gar nicht mehr.
//
// Wichtig: die Liste wird GENAUSO gefiltert wie beim tasklist-Weg
// (siehe GW2_NAMEN). Vorher stand hier ein Wildcard-Muster ("Gw2*") -
// das passte auch auf "Gw2Blish.exe" oder eine selbst benannte Datei.
// Ein solcher Fremdprozess wurde als "GW2 laeuft" gemeldet und
// blockierte den Start.
function gw2PidsPerPowerShell() {
  return new Promise((resolve) => {
    // Die Namen als Liste - das ist dieselbe Liste wie beim tasklist.
    const muster = GW2_NAMEN.map(n => "'" + n.replace(/'/g, "''") + "'").join(',');
    const ps = "$n = @(" + muster + "); "
      + "Get-Process -ErrorAction SilentlyContinue | "
      + "Where-Object { $n -contains ($_.ProcessName + '.exe').ToLower() } | "
      + "ForEach-Object { $_.Id }";
    try {
      execFile('powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', ps],
        { encoding: 'utf8', windowsHide: true, timeout: 12000, maxBuffer: 1024 * 1024 },
        (err, stdout) => {
          if (err) { resolve({ pids: [], ok: false }); return; }
          const pids = [];
          for (const zeile of String(stdout || '').split(/\r?\n/)) {
            const n = Number(String(zeile).trim());
            if (n > 0) pids.push(n);
          }
          resolve({ pids, ok: true });
        });
    } catch (e) {
      resolve({ pids: [], ok: false });
    }
  });
}

// Alle GW2-Prozesse des Systems ermitteln.
//
// Wichtig: ein Fehler ist NICHT das Gleiche wie "keine gefunden".
// Ein Fehler (tasklist blockiert, Timeout, Antivirus) darf nicht so
// aussehen, als laeufe kein GW2 - sonst startet eine zweite Instanz
// und ueberschreibt die Local.dat der ersten.
function gw2Status() {
  return new Promise((resolve) => {
    // tasklist ohne Sprachabhaengigkeit: /FO CSV liefert nur die PIDs
    // Ohne Bildfilter wird die Liste selbst gefiltert - so werden
    // beide Client-Namen gefunden.
    execFile('tasklist', ['/FO', 'CSV', '/NH'],
      { encoding: 'utf8', windowsHide: true, timeout: 5000, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout) => {
        if (err) {
          // Rueckfall: PowerShell. Der ist langsamer, aber er haengt
          // nicht an einer blockierten tasklist.exe. Vorher blockierte
          // jeder Fehler jeden Start - auch dann, wenn gar kein GW2
          // lief. Nach einem Virenscan-Update startete das Tool so
          // ueber Tage gar nicht mehr.
          //
          // Wichtig: der Rueckfall MELDET Erfolg, auch wenn er keine
          // GW2-Prozesse findet. Vorher wurde der Fehler von tasklist
          // weitergereicht, obwohl PowerShell tadellos gearbeitet
          // hatte - das Tool verweigerte dann jeden Start, solange
          // tasklist kaputt war. Genau das ist der Fehler, den der
          // Kommentar oben beschreibt - er war nur verschoben.
          gw2PidsPerPowerShell().then(r => {
            if (!r.ok) {
              // Auch der Rueckfall ist gescheitert - dann ist es
              // wirklich ungewiss.
              resolve({ pids: [], fehler: err.message || String(err) });
              return;
            }
            resolve({ pids: r.pids, fehler: '' });
          });
          return;
        }
        const pids = [];
        for (const zeile of String(stdout).split(/\r?\n/)) {
          // Format: "Gw2-64.exe","1234","Konsolen","1","1.234 K"
          const treffer = zeile.match(/^"([^"]*)","(\d+)"/);
          if (!treffer) continue;
          const name = treffer[1].toLowerCase();
          if (!GW2_NAMEN.includes(name)) continue;
          pids.push(Number(treffer[2]));
        }
        resolve({ pids, fehler: '' });
      });
  });
}

// Ist der Prozess noch am Leben? Kostet keinen Prozessstart.
function lebt(pid) {
  const n = Number(pid) || 0;
  if (!n) return false;
  try {
    // Signal 0 fragt nur den Status ab, es wird nichts gesendet.
    process.kill(n, 0);
    return true;
  } catch (e) {
    // EPERM heisst: existiert, aber kein Zugriff
    return e && e.code === 'EPERM';
  }
}

// Eine vom Tool gestartete Instanz registrieren.
function registriere(accountId, pid) {
  const n = Number(pid) || 0;
  if (!n) return;
  bekannte.set(n, { accountId: accountId, seit: Date.now() });
}

// Eine Instanz wieder aus der Liste nehmen.
function abmelde(pid) {
  const n = Number(pid) || 0;
  if (!n) return;
  bekannte.delete(n);
  // Wichtig: den Admin-Cache mit loeschen. Windows vergibt PIDs wieder;
  // ein alter Eintrag wuerde sonst auf einen fremden Prozess zeigen.
  try { _adminCache.delete(n); } catch (e) { /* egal */ }
}

// Alle noch lebenden, bekannten Instanzen.
function lebendeInstanzen() {
  const liste = [];
  for (const [pid, info] of bekannte) {
    if (lebt(pid)) liste.push({ pid: pid, accountId: info.accountId, seit: info.seit });
    else bekannte.delete(pid);
  }
  return liste;
}

// Laufen gerade GW2-Instanzen? Ohne Prozessstart, solange das Tool
// die Instanzen selbst gestartet hat.
function laeuft() {
  return lebendeInstanzen().length > 0;
}

// Die zuletzt gespeicherte PID eines Kontos - ungeprueft.
//
// Nur zum Nachsehen gedacht (Anzeige). Zum Beenden wird sie nicht
// verwendet, weil sie zu einem fremden Prozess gehoeren kann.
function gespeichertePid(accountId, config) {
  try {
    const acc = ((config && config.accounts) || []).find(a => a.id === accountId);
    return acc && acc.lastPid ? Number(acc.lastPid) : 0;
  } catch (e) {
    return 0;
  }
}

// Ist diese PID wirklich ein GW2-Prozess?
//
// Das ist die Gegenprobe zu den recycled PIDs: nur wenn der
// Prozessname passt, darf er beendet werden.
//
// "unsicherAlsJa" ist fuer die Anzeige gedacht: Konnte nicht
// geprueft werden (tasklist blockiert), gilt der lebende Prozess als
// GW2. Zum Beenden wird streng geprueft - dort darf kein fremder
// Prozess getroffen werden.
async function istGw2Pid(pid, unsicherAlsJa) {
  const n = Number(pid) || 0;
  if (!n) return false;
  if (!lebt(n)) return false;
  const s = await gw2Status();
  if (s.fehler) return !!unsicherAlsJa;
  return s.pids.indexOf(n) >= 0;
}

// Fallback: laeuft GW2, auch wenn das Tool die Instanz nicht kennt
// (etwa weil GW2 von Hand gestartet wurde)?
//
// Wichtig: "unsicher" heisst, die Pruefung ist fehlgeschlagen. Dann
// darf der Aufrufer NICHT einfach davon ausgehen, dass kein GW2
// laeuft - sonst wuerde eine zweite Instanz starten und die Local.dat
// der ersten ueberschreiben.
async function laeuftFremd() {
  if (laeuft()) return { laeuft: true, unsicher: false, fehler: '' };
  const s = await gw2Status();
  if (s.fehler) return { laeuft: false, unsicher: true, fehler: s.fehler };
  return { laeuft: s.pids.length > 0, unsicher: false, fehler: '' };
}

// Ist Steam am Laufen?
function istSteamLaufend() {
  return new Promise((resolve) => {
    const ps = "Get-Process -Name 'steam' -ErrorAction SilentlyContinue | Select-Object -First 1";
    const { execFile } = require('child_process');
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps],
      { encoding: 'utf8', windowsHide: true, timeout: 5000 },
      (err, stdout) => {
        if (err) { resolve(false); return; }
        resolve(String(stdout || '').trim().length > 0);
      });
  });
}

// Laeuft ein Prozess als Administrator? (per PID)
//
// Wichtig: das Ergebnis wird pro PID kurz zwischengespeichert. Der
// Aufruf startet PowerShell und kompiliert C# (Add-Type) - das kostet
// rund eine Sekunde. Beim Start wird er zweimal gebraucht (Blish und
// Anzeige), und ein zweiter Start desselben Kontos soll nicht wieder
// warten.
const _adminCache = new Map();
const ADMIN_CACHE_MS = 120000;

function istProzessAdmin(pid) {
  return new Promise((resolve) => {
    const n = Number(pid) || 0;
    if (!n) { resolve(false); return; }
    const jetzt = Date.now();
    const bekannt = _adminCache.get(n);
    if (bekannt && (jetzt - bekannt.seit) < ADMIN_CACHE_MS) { resolve(bekannt.wert); return; }
    const ps = "$ProgressPreference = 'SilentlyContinue'; $pid2 = " + n + "; $code = @'\nusing System;\nusing System.Runtime.InteropServices;\npublic class ElevationCheck3 {\n    [DllImport(\"kernel32.dll\", SetLastError = true)]\n    public static extern IntPtr OpenProcess(uint dwDesiredAccess, bool bInheritHandle, int dwProcessId);\n    [DllImport(\"advapi32.dll\", SetLastError = true)]\n    public static extern bool OpenProcessToken(IntPtr ProcessHandle, uint DesiredAccess, out IntPtr TokenHandle);\n    [DllImport(\"advapi32.dll\", SetLastError = true)]\n    public static extern bool GetTokenInformation(IntPtr TokenHandle, int TokenInformationClass, IntPtr TokenInformation, uint TokenInformationLength, out uint ReturnLength);\n    public static bool IsElevated(int processId) {\n        IntPtr procHandle = OpenProcess(0x0400, false, processId);\n        if (procHandle == IntPtr.Zero) {\n            return (Marshal.GetLastWin32Error() == 5);\n        }\n        IntPtr tokenHandle;\n        if (!OpenProcessToken(procHandle, 0x0008, out tokenHandle)) return false;\n        uint size = 4;\n        IntPtr info = Marshal.AllocHGlobal((int)size);\n        uint returnLength;\n        bool result = GetTokenInformation(tokenHandle, 20, info, size, out returnLength);\n        if (result) {\n            int elevated = Marshal.ReadInt32(info);\n            Marshal.FreeHGlobal(info);\n            return elevated != 0;\n        }\n        Marshal.FreeHGlobal(info);\n        return false;\n    }\n}\n'@; Add-Type -TypeDefinition $code; $elevated = [ElevationCheck3]::IsElevated($pid2); if ($elevated) { Write-Output 'admin' } else { Write-Output 'user' }";
    const buf = Buffer.from(ps, 'utf16le');
    const encoded = buf.toString('base64');
    const { execFile } = require('child_process');
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
      { encoding: 'utf8', windowsHide: true, timeout: 10000 },
      (err, stdout) => {
        if (err) { resolve(false); return; }
        const wert = String(stdout || '').trim() === 'admin';
        _adminCache.set(n, { wert, seit: Date.now() });
        resolve(wert);
      });
  });
}

module.exports = {
  lebt, registriere, abmelde, laeuft, laeuftFremd,
  gw2Status, istGw2Pid, gespeichertePid, istSteamLaufend, istProzessAdmin,
};
