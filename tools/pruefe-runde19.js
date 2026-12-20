// ============================================================
// Runde 19: Oberflaeche fuer Batch 2
// ============================================================
// Prueft die neuen Bedienelemente wirklich im Fenster:
// Ruhezeiten, Startargument-Presets, Handelsgebuehren, Konto-Tags
// und Event-Favoriten.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2r19-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;

const configDatei = path.join(datenDir, 'config.json');
fs.writeFileSync(configDatei, JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe',
  extraArgs: '',
  blishExe: '',
  launchBlish: false,
  accounts: [
    { id: 'a1', name: 'Testkonto', profileFile: 'Local - Testkonto.dat' },
  ],
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 3500));
  const fenster = BrowserWindow.getAllWindows()[0];

  const ergebnis = await fenster.webContents.executeJavaScript(`(async () => {
    const out = {};
    const warte = (ms) => new Promise(r => setTimeout(r, ms));

    // 1. Einstellungen: Ruhezeiten und Presets.
    openSettings();
    await warte(900);
    out.quietDa = !!(document.getElementById('setQuietEnabled')
      && document.getElementById('setQuietFrom')
      && document.getElementById('setQuietTo'));
    document.getElementById('setQuietEnabled').checked = true;
    document.getElementById('setQuietFrom').value = '23:15';
    document.getElementById('setQuietTo').value = '07:45';

    // Preset anlegen.
    document.getElementById('setArgsPresetName').value = 'Fenster';
    document.getElementById('setExtraArgs').value = '-windowed';
    document.getElementById('btnArgsPresetSave').click();
    await warte(700);
    let cfg = await window.api.getConfig();
    out.presetGespeichert = Array.isArray(cfg.argPresets)
      && cfg.argPresets.some(p => p.name === 'Fenster' && p.args === '-windowed');

    // Preset laden: Argumente vorher veraendern.
    document.getElementById('setExtraArgs').value = '-fps 30';
    document.getElementById('btnArgsPresetLoad').click();
    await warte(150);
    out.presetGeladen = document.getElementById('setExtraArgs').value === '-windowed';

    // Einstellungen speichern (Ruhezeiten).
    document.getElementById('setSave').click();
    await warte(900);
    cfg = await window.api.getConfig();
    out.quietGespeichert = cfg.quietHoursEnabled === true
      && cfg.quietHoursFrom === '23:15'
      && cfg.quietHoursTo === '07:45';

    // 2. Handelsgebuehren: 1 Gold brutto -> 85 Silber netto.
    document.querySelector('.tab-btn[data-view="trading"]').click();
    await warte(900);
    const preis = document.getElementById('tpPreis');
    const menge = document.getElementById('tpMenge');
    out.tpDa = !!(preis && menge && document.getElementById('tpErgebnis'));
    if (preis && menge) {
      preis.value = '1';
      menge.value = '1';
      preis.dispatchEvent(new Event('input'));
      menge.dispatchEvent(new Event('input'));
      await warte(150);
      out.tpText = (document.getElementById('tpErgebnis') || {}).textContent || '';
      out.tpRichtig = out.tpText.includes('85');
    }

    // 3. Konto-Tags.
    openAccountModal('a1');
    await warte(250);
    const tagFeld = document.getElementById('accTags');
    out.tagsDa = !!tagFeld;
    if (tagFeld) {
      tagFeld.value = 'PvE, Raid';
      document.getElementById('accSave').click();
      await warte(800);
      cfg = await window.api.getConfig();
      const acc = cfg.accounts.find(a => a.id === 'a1');
      out.tagsGespeichert = Array.isArray(acc.tags)
        && acc.tags.join(',') === 'PvE,Raid';
      const karte = document.querySelector('.account-card[data-id="a1"]');
      out.tagsAngezeigt = !!karte && karte.textContent.includes('PvE')
        && karte.textContent.includes('Raid');
    }

    // 4. Event-Favorit: ueber die Funktion, ohne auf den Plan zu warten.
    await toggleEvFavorit('test:event');
    await warte(300);
    cfg = await window.api.getConfig();
    out.favoritGespeichert = Array.isArray(cfg.eventFavorites)
      && cfg.eventFavorites.includes('test:event');
    out.favoritErkannt = istEvFavorit('test:event');
    await toggleEvFavorit('test:event');
    await warte(250);

    // 4b. Favoriten-Reihenfolge: Drag-Griff, Pfeil-Knoepfe, Speichern.
    const k1 = EV_DATEN[0].key;
    const k2 = EV_DATEN[1].key;
    await window.api.setConfig({ eventFavorites: [k1, k2] });
    config = await window.api.getConfig();
    const evGruppe = document.getElementById('evGruppe');
    evGruppe.value = 'fav';
    zeichneEventliste();
    await warte(250);
    let zeilen = Array.from(document.querySelectorAll('#evListe .ev-eintrag'));
    out.favReihenfolgeAnfang = zeilen.map(z => z.dataset.key).join('|');
    out.favDraggable = zeilen.length === 2 && zeilen.every(z => z.getAttribute('draggable') === 'true');
    const runterBtn = Array.from(document.querySelectorAll('[data-ev-fav-runter]'))
      .find(b => b.dataset.evFavRunter === k1);
    const hochBtn = Array.from(document.querySelectorAll('[data-ev-fav-hoch]'))
      .find(b => b.dataset.evFavHoch === k1);
    out.favButtonsAria = !!(runterBtn && hochBtn
      && (runterBtn.getAttribute('aria-label') || '').length > 0
      && (hochBtn.getAttribute('aria-label') || '').length > 0);
    if (runterBtn) runterBtn.click();
    await warte(350);
    cfg = await window.api.getConfig();
    out.favPerButton = Array.isArray(cfg.eventFavorites)
      && cfg.eventFavorites[0] === k2 && cfg.eventFavorites[1] === k1;
    // Drag & Drop: erste Zeile auf die zweite ziehen.
    zeilen = Array.from(document.querySelectorAll('#evListe .ev-eintrag'));
    if (zeilen.length === 2) {
      const quelle = zeilen[0];
      const ziel = zeilen[1];
      quelle.dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }));
      ziel.dispatchEvent(new Event('dragover', { bubbles: true, cancelable: true }));
      ziel.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
      quelle.dispatchEvent(new Event('dragend', { bubbles: true, cancelable: true }));
      await warte(350);
      cfg = await window.api.getConfig();
      out.favPerDrag = Array.isArray(cfg.eventFavorites)
        && cfg.eventFavorites[0] === k1 && cfg.eventFavorites[1] === k2;
    }
    await window.api.setConfig({ eventFavorites: [] });
    config = await window.api.getConfig();
    evGruppe.value = 'all';
    zeichneEventliste();
    await warte(150);
    out.favAufgeraeumt = Array.isArray(config.eventFavorites) && config.eventFavorites.length === 0;

    // 5. ICS-Knopf ist vorhanden.
    out.icsDa = !!document.getElementById('btnEvIcs');
    return out;
  })()`);

  console.log('\n=== Ergebnis ===');
  console.log(JSON.stringify(ergebnis, null, 2));

  const datei = JSON.parse(fs.readFileSync(configDatei, 'utf8'));
  const ok =
    ergebnis.quietDa === true
    && ergebnis.presetGespeichert === true
    && ergebnis.presetGeladen === true
    && ergebnis.quietGespeichert === true
    && ergebnis.tpDa === true
    && ergebnis.tpRichtig === true
    && ergebnis.tagsDa === true
    && ergebnis.tagsGespeichert === true
    && ergebnis.tagsAngezeigt === true
    && ergebnis.favoritGespeichert === true
    && ergebnis.favoritErkannt === true
    && ergebnis.favDraggable === true
    && ergebnis.favButtonsAria === true
    && ergebnis.favPerButton === true
    && ergebnis.favPerDrag === true
    && ergebnis.favAufgeraeumt === true
    && ergebnis.icsDa === true
    && datei.quietHoursEnabled === true
    && datei.quietHoursFrom === '23:15'
    && Array.isArray(datei.accounts[0].tags)
    && datei.accounts[0].tags.includes('Raid');

  console.log(ok ? 'OK: Batch-2-Oberflaeche funktioniert.' : 'FEHLER: Batch-2-Oberflaeche stimmt nicht.');
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(ok ? 0 : 1);
});
