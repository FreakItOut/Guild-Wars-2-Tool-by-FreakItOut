// ============================================================
// Eventplan und Welt-Boss-Benachrichtigung (Hauptprozess)
// ============================================================
// Ausgelagert aus ipc.js.
//
// Wichtig: die Benachrichtigung ueber Welt-Bosse gehoert hierher
// und nicht in den Renderer. Die Timer des Renderers sterben, sobald
// das Fenster geschlossen wird - und "Tool zu, GW2 spielen, im Tray
// lassen" ist genau der Normalfall. Ohne diese Verschiebung kam
// gar keine Meldung mehr.
const fs = require('fs');
const https = require('https');
const path = require('path');
const { Notification } = require('electron');
const { tMain } = require('./i18n');
const { ladeEvDaten, evDatenFehler } = require('./evdaten');
const logik = require('../js/eventtimer-logik.js');
// Zentrales Protokoll fuer Fehler, die frueher still
// verschluckt wurden.
const log = require('./logging');


const EV_URL = 'https://guildjen.com/wp-json/gw2t-timer/v1/events';

// Wie lange der geholte Plan verwendet wird. Der Renderer aktualisiert
// den Plan alle 30 Minuten mit "force" - ohne diese Grenze wuerde der
// Plan nur einmal geholt und fuer die ganze Laufzeit stehen.
const EV_PLAN_MAX_AGE = 15 * 60 * 1000;

let evPlanCache = null;
let evPlanStand = 0;
// Wird nur einmal gemeldet: der Fehler mit den Eventdaten (fehlende
// oder kaputte ev-daten.js) soll im Protokoll stehen, aber nicht
// bei jedem Waelter-Durchlauf.
let _evDatenFehlerGemeldet = false;
let _wächterTimer = null;
// Wichtig: verhindert, dass zwei Pruefungen gleichzeitig laufen.
let _wächterLaeuft = false;
let _wächterCtx = null;

// Den Plan holen (mit Cache).
//
// "force" heisst: den Cache umgehen und den Plan neu holen. Ohne das
// waeren der Aktualisieren-Knopf und F5 bis zu 15 Minuten lang
// wirkungslos.
// Der Plan aus den lokalen Ereignisdaten.
//
// Wichtig: ev-daten.js hat zu jedem Ereignis den Zyklus und die
// Startzeit. Damit laesst sich der Plan auch ohne Internet
// berechnen - die Zeiten sind dann einen Tick alt, aber sie
// stimmen.
function lokalerPlan() {
  try {
    const { ladeEvDaten } = require('./evdaten');
    const daten = ladeEvDaten();
    if (!Array.isArray(daten)) return null;
    const plan = {};
    for (const e of daten) {
      if (!e || !e.key) continue;
      if (!e.cycle && e.offset === undefined) continue;
      plan[e.key] = {
        cycle: e.cycle || null,
        offset: e.offset === undefined ? null : e.offset,
        custom: Array.isArray(e.custom) ? e.custom : null,
        dauer: e.dauer || null
      };
    }
    return plan;
  } catch (e) {
    return null;
  }
}

// Die Datei mit dem letzten guten Plan.
//
// Wichtig: der Plan lag nur im Arbeitsspeicher. Startet das Tool
// ohne Internet (oder ist der Endpunkt gerade nicht erreichbar),
// war die Eventliste leer - der Nutzer sah keine Zeiten und keine
// Fehlermeldung, sondern einfach eine leere Liste.
//
// Wichtig: die Datei liegt im Datenordner neben der EXE. Dann ist
// sie auch beim Umzug auf einen neuen Rechner dabei.
function planDatei() {
  try {
    const { dataDirPath } = require('./config');
    return path.join(dataDirPath(), 'eventplan.json');
  } catch (e) {
    return path.join(require('os').tmpdir(), 'gw2-eventplan.json');
  }
}

