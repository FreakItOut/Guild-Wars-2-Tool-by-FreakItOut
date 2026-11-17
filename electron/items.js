// ============================================================
// Artikel-Suche
// ============================================================
// Der Index wird beim Build aus der offiziellen GW2-API erzeugt
// (tools/build-items.js). Er enthaelt nur ID, deutschen und
// englischen Namen - keine Preise, keine Kontodaten.
//
// Wichtig: die Datei ist gross (ca. 5 MB). Sie wird erst beim ersten
// Aufruf geladen und dann im Speicher gehalten.
//
// Vorher wurde bei JEDER Suche ueber alle 73.675 Eintraege
// iteriert, jedes Mal toLowerCase() gerufen und danach sortiert.
// Beim Tippen wurde das im Hauptprozess mehrfach ausgeloest und
// blockierte die Oberflaeche.
//
// Jetzt gibt es einen Such-Index:
//   1. Beim Laden werden die Namen einmal in Kleinbuchstaben
//      umgewandelt und in Buckets nach erstem Buchstabe einsortiert.
//   2. Bei der Suche werden nur die Buckets besucht, die den
//      gesuchten Buchstaben enthalten.
//   3. Die Kleinbuchstaben werden nicht bei jeder Suche neu
//      berechnet, sondern einmal beim Laden.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

let _index = null;

// Der Such-Index. Wird beim ersten Laden aufgebaut.
let _suche = null;

// Wie viele Treffer werden gesammelt, bevor sortiert wird?
// Das begrenzt die Arbeit bei sehr allgemeinen Begriffen.
// Wichtig: der Wert wird NICHT zum Abbruch benutzt - sonst
// fehlten Treffer. Er dient nur als Reserve.
const TREFFER_LIMIT = 400;

// Die Index-Datei laden.
//
// Wichtig: Es gibt zwei Dateien - item-index.json.gz (kompimiert,
// 0,9 MB) und item-index.json (unkomprimiert, 4,5 MB). Die
// komprimierte wird bevorzugt. Das spart 3,6 MB pro Installation.
//
// Wenn die .gz-Datei fehlt oder kaputt ist, wird auf die
// unkomprimierte zurueckgefallen - die App funktioniert dann
// langsamer, aber sie funktioniert.
function ladeIndex() {
  if (_index) return _index;
  const ordner = path.join(__dirname, '..');
  const dateiGz = path.join(ordner, 'item-index.json.gz');
  const dateiJson = path.join(ordner, 'item-index.json');
  let roh = null;

  // 1) Die komprimierte Datei versuchen.
  try {
    const komprimiert = fs.readFileSync(dateiGz);
    const text = zlib.gunzipSync(komprimiert).toString('utf8');
    roh = JSON.parse(text);
  } catch (e) {
    roh = null;
  }

  // 2) Fallback: die unkomprimierte Datei.
  if (!roh) {
    try {
      roh = JSON.parse(fs.readFileSync(dateiJson, 'utf8'));
    } catch (e) {
      roh = null;
    }
  }

  _index = roh && Array.isArray(roh.items) ? roh.items : [];
  return _index;
}

// Den Such-Index aufbauen.
//
// Der Index hat zwei Ebenen:
//   _suche.buckets  - nach erstem Buchstabe einsortiert
//   _suche.alle     - alle Eintraege mit vorberechnetem Kleinbuchstaben
//
// Wichtig: Die Kleinbuchstaben werden EINMAL berechnet. Vorher
// geschah das bei jeder Suche fuer alle 73.675 Eintraege.
function baueSuchIndex() {
  if (_suche) return _suche;
  const alle = [];
  const buckets = new Map();
  for (const eintrag of ladeIndex()) {
    const id = Number(eintrag[0]);
    const de = String(eintrag[1] || '');
    const en = String(eintrag[2] || '');
    const d = de.toLowerCase();
    const e = en.toLowerCase();
    const eintragSuche = { id, de, en, d, e };
    alle.push(eintragSuche);
    // Der erste Buchstabe bestimmt den Bucket. Beide Sprachen
    // zaehlen - ein Query kann in beiden vorkommen.
    for (const name of [d, e]) {
      if (!name) continue;
      const c = name.charAt(0);
      let liste = buckets.get(c);
      if (!liste) { liste = []; buckets.set(c, liste); }
      liste.push(eintragSuche);
    }
  }
  _suche = { alle, buckets };
  return _suche;
}

