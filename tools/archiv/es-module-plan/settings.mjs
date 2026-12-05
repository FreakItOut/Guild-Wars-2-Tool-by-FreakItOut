import { esc, logError, appendLog, modalOeffnen, renderAccounts, ladeApiZeichen, modalSchliessen, renderHeatmap, config } from './core.mjs';
import { t, initSprache } from './i18n.mjs';
import { groesseText } from './gemeinsam.mjs';
import { showError, updateRunningBox } from './accounts.mjs';
import { webPartitions } from './browsers.mjs';
import { setzeBenachrichtigungen } from './shortcuts.mjs';
import { setupOeffnen } from './setup.mjs';
import { ladeDashboard } from './uebersicht.mjs';

// ============================================================
// Einstellungen: Modal, Startargumente, Einmessen, Theme
// ============================================================
// Teildatei von renderer.js. Die Dateien teilen sich den globalen
// Scope, deshalb keine Modul-Imports noetig - die Ladereihenfolge
// steht in index.html.

// Die Auswahllisten fuer Sicherung und Papierkorb fuellen.
//
// Wichtig: Electron hat KEIN prompt() - es wirft "prompt() is not
// supported". Vorher stand die Auswahl in einem Textfenster, das
// nie erscheinte: der Papierkorb war tot (ein geloeschtes Konto
// war nicht wiederherstellbar) und die Sicherung konnte nicht
// zurueckgespielt werden. Jetzt steht die Auswahl im Listenfeld.
// Den Namen einer Sicherung kuerzen.
//
// Wichtig: der volle Name ("2026-10-22T13-05-00") war so lang, dass
// das Auswahlfeld die Spalte sprengte und die Knoepfe daneben ueber
// den Rahmen des Abschnitts geschoben wurden.
function kurzSicherungsname(name) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})/.exec(String(name || ''));
  if (!m) return String(name || '');
  return m[3] + '.' + m[2] + '. ' + m[4] + ':' + m[5];
}

function fuelleAuswahllisten(){
  const bListe = document.getElementById('setBackupListe');
  if (bListe) {
    window.api.listBackups().then(l => {
      const sicherungen = (l && l.sicherungen) || [];
      bListe.innerHTML = sicherungen.length
        // Wichtig: der Name wird gekuerzt ("22.10. 13:05" statt
        // "2026-10-22T13-05-00"). Der volle Name war so lang, dass
        // das Auswahlfeld die Spalte sprengte und die Knoepfe daneben
        // ueber den Rahmen schoben.
        ? sicherungen.map(s => `<option value="${esc(s.name)}">${esc(kurzSicherungsname(s.name))}</option>`).join('')
        : `<option value="">${esc(t('set.noBackup'))}</option>`;
    }).catch((e) => {
      bListe.innerHTML = `<option value="">${esc(t('set.noBackup'))}</option>`;
      logError('settings', e);
    });
  }
  const tListe = document.getElementById('setTrashListe');
  if (tListe) {
    window.api.listTrash().then(l => {
      const konten = (l && l.konten) || [];
      tListe.innerHTML = konten.length
        ? konten.map(k => `<option value="${esc(k.name)}">${esc(k.name)}</option>`).join('')
        : `<option value="">${esc(t('set.trashEmpty'))}</option>`;
    }).catch((e) => {
      tListe.innerHTML = `<option value="">${esc(t('set.trashEmpty'))}</option>`;
      logError('settings', e);
    });
  }
}

function fuelleArgPresets() {
  const sel = document.getElementById('setArgsPreset');
  if (!sel) return;
  const presets = (config && Array.isArray(config.argPresets)) ? config.argPresets : [];
  const alt = sel.value;
  sel.innerHTML = presets.map((p, i) =>
    `<option value="${i}">${esc(p.name || ('Preset ' + (i + 1)))}</option>`).join('');
  if (alt && presets[Number(alt)]) sel.value = alt;
}

