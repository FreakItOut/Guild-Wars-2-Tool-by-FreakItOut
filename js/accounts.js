// ============================================================
// Konten: Anzeige, Aktionen, Import und Export
// ============================================================
// Teildatei von renderer.js. Die Dateien teilen sich den globalen
// Scope, deshalb keine Modul-Imports noetig - die Ladereihenfolge
// steht in index.html.

function updateRunningBox(){
  const running = (config?.accounts||[]).filter(a => accIsRunning(a));
  if (!running.length) { runningBox.textContent = t('acc.noneRunning'); return; }
  runningBox.innerHTML = running.map(a => {
    const st = statuses[a.id];
    const ext = externalStates && externalStates[a.id];
    if ((!st || st.state === 'stopped') && ext && ext.running) {
      return `<div>${esc(a.name)} – ${esc(t('status.running'))} (PID ${esc(ext.pid||'')}, ${esc(t('acc.outsideTool'))})</div>`;
    }
    const label = st && st.state === 'setup' ? t('status.setup') : t('status.running');
    return `<div>${esc(a.name)} – ${label} (PID ${esc(st?.pid||'')})</div>`;
  }).join('');
}

// Fehler anzeigen, ohne den Renderer zu blockieren.
// Ein alert() friert die ganze Oberfläche ein - bei Startproblemen war die
// App dadurch nicht mehr bedienbar.
// Autostart, Jump List und globale Hotkeys nach einer Kontoaenderung
// neu anwenden (die Funktion kann in Testumgebungen fehlen).
function systemRefreshNachKontoAenderung() {
  try {
    if (typeof systemRefreshAufrufen === 'function') systemRefreshAufrufen();
  } catch (e) { logError('accounts.liste', e); }
}

function showError(title, msg) {
  const text = String(msg || '').replace(/^Error:\s*/i, '').replace(/^Error invoking remote method '[^']*':\s*/i, '');
  let box = document.getElementById('errBanner');
  if (!box) {
    box = document.createElement('div');
    box.id = 'errBanner';
    box.className = 'err-banner';
    document.body.appendChild(box);
  }
  box.innerHTML = '<strong>' + esc(title) + '</strong> <span>' + esc(text) + '</span>'
    + '<button type="button" class="btn btn-sm" title="' + esc(t('btn.close')) + '">'
    + esc(t('btn.close')) + '</button>';
  const knopf = box.querySelector('button');
  if (knopf) knopf.addEventListener('click', () => box.remove());
  appendLog(title + ': ' + text);
}

// Statistik eines Kontos zuruecksetzen: Spielzeit, Heatmap und
// letzte Sitzung. Der Weg wird in der Ereignisprotokoll-Liste vermerkt.
async function statistikZuruecksetzen(accountId) {
  try {
    // Das Zuruecksetzen laeuft ueber einen eigenen Weg in den
    // Hauptprozess. Schickte der Renderer sein komplettes
    // Konto-Array, wuerde beim Zusammenfuehren die Historie aus der
    // Datei gewinnen - das Zuruecksetzen waere wirkungslos.
    const r = await window.api.resetAccountStats(accountId);
    if (!r || !r.ok) {
      showError(t('acc.statsResetFailed'), t('acc.statsResetFailedHint'));
      return;
    }
    config = await window.api.getConfig();
    renderAccounts();
    appendLog(t('acc.statsReset').replace('{name}', accName(accountId)));
  } catch (e) {
    logError('accounts.liste', e);
    appendLog(t('msg.errorPrefix') + e.message);
  }
}

