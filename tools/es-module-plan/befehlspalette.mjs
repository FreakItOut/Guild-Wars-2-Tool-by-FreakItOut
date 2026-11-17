import { t, applyTranslations } from './i18n.mjs';
import { logError, appendLog, esc, config } from './core.mjs';
import { tabFuerView } from './browsers.mjs';
import { openSettings } from './settings.mjs';
import { ladeDashboard } from './uebersicht.mjs';
import { ladeAddons } from './addons.mjs';

// ============================================================
// Befehlspalette (Strg+K)
// ============================================================
// Eine Suchleiste fuer alles: Reiter, Webseiten und Aktionen.
// Statt sich durch elf Reiter zu klicken, tippt man "blish" oder
// "preis" und landet direkt am Ziel.
//
// Die Palette wird erst beim ersten Oeffnen gebaut - dann ist die
// Sprache geladen, und t() liefert die richtigen Texte.
let _paletteOffen = false;
let _paletteEintraege = [];
let _paletteAuswahl = 0;
let _paletteFokusVorher = null;

// Zuletzt benutzte Befehle. Sie stehen beim naechsten Oeffnen oben -
// bei elf Reitern und ueber 40 Webseiten ist das der schnellste Weg.
const PALETTE_RECENT_KEY = 'gw2-palette-recent';
function paletteLetzteLaden() {
  try {
    const a = JSON.parse(localStorage.getItem(PALETTE_RECENT_KEY) || '[]');
    return Array.isArray(a) ? a.filter(x => typeof x === 'string').slice(0, 8) : [];
  } catch (e) { return []; }
}
function paletteLetzteMerken(id) {
  if (!id) return;
  try {
    const a = paletteLetzteLaden().filter(x => x !== id);
    a.unshift(id);
    localStorage.setItem(PALETTE_RECENT_KEY, JSON.stringify(a.slice(0, 8)));
  } catch (e) { /* localStorage gesperrt */ }
}

// Fuzzy-Bewertung: erst exakte Teiltreffer, dann Zeichen in
// Reihenfolge. "blish" findet so auch "Blish HUD", "einst" findet
// "Einstellungen". -1 heisst: passt nicht.
function palettePunkte(text, suche) {
  if (!suche) return 0;
  const idx = text.indexOf(suche);
  if (idx >= 0) {
    let p = 1000 - idx;
    if (idx === 0) p += 200;
    if (idx > 0 && /[\s\-_/.]/.test(text[idx - 1])) p += 100;
    return p;
  }
  let ti = 0;
  let score = 0;
  let last = -2;
  for (let si = 0; si < suche.length; si++) {
    const c = suche[si];
    let found = -1;
    for (let j = ti; j < text.length; j++) {
      if (text[j] === c) { found = j; break; }
    }
    if (found < 0) return -1;
    score += 10;
    if (found === last + 1) score += 15;
    if (found === 0 || /[\s\-_/.]/.test(text[found - 1])) score += 25;
    last = found;
    ti = found + 1;
  }
  return score;
}

function paletteOeffnenWebseite(tab, url) {
  if (!tab) return;
  const knopf = document.querySelector('.tab-btn[data-view="' + tab.view + '"]');
  if (knopf) knopf.click();
  // Der Reiter wird erst beim Oeffnen aufgebaut - deshalb kurz warten.
  setTimeout(() => {
    try {
      const sel = document.getElementById(tab.prefix + 'Select');
      if (sel) {
        sel.value = url;
        sel.dispatchEvent(new Event('change'));
      }
    } catch (e) { logError('palette', e); }
  }, 150);
}

