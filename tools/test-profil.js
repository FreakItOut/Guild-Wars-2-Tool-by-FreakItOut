// ============================================================
// Tests fuer den Profil- und Account-Uebergang
// ============================================================
// Ausgangspunkt: Beim Start mit Anmeldedaten wurde das Local.dat
// nach "Local.dat.prev" umgerÃ¤umt. Damit startete GW2 ohne
// gespeicherten Account (nur der Launcher-Bildschirm appeared mit
// "Update lÃ¤uft") und beim Beenden wurde das frische, kontofreie
// Local.dat Ã¼ber das Profil geschrieben - das Profil war danach
// verloren (65 MB mit Konto wurden zu 23 MB ohne Konto).
//
// Geprueft wird:
//   - das Local.dat wird beim Start nicht mehr weggerÃ¤umt
//   - das Profil wird Ã¼ber das Local.dat gelegt (Account-Ãœbernahme)
//   - ein kontofreies Local.dat Ã¼berschreibt kein vorhandenes Profil
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ladeLaunch, ladeSettings, ladeConfig } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const launchJs = ladeLaunch();
const configJs = ladeConfig();

// ---------- profilOhneKonto ----------

const { profilOhneKonto } = require('../electron/config.js');
const { ladeSprache } = require('./sprach-test-helfer');


test('profilOhneKonto: eine kleinere Datei gilt als kontofrei', () => {
  // Gemessene Werte: 65 MB mit Konto, 23 MB ohne.
  const mitKonto = 65594732;
  const ohneKonto = 23865928;
  assert.strictEqual(profilOhneKonto(ohneKonto, mitKonto), true,
    'eine viel kleinere Datei wird als kontofrei erkannt');
});

test('profilOhneKonto: eine gleich grosse Datei ist kein Verlust', () => {
  const groesse = 65594732;
  assert.strictEqual(profilOhneKonto(groesse, groesse), false,
    'gleiche Groesse ist kein Kontoverlust');
});

test('profilOhneKonto: eine etwas kleinere Datei wird noch akzeptiert', () => {
  // GW2 schreibt beim Beenden die Datei neu - kleine Abweichungen
  // sind normal und sollen das Speichern nicht verhindern.
  const profil = 65594732;
  assert.strictEqual(profilOhneKonto(Math.round(profil * 0.9), profil), false,
    '90 % der Profilgroesse sind noch in Ordnung');
  assert.strictEqual(profilOhneKonto(Math.round(profil * 0.5), profil), true,
    '50 % sind zu klein - der Account fehlt');
});

test('profilOhneKonto: ohne altes Profil wird nichts blockiert', () => {
  assert.strictEqual(profilOhneKonto(1000, 0), false,
    'ohne vorhandenes Profil darf gespeichert werden');
});

test('profilOhneKonto: eine leere Datei gilt als kontofrei', () => {
  assert.strictEqual(profilOhneKonto(0, 65594732), true,
    'eine leere Datei ist kein vollstaendiges Profil');
});

// ---------- Der Startweg ----------

test('beim Start wird das Local.dat nicht weggerÃ¤umt', () => {
  // Der Weg "Anmeldedaten eingeben" ist entfernt: er raeumte das
  // Local.dat weg, damit GW2 ohne Account startet. Damit war genau das
  // gespeicherte Konto weg - GW2 zeigte nur noch den Launcher mit
  // Update-Bildschirm, und beim Beenden wurde das kontofreie Local.dat
  // ueber das Profil geschrieben.
  //
  // Das Local.dat darf jetzt nur noch beim Einrichten umbenannt werden -
  // dort ist ein frischer Start gewollt.
  const umbenennungen = [...launchJs.matchAll(/renameSync\(ld, ld \+ '\.prev'\)/g)];
  assert.strictEqual(umbenennungen.length, 1,
    'das Local.dat wird nur noch beim Einrichten umbenannt');
  assert.ok(!/launchWithCredentials/.test(launchJs),
    'der Weg mit den Anmeldedaten ist entfernt');
  assert.ok(!/useCredentialLogin/.test(launchJs),
    'die Option "Anmeldedaten eingeben" wird nicht mehr ausgewertet');
});

