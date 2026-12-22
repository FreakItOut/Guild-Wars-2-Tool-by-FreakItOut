// ============================================================
// Tastenkürzel: Normalisierung, Konflikt und Match
// ============================================================
// Reine Logik ohne DOM. Aktionen: palette, save, find, reload, close.
const KEYBINDING_DEFAULTS = {
  palette: 'Strg+K',
  save: 'Strg+S',
  find: 'Strg+F',
  reload: 'Strg+R',
  close: 'Strg+W',
};
const KEYBINDING_AKTIONEN = ['palette', 'save', 'find', 'reload', 'close'];

function keybindingTasteNormalisieren(taste) {
  const s = String(taste || '').trim();
  if (!s) return '';
  if (/^f([1-9]|1[0-2])$/i.test(s)) return s.toUpperCase();
  if (s.length === 1 && /[a-z0-9]/i.test(s)) return s.toUpperCase();
  return '';
}

function keybindingNormalisieren(text) {
  const teile = String(text === undefined || text === null ? '' : text).split('+').map(x => x.trim()).filter(Boolean);
  if (teile.length < 2) return '';
  let ctrl = false, alt = false, shift = false, taste = '';
  for (const teil of teile) {
    const l = teil.toLowerCase();
    if (l === 'strg' || l === 'ctrl' || l === 'control') ctrl = true;
    else if (l === 'alt') alt = true;
    else if (l === 'shift' || l === 'umschalt') shift = true;
    else if (!taste) taste = teil;
    else return '';
  }
  const k = keybindingTasteNormalisieren(taste);
  if (!k || (!ctrl && !alt && !shift)) return '';
  const mods = [];
  if (ctrl) mods.push('Strg');
  if (alt) mods.push('Alt');
  if (shift) mods.push('Shift');
  mods.push(k);
  return mods.join('+');
}

function keybindingAusEvent(e) {
  if (!e) return '';
  if (e.metaKey) return '';
  const rohKey = String(e.key || '');
  if (['Control', 'Alt', 'Shift', 'Meta', 'Escape'].includes(rohKey)) return '';
  const taste = keybindingTasteNormalisieren(rohKey);
  if (!taste) return '';
  if (!e.ctrlKey && !e.altKey && !e.shiftKey) return '';
  const mods = [];
  if (e.ctrlKey) mods.push('Strg');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  mods.push(taste);
  return mods.join('+');
}

// Gespeicherte Abweichungen als vollstaendige Karte (Defaults fuer Fehlendes).
function keybindingsEffektiv(roh) {
  const quelle = roh && typeof roh === 'object' && !Array.isArray(roh) ? roh : {};
  const karte = Object.assign({}, KEYBINDING_DEFAULTS);
  for (const aktion of KEYBINDING_AKTIONEN) {
    if (!Object.prototype.hasOwnProperty.call(quelle, aktion)) continue;
    const norm = keybindingNormalisieren(quelle[aktion]);
    if (norm) karte[aktion] = norm;
  }
  return karte;
}

// Nur gueltige Abweichungen von den Standardwerten speichern.
function keybindingsNurAbweichungen(roh) {
  const eff = keybindingsEffektiv(roh);
  const out = {};
  for (const aktion of KEYBINDING_AKTIONEN) {
    if (eff[aktion] && eff[aktion] !== KEYBINDING_DEFAULTS[aktion]) out[aktion] = eff[aktion];
  }
  return out;
}

function keybindingsKonflikt(roh, aktion, kuerzel) {
  const norm = keybindingNormalisieren(kuerzel);
  if (!norm) return '';
  const eff = keybindingsEffektiv(roh);
  for (const a of KEYBINDING_AKTIONEN) {
    if (a === aktion) continue;
    if (eff[a] === norm) return a;
  }
  return '';
}

function keybindingsAendern(roh, aktion, kuerzel) {
  if (!KEYBINDING_AKTIONEN.includes(aktion)) return keybindingsNurAbweichungen(roh);
  const norm = keybindingNormalisieren(kuerzel);
  if (!norm) return keybindingsNurAbweichungen(roh);
  if (keybindingsKonflikt(roh, aktion, norm)) return keybindingsNurAbweichungen(roh);
  const neu = Object.assign({}, keybindingsNurAbweichungen(roh));
  if (norm === KEYBINDING_DEFAULTS[aktion]) delete neu[aktion];
  else neu[aktion] = norm;
  return neu;
}

function keybindingsZuruecksetzen(roh, aktion) {
  const neu = Object.assign({}, keybindingsNurAbweichungen(roh));
  if (aktion === undefined || aktion === null) return {};
  if (KEYBINDING_AKTIONEN.includes(aktion)) delete neu[aktion];
  return neu;
}

function keybindingPasst(roh, aktion, event) {
  if (!KEYBINDING_AKTIONEN.includes(aktion)) return false;
  const norm = keybindingAusEvent(event);
  if (!norm) return false;
  return keybindingsEffektiv(roh)[aktion] === norm;
}

if (typeof window !== 'undefined') {
  /* __exportiert */
  window.KEYBINDING_DEFAULTS = KEYBINDING_DEFAULTS;
  window.KEYBINDING_AKTIONEN = KEYBINDING_AKTIONEN;
  window.keybindingTasteNormalisieren = keybindingTasteNormalisieren;
  window.keybindingNormalisieren = keybindingNormalisieren;
  window.keybindingAusEvent = keybindingAusEvent;
  window.keybindingsEffektiv = keybindingsEffektiv;
  window.keybindingsNurAbweichungen = keybindingsNurAbweichungen;
  window.keybindingsKonflikt = keybindingsKonflikt;
  window.keybindingsAendern = keybindingsAendern;
  window.keybindingsZuruecksetzen = keybindingsZuruecksetzen;
  window.keybindingPasst = keybindingPasst;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    KEYBINDING_DEFAULTS, KEYBINDING_AKTIONEN, keybindingTasteNormalisieren,
    keybindingNormalisieren, keybindingAusEvent, keybindingsEffektiv,
    keybindingsNurAbweichungen, keybindingsKonflikt, keybindingsAendern,
    keybindingsZuruecksetzen, keybindingPasst,
  };
}