function paletteEintraegeBauen() {
  const liste = [];
  // Alle Reiter.
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    const titel = String(btn.textContent || '').trim();
    if (!titel) return;
    liste.push({
      id: 'tab:' + (btn.dataset.view || titel),
      art: t('palette.tabs'),
      titel,
      run: () => btn.click(),
    });
  });
  // Die festen Webseiten.
  if (typeof WEB_TABS !== 'undefined' && Array.isArray(WEB_TABS)) {
    for (const tab of WEB_TABS) {
      for (const site of (tab.sites || [])) {
        if (!site || !site.url) continue;
        liste.push({
          id: 'site:' + site.url,
          art: t('palette.pages'),
          titel: site.name,
          unter: (tab.titel && typeof t === 'function') ? t(tab.titel) : '',
          run: () => paletteOeffnenWebseite(tab, site.url),
        });
      }
    }
  }
  // Die eigenen Webseiten.
  const eigene = (config && Array.isArray(config.ownSites)) ? config.ownSites : [];
  for (const s of eigene) {
    if (!s || !s.url) continue;
    liste.push({
      id: 'own:' + s.url,
      art: t('palette.pages'),
      titel: s.name || s.url,
      unter: s.url,
      run: () => paletteOeffnenWebseite(tabFuerView('ownsites'), s.url),
    });
  }
  // Aktionen.
  const aktion = (id, titel, run) => liste.push({ id: 'action:' + id, art: t('palette.actions'), titel, run });
  aktion('settings', t('palette.settings'), () => { if (typeof openSettings === 'function') openSettings(); });
  aktion('shortcuts', t('palette.shortcuts'), () => {
    const b = document.getElementById('btnShortcuts');
    if (b) b.click();
  });
  aktion('theme', t('palette.theme'), () => {
    const b = document.getElementById('btnThemeToggle');
    if (b) b.click();
  });
  aktion('exportSettings', t('palette.exportSettings'), async () => {
    try {
      const r = await window.api.exportSettings();
      if (r && r.ok) appendLog(t('set.exportDone'));
    } catch (e) { logError('palette', e); }
  });
  aktion('importSettings', t('palette.importSettings'), async () => {
    try {
      const r = await window.api.importSettings();
      if (r && r.ok) {
        appendLog(t('set.importDone'));
        config = await window.api.getConfig();
      }
    } catch (e) { logError('palette', e); }
  });
  aktion('dashboard', t('palette.dashboard'), () => {
    const b = document.querySelector('.tab-btn[data-view="accounts"]');
    if (b) b.click();
    ladeDashboard(true);
  });
  aktion('addons', t('palette.addons'), () => {
    const b = document.querySelector('.tab-btn[data-view="addon"]');
    if (b) b.click();
    setTimeout(() => { if (typeof ladeAddons === 'function') ladeAddons(); }, 150);
  });
  aktion('alerts', t('palette.alerts'), () => {
    const b = document.querySelector('.tab-btn[data-view="trading"]');
    if (b) b.click();
    setTimeout(() => {
      const f = document.getElementById('alertId');
      if (f) f.focus();
    }, 150);
  });
  aktion('backup', t('palette.backup'), async () => {
    try {
      const r = await window.api.createBackup();
      appendLog((r && r.ok) ? t('set.createBackupDone') : t('set.createBackupFailed'));
    } catch (e) { logError('palette', e); }
  });
  aktion('openData', t('palette.openData'), async () => {
    try {
      const p = await window.api.appPaths();
      if (p && p.dataDir) await window.api.openPath(p.dataDir);
    } catch (e) { logError('palette', e); }
  });
  aktion('errorLog', t('palette.errorLog'), () => {
    if (typeof openSettings === 'function') openSettings();
    setTimeout(() => {
      const b = document.getElementById('btnErrorLog');
      if (b) b.click();
    }, 350);
  });
  return liste;
}

function paletteFiltern(text) {
  const suche = String(text || '').trim().toLowerCase();
  const letzte = paletteLetzteLaden();
  const rang = new Map(letzte.map((id, i) => [id, letzte.length - i]));
  if (!suche) {
    // Zuletzt benutzte zuerst, danach alles andere.
    const nachId = new Map(_paletteEintraege.map(e => [e.id, e]));
    const recent = letzte
      .map(id => nachId.get(id))
      .filter(Boolean)
      .map(e => Object.assign({}, e, { art: t('palette.recent') }));
    const benutzt = new Set(letzte);
    const rest = _paletteEintraege.filter(e => !benutzt.has(e.id));
    return recent.concat(rest).slice(0, 40);
  }
  const treffer = [];
  for (const e of _paletteEintraege) {
    const heu = (e.titel + ' ' + (e.unter || '') + ' ' + e.art).toLowerCase();
    const punkte = palettePunkte(heu, suche);
    if (punkte < 0) continue;
    treffer.push({ e, punkte: punkte + (rang.get(e.id) || 0) * 8 });
  }
  treffer.sort((a, b) => b.punkte - a.punkte);
  return treffer.slice(0, 40).map(x => x.e);
}

function paletteZeichnen(text) {
  const liste = document.getElementById('paletteList');
  if (!liste) return;
  const treffer = paletteFiltern(text);
  _paletteAuswahl = Math.min(_paletteAuswahl, Math.max(0, treffer.length - 1));
  if (!treffer.length) {
    liste.innerHTML = '<div class="palette-empty muted small">' + esc(t('palette.empty')) + '</div>';
    return;
  }
  let letzteArt = '';
  liste.innerHTML = treffer.map((e, i) => {
    let kopf = '';
    if (e.art !== letzteArt) {
      letzteArt = e.art;
      kopf = '<div class="palette-art">' + esc(e.art) + '</div>';
    }
    return kopf + '<button type="button" class="palette-item' + (i === _paletteAuswahl ? ' active' : '') + '" data-palette-index="' + i + '">'
      + '<span class="palette-titel">' + esc(e.titel) + '</span>'
      + (e.unter ? '<span class="muted small">' + esc(e.unter) + '</span>' : '')
      + '</button>';
  }).join('');
  liste.dataset.treffer = JSON.stringify(treffer.map(e => e.titel));
}

