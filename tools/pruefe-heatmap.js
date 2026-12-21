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
    const zaehler = () => box ? box.querySelectorAll('.hm-col').length : 0;
    // Unter CI-Last sind feste Wartezeiten zu kurz: bis zu 8 s auf den
    // erwarteten Zustand warten, statt blind zu schlafen.
    const warteBis = async (bedingung, maxMs) => {
      const ende = Date.now() + (maxMs || 8000);
      while (Date.now() < ende) {
        try { if (await bedingung()) return true; } catch (e) { /* weiter warten */ }
        await new Promise(r => setTimeout(r, 100));
      }
      try { return !!(await bedingung()); } catch (e) { return false; }
    };
    const modal = () => document.getElementById('settingsModal');
    const sichtbar = (el) => !!el && el.offsetParent !== null;

    // 1. Standard: 7 Tage (auch das erste Zeichnen abwarten)
    await warteBis(() => zaehler() === 7 && (sum.textContent || '').includes('7 Tage'), 8000);
    out.spalten7 = zaehler();
    out.text7 = sum.textContent;
    out.kompakt7 = box.classList.contains('kompakt');

    // 2. Auf 30 Tage umstellen - ueber den echten Dialog
    document.getElementById('btnSettings').click();
    const auswahl = document.getElementById('setHeatmapDays');
    const offen30 = await warteBis(() => modal() && !modal().classList.contains('hidden')
      && sichtbar(auswahl), 8000);
    out.auswahlSichtbar = offen30 && sichtbar(auswahl);
    if (!auswahl || !modal()) {
      out.fehler = 'Dialog oder Auswahlfeld fehlt';
      return out;
    }
    auswahl.value = '30';
    auswahl.dispatchEvent(new Event('change', { bubbles: true }));
    document.getElementById('setSave').click();
    await warteBis(async () => {
      const cfg = await window.api.getConfig();
      return modal().classList.contains('hidden')
        && cfg && cfg.heatmapDays === 30
        && zaehler() === 30
        && (sum.textContent || '').includes('30 Tage')
        && box.classList.contains('kompakt') === true;
    }, 10000);

    out.spalten30 = zaehler();
    out.text30 = sum.textContent;
    out.kompakt30 = box.classList.contains('kompakt');
    out.config30 = (await window.api.getConfig()).heatmapDays;

    // 3. Und wieder auf 7 Tage zurueck
    document.getElementById('btnSettings').click();
    const auswahl2 = document.getElementById('setHeatmapDays');
    await warteBis(() => modal() && !modal().classList.contains('hidden')
      && sichtbar(auswahl2), 8000);
    if (auswahl2) auswahl2.value = '7';
    if (auswahl2) auswahl2.dispatchEvent(new Event('change', { bubbles: true }));
    document.getElementById('setSave').click();
    await warteBis(async () => {
      const cfg = await window.api.getConfig();
      return modal().classList.contains('hidden')
        && cfg && cfg.heatmapDays === 7
        && zaehler() === 7
        && (sum.textContent || '').includes('7 Tage')
        && box.classList.contains('kompakt') === false;
    }, 10000);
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

  if (!ok) {
    console.log('FEHL ' + JSON.stringify({
      spalten7: ergebnis.spalten7, text7: ergebnis.text7,
      auswahlSichtbar: ergebnis.auswahlSichtbar,
      spalten30: ergebnis.spalten30, text30: ergebnis.text30,
      kompakt30: ergebnis.kompakt30, config30: ergebnis.config30,
      spaltenZurueck: ergebnis.spaltenZurueck,
      configZurueck: ergebnis.configZurueck,
      fehler: ergebnis.fehler || '',
    }));
  }
  console.log(ok ? 'OK: der Zeitraum der Heatmap stimmt.' : 'FEHLER: der Zeitraum stimmt nicht.');
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(ok ? 0 : 1);
});
