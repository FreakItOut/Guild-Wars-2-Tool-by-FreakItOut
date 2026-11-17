// ============================================================
// Runde 19: UX und GW2-Features (Batch 2)
// ============================================================
// Die Quelltext-Tests sichern die Verdrahtung. Die reinen
// Rechenfunktionen (Fuzzy-Suche, Gebuehren, Ruhezeiten, ICS)
// werden zusaetzlich direkt ausgefuehrt - so faellt ein
// Vorzeichen- oder Mitternachtsfehler sofort auf.
const fs = require('fs');
const path = require('path');
const test = require('node:test');
const assert = require('node:assert');
const { ladeSprache, ladeCore, ladeSettings, ladeConfig, ladeIpc, ladeMain } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');

const config = ladeConfig();
const ipc = ladeIpc();
const preload = lies('electron', 'preload.js');
const main = ladeMain();
const evplan = lies('electron', 'evplan.js');
const alerts = lies('electron', 'alerts.js');
const settings = ladeSettings();
const palette = lies('js', 'befehlspalette.js');
const jsAlerts = lies('js', 'alerts.js');
const accounts = lies('js', 'accounts.js');
const core = ladeCore();
const eventtimer = lies('js', 'eventtimer.js');
const html = lies('index.html');
const css = lies('styles.css');
const de = ladeSprache('de');
const en = ladeSprache('en');

// Eine Funktion aus dem Quelltext holen und ausfuehren. So bleiben
// die Tests nah am echten Code, ohne ein Electron-Fenster zu brauchen.
function extrahiereFunktion(quelle, name) {
  const start = quelle.indexOf('function ' + name + '(');
  assert.ok(start >= 0, 'Funktion nicht gefunden: ' + name);
  let i = quelle.indexOf('{', start);
  let tiefe = 0;
  for (; i < quelle.length; i++) {
    if (quelle[i] === '{') tiefe++;
    else if (quelle[i] === '}') {
      tiefe--;
      if (tiefe === 0) { i++; break; }
    }
  }
  const code = quelle.slice(start, i);
  return new Function('return (' + code + ')')();
}

// ---------- Befehlspalette ----------

test('1: die Befehlspalette findet Teiltreffer und Zeichenfolgen', () => {
  const punkte = extrahiereFunktion(palette, 'palettePunkte');
  assert.ok(punkte('blish hud', 'blish') > 0, 'Teiltreffer');
  assert.ok(punkte('einstellungen', 'einst') > 0, 'Wortanfang');
  assert.ok(punkte('handelsposten', 'hapo') > 0, 'Fuzzy-Zeichenfolge');
  assert.strictEqual(punkte('abc', 'xyz'), -1, 'kein Treffer');
  assert.ok(punkte('abc xyz', 'abc') > punkte('x abc', 'abc'),
    'Treffer am Anfang zaehlt mehr');
});

