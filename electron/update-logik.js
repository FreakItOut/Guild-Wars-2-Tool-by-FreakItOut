// ============================================================
// Reine Logik der Update-Pruefung
// ============================================================
// Dieses Modul kennt kein Electron. Dadurch laesst es sich ohne
// laufende App testen (tools/test-update-logik.js).
//
// In electron/update.js stehen die Netzwerk- und Dateizugriffe; hier
// nur die Regeln: Welche Version ist neuer, welches Asset passt?
const path = require('path');

// Zwei Versionen vergleichen: -1, 0 oder 1.
//
// Wichtig: nur die Zahlen zaehlen. "v1.2.3" und "1.2.3-beta" sind
// dieselbe Version; ein vorangestelltes "v" ist kein Unterschied.
function vergleicheVersionen(a, b) {
  const teile = (v) => String(v || '')
    .trim()
    .replace(/^v/i, '')
    .split('-')[0]
    .split('.')
    .map(n => parseInt(n, 10) || 0);
  const x = teile(a);
  const y = teile(b);
  const len = Math.max(x.length, y.length);
  for (let i = 0; i < len; i++) {
    const dx = x[i] || 0;
    const dy = y[i] || 0;
    if (dx > dy) return 1;
    if (dx < dy) return -1;
  }
  return 0;
}

// Aus den Assets das passende Bild waehlen.
//
// Reihenfolge: Installer (Setup) vor portabler EXE vor ZIP.
function waehleAsset(assets) {
  const liste = Array.isArray(assets) ? assets : [];
  const name = (a) => String((a && a.name) || '');
  const setup = liste.find(a => /setup.*\.exe$/i.test(name(a)));
  const portabel = liste.find(a => /\.exe$/i.test(name(a)) && !/setup|uninstall/i.test(name(a)));
  const zip = liste.find(a => /\.zip$/i.test(name(a)));
  const sums = liste.find(a => /sha256|sums/i.test(name(a)));
  return { setup, portabel, zip, sums };
}

// Welches Asset passt zu DIESER Installation?
//
// Wichtig: Eine portable Installation darf nicht den Installer
// herunterladen - sie kann ihn zwar starten, wuerde damit aber eine
// zweite Installation anlegen. Umgekehrt soll eine installierte
// Version den Installer bekommen, damit die Verknuepfungen stimmen.
function waehleFuerInstallation(assets, portabel) {
  const a = waehleAsset(assets);
  if (portabel) return { asset: a.portabel || a.setup || a.zip, art: a.portabel ? 'portable' : (a.setup ? 'setup' : (a.zip ? 'zip' : '')) };
  return { asset: a.setup || a.portabel || a.zip, art: a.setup ? 'setup' : (a.portabel ? 'portable' : (a.zip ? 'zip' : '')) };
}

// Eine SHA256SUMS-Zeile finden: "<hash>  <dateiname>".
function summeFuer(text, dateiname) {
  const ziel = String(dateiname || '').trim();
  if (!ziel) return '';
  for (const zeile of String(text || '').split(/\r?\n/)) {
    const m = zeile.trim().match(/^([a-f0-9]{64})\s+\*?(.+)$/i);
    if (m && m[2].trim() === ziel) return m[1].toLowerCase();
  }
  return '';
}

// ============================================================
// Ausbau 1.3: Kanaele, Auswahl, Fortsetzen, Rollback
// ============================================================

// Update-Kanal aus der Config ('stable' | 'beta').
function kanalFuer(cfg) {
  return cfg && cfg.updateChannel === 'beta' ? 'beta' : 'stable';
}

// Adresse der GitHub-Releases-API fuer den Kanal.
function releasesApiUrl(repo, kanal) {
  const basis = 'https://api.github.com/repos/' + String(repo || '') + '/releases';
  return kanal === 'beta' ? basis + '?per_page=20' : basis + '/latest';
}

// Version eines Release-Objekts (ohne fuehrendes "v").
function releaseVersion(release) {
  return String((release && (release.tag_name || release.name)) || '').trim().replace(/^v/i, '');
}

// Aus der Release-Liste die neueste nicht-Draft-Version waehlen.
// Prereleases zaehlen im Beta-Kanal ausdruecklich mit.
function waehleNeuesteRelease(releases) {
  const liste = Array.isArray(releases) ? releases : [];
  let beste = null;
  let besteVersion = '';
  let besteZeit = -1;
  for (const r of liste) {
    if (!r || r.draft) continue;
    const version = releaseVersion(r);
    if (!version) continue;
    const cmp = beste ? vergleicheVersionen(version, besteVersion) : 1;
    const zeit = Date.parse(String(r.published_at || r.created_at || '')) || 0;
    if (!beste || cmp > 0 || (cmp === 0 && zeit > besteZeit)) {
      beste = r;
      besteVersion = version;
      besteZeit = zeit;
    }
  }
  return beste;
}

