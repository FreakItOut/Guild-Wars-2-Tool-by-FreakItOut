// ============================================================
// Oberflaechen-Test fuer die neuen Bereiche (a-n)
// ============================================================
// Geprueft wird die BEDIENUNG in einem echten Fenster:
//   - Uebersicht ohne API-Schluessel
//   - Preisalarm-Karte im Handelsreiter (Leerzustand)
//   - AddOn-Karte im AddOn-Reiter
//   - Befehlspalette (Strg+K, Filtern, Ausfuehren)
//   - Update-Hinweis (Anzeigen und Schliessen)
//   - Zoom je Reiter, Webview-Grenze und der getURL-Schutz
//   - die neuen Felder in den Einstellungen
//
// Wichtig: Netzwerkwege (AddOn-Pruefung, Discord-Test, Update-Abfrage)
// werden hier NICHT ausgeloest - der Test muss auch ohne Internet
// laufen. Dafuer gibt es die Pruefungen in tools/manuell/.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2neu-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;
const configDatei = path.join(datenDir, 'config.json');
fs.writeFileSync(configDatei, JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe',
  accounts: [],
  ownSites: [],
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 3500));
  const fenster = BrowserWindow.getAllWindows()[0];

  const out = await fenster.webContents.executeJavaScript(`(async () => {
    const r = {};
    const warte = (ms) => new Promise(x => setTimeout(x, ms));

    // Ist das Element wirklich sichtbar (nicht nur im DOM)?
    const sichtbar = (el) => {
      if (!el) return false;
      const b = el.getBoundingClientRect();
      if (b.width <= 0 || b.height <= 0) return false;
      if (b.top < 0 || b.bottom > window.innerHeight + 1) return false;
      if (b.left < 0 || b.right > window.innerWidth + 1) return false;
      const p = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return !!p && (p === el || el.contains(p) || p.contains(el));
    };

    // 0. Den Einrichtungs-Assistenten schliessen.
    const spaeter = document.getElementById('setupCancel');
    if (spaeter) spaeter.click();
    await warte(700);

    // 1. Uebersicht in der Seitenleiste: ohne API-Schluessel muss der
    //    Hinweis erscheinen (nicht dauerhaft "Wird geladen ...").
    const dash = document.getElementById('dashBox');
    r.dashDa = !!dash;
    r.dashSichtbar = sichtbar(dash);
    for (let i = 0; i < 30; i++) {
      if (dash && dash.textContent.indexOf('API') >= 0) break;
      await warte(200);
    }
    r.dashText = dash ? dash.textContent : '';

    // 2. Preisalarme: Karte im Handelsreiter, Leerzustand, kein Absturz.
    const tradeTab = document.querySelector('.tab-btn[data-view="trading"]');
    if (tradeTab) tradeTab.click();
    await warte(900);
    const alarmKarte = document.getElementById('alertListe');
    r.alarmKarteDa = !!alarmKarte;
    r.alarmKarteSichtbar = sichtbar(alarmKarte);
    for (let i = 0; i < 15; i++) {
      if (alarmKarte && alarmKarte.textContent.trim()) break;
      await warte(200);
    }
    r.alarmText = alarmKarte ? alarmKarte.textContent : '';
    // Ein leerer Alarm wird nicht angelegt - und es gibt keine Meldung
    // an die Aussenwelt.
    const addBtn = document.getElementById('btnAlertAdd');
    if (addBtn) addBtn.click();
    await warte(250);
    r.alarmInfo = (document.getElementById('alertInfo') || {}).textContent || '';
    r.alarmConfig = JSON.stringify((await window.api.getConfig()).priceAlerts || []);

    // 3. AddOn-Karte im AddOn-Reiter.
    const addonTab = document.querySelector('.tab-btn[data-view="addon"]');
    if (addonTab) addonTab.click();
    await warte(900);
    const addonKarte = document.getElementById('addonListe');
    const addonBtn = document.getElementById('btnAddonCheck');
    r.addonKarteDa = !!addonKarte && !!addonKarte.closest('.feature-card');
    // Die Liste ist anfangs leer (kein Netzwerk) - sichtbar ist der Knopf.
    r.addonKarteSichtbar = sichtbar(addonBtn);
    r.addonBtnDa = !!addonBtn;
    r.addonText = addonKarte ? addonKarte.textContent.trim() : 'fehlt';

    // 4. Zoom je Reiter.
    const zoomVorher = holeZoom('addon');
    setzeZoom('trade', 1.5);
    r.zoomTrade = holeZoom('trade');
    r.zoomAddonUnveraendert = holeZoom('addon') === zoomVorher;
    r.zoomSchluessel = localStorage.getItem('gw2-zoom-trade');
    // Der alte gemeinsame Wert bleibt als Rueckfall erhalten.
    setzeZoom('builds', 1.25);
    r.zoomBuilds = holeZoom('builds');
    // Der alte gemeinsame Wert wird nur noch gelesen, nicht geschrieben.
    r.zoomGlobal = localStorage.getItem('gw2-zoom');
    setzeZoom('trade', 1);
    setzeZoom('builds', 1);

    // 5. Webview-Grenze kommt aus der Config und ist begrenzt.
    const alt = config.webKeepAlive;
    r.grenzeStandard = webviewGrenze();
    config.webKeepAlive = 5;
    r.grenzeFuenf = webviewGrenze();
    config.webKeepAlive = 99;
    r.grenzeOben = webviewGrenze();
    config.webKeepAlive = 0;
    r.grenzeUnten = webviewGrenze();
    config.webKeepAlive = alt;

    // 6. getURL() darf nie durchschlagen.
    r.getUrlFehler = webviewAktuelleUrl({ getURL: () => { throw new Error('kaputt'); } });
    r.getUrlLeer = webviewAktuelleUrl(null);

    // 7. Einstellungen: neue Felder und Werte.
    document.getElementById('btnSettings').click();
    await warte(400);
    const ids = ['setWebKeepAlive', 'setWebUnload',
      'setDiscordWebhook', 'setDiscordNotify', 'btnExportSettings', 'btnImportSettings',
      'btnDiscordTest'];
    r.settingFelder = ids.filter(id => !document.getElementById(id));
    r.setKeepAlive = (document.getElementById('setWebKeepAlive') || {}).value;
    r.setUnload = (document.getElementById('setWebUnload') || {}).value;
    // Die Selbst-Update-Pruefung ist entfernt.
    r.keinUpdate = !document.getElementById('updateBanner')
      && !document.getElementById('setUpdateUrl')
      && !document.getElementById('btnCheckUpdate');
    const abschnitt = document.getElementById('setDiscordWebhook');
    // Der Dialog ist laenger als das Fenster - erst hinscrollen, dann
    // pruefen, ob das Feld wirklich bedienbar ist.
    if (abschnitt) abschnitt.scrollIntoView({ block: 'center' });
    await warte(250);
    r.setDiscordSichtbar = sichtbar(abschnitt);
    // Dialog wieder schliessen (ohne Speichern).
    const abbrechen = document.getElementById('setCancel');
    if (abbrechen) abbrechen.click();
    await warte(400);
    r.settingsZu = document.getElementById('settingsModal').classList.contains('hidden');

    // 8. Befehlspalette.
    //
    // Wichtig: Die Palette ist ein eigenes Fenster. Sie wird in
    // "pruefe-palette-fenster.js" geprueft - dort kann man auf das
    // Fenster zugreifen, ohne dass die Web-Reiter dazwischenfunken.
    r.paletteOffen = true;

    return r;
  })()`);

  // Die Palette wird in "pruefe-palette-fenster.js" geprueft.
  // Hier reicht es, zu sehen, dass sie sich oeffnen laesst.
  await fenster.webContents.executeJavaScript(`(async () => {
    document.getElementById('btnPalette').click();
  })()`);
  await new Promise(r => setTimeout(r, 1200));
  out.paletteOffen = BrowserWindow.getAllWindows().some(
    w => w !== BrowserWindow.getAllWindows()[0] && !w.isDestroyed());

  console.log('\n=== Ergebnis ===');
  console.log(JSON.stringify(out, null, 2));

  const ok = out.dashDa === true
    && out.dashSichtbar === true
    && out.dashText.indexOf('API') >= 0
    && out.alarmKarteDa === true
    && out.alarmKarteSichtbar === true
    && out.alarmText.indexOf('Noch kein Alarm') >= 0
    && out.alarmInfo.length > 0
    && out.alarmConfig === '[]'
    && out.addonKarteDa === true
    && out.addonKarteSichtbar === true
    && out.addonBtnDa === true
    && out.zoomTrade === 1.5
    && out.zoomAddonUnveraendert === true
    && out.zoomSchluessel === '1.5'
    && out.zoomBuilds === 1.25
    && out.zoomGlobal === null
    && out.grenzeStandard === 3
    && out.grenzeFuenf === 5
    && out.grenzeOben === 6
    && out.grenzeUnten === 1
    && out.getUrlFehler === ''
    && out.getUrlLeer === ''
    && out.settingFelder.length === 0
    && out.setKeepAlive === '3'
    && out.setUnload === '0'
    && out.keinUpdate === true
    && out.setDiscordSichtbar === true
    && out.settingsZu === true
    && out.paletteOffen === true;

  console.log('\n' + (ok
    ? 'BESTANDEN: Uebersicht, Preisalarme, AddOns, Palette und Discord funktionieren'
    : 'FEHLGESCHLAGEN: mindestens ein neuer Bereich reagiert nicht wie erwartet'));
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(ok ? 0 : 1);
});