// Health-Check fuer eine GW2-Instanz: lebt der Prozess noch, und
// gab es einen Absturz mit Auszug aus dem GW2-Log?
async function healthCheck(accountId) {
  try {
    const r = await window.api.gw2Health(accountId);
    const name = accName(accountId);
    if (!r.pid) {
      appendLog(t('acc.healthNoInstance').replace('{name}', name));
      return;
    }
    if (r.lebt && (!r.auszug || !r.auszug.crashed)) {
      appendLog(t('acc.healthOk').replace('{name}', name).replace('{pid}', r.pid));
      return;
    }
    if (r.auszug && r.auszug.crashed) {
      appendLog(t('acc.healthCrashed').replace('{name}', name)
        + (r.auszug.exception ? ' (' + r.auszug.exception + ')' : '')
        + (r.auszug.when ? ' · ' + r.auszug.when : ''));
      return;
    }
    appendLog(t('acc.healthDead').replace('{name}', name).replace('{pid}', r.pid));
  } catch (e) {
    logError('accounts.liste', e);
    appendLog(t('msg.errorPrefix') + e.message);
  }
}

// Läuft gerade ein Konto-Wechsel? Ein Wechsel dauert mehrere
// Sekunden (die laufende Instanz muss beendet werden) - in dieser
// Zeit darf kein zweiter Wechsel ausgeloest werden.
let _wechselLaeuft = false;