function paletteAusfuehren(index) {
  const treffer = paletteFiltern(document.getElementById('paletteInput').value);
  const e = treffer[index];
  if (!e) return;
  paletteLetzteMerken(e.id);
  paletteSchliessen();
  try { e.run(); } catch (err) { logError('palette', err); }
}

function paletteSchliessen() {
  const overlay = document.getElementById('paletteOverlay');
  if (!overlay) return;
  overlay.classList.add('hidden');
  _paletteOffen = false;
  if (_paletteFokusVorher && _paletteFokusVorher.focus) {
    try { _paletteFokusVorher.focus(); } catch (e) { /* egal */ }
  }
}

function paletteBauen() {
  const K = { platzhalter: 'palette.placeholder', fuss: 'palette.foot' };
  const overlay = document.createElement('div');
  overlay.id = 'paletteOverlay';
  overlay.className = 'palette-overlay hidden';
  overlay.innerHTML = ''
    + '<div class="palette" role="dialog" aria-modal="true">'
    + '  <input id="paletteInput" type="text" autocomplete="off" spellcheck="false"'
    + '    placeholder="Befehl oder Seite suchen …" data-i18n-placeholder="' + K.platzhalter + '" />'
    + '  <div id="paletteList" class="palette-list"></div>'
    + '  <div class="palette-foot muted small" data-i18n="' + K.fuss + '">↑ ↓ wählen · Enter öffnen · Esc schließen</div>'
    + '</div>';
  document.body.appendChild(overlay);

  const input = document.getElementById('paletteInput');
  overlay.addEventListener('mousedown', (e) => {
    if (e.target === overlay) paletteSchliessen();
  });
  input.addEventListener('input', () => {
    _paletteAuswahl = 0;
    paletteZeichnen(input.value);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); paletteSchliessen(); return; }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const n = paletteFiltern(input.value).length;
      if (n) _paletteAuswahl = (_paletteAuswahl + 1) % n;
      paletteZeichnen(input.value);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const n = paletteFiltern(input.value).length;
      if (n) _paletteAuswahl = (_paletteAuswahl - 1 + n) % n;
      paletteZeichnen(input.value);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      paletteAusfuehren(_paletteAuswahl);
    }
  });
  document.getElementById('paletteList').addEventListener('click', (e) => {
    const knopf = e.target.closest('[data-palette-index]');
    if (!knopf) return;
    paletteAusfuehren(Number(knopf.dataset.paletteIndex));
  });
}

function paletteOeffnen() {
  if (_paletteOffen) { paletteSchliessen(); return; }
  if (!document.getElementById('paletteOverlay')) paletteBauen();
  _paletteFokusVorher = document.activeElement;
  _paletteEintraege = paletteEintraegeBauen();
  _paletteAuswahl = 0;
  const overlay = document.getElementById('paletteOverlay');
  const input = document.getElementById('paletteInput');
  if (!overlay || !input) return;
  overlay.classList.remove('hidden');
  _paletteOffen = true;
  input.value = '';
  try { applyTranslations(); } catch (e) { /* egal */ }
  paletteZeichnen('');
  setTimeout(() => { try { input.focus(); } catch (e) { /* egal */ } }, 0);
}

function initBefehlspalette() {
  const knopf = document.getElementById('btnPalette');
  if (knopf && !knopf.dataset.gebunden) {
    knopf.dataset.gebunden = '1';
    knopf.addEventListener('click', paletteOeffnen);
  }
  document.addEventListener('keydown', (e) => {
    if (!e.ctrlKey || e.altKey || e.shiftKey) return;
    if (String(e.key).toLowerCase() !== 'k') return;
    // Wichtig: in einem Eingabefeld soll Strg+K nichts kaputt machen -
    // die Palette ist trotzdem erlaubt, sie ist ein eigenes Fenster.
    e.preventDefault();
    paletteOeffnen();
  });
}

// ============================================================
// Exporte (fuer die ES-Module-Umstellung)
// ============================================================
export { PALETTE_RECENT_KEY, _paletteAuswahl, _paletteEintraege, _paletteFokusVorher, _paletteOffen, initBefehlspalette, paletteAusfuehren, paletteBauen, paletteEintraegeBauen, paletteFiltern, paletteLetzteLaden, paletteLetzteMerken, paletteOeffnen, paletteOeffnenWebseite, palettePunkte, paletteSchliessen, paletteZeichnen };
