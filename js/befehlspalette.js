// ============================================================
// Befehlspalette (Strg+K) - die Seite im Hauptfenster
// ============================================================
// Eine Suchleiste fuer alles: Reiter, Webseiten und Aktionen.
// Statt sich durch elf Reiter zu klicken, tippt man "blish" oder
// "preis" und landet direkt am Ziel.
//
// Wichtig: Die Palette ist jetzt ein eigenes Fenster (electron/main/
// palette.js). Der Grund: Als Overlay im Hauptfenster hat der
// "Schliessen"-Knopf nicht zuverlaessig gewirkt - auf manchen
// Rechnern kam der Klick nicht an (ein <webview> darunter kann
// einen Klick abfangen).
//
// Deshalb: Diese Datei rechnet nur die Liste aus und schickt sie
// an das Fenster. Die Ausfuehrung der Aktionen passiert weiter
// hier - das Fenster meldet nur die gewaehlte ID.
let _paletteOffen = false;
let _paletteEintraege = [];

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
    for (let k = ti; k < text.length; k++) {
      if (text[k] === c) { found = k; break; }
    }
    if (found < 0) return -1;
    if (last >= 0 && found === last + 1) score += 5;
    ti = found + 1;
    last = found;
    score += 1;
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
    } catch (e) { logError('palette.oeffnen', e); }
  }, 150);
}

// Die Aktionen, die der Hauptprozess kennen muss.
//
// Wichtig: Das Paletten-Fenster kann keine Funktionen im Hauptfenster
// aufrufen. Es schickt deshalb nur die ID - hier steht, was zu tun
// ist.
//
// Wichtig: Die Eintraege bekommen ihre ID aus dem Namen. So muss
// hier nichts registriert werden.
const PALETTE_AKTIONEN = {
  'tab:accounts': () => { const b = document.querySelector('.tab-btn[data-view="accounts"]'); if (b) b.click(); },
  'action:settings': () => { if (typeof openSettings === 'function') openSettings(); },
  'action:shortcuts': () => { const b = document.getElementById('btnShortcuts'); if (b) b.click(); },
  'action:theme': () => { const b = document.getElementById('btnThemeToggle'); if (b) b.click(); },
  'action:dashboard': () => {
    const b = document.querySelector('.tab-btn[data-view="accounts"]');
    if (b) b.click();
    if (typeof ladeDashboard === 'function') ladeDashboard(true);
  },
  'action:addons': () => {
    const b = document.querySelector('.tab-btn[data-view="addon"]');
    if (b) b.click();
    setTimeout(() => { if (typeof ladeAddons === 'function') ladeAddons(); }, 150);
  },
  'action:alerts': () => {
    const b = document.querySelector('.tab-btn[data-view="trading"]');
    if (b) b.click();
    setTimeout(() => {
      const f = document.getElementById('alertId');
      if (f) f.focus();
    }, 150);
  },
  'action:backup': () => {
    if (typeof window.api && window.api.createBackup) {
      window.api.createBackup().then((r) => {
        if (r && r.ok) appendLog(t('set.createBackupDone'));
        else appendLog(t('set.createBackupFailed'));
      }).catch((e) => logError('palette.oeffnen', e));
    }
  },
  'action:errorLog': () => {
    if (typeof openSettings === 'function') openSettings();
    setTimeout(() => {
      const b = document.getElementById('btnErrorLog');
      if (b) b.click();
    }, 350);
  },
  'action:exportSettings': () => {
    if (typeof window.api && window.api.exportSettings) {
      window.api.exportSettings().then((r) => {
        if (r && r.ok) appendLog(t('set.exportDone'));
      }).catch((e) => logError('palette.oeffnen', e));
    }
  },
  'action:importSettings': () => {
    if (typeof window.api && window.api.importSettings) {
      window.api.importSettings().then((r) => {
        if (r && r.ok) {
          appendLog(t('set.importDone'));
          window.api.getConfig().then((c) => { config = c; }).catch(() => {});
        }
      }).catch((e) => logError('palette.oeffnen', e));
    }
  },
  'action:openData': () => {
    if (typeof window.api && window.api.appPaths) {
      window.api.appPaths().then((p) => {
        if (p && p.dataDir) window.api.openPath(p.dataDir);
      }).catch((e) => logError('palette.oeffnen', e));
    }
  },
  'action:unloadTabs': () => {
    try {
      if (typeof window.entladeAlleWebviews === 'function') {
        const n = window.entladeAlleWebviews();
        appendLog(t('palette.unloaded').replace('{count}', String(n)));
      }
    } catch (e) { logError('palette.oeffnen', e); }
  },
};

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
    });
  }
  // Aktionen.
  const aktion = (id, titel) => liste.push({ id: 'action:' + id, art: t('palette.actions'), titel });
  aktion('settings', t('palette.settings'));
  aktion('shortcuts', t('palette.shortcuts'));
  aktion('theme', t('palette.theme'));
  aktion('exportSettings', t('palette.exportSettings'));
  aktion('importSettings', t('palette.importSettings'));
  aktion('dashboard', t('palette.dashboard'));
  aktion('addons', t('palette.addons'));
  aktion('alerts', t('palette.alerts'));
  aktion('backup', t('palette.backup'));
  aktion('openData', t('palette.openData'));
  aktion('unloadTabs', t('palette.unloadTabs'));
  aktion('errorLog', t('palette.errorLog'));
  return liste;
}

