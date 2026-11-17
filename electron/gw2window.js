// Fensterverwaltung fuer die GW2-Instanzen
//
// Ziel: Titel setzen (Alt-Tab-Unterscheidung) und Fenster auf Monitore verteilen.
//
// Titel lesen geschieht ueber "tasklist /v" - das ist ohne fremde Abhaengigkeit
// und deutlich stabiler als Win32-Interop aus PowerShell heraus.
//
// Schreiben (SetWindowText / SetWindowPos) braucht user32. Dafuer wird ein
// kleines PowerShell-Skript benutzt, das nur Erfolg/Misserfolg zurueckgibt.
// Auf GetWindowRect wird bewusst verzichtet: das Auslesen von structs per
// [ref] aus PowerShell ist unzuverlaessig und wir brauchen es nicht.

const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
// Zentrales Protokoll fuer Fehler, die frueher still
// verschluckt wurden.
const log = require('./logging');


// Wichtig: der Dateiname enthaelt die PID des Prozesses.
//
// Vorher lag das Skript unter einem festen Namen im %TEMP%. Zwei
// Instanzen des Tools haben sich damit gegenseitig die Datei
// ueberschrieben - die aeltere Instanz fuehrte dann den Code der
// neueren aus.
const PS_FILE = path.join(os.tmpdir(), `gw2tool-winact-${process.pid}.ps1`);

const PS = `$ErrorActionPreference = 'SilentlyContinue'
# DPI-faehig machen.
#
# Wichtig: Windows PowerShell ist DPI-UNAWARE. SetWindowPos erwartet
# aber physische Pixel, ein unwares Powershell rechnet sie nochmal um.
# Auf einem 150-%-Monitor wuerde das GW2-Fenster 1,5-mal zu gross
# platziert und ueber den Bildschirm hinausreichen.
try {
  Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class GW2Dpi {
  [DllImport("shcore.dll")] public static extern int SetProcessDpiAwareness(int a);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
}
"@
  # Wichtig: SetProcessDpiAwareness WIRFT NICHT - es gibt einen HRESULT
  # zurueck. Ein Fehler (z.B. E_ACCESSDENIED) landete deshalb im
  # Ausgabe-Null, der Rueckfall wurde nie ausgefuehrt. Auf einem
  # 150-%-Monitor lag das Fenster dann 1/1,5 daneben.
  $dpiOk = $false
  try {
    $hr = [GW2Dpi]::SetProcessDpiAwareness(2)
    if ($hr -eq 0) { $dpiOk = $true }
  } catch {}
  if (-not $dpiOk) {
    try { if ([GW2Dpi]::SetProcessDPIAware()) { $dpiOk = $true } } catch {}
  }
} catch {}
Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class GW {
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc cb, IntPtr p);
  public delegate bool EnumWindowsProc(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern bool SetWindowTextW(IntPtr h, string t);
  [DllImport("user32.dll", SetLastError=true)] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int ht, uint flags);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
}
"@
$target = [int]$env:GW2_PID
$script:hit = [IntPtr]::Zero
$cb = [GW+EnumWindowsProc]{
  param($hw, $pw)
  $wp = 0
  [GW]::GetWindowThreadProcessId($hw, [ref]$wp) | Out-Null
  if ($wp -eq $target -and [GW]::IsWindowVisible($hw)) {
    $sb0 = New-Object System.Text.StringBuilder 512
    $n = [GW]::GetWindowTextW($hw, $sb0, 512)
    if ($n -gt 0) { $script:hit = $hw; return $false }
  }
  return $true
}
[GW]::EnumWindows($cb, [IntPtr]::Zero) | Out-Null

$ok = $false
$finalTitle = ''
if ($script:hit -ne [IntPtr]::Zero) {
  $ok = $true
  # Nur pruefen, ob ein Fenster da ist - nichts veraendern.
  if ($env:GW2_PROBE -eq '1') {
    $sbP = New-Object System.Text.StringBuilder 512
    [void][GW]::GetWindowTextW($script:hit, $sbP, 512)
    $finalTitle = $sbP.ToString()
    Write-Output ("RESULT=" + $ok)
    Write-Output ("TITLE=" + $finalTitle)
    exit 0
  }
  $mode = $env:GW2_MODE
  if ($mode) {
    # Reihenfolge ist wichtig: erst die Groesse setzen, dann
    # maximieren. Umgekehrt hebt SetWindowPos die Maximierung wieder
    # auf, weil dem Fenster eine feste Groesse gegeben wird.
    #
    # Wichtig: 0x0010 (SWP_NOACTIVATE) und 0x0004 (SWP_NOZORDER)
    # muessen gesetzt sein. Ohne sie holt SetWindowPos das GW2-Fenster
    # in den Vordergrund und setzt es ueber die anderen Fenster - der
    # Nutzer verliert mitten in der Arbeit den Fokus, jedes Mal wenn
    # ein Konto startet.
    [void][GW]::ShowWindow($script:hit, 9)
    [void][GW]::SetWindowPos($script:hit, [IntPtr]::Zero, [int]$env:GW2_X, [int]$env:GW2_Y, [int]$env:GW2_W, [int]$env:GW2_H, [uint32]0x0054)
    if ($mode -eq 'max') { [void][GW]::ShowWindow($script:hit, 3) }
  }
  if ($env:GW2_ACTIVATE -eq '1') {
    # Wichtig: das Fenster in den Vordergrund holen.
    #
    # ShowWindowAsync mit 9 (SW_RESTORE) holt es aus dem
    # minimierten Zustand. SetForegroundWindow setzt den Fokus.
    # Ohne das stand der Hinweis "GW2 nicht im Vordergrund" - der
    # Nutzer musste selbst klicken, bevor der Testklick klappte.
    [void][GW]::ShowWindowAsync($script:hit, 9)
    [void][GW]::SetForegroundWindow($script:hit)
  }
  if ($env:GW2_TITLE) { [void][GW]::SetWindowTextW($script:hit, $env:GW2_TITLE) }
  # Titel direkt nach dem Setzen auslesen - tasklist liefert nach
  # Fensterbewegungen nicht immer verlaesslich einen Titel.
  $sbR = New-Object System.Text.StringBuilder 512
  [void][GW]::GetWindowTextW($script:hit, $sbR, 512)
  $finalTitle = $sbR.ToString()
}
Write-Output ("RESULT=" + $ok)
Write-Output ("TITLE=" + $finalTitle)
`;