function openSettings(){
  const m = document.getElementById('settingsModal');
  document.getElementById('setGw2Exe').value = config.gw2Exe || '';
  document.getElementById('setLocalDir').value = config.localDatDir || '';
  document.getElementById('setProfileDir').value = config.profileDir || '';
  document.getElementById('setExtraArgs').value = config.extraArgs || '';
  fuelleArgPresets();
  document.getElementById('setBlishExe').value = config.blishExe || '';
  document.getElementById('setBlishDelay').value = config.blishDelayMs ?? 10000;
  document.getElementById('setCredDelay').value = config.credentialLoginDelayMs ?? 12000;
  document.getElementById('setLaunchBlish').checked = !!config.launchBlish;
  document.getElementById('setSaveProfile').checked = !!config.saveProfileOnExit;
  document.getElementById('setWinTitle').checked = config.setWindowTitle !== false;
  document.getElementById('setWinPlace').checked = !!config.windowPlacement && config.windowPlacement !== 'off';
  document.getElementById('setWinMode').value = config.windowPlacement === 'max' ? 'max' : 'full';
  // Zeitraum der Nutzungs-Heatmap
  const hmSel = document.getElementById('setHeatmapDays');
  if (hmSel) {
    const tage = Number(config.heatmapDays) || 7;
    hmSel.value = (tage === 30 || tage === 90) ? String(tage) : '7';
  }
  document.getElementById('setAutoRetry').checked = !!config.autoRetryLogin;
  document.getElementById('setDarkWeb').checked = !!config.darkWebsites;
  // Benachrichtigungen stehen jetzt in der Config (nicht mehr nur im
  // localStorage). So ueberleben sie Export/Import und einen Neustart.
  const nb = document.getElementById('setNotifications');
  if (nb) {
    nb.checked = config.notifyEnabled !== false;
    try { localStorage.setItem(NOTIF_KEY, nb.checked ? 'on' : 'off'); }  catch (e) { logError('settings.95', e); }
  }
  // Der Ton der Benachrichtigung liegt in der Config - der Hauptprozess
  // braucht ihn fuer die Meldung.
  const ns = document.getElementById('setNotifySound');
  if (ns) ns.checked = config.notifySound !== false;
  const qe = document.getElementById('setQuietEnabled');
  if (qe) qe.checked = config.quietHoursEnabled === true;
  const qf = document.getElementById('setQuietFrom');
  if (qf) qf.value = config.quietHoursFrom || '22:00';
  const qt = document.getElementById('setQuietTo');
  if (qt) qt.value = config.quietHoursTo || '08:00';
  // Die Vorwarnzeit.
  const bw = document.getElementById('setBossWarn');
  if (bw) bw.value = String(config.bossWarnMinutes || 0);
  document.getElementById('setProvider').value = config.provider || '';
  // Wo die Popups der Webseiten erscheinen.
  const popupFeld = document.getElementById('setPopupModus');
  if (popupFeld) popupFeld.value = config.popupModus === 'reiter' ? 'reiter' : 'blockieren';
  document.getElementById('setApiKey').value = config.apiKey || '';
  document.getElementById('setUseAutologin').checked = !!config.useAutologin;
  // Web-Reiter im Speicher und das Entladen nach Zeit.
  const wk = document.getElementById('setWebKeepAlive');
  if (wk) wk.value = String(Math.min(6, Math.max(1, Number(config.webKeepAlive) || 3)));
  const wu = document.getElementById('setWebUnload');
  if (wu) {
    const minuten = Number(config.webUnloadMinutes) || 0;
    wu.value = [0, 10, 30, 60, 120].includes(minuten) ? String(minuten) : '0';
  }
  // Discord.
  const dw = document.getElementById('setDiscordWebhook');
  if (dw) dw.value = config.discordWebhook || '';
  const dn = document.getElementById('setDiscordNotify');
  if (dn) dn.checked = !!config.discordNotify;
  // Monitorliste einmalig fuellen
  const monSel = document.getElementById('setWinMonitor');
  if (monSel) {
    window.api.listMonitors().then(list => {
      monSel.innerHTML = list.map(d => `<option value="${d.index}">${esc(d.label)} (${d.width}×${d.height})</option>`).join('');
      monSel.value = String(config.windowMonitor || 0);
    }).catch((e) => logError('settings', e));
  }
  applyThemeToInputs();
  // Der Speicherplatz im Datenordner.
  //
  // Wichtig: die Profile sind je rund 60 MB. Ohne diese Zahlen
  // wusste der Nutzer nicht, wohin der Platz verschwindet.
  const speicherFeld = document.getElementById('setStorageInfo');
  if (speicherFeld) {
    window.api.storageInfo().then(s => {
      if (!s || !s.ok) { speicherFeld.textContent = ''; return; }
      speicherFeld.textContent = t('set.storageInfo')
        .replace('{profile}', groesseText(s.profile))
        .replace('{sicherungen}', groesseText(s.sicherungen))
        .replace('{cache}', groesseText(s.cache))
        // Wichtig: der freie Platz kommt in MB - die anderen
        // Angaben sind Bytes. Ab 1 GB wird es in GB angezeigt,
        // sonst stehen da unuebersichtliche Zahlen.
        .replace('{frei}', s.frei >= 1024 ? (Math.round(s.frei / 102.4) / 10) + ' GB' : s.frei + ' MB');
    }).catch((e) => logError('settings', e));
  }
  // Und die installierte GW2-Version.
  const versionFeld = document.getElementById('setGw2VersionInfo');
  if (versionFeld) {
    window.api.gw2Version().then(v => {
      if (!v || !v.ok) { versionFeld.textContent = ''; return; }
      if (!v.pfad) { versionFeld.textContent = t('set.gw2VersionUnknown'); return; }
      versionFeld.textContent = t('set.gw2VersionInfo')
        .replace('{build}', v.build || '?')
        .replace('{date}', v.date || '?');
      // Und der Hinweis, wenn GW2 aktualisiert wurde.
      if (v.geaendert) {
        const hinweis = t('set.gw2Patched').replace('{build}', v.build || v.date || '?');
        versionFeld.textContent = versionFeld.textContent + ' - ' + hinweis;
        appendLog(hinweis);
      }
    }).catch((e) => logError('settings', e));
  }
  fuelleAuswahllisten();
  try { fuelleLogListe(); } catch (e) { logError('settings', e); }
  refreshCalibState();
  // Den Pfad der Protokolldatei anzeigen - der Nutzer muss das
  // Protokoll finden koennen, wenn er einen Fehlerbericht schreibt.
  const logFeld = document.getElementById('setLogFile');
  if (logFeld) {
    window.api.logFile().then(p => { logFeld.value = p || ''; })
      .catch((e) => logError('settings', e));
  }
  // Suche und Diagnose zuruecksetzen bzw. frisch laden.
  const suche = document.getElementById('setSearch');
  if (suche) suche.value = '';
  filtereEinstellungen('');
  ladeDiagnose();
  modalOeffnen(m, document.getElementById('setGw2Exe'));
}
document.getElementById('btnSettings').addEventListener('click', openSettings);

