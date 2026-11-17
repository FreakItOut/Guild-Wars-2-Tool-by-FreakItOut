import { esc, logError } from './core.mjs';
import { t } from './i18n.mjs';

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
    logError('uebersicht', e);
  } finally {
    _dashLaeuft = false;
    if (knopf) knopf.disabled = false;
  }
}

function initUebersicht() {
  const knopf = document.getElementById('dashRefresh');
  if (knopf) knopf.addEventListener('click', () => ladeDashboard(true));

  // Beim Sprachwechsel soll der Dashboard-Text aktualisiert werden.
  const langSel = document.getElementById('langSelect');
  if (langSel && !langSel.dataset.sprachListener) {
    langSel.dataset.sprachListener = '1';
    langSel.addEventListener('change', () => {
      if (typeof ladeDashboard === 'function') ladeDashboard(true);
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
        logError('uebersicht', e);
      }
    });
  }
}

// ============================================================
// Exporte (fuer die ES-Module-Umstellung)
// ============================================================
export { _dashLaeuft, _dashZeit, dashKachel, goldAnzeige, initUebersicht, ladeDashboard };