// Den Plan auf die Platte schreiben.
function speicherePlan(plan) {
  try {
    const datei = planDatei();
    fs.mkdirSync(path.dirname(datei), { recursive: true });
    fs.writeFileSync(datei, JSON.stringify({
      stand: new Date().toISOString(),
      plan: plan,
    }), 'utf8');
    return true;
  } catch (e) {
    return false;
  }
}

// Den letzten Plan von der Platte lesen.
function lesePlanDatei() {
  try {
    const datei = planDatei();
    if (!fs.existsSync(datei)) return null;
    const roh = fs.readFileSync(datei, 'utf8');
    const o = JSON.parse(roh);
    if (!o || !o.plan || !Object.keys(o.plan).length) return null;
    return o;
  } catch (e) {
    return null;
  }
}

async function holePlan(force) {
  if (!force && evPlanCache && Date.now() - evPlanStand < EV_PLAN_MAX_AGE) return evPlanCache;
  try {
    const roh = await holeJson(EV_URL);
    const liste = JSON.parse(roh);
    if (!Array.isArray(liste) || !liste.length) throw new Error('unbekanntes Format');
    const plan = {};
    for (const e of liste) {
      const key = e.name + '|' + e.zone;
      plan[key] = {
        cycle: e.cycle || null,
        offset: e.offset === undefined ? null : e.offset,
        // Wichtig: die Sonderfaelle. Der Endpunkt liefert fuer die
        // Ereignisse ohne festen Zyklus (Tequatl, Karka Queen, Triple
        // Trouble, Jade Maw) eine Liste fester Spawn-Minuten. Ohne sie
        // hatten sie "cycle: null" - sie standen dauerhaft auf "kein
        // fester Zeitplan" und wurden nie gemeldet.
        custom: Array.isArray(e.custom) ? e.custom.map(Number).filter(n => isFinite(n)) : null,
        dauer: e.dur || null
      };
    }
    // Wichtig: der Plan wird gegen die bekannten Ereignisse
    // geprueft.
    //
    // Der Abgleich haengt an den englischen Namen ("Shadow
    // Behemoth|Queensdale"). Aendert der Endpunkt einen Namen -
    // das ist real vorgekommen ("Battle For Lion's Arch" ->
    // "Battle for Lion's Arch") - passt KEIN Schluessel mehr, und
    // die Liste waere still leer. Der Nutzer saehe "Zeitplan
    // aktualisiert" und bekame keine Meldung mehr.
    const bekannt = Object.keys(plan).filter(k => _bekannteSchluessel.has(k)).length;
    if (bekannt < Math.max(3, Math.floor(_bekannteSchluessel.size * 0.5))) {
      throw new Error('der Zeitplan passt nicht zu den bekannten Ereignissen ('
        + bekannt + ' von ' + _bekannteSchluessel.size + ')');
    }
    evPlanCache = { ok: true, plan, stand: new Date().toISOString() };
    // Und der Plan kommt auf die Platte - dann laeuft der Timer
    // auch ohne Internet weiter.
    speicherePlan(plan);
    evPlanStand = Date.now();
  } catch (e) {
    // Bei einem Fehler den letzten guten Plan behalten - IMMER, so
    // lange einer da ist.
    //
    // Wichtig: vorher wurde der Cache hier geleert und der
    // Zeitstempel auf "jetzt" gesetzt. Damit war der Plan 15 Minuten
    // lang leer (kein neuer Abruf, weil "zu alt" erst wieder nach 15
    // Minuten zutraf) - und es gab nicht einmal eine Fehlermeldung.
    if (evPlanCache && evPlanCache.plan && Object.keys(evPlanCache.plan).length) {
      // Wichtig: der Fehler wird MITGEGEBEN. Vorher bekam der
      // Renderer ein "ok: true" und zeigte "Aktualisiert <jetzt>" -
      // der Nutzer sah eine frische Zeitangabe, obwohl der Abruf
      // fehlgeschlagen war.
      evPlanCache = Object.assign({}, evPlanCache, { fehler: e.message });
      // Wichtig: der Zeitstempel wird VORGESCHOBEN. Ohne das
      // blieb "zu alt" immer wahr - der Waechter holte den Plan
      // alle 30 Sekunden neu (2880 Anfragen am Tag).
      evPlanStand = Date.now() - (EV_PLAN_MAX_AGE - 5 * 60 * 1000);
      return evPlanCache;
    }
    // Wichtig: es gibt noch einen Plan aus den LOKALEN Daten.
    //
    // Die Ereignisdaten enthalten Zyklus und Startzeit selbst.
    // Damit ist die Liste auch dann nicht leer, wenn der
    // Endpunkt nicht erreichbar ist (oder sein Format aendert).
    const lokal = lokalerPlan();
    if (lokal && Object.keys(lokal).length) {
      evPlanCache = { ok: true, plan: lokal, stand: new Date().toISOString(), offline: true };
      evPlanStand = Date.now();
      return evPlanCache;
    }

    // Wichtig: es gibt noch einen Plan auf der Platte. Ohne Internet
    // war die Eventliste dadurch leer - der Nutzer sah keine Zeiten.
    const vonPlatte = lesePlanDatei();
    if (vonPlatte && vonPlatte.plan && Object.keys(vonPlatte.plan).length) {
      evPlanCache = { ok: true, plan: vonPlatte.plan, stand: vonPlatte.stand, offline: true };
      evPlanStand = Date.now();
      return evPlanCache;
    }
    evPlanCache = { ok: false, error: e.message, plan: {} };
    // Wichtig: nicht 15 Minuten warten. Vorher stand hier "jetzt" -
    // damit war der Plan nach dem ersten Fehler 15 Minuten lang
    // leer (kein neuer Abruf, weil "zu alt" erst nach 15 Minuten
    // wieder zutraf) - und es gab nicht einmal eine Fehlermeldung.
    // Jetzt wird in 5 Minuten erneut versucht.
    evPlanStand = Date.now() - (EV_PLAN_MAX_AGE - 5 * 60 * 1000);
  }
  return evPlanCache;
}

