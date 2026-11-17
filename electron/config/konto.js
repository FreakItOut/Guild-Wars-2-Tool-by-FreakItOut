// ============================================================
// KONTO
// ============================================================
const fs = require('fs');
const os = require('os');
const path = require('path');
// Wichtig: profilName bildet aus dem Kontonamen den Dateinamen
// des Profils. Ohne den Import war es "profilName is not defined".
const { profilName } = require('../../js/gemeinsam.js');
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
  const encryptText = g.encrypt;
  const decryptText = g.decrypt;
  const copyChecked = g.copyChecked;
  const pruefePlatzFrei = g.pruefePlatzFrei;
  const leereConfigCache = g.leereConfigCache;
  const loadConfig = g.loadConfig;
  const saveConfig = g.saveConfig;

  function profilePath(cfg, acc) {
    const name = path.basename(String((acc && acc.profileFile) || ''));
    if (!name || !/\.dat$/i.test(name)) {
      return path.join(profileDirPath(), profilName((acc && acc.name) || 'konto'));
    }
    return path.join(profileDirPath(), name);
  }

  // Aenderungen an einem Konto speichern.
  //
  // Wichtig: dabei wird die aktuelle Datei gelesen und nur das
  // betreffende Konto geaendert. Ein Start dauert sekundenlang
  // (65 MB kopieren, Prozessabfrage) - in dieser Zeit kann der Nutzer
  // die Konfiguration aendern. Wuerde der Start die alte Kopie
  // zurueckschreiben, waeren diese Aenderungen verloren.
  function speichereKonto(accountId, aenderungen) {
    const cfg = loadConfig();
    const acc = (cfg.accounts || []).find(a => a.id === accountId);
    if (!acc) return null;
    Object.assign(acc, aenderungen || {});
    saveConfig(cfg);
    return acc;
  }

  // Ein einzelnes Feld der Config aendern - ohne die uebrigen Werte
  // zu ueberschreiben.
  function setzeConfigFeld(name, wert) {
    const cfg = loadConfig();
    cfg[name] = wert;
    saveConfig(cfg);
    return cfg;
  }

  // Die Felder eines Kontos, die nur der Hauptprozess schreibt.
  //
  // Der Renderer haelt eine eigene Kopie der Konten und laedt sie
  // nur bei certain Ereignissen neu. Nach einem Absturz zum Beispiel
  // bleibt sein Stand alt. Schickt er dann sein ganzes accounts-Array
  // zurueck, wuerde die Spielzeit dieser Sitzung wieder auf den alten
  // Stand gesetzt - die Heatmap waere leer.
  //
  // Deshalb werden diese Felder beim Zusammenfuehren immer aus der
  // Datei genommen und nie aus dem Renderer.
  const HISTORIE_FELDER = [
    'playMinutes', 'playHistory', 'lastSession',
    'lastPid', 'lastPlayed', 'lastLogin', 'loginRetries', 'createdAt',
    // Die Profilgroesse, der Zeitpunkt der letzten Sicherung und die
    // Profildatei gehoeren dem Hauptprozess.
    'profileSize', 'profileSavedAt',
  ];

  // Die Konten des Renderers mit der Datei zusammenfuehren.
  //
  // "alt" sind die Konten aus der Datei, "neu" die aus dem Renderer.
  // Ein Konto, das es in beiden gibt, uebernimmt die Felder, die der
  // Nutzt pflegt (Name, E-Mail, Notiz, Charakter) aus dem Renderer und
  // die Historie aus der Datei. Konten, die nur im Renderer stehen,
  // sind neu. Konten, die nur in der Datei stehen, werden uebernommen
  // - sonst wuerde ein Konto verschwinden, das der Renderer nicht
  // kennt.
  //
  // Wichtig: die Liste bestimmt, welche Konten es gibt. Ein Konto, das
  // der Renderer nicht mehr schickt, wird entfernt - so funktioniert
  // das Loeschen eines Kontos.
  function mergeKonten(alt, neu) {
    const dateiKonten = new Map((alt || []).map(a => [a.id, a]));
    const ergebnis = [];
    const gesehen = new Set();
    for (const a of (neu || [])) {
      if (!a || !a.id) continue;
      gesehen.add(a.id);
      const altAcc = dateiKonten.get(a.id);
      if (!altAcc) {
        // Ein neues Konto - so uebernehmen, wie es kommt.
        ergebnis.push({ ...a });
        continue;
      }
      const gemischt = { ...altAcc, ...a };
      for (const f of HISTORIE_FELDER) {
        if (altAcc[f] !== undefined) gemischt[f] = altAcc[f];
      }
      ergebnis.push(gemischt);
    }
    // Konten, die es in der Datei gibt, aber nicht im Renderer - die
    // bleiben erhalten. Sonst wuerde ein Konto weg sein, nur weil der
    // Renderer einen alten Stand hat.
    for (const a of (alt || [])) {
      if (!a || !a.id || gesehen.has(a.id)) continue;
      ergebnis.push({ ...a });
    }
    return ergebnis;
  }

  // Passt die neue Local.dat zum gespeicherten Profil, oder hat GW2 sie
  // ohne den gespeicherten Account neu angelegt?
  //
  // Anhaltspunkt ist die Groesse: eine Local.dat mit Konto ist rund
  // dreimal so gross wie eine frisch angelegte ohne Konto (gemessen:
  // 65 MB mit Konto, 23 MB ohne). Legt GW2 eine deutlich kleinere Datei
  // an, fehlt der Account darin.
  //
  // Wichtig: Ein altes, aber vollstaendiges Profil ist harmlos - ein
  // kontofreies nicht. Deshalb wird in dem Fall das vorhandene Profil
  // behalten und nicht ueberschrieben.
  const PROFIL_MINDEST_GROESSE = 0.6;

  function profilOhneKonto(neueGroesse, alteGroesse) {
    if (!alteGroesse || alteGroesse <= 0) return false;
    if (!neueGroesse || neueGroesse <= 0) return true;
    return neueGroesse < alteGroesse * PROFIL_MINDEST_GROESSE;
  }

  function localDatPath(cfg) {
    return path.join(gw2LocalDir(), 'Local.dat');
  }

  // Liegt die aktuelle Uhrzeit in den Ruhezeiten?
  //
  // Wichtig: das Zeitfenster darf ueber Mitternacht gehen (22:00 bis
  // 08:00). Ein einfacher Vergleich "from <= now <= to" waere dort
  // immer falsch.
  function inQuietHours(cfg, jetzt) {
    try {
      if (!cfg || cfg.quietHoursEnabled !== true) return false;
      const parse = (s) => {
        const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '').trim());
        if (!m) return null;
        const h = Number(m[1]);
        const mi = Number(m[2]);
        if (h < 0 || h > 23 || mi < 0 || mi > 59) return null;
        return h * 60 + mi;
      };
      const von = parse(cfg.quietHoursFrom);
      const bis = parse(cfg.quietHoursTo);
      if (von === null || bis === null || von === bis) return false;
      const d = jetzt instanceof Date ? jetzt : new Date();
      const jetztMin = d.getHours() * 60 + d.getMinutes();
      return von < bis
        ? (jetztMin >= von && jetztMin < bis)
        : (jetztMin >= von || jetztMin < bis);
    } catch (e) {
      return false;
    }
  }

  // Nach dem Start: Fenstertitel setzen und Fenster optional platzieren.
  // Der Titel macht mehrere GW2-Instanzen im Alt-Tab unterscheidbar.
  //
  // Der Startweg (Spawn, Fenstertitel, Fensterplatzierung) liegt in
  // launch.js und main.js - hier steht nur die Konfiguration.

  // Entschlüsselt die API-Schlüssel der Konten für den Renderer.
  // Die Datei behält nur apiKeyEnc; der Klartext lebt nur im Speicher.
  function entschluessleKonten(cfg) {
    if (!cfg || !Array.isArray(cfg.accounts)) return cfg;
    cfg.accounts = cfg.accounts.map(a => {
      if (!a || !a.apiKeyEnc) return a;
      const key = decryptText(a.apiKeyEnc);
      return key ? { ...a, apiKey: key } : a;
    });
    return cfg;
  }

  // Der Schlüssel eines Kontos, sonst der globale Schlüssel.
  function apiKeyFuer(cfg, accountId) {
    const id = String(accountId || '');
    if (id) {
      const a = (cfg.accounts || []).find(x => x.id === id);
      if (a && a.apiKeyEnc) {
        const k = decryptText(a.apiKeyEnc);
        if (k) return k;
      }
    }
    return cfg.apiKeyEnc ? decryptText(cfg.apiKeyEnc) : String(cfg.apiKey || '');
  }


  return { profilePath, speichereKonto, setzeConfigFeld, mergeKonten, profilOhneKonto, localDatPath, inQuietHours, entschluessleKonten, apiKeyFuer };
}

module.exports = { registriere };
