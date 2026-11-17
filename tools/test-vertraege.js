// ============================================================
// Vertragstests: Preload, IPC, Config, Build
// ============================================================
// Diese Tests sichern die Schnittstellen zwischen Renderer und
// Hauptprozess. Ein Tippfehler im Kanalnamen faellt sonst erst im
// Fenster auf ("No handler registered").
const fs = require('fs');
const path = require('path');
const test = require('node:test');
const assert = require('node:assert');
const { ladeConfig, ladeIpc } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');

const preload = lies('electron', 'preload.js');
const config = ladeConfig();
const ipc = ladeIpc();
const addons = lies('electron', 'addons.js');
const items = lies('electron', 'items.js');
const pkg = JSON.parse(lies('package.json'));

function alleElectronJs() {
  const liste = [];
  // Die Dateien direkt in electron/.
  for (const n of fs.readdirSync(path.join(wurzel, 'electron'))) {
    if (n.endsWith('.js')) liste.push(lies('electron', n));
  }
  // Und die in den Unterordnern (electron/launch/).
  //
  // Wichtig: Die Start-Logik wurde in Module aufgeteilt. Ohne diese
  // Zeilen wuerden die launch:*-Handler als "ohne Handler" gemeldet
  // (genau das ist passiert).
  const unterordner = path.join(wurzel, 'electron', 'launch');
  if (fs.existsSync(unterordner)) {
    for (const n of fs.readdirSync(unterordner)) {
      if (n.endsWith('.js')) {
        liste.push(fs.readFileSync(path.join(unterordner, n), 'utf8'));
      }
    }
  }
  // Und die IPC- und Config-Module.
  //
  // Wichtig: Ohne diese Zeilen werden die Handler aus electron/ipc/
  // und electron/config/ als "ohne Handler" gemeldet.
  for (const name of ['ipc', 'config']) {
    const ordner = path.join(wurzel, 'electron', name);
    if (!fs.existsSync(ordner)) continue;
    for (const n of fs.readdirSync(ordner)) {
      if (n.endsWith('.js')) {
        liste.push(fs.readFileSync(path.join(ordner, n), 'utf8'));
      }
    }
  }
  return liste;
}