// Die Schluessel der Ereignisse, die es im lokalen Datenbestand gibt.
//
// Wichtig: damit wird der geholte Plan geprueft. Ohne diese Liste
// wuerde ein Plan mit voellig anderen Namen stillschweigend als
// "aktualisiert" durchgehen - und keine einzige Meldung wuerde mehr
// kommen.
const _bekannteSchluessel = new Set();
function merkeBekannteSchluessel() {
  try {
    for (const e of ladeEvDaten()) {
      if (e && e.key) _bekannteSchluessel.add(e.key);
    }
  } catch (e) { /* dann bleibt die Liste leer - der Plan wird nicht geprueft */ }
}

// JSON ueber HTTPS holen.
function holeJson(url) {
  return new Promise((resolve, reject) => {
    let timer = null;
    let erledigt = false;
    const fertig = (fn, wert) => {
      if (erledigt) return;
      erledigt = true;
      if (timer) clearTimeout(timer);
      fn(wert);
    };
    const req = https.get(url, { headers: { 'User-Agent': 'Guild-Wars-2-Tool-by-FreakItOut' }, timeout: 15000 }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        return fertig(reject, new Error('HTTP ' + res.statusCode));
      }
      let d = '';
      res.on('data', c => { d += c; if (d.length > 2e6) req.destroy(); });
      res.on('end', () => fertig(resolve, d));
    });
    req.on('error', e => fertig(reject, e));
    req.on('timeout', () => { req.destroy(); fertig(reject, new Error('Zeitueberschreitung')); });
    timer = setTimeout(() => {
      try { req.destroy(); } catch (e) { /* schon zu */ }
      fertig(reject, new Error('Zeitueberschreitung'));
    }, 20000);
  });
}

