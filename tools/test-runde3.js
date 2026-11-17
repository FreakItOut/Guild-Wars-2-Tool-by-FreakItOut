// ============================================================
// Tests fuer die dritte Verbesserungsrunde
// ============================================================
//  1  Die Seitenleiste wird nicht mehr abgeschnitten
//  2  Der Assistent kann ein zweites Konto anlegen
//  3  Die Tastenkuerzel machen, was sie versprechen
//  4  Der API-Key-Knopf behaelt sein Symbol
//  5  Der Tippfehler in der Oberflaeche ist weg
//  6  Eine fremde PID wird nicht beendet
//  7  Eine fehlgeschlagene Pruefung blockiert den Start
//  8  Ein selbst beendetes GW2 ist kein Anmeldefehler
//  9  Ein Absturz landet beim richtigen Konto
// 10  Die Fensterplatzierung rechnet die Skalierung ein
// 11  Der Assistent findet die echten Installationsorte
// 12  Der Timeout passt zur Wartezeit im Skript
// 13  Die Absturz-Erkennung laeuft auch bei einer riesigen Logdatei
// 14  Der Hauptprozess spricht die eingestellte Sprache
// 15  Der API-Schluessel erreicht die Webseiten
// 16  Das Tray kennt die Konten
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ladeSprache, ladeConfig } = require('./sprach-test-helfer');
const { ladeLaunch } = require('./sprach-test-helfer');
const { ladeMain } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const de = ladeSprache('de');
const en = ladeSprache('en');

// ---------- 1: die Seitenleiste ----------

test('1: die Seitenleiste bekommt einen Scrollbalken', () => {
  const css = lies('styles.css');
  const m = /\.sidebar\s*\{([^}]*)\}/.exec(css);
  assert.ok(m, 'die Seitenleiste gibt es');
  assert.ok(/overflow-y\s*:\s*auto/.test(m[1]),
    'die Seitenleiste scrollt: ' + m[1].replace(/\s+/g, ' '));
  assert.ok(/min-height\s*:\s*0/.test(m[1]),
    'und darf schrumpfen: ' + m[1].replace(/\s+/g, ' '));
  // Das Grid selbst muss auch schrumpfen duerfen.
  const layout = /\.layout\s*\{([^}]*)\}/.exec(css);
  assert.ok(layout && /min-height\s*:\s*0/.test(layout[1]),
    'das Layout darf schrumpfen');
});

// ---------- 2: der Assistent ----------