async function onAccountAction(accountId, action){
  if (action === 'start') {
    try { await window.api.launchStart(accountId); appendLog(t('acc.starting').replace('{name}', accName(accountId))); }
    catch (e) { showError(t('acc.startFailed'), e.message); }
  } else if (action === 'setup') {
    if (!confirm(t('acc.setupConfirm'))) return;
    try { await window.api.launchSetup(accountId); appendLog(t('acc.setupStarted').replace('{name}', accName(accountId))); }
    catch (e) { showError(t('acc.setupFailed'), e.message); }
  } else if (action === 'stop') {
    try { await window.api.launchStop(accountId); appendLog(t('acc.stopping').replace('{name}', accName(accountId))); }
    catch (e) { appendLog(t('msg.errorPrefix') + e.message); }
  } else if (action === 'restart') {
    // Das Konto neu starten: beenden, das Profil sichern, wieder
    // starten. Praktisch nach einem Absturz.
    if (_wechselLaeuft) return;
    _wechselLaeuft = true;
    try {
      await window.api.launchRestart(accountId);
      appendLog(t('acc.restartStarted').replace('{name}', accName(accountId)));
    } catch (e) {
      showError(t('acc.switchFailed'), e.message);
    } finally {
      _wechselLaeuft = false;
    }
  } else if (action === 'kill') {
    // Das haengende GW2 hart beenden.
    //
    // Wichtig: der Start wird verweigert, solange eine GW2-Instanz
    // laeuft. Haengt das Spiel, hilft nur der Task-Manager - bis
    // jetzt.
    if (!confirm(t('acc.killConfirm'))) return;
    try {
      const r = await window.api.killGw2(accountId);
      if (r && r.ok) {
        appendLog(t('acc.killDone').replace('{name}', accName(accountId)));
      } else {
        showError(t('acc.killFailed'), (r && r.error) || '');
      }
    } catch (e) {
      showError(t('acc.killFailed'), e.message);
    }
  } else if (action === 'switch') {
    // Auf ein anderes Konto wechseln: die laufende Instanz wird
    // beendet, gewartet bis sie die Local.dat freigegeben hat, und
    // dann startet das gewaehlte Konto.
    //
    // Das kann mehrere Sekunden dauern. Ohne diese Sperre wuerde
    // ein zweiter Klick waehrenddessen GW2 noch einmal starten.
    if (_wechselLaeuft) return;
    _wechselLaeuft = true;
    try {
      await window.api.launchSwitch(accountId);
    } catch (e) {
      showError(t('acc.switchFailed'), e.message);
    } finally {
      _wechselLaeuft = false;
    }
  } else if (action === 'copyemail') {
    // Die E-Mail kopieren.
    //
    // Wichtig: die E-Mail steht als Knopf auf der Karte. Wer sie
    // an jemanden schicken will, moechte sie nicht von Hand
    // abtippen.
    const email = (btn && btn.dataset.email) || '';
    if (!email) return;
    try {
      await window.api.copyText(email);
      appendLog(t('acc.emailCopied').replace('{email}', email));
    } catch (e) {
      showError(t('err.unknown'), e.message);
    }
  } else if (action === 'health') {
    await healthCheck(accountId);
  } else if (action === 'copypw') {
    // Passwort zum Kopieren fuer eine manuelle Anmeldung.
    // Das Tool selbst meldet sich ueber das Local.dat-Profil an.
    try {
      const info = await window.api.passwordInfo(accountId);
      if (!info || !info.password) {
        showError(t('acc.pwCopyFailed'), t('msg.noPassword'));
        return;
      }
      await window.api.copyText(info.password);
      appendLog(t('msg.passwordCopied'));
    } catch (e) {
      showError(t('acc.pwCopyFailed'), e.message);
    }
  } else if (action === 'resetstats') {
    await statistikZuruecksetzen(accountId);
  } else if (action === 'edit') {
    openAccountModal(accountId);
  } else if (action === 'del') {
    if (!confirm(t('msg.deleteConfirm'))) return;
    // Das Profil des Kontos ist ueber 60 MB gross. Ohne Rueckfrage
    // bleibt es liegen und sammelt sich ueber die Zeit an.
    let profilName = '';
    let profilGroesse = 0;
    // Den Namen vorher merken: nach dem Herausnehmen aus der Liste
    // laesst er sich nicht mehr nachschlagen. Ohne ihn bleibt im
    // Protokoll nur "Konto geloescht" stehen - man weiss dann nicht,
    // welches Konto weg ist.
    const geloeschterName = accName(accountId);
    try {
      const acc = config.accounts.find(a => a.id === accountId);
      if (acc) {
        profilName = acc.profileFile || '';
        const info = await window.api.profileInfo(accountId);
        profilGroesse = (info && info.groesse) || 0;
      }
    } catch (e) { logError('accounts.liste', e); }

    // Das Konto wird zuerst aus der Datei entfernt. Schlaegt das
    // fehl, bleibt die Karte stehen - sonst waere das Konto nur in der
    // Oberflaeche weg und beim naechsten Start wieder da, ohne dass
    // der Nutzer etwas gemerkt haette.
    try {
      await window.api.deleteAccount(accountId);
    } catch (e) {
      logError('accounts.liste', e);
      showError(t('acc.deleteFailed'), t('acc.deleteFailedHint') + ' ' + e.message);
      return;
    }
    config.accounts = config.accounts.filter(a => a.id !== accountId);
    delete statuses[accountId];
    renderAccounts(); updateRunningBox();
    systemRefreshNachKontoAenderung();
    appendLog(t('msg.deleted').replace('{name}', geloeschterName));

    if (profilName) {
      const frage = profilGroesse
        ? t('msg.deleteProfileWith').replace('{name}', profilName).replace('{size}', groesseText(profilGroesse))
        : t('msg.deleteProfile').replace('{name}', profilName);
      if (confirm(frage)) {
        try {
          const r = await window.api.deleteProfile(profilName);
          if (r && r.ok) {
            appendLog(t('msg.profileDeleted')
              .replace('{name}', profilName)
              .replace('{size}', groesseText(r.freigeggeben || 0)));
          } else if (r && r.ok === false) {
            // Wichtig: die Datei wurde nicht geloescht - z.B. weil ein
            // anderes Konto dieselbe Profildatei benutzt. Das muss der
            // Nutzer erfahren, sonst glaubt er, das Profil sei weg.
            appendLog(t('msg.profileDeleteFailed') + ': ' + (r.fehler || ''));
            showError(t('msg.profileDeleteFailed'), r.fehler || '');
          }
        } catch (e) {
          showError(t('msg.profileDeleteFailed'), e.message);
        }
      }
    }
  }
}

// Dateigroesse lesbar ausgeben.
// Der Helfer liegt in js/gemeinsam.js - dort steht er einmal.

