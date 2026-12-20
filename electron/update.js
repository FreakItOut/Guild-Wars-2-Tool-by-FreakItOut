// ============================================================
// Update-Pruefung
// ============================================================
// Es gibt drei Arten von Builds:
//   1. Portable EXE  - liegt in einem eigenen Ordner. Sie kann sich
//      nicht selbst ersetzen, waehrend sie laeuft. Deshalb wird die
//      neue Datei daneben gelegt und beim Beenden getauscht.
//   2. NSIS-Installer - kann sich selbst aktualisieren. Der
//      heruntergeladene Installer wird gestartet.
//   3. Entwicklungs-Build - darf pruefen, aber nicht installieren.
//
// Wichtig: Frueher lief das ueber "electron-updater". Die Bibliothek
// stand in devDependencies und war im fertigen Paket deshalb NICHT
// enthalten (die app.asar hatte kein node_modules). Jeder Aufruf
// scheiterte still, und der Nutzer bekam nie ein Update.
//
// Jetzt wird die GitHub-Releases-API direkt gelesen. Das braucht
// keine zusaetzliche Bibliothek - passend zum Projekt, das ohne
// node_modules ausgeliefert wird.
const { app, shell, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const log = require('./logging');
const { loadConfig, saveConfig, dataDirPath } = require('./config');
const { tMain } = require('./i18n');
const {
  vergleicheVersionen, waehleFuerInstallation, summeFuer,
  kanalFuer, releasesApiUrl, releaseVersion, waehleNeuesteRelease,
  istUebersprungen, teilDatei, rangeAnfrage, parseContentRange,
  gesamtGroesse, fortschrittAnteil, portableUpdateZiel,
  istEigeneUpdateDatei, istEigenerDownload, rollbackBakSchreiben,
  sollAutoDownload,
} = require('./update-logik');

const REPO = 'FreakItOut/Guild-Wars-2-Tool-by-FreakItOut';
const API_URL = 'https://api.github.com/repos/' + REPO + '/releases/latest';
const RELEASES_URL = 'https://github.com/' + REPO + '/releases';
const ROLLBACK_MARKER = 'update-rollback.json';

// Der zuletzt heruntergeladene Stand. Ohne ihn wuerde "Installieren"
// nach einem Neustart des Fensters nichts mehr finden.
let _download = null;

// Die zuletzt gefundene neue Version (fuer Tray und Meldung).
let _verfuegbar = null;
let _gemeldet = '';
let _abort = null;
let _installationLaeuft = false;

function setzeTaskleistenFortschritt(anteil) {
  try {
    const wert = Number(anteil);
    for (const w of BrowserWindow.getAllWindows()) {
      if (!w || w.isDestroyed()) continue;
      if (typeof w.setProgressBar === 'function') w.setProgressBar(wert < 0 ? -1 : Math.min(1, Math.max(0, wert)));
    }
  } catch (e) { /* Fenster kann weg sein */ }
}

function sendeFortschritt(daten) {
  try {
    for (const w of BrowserWindow.getAllWindows()) {
      if (!w.isDestroyed()) w.webContents.send('update:progress', daten);
    }
  } catch (e) { /* Fenster kann weg sein */ }
  const d = daten || {};
  let anteil = 0;
  if (Number(d.gesamt) > 0) anteil = fortschrittAnteil(d.empfangen, d.gesamt);
  else if (Number(d.prozent) > 0) anteil = Math.min(1, Math.max(0, Number(d.prozent) / 100));
  if (d.prozent === 100) anteil = 1;
  setzeTaskleistenFortschritt(anteil);
}

// Einen laufenden Download abbrechen.
function brichDownloadAb() {
  try { if (_abort) _abort.abort(); } catch (e) { /* egal */ }
  _abort = null;
}

function istUpdateFaehig() {
  return true;
}

// Laeuft die App als portable EXE?
//
// electron-builder setzt PORTABLE_EXECUTABLE_DIR, wenn die portable
// EXE sich entpackt. Fehlt die Variable (aeltere Builds), liegt die
// EXE im Temp-Ordner.
function istPortableInstallation() {
  try {
    if (process.env.PORTABLE_EXECUTABLE_DIR) return true;
    const exe = String(app.getPath('exe') || '').toLowerCase();
    const temp = String(app.getPath('temp') || '').toLowerCase();
    return !!temp && !!exe && exe.startsWith(temp);
  } catch (e) {
    return false;
  }
}

// Die echte portable EXE.
//
// Wichtig: app.getPath('exe') zeigt bei der portablen Version auf die
// entpackte Kopie im Temp-Ordner. Der Austausch muss aber die Datei
// treffen, die der Nutzer gestartet hat - die steht in
// PORTABLE_EXECUTABLE_FILE.
function portableExe() {
  return String(process.env.PORTABLE_EXECUTABLE_FILE || app.getPath('exe') || process.execPath || '');
}

// Einen HTTPS-Aufruf mit Zeitlimit.
async function holeJson(url, timeoutMs) {
  if (typeof fetch !== 'function') throw new Error('fetch nicht verfuegbar');
  const antwort = await fetch(url, {
    headers: {
      'Accept': 'application/vnd.github+json',
      'User-Agent': "Guild-Wars-2-Tool-by-FreakItOut/" + app.getVersion(),
    },
    signal: AbortSignal.timeout(timeoutMs || 15000),
  });
  if (!antwort.ok) throw new Error('HTTP ' + antwort.status);
  return antwort.json();
}

// Nach einem Update suchen.
//
// opts.manuell === true ignoriert skipUpdateVersion.
// Beta-Kanal liest die Release-Liste und nimmt die neueste nicht-Draft-
// Version (auch Prerelease).
async function pruefeUpdate(opts) {
  const manuell = !!(opts && opts.manuell);
  let cfg = {};
  try { cfg = loadConfig(); } catch (e) { cfg = {}; }
  try {
    const kanal = kanalFuer(cfg);
    const url = kanal === 'beta' ? releasesApiUrl(REPO, 'beta') : API_URL;
    const roh = await holeJson(url, 15000);
    let info = roh;
    if (kanal === 'beta') {
      info = waehleNeuesteRelease(Array.isArray(roh) ? roh : []);
      if (!info) return { ok: true, verfuegbar: false, grund: 'keinFeed' };
    }
    const version = releaseVersion(info);
    if (!version) return { ok: true, verfuegbar: false, grund: 'keinFeed' };
    if (vergleicheVersionen(version, app.getVersion()) <= 0) {
      _verfuegbar = null;
      return { ok: true, verfuegbar: false, aktuelleVersion: app.getVersion() };
    }
    if (istUebersprungen(version, cfg, manuell)) {
      _verfuegbar = null;
      return { ok: true, verfuegbar: false, grund: 'uebersprungen', version };
    }
    const assets = Array.isArray(info.assets) ? info.assets : [];
    const wahl = waehleFuerInstallation(assets, istPortableInstallation());
    const gewaehlt = wahl.asset || null;
    _verfuegbar = {
      version,
      seite: String(info.html_url || RELEASES_URL),
      art: wahl.art,
    };
    return {
      ok: true,
      verfuegbar: true,
      version,
      aktuelleVersion: app.getVersion(),
      releaseNotes: String(info.body || ''),
      date: String(info.published_at || ''),
      seite: String(info.html_url || RELEASES_URL),
      art: wahl.art,
      url: gewaehlt ? String(gewaehlt.browser_download_url || '') : '',
      groesse: gewaehlt ? Number(gewaehlt.size) || 0 : 0,
      assets: assets.map(x => ({
        name: String(x.name || ''),
        url: String(x.browser_download_url || ''),
        size: Number(x.size) || 0,
        digest: String(x.digest || ''),
      })),
    };
  } catch (e) {
    // Kein Update-Feed, kein Netz oder 404 - das ist kein Fehler.
    log.logHinweis('update', 'Keine Update-Pruefung moeglich: ' + e.message);
    return { ok: true, verfuegbar: false, grund: 'keinFeed' };
  }
}

// Die zuletzt gefundene neue Version (oder null).
function verfuegbaresUpdate() {
  return _verfuegbar;
}

// Einmal pro Version eine Windows-Meldung zeigen.
function meldeUpdate() {
  if (!_verfuegbar || _gemeldet === _verfuegbar.version) return;
  _gemeldet = _verfuegbar.version;
  try {
    const { Notification } = require('electron');
    if (Notification.isSupported()) {
      new Notification({
        title: tMain('update.availableTitle'),
        body: tMain('update.availableBody').replace('{version}', _verfuegbar.version),
        icon: path.join(__dirname, '..', 'logo.png'),
      }).show();
    }
  } catch (e) { log.trotz(e, 'update.plan'); }
}

// Eine vorhandene Datei ersetzen (Windows mag kein Umbenennen ueber
// eine bestehende Datei).
function ersetzeDatei(von, nach) {
  try {
    fs.renameSync(von, nach);
  } catch (e) {
    try { if (fs.existsSync(nach)) fs.unlinkSync(nach); } catch (e2) { /* egal */ }
    fs.renameSync(von, nach);
  }
}

// Eine Datei herunterladen, fortsetzbar ueber "<ziel>.part".
// Bei Abbruch bleibt die .part-Datei fuer den naechsten Versuch liegen.
async function ladeDatei(url, ziel, signal) {
  const part = teilDatei(ziel);
  let vorhanden = 0;
  try {
    const st = fs.statSync(part);
    if (st.isFile() && st.size > 0) vorhanden = st.size;
  } catch (e) { vorhanden = 0; }

  const kopf = { 'User-Agent': "Guild-Wars-2-Tool-by-FreakItOut/" + app.getVersion() };
  if (vorhanden > 0) Object.assign(kopf, rangeAnfrage(vorhanden));
  let antwort = await fetch(url, { headers: kopf, signal });
  if (antwort.status === 416 && vorhanden > 0) {
    const cr = parseContentRange(antwort.headers.get('content-range'));
    if (cr && Number(cr.total) === vorhanden) {
      // Die .part-Datei ist bereits vollstaendig.
      ersetzeDatei(part, ziel);
      sendeFortschritt({ empfangen: vorhanden, gesamt: vorhanden, prozent: 100 });
      return;
    }
    // Sonst neu beginnen.
    try { fs.unlinkSync(part); } catch (e) { /* egal */ }
    vorhanden = 0;
    antwort = await fetch(url, {
      headers: { 'User-Agent': "Guild-Wars-2-Tool-by-FreakItOut/" + app.getVersion() },
      signal,
    });
  }
  if (!antwort.ok || !antwort.body) throw new Error('HTTP ' + antwort.status);

  let anhaengen = false;
  if (vorhanden > 0 && antwort.status === 206) anhaengen = true;
  else if (vorhanden > 0 && antwort.status === 200) {
    // Server ignoriert den Range-Wunsch - neu schreiben.
    vorhanden = 0;
    anhaengen = false;
  }
  const cr = parseContentRange(antwort.headers.get('content-range'));
  const gesamt = gesamtGroesse(antwort.status, antwort.headers.get('content-range'),
    antwort.headers.get('content-length'), vorhanden) || (cr && cr.total) || 0;

  const aus = fs.createWriteStream(part, { flags: anhaengen ? 'a' : 'w' });
  const leser = antwort.body.getReader();
  let empfangen = vorhanden;
  let letzteMeldung = 0;
  try {
    while (true) {
      const { done, value } = await leser.read();
      if (done) break;
      const buf = Buffer.from(value);
      empfangen += buf.length;
      if (!aus.write(buf)) {
        await new Promise((res) => aus.once('drain', () => res(undefined)));
      }
      const jetzt = Date.now();
      if (jetzt - letzteMeldung > 250) {
        letzteMeldung = jetzt;
        sendeFortschritt({
          empfangen,
          gesamt,
          prozent: gesamt ? Math.round(empfangen / gesamt * 100) : 0,
        });
      }
    }
    await new Promise((res, rej) => { aus.on('finish', () => res(undefined)); aus.on('error', rej); aus.end(); });
    sendeFortschritt({ empfangen, gesamt: gesamt || empfangen, prozent: 100 });
    ersetzeDatei(part, ziel);
  } catch (e) {
    try { aus.destroy(); } catch (e2) { /* egal */ }
    // Wichtig: die .part-Datei bleibt fuer das Fortsetzen liegen.
    throw e;
  }
}

function sha256(datei) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    const s = fs.createReadStream(datei);
    s.on('error', reject);
    s.on('data', c => h.update(c));
    s.on('end', () => resolve(h.digest('hex')));
  });
}

