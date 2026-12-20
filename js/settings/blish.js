// ============================================================
// Blish, Backup und API
// ============================================================

// Der Blish-Status.
const btnBlishInfo = document.getElementById('btnBlishInfo');
if (btnBlishInfo) {
  btnBlishInfo.addEventListener('click', async () => {
    const info = document.getElementById('setBlishInfo');
    try {
      const r = await window.api.blishInfo();
      if (!r) return;
      if (!r.installiert) {
        if (info) info.textContent = t('set.blishNotInstalled');
        return;
      }
      const teile = [];
      teile.push(r.laeuft ? t('set.blishRunning') : t('set.blishNotRunning'));
      if (r.module && r.module.length) teile.push(t('set.blishModules').replace('{modules}', r.module.join(', ')));
      if (info) info.textContent = teile.join(' · ');
    } catch (e) {
      logError('settings.dialog', e);
      if (info) info.textContent = t('err.unknown');
    }
  });
}

// Die Verwaltung der eigenen Webseiten haengt an den
// HTML-Elementen im Reiter "Eigene Webseiten" (see eigeneWebseiten*).
// Der Einstellungsdialog zeigt nur einen Hinweis darauf.
// Kein separater Formular-Block mehr hier (doppelte Logik vermieden).

// Eine Sicherung anlegen.
//
// Wichtig: der Export der Konten enthaelt nicht die Profile (65 MB je
// Konto) und nicht die Einstellungen des Renderers. Diese Sicherung
// kopiert alles in einen Ordner "sicherung" neben der EXE.
// Eine Sicherung anlegen - mit oder ohne Profile.
//
// Wichtig: ohne Profile enthaelt die ZIP keine Kontodaten (keine
// Local.dat) und laesst sich gefahrlos weitergeben.
async function legeSicherungAn(opts) {
  const info = document.getElementById('setCreateBackupInfo');
  try {
    const optionen = Object.assign({}, opts);
    // Optional mit Passwort schuetzen. Das Passwort wird nur fuer
    // diesen einen Aufruf gehalten - es landet nicht in der Config.
    const chk = document.getElementById('setBackupEncrypt');
    if (chk && chk.checked) {
      const pw = await fragePasswort(t('set.backupPassphraseHint'), true);
      if (!pw) return;
      optionen.passphrase = pw;
    }
    const r = await window.api.createBackup(optionen);
    if (r && r.ok) {
      const mb = Math.round((r.bytes || 0) / 1048576);
      if (info) info.textContent = t('set.backupDone').replace('{folder}', r.ordner)
        + ' (' + r.dateien + ' Dateien, ' + mb + ' MB' + (r.verschluesselt ? ', verschlüsselt' : '') + ')';
      appendLog(t('set.backupDone').replace('{folder}', r.ordner));
      // Die Auswahlliste neu fuellen - die neue Sicherung soll
      // sofort zum Wiederherstellen bereitstehen.
      try { fuelleAuswahllisten(); } catch (e) { /* egal */ }
      if (typeof backupStatusNeuLaden === 'function') backupStatusNeuLaden();
    } else {
      const meldung = r && r.code === 'GW2_LAEUFT'
        ? t('set.backupGw2Running')
        : t('set.backupFailed').replace('{error}', (r && r.fehler) || '?');
      if (info) info.textContent = meldung;
    }
  } catch (e) {
    logError('settings.dialog', e);
    if (info) info.textContent = t('set.backupFailed').replace('{error}', e.message);
  }
}

const btnCreateBackup = document.getElementById('btnCreateBackup');
if (btnCreateBackup) {
  btnCreateBackup.addEventListener('click', () => { legeSicherungAn(); });
}
const btnCreateBackupNoProfiles = document.getElementById('btnCreateBackupNoProfiles');
if (btnCreateBackupNoProfiles) {
  btnCreateBackupNoProfiles.addEventListener('click', () => { legeSicherungAn({ mitProfilen: false }); });
}

// Den Datenordner im Explorer anzeigen.
//
// Wichtig: die Daten liegen jetzt an einem Ort (neben der EXE). Der
// Nutzer muss ihn aber finden koennen - sonst sucht er die Config
// im %APPDATA%.
const btnOpenDataFolder = document.getElementById('btnOpenDataFolder');
if (btnOpenDataFolder) {
  btnOpenDataFolder.addEventListener('click', async () => {
    const info = document.getElementById('setOpenDataFolderInfo');
    try {
      const p = await window.api.appPaths();
      if (!p || !p.config) { if (info) info.textContent = t('err.unknown'); return; }
      await window.api.showInFolder(p.config);
      if (info) info.textContent = p.config;
    } catch (e) {
      logError('settings.dialog', e);
      if (info) info.textContent = t('err.unknown');
    }
  });
}

