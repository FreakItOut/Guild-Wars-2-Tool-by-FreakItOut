// ============================================================
// Integrationstest: Start mit Anmeldedaten
// ============================================================
// Laeuft in Electron, weil der Startweg dort laeuft. GW2 wird durch
// cmd.exe ersetzt - es wird nichts installiert und nichts gestartet.
//
// Aufruf:
//   electron tools/pruefe-start-pfad.js
//
// Geprueft wird das Verhalten, das zur Zerstoerung des Kontos
// gefuehrt hat:
//   - das Local.dat von GW2 wird beim Start NICHT weggeraeumt
//   - das Profil des Kontos wird ueber das Local.dat gelegt
//   - beim Beenden wird kein kontofreies Local.dat zum Profil
if (!process.versions.electron) {
  console.log('Dieses Skript braucht Electron. Aufruf:');
  console.log('  npx electron tools/pruefe-start-pfad.js');
  process.exit(2);
}

const { app, ipcMain } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

app.commandLine.appendSwitch('enable-logging');

const wurzel = path.join(__dirname, '..');
const fehler = [];
const pruefungen = [];

function pruef(was, ok) {
  pruefungen.push([was, ok]);
  if (!ok) fehler.push(was);
}

// --- Umgebung in ein temporaeres Verzeichnis legen ---------------------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2start-'));
const datenDir = path.join(tmp, 'tool');            // Config + Profile des Tools
const gw2Dir = path.join(tmp, 'Guild Wars 2');      // Datenordner von GW2
fs.mkdirSync(datenDir, { recursive: true });
fs.mkdirSync(gw2Dir, { recursive: true });

// exeDir() nimmt PORTABLE_EXECUTABLE_DIR, gw2LocalDir() nimmt APPDATA.
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;

// --- Dateien vorbereiten -----------------------------------------------
// Die Größen sind an die echten Werte angelehnt: ein Profil mit
// Konto ist rund dreimal so gross wie eine frische Datei ohne Konto
// (65 MB gegen 23 MB). Der Test benutzt 100 kB gegen 1 kB.
const profilInhalt = 'PROFIL-INHALT-MIT-KONTO'.padEnd(100000, 'x');
const localInhalt = 'ALTER-LOCAL-DAT-INHALT';
const profilName = 'Local - Testkonto.dat';
fs.writeFileSync(path.join(datenDir, profilName), profilInhalt, 'utf8');
fs.writeFileSync(path.join(gw2Dir, 'Local.dat'), localInhalt, 'utf8');

// --- Konfiguration ------------------------------------------------------
// cmd.exe als Attrappe: "ping" wartet ein paar Sekunden und beendet
// sich dann - so laeuft der Beenden-Weg wie beim echten Spiel.
const config = {
  gw2Exe: process.env.ComSpec || 'C:\\Windows\\System32\\cmd.exe',
  extraArgs: '/c ping -n 3 127.0.0.1',
  blishExe: '',
  launchBlish: false,
  saveProfileOnExit: true,
  credentialLoginDelayMs: 500,
  useAutologin: false,
  // Die Position des Anmelde-Knopfes ist eingemessen - damit wird der
  // Knopf angeklickt und -autologin NICHT gesetzt.
  loginClickFX: 0.1125,
  loginClickFY: 0.6025,
  accounts: [{
    id: 'test-id',
    name: 'Testkonto',
    profileFile: profilName,
    email: 'test@example.com',
    character: 'Testcharakter',
    passwordEnc: 'dGVzdA==',   // nicht entschlüsselbar -> Anmeldedaten leer
  }],
};
fs.writeFileSync(path.join(datenDir, 'config.json'), JSON.stringify(config, null, 2), 'utf8');

// --- App laden ----------------------------------------------------------
require(path.join(wurzel, 'electron', 'main.js'));