// Die Pruefsumme aus der Release-Beschreibung holen.
async function pruefeSumme(info, assetName, datei) {
  const eigen = await sha256(datei);
  const asset = ((info && info.assets) || []).find(a => a.name === assetName);
  const ausDigest = asset && /^sha256:/i.test(asset.digest || '')
    ? String(asset.digest).replace(/^sha256:/i, '').toLowerCase()
    : '';
  if (ausDigest) {
    return { ok: ausDigest === eigen, erwartet: ausDigest, berechnet: eigen };
  }
  const summenAsset = ((info && info.assets) || []).find(a => /sha256|sums/i.test(a.name));
  if (!summenAsset) return { ok: true, erwartet: '', berechnet: eigen };
  try {
    const text = await (await fetch(summenAsset.url, {
      headers: { 'User-Agent': "Guild-Wars-2-Tool-by-FreakItOut/" + app.getVersion() },
      signal: AbortSignal.timeout(20000),
    })).text();
    const erwartet = summeFuer(text, assetName);
    if (erwartet) return { ok: erwartet === eigen, erwartet, berechnet: eigen };
  } catch (e) {
    log.trotz(e, 'update.summen');
  }
  return { ok: true, erwartet: '', berechnet: eigen };
}

// Alte .part-Dateien und alte Update-Dateien entfernen - nur im
// eigenen Ablageordner und nur Dateien, die dieses Tool angelegt hat.
// "behalten" enthaelt Pfade, die (noch) nicht geloescht werden duerfen.
function raeumeAlteUpdateDateienAuf(opts) {
  const o = opts || {};
  let behaltenListe = o.behalten;
  if (!Array.isArray(behaltenListe)) {
    // Ohne ausdrueckliche Liste den heruntergeladenen Stand behalten.
    behaltenListe = [];
    try {
      const d = loadConfig().updateDownloaded;
      if (d && d.pfad) { behaltenListe.push(d.pfad, teilDatei(d.pfad)); }
    } catch (e) { /* egal */ }
  }
  const behalten = new Set(behaltenListe.map(p => path.resolve(String(p || ''))).filter(Boolean));
  const entfernt = [];
  const loesche = (p) => {
    try {
      const voll = path.resolve(p);
      if (behalten.has(voll)) return;
      if (!fs.existsSync(voll)) return;
      fs.unlinkSync(voll);
      entfernt.push(voll);
    } catch (e) { /* gesperrt oder weg */ }
  };
  // Neben der portablen EXE: "<basis> <version>.new.exe(.part)".
  try {
    const exe = portableExe();
    const ordner = path.dirname(exe);
    if (ordner && fs.existsSync(ordner)) {
      for (const name of fs.readdirSync(ordner)) {
        if (istEigeneUpdateDatei(name, path.basename(exe))) loesche(path.join(ordner, name));
      }
    }
  } catch (e) { log.trotz(e, 'update.aufraeumen'); }
  // Im Downloads-Ordner nur unsere eigenen Setup-/Portable-Dateien.
  try {
    const dl = app.getPath('downloads');
    if (dl && fs.existsSync(dl)) {
      for (const name of fs.readdirSync(dl)) {
        if (!istEigenerDownload(name)) continue;
        loesche(path.join(dl, name));
      }
    }
  } catch (e) { log.trotz(e, 'update.aufraeumen'); }
  return { ok: true, entfernt };
}

