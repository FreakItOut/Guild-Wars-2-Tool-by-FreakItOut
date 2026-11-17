// Prueft eine verschluesselte Sicherung und das Wiederherstellen
// eines einzelnen Profils - ueber dieselben IPC-Wege wie die Oberflaeche.
const path = require('path');
const fs = require('fs');
const os = require('os');
const { app, BrowserWindow } = require('electron');

const wurzel = path.join(__dirname, '..');
const fehler = [];
function pruef(was, ok, extra) {
  console.log((ok ? '  OK   ' : '  FEHL ') + was + (extra ? '  [' + extra + ']' : ''));
  if (!ok) fehler.push(was + (extra ? ' [' + extra + ']' : ''));
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2sich-'));
process.env.PORTABLE_EXECUTABLE_DIR = tmp;
process.env.APPDATA = tmp;
const profil = path.join(tmp, 'Local - Test.dat');
fs.writeFileSync(profil, 'PROFIL-INHALT-123', 'utf8');
fs.writeFileSync(path.join(tmp, 'config.json'), JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe',
  accounts: [{ id: 'a1', name: 'Test', profileFile: 'Local - Test.dat' }],
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 4000));
  const host = BrowserWindow.getAllWindows()[0];

  const r = await host.webContents.executeJavaScript(`(async () => {
    const out = {};
    out.erstellt = await window.api.createBackup({ mitProfilen: true, passphrase: 'geheim' });
    out.liste = await window.api.listBackups();
    out.profile = await window.api.listBackupProfiles(out.erstellt.ordner, 'geheim');
    out.falsch = await window.api.restoreBackup(out.erstellt.ordner, 'falsch', 'Local - Test.dat');
    return out;
  })()`);

  pruef('die Sicherung wurde angelegt', r.erstellt && r.erstellt.ok, JSON.stringify(r.erstellt));
  pruef('sie ist verschluesselt', r.erstellt && r.erstellt.verschluesselt === true);
  pruef('das Profil steht im Manifest', r.profile && r.profile.profile.includes('Local - Test.dat'),
    JSON.stringify(r.profile));
  pruef('falsches Passwort wird erkannt', r.falsch && r.falsch.code === 'PASSWORT_FALSCH',
    JSON.stringify(r.falsch));

  // Profil absichtlich beschaedigen, dann einzeln zurueckspielen.
  fs.writeFileSync(profil, 'KAPUTT', 'utf8');
  const restored = await host.webContents.executeJavaScript(`(async () => {
    return await window.api.restoreBackup(${JSON.stringify(r.erstellt.ordner)}, 'geheim', 'Local - Test.dat');
  })()`);
  pruef('das einzelne Profil wurde zurueckgespielt', restored && restored.ok && restored.nurProfil,
    JSON.stringify(restored));
  pruef('der Inhalt stimmt wieder', fs.readFileSync(profil, 'utf8') === 'PROFIL-INHALT-123',
    fs.readFileSync(profil, 'utf8'));

  if (fehler.length) {
    console.error('\nFEHLGESCHLAGEN: ' + fehler.join('; '));
    app.exit(1);
  }
  console.log('\nAlle Pruefungen bestanden.');
  app.exit(0);
});
