// ============================================================
// Config: Pfade, Konfiguration, Verschluesselung
// ============================================================
// Ausgelagert aus main.js, damit die Datei uebersichtlich bleibt.
//
// Die Logik liegt jetzt in electron/config/:
//   pfade.js      die Pfade und die Standardwerte
//   laden.js      die Config laden und migrieren
//   sichern.js    die Config sichern (mit Rotation)
//   argumente.js  die Startargumente und die Verschluesselung
//   profile.js    die Profile der Konten
//   kopieren.js   das Kopieren der Dateien
//   konto.js      die Konto-Felder
//
// Wichtig: Diese Datei ist die FASSUNG. Sie bindet die Module
// zusammen und gibt alles weiter - damit der Rest des Programms
// nichts umstellen muss ("const { loadConfig } = require('./config')"
// funktioniert weiter).
//
// Die Module sprechen ueber das gemeinsame Objekt miteinander
// (siehe unten). So kennt keines das andere direkt.

const fs = require('fs');
const path = require('path');

// Die gemeinsamen Werte, die mehrere Module brauchen.
//
// Wichtig: Die Werte sind einmal hier und werden an die Module
// uebergeben. Ein Modul aendert sie nicht - es liest sie nur.
const _g = {
  // Aus pfade.js
  //
  // Wichtig: Das sind Funktionen. Der Pfad zur Config wird ueber
  // configPath() geholt - nicht ueber einen Wert.
  exeDir: null,
  preferredDataDir: null,
  dataDirPath: null,
  configPath: null,
  // Der Wert: die Standardwerte der Config.
  defaults: null,
  // Aus profile.js
  gw2LocalDir: null,
  profileDirPath: null,
  // Aus argumente.js
  encrypt: null,
  decrypt: null,
  // Aus kopieren.js
  copyChecked: null,
  pruefePlatzFrei: null,
  // Aus konto.js
  speichereKonto: null,
  setzeConfigFeld: null,
  // Aus laden.js - der Cache wird von beiden Modulen benutzt
  // (sichern.js leert ihn nach dem Schreiben).
  //
  // Wichtig: configGeaendert wird bewusst NICHT weitergegeben. Es
  // ist nur fuer die beiden Module zustaendig - von aussen wird es
  // nicht gebraucht.
  leereConfigCache: null,
  // Wichtig: Das Laden und Speichern der Config. Mehrere Module
  // brauchen es (konto.js, profile.js, argumente.js ...).
  //
  // Die kommen aus laden.js und sichern.js. Die Module laden.js und
  // sichern.js brauchen sie aber selbst - deshalb gibt es hier
  // KEINEN Zirkel: die Module importieren sie direkt (siehe unten
  // im require-Block).
  loadConfig: null,
  saveConfig: null,
};

// Die Module laden.
//
// Wichtig: Beim Neuladen von config.js muessen auch die Module
// neu geladen werden. Sie halten den Pfad zum Datenordner im Cache
// - sonst wuerde ein Test (oder ein Wechsel des
// PORTABLE_EXECUTABLE_DIR) im alten Ordner schreiben.
(function leereModulCache() {
  try {
    const ordner = path.join(__dirname, 'config');
    if (!fs.existsSync(ordner)) return;
    for (const name of fs.readdirSync(ordner)) {
      if (!name.endsWith('.js')) continue;
      const p = require.resolve(path.join(ordner, name));
      delete require.cache[p];
    }
  } catch (e) { /* egal */ }
})();

const vault = require('./vault');
// Beim Neuladen der Fassade (Tests) den Vault-Zustand frisch beginnen.
try { vault.zuruecksetzen(); } catch (e) { /* egal */ }

const pfade = require('./config/pfade');
const argumente = require('./config/argumente');
const kopieren = require('./config/kopieren');
const konto = require('./config/konto');
const profile = require('./config/profile');
const laden = require('./config/laden');
const sichern = require('./config/sichern');