// Wurde diese Version vom Nutzer uebersprungen?
// Der manuelle Check ignoriert skipUpdateVersion.
function istUebersprungen(version, cfg, manuell) {
  if (manuell) return false;
  const skip = String((cfg && cfg.skipUpdateVersion) || '').trim().replace(/^v/i, '');
  if (!skip) return false;
  return String(version || '').trim().replace(/^v/i, '') === skip;
}

// Soll ein automatisch gefundenes Update im Hintergrund geladen werden?
// Nur wenn eingeschaltet, verfuegbar, nicht uebersprungen und nicht
// bereits in passender Version geladen.
function sollAutoDownload(info, cfg) {
  try {
    if (!cfg || cfg.updateAutoDownload !== true) return false;
    if (!info || info.ok === false || !info.verfuegbar || !info.version) return false;
    if (istUebersprungen(info.version, cfg, false)) return false;
    const geladen = cfg.updateDownloaded;
    if (geladen && String(geladen.version || '') === String(info.version)) return false;
    return true;
  } catch (e) {
    return false;
  }
}

// Pfad der unvollstaendigen Download-Datei.
function teilDatei(ziel) {
  return String(ziel || '') + '.part';
}

// Range-Kopf fuer einen fortgesetzten Download.
function rangeAnfrage(vorhandeneBytes) {
  const n = Number(vorhandeneBytes) || 0;
  return n > 0 ? { Range: 'bytes=' + n + '-' } : {};
}

// Content-Range lesen: "bytes 100-199/200" oder "bytes */200".
function parseContentRange(wert) {
  const m = String(wert || '').trim().match(/^bytes\s+(?:(\d+)-(\d+)|\*)\/(\d+|\*)$/i);
  if (!m) return null;
  return {
    start: m[1] === undefined ? null : Number(m[1]),
    end: m[2] === undefined ? null : Number(m[2]),
    total: m[3] === '*' ? null : Number(m[3]),
  };
}

// Gesamtgroesse aus Status und Koepfen bestimmen.
function gesamtGroesse(status, contentRange, contentLength, vorhanden) {
  const offset = Number(vorhanden) || 0;
  const cr = parseContentRange(contentRange);
  if (status === 206 && cr && Number.isFinite(cr.total) && cr.total > 0) return cr.total;
  const cl = Number(contentLength) || 0;
  if (status === 206) return cl > 0 ? cl + offset : 0;
  return cl > 0 ? cl : 0;
}

// Fortschritt als Anteil 0..1 fuer die Taskleiste.
function fortschrittAnteil(empfangen, gesamt) {
  const e = Number(empfangen) || 0;
  const g = Number(gesamt) || 0;
  if (g <= 0) return 0;
  return Math.min(1, Math.max(0, e / g));
}

// Zielpfad der portablen Update-Datei.
function portableUpdateZiel(exePfad, version) {
  const exe = String(exePfad || '');
  const ordner = path.dirname(exe);
  const basis = path.basename(exe, path.extname(exe));
  return path.join(ordner, basis + ' ' + String(version || '') + '.new.exe');
}

// Gehoert dieser Dateiname zu unseren Update-Dateien der portablen EXE?
// Nur solche Dateien darf das Aufraeumen loeschen.
function istEigeneUpdateDatei(name, exePfad) {
  const exe = String(exePfad || '');
  const basis = path.basename(exe, path.extname(exe));
  if (!basis) return false;
  const escaped = basis.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp('^' + escaped + ' .+\\.new\\.exe(\\.part)?$', 'i').test(String(name || ''));
}

// Gehoert eine Datei im Downloads-Ordner zu unserem Installer?
function istEigenerDownload(name) {
  const n = String(name || '');
  if (!/^guild[ ._-]*wars[ ._-]*2[ ._-]*tool/i.test(n)) return false;
  return /\.exe(\.part)?$/i.test(n);
}

// Darf die bisherige EXE als .bak gesichert werden?
// Ohne .bak immer; sonst nur, wenn die aktuelle Version neuer als die
// gesicherte ist (kein endloses Ueberschreiben).
function rollbackBakSchreiben(bakExistiert, aktuelleVersion, bakVersion) {
  if (!bakExistiert) return true;
  if (!bakVersion) return false;
  return vergleicheVersionen(aktuelleVersion, bakVersion) > 0;
}

module.exports = {
  vergleicheVersionen, waehleAsset, waehleFuerInstallation, summeFuer,
  kanalFuer, releasesApiUrl, releaseVersion, waehleNeuesteRelease,
  istUebersprungen, sollAutoDownload, teilDatei, rangeAnfrage, parseContentRange,
  gesamtGroesse, fortschrittAnteil, portableUpdateZiel,
  istEigeneUpdateDatei, istEigenerDownload, rollbackBakSchreiben,
};
