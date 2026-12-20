const fs = require('fs');
const path = require('path');
const { dialog } = require('electron');
const log = require('../logging');
const gw2window = require('../gw2window');
const gw2proc = require('../processes');
const { loadConfig, inQuietHours, dataDirPath } = require('../config');
const { tMain } = require('../i18n');
const vault = require('../vault');
const { redigiere } = require('../redaktion');

/**
 * Das Modul registrieren.
 *
 * @param {object} ctx die gemeinsamen Werte (siehe main.js)
 * @returns {object} die Funktionen des Moduls
 */
function registriere(ctx) {
  const launches = ctx.launches;
  const getMainWindow = ctx.mainWindow;

  // Fenster holen und in den Vordergrund stellen (Klick auf Meldung).
  function fensterHolen() {
    try {
      const w = ctx.holeFenster ? ctx.holeFenster() : (getMainWindow ? getMainWindow() : null);
      if (!w || w.isDestroyed()) return;
      if (w.isMinimized()) w.restore();
      w.show();
      w.focus();
    } catch (e) { log.trotz(e, 'main.meldungKlick'); }
  }
  // ============================================================
  const PROTOKOLL_AUFBEWAHRUNG_TAGE = 30;
  const PROTOKOLL_MAX_BYTES = 5 * 1024 * 1024;
  const PROTOKOLL_MAX_DATEIEN = 10;
  // Meldungen, Fehler und das Protokoll
  // ============================================================
  // Eine Desktop-Meldung anzeigen.
  //
  // Wichtig: der Ton richtet sich nach der Einstellung. Die Meldungen
  // im Hauptprozess waren vorher immer stumm - der Ton-Schalter wirkte
  // nur auf die Welt-Boss-Meldung.
  function zeigeDesktopMeldung(titel, text, mitTon) {
    try {
      // Ruhezeiten: keine Meldung in diesem Zeitfenster.
      try { if (inQuietHours(loadConfig())) return false; } catch (e) { /* dann melden */ }
      const { Notification } = require('electron');
      if (!Notification.isSupported()) return false;
      const meldung = new Notification({
        title: String(titel || ''),
        body: String(text || ''),
        silent: !mitTon,
        icon: path.join(__dirname, '..', '..', 'logo.png'),
      });
      meldung.on('click', () => { fensterHolen(); });
      meldung.show();
      return true;
    } catch (e) {
      return false;
    }
  }

  // Den Nutzer ueber einen Absturz benachrichtigen.
  //
  // Wichtig: der Absturz stand bisher nur im Protokoll. Wer gerade
  // spielt, bekommt die Meldung nicht mit - der Absturz fiel dann
  // erst beim naechsten Start auf.
  function benachrichtigeAbsturz(accountId, ausnahme, hinweis) {
    try {
      if (vault.istGesperrt()) {
        // Gesperrt: Meldungen mit Kontobezug werden nicht gesendet, nur protokolliert.
        log.logHinweis('main.meldung', 'Absturzmeldung unterdrueckt (gesperrt): ' + String(accountId || '-'));
        return;
      }
      const cfg = loadConfig();
      if (cfg.notifyEnabled === false) return;
      const acc = (cfg.accounts || []).find(a => a.id === accountId);
      const name = (acc && acc.name) || accountId || '';
      const titel = tMain('notify.crashed');
      let text = ausnahme ? (name + ' - ' + ausnahme) : name;
      if (hinweis) text += ' - ' + hinweis;
      zeigeDesktopMeldung(titel, text, cfg.notifySound !== false);
    } catch (e) { /* die Meldung ist nicht wichtig */ }
  }

  function isGw2Running() {
    return gw2proc.laeuft();
  }

  // PID zu einem Konto ermitteln: bevorzugt aus der laufenden Launches-Map.
  //
  // Wichtig: die zuletzt gespeicherte PID aus der Config wird nicht
  // mehr blind benutzt. Windows vergibt PIDs wieder - die alte PID
  // gehoert dann plötzlich einem Browser. Sie wird deshalb nur zum
  // Nachsehen geholt (Anzeige), nie zum Beenden.
  function getLaunchPid(accountId) {
    const l = launches.get(accountId);
    if (l && l.gw2 && l.gw2.pid) return l.gw2.pid;
    return gw2proc.gespeichertePid(accountId, loadConfig());
  }

  // Lebt der Prozess noch?
  function processAlive(pid) {
    const n = Number(pid) || 0;
    if (!n) return { alive: false, pid: 0 };
    return { alive: gw2proc.lebt(n), pid: n };
  }

  // ---------------------------------------------------------------------------
  // Local.dat-Handhabung
  //
  // Wichtig: GW2 sucht Local.dat ausschliesslich an zwei Stellen -
  //   1. %APPDATA%\Guild Wars 2\Local.dat
  //   2. %USERPROFILE%\Documents\Guild Wars 2\Local.dat  (hat Vorrang)
  // Neben der EXE wird nie gesucht. Deshalb:
  //   * profileDir  = Archiv der Konten-Profile ("Local - name.dat") -> neben der EXE
  //   * gw2LocalDir = die aktive Local.dat, die GW2 tatsaechlich liest
  // Das Tool kopiert vor dem Start das Profil in die aktive Datei und nach
  // dem Beenden zurueck ins Archiv.

  // Das GW2-Fenster wird nicht sofort gefunden - es braucht oft 20-40 s,
  // bis es steht. Ein einzelner Versuch direkt nach dem Spawn schlug deshalb
  // IMMER fehl (im Protokoll 15 von 15 Starts). Deshalb wiederholen wir,
  // bis das Fenster da ist, statt einmal zu frueh aufzugeben.
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  async function setupGameWindow(cfg, acc, pid) {
    const res = { title: '', placed: false };
    const wanted = cfg.setWindowTitle === false ? '' : `${acc.name} – Guild Wars 2`;
    const mode = cfg.windowPlacement;

    if (!wanted && (!mode || mode === 'off')) return res;

    // Auf das GW2-Fenster warten, statt einmal daneben zu tippen.
    let bereit = false;
    for (let i = 1; i <= 12; i++) {
      const ok = await gw2window.act(pid, { probe: true });
      if (ok && ok.ok) { bereit = true; break; }
      await sleep(5000);
    }

    if (wanted && bereit) {
      try {
        const r = await gw2window.act(pid, { title: wanted });
        // Wichtig: der gesetzte Titel wird UEBERPRUEFT.
        //
        // "r.ok" hiess bisher nur "ein Fenster wurde gefunden" - der
        // zurueckgelesene Titel wurde nie verglichen. Das Protokoll
        // meldete also "Fenstertitel gesetzt", auch wenn SetWindowText
        // an einem geschuetzten Fenster scheiterte. Der Nutzer
        // vertraute der Meldung und wunderte sich, dass der Alt-Tab-
        // Eintrag unveraendert blieb.
        const istGesetzt = !!(r && r.ok && r.title && String(r.title).indexOf(wanted) >= 0);
        res.title = istGesetzt ? wanted : '';
        if (istGesetzt) logToRenderer(acc.id, tMain('win.titleSet').replace('{name}', wanted));
        else if (r && r.ok) logToRenderer(acc.id, tMain('win.titleFailed'));
        else logToRenderer(acc.id, tMain('win.titleNotFound'));
        // Und: GW2 setzt seinen Titel spaeter selbst. Deshalb wird er
        // noch ein paarmal nachgesetzt - sonst tragen mehrere
        // Instanzen im Alt-Tab denselben Titel.
        if (istGesetzt) {
          setTimeout(async () => {
            try {
              const w = await gw2window.act(pid, { title: wanted });
              if (w && w.ok && w.title && String(w.title).indexOf(wanted) < 0) {
                await gw2window.act(pid, { title: wanted });
              }
            } catch (e) { /* egal */ }
          }, 8000);
        }
      }  catch (e) { log.trotz(e, 'main.fenster'); }
    } else if (wanted) {
      logToRenderer(acc.id, tMain('win.titleNotFound'));
    }

    if (mode && mode !== 'off' && bereit) {
      try {
        const r = await gw2window.place(pid, {
          monitor: Number(cfg.windowMonitor) || 0,
          mode: mode === 'max' ? 'max' : 'full',
          title: ''
        });
        res.placed = r.ok;
        if (r.ok) logToRenderer(acc.id, tMain('win.movedToMonitor').replace('{monitor}', (Number(cfg.windowMonitor) || 0) + 1));
        else logToRenderer(acc.id, tMain('win.placeFailed'));
      }  catch (e) { log.trotz(e, 'main.fenster'); }
    } else if (mode && mode !== 'off') {
      logToRenderer(acc.id, tMain('win.placeNotFound'));
    }
    return res;
  }

  function nowIso() { return new Date().toISOString(); }

  // Beendigung einer Sitzung auswerten: Absturz? Sauber beendet? Early-Exit?
  // Schreibt die Session-Zusammenfassung ins Konto und meldet sich im Log.
  function logToRenderer(accountId, msg) {
    if (getMainWindow() && !getMainWindow().isDestroyed()) {
      getMainWindow().webContents.send('launch:log', { accountId, msg, time: Date.now() });
    }
    appendLogFile(accountId, msg);
  }

  // Globale Fehler im Hauptprozess.
  //
  // Ohne diese beiden Handler beendet sich Electron bei einem
  // unbehandelten Fehler kommentarlos - der Nutzer sieht nur, dass das
  // Tool "einfach zu" ist. Jetzt landet der Fehler im Protokoll; bei
  // einem echten Absturz kommt zusaetzlich eine Meldung. Fuer
  // unhandledRejection reicht das Protokoll: eine Fehlerbox bei jedem
  // fehlgeschlagenen fetch waere laestig.
  let _globalFehlerBoxOffen = false;
  function meldeGlobalenFehler(art, fehler, mitDialog) {
    // Wichtig: "fehler" kann auch ein String sein (manche Aufrufe
    // uebergeben eine Nachricht). Deshalb wird er hier einmal
    // normalisiert - sonst knallt es beim Zugriff auf .stack.
    const roh = (fehler && typeof fehler === 'object') ? fehler : null;
    const text = (roh && roh.stack) ? roh.stack : String(fehler === undefined ? '' : fehler);
    // Wichtig: console.error kann in Electron selbst werfen (z. B.
    // wenn die Konsole nicht verfuegbar ist). Deshalb wird der
    // Aufruf abgesichert - sonst wuerde der catch-Block den echten
    // Fehler mit einem neuen ueberdecken.
    try { console.error('[Guild Wars 2 Tool by FreakItOut] ' + art + ': ' + text); } catch (e) { /* Konsole nicht verfuegbar */ }
    // Wichtig: Der volle Stack gehoert in die Fehlerdatei. Auf der
    // Konsole wird er von Electron gekappt - dort stand nur noch
    // "Cannot read properties of undefined (reading 'trim')" ohne
    // Hinweis, in welcher Datei es passiert ist.
    //
    // Wichtig: bei einem unhandledRejection kommt der Stack des
    // Renderers hier an. Deshalb wird er unveraendert
    // uebernommen - ein "new Error(text)" wuerde den Stack verlieren.
    try {
      if (roh && roh.stack) log.logFehler('main.crash', roh);
      else log.logFehler('main.crash', new Error(text));
    } catch (e) { /* egal */ }
    try {
      logToRenderer('', tMain('app.globalErrorLog')
        .replace('{art}', art)
        .replace('{text}', String(text).split('\n')[0]));
    }  catch (e) { log.trotz(e, 'main.crash'); }
    if (!mitDialog || _globalFehlerBoxOffen) return;
    _globalFehlerBoxOffen = true;
    try {
      dialog.showErrorBox(
        tMain('app.globalErrorTitle'),
        tMain('app.globalErrorText') + '\n\n' + ((fehler && fehler.message) ? fehler.message : String(fehler))
      );
    }  catch (e) { log.trotz(e, 'main.crash'); }
    setTimeout(() => { _globalFehlerBoxOffen = false; }, 5000);
  }
  process.on('uncaughtException', (err) => meldeGlobalenFehler('uncaughtException', err, true));
  process.on('unhandledRejection', (err) => meldeGlobalenFehler('unhandledRejection', err, false));

  // Das Protokoll geht in die Oberflaeche UND in eine Datei neben die EXE.
  // Ohne Datei muessen Meldungen aus dem Fenster abgetippt werden - und genau
  // daran scheitert die Fehlersuche bei der Anmeldung.
  function appendLogFile(accountId, msg) {
    try {
      // dataDirPath() ist zwischengespeichert. preferredDataDir() legt
      // bei jedem Aufruf eine Testdatei an - bei jeder Protokollzeile
      // waeren das drei Dateizugriffe neben der EXE.
      const dir = dataDirPath();
      if (!dir || !fs.existsSync(dir)) return;
      const d = new Date();
      const p = (n) => String(n).padStart(2, '0');
      const stamp = `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
      const datei = `automationsprotokoll-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.txt`;
      const pfad = path.join(dir, datei);
      // Wichtig: die Datei darf nicht unbegrenzt wachsen. Bei einem
      // Fehler, der sich wiederholt (z.B. der Waechter meldet denselben
      // Spawn alle 30 Sekunden), waechst die Tagesdatei auf mehrere
      // Megabyte. Ab der Grenze wird sie umbenannt - der Nutzer kann
      // sie dann noch lesen, aber sie frisst keinen Platz mehr.
      try {
        const st = fs.statSync(pfad);
        if (st.size > PROTOKOLL_MAX_BYTES) {
          const alt = pfad + '.1';
          try { fs.unlinkSync(alt); } catch (e) { /* gibt es noch nicht */ }
          fs.renameSync(pfad, alt);
        }
      } catch (e) { /* Datei gibt es noch nicht - das ist normal */ }
      fs.appendFileSync(pfad,
        `${stamp}  [${accountId || '-'}]  ${redigiere(msg)}\n`, 'utf8');
    } catch (e) { /* Protokolldatei ist reine Diagnose, darf nichts blockieren */ }
  }

  // Alte Protokolldateien entfernen.
  //
  // Pro Tag entsteht eine Datei "automationsprotokoll-JJJJ-MM-TT.txt".
  // Ohne Aufraeumen sammeln sich ueber die Jahre hunderte Dateien an.
  //
  // Das Datum steht im Dateinamen - darauf wird geprueft, nicht auf dem
  // Zeitstempel: eine Datei, die etwa beim Kopieren einen neuen
  // Zeitstempel bekommen hat, gehoert trotzdem zum alten Monat.
  function raeumeProtokolle() {
    try {
      // Wichtig: derselbe Ordner wie beim Schreiben. Vorher stand hier
      // preferredDataDir() - im Schreibschutzmodus putzte der Aufraeumer
      // im userData-Ordner, waehrend die Dateien im portablen Ordner
      // liegen blieben (ewig, weil das Aufraeumen nur beim Start laeuft).
      const dir = dataDirPath();
      if (!dir || !fs.existsSync(dir)) return;
      const heute = new Date();
      const grenze = new Date(heute.getTime() - PROTOKOLL_AUFBEWAHRUNG_TAGE * 24 * 3600 * 1000);
      // Alle Protokolldateien sammeln - mit dem Datum aus dem
      // Dateinamen (darauf wird geprueft, nicht auf dem Zeitstempel:
      // eine Datei, die etwa beim Kopieren einen neuen Zeitstempel
      // bekommen hat, gehoert trotzdem zum alten Monat).
      /** @type {{datei: string, tag: number}[]} */
      /** @type {{datei: string, tag: number}[]} */
      /** @type {{datei: string, tag: number}[]} */
      const gefunden = [];
      for (const datei of fs.readdirSync(dir)) {
        const m = /^automationsprotokoll-(\d{4})-(\d{2})-(\d{2})(\.\d+)?\.txt$/.exec(datei);
        if (!m) continue;
        const tag = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
        if (tag < grenze) {
          try { fs.unlinkSync(path.join(dir, datei)); } catch (e) { /* nicht erreichbar */ }
          continue;
        }
        gefunden.push({ datei, tag: tag.getTime() });
      }
      // Und: hoechstens die letzten PROTOKOLL_MAX_DATEIEN behalten.
      //
      // Wichtig: die Zeitgrenze allein reicht nicht. Bei 30 Tagen und
      // mehreren Konten sind das schnell ueber 30 Dateien - und der
      // Nutzer braucht davon keine 29 alten.
      gefunden.sort((a, b) => a.tag - b.tag);
      const zuViel = gefunden.length - PROTOKOLL_MAX_DATEIEN;
      for (let k = 0; k < zuViel; k++) {
        try { fs.unlinkSync(path.join(dir, gefunden[k].datei)); } catch (e) { /* nicht erreichbar */ }
      }
    } catch (e) { /* Aufraeumen ist optional */ }
  }

  // Wie lange die Protokolldateien aufbewahrt werden.

  // Wie gross eine Protokolldatei werden darf.
  //
  // Wichtig: ohne diese Grenze wuchs die Tagesdatei unbegrenzt. Bei
  // einem Fehler, der sich wiederholt (der Waechter meldete denselben
  // Spawn alle 30 Sekunden), waren das am Ende hunderte Megabyte.

  // Wie viele Protokolldateien gleichzeitig aufbewahrt werden.
  //
  // Wichtig: nicht nur die Zeitgrenze (30 Tage). Bei vielen Konten
  // sind das am Ende dutzende Dateien im portablen Ordner.

  function statusToRenderer(accountId, state, extra) {
    if (getMainWindow() && !getMainWindow().isDestroyed()) {
      getMainWindow().webContents.send('launch:status', { accountId, state, ...(extra || {}) });
    }
    // Wichtig: die Anmelde- und Sitzungsmeldungen kommen aus dem
    // HAUPTPROZESS - nicht nur aus dem Renderer.
    //
    // Der Anmeldeklick dauert bis zu 91 Sekunden. Ist das Fenster in
    // dieser Zeit zu (der Normalfall: der Nutzer spielt), wurde die
    // Meldung verworfen - der Nutzer erfuhr nie, ob die Anmeldung
    // geklappt hat.
    //
    // Ist das Fenster offen, macht der Renderer die Meldung selbst -
    // sonst kaeme sie doppelt.
    try {
      if (getMainWindow() && !getMainWindow().isDestroyed() && !getMainWindow().isMinimized()) return;
      if (state !== 'running' && state !== 'loginfailed' && state !== 'error') return;
      if (vault.istGesperrt()) {
        log.logHinweis('main.meldung', 'Kontomeldung unterdrueckt (gesperrt): ' + state);
        return;
      }
      const cfg = loadConfig();
      if (cfg.notifyEnabled === false) return;
      const acc = (cfg.accounts || []).find(a => a.id === accountId);
      const name = (acc && acc.name) || accountId || '';
      const titel = state === 'running'
        ? tMain('notify.loginDone')
        : tMain('notify.loginFailed');
      let text = name;
      if (state === 'error' && extra && extra.message) text = name + ' - ' + extra.message;
      zeigeDesktopMeldung(titel, text, cfg.notifySound !== false);
    } catch (e) { /* die Meldung ist nicht wichtig */ }
  }
  return { zeigeDesktopMeldung, benachrichtigeAbsturz, isGw2Running, getLaunchPid, processAlive, nowIso, logToRenderer, meldeGlobalenFehler, appendLogFile, raeumeProtokolle, statusToRenderer, setupGameWindow };
}

module.exports = { registriere };
