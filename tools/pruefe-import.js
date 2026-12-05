// ============================================================
// Prueft den Konto-Import
// ============================================================
// Vorher scheiterte jeder Import: im Hauptprozess wurde id()
// benutzt, das es dort nicht gibt ("id is not defined").
if (!process.versions.electron) {
  console.log('Dieses Skript braucht Electron: electron tools/pruefe-import.js');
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
  if (!ok) fehler.push(was);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2import-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;

fs.writeFileSync(path.join(datenDir, 'config.json'), JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe', extraArgs: '', blishExe: '', launchBlish: false,
  accounts: [],
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 3000));
  const handler = ipcMain._invokeHandlers.get('acc:import');
  pruef('der Import-Handler gibt es', !!handler);
  if (!handler) { app.exit(1); return; }

  // Zwei Konten importieren.
  let r = null;
  let fehlerText = '';
  try {
    r = await handler(null, {
      app: 'Guild Wars 2 Tool by FreakItOut',
      accounts: [
        { name: 'Main', email: 'main@example.com', profileFile: 'Local - Main.dat', notes: 'ein Konto' },
        { name: 'Zweites', email: 'zwei@example.com', profileFile: 'Local - Zweites.dat' },
      ],
    });
  } catch (e) {
    fehlerText = e.message;
  }
  pruef('der Import meldet keinen Fehler', !fehlerText, fehlerText);
  pruef('zwei Konten wurden angelegt', r && r.added === 2, r ? String(r.added) : 'kein Ergebnis');

  // In der Config nachsehen.
  const cfg = JSON.parse(fs.readFileSync(path.join(datenDir, 'config.json'), 'utf8'));
  pruef('die Config enthaelt zwei Konten', (cfg.accounts || []).length === 2,
    String((cfg.accounts || []).length));
  const konten = cfg.accounts || [];
  pruef('jedes Konto hat eine ID', konten.every(a => !!a.id),
    konten.map(a => a.id).join(', '));
  pruef('die IDs sind verschieden',
    new Set(konten.map(a => a.id)).size === konten.length);
  pruef('der Kontoname stimmt', konten[0] && konten[0].name === 'Main',
    konten[0] && konten[0].name);
  pruef('die Profildatei stimmt', konten[0] && konten[0].profileFile === 'Local - Main.dat',
    konten[0] && konten[0].profileFile);

  // Ein doppeltes Konto wird AKTUALISIERT (nicht uebersprungen).
  //
  // Vorher wurde es uebersprungen - dabei gingen Notizen, Charakter,
  // Spielzeit und Anbieter kommentarlos verloren.
  r = await handler(null, { accounts: [{ name: 'Main', email: 'main@example.com', notes: 'aktualisiert' }] });
  pruef('ein Duplikat wird aktualisiert',
    r && Array.isArray(r.updated) && r.updated.length === 1,
    r ? JSON.stringify(r.updated) : '?');
  pruef('es wurde kein zweites Konto angelegt', r && r.added === 0, r ? String(r.added) : '?');

  // Und die Passwort-Verschluesselung: die Meldung darf nicht
  // "keine Verschluesselung" behaupten.
  const pwHandler = ipcMain._invokeHandlers.get('acc:passwordInfo');
  const info = await pwHandler(null, konten[0].id);
  pruef('die Verschluesselung ist verfuegbar', info && info.available === true,
    JSON.stringify(info));

  console.log(fehler.length ? ('FEHLER: ' + fehler.length) : 'Alle Prüfungen bestanden.');
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(fehler.length ? 1 : 0);
});
