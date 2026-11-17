// ============================================================
// Protokoll und Fehlerprotokoll
// ============================================================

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
      logError('settings.dialog', e);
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
      logError('settings.dialog', e);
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
      logError('settings.dialog', e);
      if (info) info.textContent = t('set.csvFailed');
    }
  });
}
// Nach window legen, damit die anderen Dateien die Funktionen finden.
//
// Wichtig: Die Dateien teilen sich den globalen Scope. Ohne das
// waeren die Funktionen nach der Aufteilung unerreichbar.
if (typeof window !== 'undefined') {
  /* __exportiert */
  window.zeigeTextFenster = zeigeTextFenster;
}
