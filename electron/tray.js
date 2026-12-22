// ============================================================
// System Tray
// ============================================================
// Ausgelagert aus main.js. Das Tray-Icon liegt im Infobereich und
// bietet Zugriff auf das Fenster, die Konten, den Event-Timer und das
// Beenden.
//
// Wichtig: das Tray kennt die Konten. Ist das Fenster geschlossen,
// lebt die App im Tray weiter - ohne die Konten im Menue kaeme der
// Nutzer nicht mehr an seine Konten (starten, stoppen).
const { app, Menu, Tray, nativeImage, shell } = require('electron');
const path = require('path');
const { tMain } = require('./i18n');
const gw2proc = require('./processes');
// Zentrales Protokoll fuer Fehler, die frueher still
// verschluckt wurden.
const log = require('./logging');


let appTray = null;

// Die Liste der GW2-Prozesse, zwischengespeichert.
//
// Wichtig: die Liste wird EINMAL geholt und fuer alle Konten benutzt.
// Vorher wurde sie pro Konto geholt - jedes Mal ein eigener
// Prozessstart, der den kompletten Prozessraum enumeriert. Bei zehn
// Konten mit hinterlegter PID waren das zehn Prozessstarts alle 20
// Sekunden, dauerhaft, ohne dass der Nutzer irgendetwas tat.
let _statusCache = { zeit: 0, pids: [] };

async function frischeGw2Pids(maxAlterMs = 15000) {
  const jetzt = Date.now();
  if (jetzt - _statusCache.zeit < maxAlterMs) return _statusCache.pids;
  try {
    const s = await gw2proc.gw2Status();
    // Bei einem Fehler die alte Liste behalten - besser als gar keine.
    if (!s.fehler) _statusCache = { zeit: jetzt, pids: s.pids };
    else _statusCache.zeit = jetzt;
  } catch (e) { /* Anzeige ist nicht wichtig */ }
  return _statusCache.pids;
}

// Die Konten fuer das Menue.
//
// Wichtig: nur Konten, die wirklich laufen, werden als "laeuft"
// gemeldet. Eine alte PID aus der Config kann zu einem fremden
// Prozess gehoeren - das wuerde im Menue falsch angezeigt.
function trayKonten(ctx) {
  if (istGesperrt()) return [];
  let cfg = { accounts: [] };
  try { cfg = ctx.loadConfig(); } catch (e) { return []; }
  const laufend = new Set(_statusCache.pids);
  const out = [];
  for (const acc of cfg.accounts || []) {
    let running = false;
    try {
      const l = ctx.launches.get(acc.id);
      if (l && l.gw2 && l.gw2.pid) running = !l.gw2.killed;
      else {
        const pid = Number(acc.lastPid) || 0;
        if (pid && laufend.has(pid)) running = true;
      }
    } catch (e) { /* Anzeige ist nicht wichtig */ }
    out.push({ id: acc.id, name: acc.name || acc.id, running: running });
  }
  return out;
}

function istGesperrt() {
  try { return require('./vault').istGesperrt(); } catch (e) { return false; }
}

