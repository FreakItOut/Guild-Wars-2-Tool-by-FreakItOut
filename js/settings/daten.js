// ============================================================
// Ordner, Cache, Sicherung und Papierkorb
// ============================================================

const btnDiagRefresh = document.getElementById('btnDiagRefresh');
if (btnDiagRefresh) btnDiagRefresh.addEventListener('click', ladeDiagnose);
const btnDiagCopy = document.getElementById('btnDiagCopy');
if (btnDiagCopy) {
  btnDiagCopy.addEventListener('click', async () => {
    const pre = document.getElementById('setDiagText');
    const info = document.getElementById('setDiagInfo');
    try {
      await window.api.copyText((pre && pre.textContent) || '');
      if (info) info.textContent = t('set.diagCopied');
    } catch (e) { if (info) info.textContent = t('set.diagFailed').replace('{error}', e.message); }
  });
}
const btnDiagSave = document.getElementById('btnDiagSave');
if (btnDiagSave) {
  btnDiagSave.addEventListener('click', async () => {
    const pre = document.getElementById('setDiagText');
    const info = document.getElementById('setDiagInfo');
    try {
      const r = await window.api.saveDiagnostics((pre && pre.textContent) || '');
      if (info) info.textContent = (r && r.ok)
        ? t('set.diagSaved').replace('{path}', r.pfad || '')
        : (r && r.abgebrochen ? '' : t('set.diagFailed').replace('{error}', (r && r.fehler) || '?'));
    } catch (e) { if (info) info.textContent = t('set.diagFailed').replace('{error}', e.message); }
  });
}

const btnDiagBundle = document.getElementById('btnDiagBundle');
if (btnDiagBundle) {
  btnDiagBundle.addEventListener('click', async () => {
    const pre = document.getElementById('setDiagText');
    const info = document.getElementById('setDiagInfo');
    try {
      const r = await window.api.bundleDiagnostics((pre && pre.textContent) || '');
      if (r && r.ok) {
        if (info) info.textContent = t('set.diagBundled').replace('{path}', r.datei || '');
      } else if (info) {
        info.textContent = t('set.diagFailed').replace('{error}', (r && r.fehler) || '?');
      }
    } catch (e) {
      logError('settings.daten', e);
      if (info) info.textContent = t('set.diagFailed').replace('{error}', e.message);
    }
  });
}

const btnBackupDir = document.getElementById('btnBackupDir');
if (btnBackupDir) {
  btnBackupDir.addEventListener('click', async () => {
    const info = document.getElementById('setCreateBackupInfo');
    try {
      const r = await window.api.chooseBackupDir();
      if (r && r.ok) {
        const feld = document.getElementById('setBackupDir');
        if (feld) feld.textContent = r.ordner || '';
        if (info) info.textContent = t('set.backupDirChanged').replace('{path}', r.ordner || '');
        try { fuelleAuswahllisten(); } catch (e) { logError('settings.daten', e); }
      } else if (r && !r.abgebrochen && info) {
        info.textContent = t('set.backupFailed').replace('{error}', r.fehler || '?');
      }
    } catch (e) {
      logError('settings.daten', e);
      if (info) info.textContent = t('set.backupFailed').replace('{error}', e.message);
    }
  });
}

// Alle Nutzerdaten loeschen.
const btnDeleteAll = document.getElementById('btnDeleteAll');
if (btnDeleteAll) {
  btnDeleteAll.addEventListener('click', async () => {
    const info = document.getElementById('setDiagInfo');
    if (!confirm(t('set.deleteAllConfirm'))) return;
    if (!confirm(t('set.deleteAllConfirm2'))) return;
    try {
      const r = await window.api.deleteAllData('LOESCHEN');
      if (r && r.ok) {
        if (info) info.textContent = t('set.deleteAllDone');
      } else {
        const text = r && r.code === 'GW2_LAEUFT'
          ? t('set.backupGw2Running')
          : t('set.deleteAllFailed').replace('{error}', (r && r.fehler) || '?');
        if (info) info.textContent = text;
      }
    } catch (e) {
      logError('settings.daten', e);
      if (info) info.textContent = t('set.deleteAllFailed').replace('{error}', e.message);
    }
  });
}

