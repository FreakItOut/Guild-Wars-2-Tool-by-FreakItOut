// ============================================================
// Gemeinsame Helfer fuer Renderer und Hauptprozess
// ============================================================
// Diese Datei wird an zwei Stellen benutzt:
//   * im Renderer als <script> (siehe index.html)
//   * im Hauptprozess mit require('../js/gemeinsam.js')
//
// Deshalb ist sie bewusst frei von DOM-Zugriffen und exportiert am
// Ende - so gibt es nur EINE Fassung.
//
// Vorher gab es diese Helfer mehrfach:
//   * groesseText  zeichengleich in accounts.js und launch.js
//   * id() / neueId() mit derselben Logik in core.js und main.js
//   * der Profilname "Local - <Name>.dat" an sieben Stellen

// Eine Dateigroesse lesbar formatieren.
function groesseText(bytes) {
  const b = Number(bytes) || 0;
  if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB';
  if (b >= 1024) return Math.round(b / 1024) + ' kB';
  return b + ' Bytes';
}

// Eine eindeutige ID erzeugen.
//
// Im Browser steht crypto.randomUUID zur Verfuegung, in Electron auch
// (ueber require('crypto')).
function neueId() {
  try {
    if (typeof crypto !== 'undefined' && crypto && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch (e) { /* geht auch ohne */ }
  return String(Date.now()) + Math.random().toString(16).slice(2);
}

// Der Dateiname des Profils eines Kontos.
//
// "Local - <Name>.dat" - diese Konvention stand an sieben Stellen im
// Code. Aendert sie sich einmal, muss man sonst ueberall nachsehen.
function profilName(name) {
  let n = String(name || '').trim() || 'konto';
  // Wichtig: die unerlaubten Windows-Zeichen werden ersetzt.
  //
  // Vorher kam der Anzeigename ungefiltert in den Dateinamen. Aus
  // "Haupt: alt" wurde "Local - Haupt: alt.dat" - und diese Datei
  // kann Windows nicht anlegen. Der 65-MB-Kopiervorgang schlug
  // fehl, das Profil wurde nie angelegt und nie gesichert. Der
  // Nutzer sah nur "Anmeldefehler".
  n = n.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_');
  // Und: am Ende kein Punkt und kein Leerzeichen (Windows verbietet
  // beides).
  n = n.replace(/[. ]+$/g, '');
  // Die Laenge begrenzen - der Dateiname soll in den Pfad passen
  // (MAX_PATH).
  if (n.length > 60) n = n.slice(0, 60).replace(/[. ]+$/g, '');
  if (!n) n = 'konto';
  return 'Local - ' + n + '.dat';
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { groesseText, neueId, profilName };
}

// ============================================================
// Exporte (fuer die ES-Module-Umstellung)
// ============================================================
export { groesseText, neueId, profilName };
