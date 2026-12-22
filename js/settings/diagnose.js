// ============================================================
// Einstellungen: Diagnose-Assistent und Problem melden
// ============================================================
let _diagAssistentLaeuft = false;
let _diagProblemLaeuft = false;

function diagEintragIdText(id) {
  const k = String(id || '');
  if (k === 'kalibrierung') return t('diagAssistent.id.kalibrierung');
  if (k === 'config') return t('diagAssistent.id.config');
  if (k === 'sicherung') return t('diagAssistent.id.sicherung');
  if (k === 'pfade') return t('diagAssistent.id.pfade');
  if (k === 'rechte') return t('diagAssistent.id.rechte');
  if (k === 'updates') return t('diagAssistent.id.updates');
  if (k === 'addons') return t('diagAssistent.id.addons');
  if (k === 'vault') return t('diagAssistent.id.vault');
  if (k === 'speicher') return t('diagAssistent.id.speicher');
  return t('diagAssistent.item').replace('{id}', k || '?');
}

function diagStatusText(status) {
  if (status === 'ok') return t('diagAssistent.status.ok');
  if (status === 'fail') return t('diagAssistent.status.fail');
  return t('diagAssistent.status.warn');
}

function diagAktionText(aktion) {
  if (aktion === 'kalibrieren') return t('diagAssistent.aktion.kalibrieren');
  if (aktion === 'einstellungen') return t('diagAssistent.aktion.einstellungen');
  if (aktion === 'sicherung') return t('diagAssistent.aktion.sicherung');
  if (aktion === 'pfade') return t('diagAssistent.aktion.pfade');
  return '';
}

function diagAktionAusfuehren(aktion) {
  const scrollZu = (el) => {
    if (!el) return;
    try { if (el.scrollIntoView) el.scrollIntoView({ block: 'center' }); } catch (e) { /* egal */ }
    try { if (el.focus) el.focus(); } catch (e2) { /* egal */ }
  };
  if (aktion === 'kalibrieren') {
    scrollZu(document.getElementById('btnCalibrateLogin') || document.getElementById('calibStateLogin'));
    return;
  }
  if (aktion === 'einstellungen') {
    const such = document.getElementById('setSearch');
    if (such) { try { such.scrollIntoView({ block: 'center' }); } catch (e) { /* egal */ } }
    scrollZu(such);
    return;
  }
  if (aktion === 'sicherung') {
    scrollZu(document.getElementById('setBackupScheduleEnabled') || document.getElementById('btnBackupSelftest'));
    return;
  }
  if (aktion === 'pfade') {
    (async () => {
      try {
        if (typeof window !== 'undefined' && window.api && typeof window.api.appPaths === 'function') {
          const p = await window.api.appPaths();
          const ziel = (p && (p.config || p.dataDir)) || '';
          if (ziel && typeof window.api.showInFolder === 'function') {
            await window.api.showInFolder(ziel);
            return;
          }
        }
      } catch (e) { logError('settings.dialog', e); }
      scrollZu(document.getElementById('btnOpenDataFolder') || document.getElementById('setProfileDir'));
    })();
  }
}

function diagAssistentZeichnen(r) {
  const box = document.getElementById('diagAssistentErgebnis');
  const info = document.getElementById('diagAssistentInfo');
  if (!box) return;
  if (!r || r.ok !== true) {
    box.innerHTML = '';
    if (info) info.textContent = t('diagAssistent.failed').replace('{error}', (r && (r.fehler || r.error)) || '?');
    return;
  }
  const eintraege = Array.isArray(r.eintraege) ? r.eintraege : [];
  const z = r.zusammenfassung && typeof r.zusammenfassung === 'object' ? r.zusammenfassung : { ok: 0, warn: 0, fail: 0 };
  const teile = ['<div class="diag-summary" role="status">' + esc(t('diagAssistent.summary')
    .replace('{ok}', Number(z.ok) || 0).replace('{warn}', Number(z.warn) || 0).replace('{fail}', Number(z.fail) || 0)) + '</div>'];
  teile.push('<ul class="diag-list">');
  for (const e of eintraege) {
    const status = e && e.status === 'ok' ? 'ok' : (e && e.status === 'fail' ? 'fail' : 'warn');
    const symbol = status === 'ok' ? '✓' : (status === 'fail' ? '✗' : '!');
    const aktion = e && e.aktion ? String(e.aktion) : '';
    const aktionText = diagAktionText(aktion);
    teile.push('<li class="diag-entry diag-' + status + '">'
      + '<span class="diag-icon" aria-hidden="true">' + symbol + '</span>'
      + '<span class="diag-label">' + esc(diagEintragIdText(e && e.id)) + ' <span class="muted small">(' + esc(diagStatusText(status)) + ')</span></span>'
      + (e && e.wert ? '<span class="muted small diag-wert">' + esc(t('diagAssistent.value').replace('{wert}', e.wert)) + '</span>' : '')
      + (aktionText ? '<button type="button" class="btn btn-sm" data-diag-aktion="' + esc(aktion) + '" aria-label="'
        + esc(aktionText + ': ' + diagEintragIdText(e && e.id)) + '">' + esc(aktionText) + '</button>' : '')
      + '</li>');
  }
  teile.push('</ul>');
  box.innerHTML = teile.join('');
  if (info) info.textContent = '';
}