// Tooltip-Text fuer das Tray-Icon.
// tMain wird benutzt, wenn die Schluessel existieren; sonst gilt der
// deutsche Fallback.
function tooltipText(konten, t, gesperrt) {
  const tfn = typeof t === 'function' ? t : tMain;
  const basis = 'Guild Wars 2 Tool by FreakItOut';
  const hole = (key) => {
    try {
      const wert = tfn(key);
      return wert && wert !== key ? String(wert) : '';
    } catch (e) { return ''; }
  };
  const gelockt = typeof gesperrt === 'boolean' ? gesperrt : istGesperrt();
  if (gelockt) {
    let uebersetzt = '';
    try {
      const wert = tfn === tMain ? tMain('tray.tooltipLocked') : tfn('tray.tooltipLocked');
      if (wert && wert !== 'tray.tooltipLocked') uebersetzt = String(wert);
    } catch (e) { uebersetzt = ''; }
    return uebersetzt || hole('tray.tooltipLocked') || (basis + ' \u2013 gesperrt');
  }
  const laufend = (Array.isArray(konten) ? konten : [])
    .filter(k => k && k.running && k.name)
    .map(k => String(k.name));
  if (laufend.length) {
    let vorlage = '';
    try {
      const wert = tfn === tMain ? tMain('tray.tooltipRunning') : tfn('tray.tooltipRunning');
      if (wert && wert !== 'tray.tooltipRunning') vorlage = String(wert);
    } catch (e) { vorlage = ''; }
    if (!vorlage) vorlage = hole('tray.tooltipRunning') || (basis + ' \u2013 laufend: {konten}');
    return vorlage.replace('{konten}', laufend.join(', '));
  }
  let text = '';
  try {
    const wert = tfn === tMain ? tMain('tray.tooltipNone') : tfn('tray.tooltipNone');
    if (wert && wert !== 'tray.tooltipNone') text = String(wert);
  } catch (e) { text = ''; }
  return text || hole('tray.tooltipNone') || (basis + ' \u2013 kein Konto laeuft');
}

