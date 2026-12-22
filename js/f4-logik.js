// ============================================================
// Runde 4 (1.4.0): reine Logik-Helfer ohne DOM
// ============================================================
// Damit die Oberflaeche testbar bleibt: Login-Test-Auswertung,
// Dashboard-Daten, Tracker-Ausnahmen, Host-Zoom, Speicherbudget,
// Backup-Vorschau und Einstellungs-Normalisierung.

function loginTestProzent(wert) {
  const n = Number(wert);
  if (!Number.isFinite(n)) return null;
  return Math.round(n <= 1 ? n * 100 : n);
}

function loginTestBewerten(ergebnis) {
  const r = ergebnis && typeof ergebnis === 'object' ? ergebnis : {};
  if (!r.ok) return { ok: false, fehler: r.fehler || 'unbekannt' };
  const score = loginTestProzent(r.score);
  const schwelle = loginTestProzent(r.schwelle);
  const niedrig = r.gefunden === true && score !== null && schwelle !== null && score < schwelle;
  const sicher = r.gefunden === true && score !== null && !niedrig;
  return {
    ok: true,
    treffer: sicher,
    unsicher: !sicher,
    niedrig: !!niedrig,
    recalibrate: !sicher || !!niedrig,
    score,
    schwelle,
    markierung: r.markierung || null,
    bildDatenUrl: r.bildDatenUrl || '',
    hinweis: r.hinweis || '',
    profil: r.profil || '',
  };
}

function dashboardRechteListe(antwort) {
  const r = antwort && typeof antwort === 'object' ? antwort : {};
  if (!Array.isArray(r.fehlendeRechte)) return [];
  return r.fehlendeRechte.map(x => String(x || '').trim()).filter(Boolean);
}

function dashboardCharaktere(antwort, max) {
  const r = antwort && typeof antwort === 'object' ? antwort : {};
  const grenze = Number.isInteger(Number(max)) && Number(max) > 0 ? Number(max) : 5;
  const alle = (Array.isArray(r.charaktere) ? r.charaktere : [])
    .filter(c => c && (c.name || c.level))
    .map(c => ({
      name: String(c.name || '?'),
      level: Number.isFinite(Number(c.level)) ? Number(c.level) : null,
      world: c.world ? String(c.world) : '',
      profession: c.profession ? String(c.profession) : '',
    }));
  return {
    anzahl: alle.length,
    sichtbar: alle.slice(0, grenze),
    weitere: Math.max(0, alle.length - grenze),
  };
}

function vaultErledigt(vault) {
  if (!vault || typeof vault !== 'object') return false;
  if (vault.beansprucht === true || vault.claimed === true || vault.erledigt === true) return true;
  const fertig = Number(vault.fertig);
  const gesamt = Number(vault.gesamt);
  return Number.isFinite(fertig) && Number.isFinite(gesamt) && gesamt > 0 && fertig >= gesamt;
}

function tagesResetRest(jetztMs) {
  const jetzt = Number.isFinite(Number(jetztMs)) ? Number(jetztMs) : Date.now();
  const d = new Date(jetzt);
  const naechster = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0);
  const diff = Math.max(0, naechster - jetzt);
  return {
    ms: diff,
    stunden: Math.floor(diff / 3600000),
    minuten: Math.floor((diff % 3600000) / 60000),
  };
}

