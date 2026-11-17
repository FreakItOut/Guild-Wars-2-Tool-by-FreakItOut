// ============================================================
// Tests fuer die Hauspflege
// ============================================================
//  - beim Loeschen eines Kontos kann das Profil mitgeloescht werden
//  - alte Protokolldateien werden beim Start weggeraeumt
//  - der Event-Plan wird regelmaessig frisch geholt
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ladeIpc, ladeMain } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');

// ---------- 1: Profil beim Loeschen des Kontos ----------

test('beim Loeschen des Kontos wird das Profil angeboten', () => {
  const accounts = lies('js', 'accounts.js');
  assert.ok(/profileInfo\(accountId\)/.test(accounts),
    'die Groesse des Profils wird geholt');
  assert.ok(/deleteProfile\(profilName\)/.test(accounts),
    'das Profil wird geloescht');
  assert.ok(/msg\.deleteProfileWith/.test(accounts), 'es wird nachgefragt');
  // Und es wird gefragt, BEVOR endgueltig geloescht wird.
  const del = accounts.slice(accounts.indexOf("action === 'del'"));
  const frag = del.indexOf('confirm(frage)');
  const loesch = del.indexOf('deleteProfile(profilName)');
  assert.ok(frag > 0 && loesch > frag,
    'erst die Frage, dann das Loeschen');
});

test('ein Profil kann nur ueber seinen Dateinamen geloescht werden', () => {
  const ipc = ladeIpc();
  assert.ok(/path\.basename\(String\(dateiname/.test(ipc),
    'nur der Dateiname wird benutzt');
  assert.ok(/\\\.dat\$\/i\.test\(name\)/.test(ipc),
    'nur .dat-Dateien werden geloescht');
  // Die Sicherung wird mitgeloescht, sonst bleibt sie liegen.
  const block = ipc.slice(ipc.indexOf("'profile:delete'"));
  assert.ok(/name \+ '\.bak'/.test(block), 'die Sicherung kommt mit weg');
});

// ---------- 2: Protokolldateien aufräumen ----------

test('alte Protokolldateien werden beim Start weggeraeumt', () => {
  const main = ladeMain();
  assert.ok(/function raeumeProtokolle\(\)/.test(main), 'die Funktion gibt es');
  assert.ok(/raeumeProtokolle\(\);/.test(main.split('whenReady')[1] || ''),
    'sie laeuft beim Start');
  assert.ok(/PROTOKOLL_AUFBEWAHRUNG_TAGE = 30/.test(main),
    'die Aufbewahrung betraegt 30 Tage');
  // Das Alter steht im Dateinamen - nicht im Zeitstempel.
  assert.ok(/automationsprotokoll-\(\\d\{4\}\)-\(\\d\{2\}\)-\(\\d\{2\}\)/.test(main),
    'das Datum wird aus dem Dateinamen gelesen');
  // Fremde Dateien bleiben unangetastet.
  assert.ok(/if \(!m\) continue;/.test(main),
    'nur Protokolldateien werden angefasst');
});

// ---------- 3: Event-Plan frisch halten ----------

test('der Event-Plan wird nicht 60 Minuten alt', () => {
  // Der Plan liegt jetzt in electron/evplan.js.
  const ipc = ladeIpc() + lies('electron', 'evplan.js');
  assert.ok(/EV_PLAN_MAX_AGE = 15 \* 60 \* 1000/.test(ipc),
    'der Cache im Hauptprozess ist kuerzer als das Intervall');
  assert.ok(/opts && opts\.force/.test(ipc),
    'der Cache laesst sich umgehen');
  const preload = lies('electron', 'preload.js');
  assert.ok(/eventPlan: \(force\) => ipcRenderer\.invoke\('events:plan', \{ force: !!force \}\)/.test(preload),
    'der Renderer kann den Plan frisch holen');
  const timer = lies('js', 'eventtimer.js');
  assert.ok(/ladeEvPlan\(true\)/.test(timer),
    'die periodische Aktualisierung holt den Plan frisch');
  assert.ok(/async function ladeEvPlan\(frisch\)/.test(timer),
    'ladeEvPlan kann den Cache umgehen');
});