// Das gesicherte Blish-Profil zurueckspielen.
const btnBlishRestore = document.getElementById('btnBlishRestore');
if (btnBlishRestore) {
  btnBlishRestore.addEventListener('click', async () => {
    if (!confirm(t('set.blishRestoreConfirm'))) return;
    const info = document.getElementById('setBlishRestoreInfo');
    try {
      const r = await window.api.restoreBlishProfile();
      if (r && r.ok) {
        if (info) info.textContent = t('set.blishRestoreDone');
        appendLog(t('set.blishRestoreDone'));
      } else {
        if (info) info.textContent = t('set.blishRestoreFailed').replace('{error}', (r && r.fehler) || '?');
      }
    } catch (e) {
      logError('settings.dialog', e);
      if (info) info.textContent = t('set.blishRestoreFailed').replace('{error}', e.message);
    }
  });
}

// Benachrichtigungen sofort umschalten. Die Einstellung wird lokal
// gespeichert und wirkt daher auch ohne "Speichern" im Dialog.
const setNotifications = document.getElementById('setNotifications');
if (setNotifications) {
  setNotifications.addEventListener('change', () => {
    setzeBenachrichtigungen(setNotifications.checked);
  });
}

// Theme-Toggle (Hell/Dunkel)
//
// Wichtig: vorher hat der Knopf nur die Klassen "dark-mode" und
// "light-mode" am <body> gesetzt - und dafuer gab es im CSS keine
// einzige Regel. Der Knopf hat also nichts bewirkt (nur sein Emoji
// hat sich geaendert).
//
// Jetzt schaltet der Knopf zwischen zwei echten Farbsaetzen um. Der
// Modus wird in der theme.json gespeichert (Feld "mode") - er
// ueberlebt damit auch den Neustart.
//
// Wichtig: der Knopf wird erst weiter unten (nach den Theme-Funktionen)
// verdrahtet. Ein Aufruf von setzeThemeModus() an dieser Stelle waere
// ein Zugriff auf DEFAULT_THEME vor seiner Initialisierung - der
// ReferenceError wuerde die ganze Datei abbrechen und damit auch das
// Speichern der Einstellungen.
const btnThemeToggle = document.getElementById('btnThemeToggle');
if (btnThemeToggle) {
  btnThemeToggle.addEventListener('click', async () => {
    const hell = !istHellModus();
    setzeThemeModus(hell ? 'light' : 'dark');
    try {
      await window.api.saveTheme({
        accent: _theme.accent,
        surface: _theme.surface,
        mode: hell ? 'light' : 'dark'
      });
    } catch (e) { logError('settings.dialog', e); }
  });
}

// Den API-Schluessel pruefen und die Zeichen abfragen.
//
// Wichtig: ein falscher Schluessel zeigte bisher einfach eine leere
// Zeichenliste. Man konnte nicht unterscheiden, ob der Schluessel
// falsch ist oder das Netz fehlt.
const btnApiTest = document.getElementById('btnApiTest');
if (btnApiTest) {
  btnApiTest.addEventListener('click', async () => {
    const info = document.getElementById('setApiTestInfo');
    try {
      const r = await window.api.apiCharacters();
      if (r && r.ok) {
        if (info) info.textContent = t('set.apiOk').replace('{count}', (r.characters || []).length);
        appendLog(t('set.apiOk').replace('{count}', (r.characters || []).length));
      } else {
        if (info) info.textContent = t('set.apiFailed') + ' ' + ((r && r.error) || '');
        appendLog(t('set.apiFailed') + ' ' + ((r && r.error) || ''));
      }
    } catch (e) {
      if (info) info.textContent = t('set.apiFailed') + ' ' + e.message;
    }
  });
}