test('2: der Assistent kann ein zweites Konto anlegen', () => {
  const setup = lies('js', 'setup.js');
  // Die Auswahl gibt es.
  assert.ok(/id="setupKonto"/.test(lies('index.html')), 'die Kontoauswahl gibt es');
  assert.ok(/function setupKontenFuellen/.test(setup), 'die Auswahl wird gefuellt');
  // Und das Konto wird angelegt - nicht nur, wenn noch keins da ist.
  const speichern = setup.slice(setup.indexOf('async function setupSpeichern'));
  assert.ok(/updateAccount\(/.test(speichern.slice(0, 8000)),
    'das Konto wird gespeichert');
  assert.ok(!/if \(!konten\.length\)/.test(speichern.slice(0, 8000)),
    'nicht mehr nur, wenn noch kein Konto da ist');
  // Das gewaehlte Konto wird benutzt - nicht immer das erste.
  assert.ok(/function setupGewaehltesKonto/.test(setup), 'es gibt das gewaehlte Konto');
  assert.ok(/function setupArbeitsKonto/.test(setup), 'und das Arbeitskonto');
  const aufrufe = (setup.match(/setupArbeitsKonto\(\)/g) || []).length;
  assert.ok(aufrufe >= 3,
    'das Arbeitskonto wird an mehreren Stellen benutzt: ' + aufrufe);
  // Und es wird NICHT auf das erste Konto zurueckgefallen, wenn es
  // mehrere gibt - sonst wuerde beim Einmessen das Profil eines
  // fremden Kontos ueberschrieben.
  assert.ok(/konten\.length === 1 \? konten\[0\] : null/.test(setup),
    'der Rueckfall gilt nur bei genau einem Konto');
});

test('2: der Assistent nennt die neuen Texte', () => {
  for (const k of ['setup.whichAccount', 'setup.whichAccountHint', 'setup.newAccount']) {
    assert.ok(de[k], 'DE fehlt: ' + k);
    assert.ok(en[k], 'EN fehlt: ' + k);
  }
});

// ---------- 3: die Tastenkuerzel ----------

test('3: die Tastenkuerzel machen, was sie versprechen', () => {
  const sc = lies('js', 'shortcuts.js');
  // Strg+F blendet den Event-Timer ein.
  assert.ok(/tab-btn\[data-view="events"\]/.test(sc),
    'Strg+F schaltet den Event-Timer ein');
  // F5 und Strg+R werden immer abgefangen (sonst laedt die App neu).
  assert.ok(/e\.key === 'F5'/.test(sc), 'F5 wird abgefangen');
  assert.ok(/e\.key === 'r' \|\| e\.key === 'R'/.test(sc), 'Strg+R wird abgefangen');
  // Strg+W schliesst einen offenen Dialog, nicht das Fenster.
  assert.ok(/e\.key === 'w' \|\| e\.key === 'W'/.test(sc), 'Strg+W wird abgefangen');
  assert.ok(/modalSchliessen\(offen\)/.test(sc), 'und schliesst den Dialog');
  // Strg+1..9 nicht, wenn der Cursor in einem Eingabefeld steht.
  assert.ok(/test\(e\.key\) && !inFeld/.test(sc),
    'Strg+Zahl nicht im Eingabefeld');
  // Der tote mousedown-Listener ist weg.
  assert.ok(!/addEventListener\('mousedown'/.test(sc),
    'der leere mousedown-Listener ist entfernt');
});

// ---------- 4: der API-Key-Knopf ----------

test('4: der API-Key-Knopf behaelt sein Symbol', () => {
  const html = lies('index.html');
  const knopf = html.split('\n').find(l => l.includes('id="btnCopyApiKey"'));
  assert.ok(knopf, 'der Knopf gibt es');
  assert.ok(!/data-i18n="nav\.copyApiKey"/.test(knopf),
    'der Text wird nicht uebersetzt - das Symbol bliebe sonst weg');
  assert.ok(/data-i18n-title="nav\.copyApiKeyTitle"/.test(knopf),
    'der Tooltip wird uebersetzt');
});

// ---------- 5: der Tippfehler ----------

test('5: der Tippfehler ist weg', () => {
  assert.ok(!/Sufe/.test(de['setup.error']),
    'in der deutschen Meldung steht kein "Sufe" mehr');
  assert.ok(de['setup.error'].includes('Suche'), 'sondern "Suche"');
});

// ---------- 6: keine fremden Prozesse beenden ----------

test('6: eine fremde PID wird nicht beendet', () => {
  const proc = lies('electron', 'processes.js');
  assert.ok(/async function istGw2Pid/.test(proc), 'es gibt die Gegenprobe');
  assert.ok(/GW2_NAMEN/.test(proc), 'die Namen werden geprueft');
  // Die gespeicherte PID wird nicht mehr blind zurueckgegeben.
  assert.ok(!/return acc && acc\.lastPid \? Number\(acc\.lastPid\) : 0;\s*\n\s*\}\s*\n\s*\}/.test(proc),
    'die letzte PID wird nicht mehr ungeprueft verwendet');
  // Und das Beenden prueft vorher nach.
  const lau = ladeLaunch();
  const stop = lau.slice(lau.indexOf("ipcMain.handle('launch:stop'"));
  // Wichtig: GW2 wird sanft beendet (WM_CLOSE). process.kill() waere
  // ein sofortiges TerminateProcess - GW2 koennte seine Local.dat
  // nicht fertig schreiben, und das Profil des Kontos waere
  // abgeschnitten.
  const kill = stop.indexOf('stoppeGw2Sanft(pid)');
  const pruef = stop.indexOf('istGw2Pid(pid)');
  assert.ok(pruef > 0, 'das Beenden prueft den Prozessnamen');
  assert.ok(kill > pruef, 'und beendet erst danach');
  // Und das sanfte Beenden gibt es ueberhaupt.
  assert.ok(/function stoppeGw2Sanft/.test(lau), 'es gibt das sanfte Beenden');
  assert.ok(/taskkill/.test(lau), 'es schickt WM_CLOSE (taskkill ohne /F)');
});

