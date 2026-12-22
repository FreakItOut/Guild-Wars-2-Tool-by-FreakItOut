// ============================================================
// Sicherungs-Vorschau und Cloud-Erkennung
// ============================================================
// Ausgelagert aus backup.js, damit die Datei klein bleibt. Die
// Vorschau liest nur und schreibt nichts in die Config oder in den
// Datenordner (temporaere ZIP-Dateien werden sofort geloescht).
const fs = require('fs');
const os = require('os');
const path = require('path');
const zip = require('./zip');
const krypto = require('./backup-krypto');
const winkrypto = require('./backup-winkrypto');

function istCloudPfad(pfad) {
  try {
    const roh = String(pfad || '').trim();
    if (!roh) return false;
    const norm = roh.replace(/\\/g, '/').toLowerCase().replace(/\/+$/, '');
    for (const name of ['OneDrive', 'OneDriveConsumer', 'OneDriveCommercial']) {
      const wert = process.env[name];
      if (!wert) continue;
      const env = String(wert).replace(/\\/g, '/').toLowerCase().replace(/\/+$/, '');
      if (env && (norm === env || norm.startsWith(env + '/'))) return true;
    }
    const teile = norm.split('/');
    const muster = [/^onedrive/, /^sharepoint/, /^dropbox/, /^google\s*drive$/, /^googledrive$/, /^icloud(\s*drive)?$/, /^nextcloud/, /^owncloud/];
    return teile.some(t => muster.some(re => re.test(t)));
  } catch (e) { return false; }
}

function istCloudSperre(e, pfad, standardPfad) {
  const code = String((e && e.code) || '');
  if (!/EBUSY|EPERM/i.test(code)) return false;
  return istCloudPfad(pfad || (typeof standardPfad === 'function' ? standardPfad() : standardPfad));
}

function kontenAusConfig(configObj) {
  if (!configObj || !Array.isArray(configObj.accounts)) return [];
  const out = [];
  for (const a of configObj.accounts) {
    if (!a || typeof a !== 'object') continue;
    const name = String(a.name || a.id || '').trim();
    if (name) out.push(name);
  }
  return out;
}

function kontoAusProfilDatei(name) {
  let n = path.basename(String(name || ''));
  if (!/\.dat(\.bak)?$/i.test(n)) return '';
  n = n.replace(/\.dat(\.bak)?$/i, '').replace(/^Local\s*-\s*/i, '').trim();
  return n;
}

function dateienImOrdner(pfad) {
  const out = [];
  try {
    for (const e of fs.readdirSync(pfad, { withFileTypes: true })) {
      const voll = path.join(pfad, e.name);
      if (e.isDirectory()) out.push(...dateienImOrdner(voll));
      else out.push(voll);
    }
  } catch (e) { /* nicht lesbar */ }
  return out;
}

function kanonisch(obj) {
  try {
    if (Array.isArray(obj)) return '[' + obj.map(kanonisch).join(',') + ']';
    if (obj && typeof obj === 'object') {
      return '{' + Object.keys(obj).sort().map(k => JSON.stringify(k) + ':' + kanonisch(obj[k])).join(',') + '}';
    }
    return JSON.stringify(obj);
  } catch (e) { return String(obj); }
}

