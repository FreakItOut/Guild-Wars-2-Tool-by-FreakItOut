// ============================================================
// Uebersicht (Gold, Gems, Aufgaben)
// ============================================================
// Die Karte steht in der Seitenleiste der Konten. Sie zeigt die
// wichtigsten Zahlen des Kontos - dafuer braucht sie den API-Schluessel
// aus den Einstellungen.
//
// Wichtig: die Abfrage laeuft im Hauptprozess. Im Renderer waere sie
// von CORS abhaengig (die GW2-API erlaubt sie zwar, aber der Schluessel
// gehoert nicht in eine Webseite).
let _dashZeit = 0;
let _dashLaeuft = false;
let _dailyZeit = 0;
let _dailyLaeuft = false;

function goldAnzeige(kupfer) {
  const n = Math.max(0, Math.round(Number(kupfer) || 0));
  const gold = Math.floor(n / 10000);
  const silber = Math.floor((n % 10000) / 100);
  return gold + ' G ' + silber + ' S';
}

function dashKachel(schluessel, wert, extra) {
  return '<div class="dash-item">'
    + '<span class="dash-label">' + esc(t(schluessel)) + '</span>'
    + '<span class="dash-value">' + esc(String(wert)) + '</span>'
    + (extra ? '<span class="muted small">' + esc(String(extra)) + '</span>' : '')
    + '</div>';
}

async function ladeDashboard(erzwingen) {
  const box = document.getElementById('dashBox');
  if (!box) return;
  if (_dashLaeuft) return;
  if (!erzwingen && _dashZeit && Date.now() - _dashZeit < 5 * 60000 && box.dataset.fertig === '1') return;
  _dashLaeuft = true;
  const knopf = document.getElementById('dashRefresh');
  if (knopf) knopf.disabled = true;
  box.dataset.fertig = '';
  box.innerHTML = '<span class="muted small">' + esc(t('dash.loading')) + '</span>';
  const info = document.getElementById('dashInfo');
  if (info) info.textContent = '';
  try {
    const r = await window.api.apiDashboard((config && config.activeAccountId) || '');
    if (!r || !r.ok) {
      const key = r && r.code === 'kein-key' ? 'dash.noKey' : 'dash.error';
      const text = (typeof t === 'function' ? t(key) : key) || key;
      const grund = (r && r.code === 'kein-key') ? text : (t('dash.error') + ' ' + String((r && r.error) || ''));
      box.innerHTML = '<span class="muted small">' + esc(grund) + '</span>';
      return;
    }
    const teile = [];
    teile.push(dashKachel('dash.gold', goldAnzeige(r.gold)));
    teile.push(dashKachel('dash.gems', Number(r.gems || 0)));
    const konto = r.konto || {};
    if (konto.fraktal) teile.push(dashKachel('dash.fractal', konto.fraktal));
    if (konto.wvw) teile.push(dashKachel('dash.wvw', konto.wvw));
    if (r.vaultDaily) teile.push(dashKachel('dash.vaultDaily', r.vaultDaily.fertig + '/' + r.vaultDaily.gesamt));
    if (r.vaultWeekly) teile.push(dashKachel('dash.vaultWeekly', r.vaultWeekly.fertig + '/' + r.vaultWeekly.gesamt));
    box.innerHTML = teile.join('');
    box.dataset.fertig = '1';
    _dashZeit = Date.now();
    if (info && konto.name) info.textContent = t('dash.account') + ': ' + konto.name;
  } catch (e) {
    box.innerHTML = '<span class="muted small">' + esc(t('dash.error')) + '</span>';
    logError('uebersicht.laden', e);
  } finally {
    _dashLaeuft = false;
    if (knopf) knopf.disabled = false;
  }
}