// Startargument-Presets speichern, laden und loeschen.
function speichereArgPresets(liste) {
  config.argPresets = (Array.isArray(liste) ? liste : []).slice(0, 20);
  return window.api.setConfig({ argPresets: config.argPresets });
}
const btnArgsPresetSave = document.getElementById('btnArgsPresetSave');
if (btnArgsPresetSave) {
  btnArgsPresetSave.addEventListener('click', async () => {
    const info = document.getElementById('setArgsPresetInfo');
    const nameFeld = document.getElementById('setArgsPresetName');
    const argsFeld = document.getElementById('setExtraArgs');
    const name = (nameFeld && nameFeld.value || '').trim();
    const args = (argsFeld && argsFeld.value || '').trim();
    if (!name) { if (info) info.textContent = t('set.argsPresetNameMissing'); return; }
    try {
      const liste = (config.argPresets || []).slice();
      const idx = liste.findIndex(p => String(p.name || '').toLowerCase() === name.toLowerCase());
      if (idx >= 0) liste[idx] = { name, args };
      else liste.push({ name, args });
      await speichereArgPresets(liste);
      fuelleArgPresets();
      if (info) info.textContent = t('set.argsPresetSaved').replace('{name}', name);
    } catch (e) {
      logError('settings', e);
      if (info) info.textContent = t('err.unknown');
    }
  });
}
const btnArgsPresetLoad = document.getElementById('btnArgsPresetLoad');
if (btnArgsPresetLoad) {
  btnArgsPresetLoad.addEventListener('click', () => {
    const info = document.getElementById('setArgsPresetInfo');
    const sel = document.getElementById('setArgsPreset');
    const p = (config.argPresets || [])[Number(sel && sel.value)];
    if (!p) { if (info) info.textContent = t('set.argsPresetMissing'); return; }
    const argsFeld = document.getElementById('setExtraArgs');
    if (argsFeld) argsFeld.value = p.args || '';
    if (info) info.textContent = t('set.argsPresetLoaded').replace('{name}', p.name || '');
  });
}
const btnArgsPresetDelete = document.getElementById('btnArgsPresetDelete');
if (btnArgsPresetDelete) {
  btnArgsPresetDelete.addEventListener('click', async () => {
    const info = document.getElementById('setArgsPresetInfo');
    const sel = document.getElementById('setArgsPreset');
    const idx = Number(sel && sel.value);
    const liste = (config.argPresets || []).slice();
    if (!Number.isInteger(idx) || idx < 0 || idx >= liste.length) {
      if (info) info.textContent = t('set.argsPresetMissing');
      return;
    }
    if (!confirm(t('set.argsPresetDeleteConfirm'))) return;
    const name = liste[idx].name || '';
    liste.splice(idx, 1);
    try {
      await speichereArgPresets(liste);
      fuelleArgPresets();
      if (info) info.textContent = t('set.argsPresetDeleted').replace('{name}', name);
    } catch (e) {
      logError('settings', e);
      if (info) info.textContent = t('err.unknown');
    }
  });
}

