// ============================================================
// i18n: Mehrsprachigkeit im Hauptprozess
// ============================================================
// Der Hauptprozess zeigt eigene Meldungen an. Er laedt dieselben
// Sprachdateien wie der Renderer, damit die Texte zur eingestellten
// Sprache passen.
//
// Die Sprachdateien sind verschachtelt (z. B. { "tab": { "trading": ... } }).
// Die Aufrufstellen benutzen aber flache Schluessel mit
// Punktschreibweise ("tab.trading"). Deshalb wird beim Laden ein
// flacher Index gebaut - so muessen die ueber 200 Aufrufstellen
// nicht umgestellt werden.
const fs = require('fs');
const path = require('path');

// ============================================================
// i18n - Mehrsprachigkeit (Hauptprozess)
// ============================================================
// Der Hauptprozess zeigt eigene Meldungen an (Dialoge, Fehlermeldungen).
// Er laedt dieselben Sprachdateien wie der Renderer, damit die Texte zur
// eingestellten Sprache passen.
let _mainLang = 'de';
let _mainTranslations = {};      // verschachtelter Baum (wie in der Datei)
let _fallbackTranslations = {};  // verschachtelter Baum (deutsch)
// Die flachen Indizes - das ist, wonach tMain() sucht.
let _mainFlat = {};
let _fallbackFlat = {};

// Den verschachtelten Baum in einen flachen Index (Punktschreibweise)
// ueberfuehren: { tab: { trading: "x" } } -> { "tab.trading": "x" }
function baueFlach(baum, prefix, ziel) {
  for (const name in baum) {
    if (!Object.prototype.hasOwnProperty.call(baum, name)) continue;
    const wert = baum[name];
    const schluessel = prefix ? prefix + '.' + name : name;
    if (wert && typeof wert === 'object' && !Array.isArray(wert)) {
      baueFlach(wert, schluessel, ziel);
    } else {
      ziel[schluessel] = wert;
    }
  }
  return ziel;
}

// Uebersetzung holen. Faellt auf Deutsch zurueck, wenn der Schluessel
// in der gewaehlten Sprache fehlt.
function tMain(key) {
  if (typeof key !== 'string' || !key) return '';
  const wert = _mainFlat[key];
  if (wert !== undefined && wert !== null && wert !== '') return wert;
  const ersatz = _fallbackFlat[key];
  if (ersatz !== undefined && ersatz !== null && ersatz !== '') return ersatz;
  return key;
}

// Nur erlaubte Sprachnamen. Sonst koennte ein fremder Wert in den
// Pfad eingesetzt werden ("../../package" laege dann eine ganz andere
// JSON-Datei als Sprachdatei einlesen).
function pruefeSprache(lang) {
  const s = String(lang || '').trim();
  return /^[a-z]{2}(-[A-Za-z]{2})?$/.test(s) ? s : '';
}

async function ladeMainSprache(lang) {
  // Die deutsche Datei wird immer geladen - sie ist der Rueckfall,
  // wenn die gewaehlte Sprache fehlt oder kaputt ist.
  try {
    const datei = path.join(__dirname, '..', 'lang', 'de.json');
    const roh = JSON.parse(fs.readFileSync(datei, 'utf8'));
    _fallbackTranslations = roh && typeof roh === 'object' ? roh : {};
  } catch (e) {
    _fallbackTranslations = {};
  }
  _fallbackFlat = baueFlach(_fallbackTranslations, '', {});

  const gewaehlt = pruefeSprache(lang);
  if (!gewaehlt || gewaehlt === 'de') {
    _mainTranslations = _fallbackTranslations;
    _mainFlat = _fallbackFlat;
    _mainLang = 'de';
    return;
  }
  try {
    const datei = path.join(__dirname, '..', 'lang', gewaehlt + '.json');
    const roh = JSON.parse(fs.readFileSync(datei, 'utf8'));
    _mainTranslations = roh && typeof roh === 'object' ? roh : {};
    _mainFlat = baueFlach(_mainTranslations, '', {});
    _mainLang = gewaehlt;
  } catch (e) {
    // Die Sprachdatei fehlt oder ist kaputt. Vorher wurden dann die
    // Uebersetzungen leer gesetzt - und in der Oberflaeche standen
    // die Schluesselnamen statt der Texte ("err.accountNotFound").
    //
    // Jetzt bleibt Deutsch stehen. Das ist nicht perfekt, aber immer
    // noch lesbar.
    _mainTranslations = _fallbackTranslations;
    _mainFlat = _fallbackFlat;
    _mainLang = 'de';
  }
}

// Standard-Sprache sofort laden, damit Meldungen vor app.whenReady()
// uebersetzt sind.
ladeMainSprache('de');


module.exports = { tMain, ladeMainSprache, pruefeSprache, baueFlach };