// Tagesuebersicht ueber alle Konten.
//
// Die normale Karte zeigt nur das aktive Konto. Bei mehreren Konten
// muss man sonst jedes Konto einzeln oeffnen, um zu sehen, ob Vault
// und Daily erledigt sind.
async function ladeTagesuebersicht(erzwingen) {
  const box = document.getElementById('dailyBox');
  if (!box) return;
  if (_dailyLaeuft) return;
  if (!erzwingen && _dailyZeit && Date.now() - _dailyZeit < 5 * 60000) return;
  _dailyLaeuft = true;
  const knopf = document.getElementById('dailyRefresh');
  if (knopf) knopf.disabled = true;
  const konten = (config && Array.isArray(config.accounts)) ? config.accounts : [];
  if (!konten.length) {
    box.innerHTML = '<span class="muted small">' + esc(t('acc.empty')) + '</span>';
    _dailyLaeuft = false;
    if (knopf) knopf.disabled = false;
    return;
  }
  box.innerHTML = '<span class="muted small">' + esc(t('dash.loading')) + '</span>';
  const zeilen = [];
  let ohneKey = 0;
  const heute = new Date().toISOString().slice(0, 10);
  const erledigt = (config && config.vaultDone && typeof config.vaultDone === 'object') ? config.vaultDone : {};
  // Nacheinander statt parallel: die GW2-API erlaubt 300 Anfragen je
  // Minute; bei zehn Konten mit je vier Aufrufen waere ein Stoss
  // unnoetig. So bleibt die Anzeige auch bei langsamer Leitung stabil.
  for (const acc of konten) {
    const name = String(acc.name || acc.id || '?');
    const haken = erledigt[acc.id] === heute;
    try {
      const r = await window.api.apiDashboard(acc.id);
      if (r && r.ok) {
        const teile = [];
        if (r.vaultDaily) teile.push('Vault ' + r.vaultDaily.fertig + '/' + r.vaultDaily.gesamt);
        else if (r.vaultWeekly) teile.push('Vault ' + r.vaultWeekly.fertig + '/' + r.vaultWeekly.gesamt);
        if (r.gold) teile.push(goldAnzeige(r.gold));
        zeilen.push('<div class="daily-row"><button type="button" class="daily-done" data-id="' + esc(acc.id || '') + '"'
          + ' aria-label="' + esc(t('dash.markDone')) + '">' + (haken ? '☑' : '☐') + '</button>'
          + '<strong>' + esc(name) + '</strong>'
          + '<span class="muted small">' + esc(teile.join(' · ') || '–') + '</span></div>');
      } else {
        const grund = (r && r.code === 'kein-key') ? t('dash.noKey') : t('dash.error');
        if (r && r.code === 'kein-key') ohneKey++;
        zeilen.push('<div class="daily-row"><button type="button" class="daily-done" data-id="' + esc(acc.id || '') + '"'
          + ' aria-label="' + esc(t('dash.markDone')) + '">' + (haken ? '☑' : '☐') + '</button>'
          + '<strong>' + esc(name) + '</strong>'
          + '<span class="muted small">' + esc(grund) + '</span></div>');
      }
    } catch (e) {
      zeilen.push('<div class="daily-row"><strong>' + esc(name) + '</strong>'
        + '<span class="muted small">' + esc(t('dash.error')) + '</span></div>');
      logError('uebersicht.laden', e);
    }
  }
  if (ohneKey === konten.length) {
    const text = konten.length === 1
      ? t('dash.noKeyOne')
      : t('dash.noKeyMany').replace('{count}', konten.length);
    box.innerHTML = '<div class="daily-row daily-hint"><span>' + esc(text)
      + '</span><button type="button" class="btn btn-sm" id="dailySettings">' + esc(t('dash.openSettings')) + '</button></div>';
    _dailyZeit = Date.now();
    _dailyLaeuft = false;
    if (knopf) knopf.disabled = false;
    return;
  }
  box.innerHTML = zeilen.join('');
  _dailyZeit = Date.now();
  _dailyLaeuft = false;
  if (knopf) knopf.disabled = false;
}

function initUebersicht() {
  const knopf = document.getElementById('dashRefresh');
  if (knopf) knopf.addEventListener('click', () => ladeDashboard(true));
  const dailyBtn = document.getElementById('dailyRefresh');
  if (dailyBtn) dailyBtn.addEventListener('click', () => ladeTagesuebersicht(true));
  ladeTagesuebersicht(false);
  // Die Uebersicht veraltet sonst nach dem ersten Laden. Beim
  // Zurueckkommen ins Fenster und alle fuenf Minuten nachziehen.
  try {
    setInterval(() => ladeTagesuebersicht(true), 5 * 60 * 1000);
    window.addEventListener('focus', () => ladeTagesuebersicht(false));
  } catch (e) { /* Anzeige ist optional */ }
  const dailyBox = document.getElementById('dailyBox');
  if (dailyBox && !dailyBox.dataset.gebunden) {
    dailyBox.dataset.gebunden = '1';
    dailyBox.addEventListener('click', async (e) => {
      if (e.target.closest('#dailySettings')) {
        try { if (typeof openSettings === 'function') openSettings(); } catch (err) { logError('uebersicht.laden', err); }
        return;
      }
      const knopf = e.target.closest('.daily-done');
      if (!knopf) return;
      const id = knopf.dataset.id;
      if (!id) return;
      const heute = new Date().toISOString().slice(0, 10);
      const map = (config && config.vaultDone && typeof config.vaultDone === 'object')
        ? Object.assign({}, config.vaultDone) : {};
      if (map[id] === heute) delete map[id]; else map[id] = heute;
      try {
        config = await window.api.setConfig({ vaultDone: map });
        ladeTagesuebersicht(true);
      } catch (err) { logError('uebersicht.laden', err); }
    });
  }

  // Beim Sprachwechsel soll der Dashboard-Text aktualisiert werden.
  const langSel = document.getElementById('langSelect');
  if (langSel && !langSel.dataset.sprachListener) {
    langSel.dataset.sprachListener = '1';
    langSel.addEventListener('change', () => {
      if (typeof ladeDashboard === 'function') ladeDashboard(true);
      if (typeof ladeTagesuebersicht === 'function') ladeTagesuebersicht(true);
    });
  }

  const test = document.getElementById('btnDiscordTest');
  if (test) {
    test.addEventListener('click', async () => {
      const feld = document.getElementById('setDiscordWebhook');
      const info = document.getElementById('setDiscordInfo');
      if (info) info.textContent = t('set.discordTestPending');
      try {
        const r = await window.api.discordTest(feld ? feld.value.trim() : '');
        if (info) info.textContent = (r && r.ok) ? t('set.discordTestOk') : t('set.discordTestFail');
      } catch (e) {
        if (info) info.textContent = t('set.discordTestFail');
        logError('uebersicht.laden', e);
      }
    });
  }
}
