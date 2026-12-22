// ============================================================
// Die Farben und der helle Modus
// ============================================================
// Das Local.dat-Verzeichnis liegt immer neben der EXE und wird vom Hauptprozess gesetzt.

// ---- Farben (Theme) ----
const DEFAULT_THEME = { accent: '#d81f26', surface: '#0b0c0e' };

// Mischt eine Farbe mit einem hellen Rot. Aus #c41e1e wird so #e04040 -
// genau der zweite Akzentton aus dem Stylesheet.
function hellereVariante(hex, anteil) {
  const a = anteil === undefined ? 0.47 : anteil;
  try {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
    if (!m) return hex;
    const n = parseInt(m[1], 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const mix = (c, ziel) => Math.max(0, Math.min(255, Math.round(c + (ziel - c) * a)));
    return '#' + [mix(r, 0xff), mix(g, 0x66), mix(b, 0x66)]
      .map(v => v.toString(16).padStart(2, '0')).join('');
  } catch (e) {
    return hex;
  }
}

// Das aktuelle Theme. Wird beim Start aus der theme.json geladen.
let _theme = { accent: '#d81f26', surface: '#0b0c0e' };

// Die Grundfarbe des hellen Modus. Die uebrigen hellen Farben stehen
// in styles.css unter "body.light-mode".
const LIGHT_SURFACE = '#eef1f4';

// Laeuft die Oberflaeche im hellen Modus?
function istHellModus() {
  return !!(document.body && document.body.classList.contains('light-mode'));
}

// Den Modus setzen (hell oder dunkel) und die Farben neu anwenden.
function setzeThemeModus(modus) {
  const hell = modus === 'light';
  if (document.body) {
    document.body.classList.toggle('light-mode', hell);
    document.body.classList.toggle('dark-mode', !hell);
  }
  try { localStorage.setItem('gw2-theme-mode', hell ? 'light' : 'dark'); } catch (e) { /* gesperrt */ }
  const knopf = document.getElementById('btnThemeToggle');
  if (knopf) {
    // Das Symbol selbst schaltet CSS (Sonne/Mond) - der Knopf darf
    // nicht per textContent ersetzt werden, sonst verschwinden die
    // beiden SVGs.
    knopf.title = hell ? t('set.themeToDark') : t('set.themeToLight');
  }
  // Und die Farben neu setzen - die Flaeche haengt am Modus.
  applyTheme(_theme);
}

function applyTheme(theme){
  const t = Object.assign({}, DEFAULT_THEME, theme || {});
  // Wichtig: leere Werte (z.B. aus einer theme.json ohne Angaben)
  // ueberschreiben die Vorgabe nicht. Sonst stuende im Theme plötzlich
  // eine leere Farbe - und die wurde beim Speichern zurueckgeschrieben.
  if (!t.accent) t.accent = DEFAULT_THEME.accent;
  if (!t.surface) t.surface = DEFAULT_THEME.surface;
  _theme = t;
  const root = document.documentElement;
  root.style.setProperty('--accent', t.accent);
  // Der zweite Akzentton ist die hellere Variante des Haupttons. Er wird
  // immer abgeleitet - sonst geht die Farbtiefe verloren (im CSS ist er
  // ein helleres Rot als --accent).
  root.style.setProperty('--accent-2', hellereVariante(t.accent));
  // Wichtig: im hellen Modus waere die dunkle Grundfarbe ein
  // schwarzer Fleck. Die Flaeche wird deshalb vom Modus bestimmt -
  // die Akzentfarbe bleibt in beiden Modi gleich.
  const hell = istHellModus();
  root.style.setProperty('--bg', hell ? LIGHT_SURFACE : t.surface);
  // daraus eine leicht hellere Flaeche ableiten
  root.style.setProperty('--panel', hell ? '#ffffff' : shade(t.surface, 1.55));
  root.style.setProperty('--card', hell ? '#ffffff' : shade(t.surface, 1.95));
}

function shade(hex, factor){
  try {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
    if (!m) return hex;
    const n = parseInt(m[1], 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const c = v => Math.max(0, Math.min(255, Math.round(v * factor)));
    return '#' + [c(r), c(g), c(b)].map(v => v.toString(16).padStart(2, '0')).join('');
  } catch (e) { return hex; }
}

function applyThemeToInputs(){
  // Wichtig: fuer das Feld "Flaeche" wird der gespeicherte Wert
  // genommen, nicht der berechnete --bg. Im hellen Modus ist --bg
  // die helle Flaeche - die wuerde beim Speichern als "dunkle"
  // Flaeche in die theme.json geschrieben. Nach einem Wechsel in den
  // dunklen Modus waere der Hintergrund dann hell mit hellem Text -
  // unlesbar.
  document.getElementById('setAccent').value = normHex(_theme.accent);
  document.getElementById('setSurface').value = normHex(_theme.surface);
}

function normHex(c){
  const v = String(c).trim();
  return /^#[0-9a-f]{6}$/i.test(v) ? v : DEFAULT_THEME.surface;
}

['setAccent','setSurface'].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('input', () => {
    applyTheme({ accent: document.getElementById('setAccent').value, surface: document.getElementById('setSurface').value });
  });
});
const themeResetBtn = document.getElementById('setThemeReset');
if (themeResetBtn) themeResetBtn.addEventListener('click', async () => {
  applyTheme(DEFAULT_THEME);
  applyThemeToInputs();
  // Sofort sichern - die Standardfarben sollen auch nach einem Neustart
  // gelten, ohne dass man extra auf "Speichern" klicken muss.
  try {
    await window.api.saveTheme({
      accent: DEFAULT_THEME.accent,
      surface: DEFAULT_THEME.surface,
      mode: istHellModus() ? 'light' : 'dark'
    });
    appendLog(t('set.themeResetDone'));
  } catch (e) {
    logError('settings.dialog', e);
  }
});

