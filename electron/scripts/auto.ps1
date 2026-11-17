$ErrorActionPreference = "SilentlyContinue"
$res = $env:GW2_RESULT
function Say([string]$line) { Add-Content -Path $res -Value $line -Encoding UTF8 }
Say "STEP=start"
Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class AU {
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll", SetLastError=true)] public static extern bool AttachThreadInput(uint a, uint b, bool f);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out RECT r);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, uint d, IntPtr e);
  [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vKey);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
}
public struct RECT { public int L; public int T; public int R; public int B; }
"@
Say "STEP=addtypeOK"
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Say "STEP=asmOK"

# DPI-faehig machen.
#
# Wichtig: Windows PowerShell ist DPI-UNAWARE. GetWindowRect liefert dann
# logische Pixel (96 DPI) - SetCursorPos erwartet aber physische Pixel.
# Auf einem 150-%-Monitor wuerde der Klick daneben landen. Mit der
# Awareness liefern beide Funktionen physische Pixel, und die App kann
# die echten Pixel uebergeben.
try {
  Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class DpiAware {
  [DllImport("shcore.dll")] public static extern int SetProcessDpiAwareness(int a);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
}
"@
  # Wichtig: SetProcessDpiAwareness WIRFT NICHT - es gibt einen HRESULT
  # zurueck. Ein Fehler (z.B. E_ACCESSDENIED, wenn der Prozess schon
  # DPI-bewusst ist) landete deshalb im Ausgabe-Null, der Rueckfall
  # wurde nie ausgefuehrt - und "dpiOK" wurde trotzdem gemeldet.
  # Auf einem 150-%-Monitor traf der Klick dann 1/1,5 daneben.
  $dpiOk = $false
  try {
    $hr = [DpiAware]::SetProcessDpiAwareness(2)
    if ($hr -eq 0) { $dpiOk = $true }
  } catch {}
  if (-not $dpiOk) {
    try { if ([DpiAware]::SetProcessDPIAware()) { $dpiOk = $true } } catch {}
  }
  if ($dpiOk) { Say "STEP=dpiOK" } else { Say "STEP=dpiFehler" }
} catch { Say "STEP=dpiFehler" }

$targetPid = [int]$env:GW2_PID
$action = $env:GW2_ACTION
$email = $env:GW2_EMAIL
$pass = $env:GW2_PASS
$maxWait = [double]$env:GW2_MAXWAIT
$scope = [System.Windows.Automation.TreeScope]::Descendants

# Fenster ueber das Hauptfenster-Handle der PID.
#
# GW2 braucht nach dem Start deutlich laenger, bis MainWindowHandle
# verfuegbar ist (oft 20-40s). Deshalb warten wir so lange, wie der
# Aufrufer erlaubt (GW2_MAXWAIT) und pruefen parallel ueber tasklist,
# ob der Prozess ein Fenster hat (selbst ohne Titel). Ohne Fenster
# kann der relative Klick nicht berechnet werden.
function Find-Gw2Window([int]$wanted) {
  try {
    $p = Get-Process -Id $wanted -ErrorAction SilentlyContinue
    if ($p -ne $null) {
      # Die Wartezeit kommt vom Aufrufer. Vorher stand hier eine
      # feste Zahl (300 Schritte zu 200 ms = 60 s) - die aber nicht
      # zum Timeout in Node passte: das Skript wurde nach 45 s
      # abgeschossen und die Meldung war nicht mehr zu verstehen.
      $steps = [int][Math]::Max(10, ($maxWait * 1000) / 200)
      for ($k = 0; $k -lt $steps; $k++) {
        $p.Refresh()
        if ($p.MainWindowHandle -ne [IntPtr]::Zero) { return $p.MainWindowHandle }
        Start-Sleep -Milliseconds 200
      }
      # Letzter Versuch: tasklist zeigt den Prozess mit Fenster an,
      # auch wenn MainWindowHandle noch 0 ist. Dann nehmen wir das
      # erste sichtbare Fenster dieser PID ueber EnumWindows.
      Add-Type -AssemblyName UIAutomationClient -ErrorAction SilentlyContinue
      $root = [System.Windows.Automation.AutomationElement]::RootElement
      $scope = [System.Windows.Automation.TreeScope]::Children
      $cPid = New-Object System.Windows.Automation.PropertyCondition(
        [System.Windows.Automation.AutomationElement]::ProcessIdProperty, $wanted)
      $win = $root.FindFirst($scope, $cPid)
      if ($win -ne $null) {
        try {
          $h = [System.IntPtr]::Parse($win.Current.NativeWindowHandle)
          if ($h -ne [IntPtr]::Zero) { return $h }
        } catch {}
      }
    }
  } catch {}
  return [IntPtr]::Zero
}

