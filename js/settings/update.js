// ============================================================
// Updates
// ============================================================

// ============================================================
// Update
// ============================================================
// Der Update-Check laeuft im Hauptprozess (electron/update.js). Der
// Renderer fragt nur den Status ab und gibt den Startpunkt vor.
//
// Wichtig: Der portable Build kann sich nicht selbst aktualisieren.
// Deshalb wird in dem Fall die Release-Seite angeboten.
let _updateVerfuegbar = null;

async function pruefeUpdate() {
  const info = document.getElementById('setUpdateInfo');
  const aktionen = document.getElementById('setUpdateAktionen');
  if (!info) return;
  info.textContent = t('set.updateChecking');
  try {
    const r = await window.api.checkUpdate();
    if (!r || !r.ok) {
      info.textContent = t('set.updateFailed').replace('{error}', (r && r.fehler) || '?');
      return;
    }
    if (!r.verfuegbar) {
      _updateVerfuegbar = null;
      if (aktionen) aktionen.style.display = 'none';
      // Der Build kann sich nicht selbst aktualisieren - dann gibt
      // es nur den Weg ueber die Release-Seite.
      info.textContent = r.grund === 'nichtUpdateFaehig'
        ? t('set.updateNotSupported')
        : t('set.updateNone');
      return;
    }
    _updateVerfuegbar = r;
    if (aktionen) aktionen.style.display = 'flex';
    info.textContent = t('set.updateAvailable').replace('{version}', r.version || '?');
  } catch (e) {
    logError('settings.update', e);
    info.textContent = t('set.updateFailed').replace('{error}', e.message);
  }
}

async function ladeUpdateHerunter() {
  const info = document.getElementById('setUpdateInfo');
  if (!info) return;
  info.textContent = t('set.updateDownloading');
  try {
    const r = await window.api.downloadUpdate();
    if (!r || !r.ok) {
      info.textContent = t('set.updateFailed').replace('{error}', (r && r.fehler) || '?');
      return;
    }
    info.textContent = t('set.updateDownloaded');
  } catch (e) {
    logError('settings.update', e);
    info.textContent = t('set.updateFailed').replace('{error}', e.message);
  }
}

async function installiereUpdate() {
  const info = document.getElementById('setUpdateInfo');
  if (!info) return;
  try {
    const r = await window.api.installUpdate();
    if (!r || !r.ok) {
      // "manuell" heisst: es gibt nur die ZIP-Datei. Dann ist die
      // Release-Seite der richtige Weg - keine Fehlermeldung.
      info.textContent = (r && r.fehler === 'manuell')
        ? t('set.updateManual')
        : t('set.updateFailed').replace('{error}', (r && r.fehler) || '?');
      return;
    }
    info.textContent = t('set.updateInstalled');
  } catch (e) {
    logError('settings.update', e);
    info.textContent = t('set.updateFailed').replace('{error}', e.message);
  }
}

const btnUpdateCheck = document.getElementById('btnUpdateCheck');
if (btnUpdateCheck) btnUpdateCheck.addEventListener('click', pruefeUpdate);
const btnUpdateDownload = document.getElementById('btnUpdateDownload');
if (btnUpdateDownload) btnUpdateDownload.addEventListener('click', ladeUpdateHerunter);
const btnUpdateInstall = document.getElementById('btnUpdateInstall');
if (btnUpdateInstall) btnUpdateInstall.addEventListener('click', installiereUpdate);
const btnUpdateReleases = document.getElementById('btnUpdateReleases');
if (btnUpdateReleases) {
  btnUpdateReleases.addEventListener('click', () => {
    try { window.api.openReleases(); } catch (e) { logError('settings.update', e); }
  });
}
// Nach window legen, damit die anderen Dateien die Funktionen finden.
//
// Wichtig: Die Dateien teilen sich den globalen Scope. Ohne das
// waeren die Funktionen nach der Aufteilung unerreichbar.
if (typeof window !== 'undefined') {
  /* __exportiert */
  window.installiereUpdate = installiereUpdate;
  window.ladeUpdateHerunter = ladeUpdateHerunter;
  window.pruefeUpdate = pruefeUpdate;
}
