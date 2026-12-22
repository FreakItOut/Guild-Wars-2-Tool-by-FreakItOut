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
        backupStatusNeuLaden();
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
      const wenc = /\.wenc$/i.test(datei) || (meta && meta.typ === 'wenc');
      if (meta && meta.verschluesselt && !wenc) {
        passwort = await fragePasswort(t('set.backupPassphraseRestore')) || '';
        if (!passwort) return;
      }
      const vorschau = await backupVorschauVorRestore(datei, passwort, info);
      if (!vorschau || !vorschau.ok) return;
      const r = await window.api.restoreBackup(datei, passwort, '');
      if (r && r.ok) {
        const text = t('set.backupRestored').replace('{count}', r.dateien);
        if (info) info.textContent = text;
        appendLog(text);
        try { config = await window.api.getConfig(); renderAccounts(); } catch (e) { logError('settings.sicherung', e); }
        try { fuelleAuswahllisten(); } catch (e) { /* egal */ }
        backupStatusNeuLaden();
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
      const profilFeld = document.getElementById('setRestoreProfil');
      const profil = profilFeld ? String(profilFeld.value || '') : '';
      // Verschluesselte Sicherungen brauchen das Passwort. Es wird
      // nur durchgereicht, nicht gespeichert.
      let passwort = '';
      const wenc = /\.wenc$/i.test(ordner) || treffer.typ === 'wenc';
      if (treffer.verschluesselt && !wenc) {
        passwort = await fragePasswort(t('set.backupPassphraseRestore')) || '';
        if (!passwort) return;
      }
      const vorschau = await backupVorschauVorRestore(ordner, passwort, info);
      if (!vorschau || !vorschau.ok) return;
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
        backupStatusNeuLaden();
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
// Aufbewahrungsgrenzen und Warnschwelle pruefen/normalisieren.
function backupGrenzenNormalisieren(roh) {
  const c = roh && typeof roh === 'object' ? roh : {};
  const zahl = (wert, standard) => {
    if (wert === undefined || wert === null || String(wert).trim() === '') return standard;
    const n = Number(wert);
    return Number.isFinite(n) ? n : NaN;
  };
  const alter = zahl(c.backupMaxAgeDays, 0);
  const groesse = zahl(c.backupMaxTotalMb, 0);
  const warnung = zahl(c.backupWarnDays, 14);
  return {
    backupMaxAgeDays: (Number.isInteger(alter) && (alter === 0 || (alter >= 1 && alter <= 365))) ? alter : 0,
    backupMaxTotalMb: (Number.isInteger(groesse) && (groesse === 0 || (groesse >= 100 && groesse <= 100000))) ? groesse : 0,
    backupWarnDays: (Number.isInteger(warnung) && (warnung === 0 || (warnung >= 1 && warnung <= 365))) ? warnung : 14,
  };
}

function backupGrenzenPruefen(roh) {
  const c = roh && typeof roh === 'object' ? roh : {};
  const zahl = (wert) => {
    if (wert === undefined || wert === null || String(wert).trim() === '') return NaN;
    return Number(wert);
  };
  const alter = zahl(c.backupMaxAgeDays);
  if (!Number.isInteger(alter) || !(alter === 0 || (alter >= 1 && alter <= 365))) {
    return { ok: false, feld: 'setBackupMaxAgeDays', key: 'set.backupLimitsInvalid', hinweis: 'set.backupMaxAgeDaysHint' };
  }
  const groesse = zahl(c.backupMaxTotalMb);
  if (!Number.isInteger(groesse) || !(groesse === 0 || (groesse >= 100 && groesse <= 100000))) {
    return { ok: false, feld: 'setBackupMaxTotalMb', key: 'set.backupLimitsInvalid', hinweis: 'set.backupMaxTotalMbHint' };
  }
  const warnung = zahl(c.backupWarnDays);
  if (!Number.isInteger(warnung) || !(warnung === 0 || (warnung >= 1 && warnung <= 365))) {
    return { ok: false, feld: 'setBackupWarnDays', key: 'set.backupLimitsInvalid', hinweis: 'set.backupWarnDaysHint' };
  }
  return { ok: true, feld: '', key: '', hinweis: '' };
}

function backupGrenzenFormularPruefen() {
  return backupGrenzenPruefen({
    backupMaxAgeDays: (document.getElementById('setBackupMaxAgeDays') || {}).value,
    backupMaxTotalMb: (document.getElementById('setBackupMaxTotalMb') || {}).value,
    backupWarnDays: (document.getElementById('setBackupWarnDays') || {}).value,
  });
}

function backupStatusNeuLaden() {
  try {
    if (typeof ladeBackupStatus === 'function') ladeBackupStatus(true);
  } catch (e) { /* Statusanzeige ist optional */ }
}

function ladeSicherungFelder() {
  const cfg = (typeof config !== 'undefined' && config) ? config : {};
  const aktiv = document.getElementById('setBackupScheduleEnabled');
  if (aktiv) aktiv.checked = !!cfg.backupScheduleEnabled;
  const tage = document.getElementById('setBackupScheduleDays');
  if (tage) {
    const n = Number(cfg.backupScheduleDays);
    tage.value = String((Number.isInteger(n) && n >= 1 && n <= 14) ? n : 1);
  }
  const grenzen = backupGrenzenNormalisieren(cfg);
  const alterFeld = document.getElementById('setBackupMaxAgeDays');
  if (alterFeld) alterFeld.value = String(grenzen.backupMaxAgeDays);
  const groesseFeld = document.getElementById('setBackupMaxTotalMb');
  if (groesseFeld) groesseFeld.value = String(grenzen.backupMaxTotalMb);
  const warnFeld = document.getElementById('setBackupWarnDays');
  if (warnFeld) warnFeld.value = String(grenzen.backupWarnDays);
  const autoEnc = document.getElementById('setBackupEncryptAuto');
  if (autoEnc) autoEnc.checked = cfg.backupEncryptAuto !== false;
  if (typeof backupCloudHinweisAktualisieren === 'function') backupCloudHinweisAktualisieren();
}

function sammleSicherungFelder() {
  const aktiv = document.getElementById('setBackupScheduleEnabled');
  const tageFeld = document.getElementById('setBackupScheduleDays');
  const n = Number(tageFeld ? tageFeld.value : 1);
  const grenzen = backupGrenzenNormalisieren({
    backupMaxAgeDays: (document.getElementById('setBackupMaxAgeDays') || {}).value,
    backupMaxTotalMb: (document.getElementById('setBackupMaxTotalMb') || {}).value,
    backupWarnDays: (document.getElementById('setBackupWarnDays') || {}).value,
  });
  const autoEnc = document.getElementById('setBackupEncryptAuto');
  return {
    backupScheduleEnabled: !!(aktiv && aktiv.checked),
    backupScheduleDays: (Number.isInteger(n) && n >= 1 && n <= 14) ? n : 1,
    backupMaxAgeDays: grenzen.backupMaxAgeDays,
    backupMaxTotalMb: grenzen.backupMaxTotalMb,
    backupWarnDays: grenzen.backupWarnDays,
    backupEncryptAuto: autoEnc ? !!autoEnc.checked : true,
  };
}

// Die Sicherungsliste als Datei exportieren (Dialog im Hauptprozess).
const btnBackupExport = document.getElementById('btnBackupExport');
if (btnBackupExport) {
  btnBackupExport.addEventListener('click', async () => {
    const info = document.getElementById('setBackupExportInfo');
    if (info) info.textContent = '';
    if (!window.api || typeof window.api.backupExportListe !== 'function') {
      if (info) info.textContent = t('set.backupExportFailed').replace('{error}', '?');
      return;
    }
    try {
      const r = await window.api.backupExportListe();
      if (r && r.ok) {
        const text = t('set.backupExportDone')
          .replace('{count}', r.anzahl === undefined || r.anzahl === null ? 0 : r.anzahl)
          .replace('{path}', r.pfad || '');
        if (info) info.textContent = text;
        appendLog(text);
      } else if (r && r.abgebrochen) {
        if (info) info.textContent = t('set.backupExportCanceled');
      } else if (info) {
        info.textContent = t('set.backupExportFailed').replace('{error}', (r && (r.fehler || r.error)) || '?');
      }
    } catch (e) {
      logError('settings.sicherung', e);
      if (info) info.textContent = t('set.backupExportFailed').replace('{error}', (e && e.message) || String(e));
    }
  });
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
    backupStatusNeuLaden();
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
    backupStatusNeuLaden();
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
  window.backupGrenzenNormalisieren = backupGrenzenNormalisieren;
  window.backupGrenzenPruefen = backupGrenzenPruefen;
  window.backupGrenzenFormularPruefen = backupGrenzenFormularPruefen;
  window.backupStatusNeuLaden = backupStatusNeuLaden;
  window.ladeSicherungFelder = ladeSicherungFelder;
  window.sammleSicherungFelder = sammleSicherungFelder;
  window.starteBackupSelftest = starteBackupSelftest;
  window.starteVollExport = starteVollExport;
  window.starteVollImport = starteVollImport;
}