test('2: zuletzt benutzte Befehle werden gemerkt und zuerst gezeigt', () => {
  assert.match(palette, /gw2-palette-recent/);
  assert.match(palette, /function paletteLetzteMerken/);
  assert.match(palette, /function paletteLetzteLaden/);
  // Wichtig: Die Palette ist jetzt ein eigenes Fenster. Der
  // Eintrag hat keine eigene Funktion mehr (die kann nicht per IPC
  // geschickt werden) - gemerkt wird die ID.
  assert.match(palette, /paletteLetzteMerken\(id\)/);
  assert.match(palette, /t\('palette\.recent'\)/);
  for (const id of ['tab:', 'site:', 'own:', 'action:']) {
    assert.ok(palette.includes("'" + id + "'"), 'Eintragsart fehlt: ' + id);
  }
  assert.match(palette, /aktion\('openData'/);
  assert.match(palette, /aktion\('errorLog'/);
});

// ---------- Handelsgebuehren ----------

test('3: Listungs- und Verkaufsgebuehr werden aufgerundet', () => {
  const gebuehren = extrahiereFunktion(jsAlerts, 'tpGebuehren');
  const a = gebuehren(10000);
  assert.deepStrictEqual(a, { brutto: 10000, listung: 500, verkauf: 1000, netto: 8500 });
  const b = gebuehren(101);
  assert.strictEqual(b.listung, 6);
  assert.strictEqual(b.verkauf, 11);
  assert.strictEqual(b.netto, 84);
  const c = gebuehren(1);
  assert.strictEqual(c.listung, 1);
  assert.strictEqual(c.verkauf, 1);
  assert.strictEqual(c.netto, -1, 'bei 1 Kupfer ist das Netto negativ');
  assert.strictEqual(gebuehren(0).netto, 0);
});

test('4: der Rechner ist im Handelsreiter verdrahtet', () => {
  assert.match(jsAlerts, /function tpRechnerKarte/);
  assert.match(jsAlerts, /id="tpPreis"/);
  assert.match(jsAlerts, /id="tpMenge"/);
  assert.match(jsAlerts, /tpGebuehren\(brutto\)/);
  const browsers = lies('js', 'browsers.js');
  assert.match(browsers, /tpRechnerKarte\(\)/);
  for (const k of ['tp.title', 'tp.hint', 'tp.price', 'tp.invalid', 'tp.result']) {
    assert.ok(de[k] && en[k], k + ' fehlt in de/en');
  }
});

// ---------- Startargument-Presets ----------

test('5: Startargument-Presets werden gespeichert und geladen', () => {
  assert.match(config, /argPresets:\s*\[\]/);
  assert.match(config, /merged\.argPresets = Array\.isArray/);
  assert.match(settings, /function fuelleArgPresets/);
  assert.match(settings, /function speichereArgPresets/);
  assert.match(settings, /setConfig\(\{ argPresets: config\.argPresets \}\)/);
  for (const id of ['setArgsPresetName', 'setArgsPreset', 'btnArgsPresetSave',
    'btnArgsPresetLoad', 'btnArgsPresetDelete']) {
    assert.ok(html.includes('id="' + id + '"'), 'UI fehlt: ' + id);
  }
  for (const k of ['set.argsPresetName', 'set.argsPresetSave', 'set.argsPresetLoad',
    'set.argsPresetDelete', 'set.argsPresetSaved', 'set.argsPresetLoaded',
    'set.argsPresetDeleted', 'set.argsPresetNameMissing']) {
    assert.ok(de[k] && en[k], k + ' fehlt in de/en');
  }
});

// ---------- Konto-Tags ----------

test('6: Konto-Tags werden gespeichert, angezeigt und gesucht', () => {
  assert.match(accounts, /accTags/);
  assert.match(accounts, /const tags = Array\.from\(new Set/);
  assert.match(accounts, /notes, tags, provider/);
  assert.match(ipc, /'tags'/);
  assert.match(ipc, /acc\.tags = Array\.isArray\(d\.tags\)/);
  assert.match(ipc, /slice\(0, 10\)/);
  assert.match(core, /acc\.tags\.map/);
  assert.match(core, /Array\.isArray\(acc\.tags\)/);
  assert.ok(css.includes('.tag {'), 'Tag-CSS fehlt');
  for (const k of ['acc.tagsLabel', 'acc.tagsPlaceholder', 'acc.tagsHint']) {
    assert.ok(de[k] && en[k], k + ' fehlt in de/en');
  }
});

// ---------- Ruhezeiten ----------

test('7: Ruhezeiten erkennen auch das Fenster ueber Mitternacht', () => {
  const inQuietHours = extrahiereFunktion(config, 'inQuietHours');
  const cfg = { quietHoursEnabled: true, quietHoursFrom: '22:00', quietHoursTo: '08:00' };
  assert.strictEqual(inQuietHours(cfg, new Date(2026, 0, 1, 23, 0)), true);
  assert.strictEqual(inQuietHours(cfg, new Date(2026, 0, 2, 7, 59)), true);
  assert.strictEqual(inQuietHours(cfg, new Date(2026, 0, 2, 8, 0)), false);
  assert.strictEqual(inQuietHours(cfg, new Date(2026, 0, 2, 12, 0)), false);
  assert.strictEqual(inQuietHours(cfg, new Date(2026, 0, 2, 21, 59)), false);
  assert.strictEqual(inQuietHours({ ...cfg, quietHoursEnabled: false }, new Date(2026, 0, 1, 23, 0)), false);
  assert.strictEqual(inQuietHours({ ...cfg, quietHoursFrom: '25:00' }, new Date(2026, 0, 1, 23, 0)), false);
  // Ein normales Fenster ohne Mitternacht.
  const tags = { quietHoursEnabled: true, quietHoursFrom: '09:00', quietHoursTo: '17:00' };
  assert.strictEqual(inQuietHours(tags, new Date(2026, 0, 1, 10, 0)), true);
  assert.strictEqual(inQuietHours(tags, new Date(2026, 0, 1, 18, 0)), false);
});

test('8: Ruhezeiten gelten fuer Desktop, Discord und Welt-Bosse', () => {
  assert.match(main, /inQuietHours\(loadConfig\(\)\)/);
  assert.match(main, /quietHours: \(\) =>/);
  assert.match(ipc, /inQuietHours\(cfg\)/);
  assert.match(alerts, /inQuietHours\(cfg\)/);
  assert.match(alerts, /if \(melden\)/);
  assert.match(evplan, /ctx\.quietHours\(\)/);
  assert.match(settings, /quietHoursEnabled/);
  for (const k of ['set.quietHoursOn', 'set.quietFrom', 'set.quietTo', 'set.quietHoursHint']) {
    assert.ok(de[k] && en[k], k + ' fehlt in de/en');
  }
});

// ---------- Event-Favoriten und ICS ----------

test('9: Event-Favoriten werden gespeichert und zuerst sortiert', () => {
  assert.match(config, /eventFavorites:\s*\[\]/);
  assert.match(config, /merged\.eventFavorites = Array\.isArray/);
  assert.match(eventtimer, /function evFavoriten/);
  assert.match(eventtimer, /function istEvFavorit/);
  assert.match(eventtimer, /function toggleEvFavorit/);
  assert.match(eventtimer, /setConfig\(\{ eventFavorites/);
  assert.match(eventtimer, /const fa = istEvFavorit/);
  assert.match(eventtimer, /data-fav=/);
  for (const k of ['ev.favAdd', 'ev.favRemove']) {
    assert.ok(de[k] && en[k], k + ' fehlt in de/en');
  }
});

test('10: der ICS-Export erzeugt einen gueltigen Kalender', () => {
  const icsDatum = extrahiereFunktion(eventtimer, 'icsDatum');
  const icsTextWert = extrahiereFunktion(eventtimer, 'icsTextWert');
  assert.strictEqual(icsDatum(new Date(Date.UTC(2026, 0, 2, 3, 4, 5))), '20260102T030405Z');
  assert.strictEqual(icsTextWert('a,b;c\\d'), 'a\\,b\\;c\\\\d');
  assert.strictEqual(icsTextWert('Zeile1\nZeile2'), 'Zeile1\\nZeile2');
  assert.match(eventtimer, /BEGIN:VCALENDAR/);
  assert.match(eventtimer, /END:VCALENDAR/);
  assert.match(eventtimer, /BEGIN:VEVENT/);
  assert.match(eventtimer, /DTSTART:/);
  assert.match(eventtimer, /join\('\\r\\n'\)/);
  assert.match(eventtimer, /window\.api\.saveText\(text, 'gw2-events\.ics'\)/);
  assert.match(ipc, /ipcMain\.handle\('file:saveText'/);
  assert.match(preload, /saveText: \(text, defaultName\)/);
  assert.ok(html.includes('id="btnEvIcs"'), 'ICS-Knopf fehlt');
  for (const k of ['ev.icsButton', 'ev.icsEmpty', 'ev.icsSaved', 'ev.icsFailed',
    'ev.icsDescription', 'ev.icsSaveTitle']) {
    assert.ok(de[k] && en[k], k + ' fehlt in de/en');
  }
});

// ---------- Sprachdateien ----------

test('11: alle neuen Schluessel stehen in beiden Sprachen', () => {
  const neu = Object.keys(de).filter(k => /^(tp|set\.argsPreset|acc\.tags|ev\.(fav|ics)|palette\.(recent|openData|errorLog)|set\.quiet)/.test(k));
  assert.ok(neu.length >= 30, 'zu wenige neue Schluessel gefunden: ' + neu.length);
  for (const k of neu) {
    assert.ok(Object.prototype.hasOwnProperty.call(en, k), 'en fehlt: ' + k);
    assert.ok(String(de[k]).trim().length > 0, 'de ist leer: ' + k);
    assert.ok(String(en[k]).trim().length > 0, 'en ist leer: ' + k);
  }
});