const btnApiCharacters = document.getElementById('btnApiCharacters');
if (btnApiCharacters) {
  btnApiCharacters.addEventListener('click', async () => {
    const info = document.getElementById('setApiCharsInfo');
    try {
      const r = await window.api.apiCharacters();
      if (r && r.ok && (r.characters || []).length) {
        const namen = r.characters.map(c => c.name
          + (c.level ? ' (Level ' + c.level + ')' : '')
          + (c.world ? ', ' + c.world : '')).join(' | ');
        if (info) info.textContent = namen;
        // Wichtig: die Zeichen merken. Nur so stehen sie spaeter auf
        // den Konto-Karten - und nur so kann der Konto-Dialog die
        // Liste anbieten.
        window.apiCharacters = r.characters;
        try { fuelleCharakterListe(); }  catch (e) { logError('settings.speichern', e); }
        try { await ladeApiZeichen(); renderAccounts(); }  catch (e) { logError('settings.speichern', e); }
      } else {
        if (info) info.textContent = t('set.apiFailed') + ' ' + ((r && r.error) || t('set.apiNoCharacters'));
      }
    } catch (e) {
      if (info) info.textContent = t('set.apiFailed') + ' ' + e.message;
    }
  });
}

// Die Kontenliste als CSV.
const btnExportAccountsCsv = document.getElementById('btnExportAccountsCsv');
if (btnExportAccountsCsv) {
  btnExportAccountsCsv.addEventListener('click', async () => {
    const info = document.getElementById('setExportAccountsCsvInfo');
    try {
      const r = await window.api.exportAccountsCsv();
      if (r && r.ok) {
        if (info) info.textContent = t('set.csvDone').replace('{file}', r.datei);
        appendLog(t('set.csvDone').replace('{file}', r.datei));
      } else {
        if (info) info.textContent = t('set.csvFailed');
      }
    } catch (e) {
      if (info) info.textContent = t('set.csvFailed') + ' ' + e.message;
    }
  });
}

// API-Schluessel kopieren (ohne ihn anzuzeigen)
const btnCopyApiKey = document.getElementById('btnCopyApiKey');
if (btnCopyApiKey) {
  btnCopyApiKey.addEventListener('click', async () => {
    try {
      const cfg = config || await window.api.getConfig();
      const key = cfg && cfg.apiKey;
      if (!key) {
        appendLog(t('msg.noApiKey'));
        return;
      }
      await window.api.copyText(key);
      appendLog(t('msg.apiKeyCopied'));
    } catch (e) {
      appendLog(t('msg.copyFailed') + e.message);
    }
  });
}

// Die Zeichen des Kontos werden ueber den Knopf "Zeichen abfragen"
// geholt (siehe oben). Der zweite Knopf ist damit ueberfluessig -
// er stand als zweite Schaltflaeche im Dialog.
//
// Wichtig: die Zeichenliste fuellt damit auch die Auswahl im
// Konto-Dialog - der gespielte Charakter laesst sich so zuordnen.

// Die Auswahlliste der Charaktere fuellen (fuer den Konto-Dialog).
function fuelleCharakterListe() {
  const liste = document.getElementById('accCharacterList');
  if (!liste) return;
  const zeichen = (window.apiCharacters || []);
  liste.innerHTML = zeichen.map(c => `<option value="${esc(c.name)}"></option>`).join('');
}
// Den Einrichtungsassistenten erneut starten (z.B. wenn das Spiel
// woanders liegt). Der Assistent laeuft beim ersten Start automatisch,
// dieser Knopf ist fuer den Fall, dass etwas nicht stimmt.
const btnSetupWizard = document.getElementById('btnSetupWizard');
if (btnSetupWizard) {
  btnSetupWizard.addEventListener('click', () => {
    modalSchliessen(document.getElementById('settingsModal'));
    setupOeffnen();
  });
}

// Wichtig: beim Abbrechen werden die Farben zurueckgesetzt.
//
// Die Farbfelder wirken sofort (das ist angenehm, man sieht die
// Wirkung). Wird der Dialog abgebrochen, bleiben die neuen Farben
// aber im Bildschirm stehen, waehrend die theme.json die alten
// enthaelt - nach dem Neustart ist die Farbe weg. Der Nutzer hielt
// die Aenderung fuer uebernommen.
document.getElementById('setCancel').addEventListener('click', () => {
  try {
    window.api.loadTheme().then((t) => {
      if (t && t.theme) {
        if (t.theme.mode) setzeThemeModus(t.theme.mode);
        applyTheme(t.theme);
      }
    }).catch((e) => logError('settings.dialog', e));
  } catch (e) { logError('settings.dialog', e); }
  modalSchliessen(document.getElementById('settingsModal'));
});
// Nach window legen, damit die anderen Dateien die Funktionen finden.
//
// Wichtig: Die Dateien teilen sich den globalen Scope. Ohne das
// waeren die Funktionen nach der Aufteilung unerreichbar.
if (typeof window !== 'undefined') {
  /* __exportiert */
  window.fuelleCharakterListe = fuelleCharakterListe;
  window.legeSicherungAn = legeSicherungAn;
}