test('1: jeder Preload-Kanal hat einen Handler im Hauptprozess', () => {
  const aufrufe = [...preload.matchAll(/ipcRenderer\.invoke\('([^']+)'/g)].map(m => m[1]);
  assert.ok(aufrufe.length >= 80, 'Preload hat ' + aufrufe.length + ' Kanaele');
  const handler = new Set();
  for (const quelle of alleElectronJs()) {
    for (const m of quelle.matchAll(/ipcMain\.handle\('([^']+)'/g)) handler.add(m[1]);
  }
  const fehlend = [...new Set(aufrufe)].filter(k => !handler.has(k));
  assert.deepStrictEqual(fehlend, [], 'ohne Handler: ' + fehlend.join(', '));
});

test('1b: jeder Handler wird auch aufgerufen', () => {
  // Die Umkehrung von Test 1: Ein Handler, den niemand aufruft, ist
  // toter Code - oder ein Kanal, der beim Umbenennen vergessen
  // wurde. Beides faellt hier auf.
  //
  // Wichtig: Die Handler werden ueber ALLE electron-Dateien
  // gesammelt, nicht nur ueber ipc.js. Die launch:*-Handler liegen
  // in launch.js - ein Test nur ueber ipc.js wuerde sie als
  // "fehlend" melden (genau das ist schon passiert).
  const aufrufe = new Set([...preload.matchAll(/ipcRenderer\.invoke\('([^']+)'/g)].map(m => m[1]));
  const handler = new Set();
  for (const quelle of alleElectronJs()) {
    for (const m of quelle.matchAll(/ipcMain\.handle\('([^']+)'/g)) handler.add(m[1]);
  }
  assert.ok(handler.size >= 80, 'nur ' + handler.size + ' Handler gefunden');
  const verwaist = [...handler].filter(k => !aufrufe.has(k));
  assert.deepStrictEqual(verwaist, [], 'Handler ohne Aufruf: ' + verwaist.join(', '));
  // Und die Zahlen muessen zusammenpassen.
  assert.strictEqual(handler.size, aufrufe.size,
    'Handler (' + handler.size + ') und Aufrufe (' + aufrufe.size + ') unterscheiden sich');
});

test('2: kein IPC-Kanal wird doppelt registriert', () => {
  const gesehen = new Map();
  // Wichtig: Auch die Unterordner (electron/ipc/, electron/config/,
  // electron/launch/) - dort liegen die meisten Handler.
  const dateien = [];
  for (const name of fs.readdirSync(path.join(wurzel, 'electron'))) {
    if (name.endsWith('.js')) dateien.push(['electron', name]);
    else if (fs.statSync(path.join(wurzel, 'electron', name)).isDirectory()) {
      for (const unter of fs.readdirSync(path.join(wurzel, 'electron', name))) {
        if (unter.endsWith('.js')) dateien.push([path.join('electron', name), unter]);
      }
    }
  }
  for (const [ordner, datei] of dateien) {
    const quelle = fs.readFileSync(path.join(wurzel, ordner, datei), 'utf8');
    for (const m of quelle.matchAll(/ipcMain\.handle\('([^']+)'/g)) {
      if (gesehen.has(m[1])) {
        assert.fail('Kanal ' + m[1] + ' doppelt in ' + gesehen.get(m[1])
          + ' und ' + ordner + '/' + datei);
      }
      gesehen.set(m[1], ordner + '/' + datei);
    }
  }
  assert.ok(gesehen.size >= 80, 'nur ' + gesehen.size + ' Handler');
});

test('3: die Preload-Bruecke ist schmal und ohne Roh-Zugriff', () => {
  assert.match(preload, /contextBridge\.exposeInMainWorld\('api'/);
  assert.ok(!/exposeInMainWorld\([^)]*ipcRenderer\s*[,)]/.test(preload),
    'ipcRenderer darf nicht direkt exponiert werden');
  assert.ok(!/nodeIntegration/.test(preload), 'Preload schaltet nodeIntegration nicht');
  const methoden = [...preload.matchAll(/^\s{2}([A-Za-z0-9_]+):/gm)].map(m => m[1]);
  assert.strictEqual(new Set(methoden).size, methoden.length, 'doppelte Preload-Methode');
});

test('4: die Config hat alle neuen Felder und sichere Standardwerte', () => {
  for (const key of ['activeAccountId', 'argPresets', 'eventFavorites',
    'quietHoursEnabled', 'quietHoursFrom', 'quietHoursTo']) {
    assert.ok(new RegExp('\\b' + key + ':').test(config), 'Config-Feld fehlt: ' + key);
  }
  assert.match(config, /activeAccountId:\s*''/);
  assert.match(config, /quietHoursEnabled:\s*false/);
  assert.match(config, /argPresets:\s*\[\]/);
  assert.match(config, /eventFavorites:\s*\[\]/);
  assert.match(config, /function inQuietHours\(/);
  assert.match(config, /quietHoursFrom/);
  assert.match(config, /quietHoursTo/);
});

test('5: API-Schluessel werden pro Konto verschluesselt und nie zurueckgeschrieben', () => {
  assert.match(config, /function entschluessleKonten\(/);
  assert.match(config, /function apiKeyFuer\(/);
  assert.match(ipc, /entschluessleKonten\(cfg\)/);
  assert.match(ipc, /delete kopie\.apiKey/);
  assert.match(ipc, /delete kopie\.apiKeyEnc/);
  assert.match(ipc, /acc\.apiKeyEnc = enc/);
  assert.match(ipc, /acc\.apiKeyEnc = null/);
  assert.match(ipc, /apiKeyFuer\(cfg, accountId/);
  assert.match(ipc, /apiKeyFuer\(cfg, accountId \|\| cfg\.activeAccountId\)/);
  assert.ok(!/acc\.apiKey\s*=\s*roh/.test(ipc), 'Klartext darf nicht gespeichert werden');
});

test('6: die Artikel-Suche nutzt den gebauten Index', () => {
  const indexDatei = path.join(wurzel, 'item-index.json');
  assert.ok(fs.existsSync(indexDatei), 'item-index.json fehlt');
  const index = JSON.parse(fs.readFileSync(indexDatei, 'utf8'));
  assert.ok(Array.isArray(index.items), 'Index hat items');
  assert.ok(index.items.length > 10000, 'Index ist zu klein: ' + index.items.length);
  const ewigkeit = index.items.find(x => /Ewigkeit|Eternity/i.test(String(x[1]) + String(x[2])));
  assert.ok(ewigkeit, 'Ewigkeit/Eternity fehlt im Index');
  assert.match(items, /function suche\(/);
  assert.match(items, /function ladeIndex\(/);
  assert.match(items, /items: treffer\.slice/);
  assert.match(ipc, /ipcMain\.handle\('items:search'/);
  assert.match(preload, /searchItems: \(text\)/);
  // Wichtig: Die App benutzt die komprimierte Datei. Die
  // unkomprimierte ist 4,5 MB und wuerde die App aufblaehen.
  assert.ok(pkg.build.files.includes('item-index.json.gz'), 'Index wird nicht mitgepackt');
  // Die komprimierte Datei muss auch wirklich da sein und kleiner
  // sein als die unkomprimierte.
  const gzDatei = path.join(wurzel, 'item-index.json.gz');
  assert.ok(fs.existsSync(gzDatei), 'item-index.json.gz fehlt');
  assert.ok(fs.statSync(gzDatei).size < fs.statSync(indexDatei).size / 2,
    'die komprimierte Datei ist nicht kleiner');
});

test('7: ArcDPS kommt nur von der offiziellen HTTPS-Adresse', () => {
  const arcInstall = lies('electron', 'arc-install.js');
  assert.match(arcInstall, /https:\/\/www\.deltaconnected\.com\/arcdps\/x64\/d3d11\.dll/);
  assert.ok(!/http:\/\//.test(arcInstall), 'keine unverschluesselte Adresse');
  assert.match(arcInstall, /path\.join\(bin, 'd3d11\.dll'\)/);
  assert.match(arcInstall, /showMessageBoxSync/);
  assert.match(arcInstall, /copyFileSync\(ziel, backup\)/);
  assert.match(arcInstall, /sha256\(/);
  assert.match(ipc, /ipcMain\.handle\('addons:installArc'/);
  assert.match(preload, /installArcdps: \(\)/);
});

test('8: Build trennt dist und release und veroeffentlicht mit Pruefsumme', () => {
  assert.strictEqual(pkg.build.directories.output, 'dist');
  assert.ok(pkg.build.win.target.includes('portable'));
  assert.ok(pkg.build.win.target.includes('zip'));
  assert.ok(pkg.build.win.target.includes('nsis'));
  assert.strictEqual(pkg.electronFuses.runAsNode, false);
  assert.strictEqual(pkg.electronFuses.onlyLoadAppFromAsar, true);
  assert.strictEqual(pkg.electronFuses.enableNodeOptionsEnvironmentVariable, false);
  assert.ok(fs.existsSync(path.join(wurzel, 'tools', 'veroeffentliche.js')), 'Veroeffentlichungs-Skript fehlt');
  assert.ok(fs.existsSync(path.join(wurzel, 'CHANGELOG.md')), 'CHANGELOG fehlt');
  const ver = lies('tools', 'veroeffentliche.js');
  assert.match(ver, /createHash\('sha256'\)/);
  assert.match(ver, /SHA256SUMS\.txt/);
  assert.match(ver, /release/);
});

test('9: alle Skripte, die die Oberflaeche braucht, sind vorhanden', () => {
  const html = lies('index.html');
  const skripte = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m => m[1]);
  assert.ok(skripte.length > 5, 'zu wenige Skripte');
  for (const s of skripte) {
    assert.ok(fs.existsSync(path.join(wurzel, s)), 'Skript fehlt: ' + s);
  }
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  for (const id of ['accApiKey', 'btnAccApiKeyDelete']) {
    assert.ok(ids.has(id), 'UI-Element fehlt: ' + id);
  }
  // Die Artikel-Suche wird dynamisch in den Handelsreiter gebaut.
  const alertsJs = lies('js', 'alerts.js');
  for (const id of ['itemSearch', 'btnItemSearch', 'itemSearchList']) {
    assert.ok(alertsJs.includes('id="' + id + '"'), 'UI-Element fehlt: ' + id);
  }
});