// Einstellungen durchsuchen.
//
// Bei elf Abschnitten ist Scrollen muehsam. Das Suchfeld blendet alle
// Abschnitte aus, deren Text den Begriff nicht enthaelt.
function filtereEinstellungen(text) {
  const s = String(text || '').trim().toLowerCase();
  const secs = Array.from(document.querySelectorAll('#settingsModal .sec'));
  let treffer = 0;
  for (const sec of secs) {
    const passt = !s || (sec.textContent || '').toLowerCase().includes(s);
    sec.classList.toggle('hidden', !passt);
    if (passt) treffer++;
  }
  const info = document.getElementById('setSearchInfo');
  if (info) {
    info.textContent = s
      ? (treffer ? t('set.searchResults').replace('{count}', treffer) : t('set.searchNone'))
      : '';
  }
}
const setSearch = document.getElementById('setSearch');
if (setSearch) {
  setSearch.addEventListener('input', () => filtereEinstellungen(setSearch.value));
}

// Info- und Diagnosebericht.
async function ladeDiagnose() {
  const pre = document.getElementById('setDiagText');
  const info = document.getElementById('setDiagInfo');
  if (!pre) return;
  pre.textContent = t('set.diagLoading');
  try {
    const [ai, ap, st, err] = await Promise.all([
      window.api.appInfo(),
      window.api.appPaths(),
      window.api.storageInfo(),
      window.api.errorLog(),
    ]);
    const z = [];
    z.push("Guild Wars 2 Tool by FreakItOut " + ((ai && ai.version) || '?'));
    z.push(t('set.diagVersion') + ': ' + ((ai && ai.version) || '?'));
    z.push(t('set.diagRuntime') + ': ' + [ai && ai.electron, ai && ai.chrome, ai && ai.node].filter(Boolean).join(' / '));
    z.push(t('set.diagSystem') + ': ' + [ai && ai.platform, ai && ai.arch, ai && (ai.packaged ? 'portable' : 'dev')].filter(Boolean).join(' / '));
    z.push(t('set.diagConfig') + ': v' + ((ai && ai.configVersion) ?? '?')
      + ' · ' + ((ai && ai.configKeys) || 0) + ' Keys · ' + ((ai && ai.accounts) || 0) + ' Konten');
    z.push('');
    z.push(t('set.diagPaths') + ':');
    z.push('  ' + t('set.diagData') + ': ' + ((ap && ap.dataDir) || '?'));
    z.push('  ' + t('set.diagExe') + ': ' + ((ap && ap.exeDir) || '?'));
    z.push('  ' + t('set.diagProfile') + ': ' + ((ap && ap.profileDir) || '?'));
    z.push('  ' + t('set.diagLocal') + ': ' + ((ap && ap.gw2Local) || '?'));
    if (st && st.ok) {
      z.push('');
      z.push(t('set.diagStorage') + ':');
      z.push('  ' + t('set.diagProfiles') + ': ' + groesseText(st.profile));
      z.push('  ' + t('set.diagBackups') + ': ' + groesseText(st.sicherungen));
      z.push('  ' + t('set.diagCache') + ': ' + groesseText(st.cache));
      z.push('  ' + t('set.diagFree') + ': ' + st.frei + ' MB');
    }
    z.push('');
    z.push(t('set.diagErrors') + ':');
    const fehler = (err && err.inhalt) || '';
    z.push(fehler.trim() ? fehler.trim().split('\n').slice(-15).join('\n') : t('set.diagNone'));
    pre.textContent = z.join('\n');
    if (info) info.textContent = '';
  } catch (e) {
    logError('settings', e);
    pre.textContent = t('set.diagFailed').replace('{error}', e.message);
  }
}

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
      info.textContent = t('set.updateFailed').replace('{error}', (r && r.fehler) || '?');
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
      logError('settings', e);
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
      const r = await window.api.restoreBackup(ordner);
      if (r && r.ok) {
        if (info) info.textContent = t('set.backupRestored').replace('{count}', r.dateien);
        appendLog(t('set.backupRestored').replace('{count}', r.dateien));
        // Die Config neu laden, damit die Oberflaeche den
        // wiederhergestellten Stand zeigt.
        try { config = await window.api.getConfig(); renderAccounts(); } catch (e) { logError('settings', e); }
      } else {
        if (info) info.textContent = t('set.backupRestoreFailed') + ': ' + ((r && r.fehler) || '');
      }
    } catch (e) {
      logError('settings', e);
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
      logError('settings', e);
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
      logError('settings', e);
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
      logError('settings', e);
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
      logError('settings', e);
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
  } catch (e) { logError('settings', e); }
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
    } catch (e) { logError('settings', e); }
  });
}