// Die Welt-Bosse aus dem Plan und den Stammdaten zusammenbauen.
function weltBosse(plan) {
  const daten = ladeEvDaten();
  const out = [];
  for (const e of daten) {
    if (e.typ !== 'Welt-Boss') continue;
    const p = plan && plan[e.key];
    if (!p || !p.cycle || p.offset === null || p.offset === undefined) continue;
    out.push({
      key: e.key,
      de: e.de,
      en: e.en,
      zone: e.zone,
      zoneEn: e.zoneEn,
      wp: e.wp,
      cycle: p.cycle,
      offset: p.offset,
      dauer: p.dauer || e.dauer || 0,
    });
  }
  return out;
}

// Pruefen, ob ein Welt-Boss gerade gespawnt ist.
//
// Wichtig: der Marker, welcher Boss gemeldet wurde, wird GESPEICHERT
// (in der Config). Vorher lag er nur im RAM des Renderers - nach
// jedem Schliessen des Fensters kam dieselbe Meldung nochmal, und
// nach einem GW2-Patch (neue Spawn-Zeiten) ebenfalls.
async function pruefeSpawns(ctx) {
  // Wichtig: der Plan wird hier NICHT beim Start geholt. Die
  // DNS-Aufloesung von guildjen.com kann den Hauptprozess (und damit
  // die Oberflaeche) mehrere Sekunden blockieren - der Start des
  // Tools wuerde sich dadurch verzögern.
  //
  // Stattdessen: fehlt der Plan oder ist er zu alt, wird er im
  // Hintergrund geholt.
  const zuAlt = !evPlanCache || (Date.now() - evPlanStand > EV_PLAN_MAX_AGE);
  if (zuAlt) {
    try { await holePlan(false); } catch (e) { /* der Wächter versucht es später erneut */ }
  }
  const plan = evPlanCache;
  if (!plan || !plan.ok || !plan.plan) return;
  const jetzt = new Date();
  const boesse = weltBosse(plan.plan);
  if (!boesse.length) {
    // Wichtig: wenn die Stammdaten nicht lesbar sind, faellt die
    // Benachrichtigung komplett aus. Das muss der Nutzer erfahren -
    // sonst denkt er, es gibt keine Welt-Bosse.
    const fehler = evDatenFehler();
    if (fehler && !_evDatenFehlerGemeldet) {
      _evDatenFehlerGemeldet = true;
      try {
        if (ctx.logToRenderer) {
          ctx.logToRenderer('', tMain('err.evDaten').replace('{error}', fehler));
        }
      } catch (e) { /* egal */ }
      console.error('[evplan] ' + fehler);
    }
    return;
  }

  let cfg = null;
  try { cfg = ctx.loadConfig(); } catch (e) { return; }
  const warnungen = [];
  const gemeldet = (cfg.gemeldeteSpawns && typeof cfg.gemeldeteSpawns === 'object')
    ? cfg.gemeldeteSpawns : {};
  let geaendert = false;
  // Die Meldungen werden zuerst gesammelt.
  //
  // Wichtig: vorher wurde sofort gemeldet und der Marker danach
  // gespeichert. Schlug das Speichern fehl (Config gesperrt durch
  // Virenscan oder USB-Laufwerk), meldete der Waechter denselben
  // Spawn alle 30 Sekunden erneut - mit Ton.
  const zuMelden = [];

    // Wichtig: die Vorwarnung. Wer 5-10 Minuten Vorlauf braucht,
  // verpasst den Spawn - die Meldung kam bisher erst NACH dem
  // Beginn.
  //
  // Ausbau 1.3: cfg.eventLeads = { [eventKey]: Minuten }. Der Schluessel
  // ist derselbe wie im Eventplan (b.key / e.key, z. B.
  // "Shadow Behemoth|Queensdale"). Ein Eintrag ersetzt bossWarnMinutes
  // auch dann, wenn er 0 ist (aus).
  const globaleWarnMin = Number(cfg.bossWarnMinutes) || 0;
  const leads = (cfg.eventLeads && typeof cfg.eventLeads === 'object' && !Array.isArray(cfg.eventLeads))
    ? cfg.eventLeads : {};
  const warnMinFuer = (key) => {
    if (Object.prototype.hasOwnProperty.call(leads, key)) {
      const wert = Number(leads[key]);
      return Number.isFinite(wert) && wert > 0 ? wert : 0;
    }
    return globaleWarnMin > 0 ? globaleWarnMin : 0;
  };
  for (const b of boesse) {
    const warnMin = warnMinFuer(b.key);
    if (warnMin <= 0) continue;
    const naechster = logik.naechsterSpawn(b, jetzt);
    if (!naechster) continue;
    const diff = (naechster.getTime() - jetzt.getTime()) / 60000;
    if (diff <= 0 || diff > warnMin) continue;
    const marker = naechster.getTime();
    if (Number(gemeldet[b.key + ':warn']) === marker) continue;
    gemeldet[b.key + ':warn'] = marker;
    warnungen.push({ boss: b, marker: marker, min: Math.round(diff) });
  }
  for (const b of boesse) {
    const beginn = logik.aktuellerSpawnBeginn(b, jetzt);
    if (!beginn) continue;
  // Nur melden, wenn der Spawn in den letzten Minuten war.
    //
    // Wichtig: 90 Sekunden waren zu knapp. Der Hauptprozess kann
    // laenger blockieren (65-MB-Profilkopie beim Beenden, tasklist,
    // das PowerShell-Skript fuer das Fenstermanagement) - und nach
    // dem Aufwachen aus dem Standby ist der Spawn Minuten alt. Dann
    // wurde er nie gemeldet.
    const alter = (jetzt.getTime() - beginn.getTime()) / 1000;
    if (alter < 0 || alter > 300) continue;
    const marker = beginn.getTime();
    if (Number(gemeldet[b.key]) === marker) continue;   // schon gemeldet
    gemeldet[b.key] = marker;
    geaendert = true;
    zuMelden.push({ boss: b, marker: marker });
  }

  if (warnungen.length) geaendert = true;
  if (geaendert) {
    // Alte Marker entfernen (aelter als zwei Stunden) - sonst waechst
    // die Config mit der Zeit.
    const grenze = jetzt.getTime() - 2 * 60 * 60 * 1000;
    for (const k of Object.keys(gemeldet)) {
      if (Number(gemeldet[k]) < grenze) { delete gemeldet[k]; geaendert = true; }
    }
    // Wichtig: die Config wird HIER frisch geladen und nicht mit dem
    // Schnappschuss von oben geschrieben. Der Waechter lief vorher
    // mit einer Kopie vom Anfang - schrieb in dieser Zeit die
    // Spielzeit (das passiert beim Beenden von GW2), waere deren
    // Aenderung beim Speichern des Markers verloren gegangen.
    let gespeichert = false;
    try {
      const cfgNeu = ctx.loadConfig();
      cfgNeu.gemeldeteSpawns = gemeldet;
      ctx.saveConfig(cfgNeu);
      gespeichert = true;
    } catch (e) {
      // Der Fehler darf nicht verschluckt werden - sonst meldet der
      // Waechter denselben Spawn immer wieder.
      const text = 'Der "bereits gemeldet"-Marker konnte nicht gespeichert werden - '
        + 'die Meldung kann sich wiederholen: ' + (e && e.message ? e.message : e);
      try { if (ctx.logToRenderer) ctx.logToRenderer('', text); } catch (e2) { /* egal */ }
      console.error('[evplan] ' + text);
    }
    // Und jetzt melden - nur, wenn der Marker gespeichert ist. Sonst
    // kommt dieselbe Meldung im naechsten Durchlauf wieder.
    if (gespeichert) {
      for (const m of zuMelden) zeigeMeldung(ctx, m.boss, m.marker);
      // Und die Vorwarnungen (vor dem Spawn).
      for (const w of warnungen) zeigeWarnung(ctx, w.boss, w.min);
    }
    return;
  }
  for (const m of zuMelden) zeigeMeldung(ctx, m.boss, m.marker);
}