function ensureScript() {
  try {
    const cur = fs.existsSync(PS_FILE) ? fs.readFileSync(PS_FILE, 'utf8') : null;
    if (cur !== PS) {
      // Wichtig: erst in eine Datei daneben schreiben und dann
      // umbenennen. Ein direktes Schreiben wuerde eine halb fertige
      // Datei hinterlassen, wenn der Vorgang unterbrochen wird - und
      // PowerShell meldet dann einen Parserfehler statt des echten
      // Grundes.
      const tmp = PS_FILE + '.tmp';
      // Wichtig: mit BOM. Windows PowerShell 5.1 liest eine .ps1-Datei
  // ohne BOM als ANSI (System-Codepage), nicht als UTF-8. Die
  // Skripte sind heute reines ASCII - aber die erste deutsche
  // Fehlermeldung mit Umlaut wuerde sie zerstoeren: der Anmelde-
  // klick und das Fenster-Placement bruechen dann nur auf Teilen
  // der Rechner.
  fs.writeFileSync(tmp, '\uFEFF' + PS, 'utf8');
      try { fs.renameSync(tmp, PS_FILE); }
      catch (e) { try { fs.copyFileSync(tmp, PS_FILE); fs.unlinkSync(tmp); }  catch (e2) { log.trotz(e2, 'gw2window.skript'); } }
    }
    return true;
  } catch (e) { return false; }
}

// Titel setzen und/oder Fenster verschieben
//
// probe: true heisst nur "gibt es ueberhaupt ein sichtbares Fenster dieser
// PID?". Dann wird nichts am Fenster veraendert - das wird zum Warten nach
// dem Start benutzt, weil GW2 erst 20-40s nach dem Spawn ein Fenster hat.
function act(pid, opts) {
  opts = opts || {};
  if (!ensureScript()) return Promise.resolve({ ok: false });
  const env = Object.assign({}, process.env, {
    GW2_PID: String(pid),
    GW2_TITLE: opts.title || '',
    GW2_MODE: opts.mode || '',
    GW2_PROBE: opts.probe ? '1' : '',
    GW2_ACTIVATE: opts.activate ? '1' : '',
    GW2_X: opts.x != null ? String(opts.x) : '0',
    GW2_Y: opts.y != null ? String(opts.y) : '0',
    GW2_W: opts.w != null ? String(opts.w) : '0',
    GW2_H: opts.h != null ? String(opts.h) : '0'
  });
  return new Promise(resolve => {
    execFile('powershell.exe',
      // Hinweis: kein -STA. In STA-Mode blockiert die Message-Pump bei
// umgeleiteter Ausgabe den Prozess bis zum Timeout.
['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', PS_FILE],
      { env, windowsHide: true, timeout: 20000 },
      (err, stdout) => {
        const m = /RESULT=(true|false)/i.exec(String(stdout || ''));
        const t = /TITLE=(.*)/i.exec(String(stdout || ''));
        resolve({
          ok: !!(m && m[1].toLowerCase() === 'true'),
          title: t ? t[1].trim() : ''
        });
      });
  });
}

