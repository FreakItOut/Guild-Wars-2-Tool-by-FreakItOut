// ============================================================
// Event-Timer: reine Rechenlogik
// ============================================================
// Diese Funktionen sind bewusst frei von DOM-Zugriffen, damit
// sie direkt getestet werden koennen. Der Test importiert sie -
// anders als bei einer Kopie im Testfile merkt der Test dann
// sofort, wenn sich die Logik aendert.

// Reihenfolge der Erweiterungen nach Erscheinung. Das Dropdown wird
// danach sortiert, damit die Liste der Chronologie folgt und nicht dem
// Alphabet. Erweiterungen ohne Zuordnung stehen ganz unten.
const EXP_REIHENFOLGE = [
  'Core',
  'Living Stream 1',
  'Living Stream 2',
  'Heart of Thorns',
  'Living Stream 3',
  'Path of Fire',
  'Living Stream 4',
  'Icebrood Saga',
  'End of Dragons',
  'Secrets of the Obscure',
  'Janthir Wilds',
  'Visions of Eternity',
];

// Naechster Spawn: (Minuten seit Mitternacht - offset) mod cycle == 0
//
// Wichtig: es gibt zwei Sorten von Zeitplaenen.
//
// 1) Der Gleit-Zyklus: offset + n * cycle. Das ist der Normalfall.
// 2) Die Sonderfaelle: eine Liste fester Spawn-Minuten seit
//    Mitternacht UTC ("custom"). Der GuildJen-Endpunkt liefert sie
//    fuer die Ereignisse ohne festen Zyklus (Tequatl, Karka Queen,
//    Triple Trouble, Jade Maw).
//
// Ohne den zweiten Fall bekamen sie "cycle: null" - sie standen
// dauerhaft auf "kein fester Zeitplan" und wurden nie gemeldet.
function naechsterSpawn(ev, jetzt) {
  if (!ev) return null;
  const j = jetzt || new Date();
  const tagesStart = Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate());
  const seitMitternacht = (j.getTime() - tagesStart) / 60000;

  // Sonderfall: feste Spawn-Minuten.
  const liste = spawnMinuten(ev);
  if (liste) {
    for (const m of liste) {
      const zeit = new Date(tagesStart + m * 60000);
      if (zeit > j) return zeit;
    }
    // Alle sind vorbei - dann der erste von morgen.
    return new Date(tagesStart + 24 * 3600 * 1000 + liste[0] * 60000);
  }

  if (!ev.cycle || ev.offset === null || ev.offset === undefined) return null;
  const k = Math.ceil((seitMitternacht - ev.offset) / ev.cycle);
  const zeit = new Date(tagesStart + (ev.offset + k * ev.cycle) * 60000);
  if (zeit <= j) zeit.setTime(zeit.getTime() + ev.cycle * 60000);
  return zeit;
}

// Die festen Spawn-Minuten eines Ereignisses (oder null).
function spawnMinuten(ev) {
  if (!ev || !Array.isArray(ev.custom) || !ev.custom.length) return null;
  const werte = ev.custom.map(Number).filter(n => isFinite(n)).sort((a, b) => a - b);
  return werte.length ? werte : null;
}

// Der letzte Spawn VOR jetzt (fuer "laeuft gerade").
function letzterSpawn(ev, jetzt) {
  if (!ev) return null;
  const j = jetzt || new Date();
  const tagesStart = Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate());
  const liste = spawnMinuten(ev);
  if (liste) {
    const seitMitternacht = (j.getTime() - tagesStart) / 60000;
    let letzter = null;
    for (const m of liste) {
      if (m <= seitMitternacht) letzter = new Date(tagesStart + m * 60000);
    }
    // Gehoert der letzte Spawn noch zum heutigen Tag?
    if (letzter) return letzter;
    // Sonst der letzte von gestern.
    return new Date(tagesStart - 24 * 3600 * 1000 + liste[liste.length - 1] * 60000);
  }
  return null;
}

// Laeuft das Ereignis gerade? Massgeblich ist der zuletzt BEGINNENE
// Spawn - der naechste liegt immer in der Zukunft.
function laeuftGerade(ev, jetzt) {
  const beginn = aktuellerSpawnBeginn(ev, jetzt);
  if (!beginn || !ev.dauer) return false;
  const j = jetzt || new Date();
  return j >= beginn && j < new Date(beginn.getTime() + ev.dauer * 60000);
}

