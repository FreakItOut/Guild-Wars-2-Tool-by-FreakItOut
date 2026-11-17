// Prueft den Toggle-Button fuer die Trade-Tools.
//
// Der Test laeuft in einem echten Fenster. Er prueft:
//   1. Der Button ist sichtbar, wenn die Karten offen sind
//   2. Ein Klick klappt die Karten ein
//   3. Der Button bleibt danach SICHTBAR (das war der Bug:
//      er verschwand mit den Karten und die Karten kamen nicht
//      mehr zurueck)
//   4. Ein zweiter Klick klappt sie wieder aus
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

const PROJ = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2toggle-'));
process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = '1';

function warte(ms) { return new Promise(r => setTimeout(r, ms)); }

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1200, height: 800, show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });
  // Die Renderer-Fehler ausgeben - sonst sieht man nicht, warum
  // die Oberflaeche nicht startet.
  win.webContents.on('console-message', (e, level, message) => {
    if (level >= 2) console.log('  [Renderer] ' + message);
  });
  const r = {};
  try {
    await win.loadFile(path.join(PROJ, 'index.html'));
    await warte(1200);

    // Einen kleinen window.api-Ersatz einsetzen. Ohne ihn bricht der
    // Renderer beim Start ab (die Abonnements brauchen window.api).
    await win.webContents.executeJavaScript(`
      window.api = window.api || {};
      const noop = () => {};
      window.api.setLang = noop;
      window.api.getConfig = () => Promise.resolve({ accounts: [], lang: 'de' });
      window.api.setConfig = () => Promise.resolve({});
      window.api.setActiveView = noop;
      window.api.logError = noop;
      window.api.onLog = noop;
      window.api.onStatus = noop;
      window.api.onTrayAction = noop;
      window.api.onShortcutKey = noop;
      window.api.searchItems = () => Promise.resolve({ ok: true, items: [] });
      window.api.gw2Version = () => Promise.resolve({ ok: true });
      window.api.appInfo = () => Promise.resolve({ version: '1.1.0' });
      window.api.appPaths = () => Promise.resolve({});
      window.api.storageInfo = () => Promise.resolve({ ok: false });
      window.api.errorLog = () => Promise.resolve({ inhalt: '' });
      window.api.checkUpdate = () => Promise.resolve({ ok: true, verfuegbar: false });
      true;
    `);

    // Die Web-Reiter erzeugen (das macht init() beim echten Start).
    // Danach den Reiter direkt oeffnen - ohne den Klick-Listener,
    // der erst in init() registriert wird.
    await win.webContents.executeJavaScript(`
      if (typeof buildWebTabs === 'function') buildWebTabs();
      const s = document.getElementById('viewTrading');
      if (s) s.classList.remove('hidden');
      true;
    `);
    await warte(600);

    // Den Handelsreiter oeffnen.
    const knopf = await win.webContents.executeJavaScript(
      `(() => { const b = document.querySelector('.tab-btn[data-view="trading"]'); if (b) { b.click(); return true; } return false; })()`
    );
    r.knopfGefunden = !!knopf;
    await warte(1200);

    // Der Toggle-Button.
    const zustand = await win.webContents.executeJavaScript(`(() => {
      const btn = document.getElementById('btnToggleTradeTools');
      if (!btn) return { btn: false };
      // Wichtig: Die Sichtbarkeit wird NUR geprueft, wenn der
      // Reiter wirklich offen ist. Sonst ist alles unsichtbar,
      // egal ob der Button richtig sitzt.
      const sektion = document.getElementById('viewTrading');
      const reiterOffen = sektion && !sektion.classList.contains('hidden');
      const sichtbar = (() => {
        if (!reiterOffen) return false;
        const b = btn.getBoundingClientRect();
        if (b.width < 1 || b.height < 1) return false;
        // Auch pruefen, ob ein Vorfahr ihn versteckt.
        let el = btn;
        while (el && el !== document.body) {
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') return false;
          el = el.parentElement;
        }
        return true;
      })();
      const karten = Array.from(document.querySelectorAll('#viewTrading .feature-card'));
      return {
        btn: true,
        reiterOffen: reiterOffen,
        sichtbar: sichtbar,
        text: (btn.textContent || '').trim(),
        kartenAnzahl: karten.length,
        offen: karten.filter(k => !k.classList.contains('collapsed-tools')).length,
        eingeklappt: karten.filter(k => k.classList.contains('collapsed-tools')).length,
        // Wo ist der Button relativ zur Sektion?
        inSektion: !!(btn.closest('#viewTrading')),
        browserKarte: !!(btn.closest('.farm-browser')),
      };
    })()`);
    r.vorher = zustand;

    // Klick 1: Karten einklappen.
    await win.webContents.executeJavaScript(
      `document.getElementById('btnToggleTradeTools').click()`
    );
    await warte(400);
    r.nachKlick1 = await win.webContents.executeJavaScript(`(() => {
      const btn = document.getElementById('btnToggleTradeTools');
      const b = btn.getBoundingClientRect();
      const karten = Array.from(document.querySelectorAll('#viewTrading .feature-card'));
      return {
        btnSichtbar: b.width >= 1 && b.height >= 1,
        text: (btn.textContent || '').trim(),
        eingeklappt: karten.filter(k => k.classList.contains('collapsed-tools')).length,
        offen: karten.filter(k => !k.classList.contains('collapsed-tools')).length,
      };
    })()`);

    // Klick 2: Karten wieder ausklappen.
    await win.webContents.executeJavaScript(
      `document.getElementById('btnToggleTradeTools').click()`
    );
    await warte(400);
    r.nachKlick2 = await win.webContents.executeJavaScript(`(() => {
      const btn = document.getElementById('btnToggleTradeTools');
      const b = btn.getBoundingClientRect();
      const karten = Array.from(document.querySelectorAll('#viewTrading .feature-card'));
      return {
        btnSichtbar: b.width >= 1 && b.height >= 1,
        text: (btn.textContent || '').trim(),
        eingeklappt: karten.filter(k => k.classList.contains('collapsed-tools')).length,
        offen: karten.filter(k => !k.classList.contains('collapsed-tools')).length,
      };
    })()`);
  } catch (e) {
    r.fehler = e.message;
  }

  console.log('\n=== Ergebnis ===');
  console.log(JSON.stringify(r, null, 2));

  const ok = r.vorher && r.vorher.btn
    && r.vorher.sichtbar === true
    && r.vorher.kartenAnzahl > 0
    && r.nachKlick1 && r.nachKlick1.eingeklappt === r.vorher.kartenAnzahl
    && r.nachKlick1.btnSichtbar === true
    && r.nachKlick2 && r.nachKlick2.offen === r.vorher.kartenAnzahl
    && r.nachKlick2.btnSichtbar === true;

  console.log('\n' + (ok
    ? 'BESTANDEN: der Toggle-Button bleibt sichtbar und die Karten kommen wieder'
    : 'FEHLGESCHLAGEN: der Toggle-Button verschwindet oder die Karten kommen nicht wieder'));

  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(ok ? 0 : 1);
});
