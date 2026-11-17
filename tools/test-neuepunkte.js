// ============================================================
// Tests fuer die Verbesserungen 1 bis 9
// ============================================================
//  1  Fensterplatzierung (screen.isAvailable gibt es nicht mehr)
//  2  Die Option "Anmeldedaten eingeben" ist entfernt
//  3  migrateProfiles kopiert kein fremdes Konto
//  4  Keine toten Config-Schluessel und keine ungenutzten Exporte
//  5  Die Argumentliste gibt es nur noch einmal
//  6  API-Schluessel und Charakter werden benutzt
//  7  Das Profil hat eine Sicherung
//  8  Die Config hat eine Sicherung, die auch benutzt wird
//  9  Der Name der Profil-Datei stimmt mit der Platte ueberein
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeLaunch, ladeCore, ladeSettings, ladeConfig, ladeIpc } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');

// Eine frische Kopie von config.js - ohne den Cache aus dem Lauf davor.
function frischesConfig() {
  const p = require.resolve('../electron/config.js');
  delete require.cache[p];
  return require(p);
}

// ---------- 1: Fensterplatzierung ----------

test('1: die Monitorliste wird nicht mehr durch screen.isAvailable leer', () => {
  const q = lies('electron', 'gw2window.js');
  assert.ok(!/screen\.isAvailable\s*\(/.test(q),
    'die Pruefung auf screen.isAvailable ist entfernt');
  assert.ok(/screen\.getAllDisplays\(\)/.test(q),
    'die Monitore kommen aus getAllDisplays');
  // Und: Groesse setzen vor dem Maximieren - sonst hebt SetWindowPos
  // die Maximierung wieder auf.
  const setzen = q.indexOf('SetWindowPos');
  const max = q.indexOf("ShowWindow($script:hit, 3)");
  assert.ok(setzen > 0 && max > setzen,
    'erst die Groesse setzen, dann maximieren');
});

// ---------- 2: keine Anmeldedaten-Option ----------

test('2: die Option "Anmeldedaten eingeben" ist entfernt', () => {
  const html = lies('index.html');
  assert.ok(!html.includes('accUseCredentialLogin'),
    'die Checkbox ist aus dem Konto-Dialog entfernt');
  assert.ok(!lies('js', 'accounts.js').includes('accUseCredentialLogin'),
    'der Renderer wertet sie nicht mehr aus');
  assert.ok(!ladeLaunch().includes('useCredentialLogin'),
    'der Hauptprozess wertet sie nicht mehr aus');
  // Der Weg selbst ist weg - er war die Ursache fuer den Kontoverlust.
  assert.ok(!ladeLaunch().includes('launchWithCredentials'),
    'der eigene Startweg fuer Anmeldedaten ist entfernt');
  // Die Anmeldung laeuft jetzt ueber das Profil.
  assert.ok(/copyChecked\(pp, ld\)/.test(ladeLaunch()),
    'das Profil wird ueber das Local.dat gelegt');
});

// ---------- 3: migrateProfiles kopiert kein fremdes Konto ----------

test('3: migrateProfiles kopiert nicht die aktuelle Local.dat', () => {
  const q = ladeConfig();
  const start = q.indexOf('function migrateProfiles');
  assert.ok(start > 0, 'die Funktion gibt es');
  // Wichtig: Die Funktion wurde nach electron/config/profile.js
  // ausgelagert. Das Ende wird am naechsten "function" gefunden -
  // der alte Marker lag in einem anderen Modul.
  const rest = q.slice(start + 10);
  const ende = rest.search(/^\s*function \w+/m);
  const block = ende > 0 ? rest.slice(0, ende) : rest.slice(0, 4000);
  assert.ok(!/copyFileSync\(gw2Local, target\)/.test(block),
    'die aktuelle Local.dat wird nicht als Profil kopiert');
  assert.ok(!/Aktuelle Local\.dat als Profil/.test(block),
    'der entsprechende Hinweis ist auch weg');
});

// ---------- 4: keine toten Schluessel, keine ungenutzten Exporte ----------

test('4: veraltete Config-Schluessel werden entfernt', () => {
  const q = ladeConfig();
  assert.ok(/VERALTETE_SCHLUESSEL/.test(q), 'die Liste der alten Schluessel gibt es');
  for (const k of ['waitForUpdate', 'autoPlayDelayMs', 'allowMultiInstance',
    'playClickFX', 'playClickFY']) {
    assert.ok(q.includes("'" + k + "'"), k + ' steht in der Liste');
  }
  assert.ok(/for \(const k of VERALTETE_SCHLUESSEL\) delete merged\[k\];/.test(q),
    'die Schluessel werden beim Lesen entfernt');
});

test('4: die Module exportieren nur noch, was benutzt wird', () => {
  const dateien = ['config.js', 'gw2log.js', 'gw2window.js', 'processes.js'];
  // Der Rest ist alles andere: alle Module des Hauptprozesses und der
  // Renderer. Nur die eigene Datei des Moduls zaehlt nicht.
  const quellen = {};
  for (const d of dateien) quellen[d] = lies('electron', d);
  const alleDateien = fs.readdirSync(path.join(wurzel, 'electron'))
    .filter(f => f.endsWith('.js'))
    .map(f => lies('electron', f)).join('\n')
    // Wichtig: auch die Unterordner (electron/launch/,
    // electron/config/ und electron/ipc/). Ohne sie gelten die
    // Exporte dort als "ungenutzt".
    + fs.readdirSync(path.join(wurzel, 'electron', 'launch'))
      .filter(f => f.endsWith('.js'))
      .map(f => fs.readFileSync(path.join(wurzel, 'electron', 'launch', f), 'utf8')).join('\n')
    // Und die Config-Module (electron/config/).
    + fs.readdirSync(path.join(wurzel, 'electron', 'config'))
      .filter(f => f.endsWith('.js'))
      .map(f => fs.readFileSync(path.join(wurzel, 'electron', 'config', f), 'utf8')).join('\n')
    // Und die IPC-Module (electron/ipc/).
    + fs.readdirSync(path.join(wurzel, 'electron', 'ipc'))
      .filter(f => f.endsWith('.js'))
      .map(f => fs.readFileSync(path.join(wurzel, 'electron', 'ipc', f), 'utf8')).join('\n')
    // Und die Module des Hauptprozesses (electron/main/).
    + fs.readdirSync(path.join(wurzel, 'electron', 'main'))
      .filter(f => f.endsWith('.js'))
      .map(f => fs.readFileSync(path.join(wurzel, 'electron', 'main', f), 'utf8')).join('\n')
    + fs.readdirSync(path.join(wurzel, 'js')).filter(f => f.endsWith('.js'))
      .map(f => lies('js', f)).join('\n');

  for (const [datei, q] of Object.entries(quellen)) {
    const m = q.match(/module\.exports\s*=\s*\{([^}]*)\}/s);
    if (!m) continue;
    // Wichtig: Die Kommentare im Export-Block sind keine Exporte.
    // Ohne das wuerde "// Aus pfade.js" als Exportname gelesen.
    const namen = m[1]
      .replace(/\/\/[^\n]*/g, '')
      .split(',').map(s => s.trim().split(':')[0].trim()).filter(Boolean);
    for (const n of namen) {
      // Der eigene Export zaehlt nicht - nur die Verwendung in den
      // anderen Dateien.
      const anderswo = alleDateien.split(q).join(' ');
      assert.ok(new RegExp('\\b' + n + '\\b').test(anderswo),
        datei + ' exportiert ungenutzt: ' + n);
    }
  }
});

