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
let _updateRollbackInfo = null;
let _updateGeladen = false;

// Kanal-Auswahl und Beta-Hinweis laden/aktualisieren.
function zeigeBetaHinweis() {
  const sel = document.getElementById('setUpdateChannel');
  const hinweis = document.getElementById('setUpdateBetaHint');
  if (!hinweis) return;
  hinweis.style.display = (sel && sel.value === 'beta') ? '' : 'none';
}

function sammleUpdateFelder() {
  const sel = document.getElementById('setUpdateChannel');
  const auto = document.getElementById('setUpdateAutoDownload');
  return {
    updateChannel: (sel && sel.value === 'beta') ? 'beta' : 'stable',
    updateAutoDownload: !!(auto && auto.checked),
  };
}

// Sichtbarer Zustand "Update geladen" und aktiver Installieren-Knopf.
function updateGeladenAnzeigen(an, text) {
  _updateGeladen = !!an;
  const hinweis = document.getElementById('setUpdateGeladen');
  if (hinweis) {
    hinweis.style.display = an ? '' : 'none';
    if (an && typeof text === 'string') hinweis.textContent = text;
  }
  const install = document.getElementById('btnUpdateInstall');
  if (install) {
    install.disabled = !an;
    if (an) install.style.display = '';
  }
  if (an) {
    const aktionen = document.getElementById('setUpdateAktionen');
    if (aktionen) aktionen.style.display = 'flex';
  }
}

// Update-Status neu laden (z. B. nach einem automatischen Download).
async function updateStatusAktualisieren(zeigeMeldung) {
  const cfg = (typeof config !== 'undefined' && config) ? config : {};
  let neu = null;
  try {
    if (typeof window !== 'undefined' && window.api && typeof window.api.getConfig === 'function') {
      neu = await window.api.getConfig();
    }
  } catch (e) { logError('settings.update', e); }
  if (neu && typeof neu === 'object') {
    config = Object.assign({}, cfg, neu);
  }
  const aktuell = (typeof config !== 'undefined' && config) ? config : cfg;
  _updateGeladen = !!(aktuell && aktuell.updateDownloaded);
  updateGeladenAnzeigen(_updateGeladen);
  if (zeigeMeldung) {
    const info = document.getElementById('setUpdateInfo');
    if (info) {
      info.textContent = _updateGeladen
        ? t('set.updateDownloadedReady')
        : t('set.updateReloadDone');
    }
  }
  return _updateGeladen;
}

async function ladeUpdateRollbackInfo() {
  const btn = document.getElementById('btnUpdateRollback');
  if (!btn) return null;
  if (typeof window === 'undefined' || !window.api || typeof window.api.updateRollbackInfo !== 'function') {
    btn.style.display = 'none';
    _updateRollbackInfo = null;
    return null;
  }
  try {
    const r = await window.api.updateRollbackInfo();
    _updateRollbackInfo = r && r.verfuegbar ? r : null;
    if (_updateRollbackInfo) {
      btn.style.display = '';
      btn.title = _updateRollbackInfo.version
        ? t('set.updateRollbackAvailable').replace('{version}', _updateRollbackInfo.version)
        : '';
    } else {
      btn.style.display = 'none';
      btn.title = '';
    }
  } catch (e) {
    logError('settings.update', e);
    btn.style.display = 'none';
    _updateRollbackInfo = null;
  }
  return _updateRollbackInfo;
}

function ladeUpdateFelder() {
  const cfg = (typeof config !== 'undefined' && config) ? config : {};
  const sel = document.getElementById('setUpdateChannel');
  if (sel) sel.value = cfg.updateChannel === 'beta' ? 'beta' : 'stable';
  const auto = document.getElementById('setUpdateAutoDownload');
  if (auto) auto.checked = !!cfg.updateAutoDownload;
  _updateGeladen = !!cfg.updateDownloaded;
  updateGeladenAnzeigen(_updateGeladen);
  const info = document.getElementById('setUpdateInfo');
  if (info && _updateGeladen) info.textContent = t('set.updateDownloadedReady');
  const skip = document.getElementById('btnUpdateSkip');
  if (skip) skip.style.display = _updateVerfuegbar ? '' : 'none';
  zeigeBetaHinweis();
  ladeUpdateRollbackInfo();
}