function openAccountModal(accountId){
  // Passwort-Zustand anzeigen (#18)
  try {
    window.api.passwordInfo(accountId).then(info => {
      const el = document.getElementById('accPwInfo');
      if (!el) return;
      el.className = 'muted small' + (info.available ? '' : ' warn');
      if (!info.available) {
        el.textContent = t('msg.noEncryption');
      } else if (info.hasPassword && !info.lesbar) {
        // Der Wert liegt noch in der Config, laesst sich aber nicht mehr
        // lesen (Windows-Verschluesselung, anderer userData-Ordner).
        el.textContent = t('msg.passwordUnreadable');
      } else if (info.hasPassword) {
        el.textContent = t('msg.passwordSet');
      } else {
        el.textContent = t('msg.passwordUnset');
      }
    }).catch((e) => logError('accounts.liste', e));
  } catch (e) { logError('accounts.liste', e); }
  editingAccountId = accountId || null;
  const modal = document.getElementById('accountModal');
  const title = document.getElementById('accountModalTitle');
  // Die Charakterliste fuellen (aus der API-Abfrage in den Einstellungen).
  try { fuelleCharakterListe(); }  catch (e) { logError('accounts.aktion', e); }
  if (accountId) {
    const acc = config.accounts.find(a=>a.id===accountId);
    title.textContent = t('acc.editTitle');
    document.getElementById('accName').value = acc.name || '';
    document.getElementById('accProfileFile').value = acc.profileFile || '';
    document.getElementById('accEmail').value = acc.email || '';
    document.getElementById('accCharacter').value = acc.character || '';
    document.getElementById('accPassword').value = '';
    document.getElementById('accPassword').placeholder = acc.passwordEnc ? t('acc.pwSaved') : t('acc.pwEnter');
    const apiFeld = document.getElementById('accApiKey');
    if (apiFeld) {
      apiFeld.value = '';
      apiFeld.dataset.loeschen = '0';
      apiFeld.placeholder = acc.apiKeyEnc ? t('acc.apiKeySaved') : t('acc.apiKeyPlaceholder');
    }
    document.getElementById('accNotes').value = acc.notes || '';
    document.getElementById('accTags').value = Array.isArray(acc.tags) ? acc.tags.join(', ') : '';
    // Der Anmeldeanbieter gilt nur fuer dieses Konto. Leer heisst:
    // die globale Einstellung aus den Tool-Einstellungen gilt.
    document.getElementById('accProvider').value = acc.provider || '';
    document.getElementById('accExtraArgs').value = acc.extraArgs || '';
    document.getElementById('accCredDelay').value = acc.credDelayMs ?? '';
    const sl = document.getElementById('accSessionLimit');
    if (sl) sl.value = acc.sessionLimitMinutes || '';
  } else {
    title.textContent = t('acc.newTitle');
    document.getElementById('accName').value = '';
    document.getElementById('accProfileFile').value = '';
    document.getElementById('accEmail').value = '';
    document.getElementById('accCharacter').value = '';
    document.getElementById('accPassword').value = '';
    document.getElementById('accPassword').placeholder = t('acc.pwEnter');
    document.getElementById('accNotes').value = '';
    document.getElementById('accTags').value = '';
    document.getElementById('accProvider').value = '';
    const apiFeldNeu = document.getElementById('accApiKey');
    if (apiFeldNeu) {
      apiFeldNeu.value = '';
      apiFeldNeu.dataset.loeschen = '0';
      apiFeldNeu.placeholder = t('acc.apiKeyPlaceholder');
    }
    document.getElementById('accExtraArgs').value = '';
    document.getElementById('accCredDelay').value = '';
    const slNeu = document.getElementById('accSessionLimit');
    if (slNeu) slNeu.value = '';
  }
  modalOeffnen(modal, document.getElementById('accName'));
}

