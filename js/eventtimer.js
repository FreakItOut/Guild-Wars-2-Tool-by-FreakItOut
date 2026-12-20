
function zeichneResets() {
  const ziel = document.getElementById('evResets');
  if (!ziel) return;
  const zeilen = [
    [t('ev.resetDaily'), t('ev.resetDailyHint'), naechsterTagesReset()],
    [t('ev.resetWeekly'), t('ev.resetWeeklyHint'), naechsterWoechentlicherReset()],
  ];
  const html = zeilen.map(([was, warum, wann]) =>
    `<div class="ev-row">
       <div class="ev-main">${esc(was)}<span class="ev-sub">${esc(warum)}</span></div>
       <div class="ev-zeit"><span class="ev-count">${dauerBis(wann)}</span>
         <span class="ev-when">${esc(zeitAnzeige(wann))}</span></div>
     </div>`).join('');
  // Wichtig: nur neu schreiben, wenn sich etwas geaendert hat. Das
  // hier laeuft jede Sekunde - ein innerHTML-Neubau wuerde jedes Mal
  // den ganzen Block zerstoeren und neu aufbauen (und den Text nicht
  // markierbar machen).
  if (ziel.dataset.html === html) return;
  ziel.dataset.html = html;
  ziel.innerHTML = html;
}






// ============================================================
// Weltweite Events mit Zeitplan (deutsch)
// ============================================================
// Die Stammdaten stehen in ev-daten.js: deutsche Namen und Zonen stammen aus
// dem deutschsprachigen GW2-Wiki, die Zonennamen aus der offiziellen
// Karten-API. Hier steht nur noch der Zeitplan.
//
// Ein Ereignis spawnt, wenn
//     (Minuten seit Mitternacht UTC - offset) mod cycle == 0
// Alle Zyklen sind Vielfache von 60, dadurch passt Mitternacht UTC als
// Anker. Gegenprobe mit dem Wiki: der Zerschmetterer wird dort um 12:00
// Ortszeit angezeigt, das Modell ergibt (600 - 60) mod 180 == 0 fuer
// 10:00 UTC, also ebenfalls 12:00 in Mitteleuropaischer Zeit.

// Zusammenführen: eingebetteter Zeitplan, überschrieben durch den Abruf
// aus dem Hauptprozess.
let _evPlan = {};
let _evQuelle = '';

// Der uebernommene Plan wird gecacht. uebernimmPlan() lief bisher jede
// Sekunde und kopierte dabei alle 73 Ereignisse - das war bei jedem
// Ticken der Eventliste Verschwendung.
let _planCache = null;

// Gibt den Plan mit den Zeiten aus dem GuildJen-Endpunkt zurueck. Der
// Plan wird zwischengespeichert - das Neu-Aufbauen kostet sonst jede
// Sekunde 70 Objektkopien.
function uebernimmPlan(plan) {
  if (_planCache) return _planCache;

  // Wichtig: die eigenen Ereignisse kommen mit dazu. Vorher gab es
  // fuer alles Eigene (Serverwartung, Gilden-Raid, Turnier) keinen
  // Platz im Tool.
  const eigene = (config && Array.isArray(config.ownEvents)) ? config.ownEvents : [];
  const eigenListe = eigene.map((ev, i) => ({
    de: String(ev.name || ev.de || 'Eigenes Ereignis'),
    en: String(ev.name || ev.en || ev.de || 'Custom event'),
    zone: String(ev.zone || ''),
    zoneEn: String(ev.zone || ''),
    wp: '',
    typ: 'Eigenes Ereignis',
    exp: 'Eigen',
    cycle: null,
    offset: null,
    dauer: Number(ev.dauer) || 0,
    key: 'eigen:' + i,
    // Der Zeitpunkt wird direkt berechnet (einmalig, taeglich,
    // woechentlich).
    eigenerZeitpunkt: ev.zeitpunkt || '',
    eigeneWiederholung: String(ev.wiederholung || 'einmalig'),
  }));
  // Der Zeitplan der eigenen Ereignisse: eine Uhrzeit am Tag.
  //
  // Wichtig: die Uhrzeit wird auf den Tageszyklus umgerechnet
  // (1440 Minuten, Anker Mitternacht) - so passt sie zum Rechenmodell
  // der uebrigen Ereignisse.
  for (const e of eigenListe) {
    const teile = String(e.eigenerZeitpunkt || '').split(':');
    const std = Number(teile[0]);
    const min = Number(teile[1]);
    if (!isFinite(std) || !isFinite(min)) continue;
    e.offset = std * 60 + min;
    e.cycle = 1440;
  }
  const daten = EV_DATEN.map(e => {
    const p = plan ? plan[e.key] : null;
    return {
      ...e,
      cycle: p && p.cycle ? p.cycle : e.cycle,
      offset: p && p.offset !== null && p.offset !== undefined ? p.offset : e.offset,
      // Wichtig: die Sonderfaelle (feste Spawn-Minuten). Ohne sie
      // hatten Tequatl, Karka Queen, Triple Trouble und Jade Maw
      // keinen Zeitplan - sie standen dauerhaft auf "kein fester
      // Zeitplan" und wurden nie gemeldet.
      custom: (p && p.custom && p.custom.length) ? p.custom : e.custom,
      dauer: p && p.dauer ? p.dauer : e.dauer,
    };
  });
  // Und die eigenen Ereignisse kommen dazu.
  const alle = daten.concat(eigenListe);
  _planCache = alle;
  return alle;
}

// Cache leeren, wenn sich der Plan geaendert hat.
function invalidatePlanCache() {
  _planCache = null;
}

