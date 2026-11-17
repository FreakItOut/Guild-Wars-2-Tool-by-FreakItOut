// ============================================================
// Tests fuer die sechste Verbesserungsrunde
// ============================================================
//  1  Die Welt-Boss-Meldung kommt auch ohne Fenster
//  2  Bei einem laufenden Event steht das richtige Ende
//  3  Ein fehlgeschlagener Planabruf wird gemeldet
//  4  Aktualisieren und F5 holen einen frischen Plan
//  5  Der "bereits gemeldet"-Marker wird gespeichert
//  6  Die Meldung hat einen Ton und kommt nicht, wenn man hinsieht
//  8  Der Klick landet im richtigen Fenster
//  9  Erfolg wird nur gemeldet, wenn wirklich geklickt wurde
// 10  Der Mauszeiger wird zurueckgesetzt
// 11  Das Fenster wird nur einmal gesucht
// 12  Zwei gleichzeitige Starts kommen sich nicht in die Quere
// 13  Die Skripte haben eigene Namen und werden atomar geschrieben
// 14  Ein Fehler bei tasklist blockiert nicht jeden Start
// 15  Die Skripte sind DPI-faehig
// 16  Der tote UI-Automation-Block ist entfernt
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ladeSprache, ladeConfig, ladeMain } = require('./sprach-test-helfer');
const { ladeLaunch } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const de = ladeSprache('de');
const en = ladeSprache('en');

// ---------- 1: die Meldung ohne Fenster ----------

test('1: die Welt-Boss-Meldung laeuft im Hauptprozess', () => {
  const plan = lies('electron', 'evplan.js');
  assert.ok(/function pruefeSpawns/.test(plan), 'die Spawn-Pruefung gibt es');
  assert.ok(/function startW/.test(plan), 'der Waechter gibt es');
  assert.ok(/setInterval/.test(plan), 'er laeuft als Timer');
  // Der Renderer darf ihn NICHT mehr starten - dessen Timer sterben
  // mit dem Fenster.
  const app = lies('js', 'app.js') + lies('js', 'start.js');
  assert.ok(!/starteSpawnPruefung\(\)/.test(app),
    'der Renderer startet keine eigene Spawn-Pruefung');
  const timer = lies('js', 'eventtimer.js');
  assert.ok(!/function pruefeSpawnBenachrichtigung/.test(timer),
    'und hat auch keine eigene mehr');
  // Der Hauptprozess startet den Waechter.
  const main = ladeMain();
  assert.ok(/evplan\.startW/.test(main), 'der Hauptprozess startet ihn');
});

// ---------- 2: die Endzeit ----------

test('2: bei einem laufenden Event steht das Ende', () => {
  const timer = lies('js', 'eventtimer.js');
  assert.ok(/const ende = \(aktiv && beginn && e\.dauer\)/.test(timer),
    'das Ende wird berechnet');
  assert.ok(/dauerBis\(ende\)/.test(timer), 'und angezeigt');
  assert.ok(/t\('ev\.endsAt'\)/.test(timer), 'mit der Beschriftung "endet"');
});

// ---------- 3: der Fehler beim Planabruf ----------

test('3: ein fehlgeschlagener Planabruf wird gemeldet', () => {
  const timer = lies('js', 'eventtimer.js');
  assert.ok(/ev\.planFailed/.test(timer), 'die Meldung wird benutzt');
  assert.ok(/r\.fehler/.test(timer), 'der Fehler aus dem Hauptprozess wird uebernommen');
  // Und die Meldung hat einen Platzhalter fuer den Fehler.
  assert.ok(de['ev.planFailed'].includes('{error}'), 'die Meldung nennt den Fehler');
  assert.ok(en['ev.planFailed'].includes('{error}'), 'und die englische auch');
});

// ---------- 4: der frische Plan ----------