document.getElementById('btnAddAccount').addEventListener('click', () => openAccountModal(null));
document.getElementById('accCancel').addEventListener('click', () => modalSchliessen(document.getElementById('accountModal')));
document.getElementById('accProfileAuto').addEventListener('click', () => {
  const name = document.getElementById('accName').value;
  document.getElementById('accProfileFile').value = profilName(name);
});
const btnProfileExport = document.getElementById('accProfileExport');
if (btnProfileExport) {
  btnProfileExport.addEventListener('click', async () => {
    if (!editingAccountId) { showError(t('acc.profileExport'), t('acc.saveFirst')); return; }
    try {
      const r = await window.api.exportProfile(editingAccountId);
      if (r && r.ok) appendLog(t('acc.profileExported').replace('{path}', r.datei || ''));
      else if (r && !r.abgebrochen) showError(t('acc.profileExport'), (r && r.fehler) || '');
    } catch (e) { logError('accounts.aktion', e); }
  });
}
const btnProfileImport = document.getElementById('accProfileImport');
if (btnProfileImport) {
  btnProfileImport.addEventListener('click', async () => {
    if (!editingAccountId) { showError(t('acc.profileImport'), t('acc.saveFirst')); return; }
    try {
      const r = await window.api.importProfile(editingAccountId);
      if (r && r.ok) {
        document.getElementById('accProfileFile').value = r.profileFile || '';
        appendLog(t('acc.profileImported').replace('{name}', r.profileFile || ''));
      } else if (r && !r.abgebrochen) showError(t('acc.profileImport'), (r && r.fehler) || '');
    } catch (e) { logError('accounts.aktion', e); }
  });
}

