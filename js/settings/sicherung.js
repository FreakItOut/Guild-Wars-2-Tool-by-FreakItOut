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

// ============================================================
// Daten/Sicherung: Plane, Selbsttest, Komplett-Export/Import
// ============================================================
function ladeSicherungFelder() {
  const cfg = (typeof config !== 'undefined' && config) ? config : {};
  const aktiv = document.getElementById('setBackupScheduleEnabled');
  if (aktiv) aktiv.checked = !!cfg.backupScheduleEnabled;
  const tage = document.getElementById('setBackupScheduleDays');
  if (tage) {
    const n = Number(cfg.backupScheduleDays);
    tage.value = String((Number.isInteger(n) && n >= 1 && n <= 14) ? n : 1);
  }
}

function sammleSicherungFelder() {
  const aktiv = document.getElementById('setBackupScheduleEnabled');
  const tageFeld = document.getElementById('setBackupScheduleDays');
  const n = Number(tageFeld ? tageFeld.value : 1);
  return {
    backupScheduleEnabled: !!(aktiv && aktiv.checked),
    backupScheduleDays: (Number.isInteger(n) && n >= 1 && n <= 14) ? n : 1,
  };
}

async function starteBackupSelftest() {
  const info = document.getElementById('setBackupSelftestInfo');
  const knopf = document.getElementById('btnBackupSelftest');
  if (info) info.textContent = t('set.backupSelftestRunning');
  if (knopf) knopf.disabled = true;
  try {
    if (!window.api || typeof window.api.backupSelftest !== 'function') {
      if (info) info.textContent = t('set.backupSelftestFailed').replace('{error}', '?');
      return;
    }
    const r = await window.api.backupSelftest();
    if (r && r.ok === false && r.fehler) {
      if (info) info.textContent = t('set.backupSelftestFailed').replace('{error}', r.fehler);
      return;
    }
    const ok = Number(r && r.ok) || 0;
    const gesamt = Number(r && r.gesamt) || 0;
    if (!info) return;
    let text = t('set.backupSelftestResult').replace('{ok}', ok).replace('{gesamt}', gesamt);
    if (r && Array.isArray(r.fehler) && r.fehler.length) {
      const liste = r.fehler.slice(0, 3)
        .map(f => ((f && f.name) || '?') + ': ' + ((f && f.grund) || '?'))
        .join('; ');
      const rest = r.fehler.length > 3 ? ' (+' + (r.fehler.length - 3) + ')' : '';
      text += ' - ' + t('set.backupSelftestErrors').replace('{list}', liste + rest).slice(0, 220);
    }
    if (r && r.uebersprungen) {
      text += ' - ' + t('set.backupSelftestSkipped').replace('{count}', r.uebersprungen);
    }
    info.textContent = text;
  } catch (e) {
    logError('settings.sicherung', e);
    if (info) info.textContent = t('set.backupSelftestFailed').replace('{error}', (e && e.message) || String(e));
  } finally {
    if (knopf) knopf.disabled = false;
  }
}

async function starteVollExport() {
  const info = document.getElementById('setVollInfo');
  if (info) info.textContent = '';
  const r = await passwortDialog({
    titel: t('pass.titleSave'),
    text: t('pass.exportText'),
    modus: 'zwei',
    onSubmit: async (w) => {
      if (!window.api || typeof window.api.vollExport !== 'function') return { ok: false, fehler: 'unbekannt' };
      if (info) info.textContent = t('set.vollExportRunning');
      const res = await window.api.vollExport(w.passwort);
      if (info) info.textContent = '';
      if (res && res.abgebrochen) return { ok: false, abgebrochen: true };
      if (res && res.ok) return { ok: true, wert: res };
      return { ok: false, fehler: (res && res.fehler) || 'unbekannt' };
    },
  });
  if (r && r.ok && r.wert) {
    const text = t('set.vollExportDone').replace('{path}', r.wert.pfad || '');
    if (info) info.textContent = text;
    appendLog(text);
  }
}

async function starteVollImport() {
  const info = document.getElementById('setVollInfo');
  if (info) info.textContent = '';
  const r = await passwortDialog({
    titel: t('pass.titleImport'),
    text: t('pass.importText'),
    modus: 'eins',
    onSubmit: async (w) => {
      if (!window.api || typeof window.api.vollImport !== 'function') return { ok: false, fehler: 'unbekannt' };
      const res = await window.api.vollImport(w.passwort);
      if (res && res.abgebrochen) return { ok: false, abgebrochen: true };
      if (res && res.ok) return { ok: true, wert: res };
      return { ok: false, fehler: (res && res.fehler) || 'unbekannt' };
    },
  });
  if (r && r.ok && r.wert) {
    const anzahl = r.wert.anzahlKonten;
    const text = t('set.vollImportDone').replace('{count}', anzahl === undefined ? '?' : anzahl);
    if (info) info.textContent = text;
    appendLog(text);
    try {
      config = await window.api.getConfig();
      renderAccounts();
    } catch (e) { logError('settings.sicherung', e); }
  }
}

const btnBackupSelftest = document.getElementById('btnBackupSelftest');
if (btnBackupSelftest) btnBackupSelftest.addEventListener('click', starteBackupSelftest);
const btnVollExport = document.getElementById('btnVollExport');
if (btnVollExport) btnVollExport.addEventListener('click', starteVollExport);
const btnVollImport = document.getElementById('btnVollImport');
if (btnVollImport) btnVollImport.addEventListener('click', starteVollImport);

// Nach window legen, damit die anderen Dateien die Funktionen finden.
if (typeof window !== 'undefined') {
  /* __exportiert */
  window.ladeSicherungFelder = ladeSicherungFelder;
  window.sammleSicherungFelder = sammleSicherungFelder;
  window.starteBackupSelftest = starteBackupSelftest;
  window.starteVollExport = starteVollExport;
  window.starteVollImport = starteVollImport;
}
