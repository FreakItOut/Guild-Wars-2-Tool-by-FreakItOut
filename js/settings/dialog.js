// ============================================================
// Der Einstellungs-Dialog
// ============================================================
function kurzSicherungsname(name) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})/.exec(String(name || ''));
  if (!m) return String(name || '');
  return m[3] + '.' + m[2] + '. ' + m[4] + ':' + m[5];
}

// Die zuletzt geladene Sicherungsliste (fuer die Profilauswahl).
let _sicherungen = [];

// Die Profilauswahl fuellen.
//
// Wichtig: bei verschluesselten Sicherungen steht das Passwort noch
// nicht zur Verfuegung - dann gibt es nur "alles".
async function fuelleRestoreProfile() {
  const liste = document.getElementById('setBackupListe');
  const ziel = document.getElementById('setRestoreProfil');
  if (!liste || !ziel) return;
  const treffer = _sicherungen.find(s => s.ordner === liste.value);
  const alles = '<option value="">' + esc(t('set.restoreAll')) + '</option>';
  if (!treffer) { ziel.innerHTML = alles; return; }
  if (treffer.verschluesselt) {
    ziel.innerHTML = alles;
    return;
  }
  try {
    const r = await window.api.listBackupProfiles(treffer.ordner);
    const profile = (r && r.profile) || [];
    ziel.innerHTML = alles + profile.map(p =>
      '<option value="' + esc(p) + '">' + esc(p) + '</option>').join('');
  } catch (e) {
    ziel.innerHTML = alles;
    logError('settings.dialog', e);
  }
}

function fuelleAuswahllisten(){
  const bListe = document.getElementById('setBackupListe');
  if (bListe) {
    window.api.listBackups().then(l => {
      const sicherungen = (l && l.sicherungen) || [];
      _sicherungen = sicherungen;
      bListe.innerHTML = sicherungen.length
        // Wichtig: der Name wird gekuerzt ("22.10. 13:05" statt
        // "2026-10-22T13-05-00"). Der volle Name war so lang, dass
        // das Auswahlfeld die Spalte sprengte und die Knoepfe daneben
        // ueber den Rahmen schoben.
        ? sicherungen.map(s => {
            const teile = String(s.ordner || '').split(/[\\/]/).filter(Boolean);
            const ordnerName = teile.length > 1 ? teile[teile.length - 2] : '';
            const label = kurzSicherungsname(s.name) + (ordnerName ? ' · ' + ordnerName : '');
            return `<option value="${esc(s.ordner)}">${esc(label)}</option>`;
          }).join('')
        : `<option value="">${esc(t('set.noBackup'))}</option>`;
      fuelleRestoreProfile();
    }).catch((e) => {
      bListe.innerHTML = `<option value="">${esc(t('set.noBackup'))}</option>`;
      logError('settings.dialog', e);
    });
    if (!bListe.dataset.gebunden) {
      bListe.dataset.gebunden = '1';
      bListe.addEventListener('change', fuelleRestoreProfile);
    }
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
      logError('settings.dialog', e);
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
  document.getElementById('setSteamAppId').value = config.steamAppId || '1284210';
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
    try { localStorage.setItem(NOTIF_KEY, nb.checked ? 'on' : 'off'); }  catch (e) { logError('settings.felder', e); }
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
    }).catch((e) => logError('settings.dialog', e));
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
    }).catch((e) => logError('settings.dialog', e));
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
    }).catch((e) => logError('settings.dialog', e));
  }
  fuelleAuswahllisten();
  // Den Sicherungsordner anzeigen (kann ein eigener Ordner sein).
  const bdFeld = document.getElementById('setBackupDir');
  if (bdFeld) {
    window.api.backupDir().then(r => { bdFeld.textContent = (r && r.ordner) || ''; })
      .catch((e) => logError('settings.dialog', e));
  }
  try { fuelleLogListe(); } catch (e) { logError('settings.dialog', e); }
  refreshCalibState();
  // Den Pfad der Protokolldatei anzeigen - der Nutzer muss das
  // Protokoll finden koennen, wenn er einen Fehlerbericht schreibt.
  const logFeld = document.getElementById('setLogFile');
  if (logFeld) {
    window.api.logFile().then(p => { logFeld.value = p || ''; })
      .catch((e) => logError('settings.dialog', e));
  }
  // Suche und Diagnose zuruecksetzen bzw. frisch laden.
  const suche = document.getElementById('setSearch');
  if (suche) suche.value = '';
  filtereEinstellungen('');
  ladeDiagnose();
  if (typeof ladeSystemFelder === 'function') ladeSystemFelder();
  if (typeof ladeSicherungFelder === 'function') ladeSicherungFelder();
  if (typeof ladeSicherheitsStatus === 'function') ladeSicherheitsStatus();
  if (typeof ladeUpdateFelder === 'function') ladeUpdateFelder();
  if (typeof ladeBackupStatus === 'function') ladeBackupStatus(true);
  if (typeof backupCloudHinweisAktualisieren === 'function') backupCloudHinweisAktualisieren();
  if (typeof keybindingsListeZeichnen === 'function') keybindingsListeZeichnen();
  if (typeof ansichtAnwenden === 'function') ansichtAnwenden(config || {});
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
      logError('settings.dialog', e);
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
      logError('settings.dialog', e);
      if (info) info.textContent = t('err.unknown');
    }
  });
}
// Nach window legen, damit die anderen Dateien die Funktionen finden.
//
// Wichtig: Die Dateien teilen sich den globalen Scope. Ohne das
// waeren die Funktionen nach der Aufteilung unerreichbar.
if (typeof window !== 'undefined') {
  /* __exportiert */
  window.fuelleArgPresets = fuelleArgPresets;
  window.fuelleAuswahllisten = fuelleAuswahllisten;
  window.fuelleRestoreProfile = fuelleRestoreProfile;
  window.kurzSicherungsname = kurzSicherungsname;
  window.openSettings = openSettings;
  window.speichereArgPresets = speichereArgPresets;
}
