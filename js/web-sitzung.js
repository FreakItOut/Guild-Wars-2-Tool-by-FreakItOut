// ============================================================
// Web-Sitzung: offene Web-Reiter merken und wiederherstellen
// ============================================================
// Reine Logik ohne DOM. Gespeichert wird in localStorage unter
// WEB_SITZUNG_KEY: { offen: ['farm', 'trade'], aktiv: 'trade' }.
// Unbekannte oder entfernte Reiter-IDs werden ignoriert.

const WEB_SITZUNG_KEY = 'gw2-web-sitzung';
const WEB_RESTORE_KEY = 'gw2-restore-tabs';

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

if (typeof window !== 'undefined') {
  /* __exportiert */
  window.WEB_SITZUNG_KEY = WEB_SITZUNG_KEY;
  window.WEB_RESTORE_KEY = WEB_RESTORE_KEY;
  window.webSitzungBereinigen = webSitzungBereinigen;
  window.webSitzungLesen = webSitzungLesen;
  window.webSitzungText = webSitzungText;
  window.webRestoreAktiv = webRestoreAktiv;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    WEB_SITZUNG_KEY,
    WEB_RESTORE_KEY,
    webSitzungBereinigen,
    webSitzungLesen,
    webSitzungText,
    webRestoreAktiv,
  };
}