// ---------- 7: die blockierende Pruefung ----------

test('7: eine fehlgeschlagene Pruefung blockiert den Start', () => {
  const proc = lies('electron', 'processes.js');
  assert.ok(/unsicher/.test(proc), 'der Zustand "unsicher" gibt es');
  assert.ok(/if \(s\.fehler\) return \{ laeuft: false, unsicher: true/.test(proc),
    'ein Fehler wird als unsicher gemeldet');
  // Und der Start blockiert dann.
  const lau = ladeLaunch();
  assert.ok(/if \(fremd\.unsicher\)/.test(lau), 'der Start blockiert');
  assert.ok(/err\.gw2CheckFailed/.test(lau), 'mit einer eigenen Meldung');
  assert.ok(de['err.gw2CheckFailed'] && en['err.gw2CheckFailed'],
    'die Meldung gibt es in beiden Sprachen');
});

// ---------- 8: der fruehe Ausstieg ----------

test('8: ein selbst beendetes GW2 ist kein Anmeldefehler', () => {
  const log = lies('electron', 'gw2log.js');
  assert.ok(/externBeendet/.test(log), 'ein Signal wird beruecksichtigt');
  assert.ok(/gestartet/.test(log), 'und ob GW2 ueberhaupt gestartet ist');
  // Wichtig: der Exitcode 1 gilt NICHT als Anmeldefehler. Unter
  // Windows liefert ein Beenden ueber den Task-Manager den Code 1 -
  // das war vorher ein Anmeldefehler (rote Karte, und mit Auto-Retry
  // startete das Tool GW2 von selbst neu).
  assert.ok(/earlyExit = elapsed < 45000 && !crashed && !clean && gestartet/.test(log),
    'der fruehe Ausstieg gilt nur als Anmeldefehler, wenn GW2 auch lief');
  assert.ok(/code !== 1/.test(log),
    'und nicht, wenn GW2 vom Task-Manager beendet wurde');
  // Das GFXSettings-File ist damit nicht mehr toter Code.
  assert.ok(/gfxSettingsPath\(\)/.test(log), 'die Startspur wird geprueft');
});

// ---------- 9: der Absturz beim richtigen Konto ----------

test('9: ein Absturz landet beim richtigen Konto', () => {
  const log = lies('electron', 'gw2log.js');
  assert.ok(/eigene = crashes\.filter/.test(log), 'die PID wird verglichen');
  assert.ok(/exitInfo && exitInfo\.pid/.test(log), 'die PID kommt an');
  // Und die Momentaufnahme entsteht VOR dem Start.
  const lau = ladeLaunch();
  const snap = lau.indexOf('const crashSnap = gw2log.snapshot()');
  const spawn = lau.indexOf('gw2 = spawn(cfg.gw2Exe');
  assert.ok(snap > 0 && spawn > 0, 'beides gibt es');
  assert.ok(snap < spawn, 'die Momentaufnahme liegt vor dem Start');
});

// ---------- 10: die Skalierung ----------

test('10: die Fensterplatzierung rechnet die Skalierung ein', () => {
  const win = lies('electron', 'gw2window.js');
  assert.ok(/scaleFactor/.test(win), 'die Skalierung wird gelesen');
  assert.ok(/workArea/.test(win), 'der Arbeitsbereich wird benutzt');
  assert.ok(/Math\.round\(box\.x \* skala\)/.test(win), 'und in Pixel umgerechnet');
});

// ---------- 11: die Installationsorte ----------

test('11: der Assistent findet die echten Installationsorte', () => {
  const setup = lies('electron', 'setup.js');
  for (const muster of ['ArenaNet', 'steamapps', 'Epic Games']) {
    assert.ok(setup.includes(muster), 'das Muster fehlt: ' + muster);
  }
  // Und die Suche geht tiefer als eine Ebene.
  assert.ok(/SUCHE_TIEFE/.test(setup), 'die Tiefe ist begrenzt');
  assert.ok(/async function sucheVerzeichnis/.test(setup), 'die Suche geht tiefer');
  // Der 32-Bit-Client wird auch gesucht.
  assert.ok(/Gw2\.exe/.test(setup), 'der 32-Bit-Client wird gesucht');
  // Und die Laufwerksliste wird zwischengespeichert.
  assert.ok(/_laufwerkeCache/.test(setup), 'die Laufwerksliste wird gecacht');
});

// ---------- 12: der Timeout ----------

test('12: der Timeout passt zur Wartezeit im Skript', () => {
  const auto = lies('electron', 'gw2auto.js');
  assert.ok(/windowsHide: true/.test(auto), 'das Konsolenfenster bleibt verborgen');
  assert.ok(/opts\.waitSec \* 1000 \+ 15000/.test(auto),
    'der Timeout ist laenger als die Wartezeit');
  // Und das Skript benutzt die uebergebene Wartezeit.
  const ps = lies('electron', 'scripts', 'auto.ps1');
  assert.ok(/\$maxWait \* 1000\) \/ 200/.test(ps), 'das Skript wartet so lange, wie erlaubt');
  assert.ok(!/for \(\$k = 0; \$k -lt 300; \$k\+\+\)/.test(ps),
    'die feste Wartezeit ist weg');
});