// Ordner und Dateien direkt oeffnen.
//
// Wichtig: die Kanaele dafuer lagen seit Anfang an im Preload, wurden
// aber nie benutzt. Der Nutzer musste den Pfad abtippen, um die
// Profile oder das Protokoll zu oeffnen.
async function ordnerOeffnen(pfad) {
  if (!pfad) return;
  try { await window.api.openPath(pfad); }
  catch (e) { showError(t('set.openFailed'), e.message); }
}

const btnOpenProfileDir = document.getElementById('btnOpenProfileDir');
if (btnOpenProfileDir) {
  btnOpenProfileDir.addEventListener('click', () => {
    ordnerOeffnen((document.getElementById('setProfileDir') || {}).value);
  });
}
const btnOpenLocalDir = document.getElementById('btnOpenLocalDir');
if (btnOpenLocalDir) {
  btnOpenLocalDir.addEventListener('click', () => {
    ordnerOeffnen((document.getElementById('setLocalDir') || {}).value);
  });
}
const btnOpenLog = document.getElementById('btnOpenLog');
if (btnOpenLog) {
  btnOpenLog.addEventListener('click', () => {
    const p = (document.getElementById('setLogFile') || {}).value;
    if (!p) return;
    // Die Datei im Explorer markieren - so ist sie gleich sichtbar.
    try { window.api.showInFolder(p); }
    catch (e) { ordnerOeffnen(p); }
  });
}

// Den Speicher der Web-Reiter leeren.
//
// Wichtig: jeder Reiter hat einen eigenen persistierenden Ordner. Auf
// diesem Rechner waren das 840 MB - ohne diese Moeglichkeit war der
// Ballast nur von Hand zu loeschen.
const btnClearWebCache = document.getElementById('btnClearWebCache');
if (btnClearWebCache) {
  btnClearWebCache.addEventListener('click', async () => {
    if (!confirm(t('set.clearWebCacheConfirm'))) return;
    const info = document.getElementById('setClearWebCacheInfo');
    try {
      const liste = (typeof webPartitions === 'function') ? webPartitions() : [];
      const r = await window.api.clearWebCache(liste);
      if (info) info.textContent = t('set.clearWebCacheDone').replace('{count}', r && r.geleert ? r.geleert : 0);
      appendLog(t('set.clearWebCacheDone').replace('{count}', r && r.geleert ? r.geleert : 0));
    } catch (e) {
      logError('settings.dialog', e);
      if (info) info.textContent = t('set.clearWebCacheFailed').replace('{error}', e.message);
    }
  });
}

