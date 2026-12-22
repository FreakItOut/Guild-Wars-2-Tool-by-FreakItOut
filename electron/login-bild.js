// ============================================================
// Login per Bildvergleich: Fensteraufnahme, Template, Umrechnung
// ============================================================
// Die reine Bildsuche liegt in bildsuche.js. Dieses Modul holt den
// Screenshot ueber desktopCapturer (nur zur Laufzeit, mit Timeout),
// findet das GW2-Fenster und verwaltet das Login-Template im
// Datenordner. Alle Electron-Aufrufe sind injizierbar, damit die
// Logik ohne Electron getestet werden kann.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bildsuche = require('./bildsuche');

const THUMBNAIL_BREITE = 960;
const THUMBNAIL_HOEHE = 540;
const TEMPLATE_BREITE = 96;
const TEMPLATE_HOEHE = 54;
const STANDARD_SCHWELLE = bildsuche.STANDARD_SCHWELLE;
const TEMPLATE_PNG = 'login-template.png';
const TEMPLATE_META = 'login-template.json';
const PROFIL_ORDNER = 'login-profile';
const PROFIL_INDEX = 'index.json';
const MAX_PROFILE = 8;

function titelListeFuer(name) {
  const n = String(name || '').trim();
  const liste = [];
  if (n) {
    liste.push(n + ' \u2013 Guild Wars 2');
    liste.push(n);
  }
  liste.push('Guild Wars 2');
  return liste;
}

function titelListeAusConfig(cfg) {
  const out = [];
  const konten = (cfg && Array.isArray(cfg.accounts)) ? cfg.accounts : [];
  const aktiv = konten.find(a => a && a.id === (cfg && cfg.activeAccountId));
  const reihenfolge = [];
  if (aktiv) reihenfolge.push(aktiv);
  for (const a of konten) if (a && a !== aktiv) reihenfolge.push(a);
  for (const a of reihenfolge) {
    for (const t of titelListeFuer(a && a.name)) if (out.indexOf(t) < 0) out.push(t);
  }
  for (const t of titelListeFuer('')) if (out.indexOf(t) < 0) out.push(t);
  return out;
}

function quelleGroesse(quelle) {
  try {
    if (!quelle) return 0;
    if (quelle.bild && quelle.bild.width && quelle.bild.height) return quelle.bild.width * quelle.bild.height;
    const th = quelle.thumbnail;
    if (th && typeof th.getSize === 'function') {
      const s = th.getSize();
      if (s && s.width && s.height) return s.width * s.height;
    }
    if (quelle.width && quelle.height) return Number(quelle.width) * Number(quelle.height);
    if (th && th.width && th.height) return Number(th.width) * Number(th.height);
  } catch (e) { /* egal */ }
  return 0;
}

function quelleHatBild(quelle) {
  if (!quelle) return false;
  if (quelle.bild && quelle.bild.data && quelle.bild.width > 0 && quelle.bild.height > 0) return true;
  const th = quelle.thumbnail;
  if (!th) return false;
  try {
    if (typeof th.isEmpty === 'function' && th.isEmpty()) return false;
    if (typeof th.toPNG === 'function' || typeof th.toBitmap === 'function') return true;
  } catch (e) { /* egal */ }
  return false;
}

// Fensterquelle anhand Titel/PID suchen. Zuerst exakte Titel, dann
// Teilstring, dann GW2-Titel, dann PID in der Quellen-ID, zuletzt
// optional die groesste Quelle.
function waehleFensterQuelle(sources, opts) {
  const o = opts || {};
  const liste = (Array.isArray(sources) ? sources : []).filter(quelleHatBild);
  if (!liste.length) return null;
  const titel = [];
  for (const t of (Array.isArray(o.titelListe) ? o.titelListe : [])) {
    if (t && String(t).trim()) titel.push(String(t).trim().toLowerCase());
  }
  if (o.titel && String(o.titel).trim()) titel.push(String(o.titel).trim().toLowerCase());
  for (const t of titel) {
    const exakt = liste.find(s => String(s.name || '').trim().toLowerCase() === t);
    if (exakt) return exakt;
  }
  for (const t of titel) {
    const teil = liste.find(s => String(s.name || '').toLowerCase().includes(t));
    if (teil) return teil;
  }
  const gw2 = liste.filter(s => /guild\s*wars\s*2/i.test(String(s.name || '')));
  if (gw2.length) {
    gw2.sort((a, b) => quelleGroesse(b) - quelleGroesse(a));
    return gw2[0];
  }
  if (o.pid) {
    const pid = String(o.pid).replace(/[^0-9]/g, '');
    if (pid) {
      const re = new RegExp('(^|[:\\-])' + pid + '($|[:\\-])');
      const perId = liste.find(s => re.test(String(s.id || '')));
      if (perId) return perId;
    }
  }
  if (liste.length === 1) return liste[0];
  if (o.fallbackGroesstes) {
    const sortiert = liste.slice().sort((a, b) => quelleGroesse(b) - quelleGroesse(a));
    return sortiert[0] || null;
  }
  return null;
}