test('4: Aktualisieren und F5 holen einen frischen Plan', () => {
  const timer = lies('js', 'eventtimer.js');
  const fn = timer.slice(timer.indexOf('async function ladeEventtimer'));
  // Wichtig: "frisch" wird durchgereicht. Beim Reiterwechsel wird es
  // NICHT erzwungen - das waere ein HTTPS-Request bei jedem Klick
  // auf den Eventtimer. Der Knopf und F5 erzwingen den Abruf.
  assert.ok(/ladeEvPlan\(\!\!frisch\)/.test(fn.slice(0, 900)),
    'die Aktualisierung holt den Plan frisch');
  const app = lies('js', 'app.js') + lies('js', 'start.js');
  assert.ok(/ladeEventtimer\(true\)/.test(app),
    'der Aktualisieren-Knopf erzwingt den Abruf');
  const kurz = lies('js', 'shortcuts.js');
  assert.ok(/ladeEventtimer\(true\)/.test(kurz), 'und F5 auch');
  assert.ok(/ladeEventtimer\(false\)/.test(timer),
    'der Reiterwechsel nutzt den Cache');
});

// ---------- 5: der gespeicherte Marker ----------

test('5: der "bereits gemeldet"-Marker wird gespeichert', () => {
  const plan = lies('electron', 'evplan.js');
  assert.ok(/gemeldeteSpawns/.test(plan), 'der Marker liegt in der Config');
  assert.ok(/saveConfig/.test(plan), 'und wird gespeichert');
  // Der Renderer darf ihn nicht mehr nur im RAM halten.
  const timer = lies('js', 'eventtimer.js');
  assert.ok(!/_gemeldeteSpawns/.test(timer), 'im Renderer gibt es ihn nicht mehr');
});

// ---------- 6: Ton und Sichtbarkeit ----------

test('6: die Meldung hat einen Ton und kommt nicht, wenn man hinsieht', () => {
  const plan = lies('electron', 'evplan.js');
  assert.ok(/silent: !ton/.test(plan), 'der Ton ist abschaltbar');
  // Wichtig: die Meldung entfaellt nur, wenn der EVENTTIMER-Reiter
  // sichtbar ist. Vorher genuegte es, dass das Fenster in
  // irgendeinem Reiter vorne war - der Nutzer verpasste den Spawn,
  // weil er kurz die Konten ansah.
  assert.ok(/eventsTabVisible/.test(plan),
    'ist der Eventtimer sichtbar, gibt es keine Desktop-Meldung');
  // Und der Ton ist einstellbar.
  const html = lies('index.html');
  assert.ok(/id="setNotifySound"/.test(html), 'die Einstellung gibt es');
  assert.ok(de['set.notifySound'] && en['set.notifySound'], 'mit Texten');
});

// ---------- 8, 9, 10, 11, 15, 16: das PowerShell-Skript ----------

test('8: der Klick landet im richtigen Fenster', () => {
  const ps = lies('electron', 'scripts', 'auto.ps1');
  assert.ok(/Focus-Window \$hwnd2/.test(ps),
    'das Skript nutzt die zuverlaessige Routine');
  assert.ok(/if \(-not \$vordergrund\)/.test(ps),
    'ohne Vordergrund wird nicht geklickt');
});

test('9: Erfolg wird nur gemeldet, wenn wirklich geklickt wurde', () => {
  const ps = lies('electron', 'scripts', 'auto.ps1');
  // Der Klick-Block: nach dem "geklickt" darf kein blasses OK=true
  // mehr kommen - es muss eine Pruefung davor stehen.
  const klick = ps.slice(ps.indexOf('# --- Klicken an der eingemessenen Position ---'));
  assert.ok(/STEP=zeigerNichtImFenster/.test(klick),
    'der Zeiger muss ueber dem GW2-Fenster liegen');
  assert.ok(/OK=false/.test(klick), 'sonst wird kein Erfolg gemeldet');
  // Und das OK=true kommt erst NACH den Pruefungen.
  const posOk = klick.lastIndexOf('Say "OK=true"');
  const posPruef = klick.indexOf('STEP=zeigerNichtImFenster');
  assert.ok(posOk > posPruef,
    'der Erfolg wird erst nach der Pruefung gemeldet');
  // Und ohne Vordergrund wird gar nicht erst geklickt.
  const posKlick = klick.indexOf('mouse_event');
  const posVordergrund = klick.indexOf('if (-not $vordergrund)');
  assert.ok(posKlick > posVordergrund,
    'der Klick kommt nach der Vordergrund-Pruefung');
});

