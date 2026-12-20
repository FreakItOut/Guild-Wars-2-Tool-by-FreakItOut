// ============================================================
// Preisalarme fuer den Handelsposten
// ============================================================
// Der Nutzer merkt sich einen Artikel und Zielpreise. Das Tool fragt
// die Preise im Hintergrund ab (alle 10 Minuten) und meldet sich,
// sobald ein Ziel erreicht ist - als Windows-Meldung und (falls
// eingeschaltet) in Discord.
//
// Ausbau 1.3: mehrere Stufen je Alarm, Stummschaltung und Verlauf.
// Alte Alarme mit nur ziel/richtung bleiben gueltig.
const { Notification } = require('electron');
const { loadConfig, saveConfig, inQuietHours } = require('./config');
const { tMain } = require('./i18n');
const api = require('./api');

const API = 'https://api.guildwars2.com/v2';
const MAX_VERLAUF = 1008;
const MELDE_ABSTAND_MS = 60 * 1000;

// Letzte Meldezeit je Alarm (gegen Spam, nicht in der Config).
const _letzteMeldung = new Map();

function zahlen(wert) {
  const n = Number(wert);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

function richtungWert(wert) {
  return wert === 'above' ? 'above' : 'below';
}

function normalisiereAlarm(a) {
  if (!a || typeof a !== 'object') return null;
  const id = Number(a.id);
  if (!Number.isFinite(id)) return null;
  let stufen = [];
  if (Array.isArray(a.stufen) && a.stufen.length) {
    stufen = a.stufen
      .filter(s => s && typeof s === 'object' && zahlen(s.ziel) > 0)
      .slice(0, 5)
      .map(s => ({
        ziel: zahlen(s.ziel),
        richtung: richtungWert(s.richtung),
        benachrichtigt: !!s.benachrichtigt,
      }));
  }
  if (!stufen.length) {
    const ziel = zahlen(a.ziel);
    if (ziel > 0) {
      stufen = [{
        ziel,
        richtung: richtungWert(a.richtung),
        benachrichtigt: !!a.benachrichtigt,
      }];
    }
  }
  const verlauf = (Array.isArray(a.verlauf) ? a.verlauf : [])
    .filter(v => v && Number.isFinite(Number(v.t)) && Number.isFinite(Number(v.preis)))
    .map(v => ({ t: Number(v.t), preis: Number(v.preis) }))
    .slice(-MAX_VERLAUF);
  const stummBis = Number(a.stummBis) > 0 ? Number(a.stummBis) : 0;
  const erste = stufen[0] || { ziel: zahlen(a.ziel), richtung: richtungWert(a.richtung), benachrichtigt: false };
  return {
    id,
    name: String(a.name || ''),
    ziel: erste.ziel,
    richtung: erste.richtung,
    benachrichtigt: stufen.some(s => !!s.benachrichtigt),
    stufen,
    stummBis,
    verlauf,
  };
}

function liste() {
  let cfg = {};
  try { cfg = loadConfig(); } catch (e) { cfg = {}; }
  return (Array.isArray(cfg.priceAlerts) ? cfg.priceAlerts : [])
    .map(normalisiereAlarm)
    .filter(Boolean);
}

function speichere(neu) {
  const cfg = loadConfig();
  cfg.priceAlerts = (Array.isArray(neu) ? neu : []).map(normalisiereAlarm).filter(Boolean);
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
          stufen: a.stufen.map(s => ({ ...s, zielText: goldText(s.ziel) })),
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

// Stufen pruefen: 1-5 Stufen, jede positiv, Richtung below/above.
function stufenAusDaten(daten) {
  const d = daten || {};
  if (Array.isArray(d.stufen)) {
    if (d.stufen.length < 1 || d.stufen.length > 5) return { fehler: 'stufen' };
    const out = [];
    for (const roh of d.stufen) {
      if (!roh || typeof roh !== 'object') return { fehler: 'stufen' };
      const ziel = zahlen(roh.ziel);
      if (!ziel) return { fehler: 'ziel' };
      const r = roh.richtung;
      if (r !== undefined && r !== null && r !== '' && r !== 'below' && r !== 'above') {
        return { fehler: 'richtung' };
      }
      out.push({ ziel, richtung: r === 'above' ? 'above' : 'below' });
    }
    return { stufen: out };
  }
  const ziel = zahlen(d.ziel);
  if (!ziel) return { fehler: 'ziel' };
  const r = d.richtung;
  if (r !== undefined && r !== null && r !== '' && r !== 'below' && r !== 'above') {
    return { fehler: 'richtung' };
  }
  return { stufen: [{ ziel, richtung: r === 'above' ? 'above' : 'below' }] };
}

async function hinzufuegen(daten) {
  const d = daten || {};
  const id = Number(d.id);
  if (!Number.isFinite(id) || id <= 0) return { ok: false, fehler: 'id' };
  const geprueft = stufenAusDaten(d);
  if (geprueft.fehler) return { ok: false, fehler: geprueft.fehler };
  const stufen = geprueft.stufen;
  const eintraege = liste();
  // Duplikatpruefung je Artikel/Richtung/Ziel (auch innerhalb der neuen Stufen).
  const gesehen = new Set();
  for (const s of stufen) {
    const key = s.richtung + '@' + s.ziel;
    if (gesehen.has(key)) return { ok: false, fehler: 'exists' };
    gesehen.add(key);
    const doppelt = eintraege.some(a => a.id === id && a.stufen.some(x => x.richtung === s.richtung && x.ziel === s.ziel));
    if (doppelt) return { ok: false, fehler: 'exists' };
  }
  const name = String(d.name || '').trim() || await itemName(id) || tMain('alerts.unknownItem').replace('{id}', String(id));
  const alarm = normalisiereAlarm({
    id,
    name,
    ziel: stufen[0].ziel,
    richtung: stufen[0].richtung,
    benachrichtigt: false,
    stufen: stufen.map(s => ({ ...s, benachrichtigt: false })),
    stummBis: 0,
    verlauf: [],
  });
  eintraege.push(alarm);
  speichere(eintraege);
  return { ok: true, name, alarm, alarme: liste() };
}

function entfernen(id, richtung) {
  const n = Number(id);
  const r = richtung === 'above' || richtung === 'below' ? richtung : '';
  const rest = liste().filter(a => !(a.id === n && (!r || a.richtung === r)));
  speichere(rest);
  return { ok: true, alarme: rest };
}

// Stummschalten: 1-48 Stunden keine Meldung fuer diesen Alarm.
function stumm(id, stunden) {
  const n = Number(id);
  const h = Number(stunden);
  if (!Number.isFinite(n)) return { ok: false, fehler: 'id' };
  if (!Number.isFinite(h) || h < 1 || h > 48) return { ok: false, fehler: 'stunden' };
  const eintraege = liste();
  const treffer = eintraege.filter(a => a.id === n);
  if (!treffer.length) return { ok: false, fehler: 'nicht-gefunden' };
  const bis = Date.now() + Math.round(h * 3600 * 1000);
  for (const a of treffer) a.stummBis = bis;
  const neu = speichere(eintraege);
  const alarm = neu.find(a => a.id === n) || null;
  return { ok: true, stummBis: bis, alarm, alarme: neu };
}

function trifftZu(a, p) {
  const preis = a.richtung === 'above' ? (p ? p.verkauf : 0) : (p ? p.kauf : 0);
  if (!preis) return { treffer: false, preis: 0 };
  const treffer = a.richtung === 'above' ? preis >= a.ziel : preis <= a.ziel;
  return { treffer, preis };
}

// Alle Alarme pruefen und bei Treffern melden.
// Jede Stufe wird einzeln gemerkt (stufen[].benachrichtigt). Neu
// erreichte Stufen melden erneut, aber hoechstens einmal pro Minute
// je Alarm. Der Verlauf wird bei jedem erfolgreichen Abruf ergaenzt.
async function pruefe() {
  const eintraege = liste();
  if (!eintraege.length) return { ok: true, geprueft: 0, treffer: 0 };
  let map;
  try {
    map = await preise(eintraege.map(a => a.id));
  } catch (e) {
    // Bei Fehlern bleibt der Verlauf unveraendert.
    return { ok: false, fehler: e.message, geprueft: 0, treffer: 0 };
  }
  let melden = true;
  let rearmProzent = 1;
  try {
    const cfg = loadConfig();
    melden = cfg.notifyEnabled !== false && !inQuietHours(cfg);
    const roh = Number(cfg.alertRearmPercent);
    rearmProzent = Number.isFinite(roh) ? Math.max(0, roh) : 1;
  } catch (e) { /* dann melden */ }
  const jetzt = Date.now();
  let treffer = 0;
  const neu = eintraege.map(a => {
    const p = map.get(a.id) || null;
    const stummAktiv = (Number(a.stummBis) || 0) > jetzt;
    let irgendeinTreffer = false;
    const neueStufen = [];
    const stufen = a.stufen.map((s, idx) => {
      const r = trifftZu(s, p);
      if (r.treffer) {
        irgendeinTreffer = true;
        if (!s.benachrichtigt) neueStufen.push({ idx, stufe: s, preis: r.preis });
        return { ...s };
      }
      // Bedingung nicht (mehr) erfuellt. Ohne Wiedervorwarnung (0) wird
      // sofort wieder scharf; mit Prozentwert erst, wenn der Preis
      // deutlich zurueckgelaufen ist.
      if (!s.benachrichtigt) return { ...s, benachrichtigt: false };
      if (rearmProzent <= 0) return { ...s, benachrichtigt: false };
      if (!r.preis) return { ...s };
      const schwelle = s.richtung === 'above'
        ? s.ziel * (1 - rearmProzent / 100)
        : s.ziel * (1 + rearmProzent / 100);
      const zurueck = s.richtung === 'above' ? r.preis <= schwelle : r.preis >= schwelle;
      return { ...s, benachrichtigt: zurueck ? false : true };
    });
    // Verlauf: aktueller niedrigster Verkaufspreis (Kupfer), max. 1008.
    let verlauf = Array.isArray(a.verlauf) ? a.verlauf.slice() : [];
    const aktuellerPreis = p ? (Number(p.kauf) || Number(p.verkauf) || 0) : 0;
    if (p && aktuellerPreis > 0) {
      verlauf.push({ t: jetzt, preis: aktuellerPreis });
      if (verlauf.length > MAX_VERLAUF) verlauf = verlauf.slice(-MAX_VERLAUF);
    }
    if (irgendeinTreffer) treffer++;

    if (neueStufen.length && !stummAktiv) {
      const alarmKey = a.id + ':' + a.stufen.map(s => s.richtung + '@' + s.ziel).join(',');
      const letzte = _letzteMeldung.get(alarmKey) || 0;
      if (melden) {
        if (jetzt - letzte >= MELDE_ABSTAND_MS) {
          const titel = tMain('alerts.hitTitle').replace('{name}', a.name);
          const texte = neueStufen.map(n => {
            const vorlage = n.stufe.richtung === 'above' ? tMain('alerts.hitAbove') : tMain('alerts.hitBelow');
            return vorlage.replace('{preis}', goldText(n.preis)).replace('{ziel}', goldText(n.stufe.ziel));
          });
          const text = texte.join(' / ');
          try {
            if (Notification && typeof Notification.isSupported === 'function' && Notification.isSupported()) {
              new Notification({
                title: titel,
                body: text,
                icon: require('path').join(__dirname, '..', 'logo.png'),
              }).show();
            }
          } catch (e) { /* Meldung ist optional */ }
          try { require('./discord').sendeWennAktiv('**' + titel + '** - ' + text); } catch (e) { /* egal */ }
          _letzteMeldung.set(alarmKey, jetzt);
        }
        // Auch bei 60-s-Drosselung gilt die Stufe als erreicht.
        for (const n of neueStufen) stufen[n.idx].benachrichtigt = true;
      } else {
        // Benachrichtigungen aus oder Ruhezeit: als gemeldet merken.
        for (const n of neueStufen) stufen[n.idx].benachrichtigt = true;
      }
    }
    const erste = stufen[0] || { ziel: a.ziel, richtung: a.richtung };
    return {
      ...a,
      ziel: erste.ziel,
      richtung: erste.richtung,
      stufen,
      benachrichtigt: stufen.some(s => !!s.benachrichtigt),
      verlauf,
    };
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
  if (_timer.unref) _timer.unref();
}

module.exports = {
  liste, stand, hinzufuegen, entfernen, stumm, pruefe, startePruefung, goldText, preise,
  normalisiereAlarm, stufenAusDaten, trifftZu,
};
