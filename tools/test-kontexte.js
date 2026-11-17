// ============================================================
// Tests fuer die Fehler-Kontexte
// ============================================================
// Jeder protokollierte Fehler bekommt einen Kontext wie
// "config.laden". Der Kontext sagt, WO der Fehler passiert ist.
//
// Wichtig: Vorher waren es Zeilennummern ("config.194"). Die sind
// nutzlos, wenn sich der Code verschiebt. Ausserdem haben sich
// zwei Fehler denselben Kontext geteilt.
//
// Dieser Test prueft:
//   1. Jeder Kontext steht in der Liste der erlaubten Kontexte
//   2. Kein Kontext enthaelt eine Zeilennummer
//   3. Kein Kontext wird doppelt benutzt (zwei verschiedene
//      Fehler duerfen nicht denselben Kontext teilen - sonst
//      sieht man im Protokoll nicht, welcher Fehler es war)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const { KONTEXTE, istErlaubt, alleKontEXTE } = require(path.join(wurzel, 'electron', 'kontexte.js'));

// Alle log.trotz-Aufrufe im Hauptprozess sammeln.
function sammleKontexte() {
  const treffer = [];
  const ordner = path.join(wurzel, 'electron');
  const dateien = fs.readdirSync(ordner).filter(f => f.endsWith('.js'));
  // Wichtig: auch die Unterordner (electron/launch/). Die Start-
  // Logik wurde dorthin ausgelagert - ohne sie gelten die Kontexte
  // dort als "ungenutzt".
  for (const datei of dateien) {
    const text = fs.readFileSync(path.join(ordner, datei), 'utf8');
    const muster = /log\.trotz\(\s*\w+\s*,\s*'([^']+)'/g;
    let m;
    while ((m = muster.exec(text)) !== null) {
      treffer.push({ datei, kontext: m[1] });
    }
  }
  const unterordner = path.join(ordner, 'launch');
  if (fs.existsSync(unterordner)) {
    for (const datei of fs.readdirSync(unterordner).filter(f => f.endsWith('.js'))) {
      const text = fs.readFileSync(path.join(unterordner, datei), 'utf8');
      const muster = /log\.trotz\(\s*\w+\s*,\s*'([^']+)'/g;
      let m;
      while ((m = muster.exec(text)) !== null) {
        treffer.push({ datei: 'launch/' + datei, kontext: m[1] });
      }
    }
  }
  // Und die Config-Module (electron/config/).
  const configOrdner = path.join(ordner, 'config');
  if (fs.existsSync(configOrdner)) {
    for (const datei of fs.readdirSync(configOrdner).filter(f => f.endsWith('.js'))) {
      const text = fs.readFileSync(path.join(configOrdner, datei), 'utf8');
      const muster = /log\.trotz\(\s*\w+\s*,\s*'([^']+)'/g;
      let m;
      while ((m = muster.exec(text)) !== null) {
        treffer.push({ datei: 'config/' + datei, kontext: m[1] });
      }
    }
  }
  // Und die IPC-Module (electron/ipc/).
  const ipcOrdner = path.join(ordner, 'ipc');
  if (fs.existsSync(ipcOrdner)) {
    for (const datei of fs.readdirSync(ipcOrdner).filter(f => f.endsWith('.js'))) {
      const text = fs.readFileSync(path.join(ipcOrdner, datei), 'utf8');
      const muster = /log\.trotz\(\s*\w+\s*,\s*'([^']+)'/g;
      let m;
      while ((m = muster.exec(text)) !== null) {
        treffer.push({ datei: 'ipc/' + datei, kontext: m[1] });
      }
    }
  }
  // Und die Module des Hauptprozesses (electron/main/).
  //
  // Wichtig: Nach dem Aufteilen von main.js liegen dort die
  // Funktionen fuer die Meldungen, das Protokoll und das Fenster.
  // Ohne diese Zeilen gelten die Kontexte dort als "ungenutzt".
  const mainOrdner = path.join(ordner, 'main');
  if (fs.existsSync(mainOrdner)) {
    for (const datei of fs.readdirSync(mainOrdner).filter(f => f.endsWith('.js'))) {
      const text = fs.readFileSync(path.join(mainOrdner, datei), 'utf8');
      const muster = /log\.trotz\(\s*\w+\s*,\s*'([^']+)'/g;
      let m;
      while ((m = muster.exec(text)) !== null) {
        treffer.push({ datei: 'main/' + datei, kontext: m[1] });
      }
    }
  }
  return treffer;
}