// ============================================================
// Namen, Zonen und Arten in der gewaehlten Sprache
// ============================================================
// Die Stammdaten (ev-daten.js) tragen die deutschen UND die
// englischen Namen und Zonen. Die Art des Ereignisses steht dort
// nur auf Deutsch - deshalb die Zuordnung hier.
//
// Wichtig: diese Funktionen sind bei einer Aufraeumaktion verloren
// gegangen. Dadurch war der ganze Event-Timer tot ("evZone is not
// defined") - und ueber den Fehlerpfad auch der Start der App
// ("config ist null"), weil die Uebersetzungsfunktion den Fehler
// geworfen hat.

const TYP_EN = {
  'Welt-Boss': 'World boss',
  'Meta-Event': 'Meta-event',
  'Fraktalüberfall': 'Fractal incursion',
  'Öffentliche Instanz': 'Public instance',
  'Invasion': 'Invasion',
  'Abenteuer': 'Adventure',
  'Konvergenz': 'Convergence',
};

// Laeuft die Oberflaeche in Englisch?
function spracheIstEn() {
  const l = (typeof currentLang !== 'undefined' && currentLang) ? currentLang : 'de';
  return String(l).toLowerCase().indexOf('en') === 0;
}

// Das Gebiet fuer Datums- und Zeitangaben.
function gebiet() {
  return spracheIstEn() ? 'en-GB' : 'de-DE';
}

// Die Art des Ereignisses in der aktuellen Sprache.
function evTyp(e) {
  const typ = e && e.typ ? String(e.typ) : '';
  if (!typ) return '';
  if (!spracheIstEn()) return typ;
  return TYP_EN[typ] || typ;
}

// Der Name des Ereignisses in der aktuellen Sprache.
function evName(e) {
  if (!e) return '';
  return spracheIstEn() ? (e.en || e.de || '') : (e.de || e.en || '');
}

// Die Zone des Ereignisses in der aktuellen Sprache.
function evZone(e) {
  if (!e) return '';
  return spracheIstEn() ? (e.zoneEn || e.zone || '') : (e.zone || e.zoneEn || '');
}

// Wie lange es noch dauert, bis zu einem Zeitpunkt.
function dauerBis(wann) {
  if (!wann) return '';
  const d = (wann instanceof Date) ? wann : new Date(wann);
  if (isNaN(d.getTime())) return '';
  let min = Math.max(0, Math.round((d.getTime() - Date.now()) / 60000));
  const std = Math.floor(min / 60);
  min = min % 60;
  if (std > 0) return t('acc.hoursMinutes').replace('{h}', std).replace('{m}', min);
  return t('acc.minutesOnly').replace('{m}', min);
}

// Die Uhrzeit - bei einem anderen Tag mit dem Abstand dazu.
function zeitAnzeige(wann) {
  if (!wann) return '';
  const d = (wann instanceof Date) ? wann : new Date(wann);
  if (isNaN(d.getTime())) return '';
  const uhr = d.toLocaleTimeString(gebiet(), { hour: '2-digit', minute: '2-digit' });
  const heute = new Date(); heute.setHours(0, 0, 0, 0);
  const ziel = new Date(d.getTime()); ziel.setHours(0, 0, 0, 0);
  const tage = Math.round((ziel.getTime() - heute.getTime()) / 86400000);
  if (tage === 0) return uhr;
  return uhr + ' ' + (tage > 0 ? '+' : '') + tage;
}

// ---------------------------------------------------------------- Filter

// Vorwarnzeit je Ereignis (config.eventLeads[eventKey], 0 = aus).
const EV_LEAD_MINUTEN = [0, 5, 10, 15, 30];
const EV_LEAD_TEXTE = {
  0: 'ev.leadOff',
  5: 'ev.lead5',
  10: 'ev.lead10',
  15: 'ev.lead15',
  30: 'ev.lead30',
};
function eventLead(key) {
  const leads = (config && config.eventLeads && typeof config.eventLeads === 'object') ? config.eventLeads : {};
  const wert = Number(leads[String(key || '')]);
  return EV_LEAD_MINUTEN.includes(wert) ? wert : 0;
}
async function speichereEventLead(key, minuten) {
  const k = String(key || '');
  if (!k) return;
  const wert = EV_LEAD_MINUTEN.includes(Number(minuten)) ? Number(minuten) : 0;
  const alt = (config && config.eventLeads && typeof config.eventLeads === 'object')
    ? Object.assign({}, config.eventLeads) : {};
  alt[k] = wert;
  try {
    const neu = await window.api.setConfig({ eventLeads: alt });
    config = Object.assign({}, (config || {}), neu || {}, { eventLeads: alt });
  } catch (e) { logError('eventtimer.filter', e); }
}

function evFilterwerte() {
  const daten = uebernimmPlan(_evPlan);
  const suche = (document.getElementById('evSuche') || {}).value || '';
  const typ = (document.getElementById('evTyp') || {}).value || '';
  const exp = (document.getElementById('evExp') || {}).value || '';
  const gruppe = (document.getElementById('evGruppe') || {}).value || 'all';
  const nurLaufend = (document.getElementById('evNurLaufend') || {}).checked;

  const s = suche.trim().toLowerCase();
  return daten.filter(e => {
    if (typ && e.typ !== typ) return false;
    if (exp && e.exp !== exp) return false;
    if (gruppe === 'fav' && !istEvFavorit(e.key)) return false;
    if (gruppe === 'own' && !String(e.key || '').startsWith('eigen:')) return false;
    if (nurLaufend && !laeuftGerade(e)) return false;
    if (s && !(`${e.de} ${e.zone} ${e.en || ''} ${e.zoneEn || ''}`.toLowerCase().includes(s))) return false;
    return true;
  });
}

// ---------------------------------------------------------------- Anzeige