// Farbvorgaben aus dem Logo.
document.querySelectorAll('.theme-preset').forEach((knopf) => {
  knopf.addEventListener('click', async () => {
    const theme = {
      accent: knopf.dataset.accent || DEFAULT_THEME.accent,
      surface: knopf.dataset.surface || DEFAULT_THEME.surface,
    };
    applyTheme(theme);
    applyThemeToInputs();
    try {
      await window.api.saveTheme({ ...theme, mode: istHellModus() ? 'light' : 'dark' });
      appendLog(t('set.themeSaved'));
    } catch (e) { logError('settings.dialog', e); }
  });
});

document.getElementById('setSave').addEventListener('click', async () => {
  // Validierung
  const gw2Exe = document.getElementById('setGw2Exe').value.trim();
  if (gw2Exe && !gw2Exe.toLowerCase().endsWith('.exe')) {
    showError(t('set.exeRequired'), t('set.exeRequiredHint'));
    return;
  }
  const credDelay = Number(document.getElementById('setCredDelay').value) || 0;
  if (credDelay > 0 && credDelay < 5000) {
    showError(t('msg.delayTooLow'), t('msg.delayTooLowHint'));
    return;
  }
  const backupTageFeld = document.getElementById('setBackupScheduleDays');
  const backupTage = Number(backupTageFeld ? backupTageFeld.value : 1);
  if (!Number.isInteger(backupTage) || backupTage < 1 || backupTage > 14) {
    showError(t('set.backupScheduleInvalid'), t('set.backupScheduleDaysHint'));
    if (backupTageFeld) backupTageFeld.focus();
    return;
  }
  if (typeof backupGrenzenFormularPruefen === 'function') {
    const pruef = backupGrenzenFormularPruefen();
    if (!pruef.ok) {
      showError(t(pruef.key), t(pruef.hinweis));
      const feld = document.getElementById(pruef.feld);
      if (feld) feld.focus();
      return;
    }
  }
  if (typeof systemNeueFelderValidieren === 'function' && !systemNeueFelderValidieren()) return;

  // Startargumente pruefen. Ein Tippfehler (-windowd statt -windowed)
  // faellt sonst erst auf, wenn sich GW2 unerwartet verhaelt. Das
  // Speichern wird nicht verhindert - nur gewarnt.
  //
  // Die Pruefung laeuft im Hauptprozess: die Liste der bekannten
  // Argumente gibt es dort nur einmal. Vorher hatte der Renderer
  // eine eigene Kopie - die war schon auseinandergelaufen.
  let argPruefung = { unbekannt: [], doppelt: [] };
  try {
    argPruefung = await window.api.checkArgs(document.getElementById('setExtraArgs').value);
  } catch (e) {
    logError('settings.dialog', e);
  }
  // Die Steam-App-ID: nur Ziffern, sonst bleibt der Standard. Eine
  // falsche ID wuerde sonst erst nach 90 Sekunden Wartezeit auffallen.
  const appIdFeld = document.getElementById('setSteamAppId');
  const appIdWert = appIdFeld ? String(appIdFeld.value || '').trim() : '';
  const steamAppId = /^\d{4,10}$/.test(appIdWert) ? appIdWert : '1284210';
  if (argPruefung.unbekannt.length || argPruefung.doppelt.length) {
    const teile = [];
    if (argPruefung.unbekannt.length) {
      teile.push(t('set.argsUnknownHint').replace('{args}', argPruefung.unbekannt.join(', ')));
    }
    if (argPruefung.doppelt.length) {
      teile.push(t('set.argsDuplicateHint').replace('{args}', argPruefung.doppelt.join(', ')));
    }
    showError(t('set.argsWarning'), teile.join(' '));
  }
  const payload = {
    // Wichtig: ein leeres Feld darf den gespeicherten Pfad nicht
  // loeschen. Vorher wurde "gw2Exe: ''" gespeichert - danach
  // startete das Tool GW2 nicht mehr, ohne dass der Nutzer etwas
  // davon bemerkt haette.
  gw2Exe: (document.getElementById('setGw2Exe').value.trim()
    || (config && config.gw2Exe) || ''),
    // Wichtig: localDatDir wird NICHT mitgeschickt. GW2 liest die
    // Local.dat nur aus %APPDATA% oder den Dokumenten - der Pfad
    // ist fest vorgegeben. Der Wert wurde beim Speichern ohnehin
    // ueberschrieben.
    extraArgs: document.getElementById('setExtraArgs').value.trim(),
    // Die Steam-App-ID. Leer oder unsinnig heisst: Standard (1284210).
    steamAppId: steamAppId,
    blishExe: document.getElementById('setBlishExe').value.trim(),
    blishDelayMs: Number(document.getElementById('setBlishDelay').value) || 0,
    credentialLoginDelayMs: Number(document.getElementById('setCredDelay').value) || 0,
    launchBlish: document.getElementById('setLaunchBlish').checked,
    saveProfileOnExit: document.getElementById('setSaveProfile').checked,
    setWindowTitle: document.getElementById('setWinTitle').checked,
    windowPlacement: document.getElementById('setWinPlace').checked
      ? document.getElementById('setWinMode').value : 'off',
    windowMonitor: (function () {
      const v = Number(document.getElementById('setWinMonitor').value);
      // Wichtig: die Monitorliste wird asynchron gefuellt. Ist sie
      // noch nicht da, ist das Feld leer - dann darf der gespeicherte
      // Wert nicht auf 0 zurueckspringen. Sonst wuerde das
      // GW2-Fenster kuenftig auf dem Hauptmonitor landen, obwohl der
      // Nutzer einen anderen Monitor gewaehlt hatte.
      if (!Number.isFinite(v) || v < 0) return Number(config && config.windowMonitor) || 0;
      return v;
    })(),
    autoRetryLogin: document.getElementById('setAutoRetry').checked,
    darkWebsites: document.getElementById('setDarkWeb').checked,
    provider: document.getElementById('setProvider').value,
    // Der Popup-Modus.
    popupModus: (document.getElementById('setPopupModus') || {}).value || 'blockieren',
    // Wie viele Web-Reiter im Speicher bleiben und wann sie entladen werden.
    webKeepAlive: (function () {
      const v = Number((document.getElementById('setWebKeepAlive') || {}).value);
      return (v >= 1 && v <= 6) ? Math.round(v) : 3;
    })(),
    webUnloadMinutes: (function () {
      const v = Number((document.getElementById('setWebUnload') || {}).value);
      return [0, 10, 30, 60, 120].includes(v) ? v : 0;
    })(),
    // Discord.
    discordWebhook: (function () {
      const el = document.getElementById('setDiscordWebhook');
      return el ? el.value.trim() : '';
    })(),
    discordNotify: (function () {
      const el = document.getElementById('setDiscordNotify');
      return el ? el.checked : false;
    })(),
    // Wichtig: ein GW2-API-Schluessel hat 40 Hex-Zeichen (ohne
    // Bindestriche). Die alte Pruefung erwartete eine GUID mit 36
    // Zeichen und schlug deshalb bei JEDEM gueltigen Schluessel an
    // ("Format falsch"), obwohl er einwandfrei gespeichert wurde.
    // Manche Seiten zeigen den Schluessel mit Bindestrichen - die
    // werden hier auch akzeptiert.
    apiKey: (function() {
      const v = document.getElementById('setApiKey').value.trim();
      if (!v) return '';
      const ohne = v.replace(/[\s-]/g, '');
      // 40 Hex-Zeichen ist das echte Format. 64-72 werden auch
      // akzeptiert: manche Anzeigen teilen den Schluessel in
      // Gruppen mit Bindestrichen.
      const passt = /^[A-F0-9]{40}$/i.test(ohne) || /^[A-F0-9]{64,72}$/i.test(ohne);
      if (!passt) appendLog(t('msg.apiKeyFormat'));
      return v;
    })(),
    useAutologin: document.getElementById('setUseAutologin').checked,
    notifyEnabled: (() => {
      const el = document.getElementById('setNotifications');
      return el ? el.checked : true;
    })(),
    notifySound: (() => {
      const el = document.getElementById('setNotifySound');
      return el ? el.checked : true;
    })(),
    quietHoursEnabled: (() => {
      const el = document.getElementById('setQuietEnabled');
      return !!(el && el.checked);
    })(),
    quietHoursFrom: (document.getElementById('setQuietFrom') || {}).value || '22:00',
    quietHoursTo: (document.getElementById('setQuietTo') || {}).value || '08:00',
    // Die Vorwarnung vor einem Welt-Boss.
    bossWarnMinutes: (function () {
      const v = Number(document.getElementById('setBossWarn').value);
      return (v === 1 || v === 3 || v === 5 || v === 10) ? v : 0;
    })(),
    heatmapDays: (function () {
      const v = Number(document.getElementById('setHeatmapDays').value);
      return (v === 30 || v === 90) ? v : 7;
    })(),
    // Die Konten werden hier nicht mitgeschickt. Sie zu schicken waere
    // gefaehrlich: der Renderer laedt seinen Stand nur bei bestimmten
    // Ereignissen neu - nach einem Absturz ist er veraltet. Uebernommen
    // wuerde die Spielzeit dieser Sitzung wieder auf den alten Stand
    // springen. Konten aendert man ueber den Konto-Dialog.
  };
  if (typeof sammleSystemFelder === 'function') Object.assign(payload, sammleSystemFelder());
  if (typeof sammleSicherungFelder === 'function') Object.assign(payload, sammleSicherungFelder());
  if (typeof sammleSicherheitsFelder === 'function') Object.assign(payload, sammleSicherheitsFelder());
  if (typeof sammleUpdateFelder === 'function') Object.assign(payload, sammleUpdateFelder());
  const theme = {
    accent: document.getElementById('setAccent').value,
    surface: document.getElementById('setSurface').value,
    // Der hell/dunkel-Modus wird mitgespeichert. Sonst waere er nach
    // dem Neustart wieder weg, obwohl der Knopf ihn gesetzt hat.
    mode: istHellModus() ? 'light' : 'dark'
  };
  try { await window.api.saveTheme(theme); } catch (e) { logError('settings.dialog', e); }
  // Fehler beim Speichern muessen sichtbar sein. Ohne diese Abfrage
  // waere die Aenderung still verschwunden und der Dialog wuerde
  // einfach zugehen - der Nutzer glaubte, alles gespeichert zu haben.
  try {
    config = await window.api.setConfig(payload);
  } catch (e) {
    logError('settings.dialog', e);
    showError(t('set.saveFailed'), t('set.saveFailedHint') + ' ' + e.message);
    return;
  }
  if (typeof speichereWebRestoreEinstellung === 'function') speichereWebRestoreEinstellung();
  if (typeof systemRefreshAufrufen === 'function') await systemRefreshAufrufen();
  if (typeof lockStatusAktualisieren === 'function') {
    try { await lockStatusAktualisieren(); } catch (e) { logError('settings.dialog', e); }
  }
  modalSchliessen(document.getElementById('settingsModal'));
  appendLog(t('set.saved'));
  renderAccounts(); updateRunningBox();
  // Der Zeitraum der Heatmap kann sich geaendert haben.
  if (typeof renderHeatmap === 'function') renderHeatmap();
  // Der API-Schluessel kann sich geaendert haben.
  if (typeof ladeDashboard === 'function') ladeDashboard(true);
});

