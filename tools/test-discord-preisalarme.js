// ============================================================
// Tests fuer die neuen Bereiche (a-n)
// ============================================================
// Die Tests pruefen die neuen Module direkt (Discord-Adresse,
// Preisformat) und die Verdrahtung im Quelltext. Die Bedienung selbst
// prueft tools/pruefe-neuefunktionen.js in einem echten Fenster.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');

const configModul = require('../electron/config.js');
const discord = require('../electron/discord.js');
const alerts = require('../electron/alerts.js');
const { ladeSprache, ladeCore, ladeIpc, ladeMain } = require('./sprach-test-helfer');

// ------------------------------------------------------------
// Konfiguration
// ------------------------------------------------------------
test('1: die neuen Einstellungen haben sichere Standardwerte', () => {
  const d = configModul.DEFAULT_CONFIG;
  assert.ok(d, 'DEFAULT_CONFIG wird exportiert');
  assert.strictEqual(d.webKeepAlive, 3, 'drei Web-Reiter bleiben geladen');
  assert.strictEqual(d.webUnloadMinutes, 0, 'Entladen nach Zeit ist aus');
  assert.deepStrictEqual(d.priceAlerts, [], 'keine Preisalarme vorbelegt');
  assert.strictEqual(d.discordWebhook, '', 'kein Webhook vorbelegt');
  assert.strictEqual(d.discordNotify, false, 'Discord ist aus');
  // Die Selbst-Update-Pruefung wurde entfernt. Die Schluessel duerfen
  // deshalb nicht wieder auftauchen.
  assert.ok(!('updateUrl' in d), 'keine Update-Adresse mehr');
  assert.ok(!('updateCheckOnStart' in d), 'keine Update-Pruefung mehr');
});

// ------------------------------------------------------------
// Discord
// ------------------------------------------------------------
test('5: nur echte Discord-Webhooks werden akzeptiert', () => {
  assert.ok(discord.ERLAUBT.test('https://discord.com/api/webhooks/123/abc-DEF_1'));
  assert.ok(discord.ERLAUBT.test('https://discordapp.com/api/webhooks/123/abc'));
  assert.ok(discord.ERLAUBT.test('https://ptb.discord.com/api/webhooks/123/abc'));
  assert.ok(discord.ERLAUBT.test('https://discord.com/api/v10/webhooks/123/abc'));
  assert.ok(!discord.ERLAUBT.test('http://discord.com/api/webhooks/123/abc'), 'kein http');
  assert.ok(!discord.ERLAUBT.test('https://discord.com.evil.example/api/webhooks/123/abc'), 'keine fremde Domain');
  assert.ok(!discord.ERLAUBT.test('https://example.org/api/webhooks/123/abc'), 'kein fremder Server');
  assert.ok(!discord.ERLAUBT.test('https://discord.com/api/webhooks/123/'), 'kein leerer Token');
});

