// ============================================================
// Diagnose-Assistent und Problem melden
// ============================================================
// Der Assistent prueft schnell und nicht-destruktiv die wichtigsten
// Voraussetzungen. Werte enthalten niemals Schluessel, Passwoerter,
// Webhooks oder Benutzerpfade.
const fs = require('fs');
const os = require('os');
const path = require('path');
const log = require('./logging');
const { redigiere } = require('./redaktion');

const REPO = 'FreakItOut/Guild-Wars-2-Tool-by-FreakItOut';
const ISSUE_URL = 'https://github.com/' + REPO + '/issues/new';
const MAX_URL_LAENGE = 6000;

function dateiVersion() {
  try {
    const roh = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
    return String(roh.version || '');
  } catch (e) { return ''; }
}

function eintrag(id, status, wert, aktion) {
  const e = { id, status };
  if (wert !== undefined && wert !== null && String(wert) !== '') e.wert = String(wert);
  if (aktion) e.aktion = aktion;
  return e;
}

function pruefeSchreibrecht(pfad) {
  try {
    if (fs.existsSync(pfad)) {
      const st = fs.statSync(pfad);
      fs.accessSync(st.isDirectory() ? pfad : path.dirname(pfad), fs.constants.W_OK);
      return true;
    }
    let dir = path.dirname(pfad);
    while (dir && !fs.existsSync(dir)) {
      const up = path.dirname(dir);
      if (up === dir) break;
      dir = up;
    }
    if (dir && fs.existsSync(dir)) {
      fs.accessSync(dir, fs.constants.W_OK);
      return true;
    }
  } catch (e) { return false; }
  return false;
}

function freierPlatzMb(pfad) {
  try {
    if (typeof fs.statfsSync === 'function') {
      const st = fs.statfsSync(pfad);
      const frei = Number(st.bavail) * Number(st.bsize);
      if (Number.isFinite(frei)) return Math.round(frei / (1024 * 1024));
    }
  } catch (e) { /* nicht ermittelbar */ }
  return null;
}