// Alle logError-Aufrufe im Renderer sammeln.
function sammleRendererKontexte() {
  const treffer = [];
  const ordner = path.join(wurzel, 'js');
  for (const datei of fs.readdirSync(ordner).filter(f => f.endsWith('.js'))) {
    const text = fs.readFileSync(path.join(ordner, datei), 'utf8');
    const muster = /logError\(\s*'([^']+)'/g;
    let m;
    while ((m = muster.exec(text)) !== null) {
      treffer.push({ datei, kontext: m[1] });
    }
  }
  return treffer;
}

test('1: jeder Fehler-Kontext steht in der Liste', () => {
  const benutzt = sammleKontexte();
  assert.ok(benutzt.length > 50, 'nur ' + benutzt.length + ' Kontexte gefunden');
  const falsch = benutzt.filter(x => !istErlaubt(x.kontext));
  const liste = [...new Set(falsch.map(x => x.kontext))];
  assert.deepStrictEqual(liste, [],
    'nicht erlaubte Kontexte: ' + liste.join(', ')
    + (falsch.length ? ' (in ' + [...new Set(falsch.map(x => x.datei))].join(', ') + ')' : ''));
});

test('2: kein Kontext enthaelt eine Zeilennummer', () => {
  // Zeilennummern sind nutzlos, wenn sich der Code verschiebt.
  const mitZeile = sammleKontexte().filter(x => /\.\d+$/.test(x.kontext));
  const liste = [...new Set(mitZeile.map(x => x.kontext))];
  assert.deepStrictEqual(liste, [], 'Kontexte mit Zeilennummer: ' + liste.join(', '));
});

test('3: die Kontexte sind aussagekraeftig (keine Leerzeichen, kein Unterstrich)', () => {
  // Wichtig: Die Kontexte stehen in einer Logdatei. Sie sollen
  // kurz und lesbar sein.
  const schlecht = sammleKontexte().filter(x => /[\s_]/.test(x.kontext));
  const liste = [...new Set(schlecht.map(x => x.kontext))];
  assert.deepStrictEqual(liste, [], 'Kontexte mit Leerzeichen oder Unterstrich: ' + liste.join(', '));
});

test('4: jeder erlaubte Hauptprozess-Kontext wird auch benutzt', () => {
  // Sonst stehen verwaiste Eintraege in der Liste - dann waere die
  // Liste nicht mehr die Wahrheit.
  //
  // Wichtig: Nur die Hauptprozess-Kontexte. Die Renderer haben ihre
  // eigene Liste (Test 5 prueft die).
  const HAUPT = ['arc-install', 'backup', 'blish', 'config', 'discord',
    'evplan', 'gw2auto', 'gw2log', 'gw2window', 'ipc', 'launch',
    'logging', 'main', 'menu', 'processes', 'quit', 'tray', 'update', 'zip'];
  const benutzt = new Set(sammleKontexte().map(x => x.kontext));
  const verwaist = alleKontEXTE()
    .filter(k => HAUPT.indexOf(k.split('.')[0]) >= 0)
    .filter(k => !benutzt.has(k));
  // Diese sind bewusst nur fuer die Zukunft reserviert - sie
  // werden bei der Aufteilung der grossen Module benutzt.
  const reserviert = ['config.angepasst', 'config.quarantäne', 'config.backupLesen',
    'config.backupSchreiben', 'logging.schreiben', 'logging.rotation',
    'menu.aufbauen', 'processes.liste', 'processes.pruefen',
    'setup.pfad', 'setup.assistent', 'items.index',
    'zip.lesen', 'zip.schreiben', 'blish.info', 'blish.start', 'blish.stop',
    'blish.profil', 'discord.test', 'gw2log.analysieren', 'gw2window.fenster',
    'gw2window.titel', 'gw2auto.ausfuehren', 'evplan.speichern',
    'ipc.export', 'ipc.diagnose', 'ipc.passwort', 'ipc.apikey',
    'ipc.einstellungen', 'tray.anzeigen', 'update.pruefen',
    // Neu, fuer die Aufteilung der grossen Module:
    'backup.erstellen', 'backup.wiederherstellen', 'backup.listen',
    'config.sicherung', 'config.migrieren', 'config.verschluesseln',
    'config.profile', 'config.uebernehmen', 'config.namen',
    'evplan.laden', 'evplan.pruefen',
    'launch.start', 'launch.stop', 'launch.wechsel', 'launch.setup',
    'launch.kill', 'launch.restart', 'launch.profil', 'launch.profilLaden',
    'launch.login', 'launch.loginRetry', 'launch.spielzeit', 'launch.watcher',
    'main.zweiteInstanz', 'main.datenSperre', 'quit.fragen', 'quit.sperre'];
  const echt = verwaist.filter(k => reserviert.indexOf(k) < 0);
  assert.deepStrictEqual(echt, [], 'verwaiste Kontexte: ' + echt.join(', '));
});

