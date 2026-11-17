// ============================================================
// Tests fuer den Einrichtungsassistenten
// ============================================================
// Der Assistent laeuft beim ersten Start automatisch: solange noch
// kein Konto angelegt ist und er nicht durchlaufen wurde.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ladeLaunch, ladeSettings, ladeConfig, ladeIpc } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');

test('der Assistent startet automatisch, solange kein Konto da ist', () => {
  const app = lies('js', 'app.js') + lies('js', 'start.js');
  assert.ok(/if \(!config\.setupDone && !\(config\.accounts \|\| \[\]\)\.length\) \{/.test(app),
    'die Bedingung fuer den Autostart gibt es');
  assert.ok(/setupOeffnen\(\)/.test(app), 'der Assistent wird geoeffnet');
});

test('der Assistent ist keine einmalige Sache', () => {
  // Wer spaeter alle Konten loescht, soll ihn nicht wieder sehen.
  const config = ladeConfig();
  assert.ok(/setupDone: false/.test(config), 'der Standard steht in der Config');
  const app = lies('js', 'app.js') + lies('js', 'start.js');
  assert.ok(/config\.setupDone/.test(app), 'der Status wird geprueft');
  const setup = lies('js', 'setup.js');
  assert.ok(/setupDone: true/.test(setup), 'und beim Abschluss gesetzt');
});

test('der Assistent hat fünf Schritte', () => {
  const html = lies('index.html');
  assert.ok(html.includes('id="setupModal"'), 'der Dialog gibt es');
  const schritte = [...html.matchAll(/class="setup-step[^"]*" data-step="(\d)"/g)].map(m => m[1]);
  assert.deepStrictEqual(schritte, ['1', '2', '3', '4', '5'], 'fünf Schritte');
  assert.ok(html.includes('id="setupExeSearch"'), 'die Suche nach dem Spiel gibt es');
  assert.ok(html.includes('id="setupBlishSearch"'), 'die Suche nach Blish gibt es');
  assert.ok(html.includes('id="setupCalibBtn"'), 'das Einmessen gibt es');
  assert.ok(html.includes('id="setupStart"'), 'der Start-Knopf gibt es');
});

test('der Assistent misst den Anmelde-Knopf ein', () => {
  // Ohne eingemessene Position kann das Tool den Anmelde-Knopf nicht
  // finden - und -autologin ist unzuverlaessig. Deshalb gehoert das
  // Einmessen in den Assistenten.
  const setup = lies('js', 'setup.js');
  assert.ok(/async function setupEinmessen/.test(setup), 'die Funktion gibt es');
  assert.ok(/calibratePlay\(pid, 'login'\)/.test(setup), 'sie misst den Anmelde-Knopf');
  assert.ok(/launchSetup\(/.test(setup),
    'GW2 wird gestartet, wenn es noch nicht laeuft');
  assert.ok(/calibratedPlay\(\)/.test(setup),
    'die Zusammenfassung zeigt den Stand der Einmessung');
  const html = lies('index.html');
  assert.ok(html.includes('setup.calibrate'), 'der Schritt ist beschriftet');
});

test('Einmessen und Einrichten teilen sich einen GW2-Start', () => {
  // GW2 wird sowieso gestartet - ein zweiter Start waere nur ein
  // zweiter Login. Das Einmessen startet GW2 deshalb selbst (im
  // Einrichtungsmodus) und das Einrichten startet es nicht nochmal.
  const setup = lies('js', 'setup.js');
  assert.ok(/if \(!pid\) \{[\s\S]*launchSetup\(konto\.id\)/.test(setup),
    'das Einmessen startet GW2, wenn es noch nicht laeuft');
  assert.ok(/const pid = Number\(window\.runningPid\) \|\| 0;\s*if \(pid\) \{[\s\S]*setup\.alreadyRunning/.test(setup),
    'das Einrichten startet kein zweites GW2');
  // Und das Konto muss schon existieren, bevor GW2 startet.
  assert.ok(/if \(_setupSchritt === 3\) \{[\s\S]*await setupSpeichern\(\)/.test(setup),
    'vor dem Einmess-Schritt wird gespeichert');
});

test('im Assistenten kann die Sprache umgeschaltet werden', () => {  const html = lies('index.html');
  assert.ok(html.includes('id="setupLang"'), 'die Sprachauswahl gibt es');
  assert.ok(html.includes('value="de"') && html.includes('value="en"'),
    'beide Sprachen sind waehlbar');
  // Sie steht am Anfang des Assistenten.
  const posAuswahl = html.indexOf('id="setupLang"');
  const posSchritte = html.indexOf('class="setup-step');
  assert.ok(posAuswahl > 0 && posAuswahl < posSchritte,
    'die Auswahl steht vor den Schritten');
  const setup = lies('js', 'setup.js');
  assert.ok(/setupLang/.test(setup), 'die Auswahl ist verdrahtet');
  assert.ok(/setLanguage\(sprache\.value\)/.test(setup), 'sie schaltet die Sprache um');
  // Nach dem Wechsel muss der Assistent neu uebersetzt werden.
  assert.ok(/setupSchrittZeigen\(_setupSchritt\)/.test(setup),
    'der Assistent wird nach dem Wechsel neu aufgebaut');
});

test('der letzte Knopf schliesst nur den Assistenten', () => {
  // Die Einrichtung passiert beim Einmessen - dort startet GW2. Der
  // letzte Knopf darf kein zweites GW2 starten.
  const setup = lies('js', 'setup.js');
  // Wichtig: der Aufruf wird abgefangen - ohne das wurde eine
  // Ablehnung still (der Knopf wirkte dann tot).
  assert.ok(/setupFertig\(\)\.catch\(/.test(setup),
    'der Knopf ruft setupFertig auf (mit Fehlerbehandlung)');
  assert.ok(/start\.addEventListener\('click'/.test(setup),
    'der Knopf ist verdrahtet');
  const fertig = setup.slice(setup.indexOf('async function setupFertig'));
  assert.ok(!/launchSetup\(/.test(fertig.slice(0, 1200)),
    'setupFertig startet kein GW2');
  const html = lies('index.html');
  assert.ok(/id="setupStart"[^>]*data-i18n="setup\.close"/.test(html),
    'der Knopf heisst "Schließen"');
});

test('der Assistent weist auf "AUTOMATISCH STARTEN" hin', () => {
  // GW2 startet nach der Anmeldung nur dann von selbst, wenn die
  // Option im Hauptmenue aktiv ist. Sie wird mit dem Konto gespeichert.
  const html = lies('index.html');
  assert.ok(html.includes('setup.step4AutoStart'), 'der Hinweis steht im Assistenten');
  assert.ok(html.includes('id="setupCalibHint"'), 'und wird nach dem Einmessen sichtbar');
  const setup = lies('js', 'setup.js');
  assert.ok(/setupCalibHint/.test(setup), 'der Hinweis wird eingeblendet');
  // Auch das Protokoll weist darauf hin, wenn GW2 laeuft.
  const launch = ladeLaunch();
  assert.ok(/logAutoStartHint\(accountId\);/.test(launch),
    'der Hinweis steht auch im Protokoll');
});

test('Blish HUD ist eine optionale Option im Assistenten', () => {
  const html = lies('index.html');
  assert.ok(html.includes('id="setupBlish"'), 'es gibt ein Feld fuer Blish');
  assert.ok(html.includes('setup.step2'), 'der Schritt heisst "Blish HUD (optional)"');
  const setup = lies('js', 'setup.js');
  assert.ok(/findBlishExe\(\)/.test(setup), 'der Assistent sucht nach Blish');
  assert.ok(/payload\.blishExe = blish/.test(setup), 'der Pfad wird gespeichert');
  // Wichtig: ohne Blish bleibt die globale Einstellung erhalten - der
  // Assistent soll sie nicht ungefragt abschalten. Und mit Blish
  // wird der Pfad vorher geprueft (ein Tippfehler stand sonst bei
  // JEDEM Start als "Pfad ungueltig" im Protokoll).
  assert.ok(/payload\.launchBlish = !!\(config && config\.launchBlish\)/.test(setup),
    'ohne Blish wird die globale Einstellung nicht abgeschaltet');
  assert.ok(/fileExists\(blish\)/.test(setup),
    'der Blish-Pfad wird geprueft');
  // Die Suche selbst
  const suche = lies('electron', 'setup.js');
  assert.ok(/async function findeBlishExe/.test(suche), 'die Suche gibt es');
  assert.ok(/Blish HUD\.exe/.test(suche), 'sie sucht nach Blish HUD.exe');
  assert.ok(/Blish\.HUD/.test(suche), 'auch im Dokumenten-Ordner');
  assert.ok(/ipcMain\.handle\('setup:findBlish'/.test(ladeIpc()),
    'der Renderer kann danach fragen');
});

test('der Assistent nennt Blish in der Zusammenfassung', () => {
  const setup = lies('js', 'setup.js');
  assert.ok(/t\('set\.blishExe'\)/.test(setup), 'Blish steht in der Zusammenfassung');
  assert.ok(/t\('setup\.noBlish'\)/.test(setup), 'und wird als optional gekennzeichnet');
});

test('das Spiel wird gesucht', () => {
  assert.ok(fs.existsSync(path.join(wurzel, 'electron', 'setup.js')), 'das Suchmodul gibt es');
  const setup = lies('electron', 'setup.js');
  assert.ok(/Gw2-64\.exe/.test(setup), 'nach der exe-Datei wird gesucht');
  assert.ok(/Program Files/.test(setup), 'die Program Files werden durchsucht');
  assert.ok(/Win32_LogicalDisk/.test(setup), 'alle Laufwerke werden beruecksichtigt');
  // Die Suche muss asynchron sein, sonst blockiert sie den Hauptprozess.
  assert.ok(/execFile\(/.test(setup), 'die Suche laeuft asynchron');
  assert.ok(/async function findeGw2Exe/.test(setup), 'die Suche ist asynchron');
});

test('der Assistent legt das erste Konto an', () => {
  const setup = lies('js', 'setup.js');
  // Das Konto wird ueber den eigenen Weg angelegt. Schickte der
  // Assistent sein komplettes Konto-Array, wuerde beim Zusammenfuehren
  // die Historie aus der Datei gewinnen - und die Einrichtung koennte
  // ein vorhandenes Konto nicht sauber anlegen.
  assert.ok(/updateAccount\(/.test(setup), 'das Konto wird angelegt');
  assert.ok(/profileFile: profil/.test(setup), 'mit der Profildatei');
  assert.ok(/launchSetup\(/.test(setup), 'GW2 startet im Einrichtungsmodus');
});

test('der Assistent ist auch von Hand zu starten', () => {
  const html = lies('index.html');
  assert.ok(html.includes('id="btnSetupWizard"'), 'der Knopf in den Einstellungen gibt es');
  const settings = ladeSettings();
  assert.ok(/btnSetupWizard/.test(settings), 'der Knopf ist verdrahtet');
  assert.ok(/setupOeffnen\(\)/.test(settings), 'er startet den Assistenten');
});