test('6: Discord-Meldungen loesen keine Erwaehnungen aus', () => {
  const quelle = lies('electron', 'discord.js');
  assert.ok(/allowed_mentions:\s*\{\s*parse:\s*\[\]/s.test(quelle),
    'allowed_mentions ist leer');
  assert.ok(/content:\s*inhalt/.test(quelle), 'der Text steht im content-Feld');
});

test('7: Welt-Boss-Meldungen erreichen Discord', () => {
  assert.ok(/ctx\.discord/.test(lies('electron', 'evplan.js')), 'evplan kennt den Discord-Weg');
  assert.ok(/discord\.sendeWennAktiv/.test(ladeIpc()), 'notify:show leitet weiter');
  assert.ok(/discord:\s*\(text\)/.test(ladeMain()), 'main verdrahtet den Weg');
});

// ------------------------------------------------------------
// Preisalarme
// ------------------------------------------------------------
test('8: Preise werden lesbar dargestellt', () => {
  assert.strictEqual(alerts.goldText(0), '0 G 0 S');
  assert.strictEqual(alerts.goldText(10000), '1 G 0 S');
  assert.strictEqual(alerts.goldText(1234567), '123 G 45 S');
  assert.strictEqual(alerts.goldText(-5), '0 G 0 S');
});

test('9: die Preisalarme laufen im Hauptprozess', () => {
  const quelle = lies('electron', 'alerts.js');
  assert.ok(/10 \* 60 \* 1000/.test(quelle), 'alle 10 Minuten');
  assert.ok(/Notification/.test(quelle), 'es gibt eine Desktop-Meldung');
  assert.ok(/benachrichtigt/.test(quelle), 'jeder Treffer meldet nur einmal');
  assert.ok(/startePruefung/.test(ladeMain()), 'der Timer startet beim Start');
});

test('10: Preisalarme kommen ohne API-Schluessel aus', () => {
  // Die Preise sind oeffentlich - anders als Gold/Gems. Ein Alarm darf
  // deshalb auch ohne Schluessel funktionieren.
  const quelle = lies('electron', 'alerts.js');
  assert.ok(/commerce\/prices/.test(quelle), 'die oeffentliche Preis-API wird benutzt');
  assert.ok(!/apiKeyEnc|Authorization/.test(quelle), 'kein Schluessel noetig');
});

// ------------------------------------------------------------
// AddOns
// ------------------------------------------------------------
test('11: die AddOn-Pruefung ersetzt keine Dateien', () => {
  const quelle = lies('electron', 'addons.js');
  assert.ok(/ArcDPS/.test(quelle) && /Nexus/.test(quelle) && /Blish HUD/.test(quelle));
  assert.ok(!/copyFileSync|unlinkSync|writeFileSync|renameSync/.test(quelle),
    'es wird nichts heruntergeladen oder ersetzt');
  assert.ok(/last-modified/i.test(quelle), 'ArcDPS wird ueber das Datum verglichen');
  assert.ok(/api\.github\.com/.test(quelle), 'Blish/Nexus ueber die GitHub-API');
});

test('12: die AddOn-Karte steht im AddOn-Reiter', () => {
  assert.ok(/addonKarte/.test(lies('js', 'addons.js')));
  assert.ok(/tab\.prefix === 'addon'/.test(lies('js', 'browsers.js')));
});

// ------------------------------------------------------------
// WebView-Fehlerflut, Log-Rotation, Zoom, Speicher
// ------------------------------------------------------------
test('13: getURL() wird nur noch abgesichert aufgerufen', () => {
  const core = ladeCore();
  const browsers = lies('js', 'browsers.js');
  assert.ok(/function webviewAktuelleUrl/.test(core), 'der Helfer existiert');
  assert.ok(!/wv\.getURL\s*\?/.test(browsers), 'kein direkter getURL-Aufruf mehr');
  const treffer = (browsers.match(/webviewAktuelleUrl\(/g) || []).length;
  assert.ok(treffer >= 4, 'alle Stellen benutzen den Helfer');
});

test('14: das Fehlerprotokoll wird bei 1 MB rotiert', () => {
  const ipc = ladeIpc();
  assert.ok(/MAX_FEHLERLOG = 1024 \* 1024/.test(ipc), 'die Grenze ist 1 MB');
  assert.ok(/rotiereFehlerlog\(datei\)/.test(ipc), 'vor dem Schreiben wird rotiert');
  assert.ok(/fehlerlogPfad\(\)/.test(ipc), 'es gibt nur einen Pfad');
  assert.ok(/datei \+ '\.1'/.test(ipc), 'die alte Datei bleibt als .1');
  assert.ok(/unlinkSync\(datei \+ '\.1'\)/.test(ipc), 'beim Leeren wird .1 mit geloescht');
});

test('15: der Zoom gilt je Reiter', () => {
  const browsers = lies('js', 'browsers.js');
  assert.ok(/function zoomKey\(prefix\)/.test(browsers), 'der Schluessel kennt den Reiter');
  assert.ok(/'gw2-zoom-' \+ prefix/.test(browsers), 'eigener Schluessel je Reiter');
  assert.ok(/localStorage\.getItem\(ZOOM_KEY\)/.test(browsers), 'der alte Wert dient als Rueckfall');
  assert.ok(/setzeZoom\(tab\.prefix/.test(browsers), 'die Werkzeugleiste uebergibt den Reiter');
  assert.ok(/holeZoom\(prefix\)/.test(lies('js', 'browsers.js')));
});

test('16: die Zahl der geladenen Webviews ist einstellbar', () => {
  const core = ladeCore();
  assert.ok(/function webviewGrenze\(\)/.test(core), 'die Grenze kommt aus der Config');
  assert.ok(/config\.webKeepAlive/.test(core), 'webKeepAlive wird gelesen');
  assert.ok(/Math\.min\(6, Math\.max\(1/.test(core), 'die Grenze liegt zwischen 1 und 6');
  assert.ok(/function entladeAlteWebviews\(\)/.test(core), 'es gibt das Entladen nach Zeit');
  assert.ok(/config\.webUnloadMinutes/.test(core), 'webUnloadMinutes wird gelesen');
});

// ------------------------------------------------------------
// Einstellungen exportieren/importieren
// ------------------------------------------------------------
test('17: der Export enthaelt keine Konten und keine Schluessel', () => {
  const ipc = ladeIpc();
  const start = ipc.indexOf('function configExportInhalt()');
  assert.ok(start > 0, 'die Funktion gibt es');
  const block = ipc.slice(start, ipc.indexOf('ipcMain.handle', start));
  for (const k of ['accounts', 'apiKey', 'apiKeyEnc', 'localDatDir', 'profileDir']) {
    assert.ok(block.indexOf("'" + k + "'") >= 0, k + ' wird entfernt');
  }
  assert.ok(/theme/.test(block), 'das Design wird mit exportiert');
});

test('18: der Import uebernimmt nur bekannte Schluessel', () => {
  const ipc = ladeIpc();
  assert.ok(/Object\.keys\(DEFAULT_CONFIG\)/.test(ipc), 'die erlaubten Schluessel kommen aus der Config');
  assert.ok(/const gesperrt = \['accounts', 'apiKey', 'apiKeyEnc', 'localDatDir', 'profileDir'\]/.test(ipc),
    'Konten und Schluessel sind gesperrt');
  assert.ok(/abgebrochen/.test(ipc), 'ein Abbruch wird gemeldet');
});

test('19: die Oberflaeche hat die neuen Felder', () => {
  const html = lies('index.html');
  for (const id of ['setWebKeepAlive', 'setWebUnload',
    'setDiscordWebhook', 'setDiscordNotify', 'btnExportSettings', 'btnImportSettings',
    'btnDiscordTest', 'dashBox', 'dashRefresh',
    'btnPalette']) {
    assert.ok(html.indexOf('id="' + id + '"') >= 0, 'es gibt ' + id);
  }
  // Die Selbst-Update-Pruefung wurde entfernt - weder Balken noch
  // Felder duerfen uebrig bleiben.
  assert.ok(html.indexOf('updateBanner') < 0, 'kein Update-Balken mehr');
  assert.ok(html.indexOf('setUpdateUrl') < 0, 'kein Update-Feld mehr');
  assert.ok(html.indexOf('btnCheckUpdate') < 0, 'kein Update-Knopf mehr');
  // Diese beiden Listen entstehen erst beim Aufbau der Web-Reiter -
  // sie stehen deshalb nicht in index.html, sondern in den Modulen.
  assert.ok(lies('js', 'alerts.js').indexOf('id="alertListe"') >= 0, 'die Alarmliste entsteht im Modul');
  assert.ok(lies('js', 'addons.js').indexOf('id="addonListe"') >= 0, 'die AddOn-Liste entsteht im Modul');
});

test('20: die neuen IPC-Wege sind verdrahtet', () => {
  const preload = lies('electron', 'preload.js');
  const ipc = ladeIpc();
  const paare = [
    ['alertsStand', 'alerts:stand'],
    ['alertsAdd', 'alerts:add'],
    ['alertsRemove', 'alerts:remove'],
    ['alertsCheck', 'alerts:check'],
    ['apiDashboard', 'api:dashboard'],
    ['addonsCheck', 'addons:check'],
    ['discordTest', 'discord:test'],
    ['exportSettings', 'config:export'],
    ['importSettings', 'config:import'],
  ];
  for (const [name, kanal] of paare) {
    assert.ok(preload.indexOf(name + ':') >= 0, 'preload kennt ' + name);
    assert.ok(ipc.indexOf("'" + kanal + "'") >= 0, 'ipc kennt ' + kanal);
  }
  // Und die Update-Wege sind wirklich weg.
  assert.ok(preload.indexOf('updatesCheck') < 0, 'preload kennt kein Update mehr');
  assert.ok(ipc.indexOf('updates:check') < 0, 'ipc kennt kein Update mehr');
  assert.ok(!fs.existsSync(path.join(wurzel, 'electron', 'updates.js')), 'updates.js ist entfernt');
});

// ------------------------------------------------------------
// Befehlspalette und Aufteilung
// ------------------------------------------------------------
test('21: die Befehlspalette oeffnet mit Strg+K', () => {
  const js = lies('js', 'befehlspalette.js');
  assert.ok(/ctrlKey/.test(js) && /toLowerCase\(\) !== 'k'/.test(js), 'Strg+K ist der Weg');
  assert.ok(/paletteOeffnen/.test(js), 'es gibt das Oeffnen');
  assert.ok(/paletteSchliessen/.test(js), 'es gibt das Schliessen');
  assert.ok(/WEB_TABS/.test(js), 'Webseiten stehen in der Palette');
});

test('22: Blish ist in ein eigenes Modul gewandert', () => {
  const ipc = ladeIpc();
  assert.ok(fs.existsSync(path.join(wurzel, 'electron', 'blish.js')), 'electron/blish.js existiert');
  // Wichtig: Die Handler liegen jetzt in electron/ipc/*.js - dort ist
  // der Pfad eine Ebene hoeher ("../blish").
  assert.ok(/require\('\.\.\/blish'\)|require\('\.\/blish'\)/.test(ipc), 'ipc bindet das Modul ein');
  assert.ok(/blish\.info\(\)/.test(ipc), 'der Status kommt aus dem Modul');
  assert.ok(/blish\.profilZurueckspielen\(\)/.test(ipc), 'die Sicherung kommt aus dem Modul');
  // Wichtig: Gezaehlt wird nur die Fassade (electron/ipc.js). Die
  // Handler liegen in electron/ipc/*.js - die zaehlen nicht hier.
  const zeilen = lies('electron', 'ipc.js').split(/\r?\n/).length;
  // Runde 18 ergaenzt app:info, diag:save und die Pfad-Allowlist.
  assert.ok(zeilen < 1600, 'ipc.js ist kuerzer geworden (' + zeilen + ' Zeilen)');
  // Der frueher stille Fehler: execFile importiert, execFileSync benutzt.
  const blish = lies('electron', 'blish.js');
  assert.ok(/execFileSync/.test(blish) && /require\('child_process'\)/.test(blish));
  assert.ok(/const \{ execFileSync \}/.test(blish), 'execFileSync wird auch importiert');
});

// ------------------------------------------------------------
// Signierung
// ------------------------------------------------------------
test('23: der signierte Build ist vorbereitet', () => {
  const pkg = JSON.parse(lies('package.json'));
  assert.ok(pkg.scripts['build:sign'], 'es gibt build:sign');
  const readme = lies('README.md');
  assert.ok(/CSC_LINK/.test(readme), 'das Zertifikat wird ueber CSC_LINK gesetzt');
  assert.ok(/CSC_KEY_PASSWORD/.test(readme), 'das Passwort kommt aus der Umgebung');
  assert.ok(/nicht signiert/i.test(readme), 'die Grenze ist dokumentiert');
  assert.ok(!/BEGIN (RSA |EC )?PRIVATE KEY/.test(readme), 'kein Schluessel im Repository');
});

// ------------------------------------------------------------
// Sprache
// ------------------------------------------------------------
test('24: alle neuen Texte gibt es in beiden Sprachen', () => {
  const de = ladeSprache('de');
  const en = ladeSprache('en');
  const keys = [
    'dash.title', 'dash.noKey',
    'palette.title', 'palette.placeholder', 'palette.empty',
    'set.webKeepAlive', 'set.webUnload', 'set.settingsTransfer',
    'set.exportSettings', 'set.importSettings',
    'set.discordWebhook', 'set.discordNotify', 'set.discordTitle',
    'alerts.title', 'alerts.hint', 'alerts.hitTitle', 'alerts.unknownItem',
    'addons.title', 'addons.check', 'addons.missing', 'addons.update',
    'discord.testText',
  ];
  for (const k of keys) {
    assert.ok(de[k], 'de.json hat ' + k);
    assert.ok(en[k], 'en.json hat ' + k);
  }
});
