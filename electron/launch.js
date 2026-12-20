// ============================================================
// GW2 starten und beenden
// ============================================================
// Hier steht alles, was mit dem Starten und Beenden einer
// GW2-Instanz zu tun hat.
//
// Die Fachlogik liegt in den Modulen unter electron/launch/:
//   - stop.js        GW2 beenden, eine Sitzung auswerten
//   - spielzeit.js   die Spielzeit buchen
//   - login.js       der Klick auf den Anmelde-Knopf
//   - profil.js      das Local.dat als Profil sichern
//   - start.js       GW2 starten
//   - wechsel.js     den Konto-Wechsel und das Einrichten
//
// Wichtig: Vorher stand alles in EINER Funktion (1.274 Zeilen).
// Das war der groesste Einzelpunkt im Projekt - und die Datei mit
// den 30 verschluckten Fehlern. Ein Fehler darin fiel erst zur
// Laufzeit auf.
//
// Hier steht nur noch die Verdrahtung: die Module werden
// registriert, ihre Funktionen kommen in den Zustand, und die
// IPC-Handler werden angelegt.
const { ipcMain } = require('electron');

const gw2proc = require('./processes');
const { loadConfig, saveConfig } = require('./config');
const { tMain } = require('./i18n');
const log = require('./logging');

const { erzeugeZustand, alleRetriesAbbrechen } = require('./launch/zustand');
const { erstelleNeustartPlaner, hinweisText } = require('./neustart');
const stopModul = require('./launch/stop');
const spielzeitModul = require('./launch/spielzeit');
const loginModul = require('./launch/login');
const profilModul = require('./launch/profil');
const startModul = require('./launch/start');
const wechselModul = require('./launch/wechsel');

// Wartet, bis ein Prozess beendet ist.
//
// Wird beim Konto-Wechsel gebraucht: solange GW2 laeuft, ist die
// Local.dat gesperrt - das andere Konto kann erst danach starten.
//
// "lebt" ist eine Funktion, die true liefert, wenn der Prozess noch
// laeuft. Sie wird uebergeben, damit die Wartezeit unabhaengig vom
// Electron-Aufruf geprueft werden kann.
async function warteAufEnde(pid, lebt, maxMs = 30000) {
  const schritte = Math.max(1, Math.ceil(maxMs / 500));
  for (let i = 0; i < schritte; i++) {
    if (!lebt(pid)) return true;
    await new Promise(r => setTimeout(r, 500));
  }
  return !lebt(pid);
}