// GW2 braucht nach dem Start kurz, bis das Fenster steht
//
// Wichtig: Electron liefert die Koordinaten in DIP-Punkten (das sind
// "logische" Pixel, unabhängig von der Skalierung). Die Windows-API
// SetWindowPos erwartet aber echte Pixel. Bei 150 % Skalierung ist
// der Unterschied gross: das GW2-Fenster wuerde nur zwei Drittel des
// Bildschirms fuellen.
//
// Deshalb wird die Skalierung mitgerechnet. Zusaetzlich wird die
// "workArea" benutzt - das ist der Bereich ohne Taskleiste. Mit
// "bounds" wuerde das Fenster unter der Taskleiste verschwinden.
function displays() {
  try {
    const { screen } = require('electron');
    // Wichtig: die Pruefung auf die Verfuegbarkeit des Bildschirm-
    // Moduls gibt es in Electron 33 nicht mehr. Die alte Pruefung darauf
    // war deshalb immer wahr - die Monitorliste war leer und das
    // Platzieren des GW2-Fensters hat nie funktioniert.
    if (!screen || typeof screen.getAllDisplays !== 'function') return [];
    const alle = screen.getAllDisplays() || [];
    if (!alle.length) return [];
    return alle.map((d, i) => {
      const skala = Number(d.scaleFactor) || 1;
      const flaeche = d.workArea || d.bounds;
      return {
        index: i,
        label: `Monitor ${i + 1}`,
        x: flaeche.x, y: flaeche.y,
        width: flaeche.width, height: flaeche.height,
        // Fuer die Anzeige bleiben die logischen Werte (DIP).
        skala,
      };
    });
  } catch (e) { return []; }
}

// Fenster auf Monitor legen. Ohne explizite Box wird der Monitor berechnet.
async function place(pid, opts) {
  opts = opts || {};
  const hasBox = opts.x != null && opts.y != null && opts.w != null && opts.h != null;
  let box;
  let skala = 1;
  if (hasBox) {
    box = { x: opts.x, y: opts.y, w: opts.w, h: opts.h, mode: opts.mode || 'full' };
  } else {
    const ds = displays();
    if (!ds.length) return { ok: false, reason: 'keine Monitore' };
    const d = ds[Math.min(Math.max(0, opts.monitor | 0), ds.length - 1)];
    skala = d.skala || 1;
    {

      box = { x: d.x, y: d.y, w: d.width, h: d.height, mode: opts.mode === 'max' ? 'max' : 'full' };
    }
  }
  // In echte Pixel umrechnen - SetWindowPos rechnet nicht mit der
  // Skalierung des Monitors.
  //
  // Wichtig: bei gemischter Skalierung (1920x1080@100 % neben
  // 2560x1440@150 %) ist der Ursprung des Nebenmonitors ein
  // Dip-Versatz im virtuellen Desktop. Ihn mit dem Faktor des
  // Zielmonitors zu multiplizieren war falsch - das Fenster landete
  // um hunderte Pixel daneben (und die Meldung "Fenster verschoben"
  // kam trotzdem). dipToScreenPoint() rechnet richtig um.
  let px;
  try {
    const { screen } = require('electron');
    if (screen && typeof screen.dipToScreenPoint === 'function') {
      const p = screen.dipToScreenPoint({ x: box.x, y: box.y });
      px = { x: Math.round(p.x), y: Math.round(p.y) };
    } else {
      px = { x: Math.round(box.x * skala), y: Math.round(box.y * skala) };
    }
  } catch (e) {
    px = { x: Math.round(box.x * skala), y: Math.round(box.y * skala) };
  }
  px.w = Math.round(box.w * skala);
  px.h = Math.round(box.h * skala);
  const r = await act(pid, { title: opts.title, mode: box.mode, x: px.x, y: px.y, w: px.w, h: px.h });
  return Object.assign({}, r, { box });
}

module.exports = { act, displays, place };