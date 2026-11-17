// ============================================================
// KOPIEREN
// ============================================================
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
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
  const speichereKonto = g.speichereKonto;
  const setzeConfigFeld = g.setzeConfigFeld;
  const leereConfigCache = g.leereConfigCache;
  const loadConfig = g.loadConfig;
  const saveConfig = g.saveConfig;


  // Datei kopieren und dabei pruefen, ob wirklich alles angekommen ist.
  //
  // Warum das wichtig ist: GW2 sperrt Local.dat, solange es laeuft bzw.
  // herunterfaehrt. Ein Kopierversuch in diesem Moment schlaegt fehl - und wenn
  // das stillschweigend geschluckt wird, ist das Profil beim naechsten Start
  // veraltet oder unvollstaendig. Genau das fuehrt zu "-autologin
  // funktioniert manchmal".
  //
  // skipWennIdentisch: Local.dat ist 65 MB. Wurde sie seit dem letzten
  // Speichern nicht geaendert, waere das Kopieren reine Zeitverschwendung
  // (gut eine Sekunde pro Start). Deshalb vorab vergleichen und in dem
  // Fall gar nicht erst kopieren.
  //
  // Wichtig: Der Vergleich darf nicht allein ueber Groesse und Aenderungs-
  // zeit laufen. Eine Datei, die GW2 kurz nach dem letzten Sichern
  // aendert, hat oft dieselbe Groesse und einen aehnlichen Zeitstempel -
  // sie wuerde dann stillschweigend nicht gesichert. Deshalb wird der
  // Inhalt gehasht.
  // Kurzer Fingerabdruck einer Datei. Beruecksichtigt die Groesse und
  // einen Hash ueber den Inhalt - nur so ist sicher, dass eine
  // geaenderte Datei auch erkannt wird.
  //
  // Wichtig: die Datei wird STREAMING gelesen, nicht blockierend. Local.dat
  // ist 65 MB; beim Beenden einer Sitzung wurden zweimal (Quelle und
  // Ziel) synchron gelesen und gehasht - die Oberflaeche, das Tray und
  // die Fensterfuehrung standen dabei mehrere Sekunden still. Der
  // Kommentar "asynchron: blockiert den Hauptprozess nicht" galt nur
  // fuer die Warteschleife, nicht fuer den Vergleich.
  const crypto = require('crypto');
  // Zentrales Protokoll fuer Fehler, die frueher still
  // verschluckt wurden.
  const log = require('../logging');

  async function dateiFingerabdruck(pfad) {
    const st = await fs.promises.stat(pfad);
    const hash = crypto.createHash('sha1');
    await new Promise((resolve, reject) => {
      const strom = fs.createReadStream(pfad, { highWaterMark: 1024 * 1024 });
      strom.on('data', d => hash.update(d));
      strom.on('end', () => resolve());
      strom.on('error', reject);
    });
    // Wichtig: der Zeitstempel gehoert NICHT in den Fingerabdruck.
    // Sonst waeren zwei Dateien mit gleichem Inhalt verschieden, nur
    // weil sie zu verschiedenen Zeiten geschrieben wurden - das
    // Profile wuerde dann jedes Mal neu kopiert, ohne dass sich
    // etwas geaendert hat.
    return st.size + ':' + hash.digest('hex');
  }

  // Vor dem Kopieren pruefen, ob ueberhaupt genug Platz da ist.
  //
  // Die Profile sind je rund 65 MB. Ohne diese Pruefung brach die Kopie
  // bei voller Platte mitten im Schreiben ab - der Nutzer sah nur eine
  // unverstaendliche Fehlermeldung. statfs ist erst ab Node 18 dabei;
  // fehlt es, wird die Pruefung einfach uebersprungen.
  function pruefePlatzFrei(dst, benoetigt) {
    let frei = -1;
    try {
      if (typeof fs.statfsSync === 'function') {
        const st = fs.statfsSync(path.dirname(dst));
        frei = Number(st.bavail) * Number(st.bsize);
      }
    } catch (e) { frei = -1; }
    // 10 MB Luft lassen - die Datei waechst waehrend des Kopierens nicht,
    // aber andere Programme schreiben parallel.
    if (frei >= 0 && frei < Number(benoetigt || 0) + 10 * 1024 * 1024) {
      throw new Error(tMain('err.noSpace').replace('{frei}', String(Math.max(0, Math.round(frei / 1024 / 1024)))));
    }
  }

  // Eine Datei kopieren und pruefen, ob sie vollstaendig angekommen ist.
  //
  // Asynchron: das Warten zwischen den Versuchen blockiert den
  // Hauptprozess nicht. Vorher stand hier eine Warteschleife
  // ("while (Date.now() < until)") - bis zu 8 Versuche mit je 400 ms
  // blockierten die Oberflaege, das Tray und die Fensterfuehrung fuer
  // mehrere Sekunden. Jetzt laeuft der Wartetimer im Hintergrund.
  async function copyChecked(src, dst, tries, skipWennIdentisch) {
    if (skipWennIdentisch) {
      try {
        const a = fs.statSync(src);
        const b = fs.statSync(dst);
        // Nur ueberspringen, wenn der Inhalt wirklich identisch ist.
        // Der Vergleich allein ueber Groesse und Zeitstempel fuehrt dazu,
        // dass ein geaendertes Profil nicht gesichert wird - auch wenn
        // das Ziel spaeter angefasst wurde.
        if (a.size === b.size
          && await dateiFingerabdruck(src) === await dateiFingerabdruck(dst)) {
          return { ok: true, size: a.size, tries: 0, unveraendert: true };
        }
      } catch (e) { /* Datei fehlt oder ist gesperrt -> normal kopieren */ }
    }
    tries = tries || 8;
    let lastErr = null;
    for (let i = 1; i <= tries; i++) {
      // Wichtig: erst in eine Datei daneben kopieren, dann umbenennen.
      //
      // Ein direktes Kopieren auf die Zieldatei hinterlaesst bei einem
      // Abbruch (Stromausfall, "Task-Manager: Beenden") eine
      // abgeschnittene Datei - und die gilt beim naechsten Start als
      // "vorhanden". Das Profil waere dann zerstoert.
      // Wichtig: der Name enthaelt die PID. Zwei gleichzeitige Starts
      // benutzen dieselbe Local.dat - mit einem festen Temporaer-Namen
      // wuerden sie in dieselbe Datei schreiben und sich gegenseitig
      // die Datei zerstoeren.
      const tmp = dst + '.' + process.pid + '.tmp';
      try {
        const before = fs.statSync(src).size;
        pruefePlatzFrei(dst, before);
        // Wichtig: asynchron kopieren. copyFileSync blockiert den
      // Hauptprozess - bei 65 MB (das Local.dat) friert die
      // Oberflaeche dabei sichtbar ein.
      await fs.promises.copyFile(src, tmp);
        const after = fs.statSync(tmp).size;
        if (before !== after) throw new Error(tMain('err.incomplete').replace('{after}', after).replace('{before}', before));
        // Und umbenennen - das ist atomar. Auf Windows ersetzt
        // MoveFileEx die Zieldatei; ein vorheriges Loeschen wuerde nur
        // ein Fenster ohne Local.dat erzeugen.
        try {
          fs.renameSync(tmp, dst);
        } catch (e) {
          // Manche Dateisysteme erlauben das Ersetzen nicht. Dann der
          // alte Weg - aber nur als Rueckfall.
          try { if (fs.existsSync(dst)) fs.unlinkSync(dst); } catch (e2) { /* egal */ }
          fs.renameSync(tmp, dst);
        }
        return { ok: true, size: after, tries: i };
      } catch (e) {
        lastErr = e;
        // Die Resteildatei wegraeumen - sonst liegt sie beim naechsten
        // Versuch im Weg.
        try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); }  catch (e2) { /* existsSync wirft praktisch nie */ }
        // GW2 braucht einen Moment zum Freigeben der Datei.
        // Das Warten darf den Hauptprozess nicht blockieren.
        await new Promise(r => setTimeout(r, 400));
      }
    }
    return { ok: false, error: lastErr ? lastErr.message : tMain('err.unknown'), tries };
  }

  // Der Pfad der Profil-Datei eines Kontos.
  //
  // Wichtig: der Name kommt aus dem Renderer (Freitextfeld). Ohne
  // Pruefung koennte "..\..\Windows\System32\config" aus dem
  // Profilordner herausfuehren - das Tool wuerde dort Dateien lesen,
  // kopieren oder loeschen. Deshalb wird nur der Dateiname
  // uebernommen, und der muss auf ".dat" enden.
  /**
   * Den Profilpfad eines Kontos bestimmen.
   *
   * @param {Gw2Config} cfg die Konfiguration
   * @param {Gw2Account} acc das Konto
   * @returns {string} der Pfad zur Local.dat
   */

  return { copyChecked, pruefePlatzFrei };
}

module.exports = { registriere };