async function vorschau(quelle, passwort, deps) {
  const d = deps || {};
  const liste = typeof d.liste === 'function' ? d.liste : () => [];
  const quellErlaubt = typeof d.quellErlaubt === 'function' ? d.quellErlaubt : () => false;
  const loadConfig = typeof d.loadConfig === 'function' ? d.loadConfig : () => ({});
  const ordnerGroesse = typeof d.ordnerGroesse === 'function' ? d.ordnerGroesse : () => 0;
  let temp = '';
  try {
    let ziel = String(quelle || '').trim();
    if (!ziel) {
      const alle = liste();
      if (!alle.length) return { ok: false, fehler: 'es gibt keine Sicherung' };
      ziel = alle[alle.length - 1].ordner;
    }
    ziel = path.resolve(ziel);
    if (!quellErlaubt(ziel)) return { ok: false, fehler: 'das ist keine Sicherung dieses Programms' };
    if (!fs.existsSync(ziel)) return { ok: false, fehler: 'die Sicherung gibt es nicht mehr' };
    let typ = 'zip';
    let verschluesselt = false;
    let arbeitsDatei = ziel;
    const st = fs.statSync(ziel);
    if (st.isDirectory()) {
      typ = 'ordner';
    } else if (/\.zip\.wenc$/i.test(ziel) || winkrypto.istDateiVerschluesselt(ziel)) {
      typ = 'wenc';
      verschluesselt = true;
      temp = path.join(os.tmpdir(), 'gw2tool-vorschau-' + process.pid + '-' + Date.now() + '.zip');
      try { winkrypto.entschluessleDatei(ziel, temp, null); }
      catch (e) { return { ok: false, fehler: e.message || 'nicht-entschluesselbar', code: e.code || 'NICHT_ENTSCHLUESSELBAR' }; }
      arbeitsDatei = temp;
    } else if (/\.zip\.enc$/i.test(ziel) || krypto.istDateiVerschluesselt(ziel)) {
      typ = 'enc';
      verschluesselt = true;
      if (!passwort) return { ok: false, fehler: 'passwort-noetig', code: 'PASSWORT' };
      temp = path.join(os.tmpdir(), 'gw2tool-vorschau-' + process.pid + '-' + Date.now() + '.zip');
      try { await krypto.entschluessleDatei(ziel, temp, passwort); }
      catch (e) { return { ok: false, fehler: 'passwort-falsch', code: 'PASSWORT_FALSCH' }; }
      arbeitsDatei = temp;
    }
    let dateien = 0;
    let configObj = null;
    let profilNamen = [];
    let gesamt = 0;
    if (typ === 'ordner') {
      const alle = dateienImOrdner(ziel);
      dateien = alle.length;
      gesamt = ordnerGroesse(ziel);
      const cfgPfad = path.join(ziel, 'config.json');
      if (fs.existsSync(cfgPfad)) {
        try { configObj = JSON.parse(fs.readFileSync(cfgPfad, 'utf8')); } catch (e) { configObj = null; }
      }
      profilNamen = alle.map(kontoAusProfilDatei).filter(Boolean);
    } else {
      const eintraege = zip.listeZip(arbeitsDatei);
      const nutz = eintraege.filter(e => {
        const n = path.basename(String(e.name || ''));
        return n && n !== 'manifest.json' && !/\/$/.test(String(e.name || ''));
      });
      dateien = nutz.length;
      const cfgBuf = await zip.leseZipEintrag(arbeitsDatei, 'config.json');
      if (cfgBuf) {
        try { configObj = JSON.parse(cfgBuf.toString('utf8')); } catch (e) { configObj = null; }
      }
      const manifestBuf = await zip.leseZipEintrag(arbeitsDatei, 'manifest.json');
      if (manifestBuf) {
        try {
          const m = JSON.parse(manifestBuf.toString('utf8'));
          if (Array.isArray(m.dateien)) {
            gesamt = m.dateien.reduce((s, d2) => s + (Number(d2.groesse) || 0), 0);
            profilNamen = m.dateien.map(d2 => kontoAusProfilDatei(d2 && d2.name)).filter(Boolean);
          }
        } catch (e) { /* egal */ }
      }
      if (!profilNamen.length) {
        profilNamen = nutz.map(e => kontoAusProfilDatei(e.name)).filter(Boolean);
      }
      if (!gesamt) gesamt = st.size;
    }
    let konten = kontenAusConfig(configObj);
    if (!konten.length) konten = profilNamen;
    konten = Array.from(new Set(konten.filter(Boolean)));
    const configAenderungen = [];
    if (configObj && typeof configObj === 'object' && !Array.isArray(configObj)) {
      let aktuell = {};
      try { aktuell = loadConfig() || {}; } catch (e) { aktuell = {}; }
      const keys = new Set([...Object.keys(aktuell), ...Object.keys(configObj)]);
      for (const k of keys) {
        if (kanonisch(aktuell[k]) !== kanonisch(configObj[k])) configAenderungen.push(k);
      }
      configAenderungen.sort();
    }
    return {
      ok: true, dateien, konten, configAenderungen,
      verschluesselt, typ, gesamtGroesse: gesamt,
    };
  } catch (e) {
    return { ok: false, fehler: e.message };
  } finally {
    try { if (temp && fs.existsSync(temp)) fs.unlinkSync(temp); } catch (e) { /* egal */ }
  }
}

module.exports = { istCloudPfad, istCloudSperre, vorschau, kontenAusConfig, dateienImOrdner, kanonisch };
