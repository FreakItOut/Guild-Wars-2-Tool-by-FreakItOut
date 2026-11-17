// ============================================================
// Test-Hilfsfunktionen fuer die Sprachdateien
// ============================================================
// Die Sprachdateien sind verschachtelt (z. B. { "tab": { "trading": ... } }).
// Die Tests suchen aber flache Schluessel mit Punktschreibweise
// ("tab.trading") - so wie die Aufrufstellen im Programm.
//
// Diese Datei laedt die Sprachdatei und liefert sie flach. Damit
// muessen die Tests nichts umstellen und pruefen weiterhin genau das,
// was der Code im Programm sieht.
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');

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

// Die Sprachdatei flach laden (Schluessel mit Punktschreibweise).
function ladeSprache(name) {
  const datei = path.join(wurzel, 'lang', name + '.json');
  const roh = JSON.parse(fs.readFileSync(datei, 'utf8'));
  return baueFlach(roh && typeof roh === 'object' ? roh : {}, '', {});
}

// Beide Sprachen flach laden.
function ladeBeide() {
  return { de: ladeSprache('de'), en: ladeSprache('en') };
}

// Den verschachtelten Baum (wie in der Datei) laden - fuer Tests,
// die die Struktur pruefen wollen.
function ladeVerschachtelt(name) {
  const datei = path.join(wurzel, 'lang', name + '.json');
  return JSON.parse(fs.readFileSync(datei, 'utf8'));
}

// Die Start-Logik als ein Text lesen.
//
// Wichtig: Die Logik liegt jetzt auf mehrere Dateien verteilt
// (electron/launch.js und electron/launch/*.js). Die Tests suchen
// aber bestimmte Stellen - deshalb bekommen sie hier alles
// zusammen.
function ladeLaunch() {
  const teile = [];
  teile.push(fs.readFileSync(path.join(wurzel, 'electron', 'launch.js'), 'utf8'));
  const ordner = path.join(wurzel, 'electron', 'launch');
  if (fs.existsSync(ordner)) {
    for (const name of fs.readdirSync(ordner).sort()) {
      if (!name.endsWith('.js')) continue;
      teile.push(fs.readFileSync(path.join(ordner, name), 'utf8'));
    }
  }
  return teile.join('\n');
}

// Den Quelltext einer Funktion finden.
//
// Wichtig: Die Tests suchen bestimmte Stellen im Code. Nach der
// Aufteilung der Module hat sich die Einrueckung geaendert - eine
// Suche nach "\n  }" (zwei Leerzeichen) findet das Funktionsende
// nicht mehr.
//
// Diese Funktion zaehlt die Klammern und ist deshalb unabhaengig
// von der Einrueckung.
function findeFunktion(text, name) {
  const muster = new RegExp('(?:async\\s+)?function\\s+' + name + '\\s*\\(');
  const m = muster.exec(text);
  if (!m) return '';
  // Ab der oeffnenden Klammer zaehlen.
  let tiefe = 0;
  let start = -1;
  for (let i = m.index; i < text.length; i++) {
    const ch = text[i];
    if (ch === '(') { if (start < 0) start = i; tiefe++; }
    else if (ch === ')') { tiefe--; }
    else if (ch === '{' && start >= 0 && tiefe === 0) {
      // Der Rumpf beginnt. Jetzt die schliessende Klamme suchen.
      let tiefe2 = 0;
      for (let j = i; j < text.length; j++) {
        const c2 = text[j];
        if (c2 === '{') tiefe2++;
        else if (c2 === '}') {
          tiefe2--;
          if (tiefe2 === 0) return text.slice(m.index, j + 1);
        }
      }
      break;
    }
  }
  return text.slice(m.index);
}

// Den Kern des Renderers als ein Text lesen.
//
// Wichtig: Die Logik liegt jetzt auf mehreren Dateien verteilt
// (js/core.js und js/core/*.js). Die Tests suchen aber bestimmte
// Stellen - deshalb bekommen sie hier alles zusammen.
function ladeCore() {
  const teile = [];
  teile.push(fs.readFileSync(path.join(wurzel, 'js', 'core.js'), 'utf8'));
  const ordner = path.join(wurzel, 'js', 'core');
  if (fs.existsSync(ordner)) {
    for (const name of fs.readdirSync(ordner).sort()) {
      if (!name.endsWith('.js')) continue;
      teile.push(fs.readFileSync(path.join(ordner, name), 'utf8'));
    }
  }
  return teile.join('\n');
}

// Die Einstellungen als ein Text lesen.
//
// Wichtig: Die Logik liegt jetzt auf mehreren Dateien verteilt
// (js/settings.js und js/settings/*.js).
function ladeSettings() {
  const teile = [];
  teile.push(fs.readFileSync(path.join(wurzel, 'js', 'settings.js'), 'utf8'));
  const ordner = path.join(wurzel, 'js', 'settings');
  if (fs.existsSync(ordner)) {
    for (const name of fs.readdirSync(ordner).sort()) {
      if (!name.endsWith('.js')) continue;
      teile.push(fs.readFileSync(path.join(ordner, name), 'utf8'));
    }
  }
  return teile.join('\n');
}

// Die Config des Hauptprozesses als ein Text lesen.
//
// Wichtig: Die Logik liegt jetzt auf mehreren Dateien verteilt
// (electron/config.js und electron/config/*.js).
function ladeConfig() {
  const teile = [];
  teile.push(fs.readFileSync(path.join(wurzel, 'electron', 'config.js'), 'utf8'));
  const ordner = path.join(wurzel, 'electron', 'config');
  if (fs.existsSync(ordner)) {
    for (const name of fs.readdirSync(ordner).sort()) {
      if (!name.endsWith('.js')) continue;
      teile.push(fs.readFileSync(path.join(ordner, name), 'utf8'));
    }
  }
  return teile.join('\n');
}

// Die IPC-Handler des Hauptprozesses als ein Text lesen.
//
// Wichtig: Die Handler liegen jetzt auf mehreren Dateien verteilt
// (electron/ipc.js und electron/ipc/*.js).
function ladeIpc() {
  const teile = [];
  teile.push(fs.readFileSync(path.join(wurzel, 'electron', 'ipc.js'), 'utf8'));
  const ordner = path.join(wurzel, 'electron', 'ipc');
  if (fs.existsSync(ordner)) {
    for (const name of fs.readdirSync(ordner).sort()) {
      if (!name.endsWith('.js')) continue;
      teile.push(fs.readFileSync(path.join(ordner, name), 'utf8'));
    }
  }
  return teile.join('\n');
}

// Den Hauptprozess als ein Text lesen.
//
// Wichtig: Die Logik des Hauptprozesses liegt jetzt auf mehreren
// Dateien verteilt (electron/main.js und electron/main/*.js). Die
// Tests suchen aber bestimmte Stellen - deshalb bekommen sie hier
// alles zusammen.
function ladeMain() {
  const teile = [];
  teile.push(fs.readFileSync(path.join(wurzel, 'electron', 'main.js'), 'utf8'));
  const ordner = path.join(wurzel, 'electron', 'main');
  if (fs.existsSync(ordner)) {
    for (const name of fs.readdirSync(ordner).sort()) {
      if (!name.endsWith('.js')) continue;
      teile.push(fs.readFileSync(path.join(ordner, name), 'utf8'));
    }
  }
  return teile.join('\n');
}

module.exports = { ladeSprache, ladeBeide, ladeVerschachtelt, baueFlach, ladeLaunch, findeFunktion, ladeCore, ladeSettings, ladeConfig, ladeIpc, ladeMain };
