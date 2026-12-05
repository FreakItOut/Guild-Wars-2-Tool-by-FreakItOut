// ============================================================
// GW2-API
// ============================================================
// Mit einem API-Schluessel laesst sich der Kontozustand abfragen:
// https://api.guildwars2.com/v2/characters liefert die Zeichen des
// Kontos mit Name, Welt, Level und Beruf.
//
// Wichtig: die Adresse war "api.guild2.com" - das ist KEINE
// GW2-API, sondern eine Domain-Parking-Seite. Die Antwort war HTML,
// "unlesbare Antwort" - und "Zeichen abfragen" hat deshalb nie
// funktioniert. Die echte Adresse lautet api.guildwars2.com.
//
// Und: es muss /v2/characters sein, NICHT /v2/account. /v2/account
// liefert ein einzelnes Objekt (id, name, world, ...) - kein Array.
// Die Pruefung "Array.isArray" schlug deshalb IMMER fehl: der Knopf
// "Zeichen abfragen" meldete bei jedem gueltigen Schluessel
// "unerwartete Antwort der API".
//
// Der Schluessel kommt aus den Einstellungen (Gw2.exe ->
// Einstellungen -> API-Schluessel). Er wird verschluesselt in der
// Config abgelegt und hier nur zum Abruf benutzt - nie im Klartext
// gespeichert.
const https = require('https');
const { tMain } = require('./i18n');

const API_URL = 'https://api.guildwars2.com/v2/characters';
const WELTEN_URL = 'https://api.guildwars2.com/v2/worlds?ids=all';

// Zwischenspeicher fuer ETag-Antworten.
//
// Die GW2-API liefert bei unveraenderten Daten "304 Not Modified".
// Ohne If-None-Match wurden dieselben Listen (Welten, Aufgaben) bei
// jedem Oeffnen der Uebersicht neu uebertragen - und das Budget von
// 300 Anfragen je Minute war schnell weg.
const _etagCache = new Map();