// Erstellt das Tray-Icon. Gibt das Tray-Objekt zurueck (oder null,
// wenn die Erstellung fehlschlaegt).
//
// "getWindow" liefert das Hauptfenster. Es kann null sein oder ein
// zerstoertes Objekt - dann wird hier ein neues Fenster angelegt
// (die Funktion in main.js erledigt das).
//
// "aktionen" liefert die zusaetzlichen Menuepunkte fuer die Konten:
//   { konten: [{ id, name, running }], start: fn, stop: fn }
function createTray(getWindow, aktionen, ctx) {
  try {
    const trayIcon = nativeImage.createFromPath(path.join(__dirname, '..', 'logo-16.png'))
      .resize({ width: 16, height: 16 });
    appTray = new Tray(trayIcon);
    appTray.setToolTip("Guild Wars 2 Tool by FreakItOut");

    // Fenster holen und anzeigen. Ohne diese Pruefung wuerde ein
    // Klick auf "Fenster anzeigen" nach dem Schliessen des Fensters
    // eine Exception werfen ("Object has been destroyed") - die App
    // wuerde mit einer Fehlerbox aufgeben.
    const fensterZeigen = () => {
      try {
        const w = getWindow && getWindow();
        if (!w || w.isDestroyed()) return null;
        if (w.isMinimized()) w.restore();
        w.show();
        w.focus();
        // Wichtig: unter Windows kommt das Fenster so oft nicht
        // wirklich nach vorn. Der Trick mit "immer im Vordergrund"
        // fuer kurze Zeit holt es sichtbar nach vorn.
        try { w.moveTop(); }  catch (e) { log.trotz(e, 'tray.erzeugen'); }
        try {
          w.setAlwaysOnTop(true);
          setTimeout(() => { try { if (!w.isDestroyed()) w.setAlwaysOnTop(false); }  catch (e) { log.trotz(e, 'tray.erzeugen'); } }, 900);
        }  catch (e) { log.trotz(e, 'tray.erzeugen'); }
        return w;
      } catch (e) {
        return null;
      }
    };

    // Das Menue wird bei jedem Klick neu gebaut. So stehen die
    // Konten und ihr Zustand (laeuft / laeuft nicht) immer aktuell
    // im Menue - vorher waren es feste deutsche Texte ohne Konten.
    const menueBauen = () => {
      const eintraege = [];
      // Gesperrt: keine Kontonamen, keine Konten-Aktionen - nur Fenster
      // anzeigen und beenden.
      if (istGesperrt()) {
        eintraege.push({ label: tMain('tray.show'), click: () => { fensterZeigen(); } });
        eintraege.push({ type: 'separator' });
        eintraege.push({ label: tMain('tray.quit'), click: () => { app.quit(); } });
        return Menu.buildFromTemplate(eintraege);
      }
      const a = aktionen && typeof aktionen === 'function' ? aktionen() : null;

      eintraege.push({ label: tMain('tray.show'), click: () => { fensterZeigen(); } });
      eintraege.push({ type: 'separator' });

      if (a && Array.isArray(a.konten) && a.konten.length) {
        eintraege.push({ label: tMain('tray.accounts'), enabled: false });
        for (const k of a.konten) {
          eintraege.push({
            label: k.name + (k.running ? '  ' + tMain('tray.running') : ''),
            click: () => {
              if (k.running) { if (a.stop) a.stop(k.id); }
              else { if (a.start) a.start(k.id); }
            },
          });
        }
        eintraege.push({ type: 'separator' });
        const laufend = a.konten.filter(k => k.running);
        if (laufend.length > 1) {
          eintraege.push({
            label: tMain('tray.stopAll'),
            click: () => { for (const k of laufend) { try { if (a.stop) a.stop(k.id); }  catch (e) { log.trotz(e, 'tray.menue'); } } },
          });
        }
      }

      // Sicherung jetzt: manuelle Sicherung mit Profilen ohne Passwort (ZIP).
      try {
        let backupText = '';
        try {
          const wert = tMain('tray.backupNow');
          if (wert && wert !== 'tray.backupNow') backupText = String(wert);
        } catch (e) { backupText = ''; }
        eintraege.push({
          label: backupText || 'Sicherung jetzt',
          click: () => {
            try {
              const backup = require('./backup');
              Promise.resolve(backup.erstelleZip(true, false)).then((r) => {
                try {
                  const { Notification } = require('electron');
                  if (Notification && typeof Notification.isSupported === 'function' && Notification.isSupported()) {
                    if (r && r.ok) {
                      new Notification({
                        title: 'Sicherung erstellt',
                        body: 'Sicherung ' + path.basename(String(r.ordner || '')) + ' wurde angelegt.',
                        icon: path.join(__dirname, '..', 'logo.png'),
                      }).show();
                    } else {
                      new Notification({
                        title: 'Sicherung fehlgeschlagen',
                        body: String((r && r.fehler) || 'unbekannter Fehler'),
                        icon: path.join(__dirname, '..', 'logo.png'),
                      }).show();
                    }
                  }
                } catch (e2) { log.trotz(e2, 'tray.aktion'); }
              }).catch((e3) => {
                log.trotz(e3, 'tray.aktion');
                try {
                  const { Notification } = require('electron');
                  if (Notification && Notification.isSupported && Notification.isSupported()) {
                    new Notification({ title: 'Sicherung fehlgeschlagen', body: String((e3 && e3.message) || e3) }).show();
                  }
                } catch (e4) { /* egal */ }
              });
            } catch (e) { log.trotz(e, 'tray.aktion'); }
          },
        });
      } catch (e) { log.trotz(e, 'tray.aktion'); }

      // Benachrichtigungen an/aus und Datenordner.
      try {
        if (ctx && typeof ctx.loadConfig === 'function') {
          const cfg = ctx.loadConfig();
          const an = !cfg || cfg.notifyEnabled !== false;
          eintraege.push({
            label: an ? tMain('tray.notificationsOff') : tMain('tray.notificationsOn'),
            click: () => {
              try {
                const c = ctx.loadConfig();
                c.notifyEnabled = !an;
                if (typeof ctx.saveConfig === 'function') ctx.saveConfig(c);
              }  catch (e) { log.trotz(e, 'tray.aktion'); }
            },
          });
        }
        if (ctx && typeof ctx.dataDirPath === 'function') {
          eintraege.push({
            label: tMain('tray.dataFolder'),
            click: () => { try { shell.openPath(ctx.dataDirPath()); }  catch (e) { log.trotz(e, 'tray.aktion'); } },
          });
        }
      }  catch (e) { log.trotz(e, 'tray.ordner'); }
      eintraege.push({ type: 'separator' });

      eintraege.push({
        label: tMain('tray.events'),
        click: () => {
          const w = fensterZeigen();
          if (!w) return;
          // Wichtig: ist das Fenster gerade erst erzeugt, ist der
          // Renderer noch nicht bereit - der Befehl waere ins Leere
          // gelaufen. Deshalb wird gewartet.
          const klicken = () => {
            try {
              w.webContents.executeJavaScript("document.querySelector('[data-view=\\'events\\']')?.click();");
            } catch (e) { /* Fenster noch nicht geladen */ }
          };
          try {
            if (w.webContents.isLoading()) w.webContents.once('did-finish-load', klicken);
            else klicken();
          } catch (e) { klicken(); }
        }
      });
      eintraege.push({ type: 'separator' });
      const upd = (() => {
        try { return require('./update').verfuegbaresUpdate(); } catch (e) { return null; }
      })();
      let cfgTray = {};
      try {
        if (ctx && typeof ctx.loadConfig === 'function') cfgTray = ctx.loadConfig() || {};
      } catch (e) { cfgTray = {}; }
      const downloadGeladen = !!(cfgTray && cfgTray.updateDownloaded && cfgTray.updateDownloaded.pfad);
      if (upd && upd.version) {
        eintraege.push({
          label: tMain('tray.updateAvailable').replace('{version}', upd.version),
          click: () => { try { shell.openExternal(upd.seite); }  catch (e) { log.trotz(e, 'tray.aktion'); } },
        });
      }
      if (downloadGeladen) {
        let installText = '';
        try {
          const wert = tMain('tray.updateInstall');
          if (wert && wert !== 'tray.updateInstall') installText = String(wert);
        } catch (e) { installText = ''; }
        eintraege.push({
          label: installText || 'Update installieren',
          click: () => {
            try {
              const r = require('./update').starteUpdateInstallation();
              if (r && typeof r.catch === 'function') r.catch(e => log.trotz(e, 'tray.aktion'));
            } catch (e) { log.trotz(e, 'tray.aktion'); }
          },
        });
      }
      if ((upd && upd.version) || downloadGeladen) eintraege.push({ type: 'separator' });
      eintraege.push({ label: tMain('tray.quit'), click: () => { app.quit(); } });
      return Menu.buildFromTemplate(eintraege);
    };

    // Tooltip alle ~10 Sekunden aktualisieren.
    const tooltipSetzen = () => {
      try {
        const gelockt = istGesperrt();
        const a = (!gelockt && aktionen && typeof aktionen === 'function') ? aktionen() : null;
        appTray.setToolTip(tooltipText(a && a.konten, undefined, gelockt));
      } catch (e) { log.trotz(e, 'tray.tooltip'); }
    };
    tooltipSetzen();
    const tooltipTimer = setInterval(tooltipSetzen, 10 * 1000);
    if (tooltipTimer.unref) tooltipTimer.unref();
    appTray.on('destroy', () => { try { clearInterval(tooltipTimer); } catch (e) { /* egal */ } });

    appTray.setContextMenu(menueBauen());
    // Wichtig: das Menue wird NICHT alle 20 Sekunden neu gebaut.
    //
    // Unter Windows ersetzt setContextMenu das native Menue - ein
    // waehrenddessen offenes Popup wurde dadurch geschlossen. Der
    // Nutzer konnte also mitten im Klick auf "Starten" das Menue
    // verlieren. Zusaetzlich wurde die Config dabei alle 20 Sekunden
    // neu gelesen.
    //
    // Der Zustand ist jetzt immer aktuell: das Menue wird beim
    // Rechtsklick gebaut - also genau dann, wenn es angezeigt wird.
    appTray.on('right-click', () => {
      try { appTray.setContextMenu(menueBauen()); } catch (e) { /* egal */ }
    });
    appTray.on('click', () => { fensterZeigen(); });
    return appTray;
  } catch (e) {
    console.error('Tray konnte nicht erstellt werden:', e);
    return null;
  }
}

// Ist ein Tray aktiv? Dann beendet sich die App beim Schliessen des
// Fensters nicht.
function hatTray() {
  return !!appTray;
}

module.exports = { createTray, hatTray, frischeGw2Pids, trayKonten, tooltipText };