let _downloadPromise = null;
let _autoDownloadAktiv = false;
let _oeffneFenster = null;

function setzeFensterOeffner(fn) {
  _oeffneFenster = typeof fn === 'function' ? fn : null;
}

function oeffneFensterBeiUpdate() {
  try {
    if (_oeffneFenster) { _oeffneFenster(); return; }
    for (const w of BrowserWindow.getAllWindows()) {
      if (!w || w.isDestroyed()) continue;
      if (w.isMinimized()) w.restore();
      w.show();
      w.focus();
      return;
    }
  } catch (e) { log.trotz(e, 'update.meldung'); }
}

// Desktop-Meldung nach erfolgreichem Hintergrund-Download. Ein Klick
// oeffnet das Fenster; installiert wird NICHT automatisch.
function meldeUpdateBereit(info) {
  try {
    const version = String((info && info.version) || '');
    const { Notification } = require('electron');
    if (!Notification || !Notification.isSupported || !Notification.isSupported()) return;
    const n = new Notification({
      title: tMain('update.availableTitle'),
      body: 'Version ' + (version || '?') + ' wurde heruntergeladen. Über das Tray-Menü „Update installieren“ starten.',
      icon: path.join(__dirname, '..', 'logo.png'),
    });
    n.on('click', () => { oeffneFensterBeiUpdate(); });
    n.show();
  } catch (e) { log.trotz(e, 'update.meldung'); }
}

