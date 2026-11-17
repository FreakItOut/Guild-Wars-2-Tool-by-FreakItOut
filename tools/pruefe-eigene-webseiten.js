// Prueft den Reiter "Eigene Webseiten": Sichtbarkeit der Bedienung,
// Drop-Down mit den gespeicherten Seiten, Anlegen, Laden und Loeschen.
//
// Wichtig: der Test prueft die BEDIENBARKEIT, nicht nur das Vorhandensein
// im DOM. Vorher lagen Formular, Drop-Down und Liste unterhalb des
// sichtbaren Bereichs (Browser-Karte mit height:100%, Sektion mit
// overflow:hidden) - die Elemente waren da, aber unsichtbar.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2own-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;
const configDatei = path.join(datenDir, 'config.json');
fs.writeFileSync(configDatei, JSON.stringify({
  gw2Exe: 'C:\\Gw2\\Gw2-64.exe', accounts: [], ownSites: [],
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 3500));
  const fenster = BrowserWindow.getAllWindows()[0];

  const out = await fenster.webContents.executeJavaScript(`(async () => {
    const r = {};

    // Hilfsfunktion: ist das Element wirklich sichtbar und bedienbar?
    const sichtbar = (el) => {
      if (!el) return false;
      const b = el.getBoundingClientRect();
      if (b.width <= 0 || b.height <= 0) return false;
      if (b.top < 0 || b.bottom > window.innerHeight + 1) return false;
      if (b.left < 0 || b.right > window.innerWidth + 1) return false;
      const p = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return !!p && (p === el || el.contains(p) || p.contains(el));
    };

    // 0. Den Einrichtungs-Assistenten schliessen (er liegt sonst ueber
    //    der Seite und jede Sichtbarkeitspruefung schlaegt fehl).
    const spaeter = document.getElementById('setupCancel');
    if (spaeter) spaeter.click();
    await new Promise(x => setTimeout(x, 600));
    const dialog = document.getElementById('setupModal');
    r.dialogZu = !!dialog && dialog.classList.contains('hidden');

    // 1. Den Reiter "Eigene Webseiten" oeffnen.
    const tab = document.querySelector('.tab-btn[data-view="ownsites"]');
    r.tabDa = !!tab;
    if (tab) tab.click();
    await new Promise(x => setTimeout(x, 900));

    // 2. Sind Drop-Down, Formular, Knopf und Liste sichtbar?
    const nameFeld = document.getElementById('ownSiteName');
    const urlFeld = document.getElementById('ownSiteUrl');
    const knopf = document.getElementById('btnOwnAdd');
    const auswahl = document.getElementById('ownSiteSelect');
    const liste = document.getElementById('ownSiteListe');
    // Wichtig: der eigene Reiter darf nur sichtbar sein, wenn er
    // gewaehlt ist. Sein "display:flex" hat vorher das Ausblenden
    // ueberschrieben - dadurch stand die Verwaltung ueber jedem
    // anderen Reiter.
    const ownSek = document.getElementById('viewOwnSites');
    r.ownAnzeige = ownSek ? getComputedStyle(ownSek).display : 'fehlt';
    const ownKopf = document.querySelector('#viewOwnSites .farm-browser > .section-head');
    r.ownKopfAnzeige = ownKopf ? getComputedStyle(ownKopf).display : 'fehlt';
    r.felderDa = !!(nameFeld && urlFeld && knopf && auswahl && liste);
    r.nameSichtbar = sichtbar(nameFeld);
    r.urlSichtbar = sichtbar(urlFeld);
    r.knopfSichtbar = sichtbar(knopf);
    r.dropdownSichtbar = sichtbar(auswahl);
    r.listeSichtbar = sichtbar(liste);

    // 3. Eine Webseite anlegen (über Eingabefelder, nicht prompt()).
    if (nameFeld) nameFeld.value = 'Testseite';
    if (urlFeld) urlFeld.value = 'https://beispiel.de';
    if (knopf) knopf.click();
    await new Promise(x => setTimeout(x, 900));
    const info = document.getElementById('ownSiteInfo');
    r.info = (info || {}).textContent || '';

    // 4. Steht sie in der Config, in der Liste UND im Drop-Down?
    const cfg = await window.api.getConfig();
    r.ownSites = JSON.stringify(cfg.ownSites || []);
    r.inListe = !!liste && Array.from(liste.querySelectorAll('.own-site-row'))
      .some(zeile => zeile.textContent.indexOf('Testseite') >= 0);
    r.delBtnDa = !!liste && !!liste.querySelector('[data-own-del]');
    r.optionen = auswahl ? auswahl.options.length : 0;
    r.optionWerte = auswahl ? Array.from(auswahl.options).map(o => o.value) : [];

    // 5. Auswahl im Drop-Down laedt die Seite in den Webview.
    if (auswahl) {
      auswahl.value = 'https://beispiel.de';
      auswahl.dispatchEvent(new Event('change'));
      await new Promise(x => setTimeout(x, 400));
      const wv = document.getElementById('ownWebview');
      r.webviewDa = !!wv;
      r.webviewSrc = wv ? String(wv.getAttribute('src') || wv.src || '') : '';
    }

    // 5b. In den anderen Reitern tauchen die eigenen Webseiten NICHT
    //     auf (z.B. unter "Homestead").
    const homeTab = document.querySelector('.tab-btn[data-view="homestead"]');
    if (homeTab) homeTab.click();
    await new Promise(x => setTimeout(x, 700));
    const homeSel = document.getElementById('homesteadSelect');
    r.homesteadOptionen = homeSel ? Array.from(homeSel.options).map(o => o.value) : [];
    r.homesteadHatEigene = r.homesteadOptionen.indexOf('https://beispiel.de') >= 0;
    // Und der eigene Reiter ist jetzt wirklich unsichtbar.
    r.ownVersteckt = !!ownSek && getComputedStyle(ownSek).display === 'none';
    // Die Homestead-Seite selbst ist sichtbar.
    const homeSek = document.getElementById('viewHomestead');
    r.homesteadSichtbar = !!homeSek && getComputedStyle(homeSek).display !== 'none';
    // Zurueck zum eigenen Reiter.
    if (tab) tab.click();
    await new Promise(x => setTimeout(x, 500));

    // 6. Löschen.
    const delBtn = liste ? liste.querySelector('[data-own-del]') : null;
    if (delBtn) delBtn.click();
    await new Promise(x => setTimeout(x, 900));
    const cfg2 = await window.api.getConfig();
    r.ownSitesNachLoeschen = JSON.stringify(cfg2.ownSites || []);
    r.listeNachLoeschen = liste ? Array.from(liste.querySelectorAll('.own-site-row'))
      .some(zeile => zeile.textContent.indexOf('Testseite') >= 0) : false;
    r.optionenNachLoeschen = auswahl ? auswahl.options.length : -1;

    return r;
  })()`);

  console.log('\n=== Ergebnis ===');
  console.log(JSON.stringify(out, null, 2));

  const ok = out.dialogZu === true
    && out.ownAnzeige === 'flex'
    && out.ownKopfAnzeige === 'none'
    && out.ownVersteckt === true
    && out.tabDa === true
    && out.felderDa === true
    && out.nameSichtbar === true
    && out.urlSichtbar === true
    && out.knopfSichtbar === true
    && out.dropdownSichtbar === true
    && out.listeSichtbar === true
    && out.ownSites.indexOf('Testseite') >= 0
    && out.inListe === true
    && out.delBtnDa === true
    && out.optionen === 2
    && out.webviewDa === true
    && out.webviewSrc.indexOf('beispiel.de') >= 0
    && out.homesteadHatEigene === false
    && out.homesteadOptionen.length === 5
    && out.homesteadSichtbar === true
    && out.ownSitesNachLoeschen === '[]'
    && out.listeNachLoeschen === false
    && out.optionenNachLoeschen === 1;

  console.log('\n' + (ok
    ? 'BESTANDEN: Drop-Down, Anlegen, Laden und Löschen funktionieren'
    : 'FEHLGESCHLAGEN: Drop-Down, Anlegen, Laden oder Löschen funktioniert nicht'));
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(ok ? 0 : 1);
});