// Die Vorwarnung anzeigen: "Der Boss startet in X Minuten".
//
// Wichtig: vorher kam die Meldung erst NACH dem Spawn. Wer 5-10
// Minuten Vorlauf braucht (eine Farm-Route zu beenden), verpasste
// den Spawn.
function zeigeWarnung(ctx, boss, min) {
  try {
    if (typeof ctx.notifyEnabled === 'function' && !ctx.notifyEnabled()) return;
    if (typeof ctx.quietHours === 'function' && ctx.quietHours()) return;
  } catch (e) { /* dann eben anzeigen */ }
  let sprache = 'de';
  try { sprache = typeof ctx.sprache === 'function' ? ctx.sprache() : (ctx.sprache || 'de'); } catch (e) { sprache = 'de'; }
  const name = (sprache === 'en' && boss.en) ? boss.en : boss.de;
  const zone = (sprache === 'en' && boss.zoneEn) ? boss.zoneEn : boss.zone;
  const titel = tMain('notify.bossSoon');
  const text = name + ' - ' + zone + ' (' + tMain('notify.inMinutes').replace('{m}', min) + ')';
  try { ctx.logToRenderer('', titel + ': ' + text); } catch (e) { /* egal */ }
  try {
    const { Notification } = require('electron');
    if (Notification.isSupported()) {
      let ton = true;
      try { ton = typeof ctx.notifySound === 'function' ? ctx.notifySound() : true; } catch (e) { ton = true; }
      const n = new Notification({ title: titel, body: text, silent: !ton });
      n.on('click', () => { eventFensterUndZeige(ctx); });
      n.show();
    }
  } catch (e) { /* die Meldung ist optional */ }
  // Zusaetzlich in Discord (falls eingeschaltet).
  try { if (typeof ctx.discord === 'function') ctx.discord(titel + ': ' + text); } catch (e) { /* egal */ }
}

