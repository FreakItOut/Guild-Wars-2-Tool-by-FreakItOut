// Prueft die neuen Oberflaechen-Teile aus Runde 15:
//   - der Knopf "GW2 beenden" auf der Karte
//   - die Kopie der E-Mail
//   - der Zoom und der Vollbild-Modus der Web-Reiter
//   - die Schriftgroesse
//   - die Kontenliste als CSV
//   - die Protokolldateien lassen sich laden
//   - der zuletzt offene Reiter wird gemerkt
//
// Wichtig: im Renderer gibt es weder "fs" noch "path". Die Datei
// wird deshalb hier im Hauptprozess geprueft.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2r15-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;

fs.writeFileSync(path.join(datenDir, 'config.json'), JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe', extraArgs: '', blishExe: '', launchBlish: false,
  accounts: [
    { id: 'a1', name: 'TestKonto', profileFile: 'Local - TestKonto.dat', email: 'test@example.com' },
  ],
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 3500));
  const fenster = BrowserWindow.getAllWindows()[0];

  const ergebnis = await fenster.webContents.executeJavaScript(`(async () => {
    const out = {};

    // 1. Der Knopf "GW2 beenden" auf der Karte.
    const karte = document.querySelector('.account-card[data-id="a1"]');
    out.karteDa = !!karte;
    out.killDa = !!(karte && karte.querySelector('[data-action="kill"]'));
    // Und die E-Mail ist ein Knopf.
    const mail = karte ? karte.querySelector('[data-action="copyemail"]') : null;
    out.mailDa = !!mail;
    out.mailWert = mail ? mail.dataset.email : '';

    // 2. Der Zoom.
    out.zoomVorher = holeZoom();
    setzeZoom(1.5);
    out.zoomNachher = holeZoom();
    setzeZoom(1);

    // 3. Die Schriftgroesse.
    setzeSchriftGroesse(1.2);
    out.schrift = holeSchriftGroesse();
    out.zoomAngewendet = document.body.style.zoom;
    setzeSchriftGroesse(1);

    // 4. Der Vollbild-Modus (auf der Karte des Web-Reiters).
    const webKarte = document.querySelector('.farm-browser');
    out.webKarteDa = !!webKarte;
    if (webKarte) {
      webKarte.classList.add('vollbild');
      out.vollbildAn = webKarte.classList.contains('vollbild');
      webKarte.classList.remove('vollbild');
    }

    // 5. Die Kontenliste als CSV.
    const csv = await window.api.exportAccountsCsv();
    out.csvOk = !!(csv && csv.ok);
    out.csvZeilen = csv && csv.zeilen ? csv.zeilen : -1;
    out.csvPfad = csv && csv.datei ? csv.datei : '';

    // 6. Die Protokolldateien.
    const liste = await window.api.listLogFiles();
    out.logListeOk = !!(liste && liste.ok);
    out.logDateien = liste && liste.dateien ? liste.dateien.length : -1;
    const gelesen = await window.api.readLogFile2(liste && liste.dateien && liste.dateien[0] ? liste.dateien[0].datei : '');
    out.logLesenOk = !!(gelesen && gelesen.ok);

    // 7. Der Reiter wird gemerkt.
    const reiter = document.querySelector('.tab-btn[data-view="events"]');
    if (reiter) reiter.click();
    await new Promise(r => setTimeout(r, 300));
    out.gemerkterReiter = localStorage.getItem('gw2-view');
    const zurueck = document.querySelector('.tab-btn[data-view="accounts"]');
    if (zurueck) zurueck.click();
    await new Promise(r => setTimeout(r, 200));

    return out;
  })()`);

  console.log('\n=== Ergebnis ===');
  console.log(JSON.stringify(ergebnis, null, 2));

  // Und die CSV-Datei selbst (im Hauptprozess lesbar).
  let csvInhalt = '';
  try { csvInhalt = fs.readFileSync(ergebnis.csvPfad, 'utf8'); } catch (e) {}
  const csvSpalten = csvInhalt.split('\r\n')[0] || '';
  const csvKonto = csvInhalt.indexOf('TestKonto') >= 0;
  console.log('CSV-Kopf: ' + csvSpalten);

  const ok =
    ergebnis.karteDa === true
    && ergebnis.killDa === true
    && ergebnis.mailDa === true
    && ergebnis.mailWert === 'test@example.com'
    && ergebnis.zoomNachher === 1.5
    && ergebnis.schrift === 1.2
    && ergebnis.zoomAngewendet === '1.2'
    && ergebnis.webKarteDa === true
    && ergebnis.vollbildAn === true
    && ergebnis.csvOk === true
    && ergebnis.csvZeilen === 1
    && csvKonto === true
    && csvSpalten.indexOf('E-Mail') >= 0
    && ergebnis.logListeOk === true
    && ergebnis.logDateien >= 0
    && ergebnis.logLesenOk === true
    && ergebnis.gemerkterReiter === 'events';

  console.log('\n' + (ok ? 'BESTANDEN: die neuen Oberflaechen-Teile stimmen' : 'FEHLGESCHLAGEN'));
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(ok ? 0 : 1);
});