async function diagAssistent(optionen) {
  const start = Date.now();
  const o = optionen || {};
  const cfgModul = o.config || require('./config');
  const loadConfig = typeof o.loadConfig === 'function' ? o.loadConfig : cfgModul.loadConfig;
  const dataDir = typeof o.dataDir === 'function' ? o.dataDir()
    : (typeof o.dataDir === 'string' ? o.dataDir : cfgModul.dataDirPath());
  const backup = o.backup || require('./backup');
  const loginBild = o.loginBild || require('./login-bild');
  const vaultModul = o.vault || require('./vault');
  const eintraege = [];

  let cfg = null;
  try {
    cfg = loadConfig();
    const soll = Number(cfgModul.DEFAULT_CONFIG && cfgModul.DEFAULT_CONFIG.configVersion) || 4;
    const version = Number(cfg && cfg.configVersion) || 0;
    if (version >= soll) eintraege.push(eintrag('config', 'ok', 'Version ' + version));
    else eintraege.push(eintrag('config', 'warn', 'Version ' + version + ' (erwartet ' + soll + ')', 'einstellungen'));
  } catch (e) {
    eintraege.push(eintrag('config', 'fail', 'Konfiguration nicht lesbar', 'einstellungen'));
    cfg = {};
  }
  const c = cfg && typeof cfg === 'object' ? cfg : {};

  // GW2-EXE
  try {
    const exe = String(c.gw2Exe || '').trim();
    if (!exe) eintraege.push(eintrag('gw2Exe', 'fail', 'nicht gesetzt', 'pfade'));
    else if (!fs.existsSync(exe)) eintraege.push(eintrag('gw2Exe', 'fail', 'Datei fehlt', 'pfade'));
    else eintraege.push(eintrag('gw2Exe', 'ok', 'vorhanden'));
  } catch (e) { eintraege.push(eintrag('gw2Exe', 'fail', 'Pruefung fehlgeschlagen', 'pfade')); }

  // Blish HUD (nur wenn aktiviert)
  try {
    if (c.launchBlish) {
      const b = String(c.blishExe || '').trim();
      if (!b) eintraege.push(eintrag('blish', 'warn', 'Blish HUD aktiv, aber kein Pfad gesetzt', 'pfade'));
      else if (!fs.existsSync(b)) eintraege.push(eintrag('blish', 'fail', 'Blish-HUD-Datei fehlt', 'pfade'));
      else eintraege.push(eintrag('blish', 'ok', 'Blish HUD gefunden'));
    } else {
      eintraege.push(eintrag('blish', 'ok', 'Blish HUD nicht aktiv'));
    }
  } catch (e) { eintraege.push(eintrag('blish', 'warn', 'nicht pruefbar', 'pfade')); }

  // API-Schluessel (nur vorhanden ja/nein)
  try {
    const hat = !!(c.apiKeyEnc || c.apiKey);
    eintraege.push(hat
      ? eintrag('apiKey', 'ok', 'API-Schluessel hinterlegt')
      : eintrag('apiKey', 'warn', 'kein API-Schluessel hinterlegt', 'einstellungen'));
  } catch (e) { eintraege.push(eintrag('apiKey', 'warn', 'nicht pruefbar', 'einstellungen')); }

  // Schloss
  try {
    const eingerichtet = !!c.lockEnabled;
    if (!eingerichtet) eintraege.push(eintrag('schloss', 'ok', 'kein Schloss eingerichtet'));
    else {
      const gesperrt = typeof vaultModul.istGesperrt === 'function' && vaultModul.istGesperrt();
      eintraege.push(gesperrt
        ? eintrag('schloss', 'warn', 'Schloss aktiv, gerade gesperrt', 'einstellungen')
        : eintrag('schloss', 'ok', 'Schloss aktiv, entsperrt'));
    }
  } catch (e) { eintraege.push(eintrag('schloss', 'warn', 'nicht pruefbar')); }

  // Sicherungsordner
  try {
    const ordner = backup.basisPfad ? backup.basisPfad() : '';
    const schreibbar = ordner ? pruefeSchreibrecht(ordner) : false;
    let cloud = false;
    try { cloud = !!(backup.istCloudPfad && backup.istCloudPfad(ordner)); } catch (e) { cloud = false; }
    if (!schreibbar) eintraege.push(eintrag('backupOrdner', 'fail', 'Sicherungsordner nicht beschreibbar', 'sicherung'));
    else if (cloud) eintraege.push(eintrag('backupOrdner', 'warn', 'Cloud-Ordner (Synchronisation kann Dateien sperren)', 'sicherung'));
    else eintraege.push(eintrag('backupOrdner', 'ok', 'Sicherungsordner beschreibbar'));
  } catch (e) { eintraege.push(eintrag('backupOrdner', 'warn', 'nicht pruefbar', 'sicherung')); }

  // Letzte Sicherung
  try {
    const st = typeof backup.status === 'function' ? backup.status() : null;
    if (!st || !Number(st.anzahl)) {
      eintraege.push(eintrag('backupLetzte', 'warn', 'keine Sicherung vorhanden', 'sicherung'));
    } else if (st.defekt) {
      eintraege.push(eintrag('backupLetzte', 'fail', 'neueste Sicherung defekt', 'sicherung'));
    } else {
      let text = st.anzahl + ' Sicherung(en)';
      if (st.alterTage !== null && st.alterTage !== undefined) text += ', neueste ' + st.alterTage + ' Tag(e) alt';
      eintraege.push(eintrag('backupLetzte', st.geprueft ? 'ok' : 'warn', text, 'sicherung'));
    }
  } catch (e) { eintraege.push(eintrag('backupLetzte', 'warn', 'nicht pruefbar', 'sicherung')); }

  // Login-Template / Bildvergleich
  try {
    let profile = 0;
    let legacy = false;
    try { profile = loginBild.ladeLoginProfile(dataDir).length; } catch (e) { profile = 0; }
    try { legacy = !!loginBild.ladeLoginTemplate(dataDir); } catch (e) { legacy = false; }
    const anzahl = profile > 0 ? profile : (legacy ? 1 : 0);
    if (c.loginAutoDetect === false) {
      eintraege.push(eintrag('loginTemplate', 'warn', 'Bildvergleich aus' + (anzahl ? ' (' + anzahl + ' Vorlage)' : ''), 'einstellungen'));
    } else if (anzahl <= 0) {
      eintraege.push(eintrag('loginTemplate', 'warn', 'kein Login-Template vorhanden', 'kalibrieren'));
    } else {
      eintraege.push(eintrag('loginTemplate', 'ok', anzahl + ' Login-Template-Profil(e)'));
    }
  } catch (e) { eintraege.push(eintrag('loginTemplate', 'warn', 'nicht pruefbar', 'kalibrieren')); }

  // Update (nur lokal)
  try {
    const d = c.updateDownloaded;
    if (d && d.pfad) {
      if (fs.existsSync(d.pfad)) {
        eintraege.push(eintrag('update', 'ok', 'Update ' + String(d.version || '?') + ' geladen'));
      } else {
        eintraege.push(eintrag('update', 'warn', 'Update geladen, Datei fehlt', 'einstellungen'));
      }
    } else {
      eintraege.push(eintrag('update', 'ok', 'kein Update geladen'));
    }
  } catch (e) { eintraege.push(eintrag('update', 'warn', 'nicht pruefbar')); }

  // Speicherplatz (schnell ueber statfs, kein PowerShell)
  try {
    const frei = freierPlatzMb(dataDir);
    eintraege.push(frei === null
      ? eintrag('speicherplatz', 'warn', 'nicht ermittelbar')
      : eintrag('speicherplatz', frei < 500 ? 'warn' : 'ok', 'frei ' + frei + ' MB'));
  } catch (e) { eintraege.push(eintrag('speicherplatz', 'warn', 'nicht ermittelbar')); }

  // Protokolldatei beschreibbar
  try {
    const logPfad = typeof log.pfad === 'function' ? log.pfad() : '';
    const ok = logPfad ? pruefeSchreibrecht(logPfad) : false;
    eintraege.push(ok ? eintrag('logdatei', 'ok', 'Protokoll beschreibbar')
      : eintrag('logdatei', 'warn', 'Protokoll nicht beschreibbar', 'pfade'));
  } catch (e) { eintraege.push(eintrag('logdatei', 'warn', 'nicht pruefbar', 'pfade')); }

  const zusammenfassung = { ok: 0, warn: 0, fail: 0 };
  for (const e of eintraege) {
    if (e.status === 'ok') zusammenfassung.ok++;
    else if (e.status === 'warn') zusammenfassung.warn++;
    else zusammenfassung.fail++;
  }
  return { ok: true, geprueftMs: Math.max(0, Date.now() - start), eintraege, zusammenfassung };
}