// Favorisierte Events. Der Schluessel steht im Plan (z.B. "wb:teq").
function evFavoriten() {
  return (config && Array.isArray(config.eventFavorites)) ? config.eventFavorites : [];
}
function istEvFavorit(key) {
  return evFavoriten().includes(String(key || ''));
}
async function toggleEvFavorit(key) {
  const k = String(key || '');
  if (!k) return;
  const liste = evFavoriten().slice();
  const i = liste.indexOf(k);
  if (i >= 0) liste.splice(i, 1); else liste.push(k);
  try {
    config = await window.api.setConfig({ eventFavorites: liste.slice(0, 100) });
    zeichneEventliste();
  } catch (e) { logError('eventtimer.plan', e); }
}

// Neue Favoriten-Reihenfolge speichern (Array-Reihenfolge = Anzeige).
async function speichereEvFavoritenReihenfolge(liste) {
  const neu = Array.isArray(liste) ? liste.map(String).slice(0, 100) : [];
  try {
    if (typeof window === 'undefined' || !window.api || typeof window.api.setConfig !== 'function') return false;
    const gespeichert = await window.api.setConfig({ eventFavorites: neu });
    config = Object.assign({}, (typeof config !== 'undefined' && config) ? config : {}, gespeichert || {}, {
      eventFavorites: neu,
    });
    zeichneEventliste();
    return true;
  } catch (e) {
    // Fehler bleiben still: die Liste zeigt die bisherige Reihenfolge.
    logError('eventtimer.plan', e);
    return false;
  }
}

async function verschiebeEvFavorit(key, delta) {
  const k = String(key || '');
  if (!k) return false;
  const liste = evFavoriten().map(String);
  const neu = (typeof favoritenVerschieben === 'function')
    ? favoritenVerschieben(liste, k, delta)
    : liste;
  if (neu.length === liste.length && neu.every((v, i) => v === liste[i])) return false;
  return speichereEvFavoritenReihenfolge(neu);
}

async function verschiebeEvFavoritAuf(quellKey, zielKey) {
  const quelle = String(quellKey || '');
  const ziel = String(zielKey || '');
  if (!quelle || !ziel || quelle === ziel) return false;
  const liste = evFavoriten().map(String);
  const neu = (typeof favoritenAnPositionSetzen === 'function')
    ? favoritenAnPositionSetzen(liste, quelle, ziel)
    : liste;
  if (neu.length === liste.length && neu.every((v, i) => v === liste[i])) return false;
  return speichereEvFavoritenReihenfolge(neu);
}

// ICS-Export: die naechsten Termine als Kalenderdatei.
//
// Bewusst nur der jeweils naechste Termin je Event - der Plan wiederholt
// sich woechentlich, und ein Kalender mit hunderten Eintraegen waere
// unbrauchbar. Der Import in Outlook/Google/Thunderbird funktioniert.
function icsDatum(d) {
  return new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}
function icsTextWert(s) {
  return String(s || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}
async function exportiereIcs() {
  const info = document.getElementById('evIcsInfo');
  try {
    const liste = evFilterwerte()
      .map(e => ({ e, start: naechsterSpawn(e) }))
      .filter(x => x.start instanceof Date && !isNaN(x.start.getTime()))
      .sort((a, b) => a.start - b.start);
    if (!liste.length) {
      if (info) info.textContent = t('ev.icsEmpty');
      return;
    }
    const zeilen = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//FreakItOut//Guild Wars 2 Tool by FreakItOut//DE',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
    ];
    for (const { e, start } of liste) {
      const dauer = Math.max(5, Number(e.dauer) || 30);
      const ende = new Date(start.getTime() + dauer * 60000);
      zeilen.push('BEGIN:VEVENT');
      zeilen.push('UID:' + icsTextWert(e.key) + '-' + start.getTime() + '@freakitout.gw2');
      zeilen.push('DTSTAMP:' + icsDatum(new Date()));
      zeilen.push('DTSTART:' + icsDatum(start));
      zeilen.push('DTEND:' + icsDatum(ende));
      zeilen.push('SUMMARY:' + icsTextWert(evName(e)));
      zeilen.push('LOCATION:' + icsTextWert(evZone(e)));
      zeilen.push('DESCRIPTION:' + icsTextWert(t('ev.icsDescription')));
      zeilen.push('END:VEVENT');
    }
    zeilen.push('END:VCALENDAR');
    const text = zeilen.join('\r\n') + '\r\n';
    const r = await window.api.saveText(text, 'gw2-events.ics');
    if (r && r.ok) {
      if (info) info.textContent = t('ev.icsSaved').replace('{path}', r.pfad || '');
      appendLog(t('ev.icsSaved').replace('{path}', r.pfad || ''));
    } else if (info && !(r && r.abgebrochen)) {
      info.textContent = t('ev.icsFailed').replace('{error}', (r && r.fehler) || '?');
    }
  } catch (e) {
    logError('eventtimer.plan', e);
    if (info) info.textContent = t('ev.icsFailed').replace('{error}', e.message);
  }
}