// Einstellungen als Datei exportieren/importieren.
//
// Wichtig: Konten und API-Schluessel bleiben draussen. Die Konten
// enthalten Anmeldedaten, die an diesen Rechner gebunden sind - ein
// Export waere auf einem anderen Rechner wertlos.
(function () {
  const exportieren = document.getElementById('btnExportSettings');
  if (exportieren) {
    exportieren.addEventListener('click', async () => {
      const info = document.getElementById('setSettingsTransferInfo');
      try {
        const r = await window.api.exportSettings();
        if (!info) return;
        if (r && r.ok) info.textContent = t('set.exportDone');
        else if (!r || !r.abgebrochen) info.textContent = t('set.exportFailed');
      } catch (e) {
        if (info) info.textContent = t('set.exportFailed');
        logError('settings.dialog', e);
      }
    });
  }
  const importieren = document.getElementById('btnImportSettings');
  if (importieren) {
    importieren.addEventListener('click', async () => {
      const info = document.getElementById('setSettingsTransferInfo');
      try {
        const r = await window.api.importSettings();
        if (r && r.ok) {
          config = await window.api.getConfig();
          if (info) info.textContent = t('set.importDone');
          if (typeof openSettings === 'function') openSettings();
        } else if (info && (!r || !r.abgebrochen)) {
          info.textContent = t('set.importFailed');
        }
      } catch (e) {
        if (info) info.textContent = t('set.importFailed');
        logError('settings.dialog', e);
      }
    });
  }
})();
// Nach window legen, damit die anderen Dateien die Funktionen finden.
//
// Wichtig: Die Dateien teilen sich den globalen Scope. Ohne das
// waeren die Funktionen nach der Aufteilung unerreichbar.
if (typeof window !== 'undefined') {
  /* __exportiert */
  window.applyTheme = applyTheme;
  window.applyThemeToInputs = applyThemeToInputs;
  window.hellereVariante = hellereVariante;
  window.istHellModus = istHellModus;
  window.normHex = normHex;
  window.setzeThemeModus = setzeThemeModus;
  window.shade = shade;
}