function entferneBenutzerPfade(text) {
  let s = String(text || '');
  s = s.replace(/([A-Za-z]:\\Users\\)[^\\\s"']+/gi, '$1[Benutzer]');
  s = s.replace(/(\/home\/)[^\/\s"']+/gi, '$1[Benutzer]');
  s = s.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[E-Mail]');
  return s;
}

function appVersion(optionen) {
  const o = optionen || {};
  if (o.appVersion) return String(o.appVersion);
  try {
    if (typeof o.appName === 'function') return String(o.appName());
  } catch (e) { /* egal */ }
  return dateiVersion() || 'unbekannt';
}

function windowsInfo() {
  try {
    const rel = typeof os.release === 'function' ? os.release() : '';
    const platt = typeof os.platform === 'function' ? os.platform() : process.platform;
    return (platt === 'win32' ? 'Windows ' : String(platt) + ' ') + String(rel || '');
  } catch (e) { return 'unbekannt'; }
}

async function diagProblem(optionen) {
  const o = optionen || {};
  let assistent = o.assistent;
  if (!assistent) {
    try { assistent = await diagAssistent(o); } catch (e) {
      assistent = { ok: false, geprueftMs: 0, eintraege: [], zusammenfassung: { ok: 0, warn: 0, fail: 0 } };
    }
  }
  const version = appVersion(o);
  const titel = 'Problem mit Guild Wars 2 Tool (Version ' + version + ')';
  const zeilen = assistent.eintraege.map(e => '- ' + e.id + ': ' + e.status + (e.wert ? ' - ' + e.wert : ''));
  const roh = [
    'Beschreibung des Problems:',
    '(bitte hier beschreiben, was passiert ist)',
    '',
    'Umgebung:',
    '- App-Version: ' + version,
    '- System: ' + windowsInfo(),
    '',
    'Diagnose-Assistent:',
    'ok: ' + assistent.zusammenfassung.ok + ', warn: ' + assistent.zusammenfassung.warn + ', fail: ' + assistent.zusammenfassung.fail,
    ...zeilen,
    '',
    'Hinweis: Bitte die Diagnose-ZIP (Einstellungen -> Diagnose) an das Issue anhaengen.',
    'Keine Passwoerter, API-Schluessel oder Webhooks einfuegen.',
  ].join('\n');
  const koerper = entferneBenutzerPfade(redigiere(roh)).slice(0, 4000);
  const basisUrl = ISSUE_URL + '?template=bug_report.yml&title=' + encodeURIComponent(titel) + '&body=';
  let bodyText = koerper;
  let url = basisUrl + encodeURIComponent(bodyText);
  while (url.length > MAX_URL_LAENGE && bodyText.length > 100) {
    bodyText = bodyText.slice(0, Math.max(100, bodyText.length - 200));
    url = basisUrl + encodeURIComponent(bodyText + '\n...');
  }
  if (url.length > MAX_URL_LAENGE) url = url.slice(0, MAX_URL_LAENGE);
  return { ok: true, titel, koerper: bodyText, url };
}

module.exports = {
  REPO,
  ISSUE_URL,
  MAX_URL_LAENGE,
  diagAssistent,
  diagProblem,
  pruefeSchreibrecht,
};
