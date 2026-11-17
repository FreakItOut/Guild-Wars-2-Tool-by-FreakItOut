// Prueft die Heatmap: die Zusammenfassung muss stimmen und der
// Zeitraum muss einstellbar sein (7 / 30 / 90 Tage).
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2heat-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;

// Ein Konto mit etwas Spielzeit, damit die Zeile gefuellt ist.
// Der Pfad muss auf .exe enden - sonst bricht das Speichern der
// Einstellungen ab (die Pruefung "Programmdatei noetig").
//
// Wichtig: das Datum ist HEUTE (lokal), nicht fest. Mit einem festen
// Datum fiel der Eintrag nach ein paar Tagen aus dem 7-Tage-Fenster -
// der Test schlug dann ohne jede Code-Aenderung fehl.
const heute = require('./datum-helfer').heute();
fs.writeFileSync(path.join(datenDir, 'config.json'), JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe', extraArgs: '', blishExe: '', launchBlish: false,
  accounts: [{
    id: 'a1', name: 'Main', profileFile: 'Local - Main.dat',
    playMinutes: 2, playHistory: { [heute]: 2 },
  }],
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 3500));
  const fenster = BrowserWindow.getAllWindows()[0];

  const ergebnis = await fenster.webContents.executeJavaScript(`(async () => {
    const out = {};
    const box = document.getElementById('usageHeatmap');
    const sum = document.getElementById('usageSummary');
    const zaehler = () => box.querySelectorAll('.hm-col').length;

    // 1. Standard: 7 Tage
    out.spalten7 = zaehler();
    out.text7 = sum.textContent;
    out.kompakt7 = box.classList.contains('kompakt');

    // 2. Auf 30 Tage umstellen - ueber den echten Dialog
    document.getElementById('btnSettings').click();
    await new Promise(r => setTimeout(r, 300));
    const auswahl = document.getElementById('setHeatmapDays');
    out.auswahlSichtbar = !!auswahl && auswahl.offsetParent !== null;
    auswahl.value = '30';
    document.getElementById('setSave').click();
    await new Promise(r => setTimeout(r, 600));

    out.spalten30 = zaehler();
    out.text30 = sum.textContent;
    out.kompakt30 = box.classList.contains('kompakt');
    out.config30 = (await window.api.getConfig()).heatmapDays;

    // 3. Und wieder auf 7 Tage zurueck
    document.getElementById('btnSettings').click();
    await new Promise(r => setTimeout(r, 300));
    document.getElementById('setHeatmapDays').value = '7';
    document.getElementById('setSave').click();
    await new Promise(r => setTimeout(r, 600));
    out.spaltenZurueck = zaehler();
    out.configZurueck = (await window.api.getConfig()).heatmapDays;
    return out;
  })()`);

  console.log('\n=== Ergebnis ===');
  console.log(JSON.stringify(ergebnis, null, 2));

  const ok =
    ergebnis.spalten7 === 7
    && ergebnis.text7.includes('7 Tage')
    && ergebnis.kompakt7 === false
    && ergebnis.auswahlSichtbar === true
    && ergebnis.spalten30 === 30
    && ergebnis.text30.includes('30 Tage')
    && ergebnis.kompakt30 === true
    && ergebnis.config30 === 30
    && ergebnis.spaltenZurueck === 7
    && ergebnis.configZurueck === 7;

  console.log(ok ? 'OK: der Zeitraum der Heatmap stimmt.' : 'FEHLER: der Zeitraum stimmt nicht.');
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(ok ? 0 : 1);
});
