// ============================================================
// Blish HUD: Status und Profil-Sicherung
// ============================================================
// Ausgelagert aus ipc.js. Die beiden Handler dort waren zusammen
// rund 70 Zeilen - und ipc.js ist mit ueber 1.400 Zeilen ohnehin
// die groesste Datei des Projekts.
//
// Wichtig: hier wird nur gelesen und gesichert. Es wird kein
// Blish HUD gestartet und keine fremde Datei angefasst.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { loadConfig, profileDirPath, blishProfilKandidaten } = require('./config');

// Das gesicherte Blish-Profil zurueckspielen.
function profilZurueckspielen() {
  try {
    const cfg = loadConfig();
    if (!cfg.blishExe) return { ok: false, fehler: 'kein Blish-Pfad hinterlegt' };
    // Wichtig: die Sicherung kann unter verschiedenen Namen liegen
    // (settings.json oder Blish HUD.xml) - je nachdem, was gefunden
    // wurde. Der Pfad steht in der Sicherungsdatei selbst.
    const archiv = profileDirPath();
    let quelle = '';
    try {
      for (const name of fs.readdirSync(archiv)) {
        if (/^blish-profil\./i.test(name)) { quelle = path.join(archiv, name); break; }
      }
    } catch (e) { /* Ordner fehlt */ }
    if (!quelle) return { ok: false, fehler: 'keine Sicherung vorhanden' };
    // Wohin gehoert sie? An den Ort, an dem Blish sie erwartet.
    const kandidaten = blishProfilKandidaten(cfg.blishExe);
    let ziel = kandidaten[0] || '';
    // Wenn die Quelle eine XML-Datei war, wird sie auch als XML
    // zurueckgespielt.
    if (/\.xml$/i.test(quelle)) {
      const xml = kandidaten.find(k => /\.xml$/i.test(k));
      if (xml) ziel = xml;
    }
    if (!ziel) return { ok: false, fehler: 'kein Zielpfad gefunden' };
    // Die aktuelle Datei noch sichern - falls die Zuruecksetzung das
    // Falsche war.
    let gesichert = '';
    try {
      if (fs.existsSync(ziel)) {
        gesichert = ziel + '.bak';
        fs.copyFileSync(ziel, gesichert);
      }
    } catch (e) { /* die Sicherung ist nur ein Extra */ }
    fs.copyFileSync(quelle, ziel);
    return { ok: true, ziel, gesichert };
  } catch (e) {
    return { ok: false, fehler: e.message };
  }
}

// Den Blish-Status lesen.
//
// Wichtig: die haeufigste Blish-Frage ist "wird mein HUD geladen?" -
// und bisher gab es darauf keine Antwort, nur eine Log-Zeile.
function info() {
  try {
    const cfg = loadConfig();
    const out = { installiert: false, laeuft: false, pfad: cfg.blishExe || '', settingsPfad: '', module: [], sprache: '' };
    if (!cfg.blishExe || !fs.existsSync(cfg.blishExe)) return out;
    out.installiert = true;
    // Laeuft es?
    //
    // Wichtig: hier wurde vorher execFileSync benutzt, importiert war
    // aber nur execFile. Der ReferenceError landete im catch - "laeuft"
    // war deshalb IMMER false, auch bei laufendem Blish HUD.
    try {
      const ps = "Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -like 'Blish*' } | ForEach-Object { $_.Id }";
      const r = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps],
        { encoding: 'utf8', windowsHide: true, timeout: 8000 });
      out.laeuft = String(r || '').trim().split(/\r?\n/).filter(Boolean).length > 0;
    } catch (e) { /* dann eben unbekannt */ }
    // Die Einstellungen lesen (defensiv - die Datei kann kaputt sein).
    try {
      for (const k of blishProfilKandidaten(cfg.blishExe)) {
        if (!/\.json$/i.test(k) || !fs.existsSync(k)) continue;
        const inhalt = JSON.parse(fs.readFileSync(k, 'utf8'));
        out.settingsPfad = k;
        if (Array.isArray(inhalt.Modules)) {
          out.module = inhalt.Modules.filter(Boolean).map(m => (typeof m === 'string') ? m : (m && m.Name) || '').filter(Boolean);
        }
        if (inhalt.Language) out.sprache = String(inhalt.Language);
        break;
      }
    } catch (e) { /* kaputte Datei - ignorieren */ }
    return out;
  } catch (e) {
    return { installiert: false, laeuft: false, fehler: e.message };
  }
}

module.exports = { info, profilZurueckspielen };