test('10: der Mauszeiger wird zurueckgesetzt', () => {
  const ps = lies('electron', 'scripts', 'auto.ps1');
  assert.ok(/GetCursorPos\(\[ref\]\$alterZeiger\)/.test(ps),
    'die alte Position wird gesichert');
  assert.ok(/SetCursorPos\(\$alterZeiger\.L, \$alterZeiger\.T\)/.test(ps),
    'und wiederhergestellt');
});

test('11: das Fenster wird nur einmal gesucht', () => {
  const ps = lies('electron', 'scripts', 'auto.ps1');
  const anzahl = (ps.match(/Find-Gw2Window \$targetPid/g) || []).length;
  assert.strictEqual(anzahl, 1,
    'Find-Gw2Window wird einmal aufgerufen (sonst 2x25s > 45s Timeout): ' + anzahl);
});

test('15: die Skripte sind DPI-faehig', () => {
  const ps = lies('electron', 'scripts', 'auto.ps1');
  assert.ok(/SetProcessDpiAwareness/.test(ps), 'auto.ps1 ist DPI-faehig');
  const win = lies('electron', 'gw2window.js');
  assert.ok(/SetProcessDpiAwareness/.test(win), 'das Fensterskript auch');
});

test('16: der tote UI-Automation-Block ist entfernt', () => {
  const ps = lies('electron', 'scripts', 'auto.ps1');
  assert.ok(!/function Get-UiaRoot/.test(ps), 'die UIA-Helfer sind weg');
  assert.ok(!/function Activate-Element/.test(ps), 'und der Rest auch');
  assert.ok(!/GW2_ACTION -eq "creds"/.test(ps), 'der Credentials-Block ist weg');
});

// ---------- 12: die Starts serialisieren ----------

test('12: zwei gleichzeitige Starts kommen sich nicht in die Quere', () => {
  const lau = ladeLaunch();
  assert.ok(/mitStartSperre/.test(lau), 'es gibt eine Start-Sperre');
  assert.ok(/async function starteKonto\(accountId\) \{\s*return await mitStartSperre/.test(lau),
    'jeder Start laeuft durch die Sperre');
  // Und die temporaere Datei hat einen eindeutigen Namen.
  const cfg = ladeConfig();
  assert.ok(/dst \+ '\.' \+ process\.pid \+ '\.tmp'/.test(cfg),
    'die tmp-Datei ist eindeutig');
});

// ---------- 13: die Skripte ----------

test('13: die Skripte haben eigene Namen und werden atomar geschrieben', () => {
  const auto = lies('electron', 'gw2auto.js');
  assert.ok(/gw2tool-auto-\$\{process\.pid\}/.test(auto),
    'auto.ps1 hat einen eigenen Namen je Prozess');
  assert.ok(/renameSync\(tmp, PS_FILE\)/.test(auto), 'und wird atomar geschrieben');
  const win = lies('electron', 'gw2window.js');
  assert.ok(/gw2tool-winact-\$\{process\.pid\}/.test(win),
    'das Fensterskript auch');
  assert.ok(/renameSync\(tmp, PS_FILE\)/.test(win), 'und wird atomar geschrieben');
});

// ---------- 14: der tasklist-Rueckfall ----------

test('14: ein Fehler bei tasklist blockiert nicht jeden Start', () => {
  const proc = lies('electron', 'processes.js');
  assert.ok(/function gw2PidsPerPowerShell/.test(proc),
    'es gibt einen Rueckfall ueber PowerShell');
  assert.ok(/Get-Process/.test(proc), 'der Rueckfall fragt die Prozesse ab');
  // Der Rueckfall wird auch benutzt.
  assert.ok(/gw2PidsPerPowerShell\(\)\.then/.test(proc),
    'und er wird bei einem tasklist-Fehler benutzt');
});
