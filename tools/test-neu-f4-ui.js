// ============================================================
// Runde 4 (1.4.0): Oberflaechen-Verdrahtung (Quelltext/DOM-Heuristik)
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const html = lies('index.html');
const css = lies('styles.css');

test('R4 DOM: alle neuen Elemente sind im HTML und einmalig', () => {
  const ids = ['btnLoginTest', 'loginTestInfo', 'loginTestBild', 'patchBanner',
    'patchBannerTitel', 'patchBannerDetails', 'patchNotesLink', 'patchClose',
    'btnDiagAssistent', 'btnProblemMelden', 'diagAssistentInfo', 'diagAssistentErgebnis',
    'setBackupEncryptAuto', 'setBackupCloudHint', 'setUiScale', 'setHighContrast',
    'setTrackerAllowlist', 'setWebMemoryBudget', 'setAutoLoginEnabled', 'setAutoLoginTime',
    'setAutoLoginAccount', 'keybindingListe', 'btnKeybindingsReset', 'btnTourStart',
    'dailyResetCountdown', 'tourOverlay', 'tourTitle', 'tourText', 'tourNext', 'tourBack',
    'tourSkip', 'tourDone', 'tourStep'];
  for (const id of ids) {
    assert.ok(html.includes('id="' + id + '"'), 'Element fehlt: ' + id);
  }
  assert.ok(/id="patchBanner"[^>]*role="status"[^>]*aria-live="polite"/.test(html));
  assert.ok(/id="tourOverlay"[^>]*role="dialog"[^>]*aria-modal="true"/.test(html));
  assert.ok(/id="loginTestInfo"[^>]*aria-live="polite"/.test(html));
  assert.ok(/id="diagAssistentErgebnis"[^>]*aria-live="polite"/.test(html));
  assert.ok(/id="btnLoginTest"[^>]*data-i18n="set\.loginTest"/.test(html));
  assert.ok(/id="setBackupEncryptAuto"[^>]*type="checkbox"[^>]*checked/.test(html));
  assert.ok(html.includes('id="setUiScale"') && /<option value="130"/.test(html));
});

test('R4 Login-Test und Patch-Banner: Verdrahtung und defensive APIs', () => {
  const kal = lies('js', 'settings', 'kalibrieren.js');
  assert.ok(/typeof window\.api\.loginTest !== 'function'/.test(kal));
  assert.ok(/window\.api\.loginTest\(\)/.test(kal));
  assert.ok(/loginTestBewerten/.test(kal));
  assert.ok(/loginTest\.hit/.test(kal) && /loginTest\.uncertain/.test(kal) && /loginTest\.recalibrate/.test(kal));
  assert.ok(/loginTest\.noWindow/.test(kal) && /loginTestBild/.test(kal));
  assert.ok(/_loginTestLaeuft/.test(kal), 'Doppelklick-Schutz');

  const start = lies('js', 'start.js');
  assert.ok(/typeof window\.api\.gw2PatchStatus !== 'function'/.test(start));
  assert.ok(/window\.api\.gw2PatchStatus\(\)/.test(start));
  assert.ok(/window\.api\.gw2PatchQuittieren\(\)/.test(start));
  assert.ok(/window\.api\.openExternal\(_patchNotesUrl\)/.test(start));
  assert.ok(/patch\.detected/.test(start) && /patch\.backup/.test(start) && /patch\.addons/.test(start));
});

test('R4 Diagnose-Assistent und Problem melden', () => {
  const d = lies('js', 'settings', 'diagnose.js');
  assert.ok(/typeof window\.api\.diagAssistent !== 'function'/.test(d));
  assert.ok(/window\.api\.diagAssistent\(\)/.test(d));
  assert.ok(/window\.api\.diagProblem\(\)/.test(d));
  assert.ok(/window\.api\.openExternal/.test(d));
  assert.ok(/diagAssistent\.summary/.test(d));
  assert.ok(/data-diag-aktion/.test(d));
  assert.ok(/kalibrieren/.test(d) && /einstellungen/.test(d) && /sicherung/.test(d) && /pfade/.test(d));
  assert.ok(/diagAssistent\.problemOpened/.test(d));
  assert.ok(/setDiagInfo/.test(d), 'Hinweis zusaetzlich im Diagnose-Info-Bereich');
  assert.ok(/Bestehende|btnDiagCopy/.test(lies('index.html')));
});

