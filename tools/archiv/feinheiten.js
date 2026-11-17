// ============================================================
// Alle Feinheiten an den aufgeteilten Modulen
// ============================================================
// Manche Korrekturen kann der Schnitt nicht liefern - sie liegen
// mitten in einer Funktion. Deshalb werden sie hier nachgetragen.
//
// Wichtig: Dieses Skript muss nach jedem Neuaufbau laufen. Sonst
// fehlen die Korrekturen wieder.
//
// Aufruf:  node tools/feinheiten.js
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
let anzahl = 0;

// Eine Datei lesen und schreiben, wenn sich etwas aendert.
function bearbeite(datei, was, ersetzen) {
  const pfad = path.join(wurzel, datei);
  if (!fs.existsSync(pfad)) return;
  let text = fs.readFileSync(pfad, 'utf8');
  const neu = ersetzen(text);
  if (neu !== text) {
    fs.writeFileSync(pfad, neu, 'utf8');
    console.log('   ' + datei + ': ' + was);
    anzahl++;
  }
}

// ---------- 1: config/argumente.js - die Typ-Angabe ----------
//
// Wichtig: Sie nannte "unknown" und "duplicates" - die Funktion
// gibt aber "unbekannt" und "doppelt" zurueck (deutsche Namen).
bearbeite('electron/config/argumente.js', 'Typ-Angabe berichtigt', (text) => {
  return text.replace(
    '@returns {{ok: boolean, unknown: string[], duplicates: string[]}} das Ergebnis',
    '@returns {{unbekannt: string[], doppelt: string[], anzahl: number}} das Ergebnis');
});

// ---------- 2: config/konto.js - profilName ----------
//
// Wichtig: Der Schnitt kann den Import nicht mitnehmen - er steht
// in der Kopfzeile des Originals. Ohne den Import war es
// "profilName is not defined".
bearbeite('electron/config/konto.js', 'profilName importiert', (text) => {
  if (text.includes("profilName } = require('../../js/gemeinsam.js')")) return text;
  const alt = "const { tMain } = require('../i18n');";
  if (!text.includes(alt)) return text;
  return text.replace(alt, [
    "// Wichtig: profilName bildet aus dem Kontonamen den Dateinamen",
    "// des Profils. Ohne den Import war es \"profilName is not defined\".",
    "const { profilName } = require('../../js/gemeinsam.js');",
    alt,
  ].join('\n'));
});

// ---------- 3: config/laden.js - ENOENT ist kein Fehler ----------
//
// Wichtig: Sonst stand bei jedem Start ein ENOENT im Protokoll.
bearbeite('electron/config/laden.js', 'ENOENT entschaerft', (text) => {
  const alt = "    }  catch (e) { log.trotz(e, 'config.laden'); }\n    return false;\n  }";
  if (!text.includes(alt)) return text;
  return text.replace(alt, [
    '    } catch (e) {',
    '      // Wichtig: Eine noch nicht vorhandene Datei ist KEIN Fehler.',
    '      // Das ist der Normalfall beim ersten Start.',
    "      if (e && e.code === 'ENOENT') return false;",
    "      log.trotz(e, 'config.laden');",
    '    }',
    '    return false;',
    '  }',
  ].join('\n'));
});

// ---------- 4: launch/start.js - "los" ist nie undefined ----------
//
// Wichtig: "los" wird im Promise-Ausfuehrer gesetzt - der laeuft
// sofort. Ohne die Angabe meldet der Compiler, "los" koenne
// undefined sein.
//
// Wichtig: Die Funktion nimmt einen Wert an ("los(value)"). Deshalb
// steht hier "unknown" - sonst passt der Typ nicht.
bearbeite('electron/launch/start.js', 'Typ-Angabe fuer "los"', (text) => {
  return text.replace(/^(\s*)\/\*\* @type \{\(\) => void\} \*\/\n(\s*)let los = \(\) => \{\};/m,
    '$1/** @type {(value?: unknown) => void} */\n$2let los = () => {};');
});

// ---------- 5: ipc/einstellungen.js - der Typ von "opt" ----------
//
// Wichtig: Electron will fuer "properties" einen bestimmten Typ
// sehen. Ohne die Angabe meldet der Compiler einen Fehler - obwohl
// der Code richtig ist.
//
// Wichtig: Es gibt zwei "const opt" (beim Export und beim Import).
// Deshalb wird zuerst der Rest entfernt und dann neu gesetzt.
bearbeite('electron/ipc/einstellungen.js', 'Typ-Angabe fuer "opt"', (text) => {
  // Alle bisherigen Angaben entfernen.
  let neu = text.replace(/^(\s*)\/\*\* @type \{any\} \*\/\n/gm, '');
  // Vor JEDER "const opt" eine Angabe setzen.
  neu = neu.replace(/^(\s*)const opt = \{/gm,
    '$1/** @type {any} */\n$1const opt = {');
  return neu;
});

// ---------- 6: main/meldungen.js - "text" wird veraendert ----------
//
// Wichtig: "const text" wird gleich danach veraendert - das ist ein
// Fehler ("Assignment to constant variable"). Aus "const" wird
// deshalb "let".
bearbeite('electron/main/meldungen.js', '"text" ist veraenderlich', (text) => {
  return text.replace(/^(\s*)const text = name;$/m, '$1let text = name;');
});

// ---------- 7: main/meldungen.js - die Liste der Dateien ----------
//
// Wichtig: Ohne den Typ weiss der Compiler nicht, dass "tag" eine
// Zahl ist - und kann die Sortierung nicht pruefen.
bearbeite('electron/main/meldungen.js', 'Typ-Angabe fuer "gefunden"', (text) => {
  return text.replace(/^(\s*)const gefunden = \[\];$/m,
    '$1/** @type {{datei: string, tag: number}[]} */\n$1const gefunden = [];');
});

console.log(anzahl ? '\n' + anzahl + ' Feinheiten angepasst.' : '\nNichts zu aendern.');