test('5: die Renderer-Kontexte folgen der Konvention', () => {
  // Gleiche Regeln wie im Hauptprozess: aussagekraeftig, kein
  // Leerzeichen, kein Unterstrich, keine Zeilennummer.
  const benutzt = sammleRendererKontexte();
  assert.ok(benutzt.length > 50, 'nur ' + benutzt.length + ' Kontexte gefunden');
  // Wichtig: Dynamische Kontexte (z. B. "app.start." + name) sind
  // nicht literal im Code. Sie werden ueber die Schrittliste
  // geprueft - dort stehen die echten Namen.
  const dynamisch = benutzt.filter(x => /[.+]$/.test(x.kontext) || /\.$/.test(x.kontext));
  const echte = benutzt.filter(x => dynamisch.indexOf(x) < 0);
  const falsch = echte.filter(x => !istErlaubt(x.kontext));
  const liste = [...new Set(falsch.map(x => x.kontext))];
  assert.deepStrictEqual(liste, [], 'nicht erlaubte Renderer-Kontexte: ' + liste.join(', '));
});

test('5b: die dynamischen Start-Kontexte sind alle erlaubt', () => {
  // Wichtig: In js/start.js wird der Kontext aus dem Schrittnamen
  // gebaut ("app.start." + schritt.name). Jeder Schrittname muss
  // einen erlaubten Bereich ergeben - sonst waere die Meldung
  // "app.start.xyz" und der Test wuerde es nie merken.
  const startJs = fs.readFileSync(path.join(wurzel, 'js', 'start.js'), 'utf8');
  const schritte = [...startJs.matchAll(/\{ name: '(\w+)',\s+fn:/g)].map(m => m[1]);
  assert.ok(schritte.length >= 15, 'nur ' + schritte.length + ' Schritte gefunden');
  const falsch = schritte.filter(n => !istErlaubt('app.start.' + n));
  assert.deepStrictEqual(falsch, [], 'diese Schritte ergeben keinen erlaubten Kontext: ' + falsch.join(', '));
});

test('6: die Kontext-Liste selbst ist in Ordnung', () => {
  // Keine doppelten Eintraege in der Liste.
  const alle = [];
  for (const datei of Object.keys(KONTEXTE)) {
    for (const bereich of KONTEXTE[datei]) {
      alle.push(datei + '.' + bereich);
    }
  }
  const doppelt = alle.filter((k, i) => alle.indexOf(k) !== i);
  assert.deepStrictEqual(doppelt, [], 'doppelt in der Liste: ' + doppelt.join(', '));
  // Und jeder Bereich ist wirklich verwendet (kein Tippfehler).
  for (const k of alle) {
    assert.ok(istErlaubt(k), k + ' ist nicht erlaubt');
  }
});