// Automatischer Download im Hintergrund (nur einmal parallel).
async function starteAutoDownload(info) {
  if (_autoDownloadAktiv) return { ok: false, fehler: 'laeuft' };
  _autoDownloadAktiv = true;
  try {
    const r = await ladeUpdateHerunter();
    if (r && r.ok) {
      meldeUpdateBereit({ version: (r && r.version) || (info && info.version) || '', datei: r.datei });
    } else {
      log.logHinweis('update.auto', 'Automatischer Update-Download nicht moeglich: '
        + ((r && (r.fehler || r.abgebrochen)) || 'unbekannt'));
    }
    return r;
  } catch (e) {
    log.trotz(e, 'update.auto');
    return { ok: false, fehler: e.message };
  } finally {
    _autoDownloadAktiv = false;
  }
}

// Ein Update herunterladen (nie parallel doppelt).
function ladeUpdateHerunter() {
  if (_downloadPromise) return _downloadPromise;
  _downloadPromise = ladeUpdateHerunterEinmal().finally(() => { _downloadPromise = null; });
  return _downloadPromise;
}

async function ladeUpdateHerunterEinmal() {
  const info = await pruefeUpdate({ manuell: true });
  if (!info.verfuegbar || !info.url) {
    return { ok: false, fehler: info.grund || 'keinDownload' };
  }
  const asset = (info.assets || []).find(a => a.url === info.url);
  const assetName = (asset && asset.name) || path.basename(new URL(info.url).pathname);
  try {
    let ziel;
    if (info.art === 'portable') {
      const exe = portableExe();
      const ordner = path.dirname(exe);
      ziel = portableUpdateZiel(exe, info.version);
      // Ist der Ordner nicht beschreibbar (z. B. Program Files),
      // landet die Datei im Downloads-Ordner.
      try {
        fs.accessSync(ordner, fs.constants.W_OK);
      } catch (e) {
        ziel = path.join(app.getPath('downloads'), assetName);
      }
    } else {
      ziel = path.join(app.getPath('downloads'), assetName);
    }
    // Alte Update-Dateien entfernen, die aktuelle .part aber behalten
    // (Fortsetzen nach einem Abbruch).
    try {
      const alt = info.art === 'portable' ? path.dirname(ziel) : app.getPath('downloads');
      if (alt) {
        for (const name of fs.readdirSync(alt)) {
          if (info.art === 'portable') {
            if (istEigeneUpdateDatei(name, path.basename(portableExe())) && name !== path.basename(ziel)
              && name !== path.basename(teilDatei(ziel))) {
              try { fs.unlinkSync(path.join(alt, name)); } catch (e) { /* egal */ }
            }
          } else if (istEigenerDownload(name) && name !== assetName && name !== assetName + '.part') {
            try { fs.unlinkSync(path.join(alt, name)); } catch (e) { /* egal */ }
          }
        }
      }
    } catch (e) { /* egal */ }

    // Freien Platz pruefen.
    try {
      const st = fs.statfsSync(path.dirname(ziel));
      const frei = Number(st.bavail) * Number(st.bsize);
      if (frei > 0 && frei < (info.groesse || 0) + 50 * 1024 * 1024) {
        return { ok: false, fehler: 'kein-platz' };
      }
    } catch (e) { /* nicht ermittelbar */ }

    const controller = new AbortController();
    _abort = controller;
    const signal = AbortSignal.any
      ? AbortSignal.any([controller.signal, AbortSignal.timeout(10 * 60 * 1000)])
      : controller.signal;
    try {
      const vorhanden = (() => { try { return fs.statSync(teilDatei(ziel)).size; } catch (e) { return 0; } })();
      if (vorhanden > 0) {
        sendeFortschritt({ empfangen: vorhanden, gesamt: info.groesse || 0, prozent: info.groesse ? Math.round(vorhanden / info.groesse * 100) : 0 });
      }
      await ladeDatei(info.url, ziel, signal);
    } catch (e) {
      if (controller.signal.aborted) return { ok: false, fehler: 'abgebrochen', abgebrochen: true };
      throw e;
    } finally {
      _abort = null;
      setzeTaskleistenFortschritt(-1);
    }
    const summe = await pruefeSumme(info, assetName, ziel);
    if (!summe.ok) {
      try { fs.unlinkSync(ziel); } catch (e) { /* egal */ }
      return { ok: false, fehler: 'Pruefsumme stimmt nicht (' + summe.berechnet + ')' };
    }
    _download = { pfad: ziel, art: info.art, version: info.version, sha256: summe.berechnet };
    try {
      const cfg = loadConfig();
      cfg.updateDownloaded = { ..._download, geladen: new Date().toISOString() };
      saveConfig(cfg);
    } catch (e) { log.trotz(e, 'update.download'); }
    log.logHinweis('update', 'Update ' + info.version + ' geladen: ' + ziel);
    return { ok: true, datei: ziel, art: info.art, version: info.version, sha256: summe.berechnet };
  } catch (e) {
    setzeTaskleistenFortschritt(-1);
    log.trotz(e, 'update.download');
    return { ok: false, fehler: e.message };
  }
}

