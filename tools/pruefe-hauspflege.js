// ============================================================
// Prueft die Hauspflege: Protokolldateien und Profile
// ============================================================
//  - alte Protokolldateien werden beim Start weggeraeumt
//  - ein geloeschtes Konto nimmt sein Profil mit
if (!process.versions.electron) {
  console.log('Dieses Skript braucht Electron: electron tools/pruefe-hauspflege.js');
  process.exit(2);
}

const { app, ipcMain } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const fehler = [];

function pruef(was, ok, extra) {
  console.log((ok ? '  OK   ' : '  FEHL ') + was + (extra ? '  [' + extra + ']' : ''));
  if (!ok) fehler.push(was + (extra ? ' [' + extra + ']' : ''));
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2haus-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;

// Eine Config mit einem Konto, damit der Startweg etwas zu tun hat.
fs.writeFileSync(path.join(datenDir, 'config.json'), JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe', extraArgs: '', blishExe: '', launchBlish: false,
  accounts: [{ id: 'a1', name: 'Main', profileFile: 'Local - Main.dat' }],
}, null, 2), 'utf8');

// Das Profil des Kontos (63 MB werden nicht angelegt - 3 kB reichen).
const profil = path.join(datenDir, 'Local - Main.dat');
fs.writeFileSync(profil, 'PROFIL', 'utf8');
fs.writeFileSync(profil + '.bak', 'PROFIL-SICHERUNG', 'utf8');

// Protokolldateien: eine von vor 40 Tagen, eine von heute, eine
// fremde Datei (die nicht angefasst werden darf).
const alt = new Date(Date.now() - 40 * 24 * 3600 * 1000);
const p2 = (n) => String(n).padStart(2, '0');
const altName = `automationsprotokoll-${alt.getFullYear()}-${p2(alt.getMonth() + 1)}-${p2(alt.getDate())}.txt`;
fs.writeFileSync(path.join(datenDir, altName), 'alt', 'utf8');
const heuteDatum = new Date();
const heuteName = `automationsprotokoll-${heuteDatum.getFullYear()}-${p2(heuteDatum.getMonth() + 1)}-${p2(heuteDatum.getDate())}.txt`;
fs.writeFileSync(path.join(datenDir, heuteName), 'heute', 'utf8');
fs.writeFileSync(path.join(datenDir, 'wichtig.txt'), 'nicht anfassen', 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 3000));

  console.log('--- Alte Protokolldateien ---');
  pruef('die alte Protokolldatei ist weg', !fs.existsSync(path.join(datenDir, altName)),
    altName);
  pruef('die aktuelle Protokolldatei bleibt',
    fs.existsSync(path.join(datenDir, heuteName)));
  pruef('fremde Dateien bleiben unangetastet',
    fs.existsSync(path.join(datenDir, 'wichtig.txt')));

  console.log('--- Profil loeschen ---');
  const handler = ipcMain._invokeHandlers.get('profile:delete');
  pruef('der Handler gibt es', !!handler);

  // Ein fremder Pfad darf nicht geloescht werden.
  const opfer = path.join(tmp, 'opfer.txt');
  fs.writeFileSync(opfer, 'wichtig', 'utf8');
  let r = await handler(null, opfer);
  pruef('ein Pfad wird abgelehnt', r && r.ok === false, JSON.stringify(r));
  pruef('die fremde Datei ist noch da', fs.existsSync(opfer));

  // Ein Name ohne .dat wird abgelehnt.
  r = await handler(null, 'wichtig.txt');
  pruef('ein Name ohne .dat wird abgelehnt', r && r.ok === false, JSON.stringify(r));
  pruef('die Datei ohne .dat ist noch da', fs.existsSync(path.join(datenDir, 'wichtig.txt')));

  // Das Profil eines KONTO, das es noch gibt, wird nicht geloescht.
  //
  // Wichtig: sonst verliert dieses Konto sein Anmeldeprofil und muss
  // komplett neu eingerichtet werden. Im echten Ablauf loescht die
  // Oberflaeche zuerst das Konto und fragt dann nach dem Profil -
  // dann greift der Schutz nicht mehr.
  r = await handler(null, 'Local - Main.dat');
  pruef('das Profil eines bestehenden Kontos bleibt', r && r.ok === false, JSON.stringify(r));
  pruef('die Profildatei ist noch da', fs.existsSync(profil));

  // Jetzt das Konto loeschen - danach geht das Profil.
  const delHandler = ipcMain._invokeHandlers.get('acc:delete');
  if (delHandler) await delHandler(null, 'a1');
  r = await handler(null, 'Local - Main.dat');
  pruef('das Profil wird geloescht', r && r.ok === true, JSON.stringify(r));
  pruef('die Profildatei ist weg', !fs.existsSync(profil));
  pruef('die Sicherung ist auch weg', !fs.existsSync(profil + '.bak'));
  pruef('die frei gemachte Menge wird gemeldet', r && r.freigeggeben > 0,
    String(r && r.freigegeben));

  console.log(fehler.length ? ('FEHLER: ' + fehler.length) : 'Alle Prüfungen bestanden.');
  for (const f of fehler) console.log('  ! ' + f);
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(fehler.length ? 1 : 0);
});