// Die Treffer berechnen.
//
// Wichtig: "recent" (zuletzt benutzt) steht oben - das entsteht
// hier, weil das Fenster den Zustand nicht kennt.
function paletteFiltern(text) {
  const suche = String(text || '').trim().toLowerCase();
  const letzte = paletteLetzteLaden();
  const rang = new Map(letzte.map((id, i) => [id, letzte.length - i]));
  if (!suche) {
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

// Die Liste an das Fenster schicken.
//
// Wichtig: Das Fenster der Palette kennt den Zustand nicht
// (config, WEB_TABS). Deshalb rechnet das Hauptfenster die Treffer
// aus und schickt sie weiter.
function paletteZeichnen(text) {
  const treffer = paletteFiltern(text);
  if (!window.api || typeof window.api.paletteListe !== 'function') return;
  window.api.paletteListe(treffer);
}

// Die Palette oeffnen.
function paletteOeffnen() {
  // Waehrend der App-Sperre bleibt die Palette zu.
  if (typeof istGesperrt === 'function' && istGesperrt()) return;
  _paletteEintraege = paletteEintraegeBauen();
  _paletteOffen = true;
  if (!window.api || typeof window.api.paletteOeffnen !== 'function') return;
  window.api.paletteOeffnen();
  // Wichtig: Die Liste gleich mitschicken. Das Fenster fragt nicht
  // an - es wuerde sonst leer dastehen, bis der Nutzer tippt.
  paletteZeichnen('');
}

// Einen Eintrag ausfuehren.
//
// Wichtig: Das Fenster schickt nur die ID. Hier passiert die
// Ausfuehrung - hier ist der Zustand.
function paletteAusfuehren(id) {
  paletteLetzteMerken(id);
  // Die Reiter.
  //
  // Wichtig: Die Reiter werden ueber ihren Namen angesprochen. Vorher
  // hatte jeder Eintrag eine eigene Funktion - die konnte aber
  // nicht ueber IPC geschickt werden (Funktionen sind nicht
  // serialisierbar).
  if (id.startsWith('tab:')) {
    const view = id.slice(4);
    const knopf = document.querySelector('.tab-btn[data-view="' + view + '"]');
    if (knopf) knopf.click();
    return;
  }
  // Die Seiten brauchen den Tab, zu dem sie gehoeren.
  if (id.startsWith('site:')) {
    const url = id.slice(5);
    for (const tab of (typeof WEB_TABS !== 'undefined' && Array.isArray(WEB_TABS)) ? WEB_TABS : []) {
      for (const site of (tab.sites || [])) {
        if (site && site.url === url) {
          paletteOeffnenWebseite(tab, url);
          return;
        }
      }
    }
    return;
  }
  if (id.startsWith('own:')) {
    const url = id.slice(4);
    paletteOeffnenWebseite(tabFuerView('ownsites'), url);
    return;
  }
  const fn = PALETTE_AKTIONEN[id];
  if (typeof fn === 'function') {
    try { fn(); } catch (e) { logError('palette.oeffnen', e); }
  }
}

// Die Palette schliessen.
function paletteSchliessen() {
  _paletteOffen = false;
  if (window.api && typeof window.api.paletteSchliessen === 'function') {
    window.api.paletteSchliessen();
  }
}

function initBefehlspalette() {
  const knopf = document.getElementById('btnPalette');
  if (knopf && !knopf.dataset.gebunden) {
    knopf.dataset.gebunden = '1';
    knopf.addEventListener('click', paletteOeffnen);
  }
  document.addEventListener('keydown', (e) => {
    if (typeof istGesperrt === 'function' && istGesperrt()) return;
    if (!e.ctrlKey || e.altKey || e.shiftKey) return;
    if (String(e.key).toLowerCase() !== 'k') return;
    e.preventDefault();
    paletteOeffnen();
  });

  // Das Fenster meldet, welche ID gewaehlt wurde.
  if (window.api && window.api.onPaletteWahl) {
    window.api.onPaletteWahl((id) => {
      try { paletteAusfuehren(id); } catch (e) { logError('palette.oeffnen', e); }
    });
  }
  // Das Fenster fragt nach der Liste, wenn der Nutzer tippt.
  //
  // Wichtig: Der Weg laeuft ueber den Hauptprozess. Das Fenster der
  // Palette ist ein eigener Prozess - es kann das Hauptfenster nicht
  // direkt erreichen.
  if (window.api && window.api.onPaletteBerechne) {
    window.api.onPaletteBerechne((text) => {
      try { paletteZeichnen(text); } catch (e) { logError('palette.suche', e); }
    });
  }
}
