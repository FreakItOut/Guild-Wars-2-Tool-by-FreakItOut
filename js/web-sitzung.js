// ============================================================
// Web-Sitzung: offene Web-Reiter merken und wiederherstellen
// ============================================================
// Reine Logik ohne DOM. Gespeichert wird in localStorage unter
// WEB_SITZUNG_KEY: { offen: ['farm', 'trade'], aktiv: 'trade' }.
// Unbekannte oder entfernte Reiter-IDs werden ignoriert.

const WEB_SITZUNG_KEY = 'gw2-web-sitzung';
const WEB_RESTORE_KEY = 'gw2-restore-tabs';
const WEB_MUTE_KEY = 'gw2-web-mute';

function webSitzungBereinigen(daten, gueltigeIds) {
  const gueltig = new Set((Array.isArray(gueltigeIds) ? gueltigeIds : []).map(x => String(x)));
  const quelle = daten && typeof daten === 'object' ? daten : {};
  const rohListe = Array.isArray(quelle.offen) ? quelle.offen
    : (Array.isArray(quelle.offenTabs) ? quelle.offenTabs : []);
  const offen = [];
  for (const id of rohListe) {
    const s = String(id || '');
    if (!s || !gueltig.has(s) || offen.includes(s)) continue;
    offen.push(s);
  }
  const aktivRoh = quelle.aktiv === undefined || quelle.aktiv === null ? '' : String(quelle.aktiv);
  const aktiv = aktivRoh && gueltig.has(aktivRoh) ? aktivRoh : '';
  return { offen, aktiv };
}

function webSitzungLesen(text, gueltigeIds) {
  try {
    const daten = JSON.parse(String(text || ''));
    return webSitzungBereinigen(daten, gueltigeIds);
  } catch (e) {
    return { offen: [], aktiv: '' };
  }
}

function webSitzungText(offen, aktiv, gueltigeIds) {
  const daten = webSitzungBereinigen({ offen, aktiv }, gueltigeIds);
  return JSON.stringify(daten);
}

function webRestoreAktiv(speicherWert) {
  const w = String(speicherWert === undefined || speicherWert === null ? '' : speicherWert).trim().toLowerCase();
  return !(w === '0' || w === 'off' || w === 'false' || w === 'aus');
}

// ---- Stummschaltung je Web-Reiter ----
// Gespeichert wird nur, welche Reiter stumm sind (Standard: Ton an).
function webMuteLesen(text, gueltigeIds) {
  let roh = null;
  try { roh = JSON.parse(String(text || '{}')); } catch (e) { roh = null; }
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return {};
  const gueltig = Array.isArray(gueltigeIds) ? new Set(gueltigeIds.map(String)) : null;
  const zustand = {};
  for (const key of Object.keys(roh)) {
    const p = String(key || '');
    if (!p) continue;
    if (gueltig && !gueltig.has(p)) continue;
    if (roh[key] === true) zustand[p] = true;
  }
  return zustand;
}

function webMuteText(zustand, gueltigeIds) {
  const quelle = zustand && typeof zustand === 'object' && !Array.isArray(zustand) ? zustand : {};
  const gueltig = Array.isArray(gueltigeIds) ? new Set(gueltigeIds.map(String)) : null;
  const bereinigt = {};
  for (const key of Object.keys(quelle)) {
    const p = String(key || '');
    if (!p) continue;
    if (gueltig && !gueltig.has(p)) continue;
    if (quelle[key] === true) bereinigt[p] = true;
  }
  return JSON.stringify(bereinigt);
}

function webMuteIstStumm(zustand, prefix) {
  return !!(zustand && typeof zustand === 'object' && zustand[String(prefix || '')] === true);
}

function webMuteSetzen(zustand, prefix, stumm) {
  const kopie = Object.assign({}, zustand && typeof zustand === 'object' ? zustand : {});
  const p = String(prefix || '');
  if (!p) return kopie;
  if (stumm === true) kopie[p] = true;
  else delete kopie[p];
  return kopie;
}

function webMuteUmschalten(zustand, prefix) {
  return webMuteSetzen(zustand, prefix, !webMuteIstStumm(zustand, prefix));
}

// ---- Zoom je Hostname ----
const WEB_ZOOM_SITES_KEY = 'gw2-zoom-sites';
const WEB_ZOOM_SITES_MAX = 100;

function webZoomHost(url) {
  try {
    const u = new URL(String(url || ''));
    return u.hostname ? u.hostname.toLowerCase() : '';
  } catch (e) { return ''; }
}

function webZoomSitesLesen(text) {
  let roh = null;
  try { roh = typeof text === 'string' ? JSON.parse(text) : text; }
  catch (e) { roh = null; }
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return {};
  const karte = {};
  let anzahl = 0;
  for (const key of Object.keys(roh)) {
    if (anzahl >= WEB_ZOOM_SITES_MAX) break;
    const host = String(key || '').trim().toLowerCase();
    const z = Number(roh[key]);
    if (!host || !Number.isFinite(z) || z < 0.5 || z > 3) continue;
    karte[host] = Math.round(z * 100) / 100;
    anzahl++;
  }
  return karte;
}

function webZoomSitesText(karte) {
  const bereinigt = webZoomSitesLesen(karte);
  const keys = Object.keys(bereinigt).slice(-WEB_ZOOM_SITES_MAX);
  const out = {};
  for (const k of keys) out[k] = bereinigt[k];
  return JSON.stringify(out);
}