// Fenster holen/fokussieren und dem Renderer sagen, dass er in den
// Event-Reiter wechseln soll. Der Aufruf geht erst raus, wenn das
// Fenster (wieder) geladen ist - sonst ginge er ins Leere.
function sendeEventZeige(win) {
  try {
    const w = win;
    if (!w || (typeof w.isDestroyed === 'function' && w.isDestroyed())) return false;
    const senden = () => {
      try {
        if (typeof w.isDestroyed === 'function' && w.isDestroyed()) return;
        w.webContents.send('ev:zeige');
      } catch (e) { log.trotz(e, 'evplan.zeige'); }
    };
    try {
      if (w.webContents.isLoading()) w.webContents.once('did-finish-load', senden);
      else senden();
    } catch (e) { senden(); }
    return true;
  } catch (e) {
    log.trotz(e, 'evplan.zeige');
    return false;
  }
}

function eventFensterUndZeige(ctx) {
  try {
    const hole = (ctx && typeof ctx.holeFenster === 'function')
      ? ctx.holeFenster
      : (ctx && ctx.getWindow);
    const w = typeof hole === 'function' ? hole() : null;
    if (!w || (typeof w.isDestroyed === 'function' && w.isDestroyed())) return;
    if (w.isMinimized && w.isMinimized()) w.restore();
    w.show();
    w.focus();
    sendeEventZeige(w);
  } catch (e) { log.trotz(e, 'evplan.waechter'); }
}

