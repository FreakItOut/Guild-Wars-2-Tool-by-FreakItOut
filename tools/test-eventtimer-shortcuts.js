// ============================================================
// Tests fuer die elfte Verbesserungsrunde
// ============================================================
//  1  "Zeichen abfragen" fragt den richtigen API-Endpunkt ab
//  2  Die Sonderfaelle (feste Spawn-Minuten) haben einen Zeitplan
//  3  Die vier fehlenden Ereignisse stehen in der Liste
//  4  Die Meldung entfaellt nur, wenn der Eventtimer sichtbar ist
//  5  Nach einem Abruffehler bleibt der letzte gute Plan da
//  6  Der Plan wird gegen die bekannten Ereignisse geprueft
//  7  Die Eventliste wird bei Zustandswechsel neu gebaut
//  8  Das Fenster fuer die Spawn-Meldung ist groesser
//  9  Strg+1 startet nichts, wenn ein Dialog offen ist
// 10  Strg+W fragt nach, bevor es verwirft
// 11  Enter speichert die Einstellungen nicht
// 12  Ein geloeschtes Konto landet im Papierkorb
// 13  Eine Sicherung laesst sich wiederherstellen
// 14  Das Fehlerprotokoll ist sichtbar
// 15  Strg+R laedt den Web-Reiter neu
// 16  Der Fenstertitel friert nicht ein
// 17  Die Webviews werden erst beim Oeffnen erzeugt
// 18  Die letzten Web-Reiter bleiben geladen
// 19  Das Diff-Rendering zerstoert den Fokus nicht
// 20  Die Heatmap rechnet die Historie nicht bei jedem Tastendruck
// 21  Ein vom Nutzer beendetes GW2 ist kein Anmeldefehler
// 22  Der GW2-Fenstertitel wird ueberprueft
// 23  Die Config hat eine Version und eine Migrationskette
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ladeSprache, ladeCore, ladeSettings, ladeConfig, ladeIpc, ladeMain } = require('./sprach-test-helfer');
const { ladeLaunch } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const de = ladeSprache('de');
const en = ladeSprache('en');

// Der Code ohne Kommentare (sonst matcht eine Pruefung den Kommentar).
function ohneKommentare(text) {
  return String(text || '').split('\n')
    .filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l))
    .join('\n');
}

// ---------- 1: die API ----------

test('1: "Zeichen abfragen" fragt den richtigen Endpunkt ab', () => {
  const api = lies('electron', 'api.js');
  // Wichtig: /v2/account liefert ein Objekt, kein Array. Damit war
  // "Zeichen abfragen" immer tot.
  assert.ok(/API_URL = 'https:\/\/api\.guildwars2\.com\/v2\/characters'/.test(api),
    'der Zeichen-Endpunkt wird benutzt');
  assert.ok(!/API_URL = 'https:\/\/api\.guildwars2\.com\/v2\/account'/.test(api),
    'der Konto-Endpunkt nicht mehr');
  assert.ok(/WELTEN_URL/.test(api), 'die Weltnamen werden geholt');
  assert.ok(/namen\.get\(Number\(c\.world\)\)/.test(api),
    'und statt der Nummer angezeigt');
});

// ---------- 2: die Sonderfaelle ----------

test('2: die Sonderfaelle haben einen Zeitplan', () => {
  const logik = lies('js', 'eventtimer-logik.js');
  assert.ok(/function spawnMinuten/.test(logik), 'es gibt die festen Spawn-Minuten');
  assert.ok(/Array\.isArray\(ev\.custom\)/.test(logik), 'sie werden benutzt');
  const daten = lies('ev-daten.js');
  for (const name of ['Tequatl the Sunless', 'Karka Queen', 'Triple Trouble Wurm']) {
    assert.ok(daten.includes(name), name + ' steht in den Daten');
  }
  // Und der Plan des Endpunkts liefert sie.
  const plan = lies('electron', 'evplan.js');
  assert.ok(/custom: Array\.isArray\(e\.custom\)/.test(plan),
    'der Plan uebernimmt die Sonderfaelle');
});

// ---------- 3: die fehlenden Ereignisse ----------

test('3: die vier fehlenden Ereignisse stehen in der Liste', () => {
  const daten = lies('ev-daten.js');
  for (const name of ['Megadestroyer', 'Triple Trouble Wurm', 'Choya Piñata', 'Nexus of Eternity']) {
    assert.ok(daten.includes(name), name + ' fehlt nicht mehr');
  }
});

// ---------- 4: die Meldung ----------

