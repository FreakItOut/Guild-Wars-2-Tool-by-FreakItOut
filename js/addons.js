// ============================================================
// AddOn-Uebersicht (Oberflaeche)
// ============================================================
// Die Karte steht oben im Reiter "AddOns". Sie zeigt, ob ArcDPS,
// Nexus und Blish HUD installiert sind und ob die installierte Datei
// aelter ist als die letzte Veroeffentlichung.
//
// Wichtig: hier wird NICHTS installiert oder ersetzt. Ein falsch
// ersetztes d3d11.dll macht GW2 startunfaehig - der Nutzer bekommt
// nur Status, Datum und einen Link auf die offizielle Seite.
function addonKarte() {
  const karte = document.createElement('div');
  karte.className = 'card feature-card';
  // Die Schluessel stehen als Variablen im Code - so findet die
  // Sprachpruefung sie, und die Karte bleibt beim Uebersetzen sauber.
  const K = {
    titel: 'addons.title',
    hinweis: 'addons.hint',
    pruefen: 'addons.check',
  };
  karte.innerHTML = ''
    + '<div class="section-head">'
    + '  <h2><span data-i18n="' + K.titel + '">AddOn-Übersicht</span></h2>'
    + '  <span class="muted small"><span data-i18n="' + K.hinweis + '">Erkennt ArcDPS, Nexus und Blish HUD und vergleicht das Datum.</span></span>'
    + '</div>'
    + '<div class="row">'
    + '  <button id="btnAddonCheck" type="button" class="btn btn-sm" data-i18n="' + K.pruefen + '">Status prüfen</button>'
    + '  <span id="addonInfo" class="muted small"></span>'
    + '</div>'
    + '<div id="addonListe" class="addon-list"></div>';
  return karte;
}

function addonDatum(iso) {
  if (!iso) return '–';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '–';
  try { return datumText(d, { year: 'numeric', month: '2-digit', day: '2-digit' }); } catch (e) { return d.toISOString().slice(0, 10); }
}

function addonZeile(a) {
  const badge = a.installiert
    ? '<span class="badge badge-ok">' + esc(t('addons.installed')) + '</span>'
    : '<span class="badge badge-warn">' + esc(t('addons.missing')) + '</span>';
  let update = '';
  if (a.installiert && a.update === true) {
    update = '<span class="badge badge-warn">' + esc(t('addons.update')) + '</span>';
  } else if (a.installiert && a.update === false) {
    update = '<span class="badge badge-ok">' + esc(t('addons.current')) + '</span>';
  }
  const neueste = a.neuesteDatum
    ? addonDatum(a.neuesteDatum) + (a.neuesteVersion ? ' · ' + a.neuesteVersion : '')
    : '–';
  const installieren = (a.key === 'arcdps' && !a.installiert)
    ? '<button type="button" class="btn btn-sm" data-addon-install="arcdps">'
      + esc(t('addons.installNow')) + '</button>'
    : '';
  const aktualisieren = (a.update === true && (a.key === 'arcdps' || a.key === 'blish'))
    ? '<button type="button" class="btn btn-sm btn-primary" data-addon-update="' + esc(a.key) + '" data-addon-name="' + esc(a.name || a.key) + '"'
      + ' aria-label="' + esc(t('addons.updateAction') + ': ' + (a.name || a.key)) + '">'
      + esc(t('addons.updateAction')) + '</button>'
    : '';
  return '<div class="addon-row">'
    + '  <div class="addon-main">'
    + '    <strong>' + esc(a.name) + '</strong> ' + badge + ' ' + update
    + '    <span class="muted small addon-pfad" title="' + esc(a.pfad || '') + '">' + esc(a.pfad || '') + '</span>'
    + '  </div>'
    + '  <div class="addon-meta muted small">'
    + '    <span>' + esc(t('addons.installedOn')) + ': ' + esc(addonDatum(a.datum)) + '</span>'
    + '    <span>' + esc(t('addons.latest')) + ': ' + esc(neueste) + '</span>'
    + '  </div>'
    + '  ' + installieren
    + '  ' + aktualisieren
    + '  <button type="button" class="btn btn-sm" data-addon-url="' + esc(a.seite || '') + '">'
    + esc(t('addons.open')) + '</button>'
    + '</div>';
}

