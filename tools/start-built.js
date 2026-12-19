// ============================================================
// Startet die fertig gebaute Anwendung kurz und meldet Fehler
// ============================================================
// Prueft die gepackte Anwendung - dort liegt das PowerShell-Skript
// im asar-Archiv und muss zur Laufzeit nach %TEMP% kopiert werden.
//
// Der Ablauf ist bewusst zeitlich begrenzt: Nach 15 Sekunden Laufzeit
// wird der ganze Prozessbaum beendet, und ein vorzeitiger Exit oder ein
// haengender Prozess fuehrt zuverlaessig zu einem Exit-Code statt zu
// einem haengenden CI-Job.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const LAUFZEIT_MS = 15000;
const NOTSTOP_MS = 8000;

// Ohne Argument die neueste EXE aus release/ nehmen, sonst die aus dem
// entpackten Build (dist/win-unpacked). So laesst sich der Test als
// "npm run test:built" aufrufen.
let exeArg = process.argv[2];
if (!exeArg) {
  try {
    const release = path.join(__dirname, '..', 'release');
    const kandidaten = fs.readdirSync(release)
      .filter(f => /\.exe$/i.test(f))
      .map(f => ({ pfad: path.join(release, f), zeit: fs.statSync(path.join(release, f)).mtimeMs }))
      .sort((a, b) => b.zeit - a.zeit);
    if (kandidaten.length) exeArg = kandidaten[0].pfad;
  } catch (e) { /* unten gemeldet */ }
}
if (!exeArg) {
  const entpackt = path.join(__dirname, '..', 'dist', 'win-unpacked', 'Guild Wars 2 Tool by FreakItOut.exe');
  if (fs.existsSync(entpackt)) exeArg = entpackt;
}
if (!exeArg) {
  console.log('Aufruf: node tools/start-built.js <pfad zur exe>');
  console.log('(oder eine EXE in release/ ablegen bzw. "npm run build:ci" ausfuehren)');
  process.exit(1);
}

const exe = path.resolve(exeArg);
if (!fs.existsSync(exe)) {
  console.error('FEHLER: EXE nicht gefunden: ' + exe);
  process.exit(1);
}

// Wichtig: das Protokoll gehoert NICHT in den Quellbaum. Sonst legt
// jeder Testlauf eine Datei an, die beim naechsten Build mitverpackt
// oder von git als Aenderung gemeldet wird.
const logdatei = path.join(os.tmpdir(), 'gw2-tool-built-start.log');
const ausgabe = [];
let beendet = false;
let zeitAbgelaufen = false;
let vorzeitig = false;
let spawnFehler = null;
let exitCode = null;
let startTimer = null;
let hartTimer = null;

const proc = spawn(exe, ['--enable-logging'], {
  cwd: path.dirname(exe),
  env: Object.assign({}, process.env, {
    ELECTRON_ENABLE_LOGGING: '1',
    ELECTRON_DISABLE_SECURITY_WARNINGS: '1',
  }),
  stdio: ['ignore', 'pipe', 'pipe'],
});
proc.stdout.on('data', d => ausgabe.push(d.toString()));
proc.stderr.on('data', d => ausgabe.push(d.toString()));

function prozessbaumBeenden() {
  if (proc.pid) {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      try { proc.kill('SIGKILL'); } catch (e) { /* schon beendet */ }
    }
  }
}

function abschluss(grund) {
  if (beendet) return;
  beendet = true;
  if (startTimer) clearTimeout(startTimer);
  if (hartTimer) clearTimeout(hartTimer);

  const text = ausgabe.join('');
  try { fs.writeFileSync(logdatei, text, 'utf8'); }
  catch (e) { console.log('Log konnte nicht geschrieben werden: ' + e.message); }
  console.log('Log: ' + logdatei);
  const zeilen = text.split(/\r?\n/);
  const fehler = zeilen.filter(z =>
    /Uncaught|TypeError|ReferenceError|SyntaxError|Error occurred|ENOENT|Cannot find|MODULE_NOT_FOUND/i.test(z));
  let fehlercode = 0;
  if (spawnFehler) {
    console.log('FEHLER: EXE konnte nicht gestartet werden: ' + spawnFehler);
    fehlercode = 1;
  }
  if (vorzeitig) {
    console.log('FEHLER: EXE wurde vor Ablauf der ' + (LAUFZEIT_MS / 1000)
      + ' s beendet (Exit-Code ' + exitCode + ').');
    fehlercode = 1;
  }
  console.log('Zeilen: ' + zeilen.length);
  if (fehler.length) {
    console.log('FEHLER (' + fehler.length + '):');
    for (const f of fehler.slice(0, 30)) console.log('  ' + f);
    fehlercode = 1;
  } else {
    console.log('Keine Fehler gefunden.');
  }
  if (grund === 'zeit') {
    console.log('EXE lief ' + (LAUFZEIT_MS / 1000) + ' s und wurde danach beendet.');
  }
  // Interessante Zeilen (ohne die CSP-Warnung)
  const interessant = zeilen.filter(z => z.trim() && !/Security Warning|unsafe-eval|Content Security|CVE|electronjs\.org|will not show up|^\s*$|once the app is packaged|For more information|consult$|https:\/\/electronjs/.test(z));
  console.log('--- relevante Zeilen ---');
  for (const z of interessant.slice(0, 25)) console.log('  ' + z.slice(0, 200));
  process.exit(fehlercode);
}

proc.on('error', (e) => {
  spawnFehler = e.message;
  abschluss('spawn-fehler');
});

proc.on('close', (code) => {
  exitCode = code;
  if (!zeitAbgelaufen) vorzeitig = true;
  abschluss(zeitAbgelaufen ? 'zeit' : 'vorzeitig');
});

startTimer = setTimeout(() => {
  zeitAbgelaufen = true;
  prozessbaumBeenden();
  // Falls 'close' trotz beendetem Prozessbaum ausbleibt (z. B. weil ein
  // Kindprozess die Pipes offen haelt), wird der Lauf hart beendet.
  hartTimer = setTimeout(() => {
    prozessbaumBeenden();
    abschluss('hart');
  }, NOTSTOP_MS);
}, LAUFZEIT_MS);
