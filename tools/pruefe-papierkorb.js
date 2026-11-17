// ============================================================
// Prueft den Papierkorb, die Sicherung und das Fehlerprotokoll
// ============================================================
// Diese drei Funktionen sind neu: ein geloeschtes Konto ist nicht
// mehr unwiederbringlich weg, eine Sicherung laesst sich zurueckspielen
// und die Fehler des Renderers sind fuer den Nutzer sichtbar.
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

if (!process.versions.electron) {
  console.log('Dieses Skript braucht Electron: electron tools/pruefe-papierkorb.js');
  process.exit(2);
}

const wurzel = path.join(__dirname, '..');
const fehler = [];

function pruef(was, ok, extra) {
  console.log((ok ? '  OK   ' : '  FEHL ') + was + (extra ? '  [' + extra + ']' : ''));
  if (!ok) fehler.push(was + (extra ? ' [' + extra + ']' : ''));
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2papier-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;

const configDatei = path.join(datenDir, 'config.json');
fs.writeFileSync(configDatei, JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe',
  accounts: [
    { id: 'a1', name: 'Main', profileFile: 'Local - Main.dat', playMinutes: 120 },
    { id: 'a2', name: 'Zwei', profileFile: 'Local - Zwei.dat' },
  ],
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 3500));
  const fenster = BrowserWindow.getAllWindows()[0];
  const ergebnis = await fenster.webContents.executeJavaScript(`(async () => {
    const out = {};

    // 1. Ein Konto loeschen - es landet im Papierkorb.
    const del = await window.api.deleteAccount('a1');
    out.geloescht = del && del.ok;
    const cfg1 = await window.api.getConfig();
    out.aktiveNachLoeschen = cfg1.accounts.filter(a => !a.deletedAt).length;
    out.imPapierkorb = cfg1.accounts.filter(a => a.deletedAt).length;

    // 2. Wiederherstellen.
    const liste = await window.api.listTrash();
    out.trashListe = (liste && liste.konten) ? liste.konten.length : -1;
    const wieder = await window.api.restoreAccount('a1');
    out.wiederhergestellt = wieder && wieder.ok;
    const cfg2 = await window.api.getConfig();
    out.aktiveNachWiederherstellen = cfg2.accounts.filter(a => !a.deletedAt).length;

    // 3. Endgueltig loeschen.
    await window.api.deleteAccount('a1');
    await window.api.purgeAccount('a1');
    const cfg3 = await window.api.getConfig();
    out.aktiveNachPurge = cfg3.accounts.filter(a => !a.deletedAt).length;
    out.gesamtNachPurge = cfg3.accounts.length;

    // 4. Eine Sicherung anlegen und wiederherstellen.
    // Wichtig: die Sicherung entsteht NACH der Umbenennung - sie
    // enthaelt also den neuen Namen. Die Wiederherstellung muss ihn
    // wiederherstellen, auch wenn danach noch einmal umbenannt wurde.
    await window.api.updateAccount({ id: 'a2', name: 'Geaendert' });
    const sicherung = await window.api.createBackup();
    out.sicherungOk = sicherung && sicherung.ok;
    await window.api.updateAccount({ id: 'a2', name: 'Nochmal geaendert' });
    const wiederherstellung = await window.api.restoreBackup();
    out.wiederhergestelltOk = wiederherstellung && wiederherstellung.ok;
    const cfg4 = await window.api.getConfig();
    out.nameNachWiederherstellung = cfg4.accounts[0] ? cfg4.accounts[0].name : '';
    out.nameSollte = 'Geaendert';

    // 5. Das Fehlerprotokoll.
    await window.api.logError('test', 'Ein Testfehler', 'Stack');
    const log = await window.api.errorLog();
    out.logHatFehler = !!(log && log.inhalt && log.inhalt.indexOf('Ein Testfehler') >= 0);
    await window.api.clearErrorLog();
    const log2 = await window.api.errorLog();
    out.logLeerNachLeeren = !!(log2 && typeof log2.inhalt === 'string' && !log2.inhalt.trim());

    return out;
  })()`);

  console.log('\n=== Ergebnis ===');
  console.log(JSON.stringify(ergebnis, null, 2));

  const ok =
    ergebnis.geloescht === true
    && ergebnis.aktiveNachLoeschen === 1
    && ergebnis.imPapierkorb === 1
    && ergebnis.trashListe === 1
    && ergebnis.wiederhergestellt === true
    && ergebnis.aktiveNachWiederherstellen === 2
    && ergebnis.aktiveNachPurge === 1
    && ergebnis.gesamtNachPurge === 1
    && ergebnis.sicherungOk === true
    && ergebnis.wiederhergestelltOk === true
    && ergebnis.nameNachWiederherstellung === ergebnis.nameSollte
    && ergebnis.logHatFehler === true
    && ergebnis.logLeerNachLeeren === true;

  console.log(ok ? 'OK: Papierkorb, Sicherung und Fehlerprotokoll stimmen.'
    : 'FEHLER: etwas stimmt nicht.');
  for (const f of fehler) console.log('  ! ' + f);
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(ok ? 0 : 1);
});
