// ============================================================
// Sicherungs-Wiederherstellung: Vorschau und Cloud-Hinweis
// ============================================================
function backupVorschauZeilen(vorschau) {
  const v = vorschau && typeof vorschau === 'object' ? vorschau : {};
  const konten = Array.isArray(v.konten) && v.konten.length ? v.konten.join(', ') : t('set.backupPreviewNone');
  const cfg = Array.isArray(v.configAenderungen) && v.configAenderungen.length
    ? v.configAenderungen.join(', ') : t('set.backupPreviewNone');
  return [
    t('set.backupPreviewFiles').replace('{count}', Number(v.dateien) || 0),
    t('set.backupPreviewAccounts').replace('{list}', konten),
    t('set.backupPreviewConfig').replace('{list}', cfg),
    t('set.backupPreviewEncrypted').replace('{value}', v.verschluesselt ? t('set.backupPreviewYes') : t('set.backupPreviewNo')),
  ].join('\n');
}

async function backupVorschauVorRestore(quelle, passwort, info) {
  const api = (typeof window !== 'undefined' && window.api) ? window.api : {};
  let ergebnis;
  if (typeof api.backupVorschau !== 'function') {
    // Aeltere Backend-Staende: bisherige Rueckfrage beibehalten.
    const okAlt = (typeof bestaetigenDialog === 'function')
      ? await bestaetigenDialog(t('set.restoreBackupConfirm'), { okText: t('set.backupPreviewOk') })
      : false;
    return okAlt ? { ok: true, alt: true } : { ok: false, abgebrochen: true };
  }
  ergebnis = (typeof backupVorschauAbfragen === 'function')
    ? await backupVorschauAbfragen(api, quelle, passwort)
    : { ok: false, abgebrochen: false, fehler: 'unbekannt' };
  if (!ergebnis.ok) {
    if (ergebnis.abgebrochen) return { ok: false, abgebrochen: true };
    const code = String(ergebnis.fehler || '');
    if (info) {
      info.textContent = /PASSWORT_FALSCH|falsch|entschluessel/i.test(code)
        ? t('set.backupPreviewWrongPass')
        : t('set.backupPreviewFailed').replace('{error}', code || '?');
    }
    return { ok: false, abgebrochen: false, fehler: code };
  }
  const text = backupVorschauZeilen(ergebnis.vorschau);
  const ok = (typeof bestaetigenDialog === 'function')
    ? await bestaetigenDialog(text, {
      titel: t('set.backupPreviewTitle'),
      okText: t('set.backupPreviewOk'),
      cancelText: t('confirm.cancel'),
    })
    : false;
  if (!ok) return { ok: false, abgebrochen: true };
  return { ok: true, vorschau: ergebnis.vorschau };
}

function backupCloudHinweisAnwenden(status) {
  const el = document.getElementById('setBackupCloudHint');
  if (!el) return;
  const an = !!(status && status.cloudPfad === true);
  el.style.display = an ? '' : 'none';
}

async function backupCloudHinweisAktualisieren(status) {
  if (status !== undefined) { backupCloudHinweisAnwenden(status); return; }
  if (typeof window === 'undefined' || !window.api || typeof window.api.backupStatus !== 'function') {
    backupCloudHinweisAnwenden(null);
    return;
  }
  try {
    const st = await window.api.backupStatus();
    backupCloudHinweisAnwenden(st);
  } catch (e) { backupCloudHinweisAnwenden(null); }
}

if (typeof window !== 'undefined') {
  /* __exportiert */
  window.backupVorschauZeilen = backupVorschauZeilen;
  window.backupVorschauVorRestore = backupVorschauVorRestore;
  window.backupCloudHinweisAnwenden = backupCloudHinweisAnwenden;
  window.backupCloudHinweisAktualisieren = backupCloudHinweisAktualisieren;
}
