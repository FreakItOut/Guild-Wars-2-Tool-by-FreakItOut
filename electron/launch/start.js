// ============================================================
// START
// ============================================================
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { ipcMain } = require('electron');
const gw2proc = require('../processes');
const gw2log = require('../gw2log');
const setupMod = require('../setup');
const steamMod = require('./steam');
const blishStart = require('./blishStart');
const gw2update = require('./gw2update');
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

    function startModus(cfg) {
      const profFx = Number(cfg.loginClickFX);
      const profFy = Number(cfg.loginClickFY);
      const positionDa = profFx > 0 && profFx < 1 && profFy > 0 && profFy < 1;
      return {
        positionDa,
        klickStattAutologin: positionDa,
        mitAutologin: !positionDa && cfg.useAutologin === true,
      };
    }

  // ------------------------------------------------------------
  // GW2 starten
  // ------------------------------------------------------------
    // ihn verwenden kann.
    // Wichtig: die Starts werden SERIALISIERT.
    // Zwischen der Pruefung ("laeuft schon?") und dem Spawn liegen
    // mehrere awaits - darunter das Kopieren von 65 MB. Zwei schnelle
    // Klicks auf "Start" kommen beide durch und legen ihr Profil ueber
    // dieselbe Local.dat: die Konten tauschen ihre Profile.
    let _startSperre = null;

    async function mitStartSperre(fn) {
      // Warten, bis ein laufender Start fertig ist.
      while (_startSperre) {
        try { await _startSperre; } catch (e) { /* egal */ }
      }
      // Wichtig: "los" wird im Promise-Ausfuehrer gesetzt - der
      // laeuft sofort. Die Angabe beruhigt den Compiler.
      /** @type {(value?: unknown) => void} */
      let los = () => {};
      _startSperre = new Promise(r => { los = r; });
      try {
        return await fn();
      } finally {
        _startSperre = null;
        try { los(); } catch (e) { /* egal */ }
      }
    }

    async function starteKonto(accountId) {
      return await mitStartSperre(() => starteKontoOhneSperre(accountId));
    }

    async function starteKontoOhneSperre(accountId) {
      if (require('../vault').istGesperrt()) throw new Error('gesperrt');
      const cfg = loadConfig();
      const acc = (cfg.accounts || []).find(a => a.id === accountId);
      if (!acc) throw new Error(tMain('err.accountNotFound'));
      // Der zuletzt gestartete Account ist der Kontext fuer Dashboard
      // und Webseiten mit API-Schluessel.
      if (cfg.activeAccountId !== accountId) {
        cfg.activeAccountId = accountId;
        try { saveConfig(cfg); } catch (e) { /* der Start darf daran nicht scheitern */ }
      }
      if (!cfg.gw2Exe || !fs.existsSync(cfg.gw2Exe)) throw new Error(tMain('err.gw2NotFound'));
      if (!fs.existsSync(gw2LocalDir())) fs.mkdirSync(gw2LocalDir(), { recursive: true });
      if (!fs.existsSync(profileDirPath())) fs.mkdirSync(profileDirPath(), { recursive: true });

      // Startstatus pruefen: laeuft fuer dieses Konto bereits eine Instanz?
      //
      // Wichtig: die PID wird gegen den Prozessnamen geprueft. Eine
      // alte PID aus der Config kann inzwischen zu einem Browser
      // gehoeren - sonst wuerde der Start verweigert, obwohl gar kein
      // GW2 laeuft.
      // Der Anbieter wird auch fuer die Meldung "GW2 laeuft bereits" gebraucht.
      const provider = (acc.provider || cfg.provider || '').trim();
      const pid = getLaunchPid(accountId);
      if (pid && (await gw2proc.istGw2Pid(pid))) {
        throw new Error(tMain('gw2.alreadyRunningForAccount').replace('{pid}', pid));
      }
      // Laeuft eine andere GW2-Instanz?
      //
      // Konnte die Pruefung nicht durchgefuehrt werden (tasklist
      // blockiert, Timeout), ist das kein "kein GW2 laeuft" - sondern
      // "unbekannt". In dem Fall wird blockiert: eine zweite Instanz
      // wuerde die Local.dat der ersten ueberschreiben.
      const fremd = await gw2proc.laeuftFremd();
      if (fremd.laeuft) {
        // Steam startet nur EINE Instanz - eigene Meldung.
        throw new Error(provider === 'Steam'
          ? tMain('steam.alreadyRunning')
          : tMain('err.gw2AlreadyRunning'));
      }
      if (fremd.unsicher) {
        throw new Error(tMain('err.gw2CheckFailed').replace('{error}', fremd.fehler || '?'));
      }

      // GW2-Update? Dann kann die Anmelde-Position veraltet sein.
      const gw2Neu = gw2update.pruefeUpdate(cfg.gw2Exe, cfg.gw2ExeMtime, (w) => setzeConfigFeld('gw2ExeMtime', w));
      if (gw2Neu) logToRenderer(accountId, tMain('hint.gw2Updated')); try { const gp = require('../gw2patch').pruefeAufUpdate({ loadConfig, saveConfig, log }); if (gp && typeof gp.catch === 'function') gp.catch(() => {}); } catch (e) { /* Patch-Erkennung optional */ }

      const ld = localDatPath(cfg);
      const pp = profilePath(cfg, acc);
      let hasProfile = fs.existsSync(pp);

      // Fehlt das Profil, aber die Sicherung ist da, wird sie genommen.
      // Das Profil kann durch einen Absturz beim Speichern verloren gehen -
      // die Sicherung vom letzten erfolgreichen Lauf hilft dann.
      if (!hasProfile && fs.existsSync(pp + '.bak')) {
        try {
          fs.copyFileSync(pp + '.bak', pp);
          hasProfile = true;
          logToRenderer(accountId, 'Profil aus der Sicherung wiederhergestellt.');
        }  catch (e) { log.trotz(e, 'launch.profilWiederherstellen'); }
      }

      // Das Profil ist vorhanden, aber es ist kaputt (abgeschnitten).
      //
      // Wichtig: ein bei einem Abbruch abgeschnittenes Profil gilt als
      // "vorhanden" - und wuerde beim Start ueber das Local.dat gelegt.
      // Das Konto waere dann unwiederbringlich weg. Deshalb: ist das
      // Profil deutlich kleiner als die Sicherung, wird die Sicherung
      // genommen.
      if (hasProfile && fs.existsSync(pp + '.bak')) {
        try {
          const jetzt = fs.statSync(pp).size;
          const sicherung = fs.statSync(pp + '.bak').size;
          if (jetzt > 0 && sicherung > 0 && jetzt < sicherung * 0.6) {
            fs.copyFileSync(pp + '.bak', pp);
            logToRenderer(accountId, 'Profil war unvollstaendig - die Sicherung wurde genommen.');
          }
        }  catch (e) { /* die alte Datei darf fehlen */ }
      }

      // backup current Local.dat (liegt dort, wo GW2 sie liest)
      if (fs.existsSync(ld)) {
        try { fs.copyFileSync(ld, ld + '.bak'); }  catch (e) { log.trotz(e, 'launch.profilSichern'); }
      }

      if (hasProfile) {
        const cp = await copyChecked(pp, ld);
        if (!cp.ok) {
          throw new Error(tMain('profile.loadFailed').replace('{error}', cp.error) + ' '
            + tMain('profile.fileLocked'));
        }
        logToRenderer(accountId, tMain('profile.loaded').replace('{file}', acc.profileFile).replace('{size}', cp.size)
          + (cp.tries > 1 ? ' ' + tMain('profile.retries').replace('{count}', cp.tries) : ''));
      } else {
        logToRenderer(accountId, tMain('hint.noProfile'));
      }

      // Strategie: Der Anmelde-Knopf wird angeklickt. Das ist der
      // verlaessliche Weg - -autologin meldet GW2 nicht zuverlaessig an.
      //
      // Ist die Position des Anmelde-Knopfes nicht eingemessen, kann das
      // Tool den Knopf nicht finden. Dann hilft nur -autologin - oder
      // der Nutzt meldet sich selbst an.
      // Wichtig: die Argumente des Kontos kommen dazu.
      //
      // Ein Konto kann eigene Argumente haben (z.B. "-maploadinfo"),
      // ohne dass die globale Einstellung fuer alle Konten gilt.
      const kontoArgs = (acc && acc.extraArgs) ? String(acc.extraArgs) : '';
      const alleArgs = [String(cfg.extraArgs || ''), kontoArgs].filter(Boolean).join(' ');
      const args = splitArgs(alleArgs).filter(a => a.toLowerCase() !== '-autologin');
      // Wichtig: die Argumente werden auch beim Start geprueft.
      //
      // Vorher gab es die Warnung nur beim Speichern der Einstellungen.
      // Ein Tippfehler kam also bis zum Start durch - und dann zeigte
      // GW2 seine eigene Fehlerbox und beendete sich. Der Start
      // scheiterte mit "Anmeldefehler" statt "Tippfehler".
      try {
        const argPruefung = pruefeArgumente(alleArgs);
        if (argPruefung && argPruefung.unbekannt && argPruefung.unbekannt.length) {
          logToRenderer(accountId, tMain('args.unknownAtStart').replace('{args}', argPruefung.unbekannt.join(', ')));
        }
      } catch (e) { /* die Pruefung darf den Start nie verhindern */ }
      const modus = startModus(cfg);
      const positionDa = modus.positionDa;
      const klickStattAutologin = modus.klickStattAutologin;

      // Bei Steam/Epic meldet sich der Anbieter an - kein -autologin.
      const istSteamOderEpic = provider === 'Steam' || provider === 'Epic';
      if (istSteamOderEpic) {
        // -autologin entfernen, falls es in den Startargumenten steht.
        const idx = args.indexOf('-autologin');
        if (idx >= 0) args.splice(idx, 1);
        logToRenderer(accountId, tMain('hint.providerLogin').replace('{provider}', provider));
      } else if (klickStattAutologin) {
        logToRenderer(accountId, tMain('hint.loginClick'));
      } else if (modus.mitAutologin) {
        args.push('-autologin');
        logToRenderer(accountId, tMain('profile.autologinHint'));
      } else {
        logToRenderer(accountId, tMain('hint.noCalibration'));
      }

      // -provider: Portal (Standalone) / Steam / Epic.
      // Passt der Wert nicht zum im Profil gespeicherten Anbieter, kann die
      // Anmeldung fehlschlagen.
      // Wichtig: provider ist oben schon gesetzt - hier nicht nochmal.
      if (provider && provider !== 'Portal' && !args.some(a => a.toLowerCase().indexOf('-provider') === 0)) {
        args.push('-provider', provider);
      }

      // Momentaufnahme VOR dem Start (sonst zaehlt ein frueher Absturz nicht).
      const crashSnap = gw2log.snapshot();

      let gw2;
      const steamModus = (provider === 'Steam');
      try {
        if (steamModus) {
          // GW2 ueber Steam starten (nicht direkt ueber die EXE), damit
          // die Steam-Authentifizierung funktioniert. Die Einzelheiten
          // (Steam starten, auf GW2 warten, PID per Diff) stehen in
          // launch/steam.js - dort sind sie testbar.
          const r = await steamMod.starteGw2UeberSteam({
            steamExe: await setupMod.findeSteamExe(),
            appId: cfg.steamAppId,
            args: args,
            istLaufend: () => gw2proc.istSteamLaufend(),
            gw2Status: () => gw2proc.gw2Status(),
            meldung: (text) => logToRenderer(accountId, text),
            onFehler: (e) => log.trotz(e, 'launch.steamStart'),
            meldungCloud: () => logToRenderer(accountId, tMain('steam.cloudHint')),
            meldungOffline: () => logToRenderer(accountId, tMain('steam.offline')),
            textStarting: tMain('steam.starting'),
            textNotFound: tMain('steam.notFound'),
            textNotRunning: tMain('steam.notRunning'),
            textGw2: tMain('steam.gw2NotStarted'),
          });
          gw2 = { pid: r.pid, on: () => {}, unref: () => {}, kill: () => {}, killed: false, exitCode: null, signalCode: null };
          gw2proc.registriere(accountId, r.pid);
        } else {
          gw2 = spawn(cfg.gw2Exe, args, {
            cwd: path.dirname(cfg.gw2Exe),
            detached: false,
            stdio: 'ignore',
            windowsHide: false
          });
          gw2proc.registriere(accountId, gw2.pid);
        }
      } catch (e) {
        throw new Error(tMain('err.gw2StartFailed') + ' ' + e.message);
      }

      // Fehler-Handler: spawn() meldet Fehler nur ueber das 'error'-
      // Ereignis (kein try/catch). Ohne Handler stuerzte der
      // Hauptprozess ab und das Profil wuerde nicht gesichert.
      // Typisch: Datei ist keine EXE (Verknuepfung, 0 Byte,
      // "aus dem Internet blockiert", Netzlaufwerk weg).
      if (!steamModus) {
      gw2.on('error', (e) => {
        try { gw2proc.abmelde(gw2.pid); } catch (e2) { /* egal */ }
        logToRenderer(accountId, tMain('err.gw2StartFailed') + ' ' + (e && e.message ? e.message : e));
        statusToRenderer(accountId, 'error', { message: e && e.message ? e.message : String(e) });
      });
      }

      logToRenderer(accountId, tMain('gw2.started').replace('{pid}', gw2.pid));
      // Startzeitpunkt fuer die Laufzeit auf der Konto-Karte.
      statusToRenderer(accountId, 'running', { pid: gw2.pid, laufzeitSeit: Date.now() });

      // Config nicht komplett zurueckschreiben (der Nutzer kann sie gerade aendern).
      speichereKonto(accountId, { lastPlayed: nowIso(), lastPid: gw2.pid });
  
      const launch = { accountId, gw2, blish: null, profile: pp, localDat: ld, cancelled: false, startedAt: Date.now(), crashSnap: crashSnap, win: null, exitCode: null, playtimeGezaehlt: false, admin: false, steamTimer: null };
      launches.set(accountId, launch);
      zustand.setzeSitzungslimit(accountId, launch, acc && acc.sessionLimitMinutes);
      // Steam-Modus: Exit per Polling. Der Timer beendet sich selbst,
      // sobald der Eintrag weg oder abgebrochen ist. unref() haelt das
      // Beenden der App nicht auf.
      if (steamModus) {
        const sp = setInterval(() => {
          const l = launches.get(accountId);
          if (!l || l.gw2 !== gw2 || l.cancelled) { clearInterval(sp); return; }
          // lebt() fragt nur den Prozessstatus ab - kein tasklist-Start.
          if (!gw2proc.lebt(gw2.pid)) {
            clearInterval(sp);
            beendeSitzung(0, null).catch(() => {});
          }
        }, 5000);
        if (typeof sp.unref === 'function') sp.unref();
        launch.steamTimer = sp;
      }
      // Admin-Status im Hintergrund (blockiert den Start nicht).
      gw2proc.istProzessAdmin(gw2.pid).then(admin => {
        const l = launches.get(accountId);
        if (!l || l.gw2 !== gw2) return;
        l.admin = !!admin;
        statusToRenderer(accountId, 'running', { pid: gw2.pid, laufzeitSeit: l.startedAt, admin: !!admin });
      }).catch(() => {});
      setupGameWindow(cfg, acc, gw2.pid).then(r => {
        const l = launches.get(accountId);
        if (l) l.win = r;
      }).catch(() => {});

      if (cfg.launchBlish && cfg.blishExe && fs.existsSync(cfg.blishExe)) {
        const blishTimer = blishStart.planeBlishStart({
          delayMs: cfg.blishDelayMs,
          blishExe: cfg.blishExe,
          gw2Pid: gw2.pid,
          holeLaunch: () => launches.get(accountId),
          istProzessAdmin: (pid) => gw2proc.istProzessAdmin(pid),
          sichereProfil: sichereBlishProfil,
          meldungProfil: () => logToRenderer(accountId, tMain('blish.profileBackedUp')),
          meldungAdmin: () => logToRenderer(accountId, tMain('blish.adminStart')),
          meldungFehler: (e) => logToRenderer(accountId, tMain('blish.startFailed') + (e && e.message ? e.message : e)),
          meldungGestartet: (pid) => logToRenderer(accountId, tMain('blish.started').replace('{pid}', pid)),
        });
        // Timer merken, damit er beim Stoppen abgebrochen wird.
        try {
          const l = launches.get(accountId);
          if (l) l.blishTimer = blishTimer;
        }  catch (e) { log.trotz(e, 'launch.blish'); }
      } else if (cfg.launchBlish && cfg.blishExe && !fs.existsSync(cfg.blishExe)) {
        logToRenderer(accountId, tMain('blish.pathInvalid'));
      }
      // Anmelde-Klick im Profilpfad.
      //
      // Die Meldungen dazu stehen weiter oben bei "Strategie" - dort
      // wurde auch entschieden, ob -autologin gesetzt wird. Hier wird
      // nur der Klick terminiert.
      // Wichtig: ein Konto kann eine eigene Verzoegerung haben.
      //
      // Manche Konten brauchen laenger bis zum Login-Bildschirm. Der
      // globale Wert gilt, wenn das Konto keinen eigenen hat.
      const kontoDelay = (acc && acc.credDelayMs !== undefined && acc.credDelayMs !== null && acc.credDelayMs !== '')
        ? Number(acc.credDelayMs) : 0;
      const loginDelay = Math.max(5000, kontoDelay || Number(cfg.credentialLoginDelayMs) || 0);
      // Wichtig: Bei Steam/Epic wird der Anmelde-Knopf NICHT angeklickt.
      // Dort meldet sich Steam/Epic an - das Tool klickt nicht.
      if (!istSteamOderEpic && klickStattAutologin) {
        zustand.schedulePlayKey(accountId, cfg, gw2.pid, {
          action: 'click',
          kind: 'login',
          delayMs: loginDelay,
          tries: 3,
          gapMs: 8000,
          perTryWaitSec: 25
        });
      }
      zustand.logAutoStartHint(accountId);
      // Eine Sitzung beenden - fuer den echten Exit UND das Steam-Polling.
      // Hieran haengt das Sichern des Profils.
      let sitzungBeendet = false;
      async function beendeSitzung(code, signal) {
        if (sitzungBeendet) return;
        sitzungBeendet = true;
        // Blish HUD mit beenden - es haelt sich sonst an das beendete GW2
        // und laeuft als Waisenprozess weiter. Der Eintrag wird hier
        // geholt, "l" wird weiter unten deklariert.
        try {
          const eintrag = launches.get(accountId);
          if (eintrag && eintrag.blish) beendeBlishHUD(eintrag.blish);
        }  catch (e) { /* der Prozess kann schon weg sein */ }
        gw2proc.abmelde(gw2.pid);
        // Eintrag aus der Liste, sonst aus dem closure. Er bleibt bis
        // nach dem Sichern stehen - der Konto-Wechsel wartet darauf.
        const eintragJetzt = launches.get(accountId);
        const l = (eintragJetzt && eintragJetzt.gw2 === gw2) ? eintragJetzt : launch;
        // Der Exit-Code wird festgehalten - der Health-Check braucht ihn,
        // um einen Absturz (Code ungleich 0) zu erkennen.
        if (l) l.exitCode = code;
        // Bei Steam: endet GW2 kurz nach dem Start, ist meist die
        // Steam-Anmeldung schuld (Fehler 9999).
        if (steamModus && l && (Date.now() - l.startedAt) < 30000) {
          logToRenderer(accountId, tMain('steam.earlyExit'));
        }
        // Wichtig: der Abbruch-Flag bleibt gesetzt. Vorher wurde er hier
        // zurueckgesetzt - dadurch lief nach dem Beenden noch der
        // wartende Login-Klick gegen ein totes Fenster (3 Versuche mit
        // je 25 s Wartezeit).
        if (l) l.cancelled = true;
        // Und die wartenden Timer werden abgebrochen.
        if (l && l.clickTimer) { try { clearTimeout(l.clickTimer); }  catch (e) { /* clearTimeout wirft nie */ } l.clickTimer = null; }
        if (l && l.blishTimer) { try { clearTimeout(l.blishTimer); }  catch (e) { /* clearTimeout wirft nie */ } l.blishTimer = null; }
        if (l && l.steamTimer) { try { clearInterval(l.steamTimer); }  catch (e) { /* clearInterval wirft nie */ } l.steamTimer = null; }
        if (cfg.saveProfileOnExit && fs.existsSync(ld)) {
          // Pfad neu bestimmen: nach einer Umbenennung zeigt der alte ins Leere.
          let ppNeu = pp;
          let accNeu = acc;
          try {
            const cfgNeu = loadConfig();
            const gefunden = (cfgNeu.accounts || []).find(a => a.id === accountId);
            if (gefunden) {
              accNeu = gefunden;
              ppNeu = profilePath(cfgNeu, gefunden);
            }
          } catch (e) { /* dann der alte Pfad */ }
          // GW2 gibt die Datei erst kurz nach dem Beenden frei - mehrfach versuchen.
          const r = await zustand.speichereProfil(accountId, ld, ppNeu, cfg, accNeu, 'Beenden');
          if (!r.ok && !r.kontofrei) {
            logToRenderer(accountId, tMain('profile.saveFailed').replace('{error}', r.error || '') + ' '
              + tMain('profile.oldProfileUsed'));
          }
        }
        // Der Eintrag wird erst jetzt geloescht - nach dem Sichern des
        // Profils. Beim Konto-Wechsel wird darauf gewartet: solange der
        // Eintrag da ist, kann das Profil noch in Arbeit sein.
        //
        // Nur wenn er noch zu dieser Sitzung gehoert: laeuft inzwischen
        // eine neue Sitzung, gehoert der Eintrag in der Liste zu ihr und
        // darf nicht geloescht werden.
        if (launches.get(accountId) === l) launches.delete(accountId);
        // Beim Beenden ueber die Oberflaeche wird die Spielzeit schon
        // dort gebucht - sonst waere sie doppelt gezaehlt.
        if (!l || !l.playtimeGezaehlt) zustand.recordPlaytime(accountId, l && l.startedAt);
        const rep = zustand.finishSession(accountId, l && l.crashSnap, {
          code,
          signal,
          pid: gw2.pid,
          // Wichtig: ob der Nutzer das Konto selbst gestoppt hat. Das
          // wird in finishSession gebraucht (sonst ist ein selbst
          // beendetes GW2 ein "Anmeldefehler").
          cancelled: !!(l && l.cancelled),
        });
        if (!rep.crashed && !rep.earlyExit) {
          statusToRenderer(accountId, 'stopped', { code });
          logToRenderer(accountId, tMain('gw2.stopped').replace('{code}', code));
        } else if (rep.crashed && rep.earlyExit) {
          logToRenderer(accountId, tMain('gw2.stopped').replace('{code}', code));
        }
      }

      gw2.on('exit', (code, signal) => { beendeSitzung(code, signal).catch(() => {}); });

      gw2.on('error', (err) => {
        const l2 = launches.get(accountId);
        launches.delete(accountId);
        zustand.recordPlaytime(accountId, l2 && l2.startedAt);
        statusToRenderer(accountId, 'error', { error: err.message });
        logToRenderer(accountId, tMain('msg.errorPrefix') + err.message);
      });

      return { ok: true, pid: gw2.pid };
    }

    ipcMain.handle('launch:start', async (_, accountId) => { try { if (zustand.neustartPlaner) zustand.neustartPlaner.zuruecksetzen(accountId); } catch (e) { /* egal */ } return starteKonto(accountId); });

  // In den Zustand legen, damit die anderen Module sie nutzen
  // koennen. Wichtig: der Konto-Wechsel braucht den Startweg ohne
  // Sperre (er laeuft schon innerhalb der Sperre).
  zustand.startModus = startModus;
  zustand.mitStartSperre = mitStartSperre;
  zustand.starteKonto = starteKonto;
  zustand.starteKontoOhneSperre = starteKontoOhneSperre;
  // Wichtig: Der Startweg wird auch unter "startKonto" abgelegt.
  // Der Login-Retry (login.js) und der Konto-Wechsel (wechsel.js)
  // benutzen diesen Namen.
  zustand.startKonto = starteKonto;

  return { startModus, mitStartSperre, starteKonto, starteKontoOhneSperre };

}

module.exports = { registriere };
