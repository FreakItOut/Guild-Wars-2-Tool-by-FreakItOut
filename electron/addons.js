// ============================================================
// AddOn-Uebersicht (ArcDPS, Nexus, Blish HUD)
// ============================================================
// Das Tool erkennt, ob die verbreiteten AddOns installiert sind, und
// vergleicht das Datum der installierten Datei mit dem Datum der
// letzten Veroeffentlichung. So sieht man nach einem GW2-Update
// sofort, welches AddOn noch alt ist.
//
// Wichtig: es wird NICHTS automatisch heruntergeladen oder ersetzt.
// Die Installation (ArcDPS) steht in einem eigenen Modul
// (electron/arc-install.js), damit dieser Ordner schreibgeschützt
// bleibt.
const fs = require('fs');
const path = require('path');
const https = require('https');
const { loadConfig } = require('./config');
// Zentrales Protokoll fuer Fehler, die frueher still
// verschluckt wurden.
const log = require('./logging');


const SEITEN = {
  arcdps: 'https://www.deltaconnected.com/arcdps/',
  nexus: 'https://raidcore.gg/Nexus',
  blish: 'https://blishhud.com/',
};

function kopf(url) {
  return new Promise((resolve) => {
    let erledigt = false;
    const fertig = (wert) => { if (!erledigt) { erledigt = true; resolve(wert); } };
    let req = null;
    try {
      req = https.request(url, {
        method: 'GET',
        headers: { 'User-Agent': 'Guild-Wars-2-Tool-by-FreakItOut', Accept: 'application/json' },
        timeout: 8000,
      }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          fertig(kopf(res.headers.location));
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          fertig(null);
          return;
        }
        let d = '';
        res.on('data', c => { if (d.length < 400000) d += c; });
        res.on('end', () => {
          try { fertig(JSON.parse(d)); } catch (e) { fertig(null); }
        });
      });
    } catch (e) {
      fertig(null);
      return;
    }
    req.on('error', () => fertig(null));
    req.on('timeout', () => { try { req.destroy(); }  catch (e) { log.trotz(e, 'addons.pruefen'); } fertig(null); });
    req.end();
  });
}

// Das Datum der veroeffentlichten Datei (ArcDPS).
function kopfdaten(url) {
  return new Promise((resolve) => {
    let erledigt = false;
    const fertig = (wert) => { if (!erledigt) { erledigt = true; resolve(wert); } };
    let req = null;
    try {
      req = https.request(url, {
        method: 'HEAD',
        headers: { 'User-Agent': 'Guild-Wars-2-Tool-by-FreakItOut' },
        timeout: 8000,
      }, (res) => {
        res.resume();
        if (res.statusCode !== 200) return fertig(null);
        fertig({
          datum: String(res.headers['last-modified'] || ''),
          groesse: Number(res.headers['content-length']) || 0,
        });
      });
    } catch (e) {
      fertig(null);
      return;
    }
    req.on('error', () => fertig(null));
    req.on('timeout', () => { try { req.destroy(); }  catch (e) { log.trotz(e, 'addons.installieren'); } fertig(null); });
    req.end();
  });
}

function dateiInfo(pfad) {
  try {
    const st = fs.statSync(pfad);
    if (!st.isFile()) return null;
    return { pfad, groesse: st.size, mtime: st.mtimeMs, datum: st.mtime.toISOString() };
  } catch (e) {
    return null;
  }
}

function findeInstalliert() {
  let cfg = {};
  try { cfg = loadConfig(); } catch (e) { cfg = {}; }
  const spiel = String(cfg.gw2Exe || '');
  const basis = spiel ? path.dirname(spiel) : '';
  const treffer = { arcdps: null, nexus: null, blish: null };
  if (basis) {
    const arcdps = [
      path.join(basis, 'bin64', 'd3d11.dll'),
      path.join(basis, 'bin64', 'arcdps', 'd3d11.dll'),
    ];
    for (const p of arcdps) {
      const i = dateiInfo(p);
      if (i) { treffer.arcdps = i; break; }
    }
    const nexus = [
      path.join(basis, 'bin64', 'Nexus.dll'),
      path.join(basis, 'addons', 'Nexus', 'Nexus.dll'),
      path.join(basis, 'bin64', 'nexus.dll'),
    ];
    for (const p of nexus) {
      const i = dateiInfo(p);
      if (i) { treffer.nexus = i; break; }
    }
  }
  if (cfg.blishExe) {
    const i = dateiInfo(String(cfg.blishExe));
    if (i) treffer.blish = i;
  }
  return { basis, treffer };
}

function neuer(installiert, neuesteDatum) {
  if (!installiert || !neuesteDatum) return null;
  const a = Date.parse(installiert.datum);
  const b = Date.parse(neuesteDatum);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  // Ein Tag Toleranz: die Dateizeit ist die lokale Speicherzeit.
  return b > a + 86400000;
}

async function pruefe() {
  const { basis, treffer } = findeInstalliert();
  const addons = [];

  const arcdpsRemote = await kopfdaten('https://www.deltaconnected.com/arcdps/x64/d3d11.dll');
  const arcdps = treffer.arcdps;
  addons.push({
    key: 'arcdps',
    name: 'ArcDPS',
    seite: SEITEN.arcdps,
    installiert: !!arcdps,
    pfad: arcdps ? arcdps.pfad : path.join(basis || '', 'bin64', 'd3d11.dll'),
    datum: arcdps ? arcdps.datum : '',
    groesse: arcdps ? arcdps.groesse : 0,
    neuesteDatum: arcdpsRemote ? arcdpsRemote.datum : '',
    update: arcdpsRemote ? neuer(arcdps, arcdpsRemote.datum) : null,
  });

  const nexusRelease = await kopf('https://api.github.com/repos/RaidcoreGG/Nexus/releases/latest');
  const nexus = treffer.nexus;
  addons.push({
    key: 'nexus',
    name: 'Nexus',
    seite: SEITEN.nexus,
    installiert: !!nexus,
    pfad: nexus ? nexus.pfad : path.join(basis || '', 'bin64', 'Nexus.dll'),
    datum: nexus ? nexus.datum : '',
    groesse: nexus ? nexus.groesse : 0,
    neuesteDatum: nexusRelease ? String(nexusRelease.published_at || '') : '',
    neuesteVersion: nexusRelease ? String(nexusRelease.tag_name || '') : '',
    update: nexusRelease ? neuer(nexus, String(nexusRelease.published_at || '')) : null,
  });

  const blishRelease = await kopf('https://api.github.com/repos/blish-hud/Blish-HUD/releases/latest');
  const blish = treffer.blish;
  addons.push({
    key: 'blish',
    name: 'Blish HUD',
    seite: SEITEN.blish,
    installiert: !!blish,
    pfad: blish ? blish.pfad : '',
    datum: blish ? blish.datum : '',
    groesse: blish ? blish.groesse : 0,
    neuesteDatum: blishRelease ? String(blishRelease.published_at || '') : '',
    neuesteVersion: blishRelease ? String(blishRelease.tag_name || '') : '',
    update: blishRelease ? neuer(blish, String(blishRelease.published_at || '')) : null,
  });

  return { ok: true, spielOrdner: basis, addons };
}

function updateInstall(key, optionen) {
  return require('./addons-update').installiereUpdate(key, optionen);
}

module.exports = { pruefe, findeInstalliert, updateInstall, SEITEN };
