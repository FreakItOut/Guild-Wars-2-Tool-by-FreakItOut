// ============================================================
// PFADE
// ============================================================
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ipcMain, dialog, shell, session, clipboard, webContents } = require('electron');
const gw2proc = require('../processes');
const gw2window = require('../gw2window');
const gw2api = require('../api');
const api = require('../api');
const evplan = require('../evplan');
const dunkel = require('../dunkelmodus');
const { profilName } = require('../../js/gemeinsam.js');
const { loadConfig, saveConfig, gw2LocalDir, profileDirPath, configPath, dataDirPath, exeDir } = require('../config');
const { tMain } = require('../i18n');
const log = require('../logging');

/**
 * Die IPC-Handler registrieren.
 *
 * @param {object} ctx die Hilfsfunktionen aus dem Hauptprozess
 */
function registriere(ctx) {
  // Die Helfer aus dem Kontext entpacken.
  const mainWindow = ctx.mainWindow;
  const isGw2Running = ctx.isGw2Running;
  const gw2proc = ctx.gw2proc;
  const getLaunchPid = ctx.getLaunchPid;
  const gw2log = ctx.gw2log;
  const launches = ctx.launches;
  const loadConfig = ctx.loadConfig;
  const dataDirPath = ctx.dataDirPath;
  const profileDirPath = ctx.profileDirPath;
  const gw2LocalDir = ctx.gw2LocalDir;
  const exeDir = ctx.exeDir;

  // Nur Pfade innerhalb der eigenen Ordner oeffnen.
  //
  // Ohne diese Pruefung konnte der Renderer (und damit eine
  // kompromittierte Seite ueber eine Luecke) beliebige Dateien mit dem
  // Standardprogramm oeffnen. Erlaubt sind Daten-, Profil-, GW2-Local-
  // und Programmordner.
  function pfadErlaubt(p) {
    try {
      const ziel = path.resolve(String(p));
      const basen = [dataDirPath(), profileDirPath(), gw2LocalDir(), exeDir()]
        .filter(Boolean)
        .map(x => path.resolve(String(x)));
      return basen.some(b => ziel === b || ziel.startsWith(b + path.sep));
    } catch (e) { return false; }
  }

  ipcMain.handle('dialog:openFile', async (_, filters) => {
    const res = await dialog.showOpenDialog(mainWindow(), {
      properties: ['openFile'],
      filters: filters || [{ name: 'Alle Dateien', extensions: ['*'] }]
    });
    if (res.canceled || !res.filePaths.length) return null;
    return res.filePaths[0];
  });

  // Einen Ordner auswaehlen.
  //
  // Wichtig: diesen Weg gab es ("dialog:openDir"), aber im Renderer
  // wurde er nie benutzt. Er ist entfernt - sonst stoesst man beim
  // Aufraeumen auf einen Weg, den es gar nicht gibt.

  ipcMain.handle('path:open', async (_, p) => {
    if (!p || !pfadErlaubt(p)) return false;
    try { await shell.openPath(p); return true; } catch (e) { return false; }
  });

  ipcMain.handle('shell:openExternal', async (_, url) => {
    if (!url) return false;
    // Wichtig: nur http(s). Ohne diese Pruefung startet der
    // Windows-Standardhandler fuer das uebergebene Schema - ein
    // "file://" oeffnet den Explorer, ein registriertes Schema startet
    // ein Programm. Das kann eine uebernommene Webseite ausloesen.
    const ziel = String(url);
    if (!/^https?:\/\//i.test(ziel)) return false;
    try { await shell.openExternal(ziel); return true; } catch (e) { return false; }
  });

  ipcMain.handle('path:show', async (_, p) => {
    if (!p || !pfadErlaubt(p)) return false;
    try { shell.showItemInFolder(p); return true; } catch (e) { return false; }
  });

  ipcMain.handle('gw2:running', () => isGw2Running());

  // Health-Check: lebt die Instanz, und was steht im letzten Log-Auszug?
  // Die installierte GW2-Version.
  //
  // Wichtig: nach einem Patch aendert sich die Programmdatei.
  // Wer dann "es klappt nicht mehr" sagt, braucht diese Angabe -
  // sie steht sonst nirgends.
  ipcMain.handle('gw2:version', async () => {
    try {
      const cfg = loadConfig();
      const exe = String(cfg.gw2Exe || '');
      const out = { ok: true, pfad: exe, version: '', build: '', date: '', groesse: 0 };
      if (!exe || !fs.existsSync(exe)) return out;
      try {
        const st = fs.statSync(exe);
        out.groesse = st.size;
        out.date = st.mtime.toISOString().slice(0, 10);
      } catch (e) { /* die Datei ist nicht lesbar */ }
      // Die Build-Nummer aus dem ArenaNet.log.
      //
      // Wichtig: die steht nur nach einem Absturz im Log. Sie ist
      // aber die einzige Nummer, die die GW2 selbst nennt.
      try {
        const gw2log = require('../gw2log');
        out.build = gw2log.leseBuild() || '';
        // Wichtig: die letzte bekannte Version merken.
        //
        // Nach einem GW2-Patch ist oft die Anmelde-Position nicht mehr
        // richtig - und der Nutzer weiss dann nicht, warum die
        // Anmeldung nicht mehr klappt.
        const stand = (out.build || out.date || '');
        if (stand && cfg.gw2VersionLast && cfg.gw2VersionLast !== stand) {
          out.geaendert = true;
          out.vorher = cfg.gw2VersionLast;
          try {
            cfg.gw2VersionLast = stand;
            // Nach einem Patch kann die eingemessene Position
            // veraltet sein. Das wird sichtbar gemacht, damit der
            // Nutzer nicht ratlos vor einer fehlgeschlagenen
            // Anmeldung steht.
            cfg.loginNeedsCalibration = true;
            saveConfig(cfg);
          } catch (e) { /* egal */ }
        } else if (stand && !cfg.gw2VersionLast) {
          try {
            cfg.gw2VersionLast = stand;
            saveConfig(cfg);
          } catch (e) { /* egal */ }
        }
      } catch (e) { /* das Log gibt es nicht */ }
      return out;
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  ipcMain.handle('gw2:health', async (_, accountId) => {
    const pid = getLaunchPid(accountId);
    // Wichtig: eine PID allein beweist nichts - sie kann inzwischen zu
    // einem fremden Prozess gehoeren. Geprueft wird der Prozessname.
    const lebt = pid ? await gw2proc.istGw2Pid(pid, true) : false;
    const l = launches.get(accountId);
    let auszug = null;
    try {
      if (l && l.crashSnap) {
        // Die PID mitgeben: die ArenaNet.log ist eine gemeinsame Datei
        // fuer alle Instanzen. Nur ein Absturz mit passender PID gehoert
        // zu dieser Sitzung.
        const rep = gw2log.analyze(l.crashSnap, { code: l.exitCode, pid: pid });
        auszug = {
          crashed: !!rep.crashed,
          exception: rep.exception || null,
          when: rep.crashWhen || null,
        };
      }
    } catch (e) {
      auszug = { crashed: false, exception: null, when: null };
    }
    return { pid, lebt, auszug };
  });

  const THEME_FILE = 'theme.json';
  ipcMain.handle('theme:save', async (_, theme) => {
    try {
      const clean = {
        accent: String((theme && theme.accent) || '').slice(0, 32),
        surface: String((theme && theme.surface) || '').slice(0, 32),
        // Der hell/dunkel-Modus. Wichtig: ohne dieses Feld waere der
        // Knopf in der Kopfleiste nach dem Neustart wieder weg.
        mode: (theme && theme.mode === 'light') ? 'light' : 'dark'
      };
      fs.writeFileSync(path.join(dataDirPath(), THEME_FILE), JSON.stringify(clean, null, 2), 'utf8');
      return { ok: true, theme: clean };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });
  ipcMain.handle('theme:load', async () => {
    try {
      const f = path.join(dataDirPath(), THEME_FILE);
      if (!fs.existsSync(f)) return { ok: true, theme: { accent: '', surface: '' } };
      return { ok: true, theme: JSON.parse(fs.readFileSync(f, 'utf8')) };
    } catch (e) {
      return { ok: false, theme: { accent: '', surface: '' } };
    }
  });

  // Konten als JSON exportieren / importieren

  ipcMain.handle('clipboard:write', async (_, text) => {
    // Fehler werden geworfen, nicht als {ok:false} zurueckgegeben: der
    // Renderer prueft das Ergebnis nicht und wuerde sonst einen Erfolg
    // melden, obwohl nichts in der Zwischenablage landete.
    clipboard.writeText(String(text || ''));
    return { ok: true };
  });

  // Zeitplan fuer den GW2-Eventtimer nachladen.
  //
  // Die Namen und Zonen liegen fest in ev-daten.js. Von hier kommt nur
  // der Zeitplan (cycle/offset). Das laeuft bewusst im Hauptprozess:
  // von dort gibt es kein CORS-Problem, und der Renderer bleibt offline
  // benutzbar, wenn der Abruf scheitert - dann bleibt der eingebettete
  // Zeitplan stehen.
  //
  // Das Abrufen und die Welt-Boss-Benachrichtigung liegen in evplan.js.
  // Die Benachrichtigung muss im Hauptprozess sein: die Timer des
  // Renderers sterben, sobald das Fenster geschlossen wird.
  ipcMain.handle('events:plan', async (_, opts) => {
    // "force" heisst: den Cache umgehen und den Plan neu holen.
    const erzwungen = !!(opts && opts.force);
    return await evplan.holePlan(erzwungen);
  });

  // Live-Test des Anmelde-Bildvergleichs.
  function findeLaufendeGw2Pid() {
    try {
      if (launches && typeof launches.values === 'function') {
        for (const l of launches.values()) {
          if (l && l.gw2 && l.gw2.pid && !l.gw2.killed) return Number(l.gw2.pid) || 0;
        }
      }
    } catch (e) { /* egal */ }
    try {
      const cfg = loadConfig();
      if (cfg && cfg.activeAccountId && typeof getLaunchPid === 'function') {
        const p = Number(getLaunchPid(cfg.activeAccountId)) || 0;
        if (p) return p;
      }
    } catch (e) { /* egal */ }
    return Promise.resolve().then(async () => {
      try {
        const s = await (gw2proc && typeof gw2proc.gw2Status === 'function' ? gw2proc.gw2Status() : null);
        if (s && Array.isArray(s.pids) && s.pids.length) return Number(s.pids[0]) || 0;
      } catch (e) { /* egal */ }
      return 0;
    });
  }

  ipcMain.handle('login:test', async () => {
    try {
      const cfg = loadConfig();
      const pid = await findeLaufendeGw2Pid();
      if (!pid) return { ok: false, fehler: 'kein-fenster' };
      return await require('../login-bild').testeLoginLive({
        pid, cfg, dataDir: dataDirPath(), timeoutMs: 3000,
      });
    } catch (e) {
      return { ok: false, fehler: 'intern' };
    }
  });

  ipcMain.handle('gw2:patchStatus', () => {
    try { return require('../gw2patch').status(loadConfig()); }
    catch (e) { return { offen: false, patchNotesUrl: require('../gw2patch').PATCH_NOTES_URL }; }
  });

  ipcMain.handle('gw2:patchQuittieren', () => {
    try {
      const cfg = loadConfig();
      const r = require('../gw2patch').quittiere(cfg, saveConfig);
      return r && r.ok ? { ok: true } : { ok: true };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });
}

module.exports = { registriere };