// Zeichen fuer einen https-Abruf. Der Host ist fest eingetragen,
// damit keine Daten an eine fremde Adresse gehen.
//
// optionen.versuch zaehlt die Wiederholungen (429/5xx). Nach einem
// Fehlversuch wird einmal mit kurzer Pause wiederholt - das faengt
// die kurzen Aussetzer der API ab, ohne die Oberflaeche zu blockieren.
function holeJson(url, headers, optionen) {
  const opts = optionen || {};
  const versuch = Number(opts.versuch) || 0;
  return new Promise((resolve, reject) => {
    // Wichtig: der Timer wird im Erfolgsfall abgeraeumt. Sonst feuert
    // er nach jedem Abruf, zerstoert eine fertige Anfrage und
    // haelt den Prozess 20 Sekunden laenger offen.
    let timer = null;
    let erledigt = false;
    const fertig = (fn, wert) => {
      if (erledigt) return;
      erledigt = true;
      if (timer) clearTimeout(timer);
      fn(wert);
    };
    // Einmal wiederholen. Der Timer laeuft nicht in den 20-s-Timer
    // hinein - die alte Anfrage ist zu diesem Zeitpunkt beendet.
    const wiederholen = (ms) => {
      if (erledigt) return;
      erledigt = true;
      if (timer) clearTimeout(timer);
      const t = setTimeout(() => {
        holeJson(url, headers, { versuch: versuch + 1 }).then(resolve, reject);
      }, Math.max(500, Math.min(5000, ms)));
      if (t.unref) t.unref();
    };
    const zwischen = _etagCache.get(url);
    const kopf = Object.assign({ 'User-Agent': 'Guild-Wars-2-Tool-by-FreakItOut' }, headers || {});
    if (zwischen && zwischen.etag) kopf['If-None-Match'] = zwischen.etag;
    let req = null;
    try {
      req = https.get(url, {
        headers: kopf,
        timeout: 15000,
      }, (res) => {
        // Unveraendert: die letzte Antwort aus dem Speicher nehmen.
        if (res.statusCode === 304 && zwischen) {
          res.resume();
          fertig(resolve, zwischen.daten);
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          // 401 heisst: der Schluessel wurde nicht akzeptiert. Das ist
          // der haeufigste Fall (alter oder falscher Schluessel) - mit
          // einer eigenen Meldung ist das fuer den Nutzer erkennbar.
          if (res.statusCode === 401) {
            fertig(reject, new Error('der API-Schluessel wurde nicht akzeptiert (401)'));
            return;
          }
          // 429 heisst: zu viele Anfragen. Die GW2-API begrenzt auf
          // 300 Anfragen je Minute. Ohne eigene Meldung sah das wie
          // ein Serverfehler aus - der Nutzer wusste nicht, dass er
          // nur etwas warten muss.
          if (res.statusCode === 429) {
            const warten = Number(res.headers['retry-after']) || 2;
            if (versuch < 1) {
              wiederholen(warten * 1000);
              return;
            }
            fertig(reject, new Error(tMain('api.tooMany') + ' (' + warten + ' s)'));
            return;
          }
          // 5xx: der Server hat ein Problem - das ist meistens vorueber.
          if (res.statusCode >= 500) {
            if (versuch < 1) {
              wiederholen(1000 * (versuch + 1));
              return;
            }
            fertig(reject, new Error(tMain('api.serverProblem') + ' (HTTP ' + res.statusCode + ')'));
            return;
          }
          fertig(reject, new Error('HTTP ' + res.statusCode));
          return;
        }
        let d = '';
        let zuGross = false;
        res.on('data', c => {
          if (zuGross) return;
          d += c;
          // Wichtig: die Grenze gilt in BYTES, nicht in Zeichen. Und
          // die Antwort wird nicht mit "destroy" abgerissen - dann
          // kam die Meldung "socket hang up" statt "Antwort zu gross",
          // was in die Irre fuehrte.
          if (Buffer.byteLength(d, 'utf8') > 1e6) zuGross = true;
        });
        res.on('end', () => {
          if (zuGross) { fertig(reject, new Error(tMain('api.tooBig'))); return; }
          try {
            const daten = JSON.parse(d);
            const etag = res.headers && res.headers.etag;
            if (etag) _etagCache.set(url, { etag, daten });
            fertig(resolve, daten);
          } catch (e) { fertig(reject, new Error('unlesbare Antwort')); }
        });
      });
    } catch (e) {
      // Ohne diesen Fang wuerde die Zusage nie aufgeloest - der
      // Aufrufer wuerde ewig warten.
      fertig(reject, e);
      return;
    }
    req.on('error', e => fertig(reject, e));
    req.on('timeout', () => { req.destroy(); fertig(reject, new Error('Zeitueberschreitung')); });
    // Nach 20 s aufgeben, auch wenn kein 'error' kommt.
    timer = setTimeout(() => {
      try { req.destroy(); } catch (e) { /* schon zu */ }
      fertig(reject, new Error('Zeitueberschreitung'));
    }, 20000);
  });
}

