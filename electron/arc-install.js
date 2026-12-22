// ============================================================
// ArcDPS-Sicherinstallation
// ============================================================
// Installation von ArcDPS aus der offiziellen Quelle mit
// Bestätigungsdialog, Sicherung der alten DLL und SHA256-Prüfsumme.
const fs = require('fs');
const path = require('path');
const https = require('https');
const crypto = require('crypto');
const { dialog } = require('electron');
const { loadConfig, setzeConfigFeld } = require('./config');
const { tMain } = require('./i18n');
// Zentrales Protokoll fuer Fehler, die frueher still
// verschluckt wurden.
const log = require('./logging');


const ARCDPS_URL = 'https://www.deltaconnected.com/arcdps/x64/d3d11.dll';

// Eine Datei von einer festen HTTPS-Adresse laden. Redirects werden
// verfolgt, die Größe ist begrenzt.
function ladeDatei(url, ziel, versuche) {
  return new Promise((resolve, reject) => {
    const rest = (versuche === undefined) ? 3 : versuche;
    let req = null;
    try {
      req = https.get(url, {
        headers: { 'User-Agent': 'Guild-Wars-2-Tool-by-FreakItOut' },
        timeout: 30000,
      }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          if (rest <= 0) { reject(new Error('zu viele Weiterleitungen')); return; }
          ladeDatei(res.headers.location, ziel, rest - 1).then(resolve, reject);
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error('HTTP ' + res.statusCode));
          return;
        }
        const max = 30 * 1024 * 1024;
        const len = Number(res.headers['content-length']) || 0;
        if (len > max) { res.resume(); reject(new Error('Datei ist zu groß')); return; }
        const out = fs.createWriteStream(ziel, { mode: 0o600 });
        let groesse = 0;
        res.on('data', (c) => {
          groesse += c.length;
          if (groesse > max) {
            try { req.destroy(); }  catch (e) { log.trotz(e, 'arc-install.laden'); }
            try { out.destroy(); }  catch (e) { log.trotz(e, 'arc-install.laden'); }
            try { fs.unlinkSync(ziel); }  catch (e) { log.trotz(e, 'arc-install.laden'); }
            reject(new Error('Datei ist zu groß'));
          }
        });
        res.pipe(out);
        out.on('finish', () => out.close(() => resolve({ groesse })));
        out.on('error', reject);
      });
    } catch (e) { reject(e); return; }
    req.on('error', reject);
    req.on('timeout', () => { try { req.destroy(); }  catch (e) { log.trotz(e, 'arc-install.schreiben'); } reject(new Error('Zeitüberschreitung')); });
  });
}

function sha256(datei) {
  try {
    return crypto.createHash('sha256').update(fs.readFileSync(datei)).digest('hex');
  } catch (e) { return ''; }
}

// ArcDPS sicher installieren: feste offizielle URL, Bestätigung,
// Sicherung der alten Datei, kein Löschen anderer Dateien.
async function installiereArcdps() {
  const cfg = loadConfig();
  const spiel = String(cfg.gw2Exe || '');
  if (!spiel || !fs.existsSync(spiel)) {
    return { ok: false, error: tMain('addons.noGw2') };
  }
  const bin = path.join(path.dirname(spiel), 'bin64');
  const ziel = path.join(bin, 'd3d11.dll');
  // Sicherheitsnetz: der Zielpfad muss wirklich im bin64-Ordner liegen.
  if (path.dirname(path.resolve(ziel)) !== path.resolve(bin)) {
    return { ok: false, error: 'ungültiger Zielpfad' };
  }
  const frage = dialog.showMessageBoxSync({
    type: 'warning',
    buttons: [tMain('addons.cancel'), tMain('addons.installNow')],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
    title: tMain('addons.installTitle'),
    message: tMain('addons.installMessage'),
    detail: tMain('addons.installDetail').replace('{path}', ziel),
  });
  if (frage !== 1) return { ok: false, abgebrochen: true };
  const tmp = ziel + '.download';
  try {
    fs.mkdirSync(bin, { recursive: true });
    await ladeDatei(ARCDPS_URL, tmp);
    const st = fs.statSync(tmp);
    if (!st.size || st.size > 30 * 1024 * 1024) throw new Error('ungültige Dateigröße');
    let backup = '';
    if (fs.existsSync(ziel)) {
      backup = ziel + '.bak-' + new Date().toISOString().replace(/[:.]/g, '-');
      fs.copyFileSync(ziel, backup);
    }
    // Windows kann eine vorhandene DLL nicht immer direkt ersetzen.
    // Erst kopieren, dann die temporäre Datei entfernen. Schlägt das
    // Kopieren fehl, bleibt die Sicherung liegen.
    fs.copyFileSync(tmp, ziel);
    try { fs.unlinkSync(tmp); }  catch (e) { log.trotz(e, 'arc-install.installieren'); }
    // Die Pruefsumme merken. Ohne Sollwert kann das Tool die Datei nicht
    // "verifizieren" - aber es kann melden, wenn sich die DLL aendert.
    // Das ist der einzige Hinweis auf einen kompromittierten Download
    // (HTTPS allein schuetzt nicht gegen den Server selbst).
    const neu = sha256(ziel);
    let vorher = '';
    try { vorher = String(loadConfig().arcdpsSha256 || ''); } catch (e) { /* egal */ }
    try { setzeConfigFeld('arcdpsSha256', neu); } catch (e) { /* egal */ }
    const geaendert = !!(vorher && vorher !== neu);
    if (geaendert) {
      log.logHinweis('arc-install.installieren', 'ArcDPS-DLL geaendert: ' + neu);
    }
    return { ok: true, pfad: ziel, backup, sha256: neu, groesse: st.size, geaendert, vorher };
  } catch (e) {
    try { fs.unlinkSync(tmp); }  catch (e2) { log.trotz(e2, 'arc-install.installieren'); }
    return { ok: false, error: e.message };
  }
}

module.exports = {
  ladeDatei, sha256, installiereArcdps, ARCDPS_URL,
  aktualisiereArcdps: (optionen) => require('./addons-update').aktualisiereArcdps(optionen),
};