test('der Start legt das Profil ueber das Local.dat', () => {
  // So wird der gespeicherte Account uebernommen: das Profil des Kontos
  // ersetzt das Local.dat, GW2 startet mit -autologin.
  assert.ok(/copyChecked\(pp, ld\)/.test(launchJs),
    'das Profil wird ueber das Local.dat gelegt');
  assert.ok(/profile\.loaded/.test(launchJs),
    'das Laden des Profils wird gemeldet');
});

test('beide Startwege benutzen dieselbe Regel fuer -autologin', () => {
  assert.ok(/const modus = startModus\(cfg\);/.test(launchJs),
    'der Start benutzt startModus');
});

test('startModus: der Klick ist der Normalfall, -autologin die Ausnahme', () => {
  // -autologin funktioniert unzuverlaessig. Deshalb wird der
  // Anmelde-Knopf angeklickt, sobald seine Position eingemessen ist.
  // -autologin kommt nur, wenn ausdruecklich gewuenscht.
  assert.ok(/klickStattAutologin: positionDa/.test(launchJs),
    'mit eingemessener Position wird der Knopf geklickt');
  assert.ok(/mitAutologin: !positionDa && cfg\.useAutologin === true/.test(launchJs),
    '-autologin nur ohne Position und nur auf ausdruecklichen Wunsch');
});

test('-autologin ist aus, bis es ausdruecklich eingeschaltet wird', () => {
  // Die Umstellung von "useLoginClick" (Anmelden per Klick) auf
  // "useAutologin" (mit -autologin starten).
  const fs = require('node:fs');
  const path = require('node:path');
  const config = ladeConfig();
  assert.ok(/useAutologin: false/.test(config), 'der Standard ist aus');
  // Der alte Wert muss aus der ROH-Config gelesen werden - in der
  // zusammengefassten steht "useAutologin" schon auf false.
  //
  // Wichtig: die Umstellung laeuft jetzt ueber die Migrationskette
  // (mit Versionsangabe in der Config) - nicht mehr als Einzelcode
  // verstreut im Laden.
  assert.ok(/if \(roh\.useAutologin === undefined\)/.test(config),
    'geprueft wird die Roh-Config');
  assert.ok(/cfg\.useAutologin = roh\.useLoginClick === false/.test(config),
    'wer vorher "kein Klick" hatte, bekommt -autologin');
  // Und die Config traegt eine Version.
  assert.ok(/configVersion: \d+/.test(config), 'die Config hat eine Version');
  assert.ok(/const MIGRATIONEN = \{/.test(config), 'es gibt eine Migrationskette');
  const settings = ladeSettings();
  assert.ok(/setUseAutologin/.test(settings), 'die Einstellung gibt es');
});

test('das Speichern des Profils nutzt die Pruefung auf Kontoverlust', () => {
  assert.ok(/profilOhneKonto\(neu, alt\)/.test(launchJs),
    'speichereProfil prueft, ob die Datei den Account verloren hat');
  // Wichtig: die Meldung kommt aus der Sprachdatei (Runde 13, Punkt 15).
  // Sonst stand hier ein deutscher Satz im Code - in der englischen
  // Oberflaeche stand trotzdem der deutsche Text.
  assert.ok(/tMain\('profile\.notOverwritten'\)/.test(launchJs),
    'der Nutzer wird informiert, wenn das Profil erhalten bleibt');
  const de = ladeSprache('de');
  const en = ladeSprache('en');
  assert.ok(de['profile.notOverwritten'] && en['profile.notOverwritten'],
    'die Meldung gibt es in beiden Sprachen');
  assert.ok(/\{neu\}/.test(de['profile.notOverwritten']) && /\{alt\}/.test(de['profile.notOverwritten']),
    'die Meldung nennt beide Groessen');
});

test('das Profil hat eine Sicherung', () => {
  // Beim Speichern wird die bisherige Fassung als ".bak" behalten und
  // beim Start benutzt, wenn das Profil fehlt.
  assert.ok(/pp \+ '\.bak'/.test(launchJs), 'die Sicherung des Profils wird angelegt');
  assert.ok(/fs\.copyFileSync\(pp \+ '\.bak', pp\)/.test(launchJs),
    'die Sicherung wird beim Start als Ersatz benutzt');
});

test('der Config-Code kennt die Pruefung', () => {
  assert.ok(/function profilOhneKonto\(/.test(configJs), 'profilOhneKonto ist definiert');
  assert.ok(/PROFIL_MINDEST_GROESSE/.test(configJs), 'die Schwelle ist benannt');
});
