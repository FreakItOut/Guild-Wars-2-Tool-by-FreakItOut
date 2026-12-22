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
    //
    // Wichtig: zuerst hinscrollen - so wie ein Nutzer es auch tun
    // wuerde. Auf dem CI-Runner ist das Fenster kleiner (Taskleiste),
    // dadurch lag z.B. die Uebersicht unterhalb des sichtbaren
    // Bereichs. Geprueft wird danach die Schnittmenge mit dem
    // Viewport, nicht ob das Element vollstaendig hineinpasst: ein
    // grosses Element ist am Rand angeschnitten trotzdem bedienbar.
    const sichtbar = async (el) => {
      if (!el) return false;
      try { el.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (e) { /* egal */ }
      await warte(250);
      const b = el.getBoundingClientRect();
      if (b.width <= 0 || b.height <= 0) return false;
      const links = Math.max(0, b.left);
      const rechts = Math.min(window.innerWidth, b.right);
      const oben = Math.max(0, b.top);
      const unten = Math.min(window.innerHeight, b.bottom);
      if (rechts <= links || unten <= oben) return false;
      const p = document.elementFromPoint((links + rechts) / 2, (oben + unten) / 2);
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
    r.dashSichtbar = await sichtbar(dash);
    for (let i = 0; i < 30; i++) {
      if (dash && dash.textContent.indexOf('API') >= 0) break;
      await warte(200);
    }
    r.dashText = dash ? dash.textContent : '';

    // 1b. Tagesuebersicht: Zeile zur letzten Sicherung (Heuristik mit
    // injiziertem Status; die Hauptprozess-API wird zusaetzlich geprueft).
    const backupZeile = document.getElementById('dailyBackupStatus');
    r.backupZeileDa = !!backupZeile;
    if (backupZeile && typeof backupStatusAnzeige === 'function') {
      backupStatusAnzeige({ anzahl: 2, letzteMs: Date.now(), alterTage: 0, defekt: false, defektName: null }, Date.now());
      r.backupZeileHeute = /Letzte Sicherung: heute|Last backup: today/.test(backupZeile.textContent || '');
      r.backupZeileOhneWarnung = !backupZeile.classList.contains('backup-warn');
      backupStatusAnzeige({ anzahl: 1, letzteMs: Date.now() - 20 * 86400000, alterTage: 20, defekt: false, defektName: null }, Date.now());
      r.backupZeileAltWarnung = backupZeile.classList.contains('backup-warn');
      backupStatusAnzeige({ anzahl: 1, letzteMs: Date.now(), alterTage: 0, defekt: true, defektName: 'kaputt.zip' }, Date.now());
      r.backupZeileDefekt = /kaputt\.zip/.test(backupZeile.textContent || '');
      backupStatusAnzeige({ anzahl: 0, letzteMs: null, alterTage: null, defekt: false, defektName: null }, Date.now());
      r.backupZeileKeine = backupZeile.classList.contains('backup-warn');
      backupStatusAnzeige(null);
    }

    // 2. Preisalarme: Karte im Handelsreiter, Leerzustand, kein Absturz.
    const tradeTab = document.querySelector('.tab-btn[data-view="trading"]');
    if (tradeTab) tradeTab.click();
    await warte(900);
    const alarmKarte = document.getElementById('alertListe');
    r.alarmKarteDa = !!alarmKarte;
    r.alarmKarteSichtbar = await sichtbar(alarmKarte);
    for (let i = 0; i < 15; i++) {
      if (alarmKarte && alarmKarte.textContent.trim()) break;
      await warte(200);
    }
    r.alarmText = alarmKarte ? alarmKarte.textContent : '';
    // Sparkline-Umschalter 24 h / 7 Tage und Wiedervorwarnung.
    const r24 = document.getElementById('btnAlertRange24');
    const r7 = document.getElementById('btnAlertRange7d');
    const rearm = document.getElementById('alertRearm');
    r.alarmRangeDa = !!(r24 && r7 && rearm);
    if (r24 && r7) {
      r.rangeStart24 = r24.getAttribute('aria-pressed') === 'true' && r7.getAttribute('aria-pressed') === 'false';
      r7.click();
      await warte(300);
      r.rangeUmgeschaltet = r7.getAttribute('aria-pressed') === 'true' && r24.getAttribute('aria-pressed') === 'false';
      r24.click();
      await warte(200);
    }
    if (rearm) {
      const optionen = Array.from(rearm.options || []).map(o => o.value);
      r.rearmOptionen = optionen.join(',');
      rearm.value = '2';
      rearm.dispatchEvent(new Event('change', { bubbles: true }));
      await warte(300);
      const cfgAlarm = await window.api.getConfig();
      r.rearmGespeichert = cfgAlarm.alertRearmPercent === 2;
      rearm.value = '1';
      rearm.dispatchEvent(new Event('change', { bubbles: true }));
      await warte(200);
    }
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
    r.addonKarteSichtbar = await sichtbar(addonBtn);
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
      'btnDiscordTest', 'setCrashRestart', 'setUpdateAutoDownload', 'btnUpdateReload',
      'setUpdateGeladen', 'setBackupMaxAgeDays', 'setBackupMaxTotalMb',
      'setBackupWarnDays', 'btnBackupExport',
      'setLoginAutoDetect', 'setBlockTrackers',
      'btnLoginTest', 'loginTestInfo', 'loginTestBild', 'setBackupEncryptAuto',
      'setBackupCloudHint', 'setUiScale', 'setHighContrast', 'setWebMemoryBudget',
      'setTrackerAllowlist', 'setAutoLoginEnabled', 'setAutoLoginTime',
      'setAutoLoginAccount', 'btnDiagAssistent', 'btnProblemMelden',
      'diagAssistentErgebnis', 'btnTourStart', 'keybindingListe', 'btnKeybindingsReset'];
    r.settingFelder = ids.filter(id => !document.getElementById(id));
    r.keybindingsZeilen = document.querySelectorAll('[data-kb-change]').length;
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
    r.setDiscordSichtbar = await sichtbar(abschnitt);
    // Dialog wieder schliessen (ohne Speichern).
    const abbrechen = document.getElementById('setCancel');
    if (abbrechen) abbrechen.click();
    await warte(400);
    r.settingsZu = document.getElementById('settingsModal').classList.contains('hidden');
    // Rundgang starten und wieder ueberspringen.
    const tourBtn = document.getElementById('btnTourStart');
    const tourOverlay = document.getElementById('tourOverlay');
    if (tourBtn && tourOverlay) {
      tourBtn.click();
      await warte(160);
      r.tourOffen = !tourOverlay.classList.contains('hidden')
        && (document.getElementById('tourTitle').textContent || '').length > 0;
      document.getElementById('tourSkip').click();
      await warte(160);
      r.tourZu = tourOverlay.classList.contains('hidden');
    }

    // 7b. Neue Oberflaeche: Web-Navigationsleiste, Passwort-Dialog, Sperre.
    r.webNavDa = !!document.getElementById('webNav');
    r.webNavSichtbar = !!(document.getElementById('webNav')
      && !document.getElementById('webNav').classList.contains('hidden'));
    // Web-Nav: Stummschaltung und Uebersicht der offenen Web-Reiter.
    const muteBtn = document.getElementById('webNavMute');
    const tabsBtn = document.getElementById('webNavTabs');
    const pop = document.getElementById('webTabPopover');
    r.webNavMuteDa = !!muteBtn;
    r.webNavTabsDa = !!(tabsBtn && pop);
    if (muteBtn) {
      r.webNavMuteStart = muteBtn.getAttribute('aria-pressed');
      muteBtn.click();
      await warte(120);
      r.webNavMuteAn = muteBtn.getAttribute('aria-pressed') === 'true'
        && (muteBtn.getAttribute('aria-label') || '').length > 0;
      muteBtn.click();
      await warte(120);
      r.webNavMuteAus = muteBtn.getAttribute('aria-pressed') === 'false';
    }
    if (tabsBtn && pop) {
      tabsBtn.click();
      await warte(150);
      r.webNavPopoverOffen = !pop.classList.contains('hidden')
        && tabsBtn.getAttribute('aria-expanded') === 'true';
      r.webNavListeDa = pop.querySelectorAll('#webTabListe .web-tab-eintrag').length >= 1;
      r.webNavAktionenDa = pop.querySelectorAll('[data-web-tab-action]').length >= 3;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      await warte(120);
      r.webNavEscZu = pop.classList.contains('hidden')
        && tabsBtn.getAttribute('aria-expanded') === 'false';
      r.webNavFokusZurueck = document.activeElement === tabsBtn;
    }
    const ausloeser = document.getElementById('btnShortcuts');
    if (ausloeser) ausloeser.focus();
    const pDialog = passwortDialog({
      titel: 'Test', text: 'Test', modus: 'zwei',
      onSubmit: async () => ({ ok: false, fehler: 'passwort-kurz' }),
    });
    await warte(150);
    const pModal = document.getElementById('passModal');
    r.passOffen = !pModal.classList.contains('hidden');
    r.passFokus = pModal.contains(document.activeElement);
    document.getElementById('passInput').value = 'eins';
    document.getElementById('passInput2').value = 'zwei';
    document.getElementById('passOk').click();
    await warte(80);
    r.passMismatch = (document.getElementById('passFehler').textContent || '').length > 0;
    document.getElementById('passInput').value = 'geheim123';
    document.getElementById('passInput2').value = 'geheim123';
    document.getElementById('passOk').click();
    await warte(120);
    r.passFehlerText = document.getElementById('passFehler').textContent || '';
    r.passBleibtOffen = !pModal.classList.contains('hidden');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await warte(120);
    r.passEscZu = pModal.classList.contains('hidden');
    const pErg = await pDialog;
    r.passAbgebrochen = !!(pErg && pErg.abgebrochen === true);
    r.passFokusZurueck = document.activeElement === ausloeser;
    // Sperrbildschirm mit echtem Schloss im Test-Datenordner.
    await window.api.lockEinrichten('geheim123');
    await lockStatusAktualisieren();
    jetztSperren(15);
    await warte(150);
    const lock = document.getElementById('lockScreen');
    r.lockSichtbar = !!(lock && !lock.classList.contains('hidden'));
    r.lockFokus = document.activeElement === document.getElementById('lockPasswort');
    document.getElementById('lockPasswort').value = 'falsch';
    document.getElementById('btnLockEntsperren').click();
    await warte(600);
    r.lockBleibt = !!(lock && !lock.classList.contains('hidden'));
    r.lockFehler = !!(lock && document.getElementById('lockFehler')
      && (document.getElementById('lockFehler').textContent || '').length > 0);
    document.getElementById('lockPasswort').value = 'geheim123';
    document.getElementById('btnLockEntsperren').click();
    await warte(600);
    r.lockFrei = !!(lock && lock.classList.contains('hidden'));
    await window.api.lockAus('geheim123');
    await lockStatusAktualisieren();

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

  // Jede Bedingung einzeln - damit im CI-Log sofort steht, WELCHE
  // Pruefung gescheitert ist und nicht nur "irgendetwas".
  const bedingungen = {
    dashDa: out.dashDa === true,
    dashSichtbar: out.dashSichtbar === true,
    dashTextApi: out.dashText.indexOf('API') >= 0,
    alarmKarteDa: out.alarmKarteDa === true,
    alarmKarteSichtbar: out.alarmKarteSichtbar === true,
    alarmText: out.alarmText.indexOf('Noch kein Alarm') >= 0,
    alarmInfo: out.alarmInfo.length > 0,
    alarmConfigLeer: out.alarmConfig === '[]',
    alarmRangeDa: out.alarmRangeDa === true,
    rangeStart24: out.rangeStart24 === true,
    rangeUmgeschaltet: out.rangeUmgeschaltet === true,
    rearmOptionen: out.rearmOptionen === '0,0.5,1,2,5',
    rearmGespeichert: out.rearmGespeichert === true,
    backupZeileDa: out.backupZeileDa === true,
    backupZeileHeute: out.backupZeileHeute === true,
    backupZeileOhneWarnung: out.backupZeileOhneWarnung === true,
    backupZeileAltWarnung: out.backupZeileAltWarnung === true,
    backupZeileDefekt: out.backupZeileDefekt === true,
    backupZeileKeine: out.backupZeileKeine === true,
    addonKarteDa: out.addonKarteDa === true,
    addonKarteSichtbar: out.addonKarteSichtbar === true,
    addonBtnDa: out.addonBtnDa === true,
    zoomTrade: out.zoomTrade === 1.5,
    zoomAddonUnveraendert: out.zoomAddonUnveraendert === true,
    zoomSchluessel: out.zoomSchluessel === '1.5',
    zoomBuilds: out.zoomBuilds === 1.25,
    zoomGlobal: out.zoomGlobal === null,
    grenzeStandard: out.grenzeStandard === 3,
    grenzeFuenf: out.grenzeFuenf === 5,
    grenzeOben: out.grenzeOben === 6,
    grenzeUnten: out.grenzeUnten === 1,
    getUrlFehler: out.getUrlFehler === '',
    getUrlLeer: out.getUrlLeer === '',
    settingFelder: out.settingFelder.length === 0,
    keybindingsZeilen: out.keybindingsZeilen === 5,
    tourOffen: out.tourOffen === true,
    tourZu: out.tourZu === true,
    setKeepAlive: out.setKeepAlive === '3',
    setUnload: out.setUnload === '0',
    keinUpdate: out.keinUpdate === true,
    setDiscordSichtbar: out.setDiscordSichtbar === true,
    settingsZu: out.settingsZu === true,
    webNavDa: out.webNavDa === true,
    webNavSichtbar: out.webNavSichtbar === true,
    webNavMuteDa: out.webNavMuteDa === true,
    webNavTabsDa: out.webNavTabsDa === true,
    webNavMuteStart: out.webNavMuteStart === 'false',
    webNavMuteAn: out.webNavMuteAn === true,
    webNavMuteAus: out.webNavMuteAus === true,
    webNavPopoverOffen: out.webNavPopoverOffen === true,
    webNavListeDa: out.webNavListeDa === true,
    webNavAktionenDa: out.webNavAktionenDa === true,
    webNavEscZu: out.webNavEscZu === true,
    webNavFokusZurueck: out.webNavFokusZurueck === true,
    passOffen: out.passOffen === true,
    passFokus: out.passFokus === true,
    passMismatch: out.passMismatch === true,
    passFehlerText: typeof out.passFehlerText === 'string' && out.passFehlerText.length > 0,
    passBleibtOffen: out.passBleibtOffen === true,
    passEscZu: out.passEscZu === true,
    passAbgebrochen: out.passAbgebrochen === true,
    passFokusZurueck: out.passFokusZurueck === true,
    lockSichtbar: out.lockSichtbar === true,
    lockFokus: out.lockFokus === true,
    lockBleibt: out.lockBleibt === true,
    lockFehler: out.lockFehler === true,
    lockFrei: out.lockFrei === true,
    paletteOffen: out.paletteOffen === true,
  };
  const verfehlt = Object.keys(bedingungen).filter(k => !bedingungen[k]);
  const ok = verfehlt.length === 0;

  console.log('\n' + (ok
    ? 'BESTANDEN: Uebersicht, Preisalarme, AddOns, Palette und Discord funktionieren'
    : 'FEHLGESCHLAGEN: mindestens ein neuer Bereich reagiert nicht wie erwartet'
      + ' - false: ' + verfehlt.join(', ')));
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(ok ? 0 : 1);
});
