// ============================================================
// LADEN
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
  const saveConfig = g.saveConfig;


  // Gecachter Roh-Inhalt der config.json. Wird beim Lesen aus der
  // Datei geholt und beim Schreiben aktualisiert. Das spart viele
  // Dateizugriffe pro Bedienvorgang.
  let _cfgRoh = null;
  let _cfgMtime = 0;

  // Meldung, wenn die Config beim Lesen unbrauchbar war. Sie wird
  // einmal an die Oberflaeche gemeldet und dann geloescht.
  let _configFehler = '';

  // Die Meldung abholen und loeschen - sie soll nur einmal erscheinen.
  function configFehlerQuittieren() {
    const f = _configFehler;
    _configFehler = '';
    return f;
  }

  // Eine unbrauchbare Config in die Ecke verschieben.
  //
  // Wichtig: die Datei wird nicht geloescht und nicht ueberschrieben.
  // Ohne diesen Schritt wuerde beim naechsten Speichern die kaputte
  // Datei endgueltig durch eine leere Config ersetzt - die Konten,
  // Einstellungen und die Spielzeit waeren fuer immer weg.
  function quarantineConfig(cfgFile) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const ziel = cfgFile + '.kaputt-' + stamp + '.bak';
    try {
      fs.renameSync(cfgFile, ziel);
    } catch (e) {
      // Umbenennen ging nicht (Datei gesperrt) - dann bleibt sie, wo
      // sie ist, und die Meldung nennt den neuen Namen trotzdem.
    }
    return tMain('msg.configBroken').replace('{file}', path.basename(ziel));
  }

  // Cache verwerfen - noetig, wenn die Datei von aussen geaendert wurde.
  function leereConfigCache() {
    _cfgRoh = null;
    _cfgMtime = 0;
  }

  // Wurde die config.json von aussen geaendert (Hand, anderes Tool)?
  // Dann muss der Cache neu gefuellt werden.
  function configGeaendert() {
    try {
      const st = fs.statSync(configPath());
      if (st.mtimeMs !== _cfgMtime) {
        _cfgRoh = null;
        _cfgMtime = st.mtimeMs;
        return true;
      }
    } catch (e) {
      // Wichtig: Eine noch nicht vorhandene Datei ist KEIN Fehler.
      // Das ist der Normalfall beim ersten Start.
      if (e && e.code === 'ENOENT') return false;
      log.trotz(e, 'config.laden');
    }
    return false;
  }

  // Der userData-Ordner VOR dem Umsetzen auf den Datenordner neben der
  // EXE.
  //
  // Wichtig: die Migration braucht den alten Pfad. Nach dem
  // app.setPath('userData', ...) zeigt app.getPath('userData') auf den
  // neuen Ordner - der "alte" Ordner waere dann derselbe und die
  // Migration koennte nichts kopieren. Wer von einer aelteren Version
  // umstieg, haette so eine leere Kontoliste.
  let _alterUserData = g.alterUserData || '';

  // Den alten userData-Ordner merken (vor dem Umsetzen aufrufen).
  function merkeAltenUserData(pfad) {
    if (pfad) { _alterUserData = String(pfad); g.alterUserData = _alterUserData; }
  }

  /**
   * Die Konfiguration laden.
   *
   * Liefert immer eine vollstaendige Config - fehlende Felder werden
   * aus DEFAULT_CONFIG ergaenzt. Die Datei wird nur einmal gelesen;
   * danach kommt sie aus dem Cache (siehe configGeaendert).
   *
   * @returns {Gw2Config} die geladene Konfiguration
   */
  function loadConfig() {
    const cfgFile = configPath();
    // Bestehende Config aus dem alten userData-Ordner uebernehmen
    //
    // Wichtig: der alte Ordner muss der sein, den Electron VOR dem
    // Umsetzen benutzt hat (%APPDATA%\<alter Anwendungsname>). Nach dem
    // Umsetzen zeigt app.getPath('userData') auf den neuen Ordner - die
    // Migration waere dann ein Kopieren auf sich selbst.
    try {
      if (!fs.existsSync(cfgFile) && _alterUserData) {
        const legacy = path.join(_alterUserData, 'config.json');
        if (fs.existsSync(legacy)) {
          fs.copyFileSync(legacy, cfgFile);
          // Wichtig: die alte Datei wird umbenannt, nicht einfach
          // liegen gelassen. Sie enthaelt alle Konten (E-Mail-Adressen,
          // Notizen) im Klartext - sie waere nach der Umstellung ein
          // Datenschutzleck im %APPDATA%.
          //
          // Sie bleibt aber erhalten (mit .migriert) - falls die
          // Umstellung doch nicht klappt, ist die alte Fassung da.
          try { fs.renameSync(legacy, legacy + '.migriert'); } catch (e) { /* egal */ }
        }
      }
    }  catch (e) { log.trotz(e, 'config.laden'); }
    try {
      // Wurde die Datei von aussen geaendert, den Cache verwerfen.
      configGeaendert();
      if (_cfgRoh === null) {
        _cfgRoh = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
      }
    } catch (e) {
      // Wichtig: eine noch nicht vorhandene Datei ist KEIN Fehler.
      // Das ist der Normalfall bei der ersten Installation.
      //
      // Vorher landete der Fall hier auch - und meldete: "Die
      // Konfiguration war unlesbar und wurde nach config.json.kaputt
      // verschoben. Die Konten werden als leer angezeigt." Das war der
      // erste Eindruck des Tools auf einem neuen Rechner.
      if (!fs.existsSync(cfgFile)) {
        _cfgRoh = {};
        const neuCfg = { ...DEFAULT_CONFIG, accounts: [] };
        return vaultModul.configGeladen(neuCfg);
      }
      // Die Config ist unbrauchbar (abgeschnitten, falsches Format).
      // Dann die Sicherung nehmen - sonst waeren alle Konten weg.
      const backup = leseConfigSicherung();
      if (!backup) {
        // Keine Sicherung: die Datei wird nicht einfach ueberschrieben.
        // Sie wandert umbenannt in die Ecke - so kann der Nutzer sie
        // reparieren, und beim naechsten Speichern ist die kaputte
        // Datei nicht mehr da, die still verschwinden wuerde.
        _configFehler = quarantineConfig(cfgFile);
        return vaultModul.configGeladen({ ...DEFAULT_CONFIG });
      }
      _cfgRoh = backup;
    }
    const parsed = _cfgRoh;
    // Wichtig: "let" - die Migrationen geben die Zusammenfassung
    // zurueck (sie koennten Felder ergaenzen).
    let merged = { ...DEFAULT_CONFIG, ...parsed, accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [] };
    // Startargument-Presets: nur saubere Eintraege uebernehmen. Eine
    // kaputte Config darf die Einstellungen nicht blockieren.
    merged.argPresets = Array.isArray(parsed.argPresets)
      ? parsed.argPresets
        .filter(p => p && typeof p.name === 'string' && typeof p.args === 'string')
        .map(p => ({ name: p.name.slice(0, 60), args: p.args.slice(0, 500) }))
        .slice(0, 20)
      : [];
    merged.eventFavorites = Array.isArray(parsed.eventFavorites)
      ? parsed.eventFavorites.filter(x => typeof x === 'string').slice(0, 100)
      : [];
    // Ausbau 1.3: Event-Vorlaufzeiten sind ein Objekt, miniBounds entweder
    // ein gueltiges Rechteck oder null.
    if (!merged.eventLeads || typeof merged.eventLeads !== 'object' || Array.isArray(merged.eventLeads)) {
      merged.eventLeads = {};
    }
    if (merged.miniBounds && (typeof merged.miniBounds !== 'object' || Array.isArray(merged.miniBounds))) {
      merged.miniBounds = null;
    }
    // Ausbau 1.3 Runde 2: der Vault ist entweder ein Objekt oder null.
    if (merged.vault && (typeof merged.vault !== 'object' || Array.isArray(merged.vault))) {
      merged.vault = null;
    }
    // Ausbau 1.4: Listen/Objekte der neuen Einstellungen sauber halten.
    merged.trackerAllowlist = Array.isArray(parsed.trackerAllowlist)
      ? parsed.trackerAllowlist.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim().toLowerCase()).slice(0, 200)
      : [];
    if (!merged.keybindings || typeof merged.keybindings !== 'object' || Array.isArray(merged.keybindings)) {
      merged.keybindings = {};
    }
    if (merged.gw2PatchOpen && (typeof merged.gw2PatchOpen !== 'object' || Array.isArray(merged.gw2PatchOpen))) {
      merged.gw2PatchOpen = null;
    }
    if (typeof merged.autoLoginLastDate !== 'string') merged.autoLoginLastDate = '';
    {
      const m = /^(\d{1,2}):(\d{2})$/.exec(String(merged.autoLoginTime || '').trim());
      const h = m ? Number(m[1]) : -1;
      const mi = m ? Number(m[2]) : -1;
      merged.autoLoginTime = (h >= 0 && h <= 23 && mi >= 0 && mi <= 59)
        ? String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0') : '00:05';
    }
    if (typeof merged.autoLoginAccountId !== 'string') merged.autoLoginAccountId = '';
    if (typeof merged.gw2PatchQuittiert !== 'string') merged.gw2PatchQuittiert = '';
    if (typeof merged.gw2PatchSeenVersion !== 'string') merged.gw2PatchSeenVersion = '';
    merged.gw2PatchSeenMtime = Number(merged.gw2PatchSeenMtime) > 0 ? Number(merged.gw2PatchSeenMtime) : 0;
    // Profile liegen im Archiv neben der EXE
    merged.profileDir = profileDirPath();
    merged.localDatDir = gw2LocalDir();
    // Die Migrationen.
    //
    // Wichtig: sie laufen in der Reihenfolge der Versionen. Jede neue
    // Version bekommt ihre eigene Migration - nicht mehr einzelne
    // Sonderbehandlungen verstreut im Code.
    merged = migriereConfig(parsed, merged);
    // Veraltete Schluessel entfernen. Sie werden vom Code nicht mehr
    // gelesen und wuerden bei jedem Speichern mitgeschleppt.
    for (const k of VERALTETE_SCHLUESSEL) delete merged[k];
    // Der Popup-Modus wird bereinigt.
    //
    // Wichtig: es gab zwischendurch den Wert "fenster" (das Popup
    // oeffnete sich in einem Fenster im Tool). Der ist jetzt weg - die
    // Popups werden blockiert. Ein alter Wert wuerde sonst stehen
    // bleiben und der Nutzer wuerde sich wundern, warum trotzdem ein
    // Fenster aufgeht.
    if (merged.popupModus !== 'reiter') merged.popupModus = 'blockieren';
    // Dasselbe fuer die Konten: "useCredentialLogin" gab es, solange das
    // Tool die Anmeldedaten eingeben wollte. Das hat nie funktioniert
    // (GW2 meldet keine Bedienelemente) und ist deshalb weg.
    // Die Blish-HUD-Argumente sind auch weg - Blish braucht keine.
    for (const acc of merged.accounts) {
      delete acc.useCredentialLogin;
      delete acc.blishArgs;
    }
    // Wichtig: beim Lesen wird die Datei NICHT geschrieben. Sonst
    // koennte ein spaeterer Lesevorgang einen aelteren Stand
    // zurueckschreiben und gerade gespeicherte Konten loeschen.
    // Die Berichtigung der Pfade passiert beim Speichern.
    // Kopie vor dem Vault-Abgleich: das Ausblenden der Geheimnisse darf
    // den Roh-Cache (_cfgRoh) nicht veraendern - sonst fehlen sie nach
    // dem Entsperren beim naechsten Laden.
    let ausgabe = merged;
    try { ausgabe = JSON.parse(JSON.stringify(merged)); } catch (e) { ausgabe = merged; }
    return vaultModul.configGeladen(ausgabe);
  }

  // Die Migrationen der Config.
  //
  // Wichtig: die Version steht in der Datei. Ohne sie konnte die App
  // nicht unterscheiden zwischen "alter Stand, Feld fehlt" und "neuer
  // Stand, Feld ist absichtlich leer" - jede neue Version brauchte
  // eine neue Sonderbehandlung irgendwo im Code.
  //
  // Die Migrationen laufen in der Reihenfolge der Versionen. Jede
  // Version, die etwas umstellt, bekommt hier ihren Eintrag.
  const MIGRATIONEN = {
    // Version 2: "useLoginClick" (Anmelden per Klick statt -autologin)
    // wurde durch "useAutologin" ersetzt.
    //
    // Wichtig: geprueft wird die ROH-Config, nicht die zusammenge-
    // fasste. In der zusammengefassten steht "useAutologin" schon
    // durch den Standardwert auf false - die Bedingung "=== undefined"
    // waere dort nie erfuellt und die Umstellung waere wirkungslos.
    //
    // Ebenso wird der alte Wert VOR dem Loeschen der veralteten
    // Schluessel gelesen ("useLoginClick" steht in der Liste unten).
    // Version 3: die neuen Felder bekommen ihre Vorgabe.
    3: (roh, cfg) => {
      if (!Array.isArray(cfg.ownEvents)) cfg.ownEvents = [];
      if (!Array.isArray(cfg.ownSites)) cfg.ownSites = [];
      if (cfg.bossWarnMinutes === undefined) cfg.bossWarnMinutes = 0;
      return cfg;
    },
    // Version 4: Benachrichtigungen sind jetzt echte Config-Felder.
    // Die alten Update-Schluessel und "lastAccountId" werden nicht mehr
    // gelesen und beim naechsten Speichern entfernt.
    4: (roh, cfg) => {
      if (cfg.notifyEnabled === undefined) cfg.notifyEnabled = true;
      if (cfg.notifySound === undefined) cfg.notifySound = true;
      return cfg;
    },
    2: (roh, cfg) => {
      if (roh.useAutologin === undefined) {
        cfg.useAutologin = roh.useLoginClick === false;
      }
      return cfg;
    },
  };

  function migriereConfig(roh, cfg) {
    const version = Number(roh && roh.configVersion) || 1;
    for (let v = version + 1; v <= DEFAULT_CONFIG.configVersion; v++) {
      const schritt = MIGRATIONEN[v];
      if (!schritt) continue;
      try { cfg = schritt(roh, cfg) || cfg; } catch (e) { /* eine Migration darf nichts blockieren */ }
    }
    cfg.configVersion = DEFAULT_CONFIG.configVersion;
    return cfg;
  }

  // Schluessel, die es frueher gab und die jetzt nichts mehr tun.
  // Beim Lesen werden sie entfernt, damit sie nicht mitgespeichert
  // werden.
  const VERALTETE_SCHLUESSEL = [
    'waitForUpdate', 'autoPlayDelayMs', 'allowMultiInstance',
    'playClickFX', 'playClickFY',
    // Die Blish-HUD-Argumente: Blish wird ohne Argumente gestartet.
    'blishArgs',
    // "useLoginClick" ist durch "useAutologin" ersetzt worden.
    'useLoginClick',
    // Die Selbst-Update-Pruefung wurde entfernt.
    'updateUrl', 'updateCheckOnStart',
    // Wurde nie gelesen - ein alter Rest aus der ersten Fassung.
    'lastAccountId',
  ];

  // Die Sicherung der Config lesen. Sie entsteht bei jedem Speichern
  // (config.json.bak) und ist die Rueckfallebene, wenn die Config
  // selbst kaputt ist.
  function leseConfigSicherung() {
    try {
      const p = configPath() + '.bak';
      if (!fs.existsSync(p)) return null;
      const roh = JSON.parse(fs.readFileSync(p, 'utf8'));
      if (!roh || typeof roh !== 'object') return null;
      return roh;
    } catch (e) { return null; }
  }


  return { loadConfig, configFehlerQuittieren, merkeAltenUserData, leereConfigCache };
}

module.exports = { registriere };