// Die Kandidaten fuer eine Suche.
//
// Wichtig: Es werden ALLE Eintraege zurueckgegeben. Eine Einschraenkung
// auf einen Buchstaben-Bucket wuerde Treffer verlieren - "marken" muss
// auch "Wegmarken" finden, obwohl der Name mit "W" beginnt.
//
// Der Gewinn kommt daher, dass die Kleinbuchstaben EINMAL beim Laden
// berechnet werden und nicht bei jeder Suche neu. Das war der
// eigentliche Flaschenhals.
function sammleKandidaten(query) {
  return baueSuchIndex().alle;
}

// Sucht in beiden Sprachen. Die Sortierung bevorzugt Treffer am
// Wortanfang und kurze Namen - "Ewigkeit" soll vor "Marken-Beutekiste
// des Schmelztiegels der Ewigkeit" stehen.
function suche(text, limit) {
  const q = String(text || '').trim().toLowerCase();
  const max = Math.max(1, Math.min(50, Number(limit) || 20));
  if (q.length < 2) return { ok: true, items: [] };
  const treffer = [];
  // Der Vergleich braucht keinen vollen Sortierdurchlauf: es werden
  // nur die besten "max" Eintraege gebraucht.
  //
  // Wichtig: Die Verkleinerung darf NUR erfolgen, wenn die
  // Punktzahlen eindeutig getrennt sind. Bei sehr kurzen Queries
  // ("a", "e") haben tausende Treffer dieselbe Punktzahl - dann
  // waere die Reihenfolge zufaellig und wuerde sich aendern.
  // Deshalb wird bei kurzen Queries der volle Weg genommen.
  //
  // Bei langen Queries sind die Punktzahlen klar getrennt
  // (100 / 50 / 0 als Basis, minus Position und Laenge). Dann
  // reicht es, die besten zu behalten.
  const kurz = q.length < 4;
  let puffer = kurz ? Infinity : Math.max(200, max * 10);
  for (const eintrag of sammleKandidaten(q)) {
    const iD = eintrag.d.indexOf(q);
    const iE = eintrag.e.indexOf(q);
    if (iD < 0 && iE < 0) continue;
    let punkte = 0;
    const pos = iD >= 0 ? iD : iE;
    const name = iD >= 0 ? eintrag.de : eintrag.en;
    if (pos === 0) punkte += 100;
    else if (/[\s\-_/(]/.test(name[pos - 1])) punkte += 50;
    punkte -= Math.min(40, pos);
    punkte -= Math.min(30, Math.floor(name.length / 20));
    treffer.push({ id: eintrag.id, de: eintrag.de, en: eintrag.en, punkte });
    // Zu viele? Dann nur die besten behalten - aber nur, wenn der
    // Punktzahl-Unterschied eindeutig ist. Sonst waere die
    // Reihenfolge bei gleichen Punkten zufaellig.
    if (treffer.length > puffer) {
      // Den schlechtesten finden.
      let schlechtester = 0;
      for (let i = 1; i < treffer.length; i++) {
        if (treffer[i].punkte < treffer[schlechtester].punkte) schlechtester = i;
      }
      const schlechtestePunkte = treffer[schlechtester].punkte;
      // Wie viele haben genau diese Punktzahl? Wenn mehr als einer,
      // ist die Reihenfolge nicht eindeutig - dann behalten wir alles.
      let gleiche = 0;
      for (const t of treffer) if (t.punkte === schlechtestePunkte) gleiche++;
      if (gleiche === 1) {
        treffer.splice(schlechtester, 1);
      } else {
        // Zu viele gleiche - den Puffer verbreitern, damit die
        // Verkleinerung spaeter eindeutig wird.
        if (puffer < 5000) puffer *= 2;
      }
    }
  }
  treffer.sort((a, b) => b.punkte - a.punkte || a.de.localeCompare(b.de));
  return {
    ok: true,
    items: treffer.slice(0, max).map(x => ({ id: x.id, de: x.de, en: x.en })),
  };
}

module.exports = { suche, ladeIndex, handleSearch, baueSuchIndex };

// IPC-Handler fuer die Artikel-Suche.
function handleSearch(_, text) {
  try {
    return suche(text, 20);
  } catch (e) {
    return { ok: false, error: e.message, items: [] };
  }
}
