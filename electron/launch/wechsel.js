// ============================================================
// WECHSEL
// ============================================================
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { ipcMain } = require('electron');
const gw2log = require('../gw2log');
const gw2proc = require('../processes');
const {
  loadConfig, saveConfig, splitArgs, pruefeArgumente,
  gw2LocalDir, profileDirPath, copyChecked, profilePath, localDatPath,
  profilOhneKonto, speichereKonto, setzeConfigFeld, sichereBlishProfil,
} = require('../config');
const { tMain } = require('../i18n');
const log = require('../logging');
const { groesseText, profilName } = require('../../js/gemeinsam.js');

/**
 * Die Funktionen registrieren.
 *
 * @param {object} zustand der gemeinsame Zustand (siehe zustand.js)
 * @returns {object} die Funktionen fuer die anderen Module
 */
function registriere(zustand) {
  const ctx = zustand.ctx;
  const { launches, statusToRenderer, logToRenderer, processAlive, getLaunchPid, setupGameWindow, beendeBlishHUD, nowIso } = ctx;

  // ---------------------------------------------------------------
  // Auf ein anderes Konto wechseln
  // ---------------------------------------------------------------
  ipcMain.handle('launch:switch', async (_, accountId) => {
    // Wichtig: der Wechsel nimmt die Start-Sperre. Vorher war nur der
    // eigentliche Start gesperrt - das Beenden und das Warten liefen
    // ohne Sperre. Klickte der Nutzer waehrend eines Wechsels auf ein
    // drittes Konto, startete sofort eine zweite Instanz: beide
    // benutzen dieselbe Local.dat und ueberschreiben sich die Profile.
    return await zustand.mitStartSperre(() => wechsleKonto(accountId));
  });

    async function wechsleKonto(accountId) {
      try { if (zustand.neustartPlaner) zustand.neustartPlaner.zuruecksetzenAll(); } catch (e) { /* egal */ }
      const cfg = loadConfig();
      const acc = (cfg.accounts || []).find(a => a.id === accountId);
      if (!acc) throw new Error(tMain('err.accountNotFound'));

      // Welches andere Konto laeuft gerade?
      //
      // Wichtig: nur eine PID, die wirklich zu GW2 gehoert, zaehlt. Eine
      // alte PID aus der Config kann zu einem fremden Programm gehoeren.
      let laufendes = null;
      // Wichtig: die Liste der GW2-Prozesse wird EINMAL geholt.
      //
      // Vorher wurde fuer jedes Konto einzeln nachgefragt - und jede
      // Nachfrage startet tasklist (oder PowerShell). Bei 15 Konten
      // waren das 15 sequentielle Kindprozesse, die den Wechsel um
      // mehrere Sekunden verzoegerten. Genau das wurde in
      // launch:states bewusst vermieden - hier wurde es nicht
      // nachgezogen.
      let gw2Pids = new Set();
      try {
        const status = await gw2proc.gw2Status();
        gw2Pids = new Set((status && status.pids) || []);
      } catch (e) { /* dann gilt die PID aus der Config */ }
      for (const a of cfg.accounts || []) {
        if (a.id === accountId) continue;
        const pid = getLaunchPid(a.id);
        if (!pid) continue;
        if (launches.has(a.id)) {
          // Vom Tool gestartet - dem Namen nach muss es GW2 sein.
          if (gw2Pids.has(pid)) { laufendes = a; break; }
          continue;
        }
        if (processAlive(pid).alive && gw2Pids.has(pid)) { laufendes = a; break; }
      }
      // Laeuft nichts, ist der Wechsel nichts weiter als ein Start.
      if (!laufendes) return await zustand.starteKontoOhneSperre(accountId);

      logToRenderer(accountId, tMain('switch.stopping').replace('{name}', laufendes.name || laufendes.id));

      // Die laufende Instanz beenden. Der Eintrag bleibt in der Liste -
      // sonst fände der Beenden-Handler kein Profil zum Sichern.
      const l = launches.get(laufendes.id);
      if (l) {
        l.cancelled = true;
        l.playtimeGezaehlt = true;
        // Die wartenden Timer abbrechen - sonst laeuft nach dem Wechsel
        // noch ein Login-Klick gegen das alte Fenster.
        if (l.clickTimer) { try { clearTimeout(l.clickTimer); }  catch (e) { /* clearTimeout wirft nie */ } l.clickTimer = null; }
        if (l.blishTimer) { try { clearTimeout(l.blishTimer); }  catch (e) { /* clearTimeout wirft nie */ } l.blishTimer = null; }
        zustand.recordPlaytime(laufendes.id, l.startedAt);
        // Wichtig: sanft beenden (WM_CLOSE). kill() waere ein sofortiges
        // TerminateProcess - GW2 koennte seine Local.dat nicht fertig
        // schreiben, und das Profil des Kontos waere abgeschnitten.
        zustand.stoppeGw2Sanft(l.gw2 && l.gw2.pid);
        if (l.blish) beendeBlishHUD(l.blish);
      } else {
        const pid = getLaunchPid(laufendes.id);
        if (pid && processAlive(pid).alive) { zustand.stoppeGw2Sanft(pid); }
      }

      // Auf das Beenden warten. Solange GW2 laeuft, ist die Local.dat
      // gesperrt - ein sofortiger Start wuerde ein zerschnittenes
      // Profil bekommen.
      const pid = getLaunchPid(laufendes.id);
      await zustand.warteAufEnde(pid, (p) => processAlive(p).alive, 30000);
      // Auch das eigene Prozess-Register nachziehen, sonst meldet der
      // Start "laeuft bereits".
      try { gw2proc.abmelde(pid); }  catch (e) { /* der Prozess kann schon beendet sein */ }

      // Und dann warten, bis das Profil gesichert ist.
      //
      // Wichtig: das Sichern passiert im Beenden-Handler, also nach dem
      // Tod des Prozesses. Ohne diese Wartezeit wuerde der Start des
      // neuen Kontos die Local.dat ueberschreiben, waehrend der
      // Beenden-Handler noch die (neue) Local.dat in das alte Profil
      // kopiert - die beiden Konten haetten danach ihr Profil getauscht.
      //
      // Der Eintrag wird erst nach dem Sichern geloescht. Sein
      // Verschwinden ist deshalb das Zeichen "fertig".
      if (launches.has(laufendes.id)) {
        logToRenderer(accountId, tMain('switch.saving'));
      }
      // Wichtig: vorher waren es 30 Sekunden. Das Sichern des Profils
      // braucht aber laenger: der Fingerabdruck-Vergleich liest zweimal
      // 65 MB, das Kopieren schreibt 65 MB. Auf einem USB-Stick (das
      // Tool ist portabel) sind das leicht 30-60 Sekunden. Nach dem
      // Timeout startete das neue Konto und legte sein Profil ueber die
      // Local.dat, waehrend der Exit-Handler noch die NEUE Datei in das
      // alte Profil kopierte - die Konten tauschten ihre Profile.
      let gesichert = false;
      for (let i = 0; i < 480; i++) {   // 120 Sekunden
        if (!launches.has(laufendes.id)) { gesichert = true; break; }
        await new Promise(r => setTimeout(r, 250));
      }
      if (!gesichert) {
        // Der Nutzer soll wissen, dass es hier knapp war.
        logToRenderer(accountId, tMain('switch.saveTimeout'));
      }

      logToRenderer(accountId, tMain('switch.starting').replace('{name}', acc.name || acc.id));
      return await zustand.starteKontoOhneSperre(accountId);
    }

  // ------------------------------------------------------------
  // Konto einrichten
  // ------------------------------------------------------------
    // Passwort merken kann. Das gespeicherte Profil wird danach
    // uebernommen und die alte Local.dat wiederhergestellt.
    // Das Konto neu starten.
    //
    // Wichtig: praktisch nach einem Absturz. Vorher musste der
    // Nutzer erst das Konto stoppen, warten und dann wieder
    // starten - und beim Stoppen wird das Profil gesichert, beim
    // Starten wieder geladen. Das passiert hier in einem Schritt.
    // Ein haengendes GW2 hart beenden.
    //
    // Wichtig: der Start wird verweigert, solange eine GW2-Instanz
    // laeuft. Haengt das Spiel (der Prozess lebt, aber der Bildschirm
    // bleibt schwarz), kann der Nutzer es nur mit dem Task-Manager
    // beenden - das Tool hilft ihm dabei nicht.
    ipcMain.handle('launch:kill', async (_, accountId) => {
      try {
        const pid = getLaunchPid(accountId);
        if (!pid) return { ok: false, error: tMain('kill.noInstance') };
        // Wichtig: nur eine echte GW2-Instanz. Sonst wuerde der
        // Nutzer aus Versehen einen fremden Prozess beenden (Windows
        // vergibt die Prozessnummern wieder).
        const echt = await gw2proc.istGw2Pid(pid, false);
        if (!echt) return { ok: false, error: tMain('kill.notGw2') };
        const l = launches.get(accountId);
        try { if (zustand.neustartPlaner) zustand.neustartPlaner.abbrechen(accountId); } catch (e) { /* egal */ }
        if (l) {
          // Der Eintrag bleibt - der Beenden-Handler sichert noch das
          // Profil (mit der Pruefung, ob die Datei das Konto noch
          // enthaelt).
          l.cancelled = true;
          l.playtimeGezaehlt = true;
          if (l.clickTimer) { try { clearTimeout(l.clickTimer); }  catch (e) { /* clearTimeout wirft nie */ } l.clickTimer = null; }
          if (l.blishTimer) { try { clearTimeout(l.blishTimer); }  catch (e) { /* clearTimeout wirft nie */ } l.blishTimer = null; }
          if (l.blish) { try { beendeBlishHUD(l.blish); }  catch (e) { /* der Prozess kann schon weg sein */ } }
        }
        try { process.kill(pid); } catch (e) {
          return { ok: false, error: tMain('kill.failed').replace('{error}', e.message) };
        }
        return { ok: true, pid };
      } catch (e) {
        return { ok: false, error: e.message };
      }
    });

    ipcMain.handle('launch:restart', async (_, accountId) => {
      try { if (zustand.neustartPlaner) zustand.neustartPlaner.zuruecksetzen(accountId); } catch (e) { /* egal */ }
      const cfg = loadConfig();
      const acc = (cfg.accounts || []).find(a => a.id === accountId);
      if (!acc) throw new Error(tMain('err.accountNotFound'));
      return await zustand.mitStartSperre(async () => {
        const l = launches.get(accountId);
        // Laeuft gar nichts, ist das ein normaler Start.
        if (!l) return await zustand.starteKontoOhneSperre(accountId);
        logToRenderer(accountId, tMain('restart.stopping'));
        l.cancelled = true;
        l.playtimeGezaehlt = true;
        if (l.clickTimer) { try { clearTimeout(l.clickTimer); }  catch (e) { /* clearTimeout wirft nie */ } l.clickTimer = null; }
        if (l.blishTimer) { try { clearTimeout(l.blishTimer); }  catch (e) { /* clearTimeout wirft nie */ } l.blishTimer = null; }
        zustand.recordPlaytime(accountId, l.startedAt);
        zustand.stoppeGw2Sanft(l.gw2 && l.gw2.pid);
        if (l.blish) beendeBlishHUD(l.blish);
        // Auf das Beenden warten - solange GW2 laeuft, ist die
        // Local.dat gesperrt.
        const pid = getLaunchPid(accountId);
        await zustand.warteAufEnde(pid, (p) => processAlive(p).alive, 30000);
        try { gw2proc.abmelde(pid); }  catch (e) { /* der Prozess kann schon beendet sein */ }
        // Und auf das Sichern des Profils.
        let gesichert = false;
        for (let i = 0; i < 480; i++) {   // 120 Sekunden
          if (!launches.has(accountId)) { gesichert = true; break; }
          await new Promise(r => setTimeout(r, 250));
        }
        if (!gesichert) logToRenderer(accountId, tMain('switch.saveTimeout'));
        logToRenderer(accountId, tMain('restart.starting'));
        return await zustand.starteKontoOhneSperre(accountId);
      });
    });

    ipcMain.handle('launch:setup', async (_, accountId) => {
      const cfg = loadConfig();
      const acc = (cfg.accounts || []).find(a => a.id === accountId);
      if (!acc) throw new Error(tMain('err.accountNotFound'));
      if (!cfg.gw2Exe || !fs.existsSync(cfg.gw2Exe)) throw new Error(tMain('err.gw2NotFoundShort'));
      if (!fs.existsSync(gw2LocalDir())) fs.mkdirSync(gw2LocalDir(), { recursive: true });
      if (!fs.existsSync(profileDirPath())) fs.mkdirSync(profileDirPath(), { recursive: true });

      // Mehrere Instanzen sind nicht zulaessig - sie teilen sich die Local.dat.
      // Kann die Pruefung nicht durchgefuehrt werden, wird blockiert.
      const fremdSetup = await gw2proc.laeuftFremd();
      if (fremdSetup.laeuft) {
        throw new Error(tMain('err.gw2AlreadyRunning'));
      }
      if (fremdSetup.unsicher) {
        throw new Error(tMain('err.gw2CheckFailed').replace('{error}', fremdSetup.fehler || '?'));
      }

      const ld = localDatPath(cfg);
      const pp = profilePath(cfg, acc);

      // backup current Local.dat (liegt dort, wo GW2 sie liest)
      //
      // Wichtig: die alte ".prev" wird NICHT vorher geloescht. Das
      // Umbenennen kann scheitern (die Datei ist gesperrt) - dann waere
      // die einzige Sicherung schon weg, und GW2 wuerde mit dem alten
      // Konto starten. Beim Beenden wird dessen Local.dat dann dem
      // neuen Konto als Profil gesichert - die Konten tauschen ihre
      // Profile.
      if (fs.existsSync(ld)) {
        try { fs.copyFileSync(ld, ld + '.bak'); }  catch (e) { log.trotz(e, 'launch.profilSichern'); }
        let umbenannt = false;
        // Wichtig: "altPrev" muss ausserhalb des try-Blocks stehen.
        // Vorher war es im try-Block deklariert - im catch war es
        // nicht sichtbar. Der catchBlock warf selbst einen
        // ReferenceError und verliess den ganzen Block: die Meldung
        // "prevFailed" kam nicht, und die .prev (die einzige Sicherung
        // gegen das falsche Konto) blieb liegen.
        const altPrev = ld + '.prev.alt';
        try {
          // Die alte .prev wegräumen - aber erst, wenn die neue
          // erfolgreich angelegt wurde.
          if (fs.existsSync(ld + '.prev')) {
            try { fs.unlinkSync(altPrev); }  catch (e) { /* die alte Vorversion darf fehlen */ }
            try { fs.renameSync(ld + '.prev', altPrev); }  catch (e) { /* die Vorversion darf fehlen */ }
          }
          fs.renameSync(ld, ld + '.prev');
          umbenannt = true;
          if (fs.existsSync(altPrev)) { try { fs.unlinkSync(altPrev); }  catch (e) { /* die alte Vorversion darf fehlen */ } }
        } catch (e) {
          // Das Umbenennen ging nicht. Die alte .prev wird
          // zurueckgelegt - sie ist die einzige Sicherung.
          if (fs.existsSync(altPrev)) {
            try { fs.renameSync(altPrev, ld + '.prev'); }  catch (e2) { /* die Vorversion darf fehlen */ }
          }
          logToRenderer(accountId, tMain('setup.prevFailed'));
        }
        if (!umbenannt) {
          throw new Error(tMain('setup.prevFailed'));
        }
      }

      const kontoArgs = (acc && acc.extraArgs) ? String(acc.extraArgs) : '';
      const alleArgs = [String(cfg.extraArgs || ''), kontoArgs].filter(Boolean).join(' ');
      const args = splitArgs(alleArgs).filter(a => a.toLowerCase() !== '-autologin');
      // Wichtig: auch im Einrichtungsweg wird der Anmeldeanbieter
      // gesetzt. Im Normalstart passiert das - hier fehlte es. Ein
      // Steam- oder Epic-Konto hat sich dadurch mit dem falschen
      // Konto angemeldet.
      const providerEinr = (acc && acc.provider || cfg.provider || '').trim();
      if (providerEinr && !args.some(a => a.toLowerCase().indexOf('-provider') === 0)) {
        args.push('-provider', providerEinr);
      }

      let gw2;
      try {
        gw2 = spawn(cfg.gw2Exe, args, {
          cwd: path.dirname(cfg.gw2Exe),
          detached: false,
          stdio: 'ignore',
          windowsHide: false
        });
        gw2proc.registriere(accountId, gw2.pid);
      } catch (e) {
        // restore
        if (fs.existsSync(ld + '.prev')) { try { fs.renameSync(ld + '.prev', ld); }  catch (e2) { /* die Vorversion darf fehlen */ } }
        throw new Error(tMain('err.gw2StartFailed') + ' ' + e.message);
      }

      // Wichtig: der Fehler-Handler MUSS da sein. spawn() meldet einen
      // Fehler ueber das 'error'-Ereignis - ein try/catch faengt ihn
      // nicht. Ohne diesen Handler stuerzte der Hauptprozess ab, wenn
      // die gewaehlte Datei keine ausfuehrbare GW2-Installation ist
      // (der Weg, den der Assistent nimmt).
      gw2.on('error', (e) => {
        try { gw2proc.abmelde(gw2.pid); } catch (e2) { /* egal */ }
        logToRenderer(accountId, tMain('err.gw2StartFailed') + ' ' + (e && e.message ? e.message : e));
        statusToRenderer(accountId, 'error', { message: e && e.message ? e.message : String(e) });
      });

      logToRenderer(accountId, tMain('setup.started').replace('{pid}', gw2.pid));
      statusToRenderer(accountId, 'setup', { pid: gw2.pid });
      // Wichtig: der Eintrag bekommt crashSnap und startedAt. Ohne den
      // Snapshot war der Health-Check im Einrichtungsmodus blind, und
      // ohne das Löschen des Eintrags stand das Konto nach dem
      // Einrichten die ganze Sitzung als "laeuft" da - mit einer toten
      // PID.
      launches.set(accountId, {
        accountId, gw2, blish: null, profile: pp, localDat: ld, saved: false, cancelled: false,
        startedAt: Date.now(), crashSnap: gw2log.snapshot(), exitCode: null, playtimeGezaehlt: false,
      });
      // Im Einrichtungsmodus meldet sich der Nutzt selbst an. Dabei soll er
      // auch "AUTOMATISCH STARTEN" aktivieren - die Option wird mit dem
      // Konto gespeichert und sorgt dafuer, dass GW2 danach von selbst
      // startet.
      zustand.logAutoStartHint(accountId);

      gw2.on('exit', async (code) => {

        // Blish HUD mit beenden - es haelt sich sonst an das beendete GW2
        // und laeuft als Waisenprozess weiter. Der Eintrag wird hier
        // geholt, "l" wird weiter unten deklariert.
        const eintragSetup = launches.get(accountId);
        try {
          if (eintragSetup && eintragSetup.blish) beendeBlishHUD(eintragSetup.blish);
        }  catch (e) { /* der Prozess kann schon weg sein */ }
        gw2proc.abmelde(gw2.pid);
        if (fs.existsSync(ld)) {
          await zustand.speichereProfil(accountId, ld, pp, cfg, acc, 'Einrichtung');
        } else {
          logToRenderer(accountId, tMain('profile.notCreated'));
        }
        // restore previous Local.dat
        if (fs.existsSync(ld + '.prev')) {
          try {
            if (fs.existsSync(ld)) fs.unlinkSync(ld);
            fs.renameSync(ld + '.prev', ld);
            logToRenderer(accountId, tMain('profile.restored'));
          }  catch (e) { /* die Vorversion darf fehlen */ }
        }
        statusToRenderer(accountId, 'stopped', { code });
        logToRenderer(accountId, tMain('setup.stopped').replace('{code}', code));
        // Der Eintrag wird geloescht - sonst steht das Konto die ganze
        // Sitzung als "laeuft" da (mit einer toten PID).
        if (launches.get(accountId) === eintragSetup) launches.delete(accountId);
      });

      return { ok: true, pid: gw2.pid };
    });

  return { wechsleKonto };

}

module.exports = { registriere };
