// ============================================================
// ARGUMENTE
// ============================================================
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
// Wichtig: safeStorage wird fuer die Verschluesselung der
// Zugangsdaten benutzt. Der Zugriff laeuft ueber vault.js, damit
// derselbe (auch im Test gemockte) safeStorage wie beim Vault benutzt
// wird. In Node ist safeStorage nicht verfuegbar.
const { holeSafeStorage } = require('../vault');
const { tMain } = require('../i18n');
const log = require('../logging');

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
  const copyChecked = g.copyChecked;
  const pruefePlatzFrei = g.pruefePlatzFrei;
  const speichereKonto = g.speichereKonto;
  const setzeConfigFeld = g.setzeConfigFeld;
  const leereConfigCache = g.leereConfigCache;
  const loadConfig = g.loadConfig;
  const saveConfig = g.saveConfig;


  // ============================================================
  // Startargumente
  // ============================================================
  // Die Argumentliste und ihre Pruefung liegen im Hauptprozess, damit
  // Renderer und Hauptprozess dieselbe Zerlegung benutzen. Vorher gab
  // es zwei Kopien - und die waren schon auseinandergelaufen: der
  // Hauptprozess nutzte eine Regex, der Renderer eine Zeichen-fuer-
  // Zeichen-Zerlegung. Ein Tippfehler in einer Kopie waere still-
  // schweigend wirkungslos geblieben.

  // Zerteilt eine Argumentliste. Werte in Anfuehrungszeichen bleiben
  // zusammen, andere Leerzeichen trennen.
  /**
   * Eine Argumentliste an Leerzeichen splitten.
   *
   * Anfuehrungszeichen halten Werte zusammen: 'a "b c" d' ergibt
   * ['a', 'b c', 'd'].
   *
   * @param {string} str die Argumentliste
   * @returns {string[]} die einzelnen Argumente
   */
  function splitArgs(str) {
    const teile = [];
    let aktuell = '';
    let inAnfuehrung = false;
    for (const ch of String(str || '')) {
      if (ch === '"') { inAnfuehrung = !inAnfuehrung; continue; }
      if (!inAnfuehrung && /\s/.test(ch)) {
        if (aktuell) { teile.push(aktuell); aktuell = ''; }
        continue;
      }
      aktuell += ch;
    }
    if (aktuell) teile.push(aktuell);
    return teile;
  }

  // Argumente, die das Tool selbst setzt - der Nutzer soll sie nicht
  // doppelt angeben.
  const VON_TOOL = ['-autologin', '-provider', '-email', '-password'];

  // Bekannte GW2-Startargumente.
  const BEKANNT = [
    // Fenster
    '-windowed', '-fullscreen', '-borderless', '-windowwidth', '-windowheight',
    // Grafik
    '-fps', '-novsync', '-noverify', '-opengl', '-d3d11', '-d3d9', '-dx9',
    '-nohardware', '-highdetail', '-m32', '-preferreddriver',
    // Darstellung
    '-uispanallmonitors', '-autores', '-screen', '-size', '-nomusic', '-nosound',
    '-sound', '-stereo', '-nolimit', '-brightness', '-gamma', '-nocrashreport',
    // Technik
    '-maploadinfo', '-log', '-logfile', '-v2', '-v', '-end', '-flush',
    '-sharearchive', '-bmp', '-useoldfov',
    '-forwardrenderer', '-deferred', '-32bit', '-64bit',
    // Blish / Module
    '-blish', '-module', '-ignorecoherentgpucrash',
    // Sonstiges
    '-help', '-version', '-rebuild',
  ];

  // Prueft eine Argumentliste.
  //   unbekannt - Argumente, die GW2 nicht kennt (Tippfehler)
  //   doppelt  - Argumente, die das Tool selbst setzt
  //   anzahl   - Anzahl der Argumente
  /**
   * Pruefen, ob eine Argumentliste nur bekannte Argumente enthaelt.
   *
   * @param {string} text die Argumentliste
   * @returns {{unbekannt: string[], doppelt: string[], anzahl: number}} das Ergebnis
   */
  function pruefeArgumente(text) {
    const erlaubt = new Set(BEKANNT);
    const verboten = new Set(VON_TOOL);
    const unbekannt = [];
    const doppelt = [];
    const gesehen = new Set();

    const teile = splitArgs(text);
    for (const teil of teile) {
      if (!teil.startsWith('-')) continue;   // Werte wie "60" bei -fps 60
      const name = teil.split('=')[0].toLowerCase();
      if (verboten.has(name)) { doppelt.push(name); continue; }
      if (!erlaubt.has(name)) {
        if (!gesehen.has(name)) { unbekannt.push(teil); gesehen.add(name); }
      }
    }
    return { unbekannt, doppelt, anzahl: teile.length };
  }

  /**
   * Einen Text verschluesseln.
   *
   * Nutzt die Electron-SafeStorage, sofern verfuegbar. Ohne
   * Verschluesselung wird nichts zurueckgegeben - der Aufrufer muss
   * das pruefen (sonst wuerde das Klartext-Passwort gespeichert).
   *
   * @param {string} text der zu verschluesselnde Text
   * @returns {string} Base64 des Chiffrats oder '' bei Fehlern
   */
  function encryptText(text) {
    if (!text) return null;
    try {
      const safeStorage = holeSafeStorage();
      if (!safeStorage || !safeStorage.isEncryptionAvailable()) return null;
      const enc = safeStorage.encryptString(text);
      if (!enc) return null;
      return Buffer.isBuffer(enc) ? enc.toString('base64') : Buffer.from(enc).toString('base64');
    } catch (e) { return null; }
  }

  /**
   * Einen Text entschluesseln.
   *
   * @param {string} b64 Base64 des Chiffrats
   * @returns {string} der Klartext oder '' bei Fehlern
   */
  function decryptText(b64) {
    if (!b64) return '';
    try {
      const safeStorage = holeSafeStorage();
      if (!safeStorage || !safeStorage.isEncryptionAvailable()) return '';
      return safeStorage.decryptString(Buffer.from(b64, 'base64'));
    } catch (e) { return ''; }
  }

  // Kann ein verschluesselter Wert noch gelesen werden?
  //
  // Wichtig: Electron bindet die Windows-Verschluesselung (DPAPI) an den
  // userData-Ordner. Wird die App umbenannt (der Ordner liegt dann unter
  // einem anderen Namen), laesst sich der alte Wert nicht mehr lesen -
  // ohne Fehlermeldung.
  //
  // Deshalb wird hier geprueft, ob der Wert noch entzuschluesseln ist.
  // Sonst zeigt die App "Passwort gespeichert", obwohl das Passwort
  // eigentlich weg ist.
  function textLesbar(enc) {
    if (!enc) return false;
    const klartext = decryptText(enc);
    return !!klartext;
  }

  return { splitArgs, pruefeArgumente, encryptText, decryptText, textLesbar };
}

module.exports = { registriere };