// Eine Sicherung wiederherstellen.
//
// Wichtig: es gab nur "Sicherung anlegen" - ohne diesen Weg war die
// Sicherung wertlos, weil sie niemand zurueckspielen konnte.
const btnRestoreBackup = document.getElementById('btnRestoreBackup');
if (btnRestoreBackup) {
  btnRestoreBackup.addEventListener('click', async () => {
    const info = document.getElementById('setRestoreBackupInfo');
    try {
      const liste = await window.api.listBackups();
      const sicherungen = (liste && liste.sicherungen) || [];
      if (!sicherungen.length) {
        if (info) info.textContent = t('set.noBackup');
        return;
      }
      // Wichtig: die Auswahl kommt aus dem Listenfeld - Electron hat
      // kein prompt() (es wirft "prompt() is not supported").
      const auswahl = document.getElementById('setBackupListe');
      const gewaehlt = auswahl ? auswahl.value : '';
      if (!gewaehlt) { if (info) info.textContent = t('set.noBackup'); return; }
      const treffer = sicherungen.find(s => s.name === gewaehlt);
      if (!treffer) { if (info) info.textContent = t('set.noBackup'); return; }
      const ordner = treffer.ordner;
      // Wichtig: das ersetzt den aktuellen Stand - deshalb vorher
      // nachfragen.
      if (!confirm(t('set.restoreBackupConfirm'))) return;
      const profilFeld = document.getElementById('setRestoreProfil');
      const profil = profilFeld ? String(profilFeld.value || '') : '';
      // Verschluesselte Sicherungen brauchen das Passwort. Es wird
      // nur durchgereicht, nicht gespeichert.
      let passwort = '';
      if (treffer.verschluesselt) {
        passwort = await fragePasswort(t('set.backupPassphraseRestore')) || '';
        if (!passwort) return;
      }
      const r = await window.api.restoreBackup(ordner, passwort);
      if (r && r.ok) {
        const text = r.nurProfil
          ? t('set.backupRestoredOne').replace('{name}', profil)
          : t('set.backupRestored').replace('{count}', r.dateien);
        if (info) {
          info.textContent = text + (r.geprueft ? ' ' + t('set.backupVerified') : '');
        }
        appendLog(text);
        // Die Config neu laden, damit die Oberflaeche den
        // wiederhergestellten Stand zeigt.
        try { config = await window.api.getConfig(); renderAccounts(); } catch (e) { logError('settings.dialog', e); }
      } else {
        const code = r && r.code;
        const meldung = code === 'PASSWORT_FALSCH'
          ? t('set.backupWrongPass')
          : (code === 'GW2_LAEUFT'
            ? t('set.backupGw2Running')
            : t('set.backupRestoreFailed') + ': ' + ((r && r.fehler) || ''));
        if (info) info.textContent = meldung;
      }
    } catch (e) {
      logError('settings.dialog', e);
      if (info) info.textContent = t('set.backupRestoreFailed') + ': ' + e.message;
    }
  });
}

// Der Papierkorb: geloeschte Konten wiederherstellen.
const btnTrash = document.getElementById('btnTrash');
if (btnTrash) {
  btnTrash.addEventListener('click', async () => {
    const info = document.getElementById('setTrashInfo');
    try {
      const r = await window.api.listTrash();
      const konten = (r && r.konten) || [];
      if (!konten.length) {
        if (info) info.textContent = t('set.trashEmpty');
        return;
      }
      // Wichtig: die Auswahl kommt aus dem Listenfeld (Electron hat
      // kein prompt()).
      const auswahl = document.getElementById('setTrashListe');
      const gewaehlt = auswahl ? auswahl.value : '';
      if (!gewaehlt) { if (info) info.textContent = t('set.trashEmpty'); return; }
      const treffer = konten.find(k => k.name === gewaehlt);
      if (!treffer) { if (info) info.textContent = t('set.trashEmpty'); return; }
      const w = await window.api.restoreAccount(treffer.id);
      if (w && w.ok) {
        if (info) info.textContent = t('set.trashRestored').replace('{name}', treffer.name);
        appendLog(t('set.trashRestored').replace('{name}', treffer.name));
        config = await window.api.getConfig();
        renderAccounts();
      }
    } catch (e) {
      logError('settings.dialog', e);
      if (info) info.textContent = t('err.unknown');
    }
  });
}

// Alle Konten aus dem Papierkorb zurueckholen.
//
// Wichtig: einzeln zurueckholen ist umstaendlich, wenn man
// versehentlich mehrere Konten geloescht hat.
const btnTrashAll = document.getElementById('btnTrashRestoreAll');
if (btnTrashAll) {
  btnTrashAll.addEventListener('click', async () => {
    const info = document.getElementById('setTrashInfo');
    try {
      const r = await window.api.restoreAllAccounts();
      if (r && r.ok) {
        if (info) info.textContent = t('set.trashRestoredAll').replace('{count}', r.anzahl);
        appendLog(t('set.trashRestoredAll').replace('{count}', r.anzahl));
        config = await window.api.getConfig();
        renderAccounts();
        fuelleAuswahllisten();
      } else {
        if (info) info.textContent = t('err.unknown');
      }
    } catch (e) {
      logError('settings.dialog', e);
      if (info) info.textContent = t('err.unknown');
    }
  });
}