async function diagAssistentStarten() {
  if (_diagAssistentLaeuft) return null;
  const btn = document.getElementById('btnDiagAssistent');
  const info = document.getElementById('diagAssistentInfo');
  const box = document.getElementById('diagAssistentErgebnis');
  if (!window.api || typeof window.api.diagAssistent !== 'function') {
    if (info) info.textContent = t('diagAssistent.failed').replace('{error}', '?');
    return null;
  }
  _diagAssistentLaeuft = true;
  if (btn) btn.disabled = true;
  if (box) box.innerHTML = '';
  if (info) info.textContent = t('diagAssistent.running');
  try {
    const r = await window.api.diagAssistent();
    diagAssistentZeichnen(r);
    return r;
  } catch (e) {
    logError('settings.dialog', e);
    if (info) info.textContent = t('diagAssistent.failed').replace('{error}', (e && e.message) || String(e));
    return null;
  } finally {
    _diagAssistentLaeuft = false;
    if (btn) btn.disabled = false;
  }
}

async function diagProblemMelden() {
  if (_diagProblemLaeuft) return null;
  const btn = document.getElementById('btnProblemMelden');
  const info = document.getElementById('diagAssistentInfo');
  const altInfo = document.getElementById('setDiagInfo');
  const setzeInfo = (text) => { if (info) info.textContent = text; if (altInfo) altInfo.textContent = text; };
  if (!window.api || typeof window.api.diagProblem !== 'function') {
    setzeInfo(t('diagAssistent.problemFailed').replace('{error}', '?'));
    return null;
  }
  _diagProblemLaeuft = true;
  if (btn) btn.disabled = true;
  setzeInfo(t('diagAssistent.problemRunning'));
  try {
    const r = await window.api.diagProblem();
    if (!r || r.ok !== true || !r.url) {
      setzeInfo(t('diagAssistent.problemFailed').replace('{error}', (r && (r.fehler || r.error)) || '?'));
      return null;
    }
    if (/^https?:\/\//i.test(String(r.url))) {
      if (typeof window.api.openExternal === 'function') await window.api.openExternal(String(r.url));
    }
    setzeInfo(t('diagAssistent.problemOpened').replace('{titel}', r.titel || r.url));
    return r;
  } catch (e) {
    logError('settings.dialog', e);
    setzeInfo(t('diagAssistent.problemFailed').replace('{error}', (e && e.message) || String(e)));
    return null;
  } finally {
    _diagProblemLaeuft = false;
    if (btn) btn.disabled = false;
  }
}

(function bindeDiagAssistent() {
  const btn = document.getElementById('btnDiagAssistent');
  if (btn) btn.addEventListener('click', () => { diagAssistentStarten(); });
  const problem = document.getElementById('btnProblemMelden');
  if (problem) problem.addEventListener('click', () => { diagProblemMelden(); });
  const box = document.getElementById('diagAssistentErgebnis');
  if (box) {
    box.addEventListener('click', (e) => {
      const knopf = e.target && e.target.closest ? e.target.closest('[data-diag-aktion]') : null;
      if (knopf) diagAktionAusfuehren(knopf.dataset.diagAktion || '');
    });
  }
})();

if (typeof window !== 'undefined') {
  /* __exportiert */
  window.diagEintragIdText = diagEintragIdText;
  window.diagStatusText = diagStatusText;
  window.diagAktionText = diagAktionText;
  window.diagAktionAusfuehren = diagAktionAusfuehren;
  window.diagAssistentZeichnen = diagAssistentZeichnen;
  window.diagAssistentStarten = diagAssistentStarten;
  window.diagProblemMelden = diagProblemMelden;
}
