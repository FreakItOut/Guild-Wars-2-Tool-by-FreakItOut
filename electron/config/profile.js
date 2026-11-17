// ============================================================
// PROFILE
// ============================================================
const fs = require('fs');
const os = require('os');
const path = require('path');
const { tMain } = require('../i18n');
const log = require('../logging');
const { groesseText, profilName } = require('../../js/gemeinsam.js');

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
  const encryptText = g.encrypt;
  const decryptText = g.decrypt;
  const copyChecked = g.copyChecked;
  const pruefePlatzFrei = g.pruefePlatzFrei;
  const speichereKonto = g.speichereKonto;
  const setzeConfigFeld = g.setzeConfigFeld;
  const leereConfigCache = g.leereConfigCache;
  const loadConfig = g.loadConfig;
  const saveConfig = g.saveConfig;



  // ---------------------------------------------------------------------------

  function gw2LocalDir() {
    const appdata = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    const inAppData = path.join(appdata, 'Guild Wars 2');
    const inDocs = path.join(os.homedir(), 'Documents', 'Guild Wars 2');
    // GW2 bevorzugt den Dokumente-Ordner, wenn dort eine Local.dat liegt
    if (fs.existsSync(path.join(inDocs, 'Local.dat'))) return inDocs;
    return inAppData;
  }

  // Archivordner fuer Profile: standardmaessig neben der EXE
  function profileDirPath() {
    return dataDirPath();
  }

  // Die Orte, an denen Blish HUD seine Einstellungen ablegt.
  //
  // Wichtig: es ist NICHT (nur) eine XML-Datei neben dem Programm.
  // Moderne Blish-Versionen schreiben ihre Einstellungen als
  // "settings.json" in den Benutzerordner (%APPDATA%\Blish HUD).
  // Die aeltere Datei "Blish HUD.xml" neben dem Programm ist die
  // XML-Dokumentation der Blish-Assembly (rund 400 kB) - die hat
  // das Tool jahrelang gesichert statt der echten Einstellungen.
  //
  // Deshalb werden alle bekannten Orte geprueft.
  function blishProfilKandidaten(blishExe) {
    const out = [];
    if (blishExe) {
      const ordner = path.dirname(blishExe);
      out.push(path.join(ordner, 'settings.json'));
      out.push(path.join(ordner, 'Blish HUD.xml'));
    }
    const appdata = process.env.APPDATA || '';
    if (appdata) {
      out.push(path.join(appdata, 'Blish HUD', 'settings.json'));
      out.push(path.join(appdata, 'Blish HUD', 'Blish HUD.xml'));
    }
    return out;
  }

  // Das Blish-HUD-Profil sichern.
  //
  // Blish legt seine Einstellungen in einer JSON-Datei im Benutzerordner
  // ab ("settings.json"). Faellt die kaputt oder wird sie versehentlich
  // geloescht, sind alle Anzeigen weg - und Blish startet mit den
  // Voreinstellungen. Das Tool sichert die Datei deshalb im selben
  // Ordner wie die GW2-Profile.
  //
  // Wichtig: die Sicherung wird nur ueberschrieben, wenn die Quelle
  // lesbar ist. Vorher wurde sie ungeprueft kopiert - eine kaputte
  // Datei hat die gute Sicherung ersetzt.
  function sichereBlishProfil(blishExe) {
    try {
      if (!blishExe) return { ok: false };
      const kandidaten = blishProfilKandidaten(blishExe);
      let quelle = '';
      for (const k of kandidaten) {
        try {
          if (fs.existsSync(k)) { quelle = k; break; }
        } catch (e) { /* weiter */ }
      }
      if (!quelle) return { ok: false, fehlt: true };
      // Pruefen, dass die Datei lesbar und nicht leer ist - eine kaputte
      // Datei darf die gute Sicherung nicht ersetzen.
      let groesse = 0;
      try { groesse = fs.statSync(quelle).size; } catch (e) { groesse = 0; }
      if (!groesse) return { ok: false, fehler: 'Die Blish-Datei ist leer.' };
      if (!fs.existsSync(profileDirPath())) fs.mkdirSync(profileDirPath(), { recursive: true });
      const ziel = path.join(profileDirPath(), 'blish-profil' + path.extname(quelle));
      fs.copyFileSync(quelle, ziel);
      return { ok: true, ziel, quelle };
    } catch (e) {
      return { ok: false, error: e && e.message };
    }
  }

  // Vorhandene Profile aus dem alten Ablageort ins Archiv uebernehmen.
  //
  // Wichtig: Die aktuelle Local.dat von GW2 wird hier NICHT als Profil
  // kopiert. Sie gehoert zu dem Konto, das gerade laeuft - ein neu
  // angelegtes Konto wuerde damit das Profil eines fremden Kontos
  // bekommen und sich mit dessen Konto anmelden.
  //
  // Fehlt fuer ein Konto das Profil, ist der Weg "Einrichten": der
  // Nutzer loggt sich einmal von Hand ein, beim Beenden wird das
  // Local.dat als Profil gesichert.
  function migrateProfiles(cfg, logToRenderer) {
    const legacy = path.join(process.env.APPDATA || '', 'Guild Wars 2');
    const archive = profileDirPath();
    let geaendert = false;
    for (const acc of cfg.accounts || []) {
      // Wichtig: der vergebene Profilname wird auch in die Config
      // geschrieben (siehe den Aufrufer). Sonst waere er bei jedem
      // Start wieder leer - die Karten zeigten dann "Kein Profil",
      // obwohl die Datei da ist.
      if (!acc.profileFile) { acc.profileFile = profilName(acc.name); geaendert = true; }
      const target = path.join(archive, acc.profileFile);
      if (fs.existsSync(target)) continue;

      // 1) gleichnamige Datei im alten Ablageort
      if (path.resolve(legacy) !== path.resolve(archive)) {
        const source = path.join(legacy, acc.profileFile);
        try {
          if (fs.existsSync(source)) {
            fs.mkdirSync(archive, { recursive: true });
            fs.copyFileSync(source, target);
            geaendert = true;
            if (logToRenderer) logToRenderer(acc.id, tMain('profile.migrated').replace('{file}', acc.profileFile));
          }
        }  catch (e) { /* existsSync wirft praktisch nie */ }
      }
    }
    // Sagt dem Aufrufer, ob er die Config schreiben muss.
    return geaendert;
  }

  return { gw2LocalDir, profileDirPath, blishProfilKandidaten, sichereBlishProfil, migrateProfiles };
}

module.exports = { registriere };