// Registriert alle Handler fuer das Starten und Beenden von GW2.
// ctx liefert die Hilfsfunktionen aus dem Hauptprozess.
function registerLaunch(ctx) {
  const {
    launches,
    statusToRenderer, logToRenderer,
    processAlive, getLaunchPid,
    setupGameWindow, beendeBlishHUD,
    nowIso,
    benachrichtigeAbsturz,
  } = ctx;

  // Der gemeinsame Zustand. Er haelt das, was mehrere Module
  // brauchen (die Retry-Timer, den Startweg).
  const zustand = erzeugeZustand(ctx);

  // Automatischer Neustart nach Abstuerzen (Backoff/Planer).
  function starteNachAbsturz(accountId, versuch) {
    try {
      if (require('./vault').istGesperrt()) {
        logToRenderer(accountId, 'Automatischer Neustart uebersprungen: gesperrt.');
        return;
      }
      if (!zustand.startKonto) return;
      let lauf;
      try { lauf = zustand.startKonto(accountId); } catch (e) { lauf = Promise.reject(e); }
      Promise.resolve(lauf).catch((e) => {
        try { logToRenderer(accountId, 'Automatischer Neustart fehlgeschlagen: ' + ((e && e.message) || e)); } catch (e2) { /* egal */ }
        try {
          const cfg = loadConfig();
          if (cfg && cfg.crashRestart === true) {
            const naechster = zustand.neustartPlaner.plane(accountId);
            if (naechster) {
              logToRenderer(accountId, hinweisText(naechster.versuch, naechster.warteMs));
              log.logHinweis('launch.neustart', 'Neustart geplant: ' + accountId + ' Versuch ' + naechster.versuch);
            } else {
              log.logHinweis('launch.neustart', 'Kein weiterer Neustartversuch fuer ' + accountId);
              logToRenderer(accountId, 'Kein weiterer Neustartversuch.');
            }
          }
        } catch (e3) { log.trotz(e3, 'launch.neustart'); }
      });
    } catch (e) { log.trotz(e, 'launch.neustart'); }
  }

  zustand.neustartPlaner = erstelleNeustartPlaner({
    onNeustart: (accountId, versuch) => starteNachAbsturz(accountId, versuch),
  });

  // Die Module registrieren. Jedes legt seine Funktionen in den
  // Zustand - so kennen sie sich gegenseitig, ohne sich zu
  // importieren.
  //
  // Wichtig: Die Reihenfolge ist egal - die Module benutzen den
  // Zustand erst, wenn eine Funktion aufgerufen wird.
  stopModul.registriere(zustand);
  spielzeitModul.registriere(zustand);
  loginModul.registriere(zustand);
  profilModul.registriere(zustand);
  startModul.registriere(zustand);
  wechselModul.registriere(zustand);

  // Kurzformen fuer die Handler unten.
  const stoppeGw2Sanft = zustand.stoppeGw2Sanft;
  const recordPlaytime = zustand.recordPlaytime;
  const finishSession = zustand.finishSession;
  const launchRetry = zustand.launchRetry;
  const startKonto = zustand.startKonto;

  // Das Warten auf das Prozessende braucht der Konto-Wechsel. Es
  // wird hier in den Zustand gelegt, weil es nicht zum Wechsel-
  // Modul gehoert (es war schon vorher ein eigener Helfer).
  zustand.warteAufEnde = warteAufEnde;

  // ---------------------------------------------------------------
  // GW2 beenden
  // ---------------------------------------------------------------
  ipcMain.handle('launch:stop', async (_, accountId) => {
    // Ein laufender Login-Retry wird abgebrochen. Sonst startet GW2
    // 10 Sekunden spaeter von selbst wieder - obwohl der Nutzer es
    // gerade gestoppt hat.
    try {
      const timer = zustand.retryTimer.get(accountId);
      if (timer) { clearTimeout(timer); zustand.retryTimer.delete(accountId); }
      if (zustand.neustartPlaner) zustand.neustartPlaner.abbrechen(accountId);
    } catch (e) { /* clearTimeout wirft nie */ }
    const l = launches.get(accountId);
    if (!l) {
      // Die App-laeuft-Sitzung ist weg, aber der Prozess lebt noch ->
      // trotzdem beenden.
      //
      // Wichtig: vorher wird geprueft, ob die PID wirklich zu GW2
      // gehoert. Eine alte PID aus der Config kann inzwischen zu einem
      // Browser oder Editor gehoeren - der wuerde hier abgeschossen.
      const pid = getLaunchPid(accountId);
      if (!pid) return { ok: false };
      if (!await gw2proc.istGw2Pid(pid)) {
        // Kein GW2 - dann wird nichts beendet. Der Eintrag in der
        // Config wird trotzdem auf 0 gesetzt, damit die alte PID
        // nicht weiter im Weg steht.
        try {
          const cfg = loadConfig();
          const acc = (cfg.accounts || []).find(a => a.id === accountId);
          if (acc) { acc.lastPid = 0; saveConfig(cfg); }
        } catch (e) { log.trotz(e, 'launch.zustand'); }
        statusToRenderer(accountId, 'stopped', {});
        return { ok: false };
      }
      // Auch hier sanft beenden - sonst kann die Local.dat
      // abgeschnitten werden (siehe stoppeGw2Sanft).
      stoppeGw2Sanft(pid);
      try {
        const cfg = loadConfig();
        const acc = (cfg.accounts || []).find(a => a.id === accountId);
        if (acc) { acc.lastPid = 0; saveConfig(cfg); }
      } catch (e) { log.trotz(e, 'launch.zustand'); }
      statusToRenderer(accountId, 'stopped', {});
      return { ok: true };
    }
    l.cancelled = true;
    // Die wartenden Timer abbrechen - sonst laeuft nach dem Stoppen
    // noch ein Login-Versuch gegen das tote Fenster.
    if (l.clickTimer) { try { clearTimeout(l.clickTimer); } catch (e) { /* clearTimeout wirft nie */ } l.clickTimer = null; }
    if (l.blishTimer) { try { clearTimeout(l.blishTimer); } catch (e) { /* clearTimeout wirft nie */ } l.blishTimer = null; }
    // Wichtig: sanft beenden (WM_CLOSE). kill() waere ein sofortiges
    // TerminateProcess - GW2 koennte seine Local.dat nicht fertig
    // schreiben, und das Profil des Kontos waere abgeschnitten.
    stoppeGw2Sanft(l.gw2 && l.gw2.pid);
    if (l.blish) beendeBlishHUD(l.blish);
    // Der Eintrag bleibt bis zum Beenden-Weg in der Liste. Wuerde er
    // hier geloescht, faende der Beenden-Handler nichts mehr - und
    // ohne Momentaufnahme wuerde die ganze Logdatei ausgewertet: jeder
    // alte Absturz wuerde als neuer gemeldet und die Konto-Karte
    // zeigte faelschlich einen Absturz.
    l.playtimeGezaehlt = true;
    recordPlaytime(accountId, l.startedAt);
    try {
      const cfg = loadConfig();
      const acc = (cfg.accounts || []).find(a => a.id === accountId);
      if (acc) { acc.lastPid = 0; saveConfig(cfg); }
    } catch (e) { log.trotz(e, 'launch.zustand'); }
    statusToRenderer(accountId, 'stopped', {});
    return { ok: true };
  });

  // ---------------------------------------------------------------
  // Welche Konten laufen gerade ausserhalb dieser App-Sitzung?
  // ---------------------------------------------------------------
  ipcMain.handle('launch:states', async () => {
    let cfg = { accounts: [] };
    try { cfg = loadConfig(); } catch (e) { log.trotz(e, 'launch.zustand'); }
    const out = {};
    // Die Liste der GW2-Prozesse wird einmal geholt - fuer jedes Konto
    // einzeln nachzufragen wuerde jedes Mal tasklist starten.
    const status = await gw2proc.gw2Status();
    for (const acc of cfg.accounts || []) {
      const live = launches.has(acc.id);
      let pid = 0;
      if (live) {
        pid = (launches.get(acc.id).gw2 || {}).pid || 0;
      } else {
        // Nur zaehlen, wenn die PID wirklich zu GW2 gehoert. Eine alte
        // PID aus der Config kann zu einem fremden Programm gehoeren.
        const alt = Number(acc.lastPid) || 0;
        if (alt && !status.fehler && status.pids.indexOf(alt) >= 0) pid = alt;
      }
      out[acc.id] = { running: !!pid, pid: pid, managed: live };
    }
    return out;
  });

  return {
    finishSession,
    recordPlaytime,
    launchRetry,
    startKonto,
    // Der Zustand selbst. Wird fuer die Tests gebraucht (und fuer
    // das Abbrechen der Retrys beim Beenden der App).
    zustand: zustand,
    // Zum Abbrechen der Retrys/Neustarts beim Beenden der App.
    alleRetriesAbbrechen: () => {
      alleRetriesAbbrechen(zustand);
      try { if (zustand.neustartPlaner) zustand.neustartPlaner.beenden(); } catch (e) { /* egal */ }
    },
  };
}

module.exports = { registerLaunch, warteAufEnde };
