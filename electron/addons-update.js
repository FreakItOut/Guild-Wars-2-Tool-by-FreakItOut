// ============================================================
// AddOn-Updater (ArcDPS und Blish HUD)
// ============================================================
// Laedt nur von offiziellen Quellen, prueft Pruefsummen, sichert die
// vorhandene Datei nach <.bak> und rollt bei Fehlern zurueck.
// Netzwerk und Dateioperationen sind injizierbar (Tests ohne Netz).
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const https = require('https');
const { spawn } = require('child_process');
const log = require('./logging');

const ARCDPS_URL = 'https://www.deltaconnected.com/arcdps/x64/d3d11.dll';
const ARCDPS_MD5_URL = 'https://www.deltaconnected.com/arcdps/x64/d3d11.dll.md5sum';
const BLISH_RELEASES_URL = 'https://api.github.com/repos/blish-hud/Blish-HUD/releases/latest';

function holeText(url, opts) {
  const o = opts || {};
  const timeoutMs = Number.isFinite(Number(o.timeoutMs)) ? Number(o.timeoutMs) : 8000;
  return new Promise((resolve) => {
    let erledigt = false;
    const fertig = (wert) => { if (!erledigt) { erledigt = true; resolve(wert); } };
    let req = null;
    try {
      req = https.get(url, {
        headers: { 'User-Agent': 'Guild-Wars-2-Tool-by-FreakItOut' },
        timeout: timeoutMs,
      }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          holeText(res.headers.location, o).then(fertig);
          return;
        }
        if (res.statusCode !== 200) { res.resume(); fertig(null); return; }
        let d = '';
        res.on('data', (c) => { if (d.length < 400000) d += c; });
        res.on('end', () => fertig(d));
      });
    } catch (e) { fertig(null); return; }
    req.on('error', () => fertig(null));
    req.on('timeout', () => { try { req.destroy(); } catch (e) { /* egal */ } fertig(null); });
  });
}

function holeJson(url, opts) {
  return holeText(url, opts).then((text) => {
    if (!text) return null;
    try { return JSON.parse(text); } catch (e) { return null; }
  });
}

function ladeDatei(url, ziel, optionen) {
  const o = optionen || {};
  const maxBytes = Number(o.maxBytes) > 0 ? Number(o.maxBytes) : 150 * 1024 * 1024;
  const timeoutMs = Number.isFinite(Number(o.timeoutMs)) ? Number(o.timeoutMs) : 30000;
  return new Promise((resolve, reject) => {
    let req = null;
    try {
      req = https.get(url, {
        headers: { 'User-Agent': 'Guild-Wars-2-Tool-by-FreakItOut' },
        timeout: timeoutMs,
      }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          fs.mkdirSync(path.dirname(ziel), { recursive: true });
          ladeDatei(res.headers.location, ziel, o).then(resolve, reject);
          return;
        }
        if (res.statusCode !== 200) { res.resume(); reject(new Error('HTTP ' + res.statusCode)); return; }
        const len = Number(res.headers['content-length']) || 0;
        if (len > maxBytes) { res.resume(); reject(new Error('Datei ist zu gross')); return; }
        fs.mkdirSync(path.dirname(ziel), { recursive: true });
        const aus = fs.createWriteStream(ziel);
        let groesse = 0;
        let fertig = false;
        res.on('data', (c) => {
          groesse += c.length;
          if (groesse > maxBytes) {
            try { req.destroy(); } catch (e) { /* egal */ }
            try { aus.destroy(); } catch (e) { /* egal */ }
            try { fs.unlinkSync(ziel); } catch (e) { /* egal */ }
            if (!fertig) { fertig = true; reject(new Error('Datei ist zu gross')); }
          }
        });
        res.pipe(aus);
        aus.on('finish', () => {
          if (fertig) return;
          fertig = true;
          aus.close(() => resolve({ groesse }));
        });
        aus.on('error', (e) => { if (!fertig) { fertig = true; reject(e); } });
      });
    } catch (e) { reject(e); return; }
    req.on('error', reject);
    req.on('timeout', () => { try { req.destroy(); } catch (e) { /* egal */ } reject(new Error('Zeitueberschreitung')); });
  });
}

function sha256Datei(datei) {
  try {
    return crypto.createHash('sha256').update(fs.readFileSync(datei)).digest('hex');
  } catch (e) { return ''; }
}

