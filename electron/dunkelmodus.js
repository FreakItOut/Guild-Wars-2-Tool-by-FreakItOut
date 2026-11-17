// ============================================================
// Dunkelmodus fuer die eingebetteten Webseiten
// ============================================================
// Ausgelagert, weil der Dunkelmodus an zwei Stellen gebraucht wird:
// im Hauptprozess (beim Nachladen einer Seite) und im Renderer (der
// Knopf in der Werkzeugleiste).
//
// Vorher gab es zwei Implementierungen mit zwei verschiedenen
// CSS-Varianten - und im Hauptprozess fehlte das Ausschalten ganz.
const DARK_STYLE_ID = '__gw2darkmode';

const DARK_CSS = 'html{filter:invert(1) hue-rotate(180deg)!important;background:#12141a!important}'
  + 'img,video,picture,[style*="background-image"]{filter:invert(1) hue-rotate(180deg)!important}';

// Das CSS als <style>-Element einfuegen.
//
// Wichtig: das darf NICHT mit executeJavaScript(DARK_CSS) laufen - das
// waere JavaScript und damit ein SyntaxError. Genau das ist passiert:
// der Dunkelmodus hat nie funktioniert.
const DARK_EIN = `(function(){
  var alt = document.getElementById('${DARK_STYLE_ID}');
  if (!alt) {
    alt = document.createElement('style');
    alt.id = '${DARK_STYLE_ID}';
    (document.head || document.documentElement).appendChild(alt);
  }
  alt.textContent = ${JSON.stringify(DARK_CSS)};
  return true;
})()`;

// Und wieder entfernen.
const DARK_AUS = `(function(){
  var alt = document.getElementById('${DARK_STYLE_ID}');
  if (alt && alt.parentNode) alt.parentNode.removeChild(alt);
  document.documentElement.style.filter = '';
  document.body && (document.body.style.filter = '');
  return true;
})()`;

// Den Dunkelmodus in einer Seite ein- oder ausschalten.
async function schalte(contents, an) {
  if (!contents) return false;
  try {
    await contents.executeJavaScript(an ? DARK_EIN : DARK_AUS, true);
    return true;
  } catch (e) {
    return false;
  }
}

module.exports = { DARK_CSS, DARK_EIN, DARK_AUS, schalte, DARK_STYLE_ID };