// Beginn des zuletzt gestarteten Spawns. Liefert null, wenn es kein
// Ereignis mit Zeitplan gibt. Wird fuer die Benachrichtigung beim
// Spawn gebraucht - dort darf ein Spawn nur einmal gemeldet werden.
function aktuellerSpawnBeginn(ev, jetzt) {
  const naechste = naechsterSpawn(ev, jetzt);
  if (!naechste) return null;
  // Sonderfall: die festen Spawn-Minuten. Da gibt es keinen Zyklus,
  // aus dem man zurueckrechnen koennte - der letzte Spawn wird direkt
  // gesucht.
  const sonder = letzterSpawn(ev, jetzt);
  if (sonder) return sonder;
  return new Date(naechste.getTime() - ev.cycle * 60000);
}

// Naechster taeglicher Reset (00:00 UTC).
function naechsterTagesReset(jetzt) {
  const j = jetzt || new Date();
  const ziel = new Date(Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate(), 0, 0, 0, 0));
  if (ziel <= j) ziel.setUTCDate(ziel.getUTCDate() + 1);
  return ziel;
}

// Naechster woechentlicher Reset (Montag 07:30 UTC).
function naechsterWoechentlicherReset(jetzt) {
  const j = jetzt || new Date();
  const ziel = new Date(Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate(), 7, 30, 0, 0));
  // Montag ist getUTCDay() 1 (0 = Sonntag).
  ziel.setUTCDate(ziel.getUTCDate() + ((1 - ziel.getUTCDay() + 7) % 7));
  if (ziel <= j) ziel.setUTCDate(ziel.getUTCDate() + 7);
  return ziel;
}

// Sortiert Erweiterungen nach Erscheinung, nicht alphabetisch.
function sortiereErweiterungen(a, b) {
  const ia = EXP_REIHENFOLGE.indexOf(a);
  const ib = EXP_REIHENFOLGE.indexOf(b);
  if (ia === -1 && ib === -1) return a.localeCompare(b, 'de');
  if (ia === -1) return 1;
  if (ib === -1) return -1;
  return ia - ib;
}

// Verschiebt einen Favoriten in der gespeicherten Reihenfolge um
// delta Schritte (-1 = nach oben, +1 = nach unten). Liefert eine neue
// Liste; ungueltige Schluessel oder Raender aendern nichts.
function favoritenVerschieben(liste, key, delta) {
  const arr = Array.isArray(liste) ? liste.map(String) : [];
  const i = arr.indexOf(String(key || ''));
  const schritt = Number(delta);
  if (i < 0 || !Number.isInteger(schritt) || schritt === 0) return arr;
  const j = i + schritt;
  if (j < 0 || j >= arr.length) return arr;
  const kopie = arr.slice();
  const zw = kopie[i];
  kopie[i] = kopie[j];
  kopie[j] = zw;
  return kopie;
}

// Setzt einen Favoriten an die Position eines anderen (Drag & Drop).
function favoritenAnPositionSetzen(liste, quellKey, zielKey) {
  const arr = Array.isArray(liste) ? liste.map(String) : [];
  const von = arr.indexOf(String(quellKey || ''));
  const nach = arr.indexOf(String(zielKey || ''));
  if (von < 0 || nach < 0 || von === nach) return arr;
  const kopie = arr.slice();
  kopie.splice(von, 1);
  kopie.splice(nach, 0, String(quellKey));
  return kopie;
}

// Sortiert eine Ereignisliste nach der gespeicherten Favoriten-
// Reihenfolge. Nicht enthaltene Favoriten behalten ihre relative
// Reihenfolge am Ende.
function favoritenReihenfolgeSortieren(ereignisse, favoriten) {
  const liste = Array.isArray(ereignisse) ? ereignisse.slice() : [];
  const folge = Array.isArray(favoriten) ? favoriten.map(String) : [];
  const index = new Map();
  folge.forEach((k, i) => { if (!index.has(k)) index.set(k, i); });
  return liste
    .map((ev, pos) => ({ ev, pos, idx: index.has(String(ev && ev.key)) ? index.get(String(ev.key)) : Number.MAX_SAFE_INTEGER }))
    .sort((a, b) => (a.idx - b.idx) || (a.pos - b.pos))
    .map(x => x.ev);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    EXP_REIHENFOLGE,
    naechsterSpawn,
    laeuftGerade,
    aktuellerSpawnBeginn,
    naechsterTagesReset,
    naechsterWoechentlicherReset,
    sortiereErweiterungen,
    spawnMinuten,
    letzterSpawn,
    favoritenVerschieben,
    favoritenAnPositionSetzen,
    favoritenReihenfolgeSortieren,
  };
}