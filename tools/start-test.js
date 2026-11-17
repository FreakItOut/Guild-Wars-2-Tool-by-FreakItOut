// ============================================================
// Startet die Anwendung kurz und meldet JavaScript-Fehler
// ============================================================
// Der Renderer schickt seine Fehler an den Hauptprozess. Der Haupt-
// prozess loggt sie in die Konsole - dieses Skript startet Electron
// mit aktivem Logging und beendet die App nach kurzer Zeit.
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const wurzel = path.join(__dirname, '..');
const electron = require('electron');

const kind = process.argv[2] || 'start';
const args = ['.', '--enable-logging'];
const kind2 = process.argv[3];
if (kind2) args.push('--' + kind2);

const kind3 = process.env.GW2KIND;
const proc = spawn(electron, args, {
  cwd: wurzel,
  env: Object.assign({}, process.env, { ELECTRON_ENABLE_LOGGING: '1' }),
  stdio: ['ignore', 'pipe', 'pipe'],
});

let ausgabe = '';
const sammle = (d) => { ausgabe += d.toString(); };
proc.stdout.on('data', sammle);
proc.stderr.on('data', sammle);

setTimeout(() => {
  try { proc.kill(); } catch (e) {}
}, Number(process.env.GW2LAUFZEIT || 14000));

proc.on('close', () => {
  fs.writeFileSync(path.join(__dirname, 'app-start.log'), ausgabe, 'utf8');
  const fehler = ausgabe.split(/\r?\n/).filter(z =>
    /Uncaught|TypeError|ReferenceError|SyntaxError|ERR_|\[ERROR\]|Failed to load/i.test(z));
  console.log('--- Ausgabe (' + ausgabe.split(/\r?\n/).length + ' Zeilen) ---');
  if (fehler.length) {
    console.log('MÖGLICHE FEHLER (' + fehler.length + '):');
    for (const f of fehler.slice(0, 60)) console.log('  ' + f);
  } else {
    console.log('Keine Fehlermeldungen gefunden.');
  }
  console.log('--- letzte 40 Zeilen ---');
  console.log(ausgabe.split(/\r?\n/).slice(-40).join('\n'));
});