// Ein eigenes Textfenster fuer lange Meldungen.
//
// Wichtig: vorher wurde window.open('', '_blank') benutzt. Das
// Hauptfenster blockiert seit der Navigationseinschraenkung neue
// Fenster - der Knopf haette also nichts mehr angezeigt. Das Fenster
// ist jetzt ein normaler Dialog im Dokument.
function zeigeTextFenster(titel, text) {
  let box = document.getElementById('textModal');
  if (!box) {
    box = document.createElement('div');
    box.id = 'textModal';
    box.className = 'modal hidden';
    box.innerHTML = '<div class="modal-card wide"><h3></h3><pre class="diag-text"></pre>'
      + '<div class="modal-actions"><button type="button" class="btn"></button></div></div>';
    document.body.appendChild(box);
    box.querySelector('button').addEventListener('click', () => box.classList.add('hidden'));
    box.addEventListener('click', (e) => { if (e.target === box) box.classList.add('hidden'); });
  }
  box.querySelector('h3').textContent = titel;
  box.querySelector('pre').textContent = text;
  box.querySelector('button').textContent = t('btn.close');
  box.classList.remove('hidden');
}

// Das Fehlerprotokoll des Renderers anzeigen.
const btnErrorLog = document.getElementById('btnErrorLog');
if (btnErrorLog) {
  btnErrorLog.addEventListener('click', async () => {
    const info = document.getElementById('setErrorLogInfo');
    try {
      const r = await window.api.errorLog();
      const inhalt = (r && r.inhalt) || '';
      if (!inhalt.trim()) {
        if (info) info.textContent = t('set.noErrors');
        return;
      }
      zeigeTextFenster(t('set.errorLog'), inhalt);
    } catch (e) {
      logError('settings', e);
      if (info) info.textContent = t('err.unknown');
    }
  });
}

// Das Fehlerprotokoll leeren.
const btnClearErrorLog = document.getElementById('btnClearErrorLog');
if (btnClearErrorLog) {
  btnClearErrorLog.addEventListener('click', async () => {
    const info = document.getElementById('setErrorLogInfo');
    if (!confirm(t('set.errorLogClearConfirm'))) return;
    try {
      const r = await window.api.clearErrorLog();
      if (r && r.ok) {
        if (info) info.textContent = t('set.errorLogCleared');
        appendLog(t('set.errorLogCleared'));
      } else if (info) info.textContent = t('err.unknown');
    } catch (e) {
      logError('settings', e);
      if (info) info.textContent = t('err.unknown');
    }
  });
}

// Der CSV-Export der Spielzeit.
//
// Wichtig: die Heatmap ist im Bild gut, aber in Excel nicht
// auswertbar. Die Daten liegen fertig in der Historie.
const btnExportCsv = document.getElementById('btnExportCsv');
if (btnExportCsv) {
  btnExportCsv.addEventListener('click', async () => {
    const info = document.getElementById('setExportCsvInfo');
    try {
      const r = await window.api.exportStatsCsv();
      if (r && r.ok) {
        if (info) info.textContent = t('set.csvDone').replace('{file}', r.datei);
        appendLog(t('set.csvDone').replace('{file}', r.datei));
      } else if (info) {
        info.textContent = t('set.csvFailed');
      }
    } catch (e) {
      logError('settings', e);
      if (info) info.textContent = t('set.csvFailed');
    }
  });
}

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
      logError('settings', e);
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
const btnCreateBackup = document.getElementById('btnCreateBackup');
if (btnCreateBackup) {
  btnCreateBackup.addEventListener('click', async () => {
    const info = document.getElementById('setCreateBackupInfo');
    try {
      const r = await window.api.createBackup();
      if (r && r.ok) {
        const mb = Math.round((r.bytes || 0) / 1048576);
        if (info) info.textContent = t('set.backupDone').replace('{folder}', r.ordner)
          + ' (' + r.dateien + ' Dateien, ' + mb + ' MB)';
        appendLog(t('set.backupDone').replace('{folder}', r.ordner));
      } else {
        if (info) info.textContent = t('set.backupFailed').replace('{error}', (r && r.fehler) || '?');
      }
    } catch (e) {
      logError('settings', e);
      if (info) info.textContent = t('set.backupFailed').replace('{error}', e.message);
    }
  });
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
      logError('settings', e);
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
      logError('settings', e);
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
    } catch (e) { logError('settings', e); }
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
        try { fuelleCharakterListe(); }  catch (e) { logError('settings.859', e); }
        try { await ladeApiZeichen(); renderAccounts(); }  catch (e) { logError('settings.860', e); }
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
    }).catch((e) => logError('settings', e));
  } catch (e) { logError('settings', e); }
  modalSchliessen(document.getElementById('settingsModal'));
});

