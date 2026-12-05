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
const { loadConfig, saveConfig } = require('./config');
const { tMain } = require('./i18n');
const { vergleicheVersionen, waehleFuerInstallation, summeFuer } = require('./update-logik');

const REPO = 'FreakItOut/Guild-Wars-2-Tool-by-FreakItOut';
const API_URL = 'https://api.github.com/repos/' + REPO + '/releases/latest';
const RELEASES_URL = 'https://github.com/' + REPO + '/releases';

// Der zuletzt heruntergeladene Stand. Ohne ihn wuerde "Installieren"
// nach einem Neustart des Fensters nichts mehr finden.
let _download = null;

// Die zuletzt gefundene neue Version (fuer Tray und Meldung).
let _verfuegbar = null;
let _gemeldet = '';
let _abort = null;

function sendeFortschritt(daten) {
  try {
    for (const w of BrowserWindow.getAllWindows()) {
      if (!w.isDestroyed()) w.webContents.send('update:progress', daten);
    }
  } catch (e) { /* Fenster kann weg sein */ }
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

// Aus den Assets das passende Bild waehlen.
//
// Reihenfolge: Installer (Setup) vor portabler EXE vor ZIP.
// (Die Regeln stehen in update-logik.js - dort sind sie ohne
// Electron testbar.)

// Nach einem Update suchen.
//
// Liefert { ok, verfuegbar, version, aktuelleVersion, releaseNotes,
// date, art, url, seite, assets }.
// Wichtig: Es wird nie laenger als 15 Sekunden gewartet. Ein
// fehlendes Netz oder ein 404 ist kein Fehler, sondern der Normalfall
// bei einer lokalen Installation.
async function pruefeUpdate() {
  try {
    const info = await holeJson(API_URL, 15000);
    const version = String((info && info.tag_name) || (info && info.name) || '').replace(/^v/i, '');
    if (!version) return { ok: true, verfuegbar: false, grund: 'keinFeed' };
    if (vergleicheVersionen(version, app.getVersion()) <= 0) {
      _verfuegbar = null;
      return { ok: true, verfuegbar: false, aktuelleVersion: app.getVersion() };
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
//
// Wichtig: Die Pruefung laeuft im Hintergrund. Ohne Meldung erfaehrt
// der Nutzer nie davon, weil er den Einstellungsdialog nicht offen hat.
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

// i18n im Hauptprozess - separat, damit der Name nicht mit dem
// lokalen "t" kollidiert.

// Eine Datei herunterladen und dabei den Fortschritt melden. Der
// Speicher bleibt klein, weil blockweise geschrieben wird.
async function ladeDatei(url, ziel, signal) {
  const antwort = await fetch(url, {
    headers: { 'User-Agent': "Guild-Wars-2-Tool-by-FreakItOut/" + app.getVersion() },
    signal,
  });
  if (!antwort.ok || !antwort.body) throw new Error('HTTP ' + antwort.status);
  const gesamt = Number(antwort.headers.get('content-length')) || 0;
  const tmp = ziel + '.teil';
  const aus = fs.createWriteStream(tmp);
  const reader = antwort.body.getReader();
  let empfangen = 0;
  let letzteMeldung = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const buf = Buffer.from(value);
      empfangen += buf.length;
      if (!aus.write(buf)) {
        await new Promise((res) => aus.once('drain', () => res(undefined)));
      }
      const jetzt = Date.now();
      if (jetzt - letzteMeldung > 250) {
        letzteMeldung = jetzt;
        sendeFortschritt({ empfangen, gesamt, prozent: gesamt ? Math.round(empfangen / gesamt * 100) : 0 });
      }
    }
    await new Promise((res, rej) => { aus.on('finish', () => res(undefined)); aus.on('error', rej); aus.end(); });
    sendeFortschritt({ empfangen, gesamt, prozent: 100 });
    fs.renameSync(tmp, ziel);
  } catch (e) {
    try { aus.destroy(); } catch (e2) { /* egal */ }
    try { fs.unlinkSync(tmp); } catch (e2) { /* egal */ }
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
//
// GitHub liefert bei neuen Releases ein "digest"-Feld am Asset. Aeltere
// Releases haben stattdessen eine SHA256SUMS.txt. Beides wird benutzt;
// fehlt beides, wird die Datei trotzdem geladen (dann ohne Abgleich).
async function pruefeSumme(info, assetName, datei) {
  const eigen = await sha256(datei);
  const asset = (info.assets || []).find(a => a.name === assetName);
  const ausDigest = asset && /^sha256:/i.test(asset.digest || '')
    ? String(asset.digest).replace(/^sha256:/i, '').toLowerCase()
    : '';
  if (ausDigest) {
    return { ok: ausDigest === eigen, erwartet: ausDigest, berechnet: eigen };
  }
  const summenAsset = (info.assets || []).find(a => /sha256|sums/i.test(a.name));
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

// Ein Update herunterladen.
//
// Der Installer landet im Downloads-Ordner. Die portable EXE landet
// neben der laufenden EXE (dort, wo sie getauscht werden kann).
async function ladeUpdateHerunter() {
  const info = await pruefeUpdate();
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
      const basis = path.basename(exe, '.exe');
      ziel = path.join(ordner, basis + ' ' + info.version + '.new.exe');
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
    // Alte .new.exe aus frueheren Versuchen entfernen.
    try {
      const ordner = path.dirname(ziel);
      for (const name of fs.readdirSync(ordner)) {
        if (/\.new\.exe$/i.test(name)) {
          try { fs.unlinkSync(path.join(ordner, name)); } catch (e) { /* egal */ }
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
      await ladeDatei(info.url, ziel, signal);
    } catch (e) {
      if (controller.signal.aborted) return { ok: false, fehler: 'abgebrochen', abgebrochen: true };
      throw e;
    } finally {
      _abort = null;
    }
    const summe = await pruefeSumme(info, assetName, ziel);
    if (!summe.ok) {
      try { fs.unlinkSync(ziel); } catch (e) { /* egal */ }
      return { ok: false, fehler: 'Pruefsumme stimmt nicht (' + summe.berechnet + ')' };
    }
    _download = { pfad: ziel, art: info.art, version: info.version, sha256: summe.berechnet };
    // Wichtig: den Stand merken. Sonst ist "Beim Neustart
    // installieren" nach einem Neustart wertlos - der Pfad lebte nur
    // im Arbeitsspeicher.
    try {
      const cfg = loadConfig();
      cfg.updateDownloaded = { ..._download, geladen: new Date().toISOString() };
      saveConfig(cfg);
    } catch (e) { log.trotz(e, 'update.download'); }
    log.logHinweis('update', 'Update ' + info.version + ' geladen: ' + ziel);
    return { ok: true, datei: ziel, art: info.art, version: info.version, sha256: summe.berechnet };
  } catch (e) {
    log.trotz(e, 'update.download');
    return { ok: false, fehler: e.message };
  }
}

// Die portable EXE tauschen, sobald dieser Prozess beendet ist.
//
// Windows laesst eine laufende EXE nicht ersetzen. Deshalb wartet ein
// kleines Skript auf unsere PID, kopiert die neue Datei darueber und
// startet das Tool neu.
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

// Die App beenden und das Update installieren.
function starteUpdateInstallation() {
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
  try {
    if (d.art === 'setup') {
      spawn(d.pfad, [], { detached: true, stdio: 'ignore', windowsHide: false }).unref();
    } else if (d.art === 'portable') {
      const alt = portableExe();
      tauschePortable(d.pfad, alt, process.pid);
    } else {
      return { ok: false, fehler: 'manuell' };
    }
    // Der Stand ist verbraucht - sonst wuerde ein alter Download beim
    // naechsten Start erneut angeboten.
    try {
      const cfg = loadConfig();
      delete cfg.updateDownloaded;
      saveConfig(cfg);
    } catch (e) { /* egal */ }
    // Dem Skript Zeit geben, sich zu starten, bevor der Prozess endet.
    setTimeout(() => { try { app.quit(); } catch (e) { /* egal */ } }, 300);
    return { ok: true };
  } catch (e) {
    log.trotz(e, 'update.install');
    return { ok: false, fehler: e.message };
  }
}

// Ergebnis des letzten portable-Austauschs melden.
//
// Das Skript schreibt OK oder FEHLER neben die EXE. So bleibt ein
// fehlgeschlagener Austausch nicht unsichtbar (das Fenster laeuft
// versteckt und hat kein "pause" mehr).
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
//
// Wichtig: Nicht sofort beim Start - dann wuerde der erste Start
// 15 Sekunden laenger dauern. Der erste Check passiert nach einer
// Minute, der Rest alle 6 Stunden.
function planeUpdatePruefungen() {
  const startePruefung = () => {
    pruefeUpdate().then(() => meldeUpdate()).catch(e => log.trotz(e, 'update.plan'));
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
};
