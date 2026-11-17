// Anmeldung und Play-Klick fuer GW2-Instanzen, ohne Tastaturfokus.
//
// Zwei Wege, je nachdem was zuverlaessiger ist:
//   play  -> den Play-Knopf per UI-Automation ausloesen (Invoke, kein Fokus noetig)
//   creds -> Anmeldefelder per UI-Automation befuellen (ValuePattern) und den
//            Anmelde-Knopf ausloesen. Erst wenn das nicht gelingt und der Fokus
//            verifiziert werden konnte, wird getippt.
//
// Bewusst ohne EnumWindows: der Delegate-Aufruf beendet PowerShell, wenn der
// Prozess keine Konsole hat. Das Fenster wird ueber die PID bestimmt.

const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
// Zentrales Protokoll fuer Fehler, die frueher still
// verschluckt wurden.
const log = require('./logging');


// ============================================================
// PowerShell-Skript
// ============================================================
// Das Skript liegt als eigene Datei unter electron/scripts/auto.ps1
// und nicht als Text im JavaScript. So kann es mit einem Editor
// geprueft und geaendert werden, ohne dass Zeichenketten escaped
// werden muessen.
//
// Beim Start wird die Datei nach %TEMP% kopiert: PowerShell kann
// keine Dateien aus dem asar-Archiv ausfuehren, in dem die fertige
// Anwendung liegt.
const PS_QUELLE = path.join(__dirname, 'scripts', 'auto.ps1');
// Wichtig: der Dateiname enthaelt die PID des Prozesses.
//
// Vorher lag das Skript unter einem festen Namen im %TEMP%. Zwei
// Instanzen des Tools (oder ein Update im Betrieb) haben sich damit
// gegenseitig die Datei ueberschrieben - die aeltere Instanz fuehrte
// dann den Code der neueren aus. Und ein PowerShell-Prozess, der die
// Datei gerade liest, bekam eine unvollstaendige Version.
const PS_FILE = path.join(os.tmpdir(), `gw2tool-auto-${process.pid}.ps1`);

// Laedt das Skript und legt es in %TEMP% ab. Gibt den Pfad zur
// ausfuehrbaren Datei zurueck oder null, wenn das nicht klappt.
function ensureScript() {
  try {
    const quelle = fs.readFileSync(PS_QUELLE, 'utf8');
    // Nur schreiben, wenn sich etwas geaendert hat - sonst wird die
    // Datei bei jedem Start neu angefasst.
    let gleich = false;
    try { gleich = fs.readFileSync(PS_FILE, 'utf8') === quelle; }  catch (e) { log.trotz(e, 'gw2auto.skript'); }
    if (!gleich) {
      // Wichtig: erst in eine Datei daneben schreiben und dann
      // umbenennen. Ein direktes Schreiben wuerde eine halb fertige
      // Datei hinterlassen, wenn der Vorgang unterbrochen wird.
      const tmp = PS_FILE + '.tmp';
      // Wichtig: mit BOM.
  //
  // Windows PowerShell 5.1 liest eine .ps1-Datei ohne BOM als
  // ANSI (System-Codepage), nicht als UTF-8. Die Skripte sind
  // heute reines ASCII - aber die erste deutsche Fehlermeldung
  // mit Umlaut wuerde sie zerstoeren: der Anmeldeklick und das
  // Fenster-Placement bruechen dann nur auf Teilen der Rechner
  // ("auf meinem PC geht's, auf dem von meinem Bruder nicht").
  fs.writeFileSync(tmp, '\uFEFF' + quelle, 'utf8');
      try { fs.renameSync(tmp, PS_FILE); }
      catch (e) { try { fs.copyFileSync(tmp, PS_FILE); fs.unlinkSync(tmp); }  catch (e2) { log.trotz(e2, 'gw2auto.skript'); } }
    }
    return PS_FILE;
  } catch (e) {
    return null;
  }
}