// --- Der Start auslösen -------------------------------------------------
app.whenReady().then(async () => {
  setTimeout(async () => {
    const lokal = path.join(gw2Dir, 'Local.dat');
    const prev = path.join(gw2Dir, 'Local.dat.prev');
    const profil = path.join(datenDir, profilName);
    const lesen = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch (e) { return null; } };

    pruef('vor dem Start: Local.dat hat den alten Inhalt', lesen(lokal) === localInhalt);
    pruef('vor dem Start: kein Local.dat.prev', !fs.existsSync(prev));

    let startFehler = null;
    try {
      await ipcMain._invokeHandlers.get('launch:start')(null, 'test-id');
    } catch (e) {
      startFehler = e;
    }
    pruef('Start lief ohne Fehler', !startFehler);
    if (startFehler) {
      fehler.push('Startfehler: ' + startFehler.message);
    }

    // 1) Das Local.dat darf nicht weggeräumt worden sein
    pruef('das Local.dat wurde NICHT weggeräumt (kein .prev)', !fs.existsSync(prev));

    // 2) Das Profil muss jetzt im Local.dat liegen - das ist die
    //    Account-Übernahme. GW2 startet damit mit dem richtigen Konto
    //    und zeigt keinen Launcher mit Update-Bildschirm.
    pruef('das Profil liegt jetzt im Local.dat (Account übernommen)',
      lesen(lokal) === profilInhalt);

    // 3) GW2 legt eine frische, kleine Local.dat an (ohne Konto).
    //    Das ist der Zustand, der das Profil zerstört hat.
    fs.writeFileSync(lokal, 'KLEIN-UND-OHNE-KONTO'.padEnd(1000, 'y'), 'utf8');

    // Auf das Beenden der Attrappe warten - dann läuft der
    // Beenden-Weg mit dem Profil-Speichern.
    await new Promise(r => setTimeout(r, 6000));

    // 4) Das Profil darf nicht von der kleinen Datei überschrieben
    //    worden sein.
    pruef('das Profil wurde nicht von der kontofreien Datei überschrieben',
      lesen(profil) === profilInhalt);

    // 5) -autologin wird nicht gesetzt: der Anmelde-Knopf ist
    //    eingemessen, der Klick ist der verlaessliche Weg.
    //
    // Wichtig: das LOKALE Datum, nicht toISOString() (das liefert UTC).
    // Das Tool schreibt die Protokolldatei nach dem lokalen Datum -
    // zwischen 00:00 und 02:00 Uhr (Sommerzeit) sind die beiden
    // verschieden, und der Test fand die Datei nicht.
    const d = new Date();
    const p2 = (n) => String(n).padStart(2, '0');
    const heute = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
    const log = fs.readFileSync(path.join(datenDir, 'automationsprotokoll-' + heute + '.txt'), 'utf8');
    pruef('es wird nicht mit -autologin gestartet',
      !/mit -autologin/.test(log), log.split(/\r?\n/).filter(z => /autologin/i.test(z)).join(' | '));
    pruef('der Anmelde-Klick wird angekuendigt',
      /OHNE -autologin/.test(log),
      log.split(/\r?\n/).filter(z => /Klick/i.test(z)).join(' | ').slice(0, 120));

    // --- Ausgabe -------------------------------------------------------
    console.log('--- Prüfungen ---');
    for (const [was, ok] of pruefungen) {
      console.log((ok ? '  OK   ' : '  FEHL ') + was);
    }
    console.log(fehler.length ? ('FEHLER: ' + fehler.length) : 'Alle Prüfungen bestanden.');
    for (const f of fehler) console.log('  ! ' + f);
    console.log('--- Log des Starts ---');
    try {
      const d2 = new Date();
      const p3 = (n) => String(n).padStart(2, '0');
      const datum = `${d2.getFullYear()}-${p3(d2.getMonth() + 1)}-${p3(d2.getDate())}`;
      console.log(fs.readFileSync(path.join(datenDir, 'automationsprotokoll-' + datum + '.txt'), 'utf8'));
    } catch (e) { console.log('(kein Log)'); }

    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
    app.exit(fehler.length ? 1 : 0);
  }, 2500);
});
