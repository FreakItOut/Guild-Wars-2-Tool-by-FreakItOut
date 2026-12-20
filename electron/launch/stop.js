// ============================================================
// GW2 beenden
// ============================================================
// Das Beenden war der groesste Teil von registerLaunch. Jetzt steht
// es hier - mit allem, was damit zu tun hat:
//
//   - GW2 sanft beenden (WM_CLOSE statt kill)
//   - eine beendete Sitzung auswerten (Absturz, Spielzeit, Retry)
//
// Wichtig: Die Abhaengigkeiten kommen ueber den Zustand. Dadurch
// sind die anderen Module (start, wechsel) nicht von diesem
// Modul abhaengig - sie rufen ueber den Zustand auf.
const gw2log = require('../gw2log');
const { loadConfig, saveConfig } = require('../config');
const { tMain } = require('../i18n');
const log = require('../logging');
const { hinweisText } = require('../neustart');

/**
 * Die Stopp-Funktionen registrieren.
 *
 * @param {object} zustand der gemeinsame Zustand (siehe zustand.js)
 * @returns {object} die Funktionen fuer die anderen Module
 */
function registriere(zustand) {
  const ctx = zustand.ctx;
  const { statusToRenderer, logToRenderer, processAlive, nowIso, benachrichtigeAbsturz } = ctx;

  // GW2 sanft beenden.
  //
  // Wichtig: auf Windows ist kill() ein sofortiges TerminateProcess.
  // GW2 bekommt dann keine Chance, seine Local.dat fertig zu schreiben
  // - das Profil kann abgeschnitten sein, und im schlimmsten Fall ist
  // das Konto danach nicht mehr anmeldebar.
  //
  // Fuer Blish wird das schon richtig gemacht: taskkill OHNE /F
  // schickt WM_CLOSE (wie ein Klick auf das Schliessen-Fenster).
  // Genau so wird es jetzt auch mit GW2 gemacht.
  //
  // Haengt GW2 (es fragt z.B. "Wirklich beenden?"), wird nach 10
  // Sekunden hart gekillt - sonst haengt das Beenden.
  function stoppeGw2Sanft(pid) {
    const n = Number(pid) || 0;
    if (!n) return;
    // 1) Sanft: WM_CLOSE an das Fenster schicken.
    try {
      require('child_process').execFile('taskkill',
        ['/PID', String(n)],
        { windowsHide: true, timeout: 5000 }, () => { /* egal */ });
    } catch (e) { /* der harte Weg unten greift */ }
    // 2) Notverschluss: haengt GW2, wird es hart gekillt.
    const timer = setTimeout(() => {
      try {
        if (processAlive(n).alive) process.kill(n);
      } catch (e) { /* laeuft schon nicht mehr */ }
    }, 10000);
    if (timer.unref) timer.unref();
  }

  // Beenden einer Sitzung auswerten.
  //
  // Absturz? Sauber beendet? Early-Exit? Schreibt die Session-
  // Zusammenfassung ins Konto und meldet sich im Log.
  function finishSession(accountId, snap, exitInfo, charName) {
    // Ein evtl. gesetztes Sitzungslimit aufraeumen.
    try {
      const l = ctx.launches && ctx.launches.get(accountId);
      if (l && l.limitTimer) clearTimeout(l.limitTimer);
    } catch (e) { /* egal */ }
    const rep = gw2log.analyze(snap, exitInfo);
    let cfg, acc;
    try {
      cfg = loadConfig();
      acc = (cfg.accounts || []).find(a => a.id === accountId);
    } catch (e) { return rep; }

    if (acc) {
      acc.lastPid = 0;
      acc.lastSession = {
        endedAt: nowIso(),
        // Abgerundet und ehrlich 0 bei sehr kurzen Sitzungen. Vorher stand
        // hier durch Math.max(1, ...) immer mindestens "1", auch wenn GW2 nach
        // 20 Sekunden wieder beendet wurde - das sah wie gespielte Zeit aus.
        minutes: Math.floor(rep.elapsedMs / 60000),
        // Der Charakter kommt aus dem Konto, wenn er dort hinterlegt ist.
        // Vorher stand hier immer eine leere Zeichenkette.
        character: charName || acc.character || '',
        crashed: rep.crashed,
        exception: rep.exception || '',
        exitCode: rep.code
      };
      // Wichtig: die Historie der Sitzungen.
      //
      // Vorher gab es nur die letzte Sitzung. Wie oft und wie lange
      // gespielt wurde, war danach nicht mehr sichtbar - und genau
      // das ist die Frage, die man sich bei einem Konto stellt,
      // das "nur" 20 Minuten Spielzeit hat.
      if (!Array.isArray(acc.sessions)) acc.sessions = [];
      acc.sessions.push({
        endedAt: acc.lastSession.endedAt,
        minutes: acc.lastSession.minutes,
        character: acc.lastSession.character,
        crashed: acc.lastSession.crashed,
      });
      // Und nur die letzten zehn behalten.
      if (acc.sessions.length > 10) acc.sessions = acc.sessions.slice(-10);
      // Wichtig: der Zaehler der Anmeldeversuche wird erst hier
      // zurueckgesetzt - wenn die Sitzung wirklich lief. Vorher wurde
      // er schon beim Klick zurueckgesetzt; damit kam der
      // automatische Retry nie zum Zug, obwohl die Anmeldung
      // fehlgeschlagen war.
      if (!rep.earlyExit && acc.loginRetries) {
        acc.loginRetries = 0;
      }
      // Und der Zaehler der fehlgeschlagenen Klicks. Eine Sitzung,
      // die wirklich lief, beweist, dass die Position stimmt.
      if (!rep.earlyExit) {
        acc.loginClickFailures = 0;
        cfg.loginNeedsCalibration = false;
      }
      saveConfig(cfg);
    }

    if (rep.crashed) {
      const c = rep.crashes[rep.crashes.length - 1];
      // Automatischer Neustart nach Absturz - nur wenn gewuenscht und
      // nicht vom Nutzer gestoppt/gewechselt/beendet.
      let hinweisNeustart = '';
      if (rep.elapsedMs >= 60000 && zustand.neustartPlaner) {
        // Laenger gelaufene Sitzung: als erfolgreichen Start werten und
        // die Versuchsreihe zuruecksetzen (kein Endlos-Crashloop).
        try { zustand.neustartPlaner.zuruecksetzen(accountId); } catch (e) { /* egal */ }
      }
      if (!exitInfo.cancelled && cfg && cfg.crashRestart === true) {
        try {
          if (require('../vault').istGesperrt()) {
            logToRenderer(accountId, 'Automatischer Neustart uebersprungen: gesperrt.');
          } else if (zustand.neustartPlaner) {
            const plan = zustand.neustartPlaner.plane(accountId);
            if (plan) {
              hinweisNeustart = hinweisText(plan.versuch, plan.warteMs);
              logToRenderer(accountId, hinweisNeustart);
              log.logHinweis('launch.neustart', 'Neustart geplant: ' + accountId
                + ' Versuch ' + plan.versuch + '/' + plan.max + ' in ' + Math.round(plan.warteMs / 1000) + ' s');
            } else {
              log.logHinweis('launch.neustart', 'Kein weiterer Neustartversuch fuer ' + accountId);
              logToRenderer(accountId, 'Kein weiterer Neustartversuch.');
            }
          }
        } catch (e) { log.trotz(e, 'launch.neustart'); }
      }
      logToRenderer(accountId, tMain('crash.header')
        .replace('{error}', rep.exception || tMain('err.unknown'))
        .replace('{when}', c.when || tMain('crash.whenUnknown')));
      if (!exitInfo.cancelled && cfg && cfg.crashRestart !== true && zustand.neustartPlaner) {
        try { zustand.neustartPlaner.zuruecksetzen(accountId); } catch (e) { /* egal */ }
      }
      // Wichtig: der Nutzer wird benachrichtigt.
      //
      // Vorher stand der Absturz nur im Protokoll. Wer gerade
      // spielt, oeffnet das Protokoll nicht - der Absturz fiel
      // dann erst beim naechsten Start auf.
      try { if (benachrichtigeAbsturz) benachrichtigeAbsturz(accountId, rep.exception || '', hinweisNeustart); } catch (e) { /* die Meldung ist nicht wichtig */ }
      if (rep.crashUptimeMin) logToRenderer(accountId, tMain('crash.uptime').replace('{min}', rep.crashUptimeMin));
      statusToRenderer(accountId, 'crashed', { exception: rep.exception, when: rep.crashWhen, neustart: hinweisNeustart });
    } else if (!rep.earlyExit && zustand.neustartPlaner) {
      // Sauber beendete/lange gelaufene Sitzung: Versuche zuruecksetzen.
      try { zustand.neustartPlaner.zuruecksetzen(accountId); } catch (e) { /* egal */ }
    } else if (rep.earlyExit && !exitInfo.cancelled) {
      // Wichtig: wenn der Nutzer das Konto selbst gestoppt hat, ist
      // das kein Anmeldefehler. Sonst bekam die Kartenkarte den roten
      // Status "Anmeldefehler" - und mit Auto-Retry startete das Tool
      // GW2 von selbst neu, obwohl der Nutzer es gerade beendet
      // hatte.
      //
      // Wichtig: "cancelled" kommt aus dem exit-Handler. Hier gab es
      // frueher ein "l && l.cancelled" - aber in dieser Funktion gibt
      // es keine Variable "l" (nur rep, cfg und acc). Das war ein
      // ReferenceError: der Hauptprozess starb bei jedem fruehen
      // Abbruch (also bei jedem Anmeldefehler) und das Local.dat der
      // Sitzung wurde nicht als Profil gesichert.
      logToRenderer(accountId, tMain('crash.earlyExit').replace('{code}', rep.code));
      statusToRenderer(accountId, 'loginfailed', { code: rep.code });
      // Einmalig erneut versuchen, wenn gewuenscht
      if (cfg.autoRetryLogin) {
        const tries = (acc && Number(acc.loginRetries) || 0);
        if (tries < 1) {
          if (acc) { acc.loginRetries = tries + 1; saveConfig(cfg); }
          logToRenderer(accountId, tMain('retry.inSeconds') + ' ' + 10 + ' s');
          // Der Timer wird gemerkt - so kann er abgebrochen werden.
          // Vorher startete GW2 10 Sekunden spaeter auch dann wieder,
          // wenn der Nutzer es in der Zwischenzeit gestoppt hatte.
          const timer = setTimeout(() => {
            zustand.retryTimer.delete(accountId);
            // Der Retry startet das Konto neu. Wichtig: der Pfad
            // kommt aus dem Zustand - so muss dieses Modul das
            // Startmodul nicht kennen.
            if (zustand.startKonto) {
              zustand.startKonto(accountId).catch(e => {
                logToRenderer(accountId, tMain('retry.failed') + e.message);
              });
            }
          }, 10000);
          if (timer.unref) timer.unref();
          zustand.retryTimer.set(accountId, timer);
        } else {
          if (acc && acc.loginRetries) { acc.loginRetries = 0; saveConfig(cfg); }
          logToRenderer(accountId, tMain('retry.giveUp'));
        }
      }
    }
    return rep;
  }

  // In den Zustand legen, damit die anderen Module sie nutzen koennen.
  zustand.stoppeGw2Sanft = stoppeGw2Sanft;
  zustand.finishSession = finishSession;

  return { stoppeGw2Sanft, finishSession };
}

module.exports = { registriere };