// Die Meldung anzeigen.
//
// Wichtig: ist das Fenster im Vordergrund, gibt es KEINE
// Desktop-Meldung - der Nutzer schaut dann auf die Liste und sieht
// den Spawn dort. Eine Meldung ueber der gerade geoeffneten Liste ist
// nur stoerend.
function zeigeMeldung(ctx, boss, marker) {
  // Wichtig: der Schalter "Desktop-Benachrichtigungen anzeigen" wird
  // hier beachtet. Vorher kannte der Waelter ihn nicht - er lag nur
  // im localStorage des Renderers. Wer die Benachrichtigungen
  // abschaltete, bekam trotzdem Toasts mit Ton.
  try {
    if (typeof ctx.notifyEnabled === 'function' && !ctx.notifyEnabled()) return;
    if (typeof ctx.quietHours === 'function' && ctx.quietHours()) return;
  } catch (e) { /* dann eben anzeigen */ }
  let sprache = 'de';
  try { sprache = typeof ctx.sprache === 'function' ? ctx.sprache() : (ctx.sprache || 'de'); } catch (e) { sprache = 'de'; }
  const name = (sprache === 'en' && boss.en) ? boss.en : boss.de;
  const zone = (sprache === 'en' && boss.zoneEn) ? boss.zoneEn : boss.zone;
  const titel = tMain('notify.bossSpawn');
  const text = name + ' - ' + zone;

  try { ctx.logToRenderer('', titel + ': ' + text); }  catch (e) { log.trotz(e, 'evplan.boss'); }

  // Wichtig: die Meldung entfaellt nur, wenn der EVENTTIMER-Reiter
  // sichtbar ist. Vorher wurde sie unterdrueckt, sobald das
  // Tool-Fenster in IRGENDEINEM Reiter im Vordergrund war - der
  // Nutzer verpasste den Spawn, weil er kurz die Konten angeblickt
  // hat. Das ist der Normalfall.
  let sichtbar = false;
  try {
    sichtbar = typeof ctx.eventsTabVisible === 'function' ? ctx.eventsTabVisible() : false;
  } catch (e) { sichtbar = false; }
  // Wichtig: Discord bekommt die Meldung auch dann, wenn sie am
  // Bildschirm unterdrueckt wird. Der Nutzer sitzt vielleicht gar
  // nicht am Rechner - der Kanal ist dann der einzige Weg.
  if (sichtbar) {
    try { if (typeof ctx.discord === 'function') ctx.discord(titel + ': ' + text); } catch (e) { /* egal */ }
    return;
  }

  let ton = true;
  try { ton = typeof ctx.notifySound === 'function' ? ctx.notifySound() : (ctx.notifySound !== false); } catch (e) { ton = true; }

  try {
    if (!Notification.isSupported()) return;
    const n = new Notification({
      title: titel,
      body: text,
      // Wichtig: ohne Ton wird die Meldung praktisch nie bemerkt -
      // der Nutzer spielt GW2 und sieht sie nicht.
      silent: !ton,
      icon: path.join(__dirname, '..', 'logo.png'),
    });
    n.on('click', () => { eventFensterUndZeige(ctx); });
    n.show();
  }  catch (e) { log.trotz(e, 'evplan.waechter'); }
}

// Den Wächter starten.
//
// "ctx" liefert: loadConfig, saveConfig, logToRenderer, getWindow,
// sprache, notifySound.
function startWächter(ctx) {
  stopWächter();
  _wächterCtx = ctx;
  // Wichtig: die bekannten Schluessel merken. Ohne sie kann der
  // Plan nicht geprueft werden (siehe holePlan).
  merkeBekannteSchluessel();
  _wächterTimer = setInterval(() => {
    // Wichtig: keine ueberlappenden Laeufe. pruefeSpawns ist
    // async - dauert ein Lauf laenger als 30 Sekunden (Netzwerk
    // mit 20 Sekunden Timeout), laeuft der naechste parallel. Beide
    // teilen sich den Plan-Cache und koennen doppelt melden.
    if (_wächterLaeuft) return;
    _wächterLaeuft = true;
    try { pruefeSpawns(_wächterCtx); } catch (e) { /* der Wächter darf nie den App-Crashen */ }
    finally { _wächterLaeuft = false; }
  }, 30 * 1000);
  if (_wächterTimer.unref) _wächterTimer.unref();
  return _wächterTimer;
}

function stopWächter() {
  if (_wächterTimer) { clearInterval(_wächterTimer); _wächterTimer = null; }
  _wächterCtx = null;
}

module.exports = { holePlan, holeJson, weltBosse, pruefeSpawns, startWächter, stopWächter, EV_PLAN_MAX_AGE, sendeEventZeige, eventFensterUndZeige };