// Die gemeinsamen Werte zuerst fuellen.
//
// Wichtig: Die Reihenfolge ist nicht beliebig. Ein Modul braucht
// die Werte, die ein anderes liefert:
//   pfade      -> configPath, die Defaults
//   argumente  -> die Verschluesselung
//   kopieren   -> das Kopieren der Dateien
//   profile    -> die GW2-Pfade
//   konto      -> braucht die GW2-Pfade (fuer die Profile)
//   laden      -> braucht die Defaults, den configPath und die Profile
//   sichern    -> braucht dasselbe
//
// Wichtig: profile.js muss VOR konto.js kommen. konto.js braucht
// gw2LocalDir - und die gibt es erst, wenn profile.js registriert
// wurde. Sonst ist sie null und der Aufruf scheitert mit
// "gw2LocalDir is not a function".
_g.exeDir = pfade.exeDir;
_g.preferredDataDir = pfade.preferredDataDir;
_g.dataDirPath = pfade.dataDirPath;
_g.configPath = pfade.configPath;
_g.defaults = pfade.DEFAULT_CONFIG;

const _argumente = argumente.registriere(_g);
_g.encrypt = _argumente.encryptText;
_g.decrypt = _argumente.decryptText;

const _kopieren = kopieren.registriere(_g);
_g.copyChecked = _kopieren.copyChecked;
_g.pruefePlatzFrei = _kopieren.pruefePlatzFrei;

// Die Profile zuerst - konto.js braucht die GW2-Pfade.
const _profile = profile.registriere(_g);
_g.gw2LocalDir = _profile.gw2LocalDir;
_g.profileDirPath = _profile.profileDirPath;

// Wichtig: laden.js und sichern.js kommen VOR konto.js.
// konto.js braucht loadConfig und saveConfig (beim Speichern eines
// Kontos) - die gibt es erst, wenn diese beiden Module da sind.
const _laden = laden.registriere(_g);
_g.leereConfigCache = _laden.leereConfigCache;
_g.loadConfig = _laden.loadConfig;

const _sichern = sichern.registriere(_g);
_g.saveConfig = _sichern.saveConfig;

const _konto = konto.registriere(_g);
_g.speichereKonto = _konto.speichereKonto;
_g.setzeConfigFeld = _konto.setzeConfigFeld;
module.exports = {
  // Aus pfade.js
  exeDir: pfade.exeDir,
  preferredDataDir: pfade.preferredDataDir,
  dataDirPath: pfade.dataDirPath,
  configPath: pfade.configPath,
  DEFAULT_CONFIG: pfade.DEFAULT_CONFIG,
  // Aus laden.js
  loadConfig: _laden.loadConfig,
  configFehlerQuittieren: _laden.configFehlerQuittieren,
  merkeAltenUserData: _laden.merkeAltenUserData,
  // Wichtig: Die Konten aus dem alten userData-Ordner uebernehmen.
  // Ohne sie meldete der Start "uebernehmKonten is not a function".
  uebernehmKonten: _sichern.uebernehmKonten,
  // Aus sichern.js
  saveConfig: _sichern.saveConfig,
  sichereBeimBeenden: _sichern.sichereBeimBeenden,
  listeSicherungen: _sichern.listeSicherungen,
  // Aus argumente.js
  splitArgs: _argumente.splitArgs,
  pruefeArgumente: _argumente.pruefeArgumente,
  encryptText: _argumente.encryptText,
  decryptText: _argumente.decryptText,
  textLesbar: _argumente.textLesbar,
  // Aus profile.js
  gw2LocalDir: _profile.gw2LocalDir,
  profileDirPath: _profile.profileDirPath,
  blishProfilKandidaten: _profile.blishProfilKandidaten,
  sichereBlishProfil: _profile.sichereBlishProfil,
  migrateProfiles: _profile.migrateProfiles,
  // Aus kopieren.js
  copyChecked: _kopieren.copyChecked,
  pruefePlatzFrei: _kopieren.pruefePlatzFrei,
  // Aus konto.js
  profilePath: _konto.profilePath,
  speichereKonto: _konto.speichereKonto,
  setzeConfigFeld: _konto.setzeConfigFeld,
  mergeKonten: _konto.mergeKonten,
  profilOhneKonto: _konto.profilOhneKonto,
  localDatPath: _konto.localDatPath,
  inQuietHours: _konto.inQuietHours,
  entschluessleKonten: _konto.entschluessleKonten,
  apiKeyFuer: _konto.apiKeyFuer,
  istGesperrt: vault.istGesperrt,
};
