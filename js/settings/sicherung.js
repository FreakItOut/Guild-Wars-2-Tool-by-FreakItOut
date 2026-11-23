// ============================================================
// Sicherungen: Ordner, Wiederherstellen, Aus Datei
// ============================================================

// Den Sicherungsordner waehlen.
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
        try { fuelleAuswahllisten(); } catch (e) { logError('settings.sicherung', e); }
      } else if (r && !r.abgebrochen && info) {
        info.textContent = t('set.backupFailed').replace('{error}', r.fehler || '?');
      }
    } catch (e) {
      logError('settings.sicherung', e);
      if (info) info.textContent = t('set.backupFailed').replace('{error}', e.message);
    }
  });
}

// Eine Sicherung aus einer beliebigen Datei wiederherstellen.
const btnRestoreFromFile = document.getElementById('btnRestoreFromFile');
if (btnRestoreFromFile) {
  btnRestoreFromFile.addEventListener('click', async () => {
    const info = document.getElementById('setRestoreBackupInfo');
    try {
      const auswahl = await window.api.chooseBackupFile();
      if (!auswahl || !auswahl.ok) return;
      const datei = auswahl.datei;
      const meta = await window.api.listBackupProfiles(datei);
      let passwort = '';
      if (meta && meta.verschluesselt) {
        passwort = await fragePasswort(t('set.backupPassphraseRestore')) || '';
        if (!passwort) return;
      }
      if (!confirm(t('set.restoreBackupConfirm'))) return;
      const r = await window.api.restoreBackup(datei, passwort, '');
      if (r && r.ok) {
        const text = t('set.backupRestored').replace('{count}', r.dateien);
        if (info) info.textContent = text;
        appendLog(text);
        try { config = await window.api.getConfig(); renderAccounts(); } catch (e) { logError('settings.sicherung', e); }
        try { fuelleAuswahllisten(); } catch (e) { /* egal */ }
      } else {
        const text = r && r.code === 'GW2_LAEUFT'
          ? t('set.backupGw2Running')
          : t('set.backupRestoreFailed') + ': ' + ((r && r.fehler) || '');
        if (info) info.textContent = text;
      }
    } catch (e) {
      logError('settings.sicherung', e);
      if (info) info.textContent = t('set.backupRestoreFailed') + ': ' + e.message;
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
      const treffer = sicherungen.find(s => s.ordner === gewaehlt);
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
      const r = await window.api.restoreBackup(ordner, passwort, profil);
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
        try { config = await window.api.getConfig(); renderAccounts(); } catch (e) { logError('settings.sicherung', e); }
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
      logError('settings.sicherung', e);
      if (info) info.textContent = t('set.backupRestoreFailed') + ': ' + e.message;
    }
  });
}

// Nach window legen, damit die anderen Dateien die Funktionen finden.
if (typeof window !== 'undefined') {
  /* __exportiert */
}
