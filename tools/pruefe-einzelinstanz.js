// Prueft, dass wirklich nur eine Instanz laeuft.
// Startet das Tool zweimal und zaehlt die Fenster mit dem Titel.
//
// Wichtig: der Test benutzt einen eigenen Ordner. Sonst wuerde die
// echte Config des Nutzers angefasst werden.
const { spawn, execSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const wurzel = path.join(__dirname, '..');
// Wichtig: require('electron') liefert im Hauptprozess das API-Objekt
// und NICHT den Pfad zur Electron-EXE. Vorher wurde dieses Objekt an
// spawn() uebergeben - das war ein TypeError ("The file argument must
// be of type string"), der Test brach sofort ab und die App blieb
// haengen (Electron haelt die Ereignisschleife offen).
const electron = process.execPath;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2instanz-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;

function zaehleFenster() {
  try {
    const out = execSync(
      'powershell -NoProfile -Command '
      + '"@(Get-Process electron -ErrorAction SilentlyContinue | '
      + 'Where-Object { $_.MainWindowTitle -like \'*Guild Wars 2 Tool by FreakItOut*\' }).Count"',
      { encoding: 'utf8' });
    return parseInt(String(out).trim(), 10) || 0;
  } catch (e) { return -1; }
}

const a = spawn(electron, ['.'], { cwd: wurzel, stdio: 'ignore' });
setTimeout(() => {
  const n1 = zaehleFenster();
  console.log('Nach dem ersten Start: ' + n1 + ' Fenster');
  const b = spawn(electron, ['.'], { cwd: wurzel, stdio: 'ignore' });
  setTimeout(() => {
    const n2 = zaehleFenster();
    console.log('Nach dem zweiten Start: ' + n2 + ' Fenster');
    a.kill(); b.kill();
    setTimeout(() => {
      const n3 = zaehleFenster();
      console.log('Nach dem Beenden: ' + n3 + ' Fenster');
      if (n2 > 1) {
        console.log('FEHLER: der zweite Start hat ein zweites Fenster erzeugt.');
        process.exit(1);
      }
      console.log('OK: der zweite Start hat nur das vorhandene Fenster nach vorne geholt.');
      process.exit(0);
    }, 2500);
  }, 7000);
}, 7000);