document.getElementById('accSave').addEventListener('click', async () => {
  const name = document.getElementById('accName').value.trim();
  if (!name) { showError(t('acc.needName'), t('acc.needNameHint')); return; }
  let profileFile = document.getElementById('accProfileFile').value.trim();
  if (!profileFile) profileFile = profilName(name);
  const email = document.getElementById('accEmail').value.trim();
  const password = document.getElementById('accPassword').value;
  const character = document.getElementById('accCharacter').value.trim();
  const notes = document.getElementById('accNotes').value.trim();
  // Tags: Komma-getrennt, getrimmt, ohne Leere und Dubletten.
  const tags = Array.from(new Set(String(document.getElementById('accTags').value || '')
    .split(',')
    .map(x => x.trim().slice(0, 24))
    .filter(Boolean))).slice(0, 10);
  // Der Anmeldeanbieter gilt nur fuer dieses Konto. Leer heisst: die
  // globale Einstellung aus den Tool-Einstellungen wird benutzt.
  const provider = document.getElementById('accProvider').value;
  // Die Argumente und die Verzoegerung gelten nur fuer dieses
  // Konto. Leer heisst: die globale Einstellung gilt.
  const extraArgs = document.getElementById('accExtraArgs').value.trim();
  const delayFeld = document.getElementById('accCredDelay').value.trim();
  const credDelayMs = delayFeld === '' ? null : Math.max(5000, Number(delayFeld) || 0);
  const limitFeld = document.getElementById('accSessionLimit');
  const limitRoh = limitFeld ? Number(String(limitFeld.value || '0').trim()) : 0;
  const sessionLimitMinutes = Number.isFinite(limitRoh) ? Math.min(1440, Math.max(0, Math.round(limitRoh))) : 0;
  let targetId = editingAccountId;

  // Duplikatspruefung: gleicher Name, gleiche Email oder gleiche Profildatei
  const dupes = config.accounts.filter(a => {
    if (a.id === editingAccountId) return false;
    const reasons = [];
    if (name && String(a.name||'').trim().toLowerCase() === name.toLowerCase()) reasons.push('Name');
    if (email && String(a.email||'').trim().toLowerCase() === email.toLowerCase()) reasons.push('E-Mail');
    if (profileFile && String(a.profileFile||'').trim().toLowerCase() === profileFile.toLowerCase()) reasons.push('Profil');
    return reasons.length ? reasons : false;
  });
  if (dupes.length) {
    const detail = dupes.map(d => {
      const rs = [];
      if (name && String(d.name||'').trim().toLowerCase() === name.toLowerCase()) rs.push('Name');
      if (email && String(d.email||'').trim().toLowerCase() === email.toLowerCase()) rs.push('E-Mail');
      if (profileFile && String(d.profileFile||'').trim().toLowerCase() === profileFile.toLowerCase()) rs.push('Profil');
      return `"${d.name}" (${rs.join(', ')})`;
    }).join('\n');
    const proceed = confirm(t('acc.duplicateConfirm').replace('{detail}', detail));
    if (!proceed) return;
  }

  // Nur das eine Konto wird gespeichert. Der Hauptprozess fasst dabei
  // die Historie (Spielzeit, letzte Sitzung) nicht an - die gehoert
  // ihm, nicht dem Renderer.
  // Wichtig: der Knopf wird waehrend des Speicherns deaktiviert.
  // Sonst erzeugt ein Doppeltipp zwei Konten (jeder Klick vergibt
  // eine neue ID, und die Dublettenpruefung laeuft gegen den noch
  // nicht aktualisierten Stand).
  const speichernKnopf = document.getElementById('accSave');
  if (speichernKnopf) speichernKnopf.disabled = true;
  const apiFeld = document.getElementById('accApiKey');
  const apiKey = apiFeld ? apiFeld.value.trim() : '';
  const apiKeyLoeschen = !!(apiFeld && apiFeld.dataset.loeschen === '1');
  const daten = { id: editingAccountId || neueId(), name, profileFile, email, character, notes, tags, provider, extraArgs, credDelayMs, sessionLimitMinutes };
  // Nur senden, wenn ein neuer Schluessel eingegeben oder ausdruecklich
  // geloescht wurde. Ein leeres Feld laesst den gespeicherten Schluessel
  // unangetastet.
  if (apiKey) daten.apiKey = apiKey;
  else if (apiKeyLoeschen) daten.apiKey = '';
  let gespeichert = null;
  try {
    gespeichert = await window.api.updateAccount(daten);
  } catch (e) {
    logError('accounts.liste', e);
    showError(t('acc.saveFailed'), e.message);
    return;
  }
  if (!gespeichert || !gespeichert.ok) {
    showError(t('acc.saveFailed'), t('acc.saveFailedHint'));
    return;
  }
  if (gespeichert.apiKeyFehler) {
    showError(t('acc.apiKeyFailed'), gespeichert.apiKeyFehler);
  }
  targetId = daten.id;
  if (password) {
    try {
      const r = await window.api.setAccountPassword(targetId, password);
      if (r && r.hasPassword) appendLog(t('msg.passwordSaved'));
      else { appendLog(t('msg.passwordFailed')); showError(t('acc.pwNoEncryption'), t('acc.pwNoEncryptionHint')); }
    }
    catch (e) { appendLog(t('acc.pwSaveFailed') + e.message); showError(t('acc.pwSaveFailed'), e.message); }
  }
  // Wichtig: das Passwortfeld wird geleert. Sonst bleibt das
  // Klartext-Passwort im DOM stehen, bis der Dialog das naechste Mal
  // geoeffnet wird.
  try {
    const pwFeld = document.getElementById('accPassword');
    if (pwFeld) pwFeld.value = '';
  } catch (e) { logError('accounts.liste', e); }
  // Der Stand im Renderer wird neu geholt - dort steht jetzt auch die
  // Historie aus der Datei.
  config = await window.api.getConfig();
  if (speichernKnopf) speichernKnopf.disabled = false;
  systemRefreshNachKontoAenderung();
  modalSchliessen(document.getElementById('accountModal'));
  renderAccounts();
  appendLog(t('acc.saved'));
});