function zeigeUpdateAktionen(an) {
  const zeigen = !!(an || _updateGeladen);
  const aktionen = document.getElementById('setUpdateAktionen');
  if (aktionen) aktionen.style.display = zeigen ? 'flex' : 'none';
  const skip = document.getElementById('btnUpdateSkip');
  if (skip) skip.style.display = an ? '' : 'none';
}

async function pruefeUpdate(manuell) {
  const info = document.getElementById('setUpdateInfo');
  if (!info) return;
  info.textContent = t('set.updateChecking');
  try {
    const opts = { manuell: true };
    const r = await window.api.checkUpdate(opts);
    if (!r || !r.ok) {
      zeigeUpdateAktionen(false);
      info.textContent = t('set.updateFailed').replace('{error}', (r && r.fehler) || '?');
      return;
    }
    const cfg = (typeof config !== 'undefined' && config) ? config : {};
    if (r.uebersprungen || r.grund === 'uebersprungen') {
      _updateVerfuegbar = null;
      zeigeUpdateAktionen(false);
      info.textContent = t('set.updateSkipped')
        .replace('{version}', r.version || cfg.skipUpdateVersion || '?');
      return;
    }
    if (!r.verfuegbar) {
      _updateVerfuegbar = null;
      zeigeUpdateAktionen(false);
      // Der Build kann sich nicht selbst aktualisieren - dann gibt
      // es nur den Weg ueber die Release-Seite.
      info.textContent = r.grund === 'nichtUpdateFaehig'
        ? t('set.updateNotSupported')
        : t('set.updateNone');
      return;
    }
    if (r.version && cfg.skipUpdateVersion && String(cfg.skipUpdateVersion) === String(r.version)) {
      _updateVerfuegbar = null;
      zeigeUpdateAktionen(false);
      info.textContent = t('set.updateSkipped').replace('{version}', r.version);
      return;
    }
    _updateVerfuegbar = r;
    zeigeUpdateAktionen(true);
    info.textContent = t('set.updateAvailable').replace('{version}', r.version || '?');
  } catch (e) {
    logError('settings.update', e);
    zeigeUpdateAktionen(false);
    info.textContent = t('set.updateFailed').replace('{error}', e.message);
  }
}

async function updateVersionUeberspringen() {
  const info = document.getElementById('setUpdateInfo');
  const version = (_updateVerfuegbar && _updateVerfuegbar.version) || '';
  if (!version) return;
  try {
    const neu = await window.api.setConfig({ skipUpdateVersion: version });
    config = Object.assign({}, (typeof config !== 'undefined' && config) ? config : {}, neu || {}, {
      skipUpdateVersion: version,
    });
    _updateVerfuegbar = null;
    zeigeUpdateAktionen(false);
    if (info) info.textContent = t('set.updateSkipped').replace('{version}', version);
    appendLog(t('set.updateSkipped').replace('{version}', version));
  } catch (e) {
    logError('settings.update', e);
    if (info) info.textContent = t('set.updateFailed').replace('{error}', e.message);
  }
}

