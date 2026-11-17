// ============================================================
// Suche und Diagnose
// ============================================================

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
    const [ai, ap, st, err, sich] = await Promise.all([
      window.api.appInfo(),
      window.api.appPaths(),
      window.api.storageInfo(),
      window.api.errorLog(),
      window.api.configBackups ? window.api.configBackups() : Promise.resolve({ ok: true, liste: [] }),
    ]);
    const z = [];
    z.push("FreakItOut's GW2 Tool " + ((ai && ai.version) || '?'));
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
    // Die Sicherungen der Konfiguration. Wichtig: Der Nutzer soll
    // sehen, wann zuletzt gesichert wurde - nach einem Absturz ist
    // das die erste Frage.
    z.push('');
    z.push(t('set.diagBackups') + ':');
    const sicherungen = (sich && sich.liste) || [];
    if (sicherungen.length) {
      for (const s of sicherungen) {
        z.push('  ' + (s.aktuell ? '*' : ' ') + ' ' + new Date(s.zeit).toLocaleString()
          + '  ' + groesseText(s.groesse));
      }
    } else {
      z.push('  ' + t('set.diagNone'));
    }
    pre.textContent = z.join('\n');
    if (info) info.textContent = '';
  } catch (e) {
    logError('settings.dialog', e);
    pre.textContent = t('set.diagFailed').replace('{error}', e.message);
  }
}
// Nach window legen, damit die anderen Dateien die Funktionen finden.
//
// Wichtig: Die Dateien teilen sich den globalen Scope. Ohne das
// waeren die Funktionen nach der Aufteilung unerreichbar.
if (typeof window !== 'undefined') {
  /* __exportiert */
  window.filtereEinstellungen = filtereEinstellungen;
  window.ladeDiagnose = ladeDiagnose;
}
