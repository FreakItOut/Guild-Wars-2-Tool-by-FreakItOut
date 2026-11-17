// ============================================================
// Preisalarme fuer den Handelsposten
// ============================================================
// Der Nutzer merkt sich einen Artikel und einen Zielpreis. Das Tool
// fragt die Preise im Hintergrund ab (alle 10 Minuten) und meldet
// sich, sobald der Preis erreicht ist - als Windows-Meldung und (falls
// eingeschaltet) in Discord.
//
// Wichtig: die Pruefung laeuft im Hauptprozess. Im Renderer wuerde sie
// enden, sobald das Fenster geschlossen ist - und "Tool zu, GW2 spielen"
// ist der Normalfall.
const { Notification } = require('electron');
const { loadConfig, saveConfig, inQuietHours } = require('./config');
const { tMain } = require('./i18n');
const api = require('./api');

const API = 'https://api.guildwars2.com/v2';

function zahlen(wert) {
  const n = Number(wert);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

function liste() {
  let cfg = {};
  try { cfg = loadConfig(); } catch (e) { cfg = {}; }
  return (Array.isArray(cfg.priceAlerts) ? cfg.priceAlerts : [])
    .filter(a => a && Number.isFinite(Number(a.id)))
    .map(a => ({
      id: Number(a.id),
      name: String(a.name || ''),
      ziel: zahlen(a.ziel),
      richtung: a.richtung === 'above' ? 'above' : 'below',
      benachrichtigt: !!a.benachrichtigt,
    }));
}

function speichere(neu) {
  const cfg = loadConfig();
  cfg.priceAlerts = neu;
  saveConfig(cfg);
  return liste();
}

function goldText(kupfer) {
  const n = Math.max(0, Math.round(Number(kupfer) || 0));
  const gold = Math.floor(n / 10000);
  const silber = Math.floor((n % 10000) / 100);
  return gold + ' G ' + silber + ' S';
}

async function preise(ids) {
  const sauber = Array.from(new Set(ids.map(Number).filter(n => Number.isFinite(n) && n > 0)));
  if (!sauber.length) return new Map();
  const daten = await api.holeJson(API + '/commerce/prices?ids=' + sauber.join(','));
  const map = new Map();
  for (const p of (Array.isArray(daten) ? daten : [])) {
    if (!p || !Number.isFinite(Number(p.id))) continue;
    map.set(Number(p.id), {
      kauf: Number(p.sells && p.sells.unit_price) || 0,
      verkauf: Number(p.buys && p.buys.unit_price) || 0,
    });
  }
  return map;
}

async function itemName(id) {
  const n = Number(id);
  if (!Number.isFinite(n) || n <= 0) return '';
  try {
    const daten = await api.holeJson(API + '/items?ids=' + n);
    const erstes = Array.isArray(daten) ? daten[0] : null;
    return erstes ? String(erstes.name || '') : '';
  } catch (e) {
    return '';
  }
}

// Die Liste mit den aktuellen Preisen fuer die Oberflaeche.
async function stand() {
  const eintraege = liste();
  if (!eintraege.length) return { ok: true, alarme: [], gold: null };
  try {
    const map = await preise(eintraege.map(a => a.id));
    return {
      ok: true,
      alarme: eintraege.map(a => {
        const p = map.get(a.id) || { kauf: 0, verkauf: 0 };
        return {
          ...a,
          kauf: p.kauf,
          verkauf: p.verkauf,
          kaufText: p.kauf ? goldText(p.kauf) : '',
          verkaufText: p.verkauf ? goldText(p.verkauf) : '',
          zielText: goldText(a.ziel),
        };
      }),
    };
  } catch (e) {
    return { ok: false, fehler: e.message, alarme: eintraege };
  }
}

async function hinzufuegen(daten) {
  const d = daten || {};
  const id = Number(d.id);
  if (!Number.isFinite(id) || id <= 0) return { ok: false, fehler: 'id' };
  const ziel = zahlen(d.ziel);
  if (!ziel) return { ok: false, fehler: 'ziel' };
  const richtung = d.richtung === 'above' ? 'above' : 'below';
  const eintraege = liste();
  if (eintraege.some(a => a.id === id && a.richtung === richtung)) {
    return { ok: false, fehler: 'exists' };
  }
  const name = String(d.name || '').trim() || await itemName(id) || tMain('alerts.unknownItem').replace('{id}', String(id));
  eintraege.push({ id, name, ziel, richtung, benachrichtigt: false });
  speichere(eintraege);
  return { ok: true, name, alarme: eintraege };
}

function entfernen(id, richtung) {
  const n = Number(id);
  const r = richtung === 'above' || richtung === 'below' ? richtung : '';
  // Wichtig: nur den Alarm mit dieser Richtung loeschen. Sonst
  // verschwindet beim Entfernen eines "unter X"-Alarms auch der
  // "ueber Y"-Alarm fuer denselben Artikel.
  const rest = liste().filter(a => !(a.id === n && (!r || a.richtung === r)));
  speichere(rest);
  return { ok: true, alarme: rest };
}

function trifftZu(a, p) {
  const preis = a.richtung === 'above' ? (p ? p.verkauf : 0) : (p ? p.kauf : 0);
  if (!preis) return { treffer: false, preis: 0 };
  const treffer = a.richtung === 'above' ? preis >= a.ziel : preis <= a.ziel;
  return { treffer, preis };
}

// Alle Alarme pruefen und bei Treffern melden.
//
// Wichtig: jeder Alarm meldet nur EINMAL. Sonst kaeme alle 10 Minuten
// dieselbe Meldung, solange der Preis unter dem Ziel bleibt.
async function pruefe() {
  const eintraege = liste();
  if (!eintraege.length) return { ok: true, geprueft: 0, treffer: 0 };
  let map;
  try {
    map = await preise(eintraege.map(a => a.id));
  } catch (e) {
    return { ok: false, fehler: e.message, geprueft: 0, treffer: 0 };
  }
  let treffer = 0;
  let melden = true;
  try {
    const cfg = loadConfig();
    melden = cfg.notifyEnabled !== false && !inQuietHours(cfg);
  } catch (e) { /* dann melden */ }
  const neu = eintraege.map(a => {
    const p = map.get(a.id) || null;
    const r = trifftZu(a, p);
    if (!r.treffer) return { ...a, benachrichtigt: false };
    treffer++;
    if (!a.benachrichtigt) {
      const titel = tMain('alerts.hitTitle').replace('{name}', a.name);
      const text = (a.richtung === 'above' ? tMain('alerts.hitAbove') : tMain('alerts.hitBelow'))
        .replace('{preis}', goldText(r.preis))
        .replace('{ziel}', goldText(a.ziel));
      if (melden) {
        try {
          if (Notification.isSupported()) {
            new Notification({ title: titel, body: text, icon: require('path').join(__dirname, '..', 'logo.png') }).show();
          }
        } catch (e) { /* Meldung ist optional */ }
        try { require('./discord').sendeWennAktiv('**' + titel + '** - ' + text); } catch (e) { /* egal */ }
      }
    }
    return { ...a, benachrichtigt: true };
  });
  speichere(neu);
  return { ok: true, geprueft: neu.length, treffer };
}

let _timer = null;
function startePruefung() {
  if (_timer) return;
  // Beim Start etwas warten - erst soll die Oberflaeche stehen.
  setTimeout(() => { pruefe().catch(() => {}); }, 45000);
  _timer = setInterval(() => { pruefe().catch(() => {}); }, 10 * 60 * 1000);
}

module.exports = {
  liste, stand, hinzufuegen, entfernen, pruefe, startePruefung, goldText, preise,
};
