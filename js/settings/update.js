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
  // Abbrechen-Knopf nur waehrend des Downloads anzeigen. Ein dauerhaft
  // unsichtbarer Knopf im Einstellungsdialog irritiert die Layout-Tests
  // (und den Nutzer).
  let abbrechen = document.getElementById('btnUpdateCancel');
  if (abbrechen) abbrechen.remove();
  const leiste = document.getElementById('setUpdateAktionen');
  if (leiste) {
    abbrechen = document.createElement('button');
    abbrechen.type = 'button';
    abbrechen.id = 'btnUpdateCancel';
    abbrechen.className = 'btn btn-sm';
    abbrechen.textContent = t('set.updateCancel');
    abbrechen.addEventListener('click', async () => {
      try { await window.api.cancelUpdate(); } catch (e) { logError('settings.update', e); }
    });
    leiste.appendChild(abbrechen);
  }
  info.textContent = t('set.updateDownloading');
  try {
    const r = await window.api.downloadUpdate();
    if (!r || !r.ok) {
      if (r && r.fehler === 'abgebrochen') {
        info.textContent = t('set.updateCanceled');
      } else if (r && r.fehler === 'kein-platz') {
        info.textContent = t('set.updateNoSpace');
      } else {
        info.textContent = t('set.updateFailed').replace('{error}', (r && r.fehler) || '?');
      }
      return;
    }
    info.textContent = t('set.updateDownloaded');
  } catch (e) {
    logError('settings.update', e);
    info.textContent = t('set.updateFailed').replace('{error}', e.message);
  } finally {
    if (abbrechen && abbrechen.parentNode) abbrechen.remove();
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
// Fortschritt aus dem Hauptprozess.
if (window.api && typeof window.api.onUpdateProgress === 'function') {
  window.api.onUpdateProgress((d) => {
    const info = document.getElementById('setUpdateInfo');
    if (!info || !d) return;
    const mb = (n) => (Math.round(Number(n || 0) / 1048576 * 10) / 10).toFixed(1);
    info.textContent = t('set.updateProgress')
      .replace('{percent}', d.prozent || 0)
      .replace('{received}', mb(d.empfangen))
      .replace('{total}', mb(d.gesamt));
  });
}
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