async function pickFile(inputId, filters){
  const p = await window.api.openFile(filters);
  if (p) document.getElementById(inputId).value = p;
}
document.getElementById('setGw2ExePick').addEventListener('click', () => pickFile('setGw2Exe', [{name:'Executable',extensions:['exe']}]));
document.getElementById('setBlishExePick').addEventListener('click', () => pickFile('setBlishExe', [{name:'Executable',extensions:['exe']}]));

// ---- Beispiele fuer GW2-Startargumente ----
// Klick auf ein Beispiel fuegt es an das Feld an - aber nur, wenn es dort
// noch nicht steht. Sonst sammeln sich beim mehrfachen Klicken Dubletten.
const extraArgsEl = document.getElementById('setExtraArgs');

// Ein Argument kann aus mehreren Teilen bestehen ("-fps 60"). Das Feld
// zerlegt es beim Splitten in "-fps" und "60" - ein Vergleich des ganzen
// Arguments wuerde also nichts finden und es erneut anhaengen.
// Deshalb wird nur der Schluesselteil verglichen ("-fps"). Das genuegt:
// GW2-Argumente mit gleichem Namen haben verschiedene Werte, aber im
// Argumentfeld sollen ohnehin keine zwei gleichen Schluessel stehen.
function argEnthalten(teile, arg) {
  const key = arg.toLowerCase().split(/\s+/)[0];
  if (!key) return false;
  return teile.some(t => t.toLowerCase() === key);
}

for (const b of document.querySelectorAll('.arg-ex')) {
  b.addEventListener('click', () => {
    if (!extraArgsEl) return;
    const arg = b.dataset.arg || '';
    const teile = extraArgsEl.value.split(/\s+/).filter(Boolean);
    if (argEnthalten(teile, arg)) {
      // vorhanden -> kurz markieren, aber nichts doppelt einfuegen
      b.style.borderColor = 'var(--muted)';
      setTimeout(() => { b.style.borderColor = ''; }, 900);
      return;
    }
    teile.push(arg);
    extraArgsEl.value = teile.join(' ');
    b.style.borderColor = 'var(--accent)';
    setTimeout(() => { b.style.borderColor = ''; }, 900);
  });
}

// ---- Knopfpositionen einmessen ----
// Anmelde-Knopf einmessen.
//
// Der Spieleknopf wurde entfernt: GW2 soll das selbst ueber seine Option
// "AUTOMATISCH STARTEN" erledigen. Deshalb gibt es hier nur noch 'login'.
// Die Liste bleibt als Schleife, damit die Zugriffe fehltolerant bleiben,
// falls eine Ansicht fehlt (getElementById liefert sonst null).
//
// Wichtig: die Beschriftung wird nicht hier beim Laden der Datei
// ausgelesen. Zu diesem Zeitpunkt sind die Uebersetzungen noch nicht
// geladen (das passiert spaeter in initSprache()) - t() wuerde dann den
// Schluessel selbst zurueckgeben ("set.loginBtn").
const CALIB = {
  login: { state: 'calibStateLogin', btn: 'btnCalibrateLogin', labelKey: 'set.loginBtn' }
};

function setCalibText(el, txt, color) {
  if (!el) return;
  el.textContent = txt;
  el.style.color = color || '';
}

