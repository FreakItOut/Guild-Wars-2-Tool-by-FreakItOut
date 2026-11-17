// ============================================================
// Protokoll und Zwischenablage
// ============================================================
// Aktiver Filter fuer das Ereignisprotokoll.
let _logFilter = '';
function setzeLogFilter(text) {
  _logFilter = String(text || '');
  wendeLogFilterAn();
}

// Blendet die Protokoll-Eintraege aus, die nicht zum Filter passen.
function wendeLogFilterAn() {
  const suche = _logFilter.trim().toLowerCase();
  const eintraege = logBox.querySelectorAll('.entry');
  let sichtbar = 0;
  for (const el of eintraege) {
    const treffer = !suche || el.textContent.toLowerCase().includes(suche);
    el.style.display = treffer ? '' : 'none';
    if (treffer) sichtbar++;
  }
  const zaehler = document.getElementById('logCount');
  if (zaehler) {
    zaehler.textContent = suche
      ? t('acc.logCount').replace('{shown}', sichtbar).replace('{total}', eintraege.length)
      : '';
  }
}

function appendLog(msg){
  const d=document.createElement('div');
  d.className='entry';
  const zeit=datumText(new Date(), { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  d.textContent=`[${zeit}] ${msg}`;
  logBox.prepend(d);
  while (logBox.childElementCount > 200) logBox.removeChild(logBox.lastChild);
  // Nur anzeigen, wenn der aktive Filter passt
  if (_logFilter) {
    const suche = _logFilter.trim().toLowerCase();
    d.style.display = d.textContent.toLowerCase().includes(suche) ? '' : 'none';
  }
}

// Die Knöpfe am Protokoll.
const btnLogClear = document.getElementById('btnLogClear');
if (btnLogClear) btnLogClear.addEventListener('click', () => leereLog());
const btnLogReload = document.getElementById('btnLogReload');
if (btnLogReload) btnLogReload.addEventListener('click', () => ladeLogAusDatei());

// Das Protokoll leeren.
//
// Wichtig: die Box war nur ein_impliziter_ Cut bei 200 Zeilen.
// Ein Knopf zum Leeren fehlte (anders als bei der Zwischenablage).
function leereLog() {
  const logBox = document.getElementById('logBox');
  if (logBox) logBox.innerHTML = '';
  if (typeof window.api.clearLogFile === 'function') {
    window.api.clearLogFile().catch((e) => logError('core.zustand', e));
  }
}

// Das Protokoll aus der Datei laden.
//
// Wichtig: die Datei neben der EXE war fuer den Nutzer nicht
// erreichbar - er sollte sie aber im Fehlerbericht mitschicken
// koennen.
async function ladeLogAusDatei() {
  const logBox = document.getElementById('logBox');
  if (!logBox) return;
  try {
    if (typeof window.api.readLogFile !== 'function') return;
    const r = await window.api.readLogFile();
    if (r && r.inhalt) {
      logBox.innerHTML = '';
      const zeilen = r.inhalt.split(/\r?\n/).filter(Boolean).slice(-200);
      for (const z of zeilen.reverse()) appendLog(z, true);
    }
  } catch (e) { logError('core.zustand', e); }
}

// ============================================================
// Zwischenablage-History
// ============================================================
// Die zuletzt kopierten Wegpunkt-Codes werden gemerkt, damit sie nicht
// jedes Mal aus dem Ereignisprotokoll heraussucht werden muessen.
const CLIP_HISTORY_KEY = 'gw2-clipboard-history';
const CLIP_HISTORY_MAX = 20;

function ladeClipHistory() {
  try {
    const raw = localStorage.getItem(CLIP_HISTORY_KEY);
    if (!raw) return [];
    const liste = JSON.parse(raw);
    return Array.isArray(liste) ? liste : [];
  } catch (e) {
    logError('core.zustand', e);
    return [];
  }
}

function merkeClip(text) {
  const wert = String(text || '').trim();
  if (!wert) return;
  const liste = ladeClipHistory().filter(e => e.text !== wert);
  liste.unshift({ text: wert, time: Date.now() });
  if (liste.length > CLIP_HISTORY_MAX) liste.length = CLIP_HISTORY_MAX;
  try { localStorage.setItem(CLIP_HISTORY_KEY, JSON.stringify(liste)); }
  catch (e) { logError('core.zustand', e); }
  // Und fuer die Sicherung ablegen (siehe sichereLocalDaten).
  sichereLocalDaten();
  // Die Liste im Fenster aktualisieren - sonst sieht man die
  // kopierten Codes erst nach einem Neustart.
  renderClipHistory();
}

// Die Zwischenablage-History anzeigen.
//
// Vorher wurden die kopierten Codes zwar gemerkt, aber nirgends
// angezeigt - sie waren fuer den Nutzer unerreichbar.
function renderClipHistory() {
  const box = document.getElementById('clipBox');
  if (!box) return;
  const liste = ladeClipHistory();
  const zaehler = document.getElementById('clipCount');
  if (zaehler) zaehler.textContent = liste.length ? String(liste.length) : '';
  if (!liste.length) {
    box.innerHTML = '<div class="muted small">' + esc(t('clip.empty')) + '</div>';
    return;
  }
  box.innerHTML = liste.map((e, i) => {
    let zeit = '';
    try {
      zeit = new Date(e.time || Date.now())
        .toLocaleTimeString(typeof gebiet === 'function' ? gebiet() : 'de-DE', { hour: '2-digit', minute: '2-digit' });
    } catch (err) { zeit = ''; }
    const text = String(e.text || '');
    const kurz = text.length > 60 ? text.slice(0, 60) + '…' : text;
    return '<button class="clip-item" data-clip-index="' + i + '" title="' + esc(t('clip.copy')) + '">'
      + '<span class="clip-text">' + esc(kurz) + '</span>'
      + '<span class="clip-time muted small">' + esc(zeit) + '</span></button>';
  }).join('');
}

// Die Zwischenablage leeren.
function leereClipHistory() {
  try { localStorage.removeItem(CLIP_HISTORY_KEY); } catch (e) { logError('core.zustand', e); }
  renderClipHistory();
}
// Nach window legen, damit die anderen Module die Funktionen finden.
//
// Wichtig: Die Dateien teilen sich den globalen Scope. Ohne das
// waeren die Funktionen nach der Aufteilung unerreichbar.
if (typeof window !== 'undefined') {
  /* __exportiert */
  window.setzeLogFilter = setzeLogFilter;
  window.wendeLogFilterAn = wendeLogFilterAn;
  window.appendLog = appendLog;
  window.leereLog = leereLog;
  window.ladeLogAusDatei = ladeLogAusDatei;
  window.ladeClipHistory = ladeClipHistory;
  window.merkeClip = merkeClip;
  window.renderClipHistory = renderClipHistory;
  window.leereClipHistory = leereClipHistory;
}