// ---- Tracker-Ausnahmen ----
function trackerAllowlistNormalisieren(eingabe) {
  const roh = Array.isArray(eingabe)
    ? eingabe
    : String(eingabe === undefined || eingabe === null ? '' : eingabe).split(/[,;\r\n]+/);
  const gueltig = [];
  const ungueltig = [];
  for (const teil of roh) {
    let s = String(teil || '').trim().toLowerCase();
    if (!s) continue;
    s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
    s = s.split(/[/?#]/)[0];
    s = s.replace(/:\d+$/, '').replace(/\.$/, '');
    if (!s || s.length > 253 || !/^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/.test(s)) {
      if (ungueltig.length < 20) ungueltig.push(String(teil || '').trim());
      continue;
    }
    if (!gueltig.includes(s)) gueltig.push(s);
    if (gueltig.length >= 100) break;
  }
  return { gueltig, ungueltig };
}

function trackerAllowlistText(liste) {
  return trackerAllowlistNormalisieren(liste).gueltig.join(', ');
}

// ---- Speicherbudget: welche inaktiven Reiter entladen? ----
function webBudgetEntladeListe(reiter, budgetMb, aktivId) {
  const budget = Number(budgetMb);
  if (!Number.isFinite(budget) || budget <= 0) return [];
  const arr = (Array.isArray(reiter) ? reiter : []).map((r, i) => ({
    id: String((r && (r.id || r.prefix)) || ''),
    mb: Math.max(0, Number(r && r.mb) || 0),
    zuletzt: Number(r && (r.zuletztMs !== undefined ? r.zuletztMs : r.zuletzt)) || 0,
    index: i,
  })).filter(r => r.id);
  const gesamt = arr.reduce((s, r) => s + r.mb, 0);
  if (gesamt <= budget) return [];
  const aktiv = String(aktivId || '');
  const ziel = budget * 0.8;
  let rest = gesamt;
  const kandidaten = arr
    .filter(r => !aktiv || r.id !== aktiv)
    .sort((a, b) => (a.zuletzt - b.zuletzt) || (a.index - b.index));
  const weg = [];
  for (const k of kandidaten) {
    if (rest <= ziel) break;
    weg.push(k.id);
    rest -= k.mb;
  }
  return weg;
}

// ---- Backup-Vorschau mit injizierbarem api ----
async function backupVorschauAbfragen(api, quelle, passwort) {
  const pw = passwort === undefined || passwort === null ? '' : String(passwort);
  if (!api || typeof api.backupVorschau !== 'function') {
    return { ok: false, abgebrochen: false, fehler: 'unbekannt' };
  }
  try {
    const r = await api.backupVorschau(String(quelle || ''), pw);
    if (!r || typeof r !== 'object') return { ok: false, abgebrochen: false, fehler: 'unbekannt' };
    if (r.abgebrochen) return { ok: false, abgebrochen: true, fehler: '' };
    if (r.ok !== true) return { ok: false, abgebrochen: false, fehler: r.fehler || r.error || 'unbekannt' };
    return {
      ok: true,
      abgebrochen: false,
      fehler: '',
      vorschau: {
        dateien: Math.max(0, Number(r.dateien) || 0),
        konten: Array.isArray(r.konten) ? r.konten.map(String) : [],
        configAenderungen: Array.isArray(r.configAenderungen) ? r.configAenderungen.map(String) : [],
        verschluesselt: r.verschluesselt === true,
        typ: String(r.typ || ''),
        gesamtGroesse: Number.isFinite(Number(r.gesamtGroesse)) ? Number(r.gesamtGroesse) : null,
      },
    };
  } catch (e) {
    return { ok: false, abgebrochen: false, fehler: (e && e.message) || String(e) };
  }
}

function uiScaleNormalisieren(wert) {
  const erlaubt = [90, 100, 110, 120, 130];
  const n = Number(wert);
  return erlaubt.includes(n) ? n : 100;
}

function webMemoryBudgetNormalisieren(wert) {
  if (wert === undefined || wert === null || String(wert).trim() === '') return 0;
  const n = Number(wert);
  if (!Number.isInteger(n)) return NaN;
  if (n === 0) return 0;
  return (n >= 200 && n <= 4000) ? n : NaN;
}

function autoLoginTimeNormalisieren(wert) {
  const s = String(wert === undefined || wert === null ? '' : wert).trim();
  const m = /^(\d{1,2}):(\d{2})$/.exec(s);
  if (!m) return '00:05';
  const h = Number(m[1]), min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return '00:05';
  return String(h).padStart(2, '0') + ':' + String(min).padStart(2, '0');
}

if (typeof window !== 'undefined') {
  /* __exportiert */
  window.loginTestProzent = loginTestProzent;
  window.loginTestBewerten = loginTestBewerten;
  window.dashboardRechteListe = dashboardRechteListe;
  window.dashboardCharaktere = dashboardCharaktere;
  window.vaultErledigt = vaultErledigt;
  window.tagesResetRest = tagesResetRest;
  window.trackerAllowlistNormalisieren = trackerAllowlistNormalisieren;
  window.trackerAllowlistText = trackerAllowlistText;
  window.webBudgetEntladeListe = webBudgetEntladeListe;
  window.backupVorschauAbfragen = backupVorschauAbfragen;
  window.uiScaleNormalisieren = uiScaleNormalisieren;
  window.webMemoryBudgetNormalisieren = webMemoryBudgetNormalisieren;
  window.autoLoginTimeNormalisieren = autoLoginTimeNormalisieren;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    loginTestProzent, loginTestBewerten, dashboardRechteListe, dashboardCharaktere,
    vaultErledigt, tagesResetRest, trackerAllowlistNormalisieren, trackerAllowlistText,
    webBudgetEntladeListe, backupVorschauAbfragen, uiScaleNormalisieren,
    webMemoryBudgetNormalisieren, autoLoginTimeNormalisieren,
  };
}