// API-Schluessel im Dialog zum Loeschen vormerken. Gespeichert wird
// erst mit "Speichern" - so laesst sich ein Versehen abbrechen.
const btnAccApiKeyDelete = document.getElementById('btnAccApiKeyDelete');
if (btnAccApiKeyDelete && !btnAccApiKeyDelete.dataset.gebunden) {
  btnAccApiKeyDelete.dataset.gebunden = '1';
  btnAccApiKeyDelete.addEventListener('click', () => {
    const feld = document.getElementById('accApiKey');
    if (!feld) return;
    feld.value = '';
    feld.dataset.loeschen = '1';
    feld.placeholder = t('acc.apiKeyWillDelete');
  });
}

// Statistik eines Kontos zuruecksetzen
const btnAccResetStats = document.getElementById('accResetStats');
if (btnAccResetStats) {
  btnAccResetStats.addEventListener('click', async () => {
    if (!editingAccountId) return;
    if (!confirm(t('acc.resetStatsConfirm'))) return;
    await statistikZuruecksetzen(editingAccountId);
    // Der Dialog bleibt offen. Vorher wurde er geschlossen - und damit
    // waren alle ungespeicherten Aenderungen (Name, E-Mail, Notiz,
    // Charakter, Passwort) weg.
  });
}

// Settings

// ---- Suche / Filter ----
if (accSearchEl) accSearchEl.addEventListener('input', () => renderAccounts());
if (accFilterEl) accFilterEl.addEventListener('change', () => renderAccounts());
if (accSortEl) accSortEl.addEventListener('change', () => renderAccounts());

// ---- Import / Export ----
const btnExport = document.getElementById('btnExportAccounts');
if (btnExport) btnExport.addEventListener('click', async () => {
  try {
    const r = await window.api.exportAccounts();
    if (r && r.ok) {
      appendLog(anzahlText('acc.exportDoneOne', 'acc.exportDone', r.count).replace('{count}', r.count).replace('{path}', r.filePath));
    } else {
      // Wichtig: der Export kann auch ohne Fehler abbrechen - wenn der
      // Nutzer den Dateidialog abbricht. Sonst passiert sichtbar gar
      // nichts und der Knopf wirkt kaputt.
      appendLog(t('acc.exportFailed') + (r && r.error ? ': ' + r.error : ''));
    }
  } catch (e) { showError(t('acc.exportFailed'), e.message); }
});

const btnImport = document.getElementById('btnImportAccounts');
const accImportFile = document.getElementById('accImportFile');
if (btnImport) btnImport.addEventListener('click', () => accImportFile && accImportFile.click());
if (accImportFile) accImportFile.addEventListener('change', async () => {
  const file = accImportFile.files && accImportFile.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const r = await window.api.importAccounts(text);
    if (r && r.ok) {
      appendLog(anzahlText('acc.importDoneOne', 'acc.importDone', r.added).replace('{count}', r.added));
      if (r.updated && r.updated.length) {
        appendLog(anzahlText('acc.importUpdatedOne', 'acc.importUpdated', r.updated.length).replace('{count}', r.updated.length)
          + ' ' + r.updated.join(', '));
      }
      if (r.skipped && r.skipped.length) appendLog(t('msg.skipped') + r.skipped.join(', '));
      config = await window.api.getConfig();
      renderAccounts();
      systemRefreshNachKontoAenderung();
    } else {
      // Wichtig: ein Fehler muss sichtbar sein. Vorher passierte
      // sichtbar gar nichts - der Nutzer wusste nicht, ob der Import
      // geklappt hat.
      appendLog(t('acc.importFailed') + (r && (r.error || r.fehler) ? ': ' + (r.error || r.fehler) : ''));
      showError(t('acc.importFailed'), (r && (r.error || r.fehler)) || '');
    }
  } catch (e) {
    showError(t('acc.importFailed'), e.message);
  } finally {
    accImportFile.value = '';
  }
});