// Ein Konto aus dem Papierkorb endgueltig loeschen.
const btnPurgeTrash = document.getElementById('btnPurgeTrash');
if (btnPurgeTrash) {
  btnPurgeTrash.addEventListener('click', async () => {
    const info = document.getElementById('setTrashInfo');
    const auswahl = document.getElementById('setTrashListe');
    const id = auswahl ? auswahl.value : '';
    if (!id) { if (info) info.textContent = t('set.trashEmpty'); return; }
    if (!confirm(t('set.trashPurgeConfirm'))) return;
    try {
      const r = await window.api.purgeAccount(id);
      if (r && r.ok) {
        if (info) info.textContent = t('set.trashPurged');
        appendLog(t('set.trashPurged'));
        config = await window.api.getConfig();
        renderAccounts();
        fuelleAuswahllisten();
      } else if (info) info.textContent = t('err.unknown');
    } catch (e) {
      logError('settings.dialog', e);
      if (info) info.textContent = t('err.unknown');
    }
  });
}

// Alte Papierkorb-Eintraege (aelter als 30 Tage) auf einmal entfernen.
const btnEmptyTrash = document.getElementById('btnEmptyTrash');
if (btnEmptyTrash) {
  btnEmptyTrash.addEventListener('click', async () => {
    const info = document.getElementById('setTrashInfo');
    if (!confirm(t('set.trashEmptyConfirm'))) return;
    try {
      const r = await window.api.emptyTrash();
      if (r && r.ok) {
        const text = t('set.trashEmptied').replace('{count}', r.entfernt || 0);
        if (info) info.textContent = text;
        appendLog(text);
        config = await window.api.getConfig();
        renderAccounts();
        fuelleAuswahllisten();
      } else if (info) info.textContent = t('err.unknown');
    } catch (e) {
      logError('settings.dialog', e);
      if (info) info.textContent = t('err.unknown');
    }
  });
}

// Die alten Protokolldateien laden.
//
// Wichtig: es werden mehrere Dateien aufbewahrt. Bis jetzt
// konnte das Fenster nur den heutigen Tag zeigen.
const btnLoadLogFile = document.getElementById('btnLoadLogFile');
const logListe = document.getElementById('setLogListe');
async function fuelleLogListe() {
  if (!logListe) return;
  try {
    const r = await window.api.listLogFiles();
    const dateien = (r && r.ok && r.dateien) || [];
    if (!dateien.length) {
      logListe.innerHTML = '<option value="">' + esc(t('set.logNoFiles')) + '</option>';
      return;
    }
    logListe.innerHTML = dateien.map(d => '<option value="' + esc(d.datei) + '">'
      // Wichtig: nur das Datum. Der volle Dateiname war so lang, dass
      // das Auswahlfeld die Spalte sprengte und die Knöpfe daneben
      // ueber den Rahmen schoben.
      + esc(d.datei.replace(/^automationsprotokoll-/, '').replace(/\.txt$/, '').replace(/-/g, '.'))
      + ' (' + esc(groesseText(d.groesse)) + ')</option>').join('');
  } catch (e) { logError('settings.dialog', e); }
}
if (btnLoadLogFile) {
  btnLoadLogFile.addEventListener('click', async () => {
    if (!logListe || !logListe.value) return;
    try {
      const r = await window.api.readLogFile2(logListe.value);
      if (r && r.ok) {
        const box = document.getElementById('logBox');
        if (box) box.textContent = r.inhalt;
        appendLog(t('set.logFileLoaded').replace('{file}', r.datei || ''));
      }
    } catch (e) { logError('settings.dialog', e); }
  });
}
// Nach window legen, damit die anderen Dateien die Funktionen finden.
//
// Wichtig: Die Dateien teilen sich den globalen Scope. Ohne das
// waeren die Funktionen nach der Aufteilung unerreichbar.
if (typeof window !== 'undefined') {
  /* __exportiert */
  window.fuelleLogListe = fuelleLogListe;
  window.ordnerOeffnen = ordnerOeffnen;
}