function bildAusQuelle(quelle) {
  if (!quelle) return null;
  if (quelle.bild && quelle.bild.data && quelle.bild.width > 0 && quelle.bild.height > 0) return quelle.bild;
  const th = quelle.thumbnail;
  if (!th) return null;
  try {
    if (typeof th.toPNG === 'function') {
      const png = th.toPNG();
      if (png && png.length) {
        const bild = bildsuche.lesePng(png);
        if (bild) return bild;
      }
    }
    if (typeof th.toBitmap === 'function') {
      const groesse = typeof th.getSize === 'function' ? th.getSize() : null;
      const raw = th.toBitmap();
      if (groesse && raw && raw.length >= groesse.width * groesse.height * 4) {
        const out = Buffer.alloc(groesse.width * groesse.height * 4);
        const bgra = process.platform === 'win32';
        for (let i = 0; i < out.length; i += 4) {
          if (bgra) {
            out[i] = raw[i + 2]; out[i + 1] = raw[i + 1]; out[i + 2] = raw[i]; out[i + 3] = raw[i + 3];
          } else {
            out[i] = raw[i]; out[i + 1] = raw[i + 1]; out[i + 2] = raw[i + 2]; out[i + 3] = raw[i + 3];
          }
        }
        return { width: groesse.width, height: groesse.height, data: out };
      }
    }
  } catch (e) { return null; }
  return null;
}

// Einen Screenshot des GW2-Fensters holen. Gibt null zurueck, wenn
// desktopCapturer fehlt, keine passende Quelle da ist oder ein Fehler
// auftritt - der Aufrufer faellt dann auf die Kalibrierung zurueck.
async function holeFensterScreenshot(pid, opts) {
  const o = opts || {};
  let dc = o.desktopCapturer;
  if (!dc) {
    try { dc = require('electron').desktopCapturer; } catch (e) { dc = null; }
  }
  if (!dc || typeof dc.getSources !== 'function') return null;
  const thumbnailSize = o.thumbnailSize || { width: THUMBNAIL_BREITE, height: THUMBNAIL_HOEHE };
  let quellen = null;
  try {
    quellen = await dc.getSources({ types: ['window'], thumbnailSize, fetchWindowIcons: false });
  } catch (e) {
    return null;
  }
  const quelle = waehleFensterQuelle(quellen, {
    ...o,
    pid: pid !== undefined && pid !== null ? pid : o.pid,
  });
  if (!quelle) return null;
  const bild = bildAusQuelle(quelle);
  if (!bild) return null;
  return {
    bild,
    quelle: {
      id: String(quelle.id || ''),
      name: String(quelle.name || ''),
      width: bild.width,
      height: bild.height,
    },
  };
}

let _letzteAufnahme = { schluessel: '', zeit: 0, wert: null };

function setzeScreenshotCacheZurueck() {
  _letzteAufnahme = { schluessel: '', zeit: 0, wert: null };
}