async function refreshCalibState() {
  try {
    const r = await window.api.calibratedPlay();
    if (!r) return;
    for (const kind of Object.keys(CALIB)) {
      const el = document.getElementById(CALIB[kind].state);
      if (!el) continue;
      // Wichtig: es gibt nur die Anmeldung. Der Spieleknopf wird nicht
      // mehr eingemessen - der Weg war nicht zuverlaessig.
      const fx = r.loginFx;
      const fy = r.loginFy;
      const ok = r.login;
      if (ok) {
        setCalibText(el, t('set.calibrated').replace('{x}', Math.round(fx * 100)).replace('{y}', Math.round(fy * 100)), 'var(--ok, #7ec87e)');
        el.classList.remove('muted');
      } else {
        setCalibText(el, t('set.open'), '');
        el.classList.add('muted');
      }
    }
  } catch (e) {
    for (const kind of Object.keys(CALIB)) {
      setCalibText(document.getElementById(CALIB[kind].state), t('set.unknown'), '');
    }
  }
}

// Das GW2-Fenster in den Vordergrund holen.
//
// Wichtig: beim Einmessen steht sonst der Hinweis "GW2 nicht im
// Vordergrund" - und der Nutzer muss selbst klicken, bevor der
// Testklick klappt.
const btnGw2Foreground = document.getElementById('btnGw2Foreground');
if (btnGw2Foreground) {
  btnGw2Foreground.addEventListener('click', async () => {
    const pid = window.runningPid ? Number(window.runningPid) : 0;
    if (!pid) {
      const el = document.getElementById('calibStateLogin');
      if (el) setCalibText(el, t('msg.gw2NotRunning'), 'var(--err, #d9534f)');
      return;
    }
    try {
      const r = await window.api.gw2Foreground(pid);
      if (r && r.ok) {
        appendLog(t('set.gw2ForegroundDone'));
      } else {
        appendLog(t('set.gw2ForegroundFailed') + ' ' + ((r && r.error) || ''));
      }
    } catch (e) {
      appendLog(t('set.gw2ForegroundFailed') + ' ' + e.message);
    }
  });
}

async function doCalibrate(kind) {
  const cfg = CALIB[kind];
  const el = document.getElementById(cfg.state);
  const btn = document.getElementById(cfg.btn);
  const pid = window.runningPid ? Number(window.runningPid) : 0;

  if (!pid) {
    setCalibText(el, t('msg.gw2NotRunning'), 'var(--err, #d9534f)');
    return;
  }
  if (btn) btn.disabled = true;
  setCalibText(el, t('set.calibWait').replace('{was}', t(cfg.labelKey).toUpperCase()), '');
  try {
    const r = await window.api.calibratePlay(pid, kind);
    if (r && r.ok) {
      setCalibText(el, t('set.calibrated').replace('{x}', Math.round(r.fx * 100)).replace('{y}', Math.round(r.fy * 100)), 'var(--ok, #7ec87e)');
      if (el) el.classList.remove('muted');
    } else {
      setCalibText(el, (r && r.error) ? r.error : t('set.calibFailed'), 'var(--err, #d9534f)');
    }
  } catch (e) {
    setCalibText(el, t('msg.errorPrefix') + e.message, 'var(--err, #d9534f)');
  }
  if (btn) btn.disabled = false;
}

for (const kind of Object.keys(CALIB)) {
  const btn = document.getElementById(CALIB[kind].btn);
  if (btn) btn.addEventListener('click', () => doCalibrate(kind));
}

// ---- Sofortiger Testklick auf eingemessene Position ----
// Klickt sofort auf die gespeicherte Position, ohne den Start neu zu machen.
// So sieht man unmittelbar, ob die Position sitzt.
async function doTestClick(kind) {
  const cfg = CALIB[kind];
  const stateEl = document.getElementById(cfg.state);
  const btn = document.getElementById(cfg.btn + 'Test') || document.getElementById(cfg.btn.replace('Calibrate', 'Test'));
  const pid = window.runningPid ? Number(window.runningPid) : 0;

  if (!pid) {
    setCalibText(stateEl, t('msg.gw2NotRunning'), 'var(--err, #d9534f)');
    return;
  }
  if (btn) btn.disabled = true;
  setCalibText(stateEl, t('set.calibTest').replace('{was}', t(cfg.labelKey).toUpperCase()), '');
  try {
    const r = await window.api.testClick(pid, kind);
    if (r && r.ok) {
      setCalibText(stateEl, t('set.calibTestDone')
        .replace('{x}', r.x).replace('{y}', r.y)
        .replace('{state}', r.vordergrund ? t('set.front') : t('set.notFront')), 'var(--ok, #7ec87e)');
      if (stateEl) stateEl.classList.remove('muted');
    } else {
      setCalibText(stateEl, (r && r.error) ? r.error : t('set.testFailed'), 'var(--err, #d9534f)');
    }
  } catch (e) {
    setCalibText(stateEl, t('msg.errorPrefix') + e.message, 'var(--err, #d9534f)');
  }
  if (btn) btn.disabled = false;
}