function md5Datei(datei) {
  try {
    return crypto.createHash('md5').update(fs.readFileSync(datei)).digest('hex');
  } catch (e) { return ''; }
}

// Erwarteten SHA256 aus dem GitHub-Release-Asset lesen (Format "sha256:<hex>").
function erwarteterSha256(asset) {
  const roh = asset && (asset.digest || asset.sha256 || '');
  const text = String(roh || '').trim();
  const m = /^(?:sha256:)?([0-9a-f]{64})$/i.exec(text);
  return m ? m[1].toLowerCase() : '';
}

function pruefeSha256(datei, erwartet) {
  const soll = String(erwartet || '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(soll)) return { ok: false, fehler: 'kein-digest', berechnet: '' };
  const ist = sha256Datei(datei);
  if (!ist || ist !== soll) return { ok: false, fehler: 'pruefsumme', berechnet: ist, erwartet: soll };
  return { ok: true, berechnet: ist };
}

function parseMd5sum(text) {
  const m = /\b([a-f0-9]{32})\b/i.exec(String(text || ''));
  return m ? m[1].toLowerCase() : '';
}

// Windows-Asset aus einem Blish-HUD-Release waehlen. Bevorzugt
// Installer-EXE, dann sonstige EXE, dann ZIP.
function waehleBlishAsset(release) {
  const assets = Array.isArray(release && release.assets) ? release.assets : [];
  const kandidaten = assets.filter(a => a && typeof a.browser_download_url === 'string' && a.browser_download_url);
  const name = (a) => String(a.name || '');
  const istExe = (a) => /\.exe$/i.test(name(a)) && !/uninstall/i.test(name(a));
  const istInstaller = (a) => istExe(a) && /(installer|setup|install)/i.test(name(a));
  const installer = kandidaten.find(istInstaller);
  if (installer) return { asset: installer, art: 'installer' };
  const exe = kandidaten.find(istExe);
  if (exe) return { asset: exe, art: 'portable' };
  const zip = kandidaten.find(a => /\.zip$/i.test(name(a)) && !/source|symbols/i.test(name(a)));
  if (zip) return { asset: zip, art: 'zip' };
  return null;
}

// Ersetzt eine Datei atomar und sichert die alte nach <.bak>.
// Bei jedem Fehler wird die Sicherung zurueckkopiert. Die Datei-
// operationen sind fuer Tests injizierbar.
function ersetzeMitRollback(ziel, quelle, optionen) {
  const o = optionen || {};
  const f = o.fs || fs;
  let backup = '';
  let tmp = '';
  try {
    const ordner = path.dirname(ziel);
    try { f.mkdirSync(ordner, { recursive: true }); } catch (e) { /* existiert */ }
    if (f.existsSync(ziel)) {
      backup = ziel + '.bak';
      f.copyFileSync(ziel, backup);
    }
    tmp = ziel + '.neu-' + process.pid + '.tmp';
    f.copyFileSync(quelle, tmp);
    try {
      f.renameSync(tmp, ziel);
    } catch (e) {
      // Windows kann eine vorhandene Datei oft nicht direkt ersetzen.
      try { if (f.existsSync(ziel)) f.unlinkSync(ziel); } catch (e2) { /* egal */ }
      f.renameSync(tmp, ziel);
    }
    try { if (f.existsSync(tmp)) f.unlinkSync(tmp); } catch (e) { /* egal */ }
    const st = f.statSync(ziel);
    return { ok: true, backup, groesse: st && st.size ? st.size : 0 };
  } catch (e) {
    try { if (tmp && f.existsSync(tmp)) f.unlinkSync(tmp); } catch (e2) { /* egal */ }
    let zurueck = false;
    if (backup && f.existsSync(backup)) {
      try { f.copyFileSync(backup, ziel); zurueck = true; } catch (e3) { /* egal */ }
    }
    return { ok: false, fehler: e.message || String(e), backup, zurueckgerollt: zurueck };
  }
}

function standardBackup(ziel, deps) {
  const f = (deps && deps.fs) || fs;
  try {
    if (!f.existsSync(ziel)) return { ok: true, backup: '' };
    const backup = ziel + '.bak';
    f.copyFileSync(ziel, backup);
    return { ok: true, backup };
  } catch (e) { return { ok: false, fehler: e.message }; }
}

function stelleBackupHer(ziel, backup, deps) {
  const f = (deps && deps.fs) || fs;
  try {
    if (!backup || !f.existsSync(backup)) return false;
    f.copyFileSync(backup, ziel);
    return true;
  } catch (e) { return false; }
}

function dateiName(pfad) {
  return String(pfad || '').split(/[\\/]/).filter(Boolean).pop() || '';
}

function zielFuerArcDps(cfg) {
  const spiel = String((cfg && cfg.gw2Exe) || '');
  if (!spiel) return '';
  return path.join(path.dirname(spiel), 'bin64', 'd3d11.dll');
}

async function aktualisiereArcdps(optionen) {
  const o = optionen || {};
  const deps = o.deps || {};
  const loadConfig = typeof o.loadConfig === 'function' ? o.loadConfig : () => require('./config').loadConfig();
  const saveConfig = typeof o.saveConfig === 'function' ? o.saveConfig : (c) => require('./config').saveConfig(c);
  const cfg = loadConfig() || {};
  const ziel = zielFuerArcDps(cfg);
  if (!cfg.gw2Exe || !fs.existsSync(String(cfg.gw2Exe)) || !ziel) return { ok: false, fehler: 'kein-gw2' };
  const tmpOrdner = deps.tempDir || os.tmpdir();
  const tmp = path.join(tmpOrdner, 'gw2tool-arcdps-' + process.pid + '-' + Date.now() + '.dll');
  const lade = typeof deps.ladeDatei === 'function' ? deps.ladeDatei : ladeDatei;
  const hole = typeof deps.holeText === 'function' ? deps.holeText : holeText;
  try {
    const r = await lade(ARCDPS_URL, tmp);
    if (r && r.ok === false) return { ok: false, fehler: r.fehler || 'download' };
    if (!fs.existsSync(tmp) || fs.statSync(tmp).size <= 0) return { ok: false, fehler: 'download' };
    const groesse = fs.statSync(tmp).size;
    let summe = '';
    let md5Text = null;
    try { md5Text = await hole(ARCDPS_MD5_URL); } catch (e) { md5Text = null; }
    const sollMd5 = parseMd5sum(md5Text);
    if (sollMd5) {
      const istMd5 = md5Datei(tmp);
      if (istMd5 !== sollMd5) return { ok: false, fehler: 'pruefsumme' };
      summe = istMd5;
    }
    const ersetzt = ersetzeMitRollback(ziel, tmp, { fs: deps.fs || fs });
    if (!ersetzt.ok) return { ok: false, fehler: ersetzt.fehler };
    try {
      const neuSha = sha256Datei(ziel);
      if (neuSha && typeof saveConfig === 'function') {
        const cfgNeu = loadConfig() || {};
        cfgNeu.arcdpsSha256 = neuSha;
        saveConfig(cfgNeu);
      }
    } catch (e) { log.trotz(e, 'addons.installieren'); }
    const out = {
      ok: true, key: 'arcdps', backup: ersetzt.backup, groesse: ersetzt.groesse || groesse,
    };
    if (summe) out.version = summe;
    return out;
  } catch (e) {
    return { ok: false, fehler: e.message || String(e) };
  } finally {
    try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch (e) { /* egal */ }
  }
}

async function aktualisiereBlish(optionen) {
  const o = optionen || {};
  const deps = o.deps || {};
  const loadConfig = typeof o.loadConfig === 'function' ? o.loadConfig : () => require('./config').loadConfig();
  const cfg = loadConfig() || {};
  const ziel = String(cfg.blishExe || '').trim();
  const lade = typeof deps.ladeDatei === 'function' ? deps.ladeDatei : ladeDatei;
  const holeJ = typeof deps.holeJson === 'function' ? deps.holeJson : holeJson;
  let release = null;
  try {
    release = await holeJ(BLISH_RELEASES_URL);
  } catch (e) { release = null; }
  if (!release || typeof release !== 'object') return { ok: false, fehler: 'kein-release' };
  const wahl = waehleBlishAsset(release);
  if (!wahl || !wahl.asset) return { ok: false, fehler: 'kein-asset' };
  const version = String(release.tag_name || release.name || '');
  const expected = erwarteterSha256(wahl.asset);
  if (!expected) return { ok: false, fehler: 'kein-digest' };
  const url = String(wahl.asset.browser_download_url || '');
  if (!/^https:\/\/(api\.github\.com\/repos\/blish-hud\/Blish-HUD\/releases|github\.com\/blish-hud\/Blish-HUD\/releases|objects\.githubusercontent\.com\/)/i.test(url)) {
    return { ok: false, fehler: 'quelle' };
  }
  const ordner = deps.tempDir || os.tmpdir();
  const dateiNameAsset = path.basename(new URL(url).pathname) || ('blish-' + version + (wahl.art === 'zip' ? '.zip' : '.exe'));
  const tmp = path.join(ordner, 'gw2tool-blish-' + process.pid + '-' + Date.now() + '-' + dateiNameAsset.replace(/[^A-Za-z0-9._-]/g, '_'));
  try {
    const r = await lade(url, tmp);
    if (r && r.ok === false) return { ok: false, fehler: r.fehler || 'download' };
    if (!fs.existsSync(tmp) || fs.statSync(tmp).size <= 0) return { ok: false, fehler: 'download' };
    const groesse = fs.statSync(tmp).size;
    const pruef = pruefeSha256(tmp, expected);
    if (!pruef.ok) return { ok: false, fehler: pruef.fehler };
    if (wahl.art === 'installer') {
      const bk = ziel ? standardBackup(ziel, deps) : { ok: true, backup: '' };
      if (!bk.ok) return { ok: false, fehler: bk.fehler || 'backup' };
      try {
        if (typeof deps.starteInstaller === 'function') {
          const sr = await deps.starteInstaller(tmp);
          if (sr && sr.ok === false) throw new Error(sr.fehler || 'installer');
        } else {
          const kind = spawn(tmp, [], { detached: true, stdio: 'ignore', windowsHide: false });
          kind.unref();
        }
      } catch (e) {
        const zurueck = ziel ? stelleBackupHer(ziel, bk.backup, deps) : false;
        try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch (e2) { /* egal */ }
        return { ok: false, fehler: e.message || String(e), backup: bk.backup, zurueckgerollt: zurueck };
      }
      try { fs.unlinkSync(tmp); } catch (e) { /* egal */ }
      return {
        ok: true, key: 'blish', version, backup: bk.backup, groesse,
        neustartNoetig: true, installerGestartet: true,
        hinweis: 'Blish-HUD-Installer gestartet - Installation abschliessen und Tool neu starten.',
      };
    }
    if (wahl.art === 'zip') {
      const bk = ziel ? standardBackup(ziel, deps) : { ok: true, backup: '' };
      if (!bk.ok) return { ok: false, fehler: bk.fehler || 'backup' };
      const archiv = (ziel ? ziel + '.update.zip' : path.join(ordner, 'blish-update.zip'));
      try { fs.copyFileSync(tmp, archiv); } catch (e) { return { ok: false, fehler: e.message }; }
      try { fs.unlinkSync(tmp); } catch (e) { /* egal */ }
      return {
        ok: true, key: 'blish', version, backup: bk.backup, groesse,
        neustartNoetig: true, archivPfad: archiv,
        hinweis: 'Blish-HUD-Archiv gespeichert - bitte entpacken und die EXE ersetzen.',
      };
    }
    if (!ziel) return { ok: false, fehler: 'kein-blish' };
    const ersetzt = ersetzeMitRollback(ziel, tmp, { fs: deps.fs || fs });
    if (!ersetzt.ok) return { ok: false, fehler: ersetzt.fehler, backup: ersetzt.backup, zurueckgerollt: ersetzt.zurueckgerollt };
    try { fs.unlinkSync(tmp); } catch (e) { /* egal */ }
    return {
      ok: true, key: 'blish', version, backup: ersetzt.backup,
      groesse: ersetzt.groesse || groesse, neustartNoetig: true,
      hinweis: 'Blish HUD wurde aktualisiert - bitte Tool neu starten.',
    };
  } catch (e) {
    try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch (e2) { /* egal */ }
    return { ok: false, fehler: e.message || String(e) };
  }
}

async function installiereUpdate(key, optionen) {
  const k = String(key || '').toLowerCase();
  if (k === 'arcdps') return await aktualisiereArcdps(optionen);
  if (k === 'blish') return await aktualisiereBlish(optionen);
  return { ok: false, fehler: 'unbekannt' };
}

module.exports = {
  ARCDPS_URL,
  ARCDPS_MD5_URL,
  BLISH_RELEASES_URL,
  waehleBlishAsset,
  erwarteterSha256,
  pruefeSha256,
  parseMd5sum,
  ersetzeMitRollback,
  aktualisiereArcdps,
  aktualisiereBlish,
  installiereUpdate,
};
