// ============================================================
// KONTEN
// ============================================================
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ipcMain, dialog, shell, app } = require('electron');
const backup = require('../backup');
const blish = require('../blish');
const { fehlerlogPfad, rotiereFehlerlog } = require('./fehlerlog');
const { profilName, neueId } = require('../../js/gemeinsam.js');
const { loadConfig, saveConfig, profilePath, profileDirPath, gw2LocalDir, dataDirPath, configPath, decryptText, encryptText, textLesbar, entschluessleKonten, apiKeyFuer, speichereKonto, setzeConfigFeld, mergeKonten, exeDir, listeSicherungen } = require('../config');
const { tMain } = require('../i18n');
const log = require('../logging');
const { redigiere } = require('../redaktion');

/**
 * Die IPC-Handler registrieren.
 *
 * @param {object} ctx die Hilfsfunktionen aus dem Hauptprozess
 */
function registriere(ctx) {
  // Die Helfer aus dem Kontext entpacken.
  const loadConfig = ctx.loadConfig;
  const dataDirPath = ctx.dataDirPath;
  const exeDir = ctx.exeDir;
  const neueId = ctx.neueId;
  const slugify = ctx.slugify;
  const nowIso = ctx.nowIso;
  const isGw2Running = ctx.isGw2Running;
  const mainWindow = ctx.mainWindow;

  // Ausgelagert aus main.js. Die Handler liegen bei den anderen
  // einfachen Handlern.
  ipcMain.handle('acc:export', async () => {
    const cfg = loadConfig();
    const stamp = new Date().toISOString().slice(0, 10);
    const result = await dialog.showSaveDialog({
      title: 'Konten exportieren',
      defaultPath: path.join(exeDir(), `gw2-konten-${stamp}.json`),
      filters: [{ name: 'JSON', extensions: ['json'] }]
    });
    if (result.canceled || !result.filePath) return { ok: false };
    const accounts = (cfg.accounts || []).map(a => ({
      name: a.name,
      email: a.email || '',
      character: a.character || '',
      notes: a.notes || '',
      // Der Anmeldeanbieter gehoert zum Konto: ohne ihn verliert ein
      // auf PC 2 kopiertes Steam-Konto seinen -provider.
      provider: a.provider || '',
      profileFile: a.profileFile || '',
      // Die Statistik gehoert zum Konto. Ohne sie waere die Heatmap nach
      // einem Umzug auf einen neuen Rechner leer - und die Session-
      // Historie gleich mit.
      playMinutes: Number(a.playMinutes) || 0,
      playHistory: (a.playHistory && typeof a.playHistory === 'object') ? a.playHistory : {},
      lastPlayed: a.lastPlayed || null,
      lastSession: a.lastSession || null,
      lastLogin: a.lastLogin || null,
    }));
    const payload = {
      app: 'Guild Wars 2 Tool by FreakItOut',
      version: 2,
      exportedAt: nowIso(),
      // Der Hinweis ist wichtig: die Profil-Dateien selbst sind NICHT
      // Teil der Sicherung. Sie liegen neben der EXE und muessen von
      // Hand kopiert werden.
      hinweis: 'Die Profil-Dateien (Local - <Konto>.dat) sind nicht enthalten. '
        + 'Sie liegen im Profil-Archiv neben der EXE und muessen dort kopiert werden.',
      accounts,
    };
    fs.writeFileSync(result.filePath, JSON.stringify(payload, null, 2), 'utf8');
    return { ok: true, filePath: result.filePath, count: accounts.length };
  });

  ipcMain.handle('acc:import', async (_, payload) => {
    let data = payload;
    if (typeof payload === 'string') {
      const p = payload.trim();
      if (!p) throw new Error(tMain('err.importEmpty'));
      // Dateipfad oder direkt JSON
      if (!p.startsWith('{') && fs.existsSync(p)) {
        // Wichtig: ein Dateipfad wird nur gelesen, wenn er im
        // Datenordner liegt. Vorher konnte der Renderer damit jede
        // Datei auf der Platte lesen (auch auf Netzlaufwerken).
        // Die Oberflaeche selbst liest die Datei ueber das Datei-Feld -
        // der Inhalt kommt als Text hierher ✓.
        const ziel = path.resolve(p);
        const ordner = path.resolve(dataDirPath());
        if (ziel !== ordner && !ziel.startsWith(ordner + path.sep)) {
          throw new Error('Der Import darf nur Dateien aus dem Datenordner lesen.');
        }
        data = JSON.parse(fs.readFileSync(ziel, 'utf8'));
      } else {
        data = JSON.parse(p);
      }
    }
    const list = Array.isArray(data) ? data : (data && Array.isArray(data.accounts) ? data.accounts : null);
    if (!list) throw new Error(tMain('err.importNoList'));

    const cfg = loadConfig();
    const existing = cfg.accounts || [];
    const added = [];
    const updated = [];
    const skipped = [];
    // Die Profildatei, die gerade benutzt wird. Zwei Konten duerfen
    // nicht dieselbe haben - sonst laedt das eine Konto das Profil des
    // anderen und ueberschreibt es beim Beenden.
    const benutzteProfile = new Set(existing.map(a => String(a.profileFile || '').toLowerCase()));
    for (const raw of list) {
      if (!raw || typeof raw !== 'object') continue;
      const name = String(raw.name || '').trim();
      const email = String(raw.email || '').trim().toLowerCase();
      // Duplikate: gleicher Name ODER gleiche Email (leere Email zaehlt nicht)
      const dup = existing.find(a =>
        (name && String(a.name || '').trim().toLowerCase() === name.toLowerCase()) ||
        (email && String(a.email || '').trim().toLowerCase() === email)
      ) || added.find(a => (name && a.name.toLowerCase() === name.toLowerCase()) || (email && a.email.toLowerCase() === email));
      if (dup) {
        // Wichtig: das Konto wird AKTUALISIERT, nicht uebersprungen.
        // Vorher gingen Notizen, Charakter, Spielzeit und Anbieter
        // kommentarlos verloren - gemeldet wurde nur der Name.
        //
        // Die Profildatei ist eine Ausnahme: sie darf nur uebernommen
        // werden, wenn sie nicht schon einem ANDEREN Konto gehoert.
        // Sonst startet Konto A plötzlich mit dem Profil von Konto B -
        // und beim Beenden wird dieses Profil wieder ueberschrieben.
        const eigenesProfil = String(dup.profileFile || '').toLowerCase();
        const fremdesProfil = String(raw.profileFile || '').trim().toLowerCase();
        const profilIstFremd = !!(fremdesProfil && fremdesProfil !== eigenesProfil
          && benutzteProfile.has(fremdesProfil));
        for (const feld of ['name', 'email', 'character', 'notes', 'provider', 'profileFile']) {
          // Wichtig: der Anmeldeanbieter wird nur uebernommen, wenn er
          // bekannt ist. Sonst landet ein Unsinnsstring als "-provider
          // <Unsinn>" in der Kommandozeile und GW2 zeigt seine eigene
          // Fehlerbox.
          if (feld === 'provider' && raw.provider && !['Portal', 'Steam', 'Epic'].includes(String(raw.provider))) continue;
          // Wichtig: ein fremdes Profil wird nicht uebernommen - zwei
          // Konten duerfen nicht dieselbe Profildatei haben.
          if (feld === 'profileFile' && profilIstFremd) continue;
          if (feld === 'profileFile') {
            // Wichtig: auch hier wird der Profilname entschaerft.
            // Ein "../../Desktop/x.dat" aus der Importdatei gehoerte
            // sonst nicht in das Profil-Archiv.
            const sauber = path.basename(String(raw[feld] || '')).replace(/[<>:"/\\|?*]/g, '_');
            if (sauber && /\.dat$/i.test(sauber)) dup[feld] = sauber;
            continue;
          }
          if (raw[feld] !== undefined && raw[feld] !== '') dup[feld] = raw[feld];
        }
        // Wichtig: die neuere Zeit gewinnt. Beim Import einer alten
        // Sicherung wuerde sonst der aktuelle Stand ueberschrieben -
        // die Heatmap und die Spielzeit springen zurueck.
        //
        // Verglichen wird ueber lastPlayed (der Zeitpunkt der letzten
        // Spielzeit). Ist lokal nichts eingetragen, gewinnt der Import -
        // das ist der Fall beim Umzug auf einen neuen Rechner und beim
        // Import einer aelteren Sicherung ohne Zeitstempel.
        const lokalNeu = String(dup.lastPlayed || '');
        const importNeu = String(raw.lastPlayed || '');
        const lokalHatZeit = (Number(dup.playMinutes) || 0) > 0
          || !!(dup.playHistory && Object.keys(dup.playHistory).length);
        const importIstNeuer = !lokalHatZeit
          || (!!importNeu && (!lokalNeu || importNeu > lokalNeu));
        if (importIstNeuer) {
          if (raw.playMinutes !== undefined) dup.playMinutes = Number(raw.playMinutes) || 0;
          if (raw.playHistory && typeof raw.playHistory === 'object') dup.playHistory = raw.playHistory;
          if (raw.lastSession !== undefined) dup.lastSession = raw.lastSession;
        }
        if (raw.lastPlayed !== undefined) dup.lastPlayed = raw.lastPlayed;
        if (raw.lastLogin !== undefined) dup.lastLogin = raw.lastLogin;
        updated.push(dup.name || email || '(ohne Namen)');
        continue;
      }
      const slugged = slugify(name || email || 'konto');
      let profil = raw.profileFile || profilName(slugged);
      // Die Profildatei darf nicht schon einem anderen Konto gehoeren.
      if (benutzteProfile.has(String(profil).toLowerCase())) {
        profil = profilName(slugged + ' (importiert)');
        let n = 2;
        while (benutzteProfile.has(String(profil).toLowerCase())) {
          profil = profilName(slugged + ' (importiert ' + n + ')');
          n++;
        }
      }
      benutzteProfile.add(String(profil).toLowerCase());
      const acc = {
        id: neueId(),
        name: name || slugged,
        profileFile: profil,
        email: raw.email || '',
        character: raw.character || '',
        notes: raw.notes || '',
        // Der Anmeldeanbieter wird mitgenommen - sonst verliert ein
        // importiertes Steam-Konto seinen -provider.
        provider: ['Portal', 'Steam', 'Epic'].includes(String(raw.provider || '')) ? String(raw.provider) : '',
        // Die Statistik kommt mit - sonst waere die Heatmap nach dem
        // Import leer.
        playMinutes: Number(raw.playMinutes) || 0,
        playHistory: (raw.playHistory && typeof raw.playHistory === 'object') ? raw.playHistory : {},
        lastPlayed: raw.lastPlayed || null,
        lastSession: raw.lastSession || null,
        lastLogin: raw.lastLogin || null,
        createdAt: nowIso(),
        lastPid: 0
      };
      added.push(acc);
    }
    cfg.accounts = existing.concat(added);
    saveConfig(cfg);
    return { ok: true, added: added.length, updated, skipped };
  });


  // Die Daten aus dem localStorage des Renderers sichern.
  //
  // Wichtig: der Farm-Tracker und die Zwischenablage-History lagen nur
  // im localStorage - in keiner Sicherung. Nach einem Umzug auf einen
  // neuen Rechner waren alle Haken weg und die Zwischenablage leer.
  ipcMain.handle('local:save', async (_, daten) => {
    try {
      const d = daten || {};
      const clean = {
        farmTracker: String(d.farmTracker || '').slice(0, 100000),
        clipHistory: String(d.clipHistory || '').slice(0, 100000),
        stand: new Date().toISOString(),
      };
      fs.writeFileSync(path.join(dataDirPath(), 'localdaten.json'),
        JSON.stringify(clean, null, 2), 'utf8');
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });

  // Eine Sicherung wiederherstellen.
  //
  // Wichtig: es gab nur "Sicherung anlegen", aber kein
  // "Sicherung wiederherstellen". Der Knopf suggerierte
  // Schutzsicherheit, die es nicht gab - eine angelegte Sicherung
  // konnte nur per Hand im Explorer zurueckgespielt werden.
  //
  // Wird ein Ordner angegeben, wird dieser verwendet. Ohne Angabe
  // wird die neueste Sicherung genommen.
  ipcMain.handle('backup:restore', async (_, ordner, passwort, nurProfil) => {
    try {
      // Wichtig: nur aus dem Sicherungsordner lesen. Sonst koennte
      // ein fremder Pfad dazu fuehren, dass Dateien von irgendwoher
      // kopiert werden.
      // Wichtig: Waehrend GW2 laeuft, wuerde die laufende Sitzung das
      // wiederhergestellte Profil beim Beenden ueberschreiben. Deshalb
      // ist Wiederherstellen nur bei geschlossenem GW2 erlaubt.
      if (typeof isGw2Running === 'function' && isGw2Running()) {
        return { ok: false, fehler: 'gw2-laeuft', code: 'GW2_LAEUFT' };
      }
      // Vor jeder Wiederherstellung eine Sicherung (hoechstens eine
      // pro Stunde; Fehler blockieren den Vorgang nicht).
      try { await backup.sichereFallsNoetig(true, 'wiederherstellen'); } catch (e) { /* egal */ }
      // Wichtig: nur aus dem Sicherungsordner lesen. Sonst koennte
      // ein fremder Pfad dazu fuehren, dass Dateien von irgendwoher
      // kopiert werden.
      return backup.wiederherstellen(ordner, passwort, nurProfil);
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  // Ein einzelnes Profil exportieren/importieren.
  ipcMain.handle('profile:export', async (_, accountId) => {
    try {
      const cfg = loadConfig();
      const acc = (cfg.accounts || []).find(a => a && a.id === accountId);
      if (!acc || !acc.profileFile) return { ok: false, fehler: 'kein-profil' };
      const quelle = profilePath(acc.profileFile);
      if (!fs.existsSync(quelle)) return { ok: false, fehler: 'datei-fehlt' };
      const w = mainWindow && mainWindow();
      const r = await dialog.showSaveDialog(w || undefined, {
        title: tMain('acc.profileExport'),
        defaultPath: path.join(app.getPath('documents'), acc.profileFile),
        filters: [{ name: 'GW2-Profil', extensions: ['dat'] }],
      });
      if (r.canceled || !r.filePath) return { ok: false, abgebrochen: true };
      fs.copyFileSync(quelle, r.filePath);
      return { ok: true, datei: r.filePath };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  ipcMain.handle('profile:import', async (_, accountId) => {
    try {
      const cfg = loadConfig();
      const acc = (cfg.accounts || []).find(a => a && a.id === accountId);
      if (!acc) return { ok: false, fehler: 'konto-fehlt' };
      const w = mainWindow && mainWindow();
      const r = await dialog.showOpenDialog(w || undefined, {
        title: tMain('acc.profileImport'),
        properties: ['openFile'],
        filters: [{ name: 'GW2-Profil', extensions: ['dat'] }],
      });
      if (r.canceled || !r.filePaths || !r.filePaths.length) return { ok: false, abgebrochen: true };
      const name = path.basename(acc.profileFile || profilName(acc.name || acc.id));
      fs.mkdirSync(profileDirPath(), { recursive: true });
      const ziel = path.join(profileDirPath(), name);
      // Vorhandenes Profil sichern, bevor es ersetzt wird.
      try { if (fs.existsSync(ziel)) fs.copyFileSync(ziel, ziel + '.bak'); } catch (e) { /* Extra */ }
      fs.copyFileSync(r.filePaths[0], ziel);
      acc.profileFile = name;
      try { acc.profileSize = fs.statSync(ziel).size; } catch (e) { /* egal */ }
      saveConfig(cfg);
      return { ok: true, profileFile: name, groesse: acc.profileSize || 0 };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  // Integritaets-Selbsttest aller Sicherungen (ohne Passwortabfrage;
  // verschluesselte Sicherungen werden uebersprungen).
  ipcMain.handle('backup:selftest', async () => {
    try {
      const backup = require('../backup');
      return await backup.pruefeSicherungen();
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  // Die vorhandenen Sicherungen auflisten.
  ipcMain.handle('backup:list', async () => {
    try {
      const backup = require('../backup');
      return { ok: true, sicherungen: backup.liste() };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  // Status der neuesten Sicherung (ohne erneute Pruefung).
  ipcMain.handle('backup:status', async () => {
    try {
      const backup = require('../backup');
      return backup.status();
    } catch (e) {
      return { anzahl: 0, letzteMs: null, letzteName: null, alterTage: null, defekt: false, defektName: null, geprueft: false, cloudPfad: false, fehler: e.message };
    }
  });

  // Vorschau einer Sicherung, ohne etwas zu schreiben.
  ipcMain.handle('backup:vorschau', async (_, quelle, passwort) => {
    try {
      const backup = require('../backup');
      return await backup.vorschau(quelle, passwort);
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  // Die Sicherungsliste als JSON-Datei exportieren.
  ipcMain.handle('backup:exportListe', async () => {
    try {
      const w = mainWindow && mainWindow();
      const opt = {
        title: 'Sicherungsliste exportieren',
        defaultPath: path.join(app.getPath('documents'), 'gw2-tool-sicherungen.json'),
        filters: [{ name: 'JSON', extensions: ['json'] }, { name: 'Text', extensions: ['txt'] }],
      };
      const auswahl = w ? await dialog.showSaveDialog(w, opt) : await dialog.showSaveDialog(opt);
      if (!auswahl || auswahl.canceled || !auswahl.filePath) return { ok: false, abgebrochen: true };
      const backup = require('../backup');
      const daten = backup.exportDaten();
      fs.writeFileSync(auswahl.filePath, JSON.stringify(daten, null, 2), 'utf8');
      return { ok: true, pfad: auswahl.filePath, anzahl: daten.sicherungen.length };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  // Eine Sicherungsdatei ausserhalb des Ordners waehlen.
  ipcMain.handle('backup:chooseFile', async () => {
    try {
      const w = mainWindow && mainWindow();
      const r = await dialog.showOpenDialog(w || undefined, {
        title: tMain('set.restoreFromFile'),
        properties: ['openFile'],
        filters: [{ name: 'Sicherung', extensions: ['zip', 'enc', 'wenc'] }],
      });
      if (r.canceled || !r.filePaths || !r.filePaths.length) {
        return { ok: false, abgebrochen: true };
      }
      const backup = require('../backup');
      backup.erlaube(r.filePaths[0]);
      return { ok: true, datei: r.filePaths[0] };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  // Die Profilnamen in einer Sicherung.
  ipcMain.handle('backup:profiles', async (_, datei, passwort) => {
    try {
      const backup = require('../backup');
      return backup.profileListe(datei, passwort);
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  // Den Sicherungsordner waehlen.
  ipcMain.handle('backup:chooseDir', async () => {
    try {
      const w = mainWindow && mainWindow();
      const r = await dialog.showOpenDialog(w || undefined, {
        title: tMain('set.backupDirChoose'),
        properties: ['openDirectory', 'createDirectory'],
      });
      if (r.canceled || !r.filePaths || !r.filePaths.length) {
        return { ok: false, abgebrochen: true };
      }
      const cfg = loadConfig();
      cfg.backupDir = r.filePaths[0];
      saveConfig(cfg);
      return { ok: true, ordner: r.filePaths[0] };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  // Den aktuellen Sicherungsordner anzeigen.
  ipcMain.handle('backup:dir', async () => {
    try {
      const backup = require('../backup');
      return { ok: true, ordner: backup.basisPfad() };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  // Die Spielzeit als CSV (Excel).
  //
  // Wichtig: die Daten liegen fertig in "playHistory" (Tag ->
  // Minuten). Bisher gab es nur den JSON-Export der Konten - fuer
  // Excel (oder eine Pivot-Tabelle) war die Heatmap nicht zu
  // verwerten. Das Trennzeichen ist das Semikolon, weil das deutsche
  // Excel das braucht.
  // Die Konten als flache Liste (CSV).
  //
  // Wichtig: der Spielzeit-Export gibt die Zeiten je Tag aus. Fuer
  // eine Uebersicht aller Konten (Name, E-Mail, Anbieter, Profil,
  // Spielzeit) braucht man aber eine flache Liste - die passt in
  // jede Tabelle.
  ipcMain.handle('stats:exportAccountsCsv', async () => {
    try {
      const cfg = loadConfig();
      const stamp = new Date().toISOString().slice(0, 10);
      const ziel = path.join(dataDirPath(), `gw2-konten-${stamp}.csv`);
      const zeilen = [];
      // BOM, damit Excel die Umlaute richtig liest.
      zeilen.push('\uFEFFName;E-Mail;Anbieter;Profil;Spielzeit (Min.);Letzte Anmeldung;Erstellt');
      for (const acc of cfg.accounts || []) {
        if (!acc || acc.deletedAt) continue;
        const felder = [
          acc.name || '',
          acc.email || '',
          acc.provider || cfg.provider || '',
          acc.profileFile || '',
          Number(acc.playMinutes) || 0,
          acc.lastLogin || acc.lastPlayed || '',
          acc.createdAt || '',
        ];
        const zelle = (f) => '"' + String(f == null ? "" : f).replace(/"/g, '""') + '"';
        zeilen.push(felder.map(zelle).join(';'));
      }
      fs.writeFileSync(ziel, zeilen.join('\r\n') + '\r\n', 'utf8');
      return { ok: true, datei: ziel, zeilen: zeilen.length - 1 };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  ipcMain.handle('stats:exportCsv', async () => {
    try {
      const cfg = loadConfig();
      const stamp = new Date().toISOString().slice(0, 10);
      const ziel = path.join(dataDirPath(), `gw2-spielzeit-${stamp}.csv`);
      const zeilen = [];
      // BOM, damit Excel die Umlaute richtig liest.
      zeilen.push('\uFEFFKonto;Datum;Minuten;Gesamt;Starts');
      for (const acc of cfg.accounts || []) {
        const hist = (acc.playHistory && typeof acc.playHistory === 'object') ? acc.playHistory : {};
        const tage = Object.keys(hist).sort();
        const gesamt = Number(acc.playMinutes) || 0;
        for (const tag of tage) {
          zeilen.push([acc.name || acc.id, tag, Number(hist[tag]) || 0, gesamt, acc.startCount || 0].join(';'));
        }
        if (!tage.length) {
          zeilen.push([acc.name || acc.id, '', 0, gesamt, acc.startCount || 0].join(';'));
        }
      }
      fs.writeFileSync(ziel, zeilen.join('\r\n') + '\r\n', 'utf8');
      return { ok: true, datei: ziel, zeilen: zeilen.length - 1 };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  // Der Zustand des Blish-HUD.
  //
  // Wichtig: die haeufigste Blish-Frage ist "wird mein HUD
  // geladen?" - und bisher gab es darauf keine Antwort, nur eine
  // Log-Zeile. Jetzt wird gemeldet, ob Blish installiert ist, ob
  // es laeuft und welche Einstellungen es hat.
  ipcMain.handle('blish:info', async () => blish.info());

  // Das Protokoll lesen und leeren.
  //
  // Wichtig: die Datei neben der EXE war fuer den Nutzer nicht
  // erreichbar - er sollte sie aber im Fehlerbericht mitschicken
  // koennen.
  // Die vorhandenen Protokolldateien auflisten.
  //
  // Wichtig: es werden mehrere Dateien aufbewahrt (heute plus die
  // letzten zehn). Bis jetzt konnte das Fenster nur den heutigen
  // Tag zeigen - die alten Dateien lagen im Ordner, ohne dass man
  // sie oeffnen konnte.
  ipcMain.handle('log:list', async () => {
    try {
      const dir = dataDirPath();
      const liste = [];
      if (fs.existsSync(dir)) {
        for (const n of fs.readdirSync(dir)) {
          if (!/^automationsprotokoll-\d{4}-\d{2}-\d{2}(\.\d+)?\.txt$/.test(n)) continue;
          try {
            const st = fs.statSync(path.join(dir, n));
            liste.push({ datei: n, groesse: st.size, zeit: st.mtimeMs });
          } catch (e) { /* nicht lesbar */ }
        }
      }
      liste.sort((a, b) => b.zeit - a.zeit);
      return { ok: true, dateien: liste };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  ipcMain.handle('log:read', async (_, datei) => {
    try {
      const d = new Date();
      const p2 = (n) => String(n).padStart(2, '0');
      const stamp = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
      // Wichtig: es kann eine andere Datei gewaehlt werden.
      //
      // Ohne das konnte das Fenster nur den heutigen Tag zeigen -
      // die aufbewahrten alten Dateien waren unerreichbar.
      let name = String(datei || '').trim();
      // Nur Dateinamen aus dem Protokoll-Format - kein Pfad.
      if (!/^automationsprotokoll-\d{4}-\d{2}-\d{2}(\.\d+)?\.txt$/.test(name)) name = '';
      const dateiPfad = name ? path.join(dataDirPath(), name) : path.join(dataDirPath(), `automationsprotokoll-${stamp}.txt`);
      let inhalt = '';
      try { inhalt = fs.readFileSync(dateiPfad, 'utf8'); } catch (e) { /* geht es nicht */ }
      return { ok: true, inhalt: redigiere(inhalt.slice(-60000)), datei: path.basename(dateiPfad) };
    } catch (e) { return { ok: false, fehler: e.message }; }
  });

  ipcMain.handle('log:clear', async () => {
    try {
      const d = new Date();
      const p2 = (n) => String(n).padStart(2, '0');
      const stamp = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
      const datei = path.join(dataDirPath(), 'automationsprotokoll-' + stamp + '.txt');
      try { fs.writeFileSync(datei, '', 'utf8'); } catch (e) { /* gibt es nicht */ }
      return { ok: true };
    } catch (e) { return { ok: false, fehler: e.message }; }
  });

  // Die Fehler des Renderers anzeigen.
  //
  // Wichtig: die Fehler lagen nur im localStorage des Renderers - fuer
  // den Nutzer unsichtbar. Und die Protokolldatei, die er im
  // Fehlerbericht mitschickt, enthielt sie nicht.
  ipcMain.handle('log:errors', async () => {
    try {
      const datei = fehlerlogPfad();
      let inhalt = '';
      try { inhalt = fs.readFileSync(datei, 'utf8'); } catch (e) { /* gibt es noch nicht */ }
      // Die vorherige Datei (nach einer Rotation) mit anzeigen, wenn die
      // aktuelle kurz ist - sonst ist der Fehler nach der Rotation weg.
      if (inhalt.length < 5000) {
        try {
          const alt = fs.readFileSync(datei + '.1', 'utf8');
          inhalt = alt.slice(-5000) + inhalt;
        } catch (e) { /* keine alte Datei */ }
      }
      return { ok: true, inhalt: redigiere(inhalt.slice(-20000)) };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  // Die Sicherungen der Konfiguration auflisten.
  //
  // Wichtig: Der Nutzer soll sehen, wann zuletzt gesichert wurde.
  // Nach einem Absturz ist das die erste Frage: "ist meine
  // Konfiguration noch da?"
  ipcMain.handle('cfg:sicherungen', async () => {
    try {
      return { ok: true, liste: listeSicherungen() };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

  ipcMain.handle('log:clearErrors', async () => {
    try {
      const datei = fehlerlogPfad();
      try { fs.unlinkSync(datei); } catch (e) { /* gibt es nicht */ }
      try { fs.unlinkSync(datei + '.1'); } catch (e) { /* gibt es nicht */ }
      return { ok: true };
    } catch (e) {
      return { ok: false, fehler: e.message };
    }
  });

}

module.exports = { registriere };