// Nur noch 'login' - der Spieleknopf wird nicht mehr angeklickt.
for (const kind of Object.keys(CALIB)) {
  const btn = document.getElementById('btnTest' + kind.charAt(0).toUpperCase() + kind.slice(1));
  if (btn) btn.addEventListener('click', () => doTestClick(kind));
}
// Das Local.dat-Verzeichnis liegt immer neben der EXE und wird vom Hauptprozess gesetzt.

// ---- Farben (Theme) ----
const DEFAULT_THEME = { accent: '#c41e1e', surface: '#0a0a0a' };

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
let _theme = { accent: '#c41e1e', surface: '#0a0a0a' };

// Die Grundfarbe des hellen Modus. Die uebrigen hellen Farben stehen
// in styles.css unter "body.light-mode".
const LIGHT_SURFACE = '#f4f1ee';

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
  const knopf = document.getElementById('btnThemeToggle');
  if (knopf) {
    // Das Emoji zeigt die andere Richtung an: im dunklen Modus
    // steht die Sonne (die den hellen Modus einschaltet).
    knopf.textContent = hell ? '🌙' : '☀️';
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
  root.style.setProperty('--panel', hell ? '#ffffff' : shade(t.surface, 1.22));
  root.style.setProperty('--card', hell ? '#ffffff' : shade(t.surface, 1.45));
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
    logError('settings', e);
  }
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
    logError('settings', e);
  }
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
  const theme = {
    accent: document.getElementById('setAccent').value,
    surface: document.getElementById('setSurface').value,
    // Der hell/dunkel-Modus wird mitgespeichert. Sonst waere er nach
    // dem Neustart wieder weg, obwohl der Knopf ihn gesetzt hat.
    mode: istHellModus() ? 'light' : 'dark'
  };
  try { await window.api.saveTheme(theme); } catch (e) { logError('settings', e); }
  // Fehler beim Speichern muessen sichtbar sein. Ohne diese Abfrage
  // waere die Aenderung still verschwunden und der Dialog wuerde
  // einfach zugehen - der Nutzer glaubte, alles gespeichert zu haben.
  try {
    config = await window.api.setConfig(payload);
  } catch (e) {
    logError('settings', e);
    showError(t('set.saveFailed'), t('set.saveFailedHint') + ' ' + e.message);
    return;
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
        logError('settings', e);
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
        logError('settings', e);
      }
    });
  }
})();

// ============================================================
// Exporte (fuer die ES-Module-Umstellung)
// ============================================================
export { CALIB, DEFAULT_THEME, LIGHT_SURFACE, _theme, _updateVerfuegbar, applyTheme, applyThemeToInputs, argEnthalten, btnApiCharacters, btnApiTest, btnArgsPresetDelete, btnArgsPresetLoad, btnArgsPresetSave, btnBlishInfo, btnBlishRestore, btnClearErrorLog, btnClearWebCache, btnCopyApiKey, btnCreateBackup, btnDiagCopy, btnDiagRefresh, btnDiagSave, btnEmptyTrash, btnErrorLog, btnExportAccountsCsv, btnExportCsv, btnGw2Foreground, btnLoadLogFile, btnOpenDataFolder, btnOpenLocalDir, btnOpenLog, btnOpenProfileDir, btnPurgeTrash, btnRestoreBackup, btnSetupWizard, btnThemeToggle, btnTrash, btnTrashAll, btnUpdateCheck, btnUpdateDownload, btnUpdateInstall, btnUpdateReleases, doCalibrate, doTestClick, extraArgsEl, filtereEinstellungen, fuelleArgPresets, fuelleAuswahllisten, fuelleCharakterListe, fuelleLogListe, hellereVariante, installiereUpdate, istHellModus, kurzSicherungsname, ladeDiagnose, ladeUpdateHerunter, logListe, normHex, openSettings, ordnerOeffnen, pickFile, pruefeUpdate, refreshCalibState, setCalibText, setNotifications, setSearch, setzeThemeModus, shade, speichereArgPresets, themeResetBtn, zeigeTextFenster };