// Screenshot mit Timeout und kurzer Drosselung (keine parallelen
// Aufnahmen kurz hintereinander fuer dasselbe Fenster).
async function holeFensterScreenshotMitTimeout(pid, opts) {
  const o = opts || {};
  const timeoutMs = Number.isFinite(Number(o.timeoutMs)) ? Math.max(200, Number(o.timeoutMs)) : 3000;
  const drosselMs = Number.isFinite(Number(o.drosselMs)) ? Math.max(0, Number(o.drosselMs)) : 750;
  const schluessel = String(pid || '') + '|' + (Array.isArray(o.titelListe) ? o.titelListe.join('|') : '');
  const jetzt = Date.now();
  if (drosselMs > 0 && _letzteAufnahme.wert && _letzteAufnahme.schluessel === schluessel
    && (jetzt - _letzteAufnahme.zeit) < drosselMs) {
    return _letzteAufnahme.wert;
  }
  let timer = null;
  const timeout = new Promise(resolve => {
    // Wichtig: Timer NICHT unref()'en. Haengt getSources() (oder der
    // Test mit einer nie aufloesenden Quelle), wuerde Node den Event-Loop
    // sonst beenden, bevor der Timeout feuert. Im finally wird er
    // weiterhin aufgeraeumt.
    timer = setTimeout(() => resolve(null), timeoutMs);
  });
  try {
    const wert = await Promise.race([holeFensterScreenshot(pid, o), timeout]);
    if (wert && drosselMs > 0) {
      _letzteAufnahme = { schluessel, zeit: Date.now(), wert };
    }
    return wert;
  } catch (e) {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// ============================================================
// Template speichern / laden / entfernen
// ============================================================
function templatePfade(dir) {
  return {
    png: path.join(String(dir || ''), TEMPLATE_PNG),
    meta: path.join(String(dir || ''), TEMPLATE_META),
  };
}

// ============================================================
// Mehrere Template-Profile (Monitor / DPI / Fenstermodus)
// ============================================================
function normalisiereUmgebung(umgebung) {
  const u = umgebung && typeof umgebung === 'object' ? umgebung : {};
  const b = (u.bounds && typeof u.bounds === 'object') ? u.bounds : {};
  return {
    monitorId: u.monitorId !== undefined && u.monitorId !== null ? String(u.monitorId) : '',
    bounds: {
      x: Number(b.x) || 0,
      y: Number(b.y) || 0,
      width: Number(b.width) || 0,
      height: Number(b.height) || 0,
    },
    scaleFactor: Number(u.scaleFactor) > 0 ? Number(u.scaleFactor) : 1,
    fullscreen: !!u.fullscreen,
    fensterBreite: Number(u.fensterBreite) > 0 ? Number(u.fensterBreite) : 0,
    fensterHoehe: Number(u.fensterHoehe) > 0 ? Number(u.fensterHoehe) : 0,
  };
}

function profilSchluessel(umgebung) {
  const u = normalisiereUmgebung(umgebung);
  return [
    'm=' + u.monitorId,
    'b=' + [u.bounds.x, u.bounds.y, u.bounds.width, u.bounds.height].join(','),
    's=' + u.scaleFactor,
    'v=' + (u.fullscreen ? 'vollbild' : 'fenster'),
    'f=' + u.fensterBreite + 'x' + u.fensterHoehe,
  ].join(';');
}

function ermittleUmgebung(pid, optionen) {
  const o = optionen || {};
  let display = o.display || null;
  if (!display) {
    try {
      const { screen } = require('electron');
      if (screen && typeof screen.getPrimaryDisplay === 'function') display = screen.getPrimaryDisplay();
    } catch (e) { display = null; }
  }
  const bounds = o.bounds || o.monitorBounds || (display && (display.bounds || display.workArea)) || {};
  return normalisiereUmgebung({
    monitorId: o.monitorId !== undefined ? o.monitorId : (display && display.id !== undefined ? display.id : ''),
    bounds,
    scaleFactor: o.scaleFactor !== undefined ? o.scaleFactor : ((display && display.scaleFactor) || 1),
    fullscreen: o.fullscreen !== undefined ? o.fullscreen : !!o.vollbild,
    fensterBreite: o.fensterBreite || 0,
    fensterHoehe: o.fensterHoehe || 0,
  });
}

function profilVerzeichnis(dir) {
  return path.join(String(dir || ''), PROFIL_ORDNER);
}

function leseProfilIndex(dir) {
  try {
    const datei = path.join(profilVerzeichnis(dir), PROFIL_INDEX);
    if (!fs.existsSync(datei)) return [];
    const roh = JSON.parse(fs.readFileSync(datei, 'utf8'));
    if (!Array.isArray(roh)) return [];
    return roh.filter(e => e && typeof e === 'object' && typeof e.schluessel === 'string' && typeof e.id === 'string')
      .map(e => ({ schluessel: e.schluessel, id: e.id, erstellt: Number(e.erstellt) || 0, meta: e.meta || {} }));
  } catch (e) { return []; }
}

function schreibeProfilIndex(dir, eintraege) {
  const ordner = profilVerzeichnis(dir);
  fs.mkdirSync(ordner, { recursive: true });
  schreibeAtomar(path.join(ordner, PROFIL_INDEX), Buffer.from(JSON.stringify(eintraege, null, 2), 'utf8'));
}

function speichereLoginProfile(dir, schluessel, bild, meta, optionen) {
  try {
    if (!dir) return { ok: false, hinweis: 'kein Datenordner' };
    if (!bild || !bild.data || !(bild.width > 0) || !(bild.height > 0)) return { ok: false, hinweis: 'ungueltiges Template' };
    const png = bildsuche.schreibePng(bild);
    if (!png) return { ok: false, hinweis: 'PNG konnte nicht geschrieben werden' };
    const o = optionen || {};
    const ordner = profilVerzeichnis(dir);
    fs.mkdirSync(ordner, { recursive: true });
    const key = String(schluessel || 'standard');
    const id = crypto.createHash('sha1').update(key).digest('hex');
    const eintraege = leseProfilIndex(dir).filter(e => e.schluessel !== key);
    const eintrag = {
      schluessel: key,
      id,
      erstellt: Number.isFinite(Number(o.erstellt)) ? Number(o.erstellt) : Date.now(),
      meta: normalisiereMeta(meta, bild),
    };
    eintraege.push(eintrag);
    eintraege.sort((a, b) => a.erstellt - b.erstellt);
    // Maximal MAX_PROFILE: aeltestes ersetzen.
    while (eintraege.length > MAX_PROFILE) {
      const alt = eintraege.shift();
      try {
        const altPng = path.join(ordner, 'p-' + alt.id + '.png');
        if (fs.existsSync(altPng)) fs.unlinkSync(altPng);
      } catch (e) { /* egal */ }
    }
    schreibeAtomar(path.join(ordner, 'p-' + id + '.png'), png);
    schreibeProfilIndex(dir, eintraege);
    return { ok: true, meta: eintrag.meta, schluessel: key, id, pfad: path.join(ordner, 'p-' + id + '.png'), anzahl: eintraege.length };
  } catch (e) {
    return { ok: false, hinweis: e.message };
  }
}

function ladeLoginProfile(dir) {
  try {
    if (!dir) return [];
    const ordner = profilVerzeichnis(dir);
    const eintraege = leseProfilIndex(dir);
    const out = [];
    for (const e of eintraege) {
      try {
        const pngPfad = path.join(ordner, 'p-' + e.id + '.png');
        if (!fs.existsSync(pngPfad)) continue;
        const bild = bildsuche.lesePng(fs.readFileSync(pngPfad));
        if (!bild) continue;
        out.push({
          profil: e.schluessel,
          schluessel: e.schluessel,
          erstellt: e.erstellt,
          bild,
          meta: normalisiereMeta(e.meta, bild),
        });
      } catch (e2) { /* defektes Profil ueberspringen */ }
    }
    out.sort((a, b) => b.erstellt - a.erstellt);
    return out;
  } catch (e) { return []; }
}

function entferneAlleLoginProfile(dir) {
  try {
    const ordner = profilVerzeichnis(dir);
    if (!fs.existsSync(ordner)) return 0;
    const anzahl = fs.readdirSync(ordner).length;
    fs.rmSync(ordner, { recursive: true, force: true });
    return anzahl;
  } catch (e) { return 0; }
}

function entferneLegacyTemplate(dir) {
  let entfernt = 0;
  try {
    if (!dir) return 0;
    const pfade = templatePfade(dir);
    for (const p of [pfade.png, pfade.meta]) {
      try { if (fs.existsSync(p)) { fs.unlinkSync(p); entfernt++; } } catch (e) { /* egal */ }
    }
  } catch (e) { /* egal */ }
  return entfernt;
}

function normalisiereMeta(meta, bild) {
  const m = meta && typeof meta === 'object' ? meta : {};
  const breite = Number(m.breite) > 0 ? Number(m.breite) : (bild ? bild.width : 0);
  const hoehe = Number(m.hoehe) > 0 ? Number(m.hoehe) : (bild ? bild.height : 0);
  const fensterBreite = Number(m.fensterBreite) > 0 ? Number(m.fensterBreite) : breite;
  const fensterHoehe = Number(m.fensterHoehe) > 0 ? Number(m.fensterHoehe) : hoehe;
  const relativX = Number(m.relativX);
  const relativY = Number(m.relativY);
  const offsetX = Number.isFinite(Number(m.offsetX)) ? Number(m.offsetX) : breite / 2;
  const offsetY = Number.isFinite(Number(m.offsetY)) ? Number(m.offsetY) : hoehe / 2;
  return {
    breite,
    hoehe,
    fensterBreite,
    fensterHoehe,
    relativX: Number.isFinite(relativX) ? relativX : 0,
    relativY: Number.isFinite(relativY) ? relativY : 0,
    offsetX,
    offsetY,
  };
}

function schreibeAtomar(datei, daten) {
  fs.mkdirSync(path.dirname(datei), { recursive: true });
  const tmp = datei + '.' + process.pid + '.tmp';
  try {
    fs.writeFileSync(tmp, daten);
    try { fs.renameSync(tmp, datei); }
    catch (e) {
      try { if (fs.existsSync(datei)) fs.unlinkSync(datei); } catch (e2) { /* egal */ }
      fs.renameSync(tmp, datei);
    }
  } finally {
    try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch (e) { /* egal */ }
  }
}

function speichereLoginTemplate(dir, bild, meta) {
  try {
    if (!dir) return { ok: false, hinweis: 'kein Datenordner' };
    if (!bild || !bild.data || !(bild.width > 0) || !(bild.height > 0)) {
      return { ok: false, hinweis: 'ungueltiges Template' };
    }
    const png = bildsuche.schreibePng(bild);
    if (!png) return { ok: false, hinweis: 'PNG konnte nicht geschrieben werden' };
    const m = normalisiereMeta(meta, bild);
    const pfade = templatePfade(dir);
    schreibeAtomar(pfade.png, png);
    schreibeAtomar(pfade.meta, Buffer.from(JSON.stringify(m, null, 2), 'utf8'));
    return { ok: true, meta: m, pfad: pfade.png };
  } catch (e) {
    return { ok: false, hinweis: e.message };
  }
}

function ladeLoginTemplate(dir) {
  try {
    if (!dir) return null;
    const pfade = templatePfade(dir);
    if (!fs.existsSync(pfade.png) || !fs.existsSync(pfade.meta)) return null;
    const metaRoh = JSON.parse(fs.readFileSync(pfade.meta, 'utf8'));
    const bild = bildsuche.lesePng(fs.readFileSync(pfade.png));
    if (!bild) return null;
    const meta = normalisiereMeta(metaRoh, bild);
    return { bild, meta };
  } catch (e) {
    return null;
  }
}

function entferneLoginTemplate(dir) {
  if (!dir) return 0;
  const entfernt = entferneLegacyTemplate(dir);
  return entfernt + entferneAlleLoginProfile(dir);
}

// ============================================================
// Zeichnen fuer den Live-Test (Markierung im Screenshot)
// ============================================================
function setzePixel(bild, x, y, farbe) {
  try {
    const xi = Math.round(Number(x));
    const yi = Math.round(Number(y));
    if (!bild || xi < 0 || yi < 0 || xi >= bild.width || yi >= bild.height) return;
    const i = (yi * bild.width + xi) * 4;
    bild.data[i] = farbe[0]; bild.data[i + 1] = farbe[1]; bild.data[i + 2] = farbe[2]; bild.data[i + 3] = farbe[3];
  } catch (e) { /* egal */ }
}

function zeichneRechteck(bild, x, y, w, h, farbe, dicke) {
  if (!bild) return bild;
  const f = farbe || [255, 40, 40, 255];
  const d = Math.max(1, Math.round(dicke || 2));
  const x0 = Math.max(0, Math.round(x));
  const y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(bild.width - 1, Math.round(x + w - 1));
  const y1 = Math.min(bild.height - 1, Math.round(y + h - 1));
  for (let k = 0; k < d; k++) {
    for (let xx = x0; xx <= x1; xx++) {
      setzePixel(bild, xx, y0 + k, f);
      setzePixel(bild, xx, y1 - k, f);
    }
    for (let yy = y0; yy <= y1; yy++) {
      setzePixel(bild, x0 + k, yy, f);
      setzePixel(bild, x1 - k, yy, f);
    }
  }
  return bild;
}

function zeichneKreuz(bild, x, y, arm, farbe, dicke) {
  if (!bild) return bild;
  const f = farbe || [255, 220, 40, 255];
  const a = Math.max(2, Math.round(arm || 8));
  const d = Math.max(1, Math.round(dicke || 2));
  const cx = Math.round(x), cy = Math.round(y);
  for (let k = -Math.floor(d / 2); k <= Math.floor(d / 2); k++) {
    for (let i = -a; i <= a; i++) {
      setzePixel(bild, cx + i, cy + k, f);
      setzePixel(bild, cx + k, cy + i, f);
    }
  }
  return bild;
}

function kopiereBild(bild) {
  return { width: bild.width, height: bild.height, data: Buffer.from(bild.data) };
}

// Eine Vorlage in einem Screenshot suchen (inkl. Skalierung auf die
// aktuelle Screenshotgroesse) und die Klickposition berechnen.
function sucheVorlageInShot(shot, vorlage, optionen) {
  const o = optionen || {};
  try {
    if (!shot || !vorlage || !vorlage.bild || !vorlage.meta) {
      return { gefunden: false, score: 0, hinweis: 'keine Vorlage' };
    }
    let tplBild = vorlage.bild;
    const meta = vorlage.meta;
    let offsetX = Number.isFinite(Number(meta.offsetX)) ? Number(meta.offsetX) : (Number(meta.breite) || tplBild.width) / 2;
    let offsetY = Number.isFinite(Number(meta.offsetY)) ? Number(meta.offsetY) : (Number(meta.hoehe) || tplBild.height) / 2;
    const refB = Number(meta.fensterBreite) || shot.width;
    const refH = Number(meta.fensterHoehe) || shot.height;
    const sx = shot.width / refB;
    const sy = shot.height / refH;
    if (Math.abs(sx - 1) > 0.001 || Math.abs(sy - 1) > 0.001) {
      const nw = Math.max(4, Math.round(tplBild.width * sx));
      const nh = Math.max(4, Math.round(tplBild.height * sy));
      tplBild = bildsuche.skaliereBild(tplBild, nw, nh);
      offsetX *= sx;
      offsetY *= sy;
    }
    const such = bildsuche.findeTemplate(shot, tplBild, { schwelle: o.schwelle });
    if (!such.gefunden) {
      return { gefunden: false, score: such.score, hinweis: such.hinweis || 'unter Schwelle' };
    }
    const klick = rechneKlickposition({
      trefferX: such.x,
      trefferY: such.y,
      offsetX,
      offsetY,
      bildBreite: shot.width,
      bildHoehe: shot.height,
      fensterBounds: o.fensterBounds,
    });
    if (!klick || !(klick.relativX > 0 && klick.relativX < 1 && klick.relativY > 0 && klick.relativY < 1)) {
      return { gefunden: false, score: such.score, hinweis: 'Position ungueltig' };
    }
    return {
      gefunden: true,
      score: such.score,
      hinweis: such.hinweis,
      x: klick.bildX,
      y: klick.bildY,
      relativX: klick.relativX,
      relativY: klick.relativY,
      dipX: klick.dipX,
      dipY: klick.dipY,
      markierung: { x: such.x, y: such.y, w: tplBild.width, h: tplBild.height },
      profil: vorlage.profil || vorlage.schluessel || '',
    };
  } catch (e) {
    return { gefunden: false, score: 0, hinweis: 'Bildvergleich-Fehler' };
  }
}

function ladeVorlagen(dir) {
  const profile = ladeLoginProfile(dir);
  if (profile.length) return profile;
  const legacy = ladeLoginTemplate(dir);
  if (legacy) {
    return [{ profil: 'legacy', schluessel: 'legacy', erstellt: 0, bild: legacy.bild, meta: legacy.meta }];
  }
  return [];
}

// Alle passenden Vorlagen durchsuchen: exaktes Profil zuerst, sonst
// das beste Ergebnis aus allen.
function sucheInVorlagen(shot, vorlagen, optionen) {
  const o = optionen || {};
  const liste = Array.isArray(vorlagen) ? vorlagen : [];
  if (!liste.length) return { gefunden: false, score: 0, hinweis: 'kein Template' };
  const key = o.schluessel || '';
  const reihenfolge = liste.slice();
  if (key) reihenfolge.sort((a, b) => (a.profil === key ? 0 : 1) - (b.profil === key ? 0 : 1));
  let best = null;
  for (const vorlage of reihenfolge) {
    const r = sucheVorlageInShot(shot, vorlage, o);
    if (!best || r.score > best.score) best = r;
    if (r.gefunden && key && vorlage.profil === key) return r;
    if (r.gefunden && !key && reihenfolge.length === 1) return r;
  }
  return best || { gefunden: false, score: 0, hinweis: 'kein Treffer' };
}

// Bildkoordinaten -> relative Fensterposition -> Bildschirm-DIP.
function rechneKlickposition(o) {
  const d = o || {};
  const trefferX = Number(d.trefferX) || 0;
  const trefferY = Number(d.trefferY) || 0;
  const offsetX = Number.isFinite(Number(d.offsetX)) ? Number(d.offsetX) : (Number(d.templateBreite || d.breite) || 0) / 2;
  const offsetY = Number.isFinite(Number(d.offsetY)) ? Number(d.offsetY) : (Number(d.templateHoehe || d.hoehe) || 0) / 2;
  const bildBreite = Number(d.bildBreite || d.fensterBreite);
  const bildHoehe = Number(d.bildHoehe || d.fensterHoehe);
  if (!(bildBreite > 0 && bildHoehe > 0)) return null;
  const bildX = trefferX + offsetX;
  const bildY = trefferY + offsetY;
  const relativX = bildX / bildBreite;
  const relativY = bildY / bildHoehe;
  let dipX = null, dipY = null;
  const b = d.fensterBounds;
  if (b && Number.isFinite(Number(b.x)) && Number.isFinite(Number(b.y))
    && Number(b.width) > 0 && Number(b.height) > 0) {
    dipX = Number(b.x) + relativX * Number(b.width);
    dipY = Number(b.y) + relativY * Number(b.height);
  }
  return { bildX, bildY, relativX, relativY, dipX, dipY };
}

function vorlagenLaden(dir, o) {
  try {
    if (typeof o.ladeVorlagen === 'function') return o.ladeVorlagen(dir) || [];
    if (typeof o.ladeProfile === 'function') return o.ladeProfile(dir) || [];
    if (typeof o.ladeTemplate === 'function') {
      const v = o.ladeTemplate(dir);
      return (v && v.bild && v.meta) ? [{ profil: 'legacy', schluessel: 'legacy', erstellt: 0, bild: v.bild, meta: v.meta }] : [];
    }
    return ladeVorlagen(dir);
  } catch (e) { return []; }
}

async function shotHolen(pid, o, cfg) {
  if (o.screenshot && o.screenshot.data) return o.screenshot;
  try {
    const hole = typeof o.holeScreenshot === 'function' ? o.holeScreenshot : holeFensterScreenshotMitTimeout;
    const ergebnis = await hole(pid, {
      titelListe: o.titelListe || titelListeAusConfig(cfg),
      timeoutMs: o.timeoutMs,
      drosselMs: o.drosselMs,
      desktopCapturer: o.desktopCapturer,
      thumbnailSize: o.thumbnailSize,
      fallbackGroesstes: o.fallbackGroesstes,
    });
    return ergebnis && ergebnis.bild ? ergebnis.bild : ergebnis;
  } catch (e) { return null; }
}

function aktuelleUmgebung(pid, o, shot) {
  if (o.umgebung && typeof o.umgebung === 'object') {
    return normalisiereUmgebung({ ...o.umgebung, fensterBreite: shot.width, fensterHoehe: shot.height });
  }
  return ermittleUmgebung(pid, {
    ...o,
    fensterBreite: shot.width,
    fensterHoehe: shot.height,
  });
}

// Position fuer den Login ermitteln: Bildvergleich zuerst, sonst die
// bestehende Kalibrierung. Gibt immer die Fallback-Werte zurueck.
async function ermittlePosition(optionen) {
  const o = optionen || {};
  const cfg = o.cfg || {};
  const fxKal = Number(cfg.loginClickFX);
  const fyKal = Number(cfg.loginClickFY);
  const basis = { gefunden: false, quelle: 'kalibrierung', fx: fxKal, fy: fyKal, score: 0, hinweis: '' };
  if (cfg.loginAutoDetect === false) return { ...basis, hinweis: 'deaktiviert' };
  const dir = o.dataDir || (() => { try { return require('./config').dataDirPath(); } catch (e) { return ''; } })();
  if (!dir) return { ...basis, hinweis: 'kein Datenordner' };
  const vorlagen = vorlagenLaden(dir, o);
  if (!vorlagen.length) return { ...basis, hinweis: 'kein Template' };
  const shot = await shotHolen(o.pid, o, cfg);
  if (!shot || !shot.data || !(shot.width > 0) || !(shot.height > 0)) {
    return { ...basis, hinweis: 'kein Screenshot' };
  }
  try {
    const umgebung = aktuelleUmgebung(o.pid, o, shot);
    const schluessel = profilSchluessel(umgebung);
    const such = sucheInVorlagen(shot, vorlagen, {
      schwelle: o.schwelle,
      schluessel,
      fensterBounds: o.fensterBounds,
    });
    if (!such.gefunden) {
      return { ...basis, score: such.score, hinweis: such.hinweis || 'unter Schwelle', profil: such.profil };
    }
    return {
      gefunden: true,
      quelle: 'bild',
      fx: such.relativX,
      fy: such.relativY,
      score: such.score,
      x: such.x,
      y: such.y,
      dipX: such.dipX,
      dipY: such.dipY,
      profil: such.profil,
      markierung: such.markierung,
      hinweis: such.hinweis,
    };
  } catch (e) {
    return { ...basis, hinweis: 'Bildvergleich-Fehler' };
  }
}

// Live-Test fuer die Oberflaeche: macht einen Screenshot, sucht die
// Vorlage(n) und liefert ein verkleinertes PNG mit Markierung als
// Data-URL. Schreibt keine Dateien.
async function testeLoginLive(optionen) {
  const o = optionen || {};
  const cfg = o.cfg || {};
  const dir = o.dataDir || (() => { try { return require('./config').dataDirPath(); } catch (e) { return ''; } })();
  const schwelleRoh = Number(o.schwelle);
  const schwelle = Number.isFinite(schwelleRoh) ? schwelleRoh : STANDARD_SCHWELLE;
  const shot = await shotHolen(o.pid, o, cfg);
  if (!shot || !shot.data || !(shot.width > 0) || !(shot.height > 0)) {
    return { ok: false, fehler: 'kein-fenster' };
  }
  let such = { gefunden: false, score: 0, hinweis: 'kein-template', profil: undefined, markierung: null };
  try {
    const vorlagen = dir ? vorlagenLaden(dir, o) : [];
    if (vorlagen.length) {
      const umgebung = aktuelleUmgebung(o.pid, o, shot);
      const schluessel = profilSchluessel(umgebung);
      such = sucheInVorlagen(shot, vorlagen, { schwelle, schluessel, fensterBounds: o.fensterBounds });
    }
  } catch (e) {
    such = { gefunden: false, score: 0, hinweis: 'Bildvergleich-Fehler', markierung: null };
  }
  let markierung = null;
  if (such.gefunden && such.markierung) {
    markierung = {
      x: Math.round(such.markierung.x),
      y: Math.round(such.markierung.y),
      w: Math.round(such.markierung.w),
      h: Math.round(such.markierung.h),
    };
  } else {
    const fx = Number(cfg.loginClickFX);
    const fy = Number(cfg.loginClickFY);
    if (fx > 0 && fx < 1 && fy > 0 && fy < 1) {
      const mx = Math.round(fx * shot.width);
      const my = Math.round(fy * shot.height);
      markierung = {
        x: Math.max(0, Math.min(shot.width - 24, mx - 12)),
        y: Math.max(0, Math.min(shot.height - 24, my - 12)),
        w: 24,
        h: 24,
      };
    }
  }
  // Bild fuer die Anzeige auf maximal 960x540 verkleinern.
  const faktor = Math.min(1, 960 / shot.width, 540 / shot.height);
  let anzeige = shot;
  let m = markierung ? { ...markierung } : null;
  if (faktor < 1) {
    anzeige = bildsuche.skaliereBild(shot, Math.max(1, Math.round(shot.width * faktor)), Math.max(1, Math.round(shot.height * faktor)));
    if (m) {
      m = {
        x: Math.round(m.x * faktor), y: Math.round(m.y * faktor),
        w: Math.max(2, Math.round(m.w * faktor)), h: Math.max(2, Math.round(m.h * faktor)),
      };
    }
  }
  const gezeichnet = kopiereBild(anzeige);
  if (m) {
    if (such.gefunden && such.x !== undefined && such.y !== undefined) {
      const cx = Math.round(such.x * faktor);
      const cy = Math.round(such.y * faktor);
      zeichneRechteck(gezeichnet, m.x, m.y, m.w, m.h, [255, 60, 60, 255], 2);
      zeichneKreuz(gezeichnet, cx, cy, 8, [255, 225, 40, 255], 2);
    } else {
      zeichneRechteck(gezeichnet, m.x, m.y, m.w, m.h, [255, 200, 40, 255], 2);
      zeichneKreuz(gezeichnet, Math.round(m.x + m.w / 2), Math.round(m.y + m.h / 2), 6, [255, 200, 40, 255], 2);
    }
  }
  const png = bildsuche.schreibePng(gezeichnet);
  const bildDatenUrl = png ? ('data:image/png;base64,' + png.toString('base64')) : undefined;
  const ergebnis = {
    ok: true,
    gefunden: !!such.gefunden,
    score: Number(such.score) || 0,
    hinweis: such.hinweis || '',
    schwelle,
    markierung: m || undefined,
    bildDatenUrl,
  };
  if (such.profil) ergebnis.profil = such.profil;
  if (such.gefunden) {
    ergebnis.x = Math.round(such.x);
    ergebnis.y = Math.round(such.y);
  }
  return ergebnis;
}

// Bei der Kalibrierung zusaetzlich einen Screenshot aufnehmen und
// den Ausschnitt um den Klickpunkt als Template speichern. Fehler
// werden still uebergangen (Kalibrierung bleibt nutzbar).
async function erfasseLoginTemplate(pid, dataDir, optionen) {
  const o = optionen || {};
  const dir = dataDir || (() => { try { return require('./config').dataDirPath(); } catch (e) { return ''; } })();
  if (!dir) return { ok: false, hinweis: 'kein Datenordner' };
  let cfg = o.cfg;
  if (!cfg) {
    try { cfg = require('./config').loadConfig(); } catch (e) { cfg = {}; }
  }
  const fx = Number(cfg.loginClickFX);
  const fy = Number(cfg.loginClickFY);
  if (!(fx > 0 && fx < 1 && fy > 0 && fy < 1)) return { ok: false, hinweis: 'keine Kalibrierung' };
  // Nur die alte Einzel-Fallbackdatei entfernen; Profile bleiben erhalten
  // und werden fuer die aktuelle Umgebung ersetzt.
  entferneLegacyTemplate(dir);
  const titelListe = o.titelListe || titelListeAusConfig(cfg);
  const ergebnis = await holeFensterScreenshotMitTimeout(pid, {
    ...o,
    titelListe,
    drosselMs: 0,
  });
  const shot = ergebnis && ergebnis.bild ? ergebnis.bild : ergebnis;
  if (!shot || !shot.data || !(shot.width > 0) || !(shot.height > 0)) {
    return { ok: false, hinweis: 'kein Fenster-Screenshot' };
  }
  const breite = Math.min(Math.max(8, Math.round(Number(o.templateBreite) || TEMPLATE_BREITE)), shot.width);
  const hoehe = Math.min(Math.max(8, Math.round(Number(o.templateHoehe) || TEMPLATE_HOEHE)), shot.height);
  if (breite < 8 || hoehe < 8) return { ok: false, hinweis: 'Bild zu klein' };
  const cx = fx * shot.width;
  const cy = fy * shot.height;
  let ox = Math.round(cx - breite / 2);
  let oy = Math.round(cy - hoehe / 2);
  ox = Math.max(0, Math.min(shot.width - breite, ox));
  oy = Math.max(0, Math.min(shot.height - hoehe, oy));
  const bild = bildsuche.schneideBild(shot, ox, oy, breite, hoehe);
  if (!bild) return { ok: false, hinweis: 'Ausschnitt ungueltig' };
  const meta = {
    breite,
    hoehe,
    fensterBreite: shot.width,
    fensterHoehe: shot.height,
    relativX: fx,
    relativY: fy,
    offsetX: cx - ox,
    offsetY: cy - oy,
  };
  const umgebung = aktuelleUmgebung(pid, o, shot);
  const schluessel = profilSchluessel(umgebung);
  const profil = speichereLoginProfile(dir, schluessel, bild, meta, { erstellt: o.erstellt });
  const gespeichert = speichereLoginTemplate(dir, bild, meta);
  if (!gespeichert.ok) return gespeichert;
  return {
    ok: true,
    meta: gespeichert.meta,
    pfad: gespeichert.pfad,
    profil: schluessel,
    anzahl: profil && profil.anzahl !== undefined ? profil.anzahl : undefined,
  };
}

module.exports = {
  THUMBNAIL_BREITE,
  THUMBNAIL_HOEHE,
  TEMPLATE_BREITE,
  TEMPLATE_HOEHE,
  TEMPLATE_PNG,
  TEMPLATE_META,
  PROFIL_ORDNER,
  PROFIL_INDEX,
  MAX_PROFILE,
  STANDARD_SCHWELLE,
  titelListeFuer,
  titelListeAusConfig,
  waehleFensterQuelle,
  bildAusQuelle,
  holeFensterScreenshot,
  holeFensterScreenshotMitTimeout,
  setzeScreenshotCacheZurueck,
  templatePfade,
  normalisiereMeta,
  normalisiereUmgebung,
  profilSchluessel,
  ermittleUmgebung,
  leseProfilIndex,
  speichereLoginProfile,
  ladeLoginProfile,
  entferneAlleLoginProfile,
  ladeVorlagen,
  sucheInVorlagen,
  sucheVorlageInShot,
  speichereLoginTemplate,
  ladeLoginTemplate,
  entferneLoginTemplate,
  entferneLegacyTemplate,
  rechneKlickposition,
  zeichneRechteck,
  zeichneKreuz,
  ermittlePosition,
  testeLoginLive,
  erfasseLoginTemplate,
};