function webZoomSitesSetzen(karte, host, zoom) {
  const kopie = Object.assign({}, webZoomSitesLesen(karte));
  const h = String(host || '').trim().toLowerCase();
  const z = Number(zoom);
  if (!h) return kopie;
  if (!Number.isFinite(z) || z < 0.5 || z > 3) return kopie;
  const rund = Math.round(z * 100) / 100;
  if (Math.abs(rund - 1) < 0.001) delete kopie[h];
  else kopie[h] = rund;
  const keys = Object.keys(kopie);
  while (keys.length > WEB_ZOOM_SITES_MAX) {
    const weg = keys.shift();
    delete kopie[weg];
  }
  return kopie;
}

function webZoomFuerHost(karte, host) {
  const h = String(host || '').trim().toLowerCase();
  if (!h) return 1;
  const z = Number(webZoomSitesLesen(karte)[h]);
  return Number.isFinite(z) && z >= 0.5 && z <= 3 ? z : 1;
}

// Abgestuerzte Reiter: reine Zustandshelfer (Map prefix -> true).
function webAbsturzSetzen(zustand, prefix, an) {
  const kopie = Object.assign({}, zustand && typeof zustand === 'object' ? zustand : {});
  const p = String(prefix || '');
  if (!p) return kopie;
  if (an === false) delete kopie[p];
  else kopie[p] = true;
  return kopie;
}

function webAbsturzIst(zustand, prefix) {
  return !!(zustand && typeof zustand === 'object' && zustand[String(prefix || '')] === true);
}

// ---- Reiter-Uebersicht: Liste, Aktivieren, Schliessen (reine Logik) ----
function webTabListeBauen(offen, tabs, aktiv) {
  const offenSet = new Set((Array.isArray(offen) ? offen : []).map(String));
  const quelle = Array.isArray(tabs) ? tabs : [];
  const akt = String(aktiv || '');
  const liste = [];
  for (const tab of quelle) {
    if (!tab) continue;
    const p = String(tab.prefix || '');
    if (!p || !offenSet.has(p)) continue;
    liste.push({
      prefix: p,
      titel: tab.titel || tab.label || p,
      aktiv: p === akt,
    });
  }
  return liste;
}

function webTabSchliessenLogik(offen, aktiv, prefix) {
  const p = String(prefix || '');
  const liste = (Array.isArray(offen) ? offen : [])
    .map(String)
    .filter((x, i, a) => x && a.indexOf(x) === i);
  const akt = String(aktiv || '');
  if (!p || !liste.includes(p)) return { offen: liste, aktiv: akt };
  const rest = liste.filter(x => x !== p);
  return {
    offen: rest,
    aktiv: akt === p ? (rest[0] || '') : akt,
  };
}

function webTabAktivierenLogik(offen, prefix) {
  const p = String(prefix || '');
  const liste = (Array.isArray(offen) ? offen : [])
    .map(String)
    .filter((x, i, a) => x && a.indexOf(x) === i);
  if (!p) return { offen: liste, aktiv: '' };
  return {
    offen: liste.includes(p) ? liste : liste.concat(p),
    aktiv: p,
  };
}

if (typeof window !== 'undefined') {
  /* __exportiert */
  window.WEB_SITZUNG_KEY = WEB_SITZUNG_KEY;
  window.WEB_RESTORE_KEY = WEB_RESTORE_KEY;
  window.WEB_MUTE_KEY = WEB_MUTE_KEY;
  window.webSitzungBereinigen = webSitzungBereinigen;
  window.webSitzungLesen = webSitzungLesen;
  window.webSitzungText = webSitzungText;
  window.webRestoreAktiv = webRestoreAktiv;
  window.webMuteLesen = webMuteLesen;
  window.webMuteText = webMuteText;
  window.webMuteIstStumm = webMuteIstStumm;
  window.webMuteSetzen = webMuteSetzen;
  window.webMuteUmschalten = webMuteUmschalten;
  window.webTabListeBauen = webTabListeBauen;
  window.webTabSchliessenLogik = webTabSchliessenLogik;
  window.webTabAktivierenLogik = webTabAktivierenLogik;
  window.WEB_ZOOM_SITES_KEY = WEB_ZOOM_SITES_KEY;
  window.WEB_ZOOM_SITES_MAX = WEB_ZOOM_SITES_MAX;
  window.webZoomHost = webZoomHost;
  window.webZoomSitesLesen = webZoomSitesLesen;
  window.webZoomSitesText = webZoomSitesText;
  window.webZoomSitesSetzen = webZoomSitesSetzen;
  window.webZoomFuerHost = webZoomFuerHost;
  window.webAbsturzSetzen = webAbsturzSetzen;
  window.webAbsturzIst = webAbsturzIst;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    WEB_SITZUNG_KEY,
    WEB_RESTORE_KEY,
    WEB_MUTE_KEY,
    webSitzungBereinigen,
    webSitzungLesen,
    webSitzungText,
    webRestoreAktiv,
    webMuteLesen,
    webMuteText,
    webMuteIstStumm,
    webMuteSetzen,
    webMuteUmschalten,
    webTabListeBauen,
    webTabSchliessenLogik,
    webTabAktivierenLogik,
    WEB_ZOOM_SITES_KEY,
    WEB_ZOOM_SITES_MAX,
    webZoomHost,
    webZoomSitesLesen,
    webZoomSitesText,
    webZoomSitesSetzen,
    webZoomFuerHost,
    webAbsturzSetzen,
    webAbsturzIst,
  };
}