async function ladeAddons() {
  const liste = document.getElementById('addonListe');
  const info = document.getElementById('addonInfo');
  const knopf = document.getElementById('btnAddonCheck');
  if (!liste) return;
  liste.innerHTML = '<span class="muted small">' + esc(t('addons.checking')) + '</span>';
  if (info) info.textContent = '';
  if (knopf) knopf.disabled = true;
  try {
    const r = await window.api.addonsCheck();
    if (!r || !r.ok) {
      liste.innerHTML = '<span class="muted small">' + esc(t('addons.error')) + '</span>';
      return;
    }
    if (!r.spielOrdner) {
      liste.innerHTML = '<span class="muted small">' + esc(t('addons.noGw2')) + '</span>';
      return;
    }
    liste.innerHTML = (r.addons || []).map(addonZeile).join('');
  } catch (e) {
    liste.innerHTML = '<span class="muted small">' + esc(t('addons.error')) + '</span>';
    logError('addons.karte', e);
  } finally {
    if (knopf) knopf.disabled = false;
  }
}

let _addonUpdateLaeuft = false;

function initAddons() {
  const knopf = document.getElementById('btnAddonCheck');
  if (knopf && !knopf.dataset.gebunden) {
    knopf.dataset.gebunden = '1';
    knopf.addEventListener('click', ladeAddons);
  }
  const liste = document.getElementById('addonListe');
  if (liste && !liste.dataset.gebunden) {
    liste.dataset.gebunden = '1';
    liste.addEventListener('click', async (e) => {
      const aktualisieren = e.target.closest('[data-addon-update]');
      if (aktualisieren) {
        if (_addonUpdateLaeuft) return;
        const key = aktualisieren.dataset.addonUpdate || '';
        const name = aktualisieren.dataset.addonName || key;
        const info = document.getElementById('addonInfo');
        if (!key || !confirm(t('addons.updateConfirm').replace('{name}', name))) return;
        if (!window.api || typeof window.api.addonsUpdateInstall !== 'function') {
          if (info) info.textContent = t('addons.updateFailed').replace('{error}', '?');
          return;
        }
        _addonUpdateLaeuft = true;
        aktualisieren.disabled = true;
        if (info) info.textContent = t('addons.updating');
        try {
          const r = await window.api.addonsUpdateInstall(key);
          if (r && r.ok) {
            let text = t('addons.updateDone').replace('{name}', name);
            if (r.backup) text += ' · ' + t('addons.updateBackup').replace('{name}', r.backup);
            if (r.neustartNoetig) text += ' · ' + t('addons.updateRestart');
            appendLog(text);
            await ladeAddons();
            const info2 = document.getElementById('addonInfo');
            if (info2) info2.textContent = text;
          } else if (info) {
            info.textContent = t('addons.updateFailed').replace('{error}', (r && r.fehler) || '?');
          }
        } catch (err) {
          logError('addons.karte', err);
          if (info) info.textContent = t('addons.updateFailed').replace('{error}', (err && err.message) || String(err));
        } finally {
          _addonUpdateLaeuft = false;
          aktualisieren.disabled = false;
        }
        return;
      }
      const install = e.target.closest('[data-addon-install]');
      if (install) {
        const info = document.getElementById('addonInfo');
        install.disabled = true;
        if (info) info.textContent = t('addons.installing');
        try {
          const r = await window.api.installArcdps();
          if (r && r.ok) {
            if (info) info.textContent = t('addons.installedNow').replace('{path}', r.pfad || '');
            ladeAddons();
          } else if (info && !(r && r.abgebrochen)) {
            info.textContent = t('addons.installFailed').replace('{error}', (r && r.error) || '?');
          }
        } catch (err) {
          if (info) info.textContent = t('addons.installFailed').replace('{error}', err.message);
          logError('addons.karte', err);
        } finally {
          install.disabled = false;
        }
        return;
      }
      const knopf2 = e.target.closest('[data-addon-url]');
      if (!knopf2) return;
      const url = knopf2.dataset.addonUrl;
      if (!/^https:\/\//i.test(url)) return;
      try { window.api.openExternal(url); } catch (err) { logError('addons.karte', err); }
    });
  }
}
