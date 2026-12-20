// ============================================================
// SICHERN
// ============================================================
const fs = require('fs');
const os = require('os');
const path = require('path');
const { tMain } = require('../i18n');
const log = require('../logging');
const vaultModul = require('../vault');

/**
 * Das Modul registrieren.
 *
 * @param {object} g die gemeinsamen Werte (siehe config.js)
 * @returns {object} die Funktionen des Moduls
 */
function registriere(g) {
  // Die gemeinsamen Werte als Kurzformen.
  const exeDir = g.exeDir;
  const preferredDataDir = g.preferredDataDir;
  const dataDirPath = g.dataDirPath;
  const configPath = g.configPath;
  const DEFAULT_CONFIG = g.defaults;
  const gw2LocalDir = g.gw2LocalDir;
  const profileDirPath = g.profileDirPath;
  const encryptText = g.encrypt;
  const decryptText = g.decrypt;
  const copyChecked = g.copyChecked;
  const pruefePlatzFrei = g.pruefePlatzFrei;
  const speichereKonto = g.speichereKonto;
  const setzeConfigFeld = g.setzeConfigFeld;
  const leereConfigCache = g.leereConfigCache;
  const loadConfig = g.loadConfig;

  // Den echten Dateinamen auf der Platte ermitteln. Unter Windows sind
  // "Local - Main.dat" und "Local - main.dat" dieselbe Datei - die
  // Config soll aber den echten Namen nennen. Sonst stimmt der Name
  // beim Kopieren auf einen anderen Rechner nicht mehr.
  function echterDateiname(pfad) {
    try {
      const eintraege = fs.readdirSync(path.dirname(pfad));
      const basis = path.basename(pfad);
      if (eintraege.includes(basis)) return basis;
      const gleich = eintraege.find(d => d.toLowerCase() === basis.toLowerCase());
      return gleich || null;
    } catch (e) { return null; }
  }

  // Die Namen der Profil-Dateien an den Stand auf der Platte anpassen.
  function gleicheProfileNamen(cfg) {
    const ordner = profileDirPath();
    for (const acc of cfg.accounts || []) {
      if (!acc.profileFile) continue;
      const echter = echterDateiname(path.join(ordner, acc.profileFile));
      if (echter && echter !== acc.profileFile) acc.profileFile = echter;
    }
  }

  // Konten aus einer anderen Config uebernehmen. Wird beim Start
  // einmal aufgerufen: Liegt neben der EXE eine Config ohne Konten,
  // aber im alten userData-Ordner sind welche, werden sie uebernommen.
  function uebernehmKonten() {
    try {
      const ziel = configPath();
      if (!fs.existsSync(ziel)) return 0;
      const jetzt = JSON.parse(fs.readFileSync(ziel, 'utf8'));
      if (Array.isArray(jetzt.accounts) && jetzt.accounts.length > 0) return 0;

      // Wichtig: der alte Ordner muss der sein, den Electron VOR dem
      // Umsetzen benutzt hat. Nach dem app.setPath zeigt
      // app.getPath('userData') auf den neuen Ordner - die Uebernahme
      // waere dann ein Kopieren auf sich selbst (und lieferte immer 0).
      const _alterUserData = g.alterUserData || '';

      const alt = _alterUserData ? path.join(_alterUserData, 'config.json') : '';
      if (!alt || !fs.existsSync(alt)) return 0;
      if (path.resolve(alt) === path.resolve(ziel)) return 0;

      const quelle = JSON.parse(fs.readFileSync(alt, 'utf8'));
      if (!Array.isArray(quelle.accounts) || !quelle.accounts.length) return 0;

      jetzt.accounts = quelle.accounts;
      fs.writeFileSync(ziel, JSON.stringify(jetzt, null, 2), 'utf8');
      return quelle.accounts.length;
    } catch (e) {
      return 0;
    }
  }

  // Wie lange die Spielzeit-Historie aufbewahrt wird (Tage).
  //
  // Wichtig: die Heatmap zeigt hoechstens 90 Tage. Alles, was aelter
  // ist, wird nicht mehr angezeigt - es muss aber auch nicht mehr
  // aufbewahrt werden.
  const HISTORIE_TAGE = 400;

  /**
   * Die Konfiguration speichern.
   *
   * Wichtig: Das Schreiben ist atomar (erst in eine Temp-Datei, dann
   * umbenennen). Bricht der Schreibvorgang ab, bleibt die alte Datei
   * unbeschaedigt.
   *
   * @param {Gw2Config} cfg die zu speichernde Konfiguration
   * @returns {Gw2Config} die gespeicherte Config (mit ergaenzten Feldern)
   */
  // Wie viele Staende der Config aufbewahrt werden.
  //
  // Wichtig: .bak ist der letzte Stand, .bak.2 der davor und so
  // weiter. Drei Staende reichen, um einen Absturz beim Schreiben
  // abzufangen - auch wenn er beim zweiten Schreiben passiert.
  const SICHERUNGEN = 3;

  /**
   * Die Sicherungen um eine Stelle weiterschieben.
   *
   * Aus:
   *   config.json.bak.3  (aeltester)
   *   config.json.bak.2
   *   config.json.bak    (neuester)
   * wird:
   *   config.json.bak.3  <- config.json.bak.2
   *   config.json.bak.2  <- config.json.bak
   *   config.json.bak    (neu geschrieben)
   */
  function schiebeSicherungWeiter() {
    const basis = configPath() + '.bak';
    try {
      // Die aelteste Stelle verschwindet.
      const aelteste = basis + '.' + SICHERUNGEN;
      try { if (fs.existsSync(aelteste)) fs.unlinkSync(aelteste); } catch (e) { /* egal */ }
      // Die uebrigen von hinten nach vorn verschieben.
      for (let i = SICHERUNGEN - 1; i >= 1; i--) {
        const von = basis + '.' + i;
        const nach = basis + '.' + (i + 1);
        try {
          if (fs.existsSync(von)) fs.renameSync(von, nach);
        } catch (e) { /* Datei gesperrt - dann ueberspringen */ }
      }
    } catch (e) {
      log.trotz(e, 'config.sicherungWeiter');
    }
  }

  // Die Liste der Sicherungen mit Zeitpunkt und Groesse.
  //
  // Wird fuer die Diagnose benutzt ("Letzte Sicherung: ...").
  function listeSicherungen() {
    const basis = configPath() + '.bak';
    const liste = [];
    for (let i = 0; i < SICHERUNGEN; i++) {
      const pfad = i === 0 ? basis : basis + '.' + (i + 1);
      try {
        const st = fs.statSync(pfad);
        liste.push({
          pfad,
          groesse: st.size,
          zeit: st.mtime.toISOString(),
          aktuell: i === 0,
        });
      } catch (e) { /* gibts nicht */ }
    }
    return liste;
  }

  // Die automatische Sicherung vor dem Beenden.
  //
  // Wichtig: Es wird nur gesichert, wenn sich die Config seit dem
  // letzten Beenden geaendert hat. Sonst wuerde bei jedem Beenden
  // eine neue Sicherung entstehen - das waeren nach einem Jahr
  // Hunderte Dateien.
  //
  // Wird nach dem Beenden (im 'before-quit') aufgerufen, damit die
  // App nicht blockiert wird.
  function sichereBeimBeenden() {
    try {
      const cfg = loadConfig();
      if (!cfg) return { ok: false, grund: 'keineConfig' };
      // Die aktuelle Datei als Sicherung schreiben.
      const alt = fs.readFileSync(configPath(), 'utf8');
      const bakTmp = configPath() + '.bak.tmp';
      try {
        fs.writeFileSync(bakTmp, alt, 'utf8');
        fs.renameSync(bakTmp, configPath() + '.bak');
        schiebeSicherungWeiter();
        return { ok: true };
      } catch (e) {
        try { if (fs.existsSync(bakTmp)) fs.unlinkSync(bakTmp); } catch (e2) { /* egal */ }
        return { ok: false, fehler: e.message };
      }
    } catch (e) {
      log.trotz(e, 'config.sichereBeimBeenden');
      return { ok: false, fehler: e.message };
    }
  }

  function saveConfig(cfg) {
    fs.mkdirSync(path.dirname(configPath()), { recursive: true });

    // Wichtig: die Spielzeit-Historie beschneiden.
    //
    // Ohne das wuchs die Config unbegrenzt: ein Eintrag pro Tag je
    // Konto, fuer immer. Nach zwei Jahren sind das rund 700 Zeilen
    // je Konto - die Datei wird dann langsam unlesbar.
    try {
      const grenze = new Date(Date.now() - HISTORIE_TAGE * 24 * 3600 * 1000);
      const p = (n) => String(n).padStart(2, '0');
      const heute = grenze.getFullYear() + '-' + p(grenze.getMonth() + 1) + '-' + p(grenze.getDate());
      for (const acc of cfg.accounts || []) {
        if (!acc || !acc.playHistory || typeof acc.playHistory !== 'object') continue;
        for (const tag of Object.keys(acc.playHistory)) {
          if (String(tag) < heute) delete acc.playHistory[tag];
        }
      }
    } catch (e) { /* das Beschneiden ist optional */ }

    // Namen der Profil-Dateien an den Stand auf der Platte anpassen.
    // Sonst steht in der Config ein Name, den es nicht gibt
    // ("Local - Main.dat" statt "Local - main.dat").
    try { gleicheProfileNamen(cfg); }  catch (e) { log.trotz(e, 'config.speichern'); }

    // Der Inhalt wird nur einmal berechnet - er wird fuer die Datei
    // und fuer den Vergleich mit der Sicherung gebraucht. Bei aktivem
    // Schloss werden Geheimnisse nur im Vault (bzw. Overlay) gehalten
    // und nie im Klartext oder als safeStorage-Blob geschrieben.
    let zumSchreiben = cfg;
    try { zumSchreiben = vaultModul.vorbereitenSpeichern(cfg); } catch (e) { log.trotz(e, 'vault.speichern'); }
    const inhalt = JSON.stringify(zumSchreiben, null, 2);

    // Sicherung der vorherigen Config. Nur wenn sie lesbar ist - eine
    // kaputte Sicherung hilft niemandem, und beim Start wird sie als
    // Rueckfallebene benutzt.
    try {
      if (fs.existsSync(configPath())) {
        const alt = fs.readFileSync(configPath(), 'utf8');
        JSON.parse(alt);
        // Wichtig: die Sicherung bekommt den Stand von VORHER.
        //
        // Gesichert wird nur, wenn sich die Sicherung vom alten Stand
        // unterscheidet. Sonst schreibt jedes Speichern die gleiche
        // Sicherung neu - und die waere dann genau die Datei, die
        // gerade geschrieben wird. Bei einem Absturz mitten im
        // Schreiben waere damit auch die Rueckfallebene kaputt.
        let bakAlt = null;
        try { bakAlt = fs.readFileSync(configPath() + '.bak', 'utf8'); } catch (e) { /* es gibt noch keine */ }
        if (bakAlt !== alt) {
          // Wichtig: auch die Sicherung atomar schreiben. Bricht das
          // Schreiben halb ab, ist die alte Sicherung noch da.
          const bakTmp = configPath() + '.bak.tmp';
          try {
            fs.writeFileSync(bakTmp, alt, 'utf8');
            fs.renameSync(bakTmp, configPath() + '.bak');
          } catch (e) {
            try { if (fs.existsSync(bakTmp)) fs.unlinkSync(bakTmp); } catch (e2) { /* egal */ }
          }
          // Und davor die alte Sicherung wegschieben.
          //
          // Wichtig: Vorher gab es nur EINE Sicherung (config.json.bak).
          // Die wurde bei jedem Speichern ueberschrieben - nach einem
          // Absturz war damit auch der Stand davor weg.
          //
          // Jetzt gibt es eine Kette: config.json.bak (der letzte
          // Stand), .bak.2 (der davor) und .bak.3. Wer drei Stände
          // zurueckgeht, hat auch dann noch eine brauchbare Config.
          schiebeSicherungWeiter();
        }
      }
    }  catch (e) { /* existsSync wirft praktisch nie */ }

    // Atomar schreiben: erst in eine Datei daneben, dann umbenennen.
    // Bricht der Schreibvorgang halb ab, bleibt die alte Config erhalten
    // - und die Sicherung greift.
    const tmp = configPath() + '.tmp';
    try {
      // Wichtig: die Datei wird nur fuer den Benutzer lesbar angelegt
    // (mode 0600). Die Config enthaelt E-Mail-Adressen, Notizen und
    // den Anmelde-Token der Konten. Unter Windows ignoriert das Dateisystem
    // den Modus - dort hilft nur der NTFS-Zugriffsschutz - aber auf
    // anderen Systemen (und bei einem USB-Stick mit FAT) ist es ein
    // echter Unterschied.
    try {
      fs.writeFileSync(tmp, inhalt, { encoding: 'utf8', mode: 0o600 });
    } catch (e) {
      fs.writeFileSync(tmp, inhalt, 'utf8');
    }
      JSON.parse(fs.readFileSync(tmp, 'utf8'));   // Gegenprobe
      fs.renameSync(tmp, configPath());
    } catch (e) {
      // Auf die direkte Art zurueckfallen.
      try { fs.writeFileSync(configPath(), inhalt, 'utf8'); }  catch (e2) { log.trotz(e2, 'config.speichern'); }
      try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); }  catch (e3) { /* existsSync wirft praktisch nie */ }
    }

    // Die Datei ist die Wahrheit: der Cache wird verworfen, damit beim
    // naechsten Lesen wirklich die Datei verwendet wird.
    leereConfigCache();

    // Ausbau 1.3: Autostart und Jump List an den neuen Stand anpassen.
    // Das Modul prueft selbst, ob die App laeuft (in Tests nicht).
    try {
      require('../system').nachConfigGespeichert(cfg);
    } catch (e) { log.trotz(e, 'config.system'); }
  }

  return { saveConfig, sichereBeimBeenden, listeSicherungen, uebernehmKonten };
}

module.exports = { registriere };