async function updateRollbackAusfuehren() {
  const info = document.getElementById('setUpdateInfo');
  const ok = (typeof bestaetigenDialog === 'function')
    ? await bestaetigenDialog(t('set.updateRollbackConfirm'))
    : false;
  if (!ok) return;
  if (info) info.textContent = t('set.updateRollbackRunning');
  try {
    if (!window.api || typeof window.api.updateRollback !== 'function') {
      if (info) info.textContent = t('set.updateRollbackFailed').replace('{error}', '?');
      return;
    }
    const r = await window.api.updateRollback();
    if (r && r.ok) {
      if (info) info.textContent = t('set.updateRollbackRunning');
      await ladeUpdateRollbackInfo();
    } else if (info) {
      info.textContent = t('set.updateRollbackFailed').replace('{error}', (r && r.fehler) || '?');
    }
  } catch (e) {
    logError('settings.update', e);
    if (info) info.textContent = t('set.updateRollbackFailed').replace('{error}', e.message);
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
    if (typeof config !== 'undefined' && config) config.updateDownloaded = true;
    updateGeladenAnzeigen(true);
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
if (btnUpdateCheck) btnUpdateCheck.addEventListener('click', () => { pruefeUpdate(true); });
const btnUpdateDownload = document.getElementById('btnUpdateDownload');
if (btnUpdateDownload) btnUpdateDownload.addEventListener('click', ladeUpdateHerunter);
// Fortschritt aus dem Hauptprozess. Meldet das Backend einen fertigen
// (auch automatischen) Download, wird der Zustand "Update geladen"
// sichtbar und der Installieren-Knopf aktiv.
if (window.api && typeof window.api.onUpdateProgress === 'function') {
  window.api.onUpdateProgress((d) => {
    if (!d) return;
    const info = document.getElementById('setUpdateInfo');
    const prozent = Number(d.prozent || 0);
    const fertig = d.fertig === true || d.erledigt === true || d.status === 'fertig'
      || d.status === 'downloaded' || d.phase === 'fertig'
      || (d.auto === true && prozent >= 100);
    if (fertig) {
      if (typeof config !== 'undefined' && config) config.updateDownloaded = true;
      updateGeladenAnzeigen(true);
      if (info) info.textContent = t('set.updateDownloadedReady');
      return;
    }
    if (!info) return;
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
const btnUpdateSkip = document.getElementById('btnUpdateSkip');
if (btnUpdateSkip) btnUpdateSkip.addEventListener('click', updateVersionUeberspringen);
const btnUpdateRollback = document.getElementById('btnUpdateRollback');
if (btnUpdateRollback) btnUpdateRollback.addEventListener('click', updateRollbackAusfuehren);
const selUpdateChannel = document.getElementById('setUpdateChannel');
if (selUpdateChannel) selUpdateChannel.addEventListener('change', zeigeBetaHinweis);
const btnUpdateReload = document.getElementById('btnUpdateReload');
if (btnUpdateReload) {
  btnUpdateReload.addEventListener('click', async () => {
    const info = document.getElementById('setUpdateInfo');
    if (info) info.textContent = t('set.updateChecking');
    await updateStatusAktualisieren(true);
    if (info && !_updateGeladen) info.textContent = t('set.updateReloadDone');
  });
}
// Nach window legen, damit die anderen Dateien die Funktionen finden.
//
// Wichtig: Die Dateien teilen sich den globalen Scope. Ohne das
// waeren die Funktionen nach der Aufteilung unerreichbar.
if (typeof window !== 'undefined') {
  /* __exportiert */
  window.installiereUpdate = installiereUpdate;
  window.ladeUpdateFelder = ladeUpdateFelder;
  window.ladeUpdateHerunter = ladeUpdateHerunter;
  window.ladeUpdateRollbackInfo = ladeUpdateRollbackInfo;
  window.pruefeUpdate = pruefeUpdate;
  window.sammleUpdateFelder = sammleUpdateFelder;
  window.updateGeladenAnzeigen = updateGeladenAnzeigen;
  window.updateStatusAktualisieren = updateStatusAktualisieren;
  window.updateRollbackAusfuehren = updateRollbackAusfuehren;
  window.updateVersionUeberspringen = updateVersionUeberspringen;
  window.zeigeBetaHinweis = zeigeBetaHinweis;
  window.zeigeUpdateAktionen = zeigeUpdateAktionen;
}