test('R4 Sicherungen: Auto-Verschluesselung, Cloud-Hinweis und Vorschau', () => {
  const sich = lies('js', 'settings', 'sicherung.js');
  assert.ok(/setBackupEncryptAuto/.test(sich) && /backupEncryptAuto/.test(sich));
  assert.ok(/backupVorschauVorRestore/.test(sich));
  assert.ok(/wenc/.test(sich) && /fragePasswort/.test(sich));
  assert.ok(/backupStatusNeuLaden/.test(sich));
  const vor = lies('js', 'settings', 'vorschau.js');
  assert.ok(/backupVorschauAbfragen/.test(vor));
  assert.ok(/typeof api\.backupVorschau !== 'function'/.test(vor), 'aeltere Backends bleiben nutzbar');
  assert.ok(/backupCloudHinweisAktualisieren/.test(vor) && /cloudPfad === true/.test(vor));
  assert.ok(/bestaetigenDialog\(/.test(vor));
  assert.ok(/backupPreviewFiles/.test(vor) && /backupPreviewAccounts/.test(vor)
    && /backupPreviewConfig/.test(vor) && /backupPreviewEncrypted/.test(vor));
  assert.ok(/js\/settings\/vorschau\.js/.test(html));
});

test('R4 Dashboard: Rechte, Charaktere, Vault und Reset-Countdown', () => {
  const u = lies('js', 'uebersicht.js');
  assert.ok(/dashboardRechteListe/.test(u) && /dash\.missingRights/.test(u));
  assert.ok(/dashboardCharaktere/.test(u) && /dash\.characters/.test(u) && /dash\.moreCharacters/.test(u));
  assert.ok(/vaultErledigt/.test(u) && /dash\.vaultDone/.test(u));
  assert.ok(/resetCountdownAktualisieren/.test(u) && /tagesResetRest/.test(u));
  assert.ok(/setInterval\([\s\S]{0,160}60000/.test(u), 'ein Minuten-Intervall');
  assert.ok(/document\.hidden/.test(u), 'keine Aktualisierung im Hintergrund');
  assert.ok(/dash\.resetIn/.test(u));
  assert.ok(/ladeDashboard\(true\)/.test(lies('js', 'settings', 'theme.js')));
});

test('R4 AddOns: Aktualisieren-Knopf mit Bestaetigung und Ergebnis', () => {
  const a = lies('js', 'addons.js');
  assert.ok(/data-addon-update/.test(a));
  assert.ok(/typeof window\.api\.addonsUpdateInstall !== 'function'/.test(a));
  assert.ok(/window\.api\.addonsUpdateInstall\(key\)/.test(a));
  assert.ok(/addons\.updateConfirm/.test(a) && /confirm\(/.test(a));
  assert.ok(/addons\.updating/.test(a) && /addons\.updateDone/.test(a) && /addons\.updateFailed/.test(a));
  assert.ok(/neustartNoetig/.test(a) && /addons\.updateRestart/.test(a));
  assert.ok(/_addonUpdateLaeuft/.test(a), 'Doppelklick-Schutz');
  assert.ok(/a\.key === 'arcdps' \|\| a\.key === 'blish'/.test(a));
});

test('R4 Web: Zoom je Host, Tracker-Ausnahmen, Budget, Absturz-Wiederherstellung', () => {
  const ws = lies('js', 'web-sitzung.js');
  assert.ok(/WEB_ZOOM_SITES_KEY = 'gw2-zoom-sites'/.test(ws));
  assert.ok(/function webZoomSitesLesen/.test(ws) && /function webZoomSitesSetzen/.test(ws));
  assert.ok(/function webAbsturzSetzen/.test(ws));
  const nav = lies('js', 'web-navigation.js');
  assert.ok(/function webZoomHostMerken/.test(nav) && /function webZoomHostAnwenden/.test(nav));
  assert.ok(/webNavAktualisieren/.test(nav) && /webZoomHostAnwenden\(wv\)/.test(nav));
  assert.ok(/webBudgetPruefen/.test(nav) && /webSpeicher\(\)/.test(nav));
  assert.ok(/webBudgetEntladeListe/.test(nav) && /entladeWebview\(wv\)/.test(nav));
  assert.ok(/function starteWebBudgetUeberwachung/.test(nav) && /60000/.test(nav));
  assert.ok(/function webTabWiederherstellen/.test(nav));
  assert.ok(/data-web-tab-action="restore"/.test(nav) && /webnav\.restoreTab/.test(nav));
  const br = lies('js', 'browsers.js');
  assert.ok(/webZoomHostMerken\(prefix, neu\)/.test(br));
  assert.ok(/webTabAbsturzMerken\(tab\.prefix\)/.test(br));
  assert.ok(/webTabAbsturzBeheben\(tab\.prefix\)/.test(br));
  const core = lies('js', 'core', 'webviews.js');
  assert.ok(/function webviewZuletztBenutzt/.test(core));
  const sys = lies('js', 'settings', 'system.js');
  assert.ok(/trackerAllowlistNormalisieren/.test(sys) && /trackerAllowlist/.test(sys));
  assert.ok(/webMemoryBudgetNormalisieren/.test(sys) && /webMemoryBudgetMb/.test(sys));
  assert.ok(/set\.trackerAllowlist/.test(html) && /set\.webMemoryBudget/.test(html));
  assert.ok(/setTrackerAllowlistInfo/.test(sys));
});

test('R4 Ansicht, Tastenkürzel, Tour und Shortcuts-Verdrahtung', () => {
  const ans = lies('js', 'ansicht.js');
  assert.ok(/UI_SCALE_KEY/.test(ans) && /HIGH_CONTRAST_KEY/.test(ans));
  assert.ok(/ansichtZoomAnwenden/.test(ans) && /ansichtHochkontrastAnwenden/.test(ans));
  assert.ok(/hochkontrast/.test(ans) && /body\.style\.zoom/.test(ans));
  const boot = lies('js', 'boot-theme.js');
  assert.ok(/gw2-ui-scale/.test(boot) && /gw2-high-contrast/.test(boot) && /hochkontrast/.test(boot));
  assert.ok(/body\.hochkontrast/.test(css), 'Kontrast-Palette im CSS');
  assert.ok(/body\.hochkontrast[\s\S]{0,300}:focus-visible/.test(css), 'deutlicher Fokusring');
  assert.ok(/function startAnsicht|ansichtAnwenden\(config/.test(lies('js', 'start.js')));
  assert.ok(/setUiScale/.test(lies('js', 'settings', 'system.js')) && /highContrast/.test(lies('js', 'settings', 'system.js')));

  const sh = lies('js', 'shortcuts.js');
  assert.ok(/keybindingPasst/.test(sh));
  assert.ok(/keybindingPasst\(kbCfg, aktion, e\)/.test(sh));
  assert.ok(/kbPasst\('palette'/.test(sh) && /kbPasst\('find'/.test(sh) && /kbPasst\('save'/.test(sh) && /kbPasst\('reload'/.test(sh) && /kbPasst\('close'/.test(sh));
  assert.ok(/if \(e\.ctrlKey && !e\.altKey && !e\.shiftKey && \/\^\[1-9\]\$\//.test(sh), 'Konto-Kürzel bleiben fest');
  const edit = lies('js', 'settings', 'ansicht.js');
  assert.ok(/keybindingAufnahmeStarten/.test(edit) && /keybindingAufnahmeTaste/.test(edit));
  assert.ok(/Escape/.test(edit) && /keybindingsKonflikt/.test(edit));
  assert.ok(/setConfig\(\{ keybindings/.test(edit));
  assert.ok(/btnKeybindingsReset/.test(edit) && /data-kb-reset/.test(edit));

  const tourJs = lies('js', 'tour.js');
  assert.ok(/startTourAutomatisch/.test(tourJs) && /tourSollStarten/.test(tourJs));
  assert.ok(/setConfig\(\{ tourDone: true \}\)/.test(tourJs));
  assert.ok(/fokusFalleBehandeln/.test(tourJs) && /Escape/.test(tourJs));
  assert.ok(/btnTourStart/.test(tourJs));
  assert.ok(/startTourAutomatisch/.test(lies('js', 'start.js')));
  assert.ok(/\.tour-overlay/.test(css) && /\.tour-overlay\.hidden/.test(css));
  assert.ok(/\.patch-banner/.test(css) && /\.patch-banner\.hidden/.test(css));
});