// Einmaliger Versuch. Ergebnis wird aus der Datei gelesen, nicht aus Pipes.
function attempt(pid, opts) {
  const skript = ensureScript();
  if (!skript) return Promise.resolve({ ok: false, step: 'skript', steps: [], button: '' });

  const resultFile = path.join(os.tmpdir(), `gw2tool-auto-${pid}-${Date.now()}.txt`);
  const env = Object.assign({}, process.env, {
    GW2_PID: String(pid),
    GW2_ACTION: opts.action || 'click',
    // Wichtig: das Passwort wird NICHT als Umgebungsvariable
    // weitergegeben. Umgebungsvariablen eines Kindprozesses sind
    // fuer jeden Prozess des Benutzers auslesbar (Get-CimInstance
    // Win32_Process, Process Explorer, jede Malware). Das Skript
    // brauchte den Wert ohnehin nicht - der Anmelden-Pfad ueber
    // Zugangsdaten ist dort nicht umgesetzt.
    // Relative Klickposition des Knopfes, einmalig vom Nutzer eingemessen.
    // Ohne diese Werte wird bewusst nicht geraten.
    GW2_FX: opts.fx != null ? String(opts.fx) : '',
    GW2_FY: opts.fy != null ? String(opts.fy) : '',
    // Nur fuer die Protokollmeldung: welcher Knopf wird angeklickt?
    GW2_BTN: opts.buttonLabel || 'Spielen',
    GW2_RESULT: resultFile,
    GW2_MAXWAIT: String(Math.max(0, Math.round((opts.waitSec != null ? opts.waitSec : 20) * 1000) / 1000))
  });

  return new Promise(resolve => {
    const finish = why => {
      let out = '';
      try { if (fs.existsSync(resultFile)) out = fs.readFileSync(resultFile, 'utf8'); }  catch (e) { /* existsSync wirft praktisch nie */ }
      try { fs.unlinkSync(resultFile); }  catch (e) { log.trotz(e, 'gw2auto.login'); }
      const okM = /OK=(true|false)/i.exec(out);
      const steps = out.split(/\r?\n/).map(l => {
        const m = /STEP=([^\r\n]*)/i.exec(l);
        return m ? m[1].trim() : null;
      }).filter(Boolean);
      const btnM = /BUTTON=([^\r\n]*)/i.exec(out);
      const fxM = /FX=([0-9.]+)/i.exec(out);
      const fyM = /FY=([0-9.]+)/i.exec(out);
      // Die einzelnen Schritte melden. Ohne das bleiben die Schritte
      // leer - und der Testklick kann nicht sagen, wo genau er
      // hingeklickt hat.
      if (typeof opts.onStep === 'function') {
        for (const s of steps) {
          try { opts.onStep(s); } catch (e) { /* nur melden */ }
        }
      }
      resolve({
        ok: !!(okM && okM[1].toLowerCase() === 'true'),
        // Wichtig: der Grund fuer den Abbruch geht vor. Wurde das
        // PowerShell abgeschossen, gibt es keine OK-Zeile - dann stand
        // in der Meldung nur der letzte Schritt ("asmOK") und der
        // wahre Grund (Timeout) ging verloren.
        step: (why ? why + (steps.length ? ' / ' + steps[steps.length - 1] : '') : (steps.length ? steps[steps.length - 1] : 'leer')),
        steps,
        button: btnM ? btnM[1].trim() : '',
        fx: fxM ? parseFloat(fxM[1]) : null,
        fy: fyM ? parseFloat(fyM[1]) : null
      });
    };
    try {
      // -STA ist wichtig: WinForms und die UI-Automation brauchen einen
      // Single-Threaded-Appartment. Ohne STA bricht der Prozess nach dem Laden
      // der Assemblies ab. Ohne Pipes (stdio ignore) gibt es keinen Deadlock.
      //
      // windowsHide: sonst blendet bei jedem Versuch ein schwarzes
      // Konsolenfenster auf - bis zu 45 Sekunden lang.
      execFile('powershell.exe',
        ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', skript],
        {
          env,
          stdio: 'ignore',
          windowsHide: true,
          // Der Timeout muss laenger sein als die Wartezeit im Skript
          // (GW2_MAXWAIT). Vorher war er kuerzer - das Skript wurde
          // abgeschossen, bevor es fertig war, und die Meldung war
          // nicht mehr zu verstehen.
          timeout: Math.max(15000, (opts.timeoutMs || 40000), (opts.waitSec != null ? opts.waitSec * 1000 + 15000 : 0)),
        },
        err => finish(err ? 'start:' + (err.code || err.message) : null));
    } catch (e) {
      finish('start:' + e.message);
    }
  });
}

// Wiederholt, bis Erfolg oder Versuche aufgebraucht.
async function run(pid, opts) {
  opts = opts || {};
  const tries = Math.max(1, Number(opts.tries) || 4);
  const gapMs = Math.max(500, Number(opts.gapMs) || 4000);
  const perTryWait = Math.max(3, Number(opts.perTryWaitSec) || 20);
  const onStep = typeof opts.onStep === 'function' ? opts.onStep : () => {};
  let last = { ok: false, step: 'nichts' };
  for (let i = 1; i <= tries; i++) {
    last = await attempt(pid, {
      action: opts.action,
      // WICHTIG: Position und Knopfname muessen durchgereicht werden.
      // Ohne sie sieht attempt() keine eingemessene Position - der
      // automatische Start scheitert dann an "keinePositionEingemessen",
      // waehrend der Testklick funktioniert, weil er direkt attempt()
      // aufruft. Genau dieser Unterschied ist die Ursache des Problems.
      kind: opts.kind,
      buttonLabel: opts.buttonLabel,
      fx: opts.fx,
      fy: opts.fy,
      email: opts.email,
      password: opts.password,
      waitSec: perTryWait,
      timeoutMs: (perTryWait + 20) * 1000
    });
    if (last.ok) {
      onStep(`Versuch ${i}/${tries}: erfolgreich (${last.step}).`);
      return last;
    }
    if (/keinFenster/i.test(last.step)) {
      onStep('GW2-Fenster nicht gefunden - Start abgebrochen.');
      return last;
    }
    onStep(`Versuch ${i}/${tries} fehlgeschlagen (${last.step}).`);
    if (i < tries) await new Promise(r => setTimeout(r, gapMs));
  }
  return last;
}

module.exports = { attempt, run };