test('4: die Meldung entfaellt nur, wenn der Eventtimer sichtbar ist', () => {
  const plan = lies('electron', 'evplan.js');
  assert.ok(/eventsTabVisible/.test(plan), 'der Waelter fragt den Reiter ab');
  const main = ladeMain();
  assert.ok(/eventsTabVisible: \(\) =>/.test(main), 'der Hauptprozess liefert es');
  assert.ok(/aktiverReiter\(\) !== 'events'/.test(main),
    'nur der Eventtimer zaehlt');
  // Und der Renderer meldet den Reiter.
  const app = lies('js', 'app.js') + lies('js', 'start.js');
  assert.ok(/setActiveView/.test(app), 'der Renderer meldet den aktiven Reiter');
});

// ---------- 5: der letzte gute Plan ----------

test('5: nach einem Abruffehler bleibt der letzte gute Plan da', () => {
  const plan = lies('electron', 'evplan.js');
  const fn = plan.slice(plan.indexOf('async function holePlan'));
  assert.ok(/if \(evPlanCache && evPlanCache\.plan && Object\.keys\(evPlanCache\.plan\)\.length\)/.test(fn),
    'der alte Plan wird behalten');
  // Wichtig: der Zeitstempel darf nicht auf "jetzt" gesetzt werden -
  // sonst 15 Minuten lang kein neuer Abruf. Fuenf Minuten sind gut.
  assert.ok(/evPlanStand = Date\.now\(\) - \(EV_PLAN_MAX_AGE - 5 \* 60 \* 1000\)/.test(fn),
    'der naechste Versuch kommt in 5 Minuten');
});

// ---------- 6: die Plausibilitaet ----------

test('6: der Plan wird gegen die bekannten Ereignisse geprueft', () => {
  const plan = lies('electron', 'evplan.js');
  assert.ok(/_bekannteSchluessel/.test(plan), 'die bekannten Schluessel werden gemerkt');
  assert.ok(/passt nicht zu den bekannten Ereignissen/.test(plan),
    'und ein unpassender Plan wird abgelehnt');
});

// ---------- 7: die Eventliste ----------

test('7: die Eventliste wird bei einem Zustandswechsel neu gebaut', () => {
  const timer = lies('js', 'eventtimer.js');
  assert.ok(/_evZustand/.test(timer), 'der Zustand wird gemerkt');
  const fn = timer.slice(timer.indexOf('function tickEventliste'));
  assert.ok(/zustand !== _evZustand/.test(fn), 'und bei Aenderung neu gebaut');
  assert.ok(/zeichneEventliste\(\);/.test(fn.slice(0, 1200)), 'die Liste wird neu gezeichnet');
});

// ---------- 8: das Meldefenster ----------

test('8: das Fenster fuer die Spawn-Meldung ist groesser', () => {
  const plan = lies('electron', 'evplan.js');
  assert.ok(/alter > 300/.test(plan), 'die 90 Sekunden sind auf 5 Minuten erhoeht');
});

// ---------- 9: Strg+1 ----------

test('9: Strg+1 startet nichts, wenn ein Dialog offen ist', () => {
  const kurz = lies('js', 'shortcuts.js');
  const fn = kurz.slice(kurz.indexOf("if (e.ctrlKey && !e.altKey && !e.shiftKey && /^[1-9]$/"));
  assert.ok(/\.modal:not\(\.hidden\)/.test(fn),
    'ein offener Dialog blockiert den Start');
});

// ---------- 10: Strg+W ----------

test('10: Strg+W fragt nach, bevor es verwirft', () => {
  const kurz = lies('js', 'shortcuts.js');
  assert.ok(/dialogSchliessenMitFrage\(offen\)/.test(kurz),
    'Strg+W nutzt denselben Weg wie ESC');
  const core = ladeCore();
  assert.ok(/function dialogSchliessenMitFrage/.test(core), 'die Funktion gibt es');
  assert.ok(/msg\.discardChanges/.test(core), 'und sie fragt nach');
});

// ---------- 11: Enter ----------

test('11: Enter speichert die Einstellungen nicht', () => {
  const core = ladeCore();
  const fn = core.slice(core.indexOf("if (e.key !== 'Enter') return;"));
  assert.ok(/offen\.id === 'settingsModal'/.test(fn),
    'im Einstellungsdialog passiert bei Enter nichts');
});

// ---------- 12: der Papierkorb ----------