test('4: die unbenutzten Funktionen sind entfernt', () => {
  assert.ok(!/function gfxUpdated/.test(lies('electron', 'gw2log.js')),
    'gfxUpdated wird nirgends benutzt');
  assert.ok(!/function waitForTitle/.test(lies('electron', 'gw2window.js')),
    'waitForTitle wird nirgends benutzt');
  assert.ok(!/function readTitle/.test(lies('electron', 'gw2window.js')),
    'readTitle wird nirgends benutzt');
});

// ---------- 5: die Argumentliste gibt es nur einmal ----------

test('5: die Argumentliste gibt es nur im Hauptprozess', () => {
  assert.ok(!fs.existsSync(path.join(wurzel, 'js', 'argumente.js')),
    'die zweite Kopie im Renderer ist entfernt');
  assert.ok(!lies('index.html').includes('argumente.js'),
    'der Renderer laedt sie nicht mehr');
  const config = ladeConfig();
  assert.ok(/function pruefeArgumente/.test(config), 'die Pruefung liegt in config.js');
  assert.ok(/function splitArgs/.test(config), 'das Zerlegen liegt in config.js');
  assert.ok(/ipcMain\.handle\('args:check'/.test(ladeIpc()),
    'der Renderer fragt ueber IPC nach');
});

// ---------- 6: API-Schluessel und Charakter ----------

test('6: der API-Schluessel wird benutzt', () => {
  assert.ok(fs.existsSync(path.join(wurzel, 'electron', 'api.js')),
    'es gibt ein Modul fuer die GW2-API');
  const api = lies('electron', 'api.js');
  assert.ok(/api\.guild2\.com/.test(api), 'die API wird angesprochen');
  assert.ok(/Authorization/.test(api), 'der Schluessel wird als Bearer gesendet');
  assert.ok(/ipcMain\.handle\('api:characters'/.test(ladeIpc()),
    'der Renderer kann die Zeichen abfragen');
});

test('6: der Charakter wird gespeichert und angezeigt', () => {
  assert.ok(/accCharacter/.test(lies('index.html')), 'das Feld gibt es im Konto-Dialog');
  assert.ok(/accCharacter/.test(lies('js', 'accounts.js')), 'der Wert wird gespeichert');
  assert.ok(/acc\.character/.test(ladeCore()), 'der Charakter steht auf der Karte');
  assert.ok(/character: charName \|\| acc\.character \|\| ''/.test(ladeLaunch()),
    'die letzte Sitzung merkt sich den Charakter');
});

test('6: ein unlesbarer Schluessel wird gemeldet', () => {
  assert.ok(/function textLesbar/.test(ladeConfig()),
    'die Lesbarkeit wird geprueft');
  // Die Passwort-Info liegt in ipc.js (main.js soll klein bleiben).
  assert.ok(/lesbar:/.test(ladeIpc()),
    'die Passwort-Info meldet die Lesbarkeit');
  assert.ok(/msg\.passwordUnreadable/.test(lies('js', 'accounts.js')),
    'die Oberflaeche sagt Bescheid');
});

// ---------- 7: Sicherung des Profils ----------

test('7: das Profil hat eine Sicherung', () => {
  const q = ladeLaunch();
  assert.ok(/pp \+ '\.bak'/.test(q), 'beim Speichern wird eine Sicherung angelegt');
  assert.ok(/copyFileSync\(pp \+ '\.bak', pp\)/.test(q),
    'fehlt das Profil, wird die Sicherung benutzt');
});

// ---------- 8: Sicherung der Config ----------

test('8: eine kaputte Config wird aus der Sicherung gelesen', () => {
  const q = ladeConfig();
  assert.ok(/function leseConfigSicherung/.test(q), 'die Sicherung wird gelesen');
  assert.ok(/leseConfigSicherung\(\)/.test(q), 'und beim Lesen benutzt');
});

// ---------- 9: der Name der Profil-Datei ----------

test('9: der Name der Profil-Datei wird angepasst', () => {
  const q = ladeConfig();
  assert.ok(/function echterDateiname/.test(q), 'der echte Name wird ermittelt');
  assert.ok(/function gleicheProfileNamen/.test(q), 'die Konten werden angepasst');
  assert.ok(/gleicheProfileNamen\(cfg\)/.test(q), 'und beim Speichern aufgerufen');
});

// ---------- Blish HUD: keine Argumente ----------

test('die Blish-HUD-Argumente sind entfernt', () => {
  // Blish HUD wird ohne Argumente gestartet - die Eingabefelder
  // waren nur Ballast.
  const html = lies('index.html');
  assert.ok(!html.includes('setBlishArgs'), 'das Feld in den Einstellungen ist weg');
  assert.ok(!html.includes('accBlishArgs'), 'das Feld im Konto-Dialog ist weg');
  assert.ok(!/setBlishArgs/.test(ladeSettings()), 'der Renderer liest es nicht mehr');
  assert.ok(!/accBlishArgs/.test(lies('js', 'accounts.js')), 'der Konto-Dialog liest es nicht mehr');
  assert.ok(!/blishArgs/.test(ladeLaunch()), 'der Hauptprozess benutzt es nicht mehr');
  // Der Start von Blish bleibt erhalten - nur ohne Argumente.
  // Seit dem Auslagern steht er in launch/blishStart.js.
  const blishStart = lies('electron', 'launch', 'blishStart.js');
  assert.ok(/spawn\(o\.blishExe, \[\]/.test(blishStart),
    'Blish wird ohne Argumente gestartet');
  // Der Pfad und die Verzoegerung bleiben.
  assert.ok(/cfg\.blishExe/.test(ladeLaunch()), 'der Pfad bleibt');
  assert.ok(/cfg\.blishDelayMs/.test(ladeLaunch()), 'die Verzoegerung bleibt');
  // Alte Werte werden aus der Config entfernt.
  const config = ladeConfig();
  assert.ok(/'blishArgs'/.test(config), 'der alte Schluessel steht in der Liste');
  assert.ok(/delete acc\.blishArgs/.test(config), 'und wird bei den Konten entfernt');
});

// ---------- Verhalten der Config pruefen ----------

test('Config: der Name der Profil-Datei folgt der Platte', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cfgtest-'));
  const vorher = process.env.PORTABLE_EXECUTABLE_DIR;
  process.env.PORTABLE_EXECUTABLE_DIR = tmp;
  try {
    // Der Cache muss leer sein, damit die neue Datei gelesen wird.
    const cfgMod = frischesConfig();

    // Auf der Platte heisst die Datei anders als in der Config.
    fs.writeFileSync(path.join(tmp, 'Local - main.dat'), 'x', 'utf8');
    const cfg = {
      gw2Exe: 'x',
      accounts: [{ id: '1', name: 'Main', profileFile: 'Local - Main.dat' }],
    };
    cfgMod.saveConfig(cfg);
    const gelesen = JSON.parse(fs.readFileSync(path.join(tmp, 'config.json'), 'utf8'));
    assert.strictEqual(gelesen.accounts[0].profileFile, 'Local - main.dat',
      'der Name auf der Platte steht jetzt in der Config');
  } finally {
    if (vorher === undefined) delete process.env.PORTABLE_EXECUTABLE_DIR;
    else process.env.PORTABLE_EXECUTABLE_DIR = vorher;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Config: eine kaputte Config wird aus der Sicherung gelesen', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cfgtest2-'));
  const vorher = process.env.PORTABLE_EXECUTABLE_DIR;
  process.env.PORTABLE_EXECUTABLE_DIR = tmp;
  try {
    const cfgMod = frischesConfig();

    // Zweimal denselben Stand schreiben: beim zweiten Mal entsteht die
    // Sicherung mit demselben Inhalt.
    const stand = { gw2Exe: 'x', accounts: [{ id: '1', name: 'Main' }] };
    cfgMod.saveConfig(stand);
    cfgMod.saveConfig(stand);
    // Dann die Datei kaputt machen.
    fs.writeFileSync(path.join(tmp, 'config.json'), '{ kaputt', 'utf8');

    const cfg = cfgMod.loadConfig();
    assert.strictEqual(cfg.accounts.length, 1,
      'die Konten kommen aus der Sicherung');
    assert.strictEqual(cfg.accounts[0].name, 'Main', 'und sind vollstaendig');
  } finally {
    if (vorher === undefined) delete process.env.PORTABLE_EXECUTABLE_DIR;
    else process.env.PORTABLE_EXECUTABLE_DIR = vorher;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