// ---------- 13: die Logdatei ----------

test('13: die Absturz-Erkennung laeuft auch bei einer riesigen Logdatei', () => {
  const log = lies('electron', 'gw2log.js');
  assert.ok(/MAX_LOG_BYTES/.test(log), 'die Lesemenge ist begrenzt');
  assert.ok(/finally\s*\{/.test(log), 'der Datei-Handle wird immer geschlossen');
  assert.ok(/gelesen/.test(log), 'die gelesene Menge wird geprueft');
});

// ---------- 14: die Sprache des Hauptprozesses ----------

test('14: der Hauptprozess spricht die eingestellte Sprache', () => {
  const main = ladeMain();
  assert.ok(/ladeMainSprache\(cfgLang\.lang \|\| 'de'\)/.test(main),
    'die Sprache kommt aus der Config');
  const i18n = lies('electron', 'i18n.js');
  assert.ok(/_fallbackTranslations/.test(i18n), 'es gibt einen Rueckfall auf Deutsch');
  assert.ok(/pruefeSprache/.test(i18n), 'der Sprachname wird geprueft');
  assert.ok(/config\.lang/.test(lies('js', 'i18n.js')),
    'der Renderer legt die Sprache in der Config ab');
  assert.ok(/lang: ''/.test(ladeConfig()), 'die Config kennt das Feld');
});

// ---------- 15: der API-Schluessel in den Webseiten ----------

test('15: der API-Schluessel erreicht die Webseiten', () => {
  const br = lies('js', 'browsers.js');
  assert.ok(/function mitApiKey/.test(br), 'es gibt die Funktion');
  assert.ok(/api_key/.test(br), 'der Schluessel wird angehaengt');
  assert.ok(/apiKey: true/.test(br), 'und die Seite ist markiert');
  assert.ok(/loadWebview\(wv, mitApiKey\(/.test(br), 'sie wird benutzt');
});

// ---------- 16: das Tray ----------

test('16: das Tray kennt die Konten', () => {
  const tray = lies('electron', 'tray.js');
  assert.ok(/tray\.accounts/.test(tray), 'die Konten stehen im Menue');
  assert.ok(/tMain\('tray\./.test(tray), 'die Texte sind uebersetzt');
  for (const k of ['tray.show', 'tray.accounts', 'tray.running', 'tray.events', 'tray.quit']) {
    assert.ok(de[k], 'DE fehlt: ' + k);
    assert.ok(en[k], 'EN fehlt: ' + k);
  }
  // Und der Renderer verarbeitet die Aktionen.
  assert.ok(/onTrayAction/.test(lies('electron', 'preload.js')), 'der Preload meldet sie');
  assert.ok(/onTrayAction/.test(lies('js', 'app.js')), 'der Renderer verarbeitet sie');
});