// Die Charaktere eines Kontos abfragen.
//
// Liefert bei Erfolg:
//   { ok: true, characters: [{ name, world, level }] }
// Bei einem Fehler:
//   { ok: false, error: '...' }
//
// Wichtig: /v2/characters liefert ein ARRAY mit name, world (die
// Welt-Nummer), level und profession. Vorher wurde /v2/account
// benutzt - das liefert ein einzelnes Objekt, und die Pruefung
// "Array.isArray" schlug deshalb immer fehl ("Zeichen abfragen"
// war tot).
async function characters(apiKey) {
  const key = String(apiKey || '').trim();
  if (!key) return { ok: false, error: 'kein API-Schluessel hinterlegt' };
  try {
    const liste = await holeJson(API_URL, { Authorization: 'Bearer ' + key });
    if (!Array.isArray(liste)) return { ok: false, error: 'unerwartete Antwort der API' };
    // Die Welt-Nummern in Namen uebersetzen. Ohne das stand in der
    // Liste "Name (1041, 80)" statt "Name (Maguumaa, 80)".
    const welten = await holeJson(WELTEN_URL, { Authorization: 'Bearer ' + key });
    const namen = new Map();
    if (Array.isArray(welten)) {
      for (const w of welten) {
        if (w && typeof w.id === 'number') namen.set(w.id, String(w.name || ''));
      }
    }
    return {
      ok: true,
      characters: liste.map(c => ({
        name: String(c.name || ''),
        // Die Welt als Name (z.B. "Maguumaa"). Faellt der Name
        // aus, bleibt die Nummer stehen.
        world: namen.get(Number(c.world)) || String(c.world || ''),
        level: Number(c.level) || 0,
      })),
    };
  } catch (e) {
    // 401 heisst: der Schluessel ist falsch oder widerrufen.
    const text = String(e && e.message || '');
    if (/HTTP 401/.test(text)) return { ok: false, error: 'der API-Schluessel wurde abgelehnt' };
    if (/HTTP 403/.test(text)) return { ok: false, error: 'keine Berechtigung fuer diesen API-Schluessel' };
    return { ok: false, error: text || 'unbekannter Fehler' };
  }
}

// ============================================================
// Uebersicht (Dashboard)
// ============================================================
// Gold, Gems und der Stand der taeglichen/wochentlichen Aufgaben.
// Die Abfragen laufen parallel - nacheinander waeren es vier
// Wartezeiten hintereinander.
function vaultStand(v) {
  if (!v || !Array.isArray(v.objectives)) return null;
  let fertig = 0;
  for (const o of v.objectives) {
    const ist = Number(o.progress_current) || 0;
    const soll = Number(o.progress_complete) || 0;
    if (soll > 0 && ist >= soll) fertig++;
  }
  return {
    fertig,
    gesamt: v.objectives.length,
    beansprucht: !!(v.meta && v.meta.claimed),
  };
}

async function dashboard(apiKey) {
  const key = String(apiKey || '').trim();
  if (!key) return { ok: false, error: 'kein API-Schluessel hinterlegt', code: 'kein-key' };
  const kopf = { Authorization: 'Bearer ' + key };
  try {
    const [konto, wallet, vaultDaily, vaultWeekly] = await Promise.all([
      holeJson('https://api.guildwars2.com/v2/account', kopf),
      holeJson('https://api.guildwars2.com/v2/wallet?ids=1,4', kopf),
      holeJson('https://api.guildwars2.com/v2/account/wizardsvault/daily', kopf).catch(() => null),
      holeJson('https://api.guildwars2.com/v2/account/wizardsvault/weekly', kopf).catch(() => null),
    ]);
    const geld = new Map();
    for (const w of (Array.isArray(wallet) ? wallet : [])) {
      if (w && Number.isFinite(Number(w.id))) geld.set(Number(w.id), Number(w.value) || 0);
    }
    return {
      ok: true,
      konto: {
        name: String((konto && konto.name) || ''),
        fraktal: Number(konto && konto.fractal_level) || 0,
        wvw: Number(konto && konto.wvw_rank) || 0,
        dailyAp: Number(konto && konto.daily_ap) || 0,
      },
      gold: geld.get(1) || 0,
      gems: geld.get(4) || 0,
      vaultDaily: vaultStand(vaultDaily),
      vaultWeekly: vaultStand(vaultWeekly),
    };
  } catch (e) {
    const text = String(e && e.message || '');
    if (/401|abgelehnt/i.test(text)) {
      return { ok: false, code: 'key', error: 'der API-Schluessel wurde abgelehnt' };
    }
    if (/403/.test(text)) {
      return { ok: false, code: 'scope', error: 'dem API-Schluessel fehlen Rechte (account, wallet, progression)' };
    }
    return { ok: false, error: text || 'unbekannter Fehler' };
  }
}

module.exports = { characters, dashboard, holeJson, API_URL };