// Die portable EXE tauschen, sobald dieser Prozess beendet ist.
function tauschePortable(neu, alt, pid) {
  const skript = path.join(app.getPath('temp'), 'gw2-tool-update-' + Date.now() + '.cmd');
  const logDatei = path.join(path.dirname(alt), 'gw2-tool-update.log');
  const inhalt = [
    '@echo off',
    'setlocal',
    'set /a versuche=0',
    ':warte',
    'tasklist /FI "PID eq ' + Number(pid) + '" 2>nul | find "' + Number(pid) + '" >nul',
    'if not errorlevel 1 (',
    '  set /a versuche+=1',
    '  if %versuche% GEQ 120 (',
    '    echo FEHLER: Guild Wars 2 Tool by FreakItOut wurde nach 120 s nicht beendet. > "' + logDatei + '"',
    '    del "%~f0"',
    '    exit /b 1',
    '  )',
    '  timeout /t 1 /nobreak >nul',
    '  goto warte',
    ')',
    'copy /Y "' + neu + '" "' + alt + '" >nul',
    'if errorlevel 1 (',
    '  echo FEHLER: Die neue Datei konnte nicht kopiert werden: ' + neu + ' > "' + logDatei + '"',
    '  del "%~f0"',
    '  exit /b 1',
    ')',
    'echo OK: ' + neu + ' -> ' + alt + ' > "' + logDatei + '"',
    'start "" "' + alt + '"',
    'del "%~f0"',
    '',
  ].join('\r\n');
  fs.writeFileSync(skript, inhalt, 'utf8');
  spawn('cmd.exe', ['/c', skript], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
}

// ============================================================
// Rollback der portablen EXE
// ============================================================
function rollbackMarkerPfad() {
  return path.join(dataDirPath(), ROLLBACK_MARKER);
}

function leseRollbackMarker() {
  try {
    const p = rollbackMarkerPfad();
    if (!fs.existsSync(p)) return null;
    const o = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (!o || typeof o !== 'object') return null;
    return o;
  } catch (e) {
    return null;
  }
}

function schreibeRollbackMarker(marker) {
  try {
    fs.mkdirSync(path.dirname(rollbackMarkerPfad()), { recursive: true });
    fs.writeFileSync(rollbackMarkerPfad(), JSON.stringify(marker, null, 2), 'utf8');
    return true;
  } catch (e) {
    log.trotz(e, 'update.rollback');
    return false;
  }
}

function entferneRollbackMarker() {
  try {
    const p = rollbackMarkerPfad();
    if (fs.existsSync(p)) fs.unlinkSync(p);
  } catch (e) { log.trotz(e, 'update.rollback'); }
}

// Nach 15 s stabilem Lauf entfernt main.js den Marker.
function bestaetigeUpdateStart() {
  const marker = leseRollbackMarker();
  if (!marker) return { ok: true, markierung: false };
  entferneRollbackMarker();
  return { ok: true, markierung: true };
}

function rollbackInfo() {
  try {
    const marker = leseRollbackMarker();
    if (!marker) return { verfuegbar: false };
    const exe = String(marker.exePfad || portableExe());
    const bak = String(marker.bakPfad || (exe + '.bak'));
    if (!exe || !bak || !fs.existsSync(exe) || !fs.existsSync(bak)) return { verfuegbar: false };
    return { verfuegbar: true, version: String(marker.vonVersion || '') };
  } catch (e) {
    return { verfuegbar: false };
  }
}

// Manuelles Zurueckspielen ueber IPC update:rollback.
function rolleUpdateZurueck() {
  try {
    if (_abort || _installationLaeuft) return { ok: false, fehler: 'update-laeuft' };
    const marker = leseRollbackMarker();
    if (!marker) return { ok: false, fehler: 'kein-rollback' };
    const exe = String(marker.exePfad || portableExe());
    const bak = String(marker.bakPfad || (exe + '.bak'));
    if (!fs.existsSync(bak)) return { ok: false, fehler: 'keine-sicherung' };
    if (!fs.existsSync(exe)) return { ok: false, fehler: 'exe-fehlt' };
    try {
      fs.copyFileSync(bak, exe);
    } catch (e) {
      log.trotz(e, 'update.rollback');
      return { ok: false, fehler: e.message };
    }
    entferneRollbackMarker();
    setTimeout(() => {
      try { app.relaunch(); } catch (e) { log.trotz(e, 'update.rollback'); }
      try { app.exit(0); } catch (e) { /* egal */ }
    }, 250);
    return { ok: true };
  } catch (e) {
    log.trotz(e, 'update.rollback');
    return { ok: false, fehler: e.message };
  }
}

// Beim Startfehler (main.js catch): .bak zurueckkopieren, neu starten
// und beenden. Liefert true, wenn ein Rollback ausgeloest wurde.
function beimStartFehlgeschlagen() {
  try {
    const marker = leseRollbackMarker();
    if (!marker) return false;
    const exe = String(marker.exePfad || portableExe());
    const bak = String(marker.bakPfad || (exe + '.bak'));
    if (!exe || !bak || !fs.existsSync(bak)) return false;
    try {
      fs.copyFileSync(bak, exe);
    } catch (e) {
      log.trotz(e, 'update.rollback');
      return false;
    }
    try { app.relaunch(); } catch (e) { log.trotz(e, 'update.rollback'); }
    try { app.quit(); } catch (e) { /* egal */ }
    return true;
  } catch (e) {
    log.trotz(e, 'update.rollback');
    return false;
  }
}

// Die App beenden und das Update installieren.
async function starteUpdateInstallation() {
  // Nach einem Neustart steht der Stand in der Config. Nur benutzen,
  // wenn die Datei noch da ist.
  if (!_download) {
    try {
      const gespeichert = loadConfig().updateDownloaded;
      if (gespeichert && gespeichert.pfad && fs.existsSync(gespeichert.pfad)) {
        _download = gespeichert;
      }
    } catch (e) { log.trotz(e, 'update.install'); }
  }
  const d = _download;
  if (!d || !d.pfad || !fs.existsSync(d.pfad)) {
    return { ok: false, fehler: 'keinDownload' };
  }
  _installationLaeuft = true;
  try {
    // Vor der Installation eine Sicherung anlegen (hoechstens eine pro
    // Stunde, Fehler blockieren das Update nicht).
    try {
      const backup = require('./backup');
      if (backup && typeof backup.sichereFallsNoetig === 'function') {
        await backup.sichereFallsNoetig(true, 'update');
      }
    } catch (e) { log.trotz(e, 'update.backup'); }

    if (d.art === 'setup') {
      spawn(d.pfad, [], { detached: true, stdio: 'ignore', windowsHide: false }).unref();
    } else if (d.art === 'portable') {
      const alt = portableExe();
      // Bisherige EXE als .bak sichern (nicht endlos ueberschreiben).
      try {
        const bak = alt + '.bak';
        const vorheriger = leseRollbackMarker();
        let bakVersion = (vorheriger && vorheriger.bakPfad === bak) ? String(vorheriger.vonVersion || '') : '';
        if (!bakVersion) {
          try { bakVersion = fs.readFileSync(bak + '.version', 'utf8').trim(); } catch (e) { bakVersion = ''; }
        }
        if (rollbackBakSchreiben(fs.existsSync(bak), app.getVersion(), bakVersion)) {
          fs.copyFileSync(alt, bak);
          try { fs.writeFileSync(bak + '.version', String(app.getVersion() || ''), 'utf8'); } catch (e) { /* egal */ }
        }
      } catch (e) { log.trotz(e, 'update.backup'); }
      tauschePortable(d.pfad, alt, process.pid);
      schreibeRollbackMarker({
        vonVersion: app.getVersion(),
        aufVersion: String(d.version || ''),
        bakPfad: alt + '.bak',
        exePfad: alt,
        zeit: new Date().toISOString(),
      });
    } else {
      _installationLaeuft = false;
      return { ok: false, fehler: 'manuell' };
    }
    // Der Stand ist verbraucht - sonst wuerde ein alter Download beim
    // naechsten Start erneut angeboten.
    try {
      const cfg = loadConfig();
      delete cfg.updateDownloaded;
      saveConfig(cfg);
    } catch (e) { /* egal */ }
    // Alte Update-Dateien entfernen, die gerade benutzte noch behalten.
    try { raeumeAlteUpdateDateienAuf({ behalten: [d.pfad] }); } catch (e) { /* egal */ }
    // Dem Skript Zeit geben, sich zu starten, bevor der Prozess endet.
    setTimeout(() => { try { app.quit(); } catch (e) { /* egal */ } }, 300);
    return { ok: true };
  } catch (e) {
    _installationLaeuft = false;
    log.trotz(e, 'update.install');
    return { ok: false, fehler: e.message };
  }
}

// Ergebnis des letzten portable-Austauschs melden.
function pruefeUpdateProtokoll() {
  try {
    const datei = path.join(path.dirname(portableExe()), 'gw2-tool-update.log');
    if (!fs.existsSync(datei)) return null;
    const text = fs.readFileSync(datei, 'utf8').trim();
    if (/^FEHLER/i.test(text)) {
      log.logHinweis('update.install', 'Letzter Update-Austausch fehlgeschlagen: ' + text);
      return { ok: false, text };
    }
    return { ok: true, text };
  } catch (e) {
    return null;
  }
}

// Die Seite mit den Release-Notes oeffnen.
function oeffneReleaseSeite() {
  try {
    shell.openExternal(RELEASES_URL);
    return { ok: true };
  } catch (e) {
    log.trotz(e, 'update.release');
    return { ok: false, fehler: e.message };
  }
}

// Die Update-Pruefung beim Start einplanen.
function planeUpdatePruefungen(opts) {
  const o = opts || {};
  if (typeof o.oeffneFenster === 'function') setzeFensterOeffner(o.oeffneFenster);
  const startePruefung = () => {
    pruefeUpdate().then((info) => {
      meldeUpdate();
      let cfg = {};
      try { cfg = loadConfig() || {}; } catch (e) { cfg = {}; }
      if (sollAutoDownload(info, cfg)) {
        starteAutoDownload(info).catch(e => log.trotz(e, 'update.auto'));
      }
    }).catch(e => log.trotz(e, 'update.plan'));
  };
  try {
    const timer = setTimeout(() => {
      startePruefung();
      const wiederholung = setInterval(startePruefung, 6 * 60 * 60 * 1000);
      if (wiederholung.unref) wiederholung.unref();
    }, 60 * 1000);
    if (timer.unref) timer.unref();
  } catch (e) {
    log.trotz(e, 'update.plan');
  }
}

module.exports = {
  pruefeUpdate,
  ladeUpdateHerunter,
  starteAutoDownload,
  meldeUpdateBereit,
  setzeFensterOeffner,
  sollAutoDownload,
  starteUpdateInstallation,
  oeffneReleaseSeite,
  planeUpdatePruefungen,
  istUpdateFaehig,
  istPortableInstallation,
  vergleicheVersionen,
  verfuegbaresUpdate,
  meldeUpdate,
  brichDownloadAb,
  pruefeUpdateProtokoll,
  raeumeAlteUpdateDateienAuf,
  rollbackInfo,
  rolleUpdateZurueck,
  bestaetigeUpdateStart,
  beimStartFehlgeschlagen,
  leseRollbackMarker,
  schreibeRollbackMarker,
  entferneRollbackMarker,
  setzeTaskleistenFortschritt,
};