function Focus-Window([IntPtr]$h) {
  if ([AU]::IsIconic($h)) { [AU]::ShowWindowAsync($h, 9) | Out-Null; Start-Sleep -Milliseconds 400 }
  $tidMe = [AU]::GetCurrentThreadId()
  $fg = [AU]::GetForegroundWindow()
  $tidFg = [AU]::GetWindowThreadProcessId($fg, [IntPtr]::Zero)
  [AU]::AttachThreadInput($tidMe, $tidFg, $true) | Out-Null
  [AU]::BringWindowToTop($h) | Out-Null
  [AU]::SetForegroundWindow($h) | Out-Null
  [AU]::AttachThreadInput($tidMe, $tidFg, $false) | Out-Null
  Start-Sleep -Milliseconds 250
  if ([AU]::GetForegroundWindow() -eq $h) { return $true }
  [AU]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds 40
  [AU]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds 90
  $fg = [AU]::GetForegroundWindow()
  $tidFg = [AU]::GetWindowThreadProcessId($fg, [IntPtr]::Zero)
  [AU]::AttachThreadInput($tidMe, $tidFg, $true) | Out-Null
  [AU]::SetForegroundWindow($h) | Out-Null
  [AU]::AttachThreadInput($tidMe, $tidFg, $false) | Out-Null
  Start-Sleep -Milliseconds 250
  return ([AU]::GetForegroundWindow() -eq $h)
}

# 3) Position des Anmeldeknopfes per Maus
#
# An echtem GW2 gemessen: die Oberflaeche stellt der UI-Automation NULL
# Bedienelemente bereit (FromHandle -> 0 Elemente, RootElement -> nur das
# Fenster selbst). Eine Suche nach einem Knopf "SPIELEN" oder "ANMELDEN"
# ist damit grundsaetzlich aussichtslos - es gab nie ein Element, das man
# haette finden koennen. Es bleibt nur der Klick auf eine Bildschirmposition.
#
# Die Position wird deshalb NICHT geraten, sondern einmalig eingemessen:
# Der Nutzer klickt selbst auf "Spielen", die App merkt sich die Position
# relativ zum GW2-Fenster und klickt spaeter genau dorthin. Fenstergroesse
# und Aufloesung koennen sich aendern - der relative Punkt bleibt gleich.

# 4) Position des Spieleknopfes per Maus
#
# An echtem GW2 gemessen: die Oberflaeche stellt der UI-Automation NULL
# Bedienelemente bereit (FromHandle -> 0 Elemente, RootElement -> nur das
# Fenster selbst). Eine Suche nach einem Knopf "SPIELEN" oder "ANMELDEN"
# ist damit grundsaetzlich aussichtslos - es gab nie ein Element, das man
# haette finden koennen. Es bleibt nur der Klick auf eine Bildschirmposition.
#
# Die Position wird deshalb NICHT geraten, sondern einmalig eingemessen:
# Der Nutzer klickt selbst auf "Spielen", die App merkt sich die Position
# relativ zum GW2-Fenster und klickt spaeter genau dorthin. Fenstergroesse
# und Aufloesung koennen sich aendern - der relative Punkt bleibt gleich.
$hwnd2 = Find-Gw2Window $targetPid
if ($hwnd2 -eq [IntPtr]::Zero) { Say "STEP=keinFenster"; Say "OK=false"; exit 0 }
$rc = New-Object RECT
[AU]::GetWindowRect($hwnd2, [ref]$rc) | Out-Null
$fw = $rc.R - $rc.L
$fh = $rc.B - $rc.T
Say ("STEP=fenster=" + $rc.L + "," + $rc.T + " " + $fw + "x" + $fh)
if ($fw -lt 50 -or $fh -lt 50) { Say "STEP=fensterZuKlein"; Say "OK=false"; exit 0 }