test('12: ein geloeschtes Konto landet im Papierkorb', () => {
  const ipc = ladeIpc();
  const del = ipc.slice(ipc.indexOf("ipcMain.handle('acc:delete'"),
    ipc.indexOf("ipcMain.handle('acc:trash'"));
  assert.ok(/acc\.deletedAt = new Date\(\)\.toISOString\(\)/.test(del),
    'das Konto wird markiert, nicht entfernt');
  assert.ok(!/cfg\.accounts = \(cfg\.accounts \|\| \[\]\)\.filter\(a => a\.id !== accountId\)/.test(del),
    'und nicht endgueltig entfernt');
  assert.ok(/ipcMain\.handle\('acc:restore'/.test(ipc), 'es gibt ein Wiederherstellen');
  assert.ok(/ipcMain\.handle\('acc:purge'/.test(ipc), 'und ein endgueltiges Loeschen');
  // Die Oberflaeche zeigt die geloeschten Konten nicht.
  const core = ladeCore();
  assert.ok(/filter\(a => !a \|\| !a\.deletedAt\)/.test(core),
    'geloeschte Konten werden nicht angezeigt');
});

// ---------- 13: die Sicherung ----------

test('13: eine Sicherung laesst sich wiederherstellen', () => {
  const ipc = ladeIpc();
  assert.ok(/ipcMain\.handle\('backup:restore'/.test(ipc), 'es gibt ein Wiederherstellen');
  assert.ok(/ipcMain\.handle\('backup:list'/.test(ipc), 'und eine Liste');
  const fn = ipc.slice(ipc.indexOf("ipcMain.handle('backup:restore'"));
  assert.ok(/nur aus dem Sicherungsordner lesen/.test(fn) || /wiederherstellen/.test(fn),
    'es wird nur aus dem Sicherungsordner gelesen');
  // Wichtig: das Wiederherstellen liegt jetzt im eigenen Modul
  // (electron/backup.js) - dort wird auch die aktuelle Config
  // gesichert, bevor sie ersetzt wird.
  const backup = lies('electron', 'backup.js');
  assert.ok(/\.vor-wiederherstellung/.test(backup),
    'die aktuelle Config wird vorher gesichert');
  assert.ok(/ziel\.startsWith\(basis/.test(backup),
    'und es wird nur aus dem Sicherungsordner gelesen');
  const settings = ladeSettings();
  assert.ok(/restoreBackup/.test(settings), 'der Knopf ist verdrahtet');
});

// ---------- 14: das Fehlerprotokoll ----------

test('14: das Fehlerprotokoll ist sichtbar', () => {
  const core = ladeCore();
  assert.ok(/window\.api\.logError/.test(core),
    'die Renderer-Fehler gehen an den Hauptprozess');
  const ipc = ladeIpc();
  assert.ok(/ipcMain\.handle\('log:errors'/.test(ipc), 'das Log kann gelesen werden');
  assert.ok(/rendererfehler\.log/.test(ipc), 'und liegt in einer Datei');
  const settings = ladeSettings();
  assert.ok(/errorLog\(\)/.test(settings), 'der Knopf zeigt es an');
  const html = lies('index.html');
  assert.ok(/id="btnErrorLog"/.test(html), 'der Knopf existiert');
});

// ---------- 15: Strg+R ----------

test('15: Strg+R laedt den Web-Reiter neu', () => {
  const kurz = lies('js', 'shortcuts.js');
  const fn = kurz.slice(kurz.indexOf("if (e.key === 'F5' ||"));
  assert.ok(/wv\.reload\(\)/.test(fn), 'der Webview wird neu geladen');
});

// ---------- 16: der Fenstertitel ----------

test('16: der Fenstertitel friert nicht ein', () => {
  const app = lies('js', 'app.js') + lies('js', 'start.js');
  const fn = app.slice(app.indexOf("if (view === 'events') startEventTimer();"));
  assert.ok(/aktualisiereTitel/.test(fn.slice(0, 600)),
    'der Titel wird auch ausserhalb des Eventtimers aktualisiert');
});

// ---------- 17: die Webviews ----------

test('17: die Webviews werden erst beim Oeffnen erzeugt', () => {
  const br = lies('js', 'browsers.js');
  const sektion = br.slice(br.indexOf('function webSektion'));
  assert.ok(/webViewElement\(tab\)/.test(br), 'die Erzeugung gibt es');
  // Aber nicht in der Sektion (sonst waeren es wieder 11 beim Start).
  assert.ok(!/karte\.appendChild\(webViewElement\(tab\)\)/.test(sektion),
    'die Sektion erzeugt keinen Webview mehr');
  assert.ok(/erzeugeWebview/.test(br), 'er wird beim Oeffnen erzeugt');
  const app = lies('js', 'app.js') + lies('js', 'start.js');
  assert.ok(/setupBrowser\(tab\.prefix, tab\.sites\)/.test(app),
    'beim Reiterwechsel');
});

// ---------- 18: der Speicher ----------

test('18: die letzten Web-Reiter bleiben geladen', () => {
  const core = ladeCore();
  assert.ok(/WEBVIEWS_IM_SPEICHER = 3/.test(core),
    'es bleiben die letzten drei geladen');
  const fn = core.slice(core.indexOf('function setzeAktivenWebview'));
  assert.ok(/_ladeReihenfolge/.test(fn), 'die Reihenfolge wird gemerkt');
  assert.ok(/zuEntladen/.test(fn), 'und die alten werden entladen');
});

// ---------- 19: der Fokus ----------

test('19: das Diff-Rendering zerstoert den Fokus nicht', () => {
  const core = ladeCore();
  const fn = core.slice(core.indexOf('function renderAccounts'));
  assert.ok(/fokusAktion/.test(fn), 'der Fokus wird gemerkt');
  assert.ok(/ziel\.focus\(\)/.test(fn), 'und wiederhergestellt');
});

// ---------- 20: die Heatmap ----------

test('20: die Heatmap rechnet die Historie nicht bei jedem Tastendruck', () => {
  const core = ladeCore();
  assert.ok(/function historieKennzahl/.test(core), 'die Kennzahl wird berechnet');
  assert.ok(/_historieCache/.test(core), 'und zwischengespeichert');
  const fn = core.slice(core.indexOf('function renderHeatmap'));
  assert.ok(/historieKennzahl\(a\)/.test(fn), 'die Heatmap benutzt sie');
  assert.ok(!/Object\.values\(a\.playHistory\)/.test(fn),
    'ohne die Historie bei jedem Tastendruck zu durchsummieren');
});

// ---------- 21: der Anmeldefehler ----------

test('21: ein vom Nutzer beendetes GW2 ist kein Anmeldefehler', () => {
  const log = lies('electron', 'gw2log.js');
  const fn = ohneKommentare(log);
  assert.ok(/code !== 1/.test(fn),
    'der Exitcode 1 (Task-Manager) ist kein Anmeldefehler');
  // Und ein selbst gestopptes Konto auch nicht.
  //
  // Wichtig: "cancelled" kommt aus dem exit-Handler. Hier gab es
  // frueher ein "l && l.cancelled" - aber in dieser Funktion gibt es
  // keine Variable "l". Das war ein ReferenceError: der
  // Hauptprozess starb bei jedem fruehen Abbruch (also bei jedem
  // Anmeldefehler) und das Local.dat der Sitzung wurde nicht als
  // Profil gesichert.
  const lau = ladeLaunch();
  assert.ok(/rep\.earlyExit && !exitInfo\.cancelled/.test(lau),
    'und ein selbst gestopptes Konto auch nicht');
  assert.ok(!/rep\.earlyExit && !\(l && l\.cancelled\)/.test(lau),
    'ohne die undefinierte Variable "l"');
  assert.ok(/cancelled: !!\(l && l\.cancelled\)/.test(lau),
    'der exit-Handler liefert das Flag mit');
});

// ---------- 22: der GW2-Titel ----------

test('22: der GW2-Fenstertitel wird ueberprueft', () => {
  const main = ladeMain();
  const fn = main.slice(main.indexOf('if (wanted && bereit)'));
  assert.ok(/istGesetzt/.test(fn), 'der gesetzte Titel wird geprueft');
  assert.ok(/r\.title && String\(r\.title\)\.indexOf\(wanted\)/.test(fn),
    'mit dem zurueckgelesenen Titel verglichen');
  // Und er wird noch einmal nachgesetzt (GW2 ueberschreibt ihn).
  assert.ok(/setTimeout\(async \(\) =>/.test(fn), 'er wird nachgesetzt');
});

// ---------- 23: die Config-Version ----------

test('23: die Config hat eine Version und eine Migrationskette', () => {
  const cfg = ladeConfig();
  assert.ok(/configVersion: \d+/.test(cfg), 'die Config traegt eine Version');
  assert.ok(/const MIGRATIONEN = \{/.test(cfg), 'es gibt eine Migrationskette');
  assert.ok(/function migriereConfig/.test(cfg), 'und eine Funktion dafuer');
  assert.ok(/migriereConfig\(parsed, merged\)/.test(cfg), 'die wird beim Lesen gerufen');
  // Und die Version wird gesetzt.
  assert.ok(/cfg\.configVersion = DEFAULT_CONFIG\.configVersion/.test(cfg),
    'die Version wird fortgeschrieben');
});