function zeichneEventliste() {
  const ziel = document.getElementById('evListe');
  if (!ziel) return;

  // Wichtig: Scrollposition und Fokus behalten.
  //
  // Vorher sprang die Liste bei jedem Neuaufbau nach oben und der
  // Fokus auf dem Kopier-Knopf ging verloren - der Knopf war nach dem
  // Aktualisieren nicht mehr bedienbar, ohne ihn wieder zu suchen.
  const scrollTop = ziel.scrollTop;
  const aktives = document.activeElement;
  const fokusKey = (aktives && ziel.contains(aktives) && aktives.dataset)
    ? (aktives.dataset.wp || aktives.dataset.key
      || (aktives.dataset.evFavHoch ? 'hoch:' + aktives.dataset.evFavHoch : '')
      || (aktives.dataset.evFavRunter ? 'runter:' + aktives.dataset.evFavRunter : '')
      || (aktives.dataset.evLead ? 'lead:' + aktives.dataset.evLead : '') || '') : '';
  const gruppe = (document.getElementById('evGruppe') || {}).value || 'all';

  // Im Filter "Favoriten" gilt die gespeicherte Reihenfolge. In "Alle"
  // und "Eigene" bleibt die normale Sortierung (laufend, Favorit, Zeit).
  const gefiltert = evFilterwerte();
  let liste;
  if (gruppe === 'fav' && typeof favoritenReihenfolgeSortieren === 'function') {
    liste = favoritenReihenfolgeSortieren(gefiltert, evFavoriten());
  } else {
    liste = gefiltert.sort((a, b) => {
      const la = laeuftGerade(a) ? 0 : 1, lb = laeuftGerade(b) ? 0 : 1;
      if (la !== lb) return la - lb;
      const fa = istEvFavorit(a.key) ? 0 : 1, fb = istEvFavorit(b.key) ? 0 : 1;
      if (fa !== fb) return fa - fb;
      const sa = naechsterSpawn(a), sb = naechsterSpawn(b);
      if (sa && sb) return sa - sb;
      if (sa) return -1;
      if (sb) return 1;
      return `${evZone(a)}${evName(a)}`.localeCompare(`${evZone(b)}${evName(b)}`, spracheIstEn() ? 'en' : 'de');
    });
  }

  if (!liste.length) {
    ziel.innerHTML = '<div class="muted small">' + t('ev.noMatch') + '</div>';
    return;
  }

  // Wichtig: die gemerkten Zaehler-Elemente werden verworfen. Die
  // Zeilen sind gleich neu gebaut - die alten Eintraege waeren
  // abgerissene DOM-Knoten, und die Map wuerde ueber die Sitzung
  // immer weiter wachsen.
  _evCountElems.clear();

  const favoritenReihe = evFavoriten().map(String);
  ziel.innerHTML = liste.map(e => {
    const s = naechsterSpawn(e);
    const aktiv = laeuftGerade(e);
    const istFav = istEvFavorit(e.key);
    const favIndex = favoritenReihe.indexOf(String(e.key));
    // Wichtig: bei einem laufenden Event ist "s" der NAECHSTE Spawn -
    // nicht das Ende des laufenden. Vorher stand dort "laeuft gerade
    // . endet <naechster Spawn>": die Uhrzeit war falsch, und der
    // Zaehler zeigte die Zeit bis zum naechsten Spawn statt der
    // Restlaufzeit.
    const beginn = aktiv ? aktuellerSpawnBeginn(e) : null;
    const ende = (aktiv && beginn && e.dauer)
      ? new Date(beginn.getTime() + e.dauer * 60000) : null;
    const kurz = e.dauer ? ' · ' + e.dauer + ' ' + t('acc.minutes') : '';
    const lead = eventLead(e.key);
    const leadOptionen = EV_LEAD_MINUTEN.map(m =>
      `<option value="${m}"${lead === m ? ' selected' : ''}>${esc(t(EV_LEAD_TEXTE[m] || 'ev.leadOff'))}</option>`).join('');
    const favoritSteuerung = istFav
      ? `<div class="ev-fav-order">
          <button type="button" class="btn btn-sm ev-fav-move" data-ev-fav-hoch="${esc(e.key)}"
            aria-label="${esc(t('ev.favMoveUp'))}" title="${esc(t('ev.favMoveUp'))}"${favIndex <= 0 ? ' disabled' : ''}>↑</button>
          <button type="button" class="btn btn-sm ev-fav-move" data-ev-fav-runter="${esc(e.key)}"
            aria-label="${esc(t('ev.favMoveDown'))}" title="${esc(t('ev.favMoveDown'))}"${favIndex < 0 || favIndex >= favoritenReihe.length - 1 ? ' disabled' : ''}>↓</button>
        </div>`
      : '';
    return `<div class="ev-eintrag ${aktiv ? 'ev-eintrag-aktiv' : ''}" data-key="${esc(e.key)}"${istFav ? ' draggable="true" data-ev-draggable="1"' : ''}>
      <div class="ev-e-staat">${istFav ? `<span class="ev-fav-griff" title="${esc(t('ev.favDragTitle'))}" aria-hidden="true">⋮⋮</span>` : ''}<button type="button" class="ev-e-fav" data-fav="${esc(e.key)}"
          title="${esc(istFav ? t('ev.favRemove') : t('ev.favAdd'))}"
          aria-label="${esc(istFav ? t('ev.favRemove') : t('ev.favAdd'))}">${istFav ? '★' : '☆'}</button>
        <span class="ev-e-typ">${esc(evTyp(e))}</span>
        ${e.exp !== '—' ? `<span class="ev-e-exp">${esc(e.exp)}</span>` : ''}${favoritSteuerung}</div>
      <div class="ev-e-haupt">
        <div class="ev-e-name">${esc(evName(e))}</div>
        <div class="ev-e-zone">${esc(evZone(e))}${kurz}</div>
        <select class="ev-lead-select" data-ev-lead="${esc(e.key)}"
          aria-label="${esc(t('ev.leadLabel'))}" title="${esc(t('ev.leadLabel'))}">${leadOptionen}</select>
      </div>
      <div class="ev-e-wp">
        ${e.wp ? `<button type="button" class="btn btn-sm ev-e-kopieren"
            data-wp="${esc(e.wp)}" title="${esc(t('ev.copyWaypoint'))}">⧉ ${esc(e.wp)}</button>` : ''}
      </div>
      <div class="ev-e-zeit">
        ${(aktiv && ende)
          ? `<span class="ev-e-count ev-e-count-aktiv">${dauerBis(ende)}</span>
             <span class="ev-e-wann">${esc(t('ev.endsAt'))}
               ${esc(ende.toLocaleTimeString(gebiet(), { hour: '2-digit', minute: '2-digit' }))}</span>`
          : s
            ? `<span class="ev-e-count">${dauerBis(s)}</span>
               <span class="ev-e-wann">${esc(t('ev.startsAt'))}
                 ${esc(new Date(s).toLocaleTimeString(gebiet(), { hour: '2-digit', minute: '2-digit' }))}</span>`
            : '<span class="ev-e-unbekannt">' + esc(t('ev.noSchedule')) + '</span>'}
      </div>
    </div>`;
  }).join('');

  // Und jetzt die Scrollposition und den Fokus wiederherstellen.
  ziel.scrollTop = scrollTop;
  if (fokusKey) {
    const roh = String(fokusKey);
    const sel = roh.startsWith('lead:')
      ? '[data-ev-lead="' + roh.slice(5).replace(/"/g, '\\"') + '"]'
      : roh.startsWith('hoch:')
        ? '[data-ev-fav-hoch="' + roh.slice(5).replace(/"/g, '\\"') + '"]'
        : roh.startsWith('runter:')
          ? '[data-ev-fav-runter="' + roh.slice(7).replace(/"/g, '\\"') + '"]'
          : '[data-wp="' + roh.replace(/"/g, '\\"') + '"]';
    const el = ziel.querySelector(sel);
    if (el && el.focus) { try { el.focus(); } catch (e) { /* egal */ } }
  }
  // Das kleine Fenster mitversorgen.
  try { sendeMiniListe(liste); } catch (e) { logError('eventtimer.zeichnen', e); }
}

// Die naechsten Termine an das Mini-Fenster schicken.
function sendeMiniListe(liste) {
  if (typeof window === 'undefined' || !window.api || typeof window.api.miniUpdate !== 'function') return;
  const out = (Array.isArray(liste) ? liste : []).slice(0, 10).map(e => {
    const s = naechsterSpawn(e);
    const aktiv = laeuftGerade(e);
    let zeit = t('ev.noSchedule');
    let minuten = null;
    if (aktiv) zeit = t('ev.endsAt');
    else if (s) {
      zeit = dauerBis(s);
      minuten = Math.max(0, Math.round((new Date(s).getTime() - Date.now()) / 60000));
    }
    return { name: evName(e), zone: evZone(e), aktiv, zeit, minuten };
  });
  window.api.miniUpdate(out);
}

// Jede Sekunde nur die Countdowns nachziehen. Die Liste wird nicht neu
// aufgebaut - sonst wuerde der Knopf zum Kopieren seinen Fokus verlieren.
//
// Wichtig: wenn sich der Zustand "laeuft gerade" aendert, wird die
// Liste doch neu gebaut. Vorher blieb der Text stehen ("beginnt
// 21:00", obwohl das Event laeuft), die Zeile war nicht hervorgehoben
// und nicht nach oben sortiert - und der Filter "Nur laufende" wirkte
// erst beim naechsten Planabruf.
function tickEventliste() {
  const ziel = document.getElementById('evListe');
  if (!ziel) return;
  const daten = uebernimmPlan(_evPlan);
  const nachKey = new Map(daten.map(e => [e.key, e]));
  // Wichtig: hat sich etwas getan? Dann wird neu gebaut.
  const zustand = daten.map(e => (laeuftGerade(e) ? '1' : '0')).join('');
  if (zustand !== _evZustand) {
    _evZustand = zustand;
    zeichneEventliste();
    return;
  }
  // Wichtig: die Zaehler-Elemente werden gemerkt. Vorher wurde pro
  // Zeile einmal querySelector gerufen - bei 69 Zeilen sind das 69
  // DOM-Abfragen pro Sekunde, obwohl sich die Elemente nicht
  // geaendert haben.
  const zeilen = ziel.querySelectorAll('[data-key]');
  for (const el of zeilen) {
    const ev = nachKey.get(el.dataset.key);
    if (!ev) continue;
    let zaehler = _evCountElems.get(el);
    if (!zaehler || !zaehler.isConnected) {
      zaehler = el.querySelector('.ev-e-count');
      if (!zaehler) continue;
      _evCountElems.set(el, zaehler);
    }
    // Wichtig: bei einem laufenden Event zaehlt die Restlaufzeit, nicht
    // die Zeit bis zum naechsten Spawn.
    const aktiv = laeuftGerade(ev);
    let s = naechsterSpawn(ev);
    if (aktiv) {
      const beginn = aktuellerSpawnBeginn(ev);
      if (beginn && ev.dauer) s = new Date(beginn.getTime() + ev.dauer * 60000);
    }
    if (!s) continue;
    const text = dauerBis(s);
    // Nur schreiben, wenn sich der Text geaendert hat - das spart
    // Layout-Arbeit im Renderer.
    if (zaehler.textContent !== text) zaehler.textContent = text;
  }
}

// Die gemerkten Zaehler-Elemente der Eventliste.
const _evCountElems = new Map();

// Der Zustand der Liste (welche Ereignisse laufen gerade).
//
// Wichtig: damit wird erkannt, wenn sich der Zustand aendert. Dann
// muss die Liste neu gebaut werden - sonst steht dort weiterhin
// "beginnt 21:00", obwohl das Event laeuft.
let _evZustand = '';



function fuelleEvFilter() {
  const daten = uebernimmPlan(_evPlan);
  const typSel = document.getElementById('evTyp');
  const expSel = document.getElementById('evExp');
  // Am Merkmal erkennen, nicht an der Zahl der Optionen: die Auswahlliste
  // hat schon vorher ihre leere Startoption.
  if (typSel && !typSel.dataset.aufgefuellt) {
    const typs = [...new Set(daten.map(d => d.typ))].sort((a, b) => a.localeCompare(b, 'de'));
    // Die Auswahl merken. Wird die Liste neu gefuellt (zum Beispiel
    // bei einem Sprachwechsel), setzt innerHTML den Wert auf den
    // ersten Eintrag - der Filter waere dann zurueckgesprungen.
    const gewaehlt = typSel.value;
    // Der Wert bleibt der deutsche Typ (so wird gefiltert), angezeigt
    // wird aber der uebersetzte Name. Sonst steht in der englischen
    // Oberflaeche "Welt-Boss" in der Liste, waehrend die Eintraege
    // "World boss" heissen.
    typSel.innerHTML = '<option value="">' + esc(t('ev.type')) + '</option>' +
      typs.map(typ => `<option value="${esc(typ)}">${esc(evTyp({ typ: typ }))}</option>`).join('');
    typSel.dataset.aufgefuellt = '1';
    if (gewaehlt) typSel.value = gewaehlt;
  }
  if (expSel && !expSel.dataset.aufgefuellt) {
    const exps = [...new Set(daten.map(d => d.exp))].sort(sortiereErweiterungen);
    expSel.innerHTML = '<option value="">' + esc(t('ev.expansion')) + '</option>' +
      exps.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
    expSel.dataset.aufgefuellt = '1';
  }
}

// Die Erinnerung fuer die eigenen Ereignisse.
//
// Wichtig: die Welt-Boss-Warnung gilt nur fuer die Spawns der
// Spiel-Events. Fuer eigene Termine (Gilden-Raid, Turnier,
// Serverwartung) gab es keine Erinnerung - der Termin stand nur
// als Text in der Liste.
const _erinnert = new Set();
let _erinnerTimer = null;

function pruefeEigeneErinnerungen() {
  try {
    if (!config || !Array.isArray(config.ownEvents)) return;
    const jetzt = new Date();
    const minute = jetzt.getHours() * 60 + jetzt.getMinutes();
    const heute = heuteLokal();
    for (const ev of config.ownEvents) {
      const teile = String(ev.zeitpunkt || '').split(':');
      const std = Number(teile[0]);
      const min = Number(teile[1]);
      if (!isFinite(std) || !isFinite(min)) continue;
      const differenz = (std * 60 + min) - minute;
      // Wichtig: nur kurz vorher. Und nicht zu spaet.
      if (differenz < 0 || differenz > 5) continue;
      const einmalig = String(ev.wiederholung || '') === 'einmalig';
      const schluessel = (einmalig ? '' : heute + '|') + String(ev.name || '') + '|' + String(ev.zeitpunkt || '');
      if (_erinnert.has(schluessel)) continue;
      _erinnert.add(schluessel);
      try {
        window.api.notify(t('ev.ownRemindTitle'), t('ev.ownRemindText')
          .replace('{name}', String(ev.name || ''))
          .replace('{zeit}', String(ev.zeitpunkt || '')));
      } catch (e) { logError('eventtimer.plan', e); }
      appendLog(t('ev.ownReminded').replace('{name}', String(ev.name || '')));
    }
  } catch (e) { logError('eventtimer.plan', e); }
}

// Den Wecker starten (alle 30 Sekunden).
//
// Wichtig: Der Wecker laeuft nur, wenn das Fenster sichtbar ist. Eine
// Erinnerung, die waehrenddessen faellig wird, geht nicht verloren -
// beim Zurueckkommen wird sofort geprueft.
function starteEigeneErinnerungen() {
  if (_erinnerTimer) return;
  pruefeEigeneErinnerungen();
  _erinnerTimer = setInterval(() => {
    try {
      if (typeof document !== 'undefined' && document.hidden) return;
      pruefeEigeneErinnerungen();
    } catch (e) { logError('eventtimer.plan', e); }
  }, 30000);
}

// Ein eigenes Ereignis anlegen.
//
// Wichtig: fuer alles Eigene (Serverwartung, Gilden-Raid, Turnier)
// gab es vorher keinen Platz im Tool.
if (typeof window !== 'undefined' && window.api && window.api.onMiniAnfrage) {
  window.api.onMiniAnfrage(() => {
    try { zeichneEventliste(); } catch (e) { logError('eventtimer.zeichnen', e); }
  });
}

// Klick auf eine Event-/Weltboss-Benachrichtigung: ins Hauptfenster
// holen, offene Dialoge schliessen, Event-Reiter aktivieren und die
// Eventliste fokussieren. Defensiv, falls einzelne Elemente fehlen.
function eventReiterAktivieren() {
  try {
    const modale = document.querySelectorAll('.modal');
    modale.forEach(m => {
      if (m.classList && m.classList.contains('hidden')) return;
      if (typeof modalSchliessen === 'function') {
        try { modalSchliessen(m); } catch (e) { logError('eventtimer.zeichnen', e); }
      }
    });
  } catch (e) { logError('eventtimer.zeichnen', e); }
  try {
    const knopf = document.querySelector('.tab-btn[data-view="events"]');
    if (knopf && typeof knopf.click === 'function') {
      knopf.click();
    } else {
      document.querySelectorAll('.tab-btn').forEach(b => {
        const aktiv = b.dataset && b.dataset.view === 'events';
        if (b.classList) b.classList.toggle('active', aktiv);
        if (aktiv) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
      });
      document.querySelectorAll('.view[data-view]').forEach(s => {
        if (s.classList) s.classList.toggle('hidden', !s.dataset || s.dataset.view !== 'events');
      });
    }
  } catch (e) { logError('eventtimer.zeichnen', e); }
  try {
    const liste = document.getElementById('evListe');
    if (liste) {
      if (!liste.hasAttribute('tabindex')) liste.setAttribute('tabindex', '-1');
      if (typeof liste.focus === 'function') liste.focus();
    }
  } catch (e) { logError('eventtimer.zeichnen', e); }
}

if (typeof window !== 'undefined' && window.api && typeof window.api.onEventZeige === 'function') {
  try {
    window.api.onEventZeige(() => {
      try { eventReiterAktivieren(); } catch (e) { logError('eventtimer.zeichnen', e); }
    });
  } catch (e) { logError('eventtimer.zeichnen', e); }
}

const btnAddOwnEvent = document.getElementById('btnAddOwnEvent');
if (btnAddOwnEvent) {
  const evListeEl = document.getElementById('evListe');
  if (evListeEl && !evListeEl.dataset.favGebunden) {
    evListeEl.dataset.favGebunden = '1';
    evListeEl.addEventListener('click', (e) => {
      const knopf = e.target.closest('[data-fav]');
      if (!knopf) return;
      toggleEvFavorit(knopf.dataset.fav);
    });
  }
  const btnEvIcs = document.getElementById('btnEvIcs');
  if (btnEvIcs && !btnEvIcs.dataset.gebunden) {
    btnEvIcs.dataset.gebunden = '1';
    btnEvIcs.addEventListener('click', exportiereIcs);
  }
  const btnEvMini = document.getElementById('btnEvMini');
  if (btnEvMini && !btnEvMini.dataset.gebunden) {
    btnEvMini.dataset.gebunden = '1';
    btnEvMini.addEventListener('click', () => {
      try { window.api.miniOeffnen(); } catch (e) { logError('eventtimer.zeichnen', e); }
    });
  }
  btnAddOwnEvent.addEventListener('click', async () => {
    const info = document.getElementById('evOwnInfo');
    const name = ((document.getElementById('evOwnName') || {}).value || '').trim();
    const zeit = ((document.getElementById('evOwnTime') || {}).value || '').trim();
    const zone = ((document.getElementById('evOwnZone') || {}).value || '').trim();
    if (!name || !/^\d{1,2}:\d{2}$/.test(zeit)) {
      if (info) info.textContent = t('set.ownEventMissing');
      return;
    }
    try {
      const cfg = (config || {});
      const liste = Array.isArray(cfg.ownEvents) ? cfg.ownEvents.slice() : [];
      liste.push({ name: name, zeitpunkt: zeit, zone: zone, wiederholung: 'taeglich' });
      config = await window.api.setConfig({ ownEvents: liste });
      if (info) info.textContent = t('set.ownEventAdded').replace('{name}', name);
      appendLog(t('set.ownEventAdded').replace('{name}', name));
      invalidatePlanCache();
      fuelleEvFilter();
      zeichneEventliste();
    } catch (e) {
      logError('eventtimer.plan', e);
      if (info) info.textContent = t('err.unknown');
    }
  });
}

// Den Zeitplan holen.
//
// "frisch" heisst: den Cache im Hauptprozess umgehen. Das wird fuer
// die periodische Aktualisierung benutzt - sonst waere der Plan bis
// zu 60 Minuten alt, und ein GW2-Update, das die Spawn-Zeiten
// verschiebt, faellt erst sehr spaet auf.
async function ladeEvPlan(frisch) {
  const q = document.getElementById('evQuelle');
  const zeige = txt => { if (q) q.textContent = txt; };
  try {
    const r = await window.api.eventPlan(!!frisch);
    if (r && r.ok) {
      _evPlan = r.plan;
      // Wichtig: der Cache wird NACH dem Setzen des neuen Plans
      // geleert. Wuerde er vorher geleert, baut ihn das Warten auf den
      // Abruf (jede Sekunde laeuft der Countdown) noch mit dem alten
      // Plan auf - der neue Plan wuerde nie uebernommen.
      invalidatePlanCache();
      // Wichtig: bei einem Fehler wird der letzte gute Plan weiter
      // benutzt - aber der Fehler wird GEMELDET. Vorher stand hier
      // immer "Aktualisiert <jetzt>", auch wenn gar nichts geholt
      // wurde - der Nutzer sah eine frische Zeitangabe mit Zeiten, die
      // seit dem Build veraltet waren.
      if (r.fehler) {
        _evQuelle = t('ev.planFailed').replace('{error}', r.fehler)
          + ' - ' + t('ev.planUpdated') + ' '
          + new Date(r.stand).toLocaleTimeString(gebiet());
      } else {
        _evQuelle = t('ev.planUpdated') + ' '
          + new Date(r.stand).toLocaleTimeString(gebiet());
      }
      zeige(_evQuelle);
    } else {
      _evQuelle = t('ev.planFailed').replace('{error}', (r && (r.error || r.fehler)) || '?');
      zeige(_evQuelle);
      appendLog(_evQuelle);
    }
  } catch (e) {
    _evQuelle = t('ev.planFailed').replace('{error}', e.message);
    zeige(_evQuelle);
    appendLog(_evQuelle);
  }
  fuelleEvFilter();
  zeichneEventliste();
}

function zeichneAlle() {
  zeichneResets();
  tickEventliste();
  aktualisiereTitel();
  // Das Mini-Fenster regelmaessig mitziehen - sonst bleibt dort
  // "in 5 Min." stehen, bis die Liste neu aufgebaut wird.
  const jetzt = Date.now();
  if (jetzt - _miniSendeZeit > 15000) {
    _miniSendeZeit = jetzt;
    try { sendeMiniListe(evFilterwerte()); } catch (e) { logError('eventtimer.zeichnen', e); }
  }
}


async function ladeEventtimer(frisch) {
  const ziel = document.getElementById('evUpdated');
  const setzen = (ok, txt) => {
    if (!ziel) return;
    ziel.textContent = txt;
    ziel.style.color = ok ? '' : '#e08a8a';
  };
  try {
    // Wichtig: "frisch" holt den Plan wirklich neu und umgeht den
    // 15-Minuten-Cache des Hauptprozesses.
    //
    // Beim Reiterwechsel wird er NICHT erzwungen - das war ein
    // HTTPS-Request bei jedem Klick auf den Eventtimer (der Wechsel
    // dauerte dadurch manchmal mehrere Sekunden). Der Aktualisieren-
    // Knopf und F5 erzwingen den Abruf weiterhin.
    await ladeEvPlan(!!frisch);
    zeichneAlle();
    // Der Text zeigt, wann der Plan wirklich geholt wurde - nicht
    // "jetzt". Vorher stand hier bei jedem Reiterwechsel "Aktualisiert
    // <jetzt>", auch wenn gar nichts geholt worden war.
    const fehler = _evQuelle && _evQuelle.indexOf(t('ev.planFailed')) === 0;
    setzen(!fehler, fehler ? _evQuelle : (t('ev.updated') + ' ' + new Date().toLocaleTimeString(gebiet())));
  } catch (e) {
    setzen(false, t('ev.planFailed').replace('{error}', e.message));
    zeichneAlle();
  }
}

// Der Event-Timer laeuft nur, wenn der Reiter sichtbar ist. Sonst laeuft
// der Timer im Hintergrund weiter und verbraucht CPU, ohne dass etwas
// sichtbar ist.
//
// Wichtig: die Timer-IDs werden hier deklariert. Fehlt die
// Deklaration, bricht der Renderer beim ersten Reiterwechsel ab
// ("_evTimerId is not defined") - und mit ihm die ganze Oberflaeche.
let _evTimerId = null;

// Der Timer laeuft nur, wenn der Reiter sichtbar IST und das Fenster
// im Vordergrund ist.
//
// Wichtig: Vorher lief der 1-Sekunden-Timer auch dann weiter, wenn
// das Fenster minimiert war. Das kostet CPU, ohne dass jemand etwas
// sieht. Mit document.hidden wird der Timer angehalten, sobald das
// Fenster im Hintergrund ist.
let _evTimerSichtbar = true;
let _miniSendeZeit = 0;

function startEventTimer() {
  // Wichtig: ohne "frisch". Der Plan kommt aus dem Cache des
  // Hauptprozesses (höchstens 15 Minuten alt) - ein Abruf bei jedem
  // Reiterwechsel wäre ein HTTPS-Request pro Klick.
  ladeEventtimer(false);
  starteEigeneErinnerungen();
  if (!_evTimerId) _evTimerId = setInterval(zeichneAlle, 1000);
  aktualisiereTitel();
}

function stopEventTimer() {
  if (_evTimerId) { clearInterval(_evTimerId); _evTimerId = null; }
}

// Den 1-Sekunden-Timer an die Sichtbarkeit anpassen.
//
// Wichtig: Der Timer wird nicht beendet, sondern nur pausiert. So
// muss er beim Zurueckkommen nicht neu aufgebaut werden - und die
// Anzeige ist sofort wieder aktuell.
function passeTimerAnSichtbarkeitAn() {
  const sichtbar = !document.hidden;
  if (sichtbar === _evTimerSichtbar) return;
  _evTimerSichtbar = sichtbar;
  if (!sichtbar) {
    // Im Hintergrund: Timer anhalten.
    if (_evTimerId) { clearInterval(_evTimerId); _evTimerId = null; }
    return;
  }
  // Wieder sichtbar: Timer sofort wieder starten und neu zeichnen.
  if (!_evTimerId) _evTimerId = setInterval(zeichneAlle, 1000);
  try { zeichneAlle(); } catch (e) { logError('eventtimer.plan', e); }
}

// Die Sichtbarkeit beobachten. Wird einmal beim Start eingerichtet.
function beobachteSichtbarkeit() {
  if (typeof document === 'undefined') return;
  if (document.__gw2SichtbarkeitBeobachtet) return;
  document.__gw2SichtbarkeitBeobachtet = true;
  try {
    document.addEventListener('visibilitychange', () => {
      passeTimerAnSichtbarkeitAn();
    });
    // Beim Start pruefen: das Fenster kann bereits im Hintergrund
    // sein (z. B. wenn die App minimiert gestartet wurde).
    _evTimerSichtbar = !document.hidden;
    if (document.hidden && _evTimerId) {
      clearInterval(_evTimerId);
      _evTimerId = null;
    }
  } catch (e) { logError('eventtimer.plan', e); }
}

// ============================================================
// Regelmaessige Aktualisierung des Zeitplans
// ============================================================
// Bisher wurde der Plan nur geholt, wenn der Reiter geoeffnet wurde.
// Ein GW2-Update kann die Spawn-Zeiten verschieben - dann stand die
// Liste stundenlang auf dem alten Stand. Der Plan wird deshalb
// regelmaessig aktualisiert, auch wenn der Reiter gerade nicht
// offen ist.
//
// Der Abruf selbst passiert im Hauptprozess (dort wird der
// Endpunkt mit Cache befragt), im Renderer wird nur der Plan
// uebernommen.

// Startet die regelmaessige Aktualisierung. Wird einmal beim Start
// der Anwendung aufgerufen und laeuft dann im Hintergrund weiter.
//
// Wichtig: die ID des Timers wird hier deklariert. Fehlt sie, bricht
// der Start der App ab ("_evPlanTimerId is not defined") - die
// Konfiguration wird dann nie geladen.
let _evPlanTimerId = null;

function startePlanAktualisierung() {
  if (_evPlanTimerId) return;
  _evPlanTimerId = setInterval(() => {
    // "frisch" - der Cache im Hauptprozess wird umgangen, damit der
    // Plan wirklich neu geholt wird.
    ladeEvPlan(true);
  }, 30 * 60 * 1000);
  // Der erste Abruf wartet kurz - beim Start der Anwendung laeuft
  // ohnehin schon eine Aktualisierung ueber den Reiter.
  setTimeout(() => { if (!_evPlanTimerId) return; ladeEvPlan(true); }, 60 * 1000);
}