# --- Einmessen: auf einen Klick des Nutzers warten ---
if ($action -eq "calibrate") {
  Say "STEP=warteAufKlick"
  # Kanten zaehlen, nicht nur den Zustand: sonst wird ein Klick erkannt,
  # der gar nicht stattgefunden hat (z.B. weil die Taste schon gedrueckt
  # war) - und es wuerde eine falsche Position gespeichert.
  for ($i = 0; $i -lt 40; $i++) {
    if (([AU]::GetAsyncKeyState(0x01) -band 0x8000) -eq 0) { break }
    Start-Sleep -Milliseconds 50
  }
  $drueck = $false
  for ($i = 0; $i -lt 1200; $i++) {
    if (([AU]::GetAsyncKeyState(0x01) -band 0x8000) -ne 0) { $drueck = $true; break }
    Start-Sleep -Milliseconds 50
  }
  if (-not $drueck) { Say "STEP=keinKlick"; Say "OK=false"; exit 0 }
  $cp = New-Object RECT
  [AU]::GetCursorPos([ref]$cp) | Out-Null
  Say ("STEP=klickBei=" + $cp.L + "," + $cp.T)
  $fx2 = [math]::Round(($cp.L - $rc.L) / $fw, 4)
  $fy2 = [math]::Round(($cp.T - $rc.T) / $fh, 4)
  Say ("FX=" + $fx2)
  Say ("FY=" + $fy2)
  Say "OK=true"
  exit 0
}

# --- Klicken an der eingemessenen Position ---
$fx = 0.0
$fy = 0.0
if ($env:GW2_FX -ne $null -and $env:GW2_FX -ne "") { $fx = [double]$env:GW2_FX }
if ($env:GW2_FY -ne $null -and $env:GW2_FY -ne "") { $fy = [double]$env:GW2_FY }
if ($fx -le 0 -or $fx -ge 1 -or $fy -le 0 -or $fy -ge 1) {
  Say "STEP=keinePositionEingemessen"
  Say "Hinweis: Einmalig im GW2-Fenster auf den Knopf SPIELEN klicken, damit die Position gemerkt wird."
  Say "OK=false"; exit 0
}
$cx = [int]($rc.L + $fw * $fx)
$cy = [int]($rc.T + $fh * $fy)
Say ("STEP=ziel=" + $cx + "," + $cy + " (relativ " + $fx + "/" + $fy + ")")

# GW2 muss im Vordergrund sein - sonst landet der Klick im Fenster,
# das gerade vorne ist (Browser, Discord, Explorer).
#
# Wichtig: SetForegroundWindow allein reicht nicht. Unter Windows 10+
# verhindert die Vordergrundsperre den Wechsel, weil der
# PowerShell-Kindprozess nicht zum Vordergrundprozess gehoert. Erst
# AttachThreadInput (in Focus-Window) macht es zuverlaessig.
if ([AU]::IsIconic($hwnd2)) { [AU]::ShowWindowAsync($hwnd2, 9) | Out-Null; Start-Sleep -Milliseconds 600 }
$vordergrund = Focus-Window $hwnd2
if ($vordergrund) { Say "STEP=vordergrundOK" }
else { Say "STEP=vordergrundNein" }

# Ohne Vordergrund wird NICHT geklickt. Sonst gaellt der Klick in das
# falsche Fenster - und die App meldet trotzdem Erfolg. Genau das ist
# mehrfach passiert: "Anmelden gedrueckt", obwohl nichts passiert ist.
if (-not $vordergrund) {
  Say "STEP=keinVordergrund"
  Say "Hinweis: Guild Wars 2 konnte nicht in den Vordergrund geholt werden - es wurde nicht geklickt."
  Say "OK=false"; exit 0
}

