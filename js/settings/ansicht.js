// ============================================================
// Einstellungen: Tastenkürzel-Editor
// ============================================================
let _kbAufnahme = null;

function keybindingAktionName(aktion) {
  if (aktion === 'palette') return t('keybinding.palette');
  if (aktion === 'save') return t('keybinding.save');
  if (aktion === 'find') return t('keybinding.find');
  if (aktion === 'reload') return t('keybinding.reload');
  if (aktion === 'close') return t('keybinding.close');
  return String(aktion || '');
}

function keybindingsListeZeichnen() {
  const liste = document.getElementById('keybindingListe');
  if (!liste) return;
  const cfg = (typeof config !== 'undefined' && config) ? config : {};
  const eff = (typeof keybindingsEffektiv === 'function')
    ? keybindingsEffektiv(cfg.keybindings)
    : {};
  const aktionen = (typeof KEYBINDING_AKTIONEN !== 'undefined')
    ? KEYBINDING_AKTIONEN
    : ['palette', 'save', 'find', 'reload', 'close'];
  liste.innerHTML = aktionen.map(a => {
    const aufnahme = _kbAufnahme === a;
    const kuerzel = eff[a] || '';
    return '<div class="keybinding-row" data-kb-row="' + esc(a) + '">'
      + '<span class="keybinding-name">' + esc(keybindingAktionName(a)) + '</span>'
      + '<kbd class="keybinding-key">' + esc(aufnahme ? '…' : kuerzel) + '</kbd>'
      + '<button type="button" class="btn btn-sm" data-kb-change="' + esc(a) + '"'
      + ' aria-label="' + esc(t('set.keybindingChange') + ': ' + keybindingAktionName(a)) + '">'
      + esc(aufnahme ? t('set.keybindingRecording') : t('set.keybindingChange')) + '</button>'
      + '<button type="button" class="btn btn-sm" data-kb-reset="' + esc(a) + '"'
      + ' aria-label="' + esc(t('set.keybindingReset') + ': ' + keybindingAktionName(a)) + '"'
      + (aufnahme ? ' disabled' : '') + '>' + esc(t('set.keybindingReset')) + '</button>'
      + '</div>';
  }).join('');
}

async function keybindingsSpeichern(neu) {
  const info = document.getElementById('keybindingInfo');
  try {
    if (typeof window === 'undefined' || !window.api || typeof window.api.setConfig !== 'function') return false;
    const clean = (typeof keybindingsNurAbweichungen === 'function') ? keybindingsNurAbweichungen(neu) : {};
    const gespeichert = await window.api.setConfig({ keybindings: clean });
    config = Object.assign({}, (typeof config !== 'undefined' && config) ? config : {}, gespeichert || {}, { keybindings: clean });
    if (info) info.textContent = t('set.keybindingSaved');
    keybindingsListeZeichnen();
    return true;
  } catch (e) {
    logError('settings.dialog', e);
    if (info) info.textContent = t('set.keybindingFailed').replace('{error}', (e && e.message) || String(e));
    return false;
  }
}

function keybindingAufnahmeBeenden() {
  _kbAufnahme = null;
  keybindingsListeZeichnen();
}

function keybindingAufnahmeStarten(aktion) {
  if (!KEYBINDING_AKTIONEN.includes(aktion)) return;
  const info = document.getElementById('keybindingInfo');
  if (info) info.textContent = t('set.keybindingRecording');
  _kbAufnahme = aktion;
  keybindingsListeZeichnen();
}

function keybindingAufnahmeTaste(e) {
  if (!_kbAufnahme) return false;
  const key = String(e.key || '');
  if (key === 'Control' || key === 'Alt' || key === 'Shift' || key === 'Meta') {
    e.preventDefault();
    e.stopPropagation();
    return true;
  }
  const info = document.getElementById('keybindingInfo');
  if (key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    keybindingAufnahmeBeenden();
    if (info) info.textContent = '';
    return true;
  }
  e.preventDefault();
  e.stopPropagation();
  const aktion = _kbAufnahme;
  const kuerzel = (typeof keybindingAusEvent === 'function') ? keybindingAusEvent(e) : '';
  if (!kuerzel) {
    if (info) info.textContent = t('set.keybindingInvalid');
    return true;
  }
  const cfg = (typeof config !== 'undefined' && config) ? config : {};
  const konflikt = (typeof keybindingsKonflikt === 'function')
    ? keybindingsKonflikt(cfg.keybindings, aktion, kuerzel)
    : '';
  if (konflikt) {
    if (info) info.textContent = t('set.keybindingConflict').replace('{name}', keybindingAktionName(konflikt));
    keybindingAufnahmeBeenden();
    return true;
  }
  const neu = (typeof keybindingsAendern === 'function')
    ? keybindingsAendern(cfg.keybindings, aktion, kuerzel)
    : {};
  _kbAufnahme = null;
  keybindingsSpeichern(neu).then(() => keybindingsListeZeichnen());
  return true;
}

(function bindeKeybindingsEditor() {
  const liste = document.getElementById('keybindingListe');
  if (liste && !liste.dataset.gebunden) {
    liste.dataset.gebunden = '1';
    liste.addEventListener('click', (e) => {
      const aendern = e.target && e.target.closest ? e.target.closest('[data-kb-change]') : null;
      if (aendern) { keybindingAufnahmeStarten(aendern.dataset.kbChange); return; }
      const zurueck = e.target && e.target.closest ? e.target.closest('[data-kb-reset]') : null;
      if (!zurueck) return;
      const cfg = (typeof config !== 'undefined' && config) ? config : {};
      const neu = (typeof keybindingsZuruecksetzen === 'function')
        ? keybindingsZuruecksetzen(cfg.keybindings, zurueck.dataset.kbReset)
        : {};
      keybindingsSpeichern(neu);
    });
  }
  const alle = document.getElementById('btnKeybindingsReset');
  if (alle && !alle.dataset.gebunden) {
    alle.dataset.gebunden = '1';
    alle.addEventListener('click', () => {
      const cfg = (typeof config !== 'undefined' && config) ? config : {};
      const neu = (typeof keybindingsZuruecksetzen === 'function') ? keybindingsZuruecksetzen(cfg.keybindings) : {};
      keybindingsSpeichern(neu);
    });
  }
  document.addEventListener('keydown', keybindingAufnahmeTaste, true);
})();

if (typeof window !== 'undefined') {
  /* __exportiert */
  window.keybindingAktionName = keybindingAktionName;
  window.keybindingsListeZeichnen = keybindingsListeZeichnen;
  window.keybindingsSpeichern = keybindingsSpeichern;
  window.keybindingAufnahmeBeenden = keybindingAufnahmeBeenden;
  window.keybindingAufnahmeStarten = keybindingAufnahmeStarten;
  window.keybindingAufnahmeTaste = keybindingAufnahmeTaste;
}
