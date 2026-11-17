// ============================================================
// Startet die fertig gebaute Anwendung kurz und meldet Fehler
// ============================================================
// Prueft die gepackte Anwendung - dort liegt das PowerShell-Skript
// im asar-Archiv und muss zur Laufzeit nach %TEMP% kopiert werden.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Ohne Argument die neueste EXE aus release/ nehmen. So laesst sich
// der Test als "npm run test:built" aufrufen.
let exe = process.argv[2];
if (!exe) {
  try {
    const release = path.join(__dirname, '..', 'release');
    const kandidaten = fs.readdirSync(release)
      .filter(f => /\.exe$/i.test(f))
      .map(f => ({ pfad: path.join(release, f), zeit: fs.statSync(path.join(release, f)).mtimeMs }))
      .sort((a, b) => b.zeit - a.zeit);
    if (kandidaten.length) exe = kandidaten[0].pfad;
  } catch (e) { /* unten gemeldet */ }
}
if (!exe) {
  console.log('Aufruf: node tools/start-built.js <pfad zur exe>');
  console.log('(oder eine EXE in release/ ablegen)');
  process.exit(1);
}

// Wichtig: das Protokoll gehoert NICHT in den Quellbaum. Sonst legt
// jeder Testlauf eine Datei an, die beim naechsten Build mitverpackt
// oder von git als Aenderung gemeldet wird.
const logdatei = path.join(os.tmpdir(), 'gw2-tool-built-start.log');
const ausgabe = [];
const proc = spawn(exe, ['--enable-logging'], {
  cwd: path.dirname(exe),
  env: Object.assign({}, process.env, { ELECTRON_ENABLE_LOGGING: '1' }),
  stdio: ['ignore', 'pipe', 'pipe'],
});
proc.stdout.on('data', d => ausgabe.push(d.toString()));
proc.stderr.on('data', d => ausgabe.push(d.toString()));

setTimeout(() => { try { proc.kill(); } catch (e) {} }, 15000);

proc.on('close', () => {
  const text = ausgabe.join('');
  fs.writeFileSync(logdatei, text, 'utf8');
  console.log('Log: ' + logdatei);
  const zeilen = text.split(/\r?\n/);
  const fehler = zeilen.filter(z =>
    /Uncaught|TypeError|ReferenceError|SyntaxError|Error occurred|ENOENT|Cannot find|MODULE_NOT_FOUND/i.test(z));
  console.log('Zeilen: ' + zeilen.length);
  if (fehler.length) {
    console.log('FEHLER (' + fehler.length + '):');
    for (const f of fehler.slice(0, 30)) console.log('  ' + f);
  } else {
    console.log('Keine Fehler gefunden.');
  }
  // Interessante Zeilen (ohne die CSP-Warnung)
  const interessant = zeilen.filter(z => z.trim() && !/Security Warning|unsafe-eval|Content Security|CVE|electronjs\.org|will not show up|^\s*$|once the app is packaged|For more information|consult$|https:\/\/electronjs/.test(z));
  console.log('--- relevante Zeilen ---');
  for (const z of interessant.slice(0, 25)) console.log('  ' + z.slice(0, 200));
  process.exit(fehler.length ? 1 : 0);
});
