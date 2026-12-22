// ============================================================
// BENACHRICHTIGUNG
// ============================================================
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ipcMain, dialog, shell, Notification, session, webContents } = require('electron');
const dunkel = require('../dunkelmodus');
const setup = require('../setup');
const blish = require('../blish');
const evplan = require('../evplan');
const api = require('../api');
const discord = require('../discord');
const update = require('../update');
const { loadConfig, saveConfig, profilePath, profileDirPath, gw2LocalDir, dataDirPath, configPath, decryptText, encryptText, textLesbar, entschluessleKonten, mergeKonten, inQuietHours, migrateProfiles, configFehlerQuittieren } = require('../config');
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
  const loadConfig = ctx.loadConfig;
  const dataDirPath = ctx.dataDirPath;
  const profileDirPath = ctx.profileDirPath;
  const gw2LocalDir = ctx.gw2LocalDir;
  const logToRenderer = ctx.logToRenderer;

  // Die Meldung wird im Hauptprozess erzeugt, damit die native
  // Windows-Benachrichtigung erscheint. Im Renderer gibt es kein
  // zuverlaessiges Benachrichtigungsfenster.
  ipcMain.handle('notify:show', async (_, payload) => {
    try {
      if (!Notification.isSupported()) return { ok: false };
      const titel = String((payload && payload.title) || '').slice(0, 200);
      const text = String((payload && payload.body) || '').slice(0, 400);
      if (!titel && !text) return { ok: false };
      // Wichtig: der Ton richtet sich nach der Einstellung. Vorher war
      // "silent" fest verdrahtet - der Ton-Schalter in den Einstellungen
      // wirkte nur auf die Welt-Boss-Meldung.
      let ton = false;
      try {
        const cfg = loadConfig();
        // Ruhezeiten: keine Desktop- und Discord-Meldung.
        if (inQuietHours(cfg)) return { ok: false, quiet: true };
        ton = cfg.notifySound !== false;
      } catch (e) { ton = false; }
      const n = new Notification({
        title: titel,
        body: text,
        silent: !ton,
        icon: path.join(__dirname, '..', 'logo.png'),
      });
      n.on('click', () => {
        try { if (mainWindow()) { mainWindow().show(); mainWindow().focus(); } }  catch (e) { log.trotz(e, 'ipc.konten'); }
      });
      n.show();
      // Zusaetzlich in Discord, falls eingeschaltet. Wichtig: das
      // passiert NACH der Desktop-Meldung - ein Discord-Ausfall darf
      // die Meldung am Bildschirm nicht verhindern.
      try { discord.sendeWennAktiv(titel + (text ? ': ' + text : '')); } catch (e) { /* egal */ }
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });

  // Nach dem Spiel suchen (fuer den Einrichtungsassistenten).
  ipcMain.handle('setup:findExe', async () => {
    try {
      const cfg = loadConfig();
      return await setup.findeGw2Exe(cfg.gw2Exe || '');
    } catch (e) {
      return { gefunden: [], pfad: '', fehler: e.message };
    }
  });

  // Nach Blish HUD suchen (optional, fuer den Einrichtungsassistenten).
  ipcMain.handle('setup:findBlish', async () => {
    try {
      const cfg = loadConfig();
      return await setup.findeBlishExe(cfg.blishExe || '');
    } catch (e) {
      return { gefunden: [], pfad: '', fehler: e.message };
    }
  });

  // Nach Steam suchen (fuer die Pruefung im Assistenten).
  //
  // Wichtig: faellt erst beim Start auf, wenn Steam fehlt - dort kostet
  // es 30 Sekunden Wartezeit. Hier gibt es sofort eine Meldung.
  ipcMain.handle('setup:findSteam', async () => {
    try {
      return { pfad: await setup.findeSteamExe() };
    } catch (e) {
      return { pfad: '', fehler: e.message };
    }
  });

  // Eine Profil-Datei loeschen (zusammen mit ihrer Sicherung).
  //
  // Wird gebraucht, wenn ein Konto entfernt wird: die Profil-Dateien
  // sind ueber 60 MB gross und wuerden sonst liegen bleiben.
  //
  // Es wird nur der Dateiname uebergeben, kein Pfad - sonst koennte
  // der Renderer beliebige Dateien loeschen.
  ipcMain.handle('profile:delete', async (_, dateiname) => {
    try {
      const name = path.basename(String(dateiname || ''));
      if (!name || !/\.dat$/i.test(name)) return { ok: false, fehler: 'ungueltiger Dateiname' };
      // Wichtig: die Profildatei darf nicht geloescht werden, wenn ein
      // anderes Konto sie benutzt. Sonst verliert dieses Konto sein
      // Anmeldeprofil - es kann sich nicht mehr anmelden und muss
      // komplett neu eingerichtet werden.
      //
      // Der Fall ist realistisch: der Assistent konnte zwei Konten mit
      // derselben Profildatei anlegen.
      try {
        const cfg = loadConfig();
        const andere = (cfg.accounts || []).filter(a =>
          String(a.profileFile || '').toLowerCase() === name.toLowerCase()
          // Wichtig: Konten im Papierkorb zaehlen nicht - sie sind
          // geloescht. Sonst koennte die Profildatei nie entfernt
          // werden, nachdem das Konto geloescht wurde.
          && !a.deletedAt);
        if (andere.length) {
          return {
            ok: false,
            fehler: 'Die Profildatei wird noch von einem anderen Konto benutzt: '
              + andere.map(a => a.name || a.id).join(', '),
            benutztVon: andere.map(a => a.name || a.id),
          };
        }
      } catch (e) { /* Config nicht lesbar - dann wird sie nicht geloescht */ return { ok: false, fehler: 'Die Kontenliste konnte nicht gelesen werden.' }; }
      const ordner = profileDirPath();
      let freigeggeben = 0;
      let geloescht = 0;
      for (const ziel of [name, name + '.bak']) {
        const p = path.join(ordner, ziel);
        try {
          const st = fs.statSync(p);
          fs.unlinkSync(p);
          freigeggeben += st.size;
          geloescht++;
        } catch (e) { /* die Datei gibt es nicht (mehr) */ }
      }
      return { ok: true, freigeggeben, geloescht };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  // Der Stand des Profils eines Kontos: gibt es die Profil-Datei schon,
  // wie gross ist sie, und wann wurde sie zuletzt gespeichert?
  //
  // Das braucht der Einrichtungsassistent: die Profil-Datei entsteht erst,
  // wenn GW2 beendet wurde - bis dahin gibt es sie noch gar nicht.
  ipcMain.handle('profile:info', async (_, accountId) => {
    try {
      const cfg = loadConfig();
      const acc = (cfg.accounts || []).find(a => a.id === accountId);
      if (!acc) return { vorhanden: false, groesse: 0, pfad: '' };
      const pfad = profilePath(cfg, acc);
      let groesse = 0;
      let mtime = 0;
      try {
        const st = fs.statSync(pfad);
        groesse = st.size;
        mtime = st.mtimeMs;
      } catch (e) { /* die Datei gibt es noch nicht */ }
      return { vorhanden: groesse > 0, groesse, mtime, pfad };
    } catch (e) {
      return { vorhanden: false, groesse: 0, pfad: '', fehler: e.message };
    }
  });

  // Die Konfiguration lesen und schreiben.
  //
  // Das Lesen meldet auch, wenn die Datei unbrauchbar war. Ohne diese
  // Meldung wuerde der Nutzer eine leere Kontoliste sehen und sich
  // wundern - und die kaputte Datei waere beim naechsten Speichern
  // endgueltig weg.
  ipcMain.handle('cfg:get', () => {
    const cfg = loadConfig();
    const fehler = configFehlerQuittieren();
    if (fehler && typeof logToRenderer === 'function') logToRenderer('', fehler);
    if (cfg.apiKeyEnc) {
      cfg.apiKey = decryptText(cfg.apiKeyEnc);
    } else if (cfg.apiKey) {
      // (API-Schluessel-Migration siehe unten)
      // Migration eines Klartext-Schluessels aus aelteren Versionen.
      // Wichtig: dabei wird nur das Schluessel-Feld ersetzt, alle
      // anderen Werte (vor allem accounts) bleiben unangetastet.
      try {
        const enc = encryptText(cfg.apiKey);
        if (enc) {
          // Wichtig: ueber saveConfig() schreiben. Der direkte
          // fs.writeFileSync war der einzige Weg, der die atomare
          // Schreibweise und die .bak-Sicherung umging - brach der
          // Schreibvorgang ab, waeren ALLE Konten weg.
          cfg.apiKeyEnc = enc;
          delete cfg.apiKey;
          saveConfig(cfg);
        }
      } catch (e) { /* die Migration kann spaeter wiederholt werden */ }
    }
    if (cfg.discordWebhookEnc) {
      try {
        const hook = decryptText(cfg.discordWebhookEnc);
        if (hook) cfg.discordWebhook = hook;
      } catch (e) { /* bleibt verschluesselt */ }
    }
    return entschluessleKonten(cfg);
  });

  ipcMain.handle('cfg:set', (_, payload) => {
    // Aktuellen Dateistand holen und nur die gewuenschten Felder
    // ueberschreiben. So kann kein zwischenzeitlicher Schreibvorgang
    // Konten oder andere Werte zuruecksetzen.
    const cfg = loadConfig();
    const merged = { ...cfg, ...payload };
    if (payload && Array.isArray(payload.accounts)) {
      // Die Konten werden nicht uebernommen, sondern zusammengefuehrt.
      // Der Renderer haelt eine eigene Kopie und laedt sie nur bei
      // bestimmten Ereignissen neu - nach einem Absturz ist sein Stand
      // alt. Uebernahme wuerde die Spielzeit dieser Sitzung wieder auf
      // den alten Stand setzen. Die Historie kommt deshalb immer aus
      // der Datei.
      //
      // Wichtig: der entschluesselte API-Schluessel darf nicht
      // zurueckgeschrieben werden. Er kommt nur aus cfg:get und wird
      // hier entfernt; apiKeyEnc bleibt der Stand der Datei.
      const sauber = payload.accounts.map(a => {
        if (!a || typeof a !== 'object') return a;
        const kopie = { ...a };
        delete kopie.apiKey;
        delete kopie.apiKeyEnc;
        return kopie;
      });
      merged.accounts = mergeKonten(cfg.accounts, sauber);
    }
    // API-Schluessel verschluesseln
    let schluesselFehler = '';
    if (payload && payload.apiKey !== undefined) {
      if (payload.apiKey) {
        const enc = encryptText(payload.apiKey);
        if (enc) {
          merged.apiKeyEnc = enc;
        } else {
          // Wichtig: ohne Verschluesselung (safeStorage nicht verfuegbar)
          // wird der neue Schluessel NICHT verworfen und der alte nicht
          // geloescht. Vorher wurde der neue Schluessel stillschweigend
          // weggeworfen, der alte blieb stehen - der Nutzer bekam keine
          // Meldung und wunderte sich, warum sein neuer Schluessel nicht
          // wirkt.
          schluesselFehler = tMain('err.noEncryption');
          merged.apiKeyEnc = null;
        }
      } else {
        merged.apiKeyEnc = null;
      }
      delete merged.apiKey;
    }
    // Discord-Webhook verschluesselt speichern (Ausbau 1.3).
    if (payload && payload.discordWebhook !== undefined) {
      const hook = String(payload.discordWebhook || '').trim();
      if (hook) {
        const enc = encryptText(hook);
        if (enc) {
          merged.discordWebhookEnc = enc;
          delete merged.discordWebhook;
        } else {
          merged.discordWebhook = hook;
          merged.discordWebhookEnc = null;
        }
      } else {
        merged.discordWebhookEnc = null;
        merged.discordWebhook = '';
      }
    }
    // Local.dat und config.json liegen immer direkt neben der EXE
    merged.localDatDir = gw2LocalDir();
    merged.profileDir = profileDirPath();
    saveConfig(merged);
    try {
      const gueltig = v => { const n = Number(v); return n > 0 && n < 1; };
      if (payload && ('loginClickFX' in payload || 'loginClickFY' in payload)
        && !(gueltig(merged.loginClickFX) && gueltig(merged.loginClickFY))) {
        require('../login-bild').entferneLoginTemplate(dataDirPath());
      }
    } catch (e) { /* Template ist optional */ }
    // Entschluesselten Key fuer den Renderer zurueckgeben
    if (merged.apiKeyEnc) {
      merged.apiKey = decryptText(merged.apiKeyEnc);
    } else {
      merged.apiKey = '';
    }
    if (schluesselFehler) merged.fehler = schluesselFehler;
    return entschluessleKonten(merged);
  });

  // Ein Konto anlegen oder aendern.
  //
  // Wichtig: es wird nur dieses eine Konto angefasst. Vorher schickte
  // der Renderer sein komplettes accounts-Array und ersetzte damit die
  // Konten in der Datei. Da der Renderer seinen Stand nur bei
  // bestimmten Ereignissen neu laedt, war er nach einem Absturz
  // veraltet - die Spielzeit dieser Sitzung waere beim naechsten
  // Speichern der Einstellungen wieder weg.
  //
  // Die Felder, die der Nutzt pflegt, kommen aus dem Renderer. Die
  // Historie (Spielzeit, letzte Sitzung) bleibt unangetastet.
  ipcMain.handle('acc:update', async (_, daten) => {
    const d = daten || {};
    const id = String(d.id || '').trim();
    if (!id) throw new Error(tMain('err.accountNotFound'));
    const cfg = loadConfig();
    const liste = Array.isArray(cfg.accounts) ? cfg.accounts : [];
    let acc = liste.find(a => a.id === id);
    const neu = !acc;
    if (!acc) {
      acc = { id, createdAt: new Date().toISOString(), playMinutes: 0, playHistory: {}, lastPid: 0, lastPlayed: null };
      liste.push(acc);
    }
    // Nur die Felder, die der Nutzt pflegt.
    const vorherName = acc.profileFile || '';
    for (const feld of ['name', 'email', 'notes', 'tags', 'character', 'profileFile', 'provider', 'setupOffen', 'extraArgs', 'credDelayMs']) {
      if (!Object.prototype.hasOwnProperty.call(d, feld)) continue;
      // Tags kommen als Array aus dem Renderer. Nur kurze Zeichenketten
      // uebernehmen - sie landen im HTML der Konto-Karte.
      if (feld === 'tags') {
        acc.tags = Array.isArray(d.tags)
          ? d.tags.filter(x => typeof x === 'string').map(x => x.trim().slice(0, 24)).filter(Boolean).slice(0, 10)
          : [];
        continue;
      }
      // Wichtig: der Profilname wird geprueft. Vorher kam er
      // ungeprueft aus dem Renderer - ein "../../Desktop/x.dat"
      // verliess beim Start (migrateProfiles) das Profil-Archiv.
      if (feld === 'profileFile') {
        const sauber = path.basename(String(d[feld] || '')).replace(/[<>:"/\\|?*]/g, '_');
        if (!/\.dat$/i.test(sauber)) continue;
        acc[feld] = sauber;
        continue;
      }
      acc[feld] = d[feld];
    }
    // Beim Anmeldeanbieter wird nur ein bekannter Wert uebernommen. Sonst
    // koennte ein unsinniger Wert als -provider an GW2 gehen.
    if (!['Portal', 'Steam', 'Epic', ''].includes(String(acc.provider || ''))) acc.provider = '';

    // API-Schluessel pro Konto: nur verschluesselt speichern. Ein leerer
    // Wert loescht den Schluessel, undefined laesst ihn unberuehrt.
    let apiKeyFehler = '';
    if (Object.prototype.hasOwnProperty.call(d, 'apiKey')) {
      const roh = String(d.apiKey || '').trim();
      if (roh) {
        const enc = encryptText(roh);
        if (enc) acc.apiKeyEnc = enc;
        else apiKeyFehler = tMain('err.noEncryption');
      } else {
        acc.apiKeyEnc = null;
      }
    }

    // Wird das Konto umbenannt, zieht die Profildatei mit.
    //
    // Wichtig: vorher blieb "Local - Main.dat" liegen, wenn der Konto-
    // name zu "Nacht" wurde. Das Konto verlor sein Profil (Status "Kein
    // Profil") und musste neu eingerichtet werden.
    let umbenannt = false;
    const nachherName = acc.profileFile || '';
    if (!neu && vorherName && nachherName && vorherName !== nachherName) {
      umbenannt = true;
      try {
        const ordner = profileDirPath();
        const alt = path.join(ordner, path.basename(vorherName));
        const neu2 = path.join(ordner, path.basename(nachherName));
        if (fs.existsSync(alt) && !fs.existsSync(neu2)) {
          fs.renameSync(alt, neu2);
          // Die Sicherung gehoert zum Profil - sie wandert mit.
          if (fs.existsSync(alt + '.bak')) {
            try { fs.renameSync(alt + '.bak', neu2 + '.bak'); }  catch (e) { log.trotz(e, 'ipc.import'); }
          }
        }
      } catch (e) { /* die Datei bleibt liegen - das Konto laeuft trotzdem */ }
    }

    cfg.accounts = liste;
    saveConfig(cfg);
    const zurueck = { ...acc };
    delete zurueck.apiKeyEnc;
    return { ok: true, neu, umbenannt, konto: zurueck, apiKeyFehler };
  });

  // Ein Konto aus der Liste entfernen.
  //
  // Wichtig: das Konto landet im PAPIERKORB, es wird nicht entfernt.
  //
  // Vorher war es unwiederbringlich weg. Die config.json.bak wurde beim
  // naechsten Speichern ueberschrieben - und das passiert bei jeder
  // Spielzeitbuchung, also praktisch beim naechsten GW2-Ende. Ein
  // Versehen war damit nicht rueckgaengig zu machen.
  ipcMain.handle('acc:delete', async (_, accountId) => {
    const cfg = loadConfig();
    const acc = (cfg.accounts || []).find(a => a.id === accountId);
    if (!acc) return { ok: false };
    acc.deletedAt = new Date().toISOString();
    acc.deletedName = acc.name;
    saveConfig(cfg);
    return { ok: true, papierkorb: true };
  });

  // Die Konten im Papierkorb auflisten.
  ipcMain.handle('acc:trash', async () => {
    try {
      const cfg = loadConfig();
      const liste = (cfg.accounts || [])
        .filter(a => a && a.deletedAt)
        .map(a => ({
          id: a.id,
          name: a.name || a.deletedName || a.id,
          deletedAt: a.deletedAt,
          profileFile: a.profileFile || '',
          email: a.email || '',
        }));
      return { ok: true, konten: liste };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  // Ein Konto aus dem Papierkorb zurueckholen.
  // Alle Konten aus dem Papierkorb zurueckholen.
  //
  // Wichtig: einzeln zurueckholen ist umstaendlich, wenn man
  // versehentlich mehrere Konten geloescht hat. Der Weg kostet
  // einen Klick statt einem pro Konto.
  ipcMain.handle('acc:restoreAll', async () => {
    try {
      const cfg = loadConfig();
      let anzahl = 0;
      for (const acc of cfg.accounts || []) {
        if (!acc || !acc.deletedAt) continue;
        delete acc.deletedAt;
        anzahl++;
      }
      if (anzahl) saveConfig(cfg);
      return { ok: true, anzahl };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  ipcMain.handle('acc:restore', async (_, accountId) => {
    try {
      const cfg = loadConfig();
      const acc = (cfg.accounts || []).find(a => a.id === accountId);
      if (!acc) return { ok: false, fehler: 'das Konto gibt es nicht' };
      delete acc.deletedAt;
      delete acc.deletedName;
      saveConfig(cfg);
      return { ok: true, konto: acc };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  // Ein Konto aus dem Papierkorb endgueltig entfernen.
  ipcMain.handle('acc:purge', async (_, accountId) => {
    try {
      const cfg = loadConfig();
      const vorher = (cfg.accounts || []).length;
      cfg.accounts = (cfg.accounts || []).filter(a => a.id !== accountId);
      saveConfig(cfg);
      return { ok: true, entfernt: vorher - cfg.accounts.length };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  // Den Papierkorb leeren: Konten, die laenger als 30 Tage geloescht
  // sind, werden endgueltig entfernt.
  //
  // Wichtig: sonst waechst die config.json unbegrenzt. Der Papierkorb
  // ist eine Zwischenloesung - nach 30 Tagen ist ein geloeschtes Konto
  // wirklich weg.
  ipcMain.handle('acc:emptyTrash', async () => {
    try {
      const cfg = loadConfig();
      const grenze = Date.now() - 30 * 24 * 3600 * 1000;
      const vorher = (cfg.accounts || []).length;
      const weg = [];
      cfg.accounts = (cfg.accounts || []).filter(a => {
        if (!a || !a.deletedAt) return true;
        const zeit = Date.parse(a.deletedAt);
        if (!isFinite(zeit)) return true;
        if (zeit > grenze) return true;
        weg.push(a);
        return false;
      });
      saveConfig(cfg);
      // Wichtig: die Profile der entfernten Konten auch loeschen.
      //
      // Die Profildatei ist je rund 60 MB. Ohne das blieben sie
      // liegen, auch nachdem das Konto endgueltig weg ist - nach
      // ein paar geloeschten Konten waren das mehrere GB im
      // portablen Ordner.
      let profile = 0;
      for (const acc of weg) {
        if (!acc.profileFile) continue;
        // Nur wenn kein anderes Konto dieselbe Datei benutzt.
        const benutzt = (cfg.accounts || []).some(a => a && a.profileFile
          && String(a.profileFile).toLowerCase() === String(acc.profileFile).toLowerCase());
        if (benutzt) continue;
        try {
          const ziel = path.join(profileDirPath(), path.basename(acc.profileFile));
          if (fs.existsSync(ziel)) { fs.unlinkSync(ziel); profile++; }
        } catch (e) { /* die Datei ist gesperrt - dann eben nicht */ }
      }
      return { ok: true, entfernt: vorher - cfg.accounts.length, profile };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  // Die Statistik eines Kontos zuruecksetzen.
  //
  // Auch das laeuft ueber einen eigenen Weg - beim Zusammenfuehren
  // wuerde die Historie aus der Datei gewinnen und das Zuruecksetzen
  // waere wirkungslos.
  ipcMain.handle('acc:resetStats', async (_, accountId) => {
    const cfg = loadConfig();
    const acc = (cfg.accounts || []).find(a => a.id === accountId);
    if (!acc) return { ok: false };
    acc.playMinutes = 0;
    acc.playHistory = {};
    acc.lastSession = null;
    acc.lastPlayed = null;
    saveConfig(cfg);
    try { require('../login-bild').entferneLoginTemplate(dataDirPath()); } catch (e) { /* Template ist optional */ }
    return { ok: true };
  });

  // Die Passwort-Info eines Kontos.
  //
  // Wichtig: das Passwort wird nur mitschicken, wenn ausdruecklich danach
  // gefragt wird. Es wird zum Kopieren fuer eine manuelle Anmeldung
  // gebraucht - das Tool selbst gibt das Passwort nicht an GW2 weiter.
  ipcMain.handle('acc:passwordInfo', async (_, accountId) => {
    const { safeStorage } = require('electron');
    const cfg = loadConfig();
    const acc = (cfg.accounts || []).find(a => a.id === accountId);
    const available = (() => { try { return safeStorage.isEncryptionAvailable(); } catch (e) { return false; } })();
    const out = {
      available,
      hasPassword: !!(acc && acc.passwordEnc),
      // Laesst sich das Passwort noch lesen? Nach einem Umbau der App
      // (der userData-Ordner aendert sich damit) laesst sich der alte
      // Wert nicht mehr entschluesseln - dann muss der Nutzer das
      // Passwort neu eingeben.
      lesbar: !!(acc && acc.passwordEnc && textLesbar(acc.passwordEnc)),
    };
    if (acc && acc.passwordEnc && out.lesbar) {
      try { out.password = decryptText(acc.passwordEnc); } catch (e) { out.password = ''; }
    }
    return out;
  });

  // Existiert eine Datei?
  //
  // Der Renderer hat keinen Zugriff auf das Dateisystem. Der
  // Einrichtungsassistent braucht die Pruefung aber: sonst stand im
  // letzten Schritt "Alles bereit", obwohl der angegebene Pfad gar nicht
  // existiert.
  ipcMain.handle('file:exists', async (_, p) => {
    try {
      const ziel = String(p || '').trim();
      if (!ziel) return false;
      return fs.existsSync(ziel);
    } catch (e) {
      return false;
    }
  });

  // Die Protokolldatei des heutigen Tages.
  //
  // Wichtig: der Nutzer muss das Protokoll finden koennen, wenn er
  // einen Fehlerbericht schreiben will. Der Pfad stand bisher nur als
  // Text in den Einstellungen - der Ordner liess sich nicht oeffnen.
  ipcMain.handle('log:file', async () => {
    try {
      // Wichtig: das LOKALE Datum, nicht toISOString() (das liefert UTC).
      // Zwischen 00:00 und 02:00 Uhr (Sommerzeit) waren die beiden
      // verschieden - der Knopf "Protokolldatei oeffnen" zeigte dann
      // im Explorer eine Datei, die es noch gar nicht gab.
      const d = new Date();
      const p = (n) => String(n).padStart(2, '0');
      const stamp = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
      return path.join(dataDirPath(), 'automationsprotokoll-' + stamp + '.txt');
    } catch (e) {
      return '';
    }
  });

  // Das gesicherte Blish-Profil zurueckspielen.
  //
  // Blish legt seine Einstellungen in einer XML-Datei neben dem Programm
  // ab. Das Tool sichert sie (blish-hud.xml im Profilarchiv) - aber es
  // gab keine Moeglichkeit, sie wiederherzustellen. Ist die Datei
  // kaputt, sind alle Anzeigen weg.
  ipcMain.handle('blish:restoreProfile', async () => blish.profilZurueckspielen());

  // Den Dunkelmodus einer Webseite ein- oder ausschalten.
  //
  // Wichtig: die Umsetzung liegt in electron/dunkelmodus.js. Vorher
  // gab es zwei Kopien (im Hauptprozess und im Renderer) mit zwei
  // verschiedenen CSS-Varianten - und im Hauptprozess fehlte das
  // Ausschalten ganz.
  ipcMain.handle('web:darkMode', async (_, daten) => {
    try {
      const d = daten || {};
      const id = Number(d.id) || 0;
      if (!id) return { ok: false };
      const contents = webContents.fromId(id);
      if (!contents) return { ok: false };
      const ok = await dunkel.schalte(contents, !!d.an);
      return { ok };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  // Den Speicher der Web-Reiter leeren.
  //
  // Wichtig: jeder Reiter hat einen eigenen persistierenden Ordner. Auf
  // diesem Rechner waren das 840 MB (allein der Effizienz-Reiter 310
  // MB). Ohne diese Moeglichkeit war der Ballast nur von Hand zu
  // loeschen.
  ipcMain.handle('web:clearCache', async (_, partitionen) => {
    const liste = Array.isArray(partitionen) ? partitionen : [];
    let frei = 0;
    for (const name of liste) {
      // Nur eigene Partitionen - keine fremden Pfade.
      if (typeof name !== 'string' || !/^persist:[a-z0-9_-]+$/i.test(name)) continue;
      try {
        const s = session.fromPartition(name);
        await s.clearStorageData();
        await s.clearCache();
        frei++;
      } catch (e) { /* der Ordner ist noch nicht angelegt */ }
    }
    return { ok: true, geleert: frei };
  });

  // Speicherverbrauch der Web-Reiter (ohne Pfade/URLs).
  ipcMain.handle('web:speicher', async () => {
    try { return await require('../web-speicher').ermittleWebSpeicher(); }
    catch (e) { return { gesamtMb: 0, anzahl: 0, reiter: [] }; }
  });

}

module.exports = { registriere };