# Wichtig: das Rechteck wird VOR dem Klick neu gelesen.
#
# Zwischen dem ersten Lesen (oben) und dem Klick liegen gut eineinhalb
# Sekunden - und das Tool verschiebt in dieser Zeit sein eigenes
# GW2-Fenster auf einen anderen Monitor (das passiert parallel, ohne
# zu warten). Mit dem alten Rechteck waere der Klick auf die alte
# Position gegangen - also in das Fenster, das dort jetzt liegt
# (Browser, Explorer, Discord).
$rcNeu = New-Object RECT
if (-not [AU]::GetWindowRect($hwnd2, [ref]$rcNeu)) {
  Say "STEP=keinFenster"; Say "OK=false"; exit 0
}
$rc = $rcNeu
$fw = $rc.R - $rc.L
$fh = $rc.B - $rc.T
if ($fw -lt 50 -or $fh -lt 50) { Say "STEP=fensterZuKlein"; Say "OK=false"; exit 0 }
Say ("STEP=fensterNeu=" + $rc.L + "," + $rc.T + " " + $fw + "x" + $fh)

# Die alte Zeigerposition merken. Wichtig: der Zeiger springt waehrend
# des Spiels in das GW2-Fenster und bleibt dort - er wandert mitten in
# der Arbeit des Nutzers auf den anderen Monitor.
$alterZeiger = New-Object RECT
[AU]::GetCursorPos([ref]$alterZeiger) | Out-Null

[AU]::SetCursorPos($cx, $cy) | Out-Null
Start-Sleep -Milliseconds 400
$cp2 = New-Object RECT
[AU]::GetCursorPos([ref]$cp2) | Out-Null
Say ("STEP=cursor=" + $cp2.L + "," + $cp2.T)

# Geklickt wird nur, wenn der Zeiger auch wirklich ueber dem GW2-Fenster
# liegt. Sonst wuerde irgendwo auf dem Bildschirm geklickt.
$imFenster = ($cp2.L -ge $rc.L) -and ($cp2.L -le $rc.R) -and ($cp2.T -ge $rc.T) -and ($cp2.T -le $rc.B)
if (-not $imFenster) {
  Say "STEP=zeigerNichtImFenster"
  Say "OK=false"; exit 0
}

# Und noch einmal der Vordergrund - unmittelbar vor dem Klick.
#
# Wichtig: Focus-Window braucht selbst rund eine halbe Sekunde, danach
# wird der Zeiger noch 400 ms bewegt. Klickt der Nutzer in dieser
# Zeit in ein anderes Programm (oder poppt ein Hinweisfenster auf),
# waere der Klick in dessen Fenster gegangen - dort koennte er etwas
# ausloesen, das der Nutzer nie wollte.
if ([AU]::GetForegroundWindow() -ne $hwnd2) {
  Say "STEP=vordergrundWeg"
  Say "Hinweis: Ein anderes Fenster war im Vordergrund - es wurde nicht geklickt."
  Say "OK=false"; exit 0
}

[AU]::mouse_event(0x0002, 0, 0, 0, [IntPtr]::Zero)
Start-Sleep -Milliseconds 60
[AU]::mouse_event(0x0004, 0, 0, 0, [IntPtr]::Zero)
Say "STEP=geklickt"

# Den Zeiger wieder zuruecksetzen. Ohne das springt er mitten in der
# Arbeit des Nutzers in das GW2-Fenster (bei Vollbild auf den anderen
# Monitor) und bleibt dort.
try { [AU]::SetCursorPos($alterZeiger.L, $alterZeiger.T) | Out-Null } catch {}

if ($env:GW2_BTN -ne $null -and $env:GW2_BTN -ne "") { Say ("BUTTON=" + $env:GW2_BTN) }
else { Say "BUTTON=Spielen" }
Say "OK=true"