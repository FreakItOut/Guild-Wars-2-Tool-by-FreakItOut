// ============================================================
// Anmeldung: der Klick auf den Anmelde-Knopf
// ============================================================
// Hier passiert der Klick auf den Anmelde-Knopf von GW2. Das ist
// der heikelste Teil des Starts - ein Klick zur falschen Zeit
// trifft ins Leere.
//
// Wichtig: Die Funktionen bekommen den Zustand. Dadurch kennt
// dieses Modul weder das Start- noch das Stopp-Modul.
const gw2auto = require('../gw2auto');
const { loadConfig, saveConfig, speichereKonto, dataDirPath } = require('../config');
const { tMain } = require('../i18n');
const log = require('../logging');
const loginBild = require('../login-bild');

// Neue Login-Erkennung per Bildvergleich. Als eigene Funktion
// exportiert, damit sie ohne Electron (mit injiziertem Screenshot/
// Template) getestet werden kann.
async function ermittleLoginPosition(optionen) {
  return await loginBild.ermittlePosition(optionen || {});
}

/**
 * Die Login-Funktionen registrieren.
 *
 * @param {object} zustand der gemeinsame Zustand (siehe zustand.js)
 * @returns {object} die Funktionen fuer die anderen Module
 */
function registriere(zustand) {
  const ctx = zustand.ctx;
  const { launches, statusToRenderer, logToRenderer, processAlive, getLaunchPid, nowIso } = ctx;

  // Start eines Kontos erneut anstossen (fuer den Login-Retry).
  //
  // Wichtig: Der Fehler wird NICHT geschluckt: sonst wuerde der Aufrufer
  // (und damit die Meldung "Wiederholung fehlgeschlagen") nie
  // erfahren, dass der Start nicht geklappt hat.
  async function launchRetry(accountId) {
    const cfg = loadConfig();
    const acc = (cfg.accounts || []).find(a => a.id === accountId);
    if (!acc) throw new Error(tMain('err.accountNotFound'));
    if (processAlive(getLaunchPid(accountId)).alive) return { ok: true, skipped: true };
    // Der Startweg kommt aus dem Zustand - so muss dieses Modul das
    // Startmodul nicht kennen.
    if (!zustand.startKonto) throw new Error(tMain('err.gw2StartFailed'));
    return await zustand.startKonto(accountId);
  }

  // Hinweis auf die automatische Startoption von GW2.
  //
  // GW2 kann den Start selbst uebernehmen: auf dem Hauptmenue gibt es
  // die Option "AUTOMATISCH STARTEN". Die arbeitet intern, kennt die
  // richtige Stelle und ist damit verlaesslicher als jeder Bildschirm-
  // klick von aussen. Deshalb wird darauf hingewiesen.
  function logAutoStartHint(accountId) {
    logToRenderer(accountId,
      tMain('hint.autoStart')
      + '(Häkchen neben „SPIELBEREIT"). Dann startet GW2 nach der Anmeldung von selbst.');
  }

  // Den Anmelde-Klick planen.
  //
  // Wichtig: Hier wird NICHT mehr auf ein laufendes Update gewartet.
  //
  // Grund: Ein GW2-Update laeuft immer VOR dem Start, nicht waehrend des
  // Spiels. Nach dem Spawn schreibt GW2 aber kurzzeitig ganz normale Dateien
  // in den Installationsordner - das sah die Update-Erkennung als Update und
  // wartete darauf bis zu 90s (im Protokoll 14x "Update laeuft"). Dadurch
  // lief der Anmelde-Klick am Anmeldebildschirm vorbei, der nie mehr da war.
  //
  // Die Pruefung ist damit entfernt: sie blockierte jeden Start und hat
  // nie etwas gewartet, was tatsaechlich ein Update gewesen waere.
  function schedulePlayKey(accountId, cfg, pid, opts) {
    opts = opts || {};
    // Wichtig: doPlayKey ist die eigene Funktion - sie wird direkt
    // aufgerufen, nicht ueber den Zustand.
    doPlayKey(accountId, pid, opts);
  }

  // Den Anmelde-Knopf wirklich anklicken.
  function doPlayKey(accountId, pid, opts) {
    opts = opts || {};
    const pidNum = Number(pid) || 0;
    if (!pidNum) return;
    const delay = Math.max(0, Number(opts.delayMs) || 0);
    const timer = setTimeout(async () => {
      const l = launches.get(accountId);
      if (!l || l.cancelled) return;
      const cfgNow = loadConfig();
      // Nur noch der Anmelde-Knopf wird angeklickt. Der Spieleknopf wurde
      // entfernt - GW2 erledigt das ueber seine Option "AUTOMATISCH STARTEN".
      const kind = 'login';
      let fx = cfgNow.loginClickFX;
      let fy = cfgNow.loginClickFY;
      try {
        const accNow = (cfgNow.accounts || []).find(a => a && a.id === accountId);
        const pos = await ermittleLoginPosition({
          accountId,
          pid: pidNum,
          cfg: cfgNow,
          dataDir: dataDirPath(),
          titelListe: loginBild.titelListeFuer(accNow && accNow.name),
          holeScreenshot: opts.holeScreenshot,
          ladeTemplate: opts.ladeTemplate,
          schwelle: opts.schwelle,
          desktopCapturer: opts.desktopCapturer,
          thumbnailSize: opts.thumbnailSize,
          drosselMs: opts.drosselMs,
          timeoutMs: opts.timeoutMs,
          fensterBounds: opts.fensterBounds,
        });
        if (pos && pos.gefunden) {
          fx = pos.fx;
          fy = pos.fy;
          logToRenderer(accountId, 'Bildvergleich: Treffer score=' + Number(pos.score || 0).toFixed(3));
        } else {
          const hinweis = (pos && pos.hinweis) ? pos.hinweis : 'kein Treffer';
          logToRenderer(accountId, 'Bildvergleich: ' + hinweis + ' (score=' + Number((pos && pos.score) || 0).toFixed(3) + ') - Fallback auf Kalibrierung.');
        }
      } catch (e) {
        logToRenderer(accountId, 'Bildvergleich: Fehler - Fallback auf Kalibrierung.');
      }
      if (!l || l.cancelled) return;
      // Zwischenstatus: GW2 laeuft, steht aber noch im Login-Bildschirm.
      // Der Klick-Versuch dauert bis zu 91 Sekunden - ohne diesen
      // Hinweis wuerde der Nutzer denken, das Spiel laeuft bereits.
      statusToRenderer(accountId, 'login', { pid: pidNum });
      gw2auto.run(pidNum, {
        action: opts.action || 'click',
        kind,
        buttonLabel: 'Anmelden',
        email: opts.email || '',
        password: opts.password || '',
        // Eingemessene Klickposition. Ohne Wert wird nicht geraten - dann
        // meldet die App das und bittet um Einmessung.
        fx,
        fy,
        tries: Math.max(1, Number(opts.tries) || (opts.action === 'creds' ? 3 : 5)),
        gapMs: Math.max(1000, Number(opts.gapMs) || 4000),
        perTryWaitSec: Math.max(3, Number(opts.perTryWaitSec) || 25),
        onStep: msg => logToRenderer(accountId, msg)
      }).then(res => {
        // Wichtig: der Status "laeuft" wird erst gesetzt, wenn der
        // Klick wirklich geklappt hat (siehe unten).
        if (res.ok) {
          try { if (zustand.neustartPlaner) zustand.neustartPlaner.zuruecksetzen(accountId); } catch (e) { /* egal */ }
          try { statusToRenderer(accountId, 'running', { pid: pidNum }); } catch (e) { /* das Fenster kann schon weg sein */ }
          // Wichtig: der Klick ist AUSGEFUEHRT - das ist nicht dasselbe
          // wie eine erfolgreiche Anmeldung. Der Klick kann den
          // Ladebildschirm getroffen haben, dann ist die Anmeldung
          // fehlgeschlagen.
          //
          // Vorher wurde der Zaehler der Versuche hier zurueckgesetzt
          // - damit kam der automatische Retry nie zum Zug, obwohl
          // die Anmeldung fehlschlug. Der Zaehler wird jetzt erst
          // zurueckgesetzt, wenn die Sitzung wirklich lief (siehe
          // finishSession).
          //
          // "Letzte Anmeldung" wird trotzdem gemerkt: der Klick ist
          // der Anmeldeversuch, und der Unterschied sind Sekunden.
          try {
            speichereKonto(accountId, { lastLogin: nowIso() });
          } catch (e) { logToRenderer(accountId, tMain('err.unknown')); }
          logToRenderer(accountId, opts.action === 'creds'
            ? tMain('loginTriggered').replace('{step}', res.step)
            : tMain('clickedAt').replace('{step}', res.step).replace('{button}', kind === 'login' ? 'ANMELDEN' : 'SPIELEN'));
          // Und der Hinweis auf die Zeichenauswahl: danach zeigt GW2
          // die Charakterauswahl. Ohne die Option "AUTOMATISCH
          // STARTEN" bleibt das Spiel dort stehen - und der Nutzer
          // weiss nicht, dass das Tool auf ihn wartet.
          logToRenderer(accountId, tMain('login.characterHint'));
        } else {
          logToRenderer(accountId, opts.action === 'creds'
            ? tMain('loginNotPossible').replace('{step}', res.step)
            : tMain('clickNotPossible').replace('{step}', res.step).replace('{button}', kind === 'login' ? 'Anmelden' : 'Spielen'));
          // Zaehlen, wie oft der Klick nicht ankam. Nach zwei
          // Fehlversuchen ist die eingemessene Position sehr
          // wahrscheinlich veraltet (GW2-Patch, andere Aufloesung).
          //
          // Wichtig: Der Zaehler steht am Konto, nicht global - sonst
          // wuerde ein kaputtes Konto alle anderen verdaechtigen.
          try {
            const cfg = loadConfig();
            const acc = cfg && (cfg.accounts || []).find(a => a && a.id === accountId);
            if (acc) {
              acc.loginClickFailures = (Number(acc.loginClickFailures) || 0) + 1;
              if (acc.loginClickFailures >= 2) cfg.loginNeedsCalibration = true;
              saveConfig(cfg);
            }
          } catch (e) { log.trotz(e, 'launch.login'); }
          logToRenderer(accountId, tMain('login.recalibrateHint'));
        }
      }).catch(e => {
        logToRenderer(accountId, tMain('autoStartFailed') + e.message);
      });
    }, delay);
    // Wichtig: der Timer wird gemerkt, damit er beim Beenden des
    // Kontos abgebrochen werden kann. Vorher lief nach dem Stoppen
    // noch ein Login-Versuch (3 Versuche mit je 25 s Wartezeit)
    // gegen ein totes GW2-Fenster - mit Fehlermeldungen im Protokoll,
    // die den Nutzer irritieren.
    try {
      const l = launches.get(accountId);
      if (l) l.clickTimer = timer;
    } catch (e) { log.trotz(e, 'launch.klick'); }
  }

  // In den Zustand legen, damit die anderen Module sie nutzen koennen.
  zustand.launchRetry = launchRetry;
  zustand.logAutoStartHint = logAutoStartHint;
  zustand.schedulePlayKey = schedulePlayKey;
  zustand.doPlayKey = doPlayKey;

  return { launchRetry, logAutoStartHint, schedulePlayKey, doPlayKey };
}

module.exports = { registriere };
module.exports.ermittleLoginPosition = ermittleLoginPosition;
module.exports.loginBildErkennen = ermittleLoginPosition;
module.exports.ermittleLoginKlick = ermittleLoginPosition;
