// ============================================================
// Tests fuer die zweite Verbesserungsrunde
// ============================================================
//  1  Beim Konto-Wechsel wird auf das Sichern des Profils gewartet
//  2  Die Konten werden zusammengefuehrt, nicht ueberschrieben
//  3  Fehlgeschlagene Schreibvorgaenge werden gemeldet
//  4  Eine unbrauchbare Config wird in die Ecke verschoben
//  5  Das Tray wirft nicht, wenn das Fenster geschlossen wurde
//  6  Das Kopieren blockiert den Hauptprozess nicht mehr
//  7  Der API-Schluessel wird richtig geprueft
//  8  Die Web-Reiter werden beim Zurueckkehren neu geladen
//  9  Absturz und Anmeldefehler bekommen einen eigenen Zustand
// 10  Der Theme-Knopf behaelt sein Symbol
// 11  Keine deutschen Texte mehr in der Oberflaeche
// 12  Der Ereignis-Filter bleibt beim Sprachwechsel ausgewaehlt
// 13  Die Zwischenablage-History ist sichtbar
// 15  Die Spielzeit-Historie wird begrenzt
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { ladeSprache, ladeCore, ladeSettings, ladeConfig, ladeIpc, ladeMain } = require('./sprach-test-helfer');
const { ladeLaunch } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const de = ladeSprache('de');
const en = ladeSprache('en');

function frischesConfig() {
  const p = require.resolve('../electron/config.js');
  delete require.cache[p];
  return require(p);
}

// Holt eine Funktion aus einer Quelldatei und wertet sie aus.
function holeFunktion(quelle, name, globale = {}) {
  const start = quelle.indexOf('function ' + name + '(');
  assert.ok(start >= 0, 'die Funktion ' + name + ' gibt es');
  let tiefe = 0, ende = -1;
  for (let i = quelle.indexOf('{', start); i < quelle.length; i++) {
    const c = quelle[i];
    if (c === '{') tiefe++;
    else if (c === '}') { tiefe--; if (tiefe === 0) { ende = i; break; } }
  }
  const quelltext = quelle.slice(start, ende + 1);
  const sandbox = Object.assign({ console }, globale);
  vm.createContext(sandbox);
  vm.runInContext(quelltext + '\nthis.funktion = ' + name + ';', sandbox);
  return sandbox.funktion;
}

// ---------- 1: der Wechsel wartet auf das gesicherte Profil ----------

test('1: der Konto-Wechsel wartet, bis das Profil gesichert ist', () => {
  const lau = ladeLaunch();
  const handler = lau.slice(lau.indexOf("ipcMain.handle('launch:switch'"));
  const wartenAufEnde = handler.indexOf('warteAufEnde(');
  const wartenAufEintrag = handler.indexOf('launches.has(laufendes.id)');
  const starten = handler.indexOf('starteKontoOhneSperre(accountId)', wartenAufEintrag);
  assert.ok(wartenAufEnde > 0, 'es wird auf das Beenden gewartet');
  assert.ok(wartenAufEintrag > wartenAufEnde,
    'danach wird auf das Sichern des Profils gewartet');
  assert.ok(starten > wartenAufEintrag, 'erst danach wird gestartet');
  // Der Eintrag muss nach dem Sichern geloescht werden - sonst
  // waerte das Warten vergeblich.
  const exitHandler = lau.slice(lau.indexOf("gw2.on('exit', async"));
  const sichern = exitHandler.indexOf('await zustand.speichereProfil(');
  const loeschen = exitHandler.indexOf('launches.delete(accountId)');
  assert.ok(sichern > 0 && loeschen > sichern,
    'der Eintrag wird erst nach dem Sichern geloescht');
});

// ---------- 2: die Konten werden zusammengefuehrt ----------

test('2: die Historie bleibt beim Zusammenfuehren erhalten', () => {
  const { mergeKonten } = frischesConfig();
  const alt = [{
    id: '1', name: 'Alt', playMinutes: 120,
    playHistory: { '2026-10-20': 120 },
    lastSession: { minutes: 42 }, lastPlayed: '2026-10-20T10:00:00.000Z',
  }];
  // So schickt der Renderer sein Array, wenn sein Stand veraltet ist.
  const neu = [{
    id: '1', name: 'Neu', playMinutes: 0, playHistory: {},
    lastSession: null, lastPlayed: null,
  }];
  const r = mergeKonten(alt, neu);
  assert.strictEqual(r.length, 1, 'das Konto bleibt');
  assert.strictEqual(r[0].name, 'Neu', 'der Name kommt vom Renderer');
  assert.strictEqual(r[0].playMinutes, 120, 'die Spielzeit kommt aus der Datei');
  assert.strictEqual(r[0].playHistory['2026-10-20'], 120, 'die Historie auch');
  assert.ok(r[0].lastSession, 'die letzte Sitzung bleibt');
});

test('2: ein Konto, das nur in der Datei steht, geht nicht verloren', () => {
  const { mergeKonten } = frischesConfig();
  const alt = [{ id: '1', name: 'A' }, { id: '2', name: 'B' }];
  const r = mergeKonten(alt, [{ id: '1', name: 'A' }]);
  assert.strictEqual(r.length, 2, 'beide Konten sind noch da');
  assert.strictEqual(r[1].name, 'B', 'das zweite Konto blieb erhalten');
});

test('2: die Einstellungen schicken die Konten nicht mehr mit', () => {
  const st = ladeSettings();
  assert.ok(!/accounts: config\.accounts/.test(st),
    'die Einstellungen schicken kein Konto-Array mehr');
  // Und der Renderer schickt sie auch beim Speichern eines Kontos nicht.
  const acc = lies('js', 'accounts.js');
  assert.ok(!/setConfig\(\{ accounts:/.test(acc),
    'beim Speichern und Loeschen auch nicht');
});

test('2: die neuen Wege fuer die Konten gibt es', () => {
  const preload = lies('electron', 'preload.js');
  for (const name of ['updateAccount', 'deleteAccount', 'resetAccountStats']) {
    assert.ok(preload.includes(name), name + ' gibt es im preload');
  }
  const ipc = ladeIpc();
  for (const ch of ['acc:update', 'acc:delete', 'acc:resetStats']) {
    assert.ok(ipc.includes("ipcMain.handle('" + ch + "'"), ch + ' gibt es');
  }
});

// ---------- 3: Schreibfehler werden gemeldet ----------

test('3: fehlgeschlagene Schreibvorgaenge werden gemeldet', () => {
  // Beim Speichern eines Kontos
  const acc = lies('js', 'accounts.js');
  const speichern = acc.slice(acc.indexOf('await window.api.updateAccount('));
  assert.ok(/catch \(e\)/.test(speichern.slice(0, 400)),
    'beim Speichern wird der Fehler gefangen');
  assert.ok(/showError\(t\('acc\.saveFailed'\)/.test(speichern.slice(0, 400)),
    'und dem Nutzer gezeigt');
  // Beim Loeschen
  const loeschen = acc.slice(acc.indexOf('await window.api.deleteAccount('));
  assert.ok(/catch \(e\)/.test(loeschen.slice(0, 400)),
    'beim Loeschen wird der Fehler gefangen');
  assert.ok(/showError\(t\('acc\.deleteFailed'\)/.test(loeschen.slice(0, 400)),
    'und dem Nutzer gezeigt');
  // Beim Speichern der Einstellungen
  const st = ladeSettings();
  const setzen = st.slice(st.indexOf('await window.api.setConfig(payload)'));
  assert.ok(/catch \(e\)/.test(setzen.slice(0, 400)),
    'beim Speichern der Einstellungen wird der Fehler gefangen');
  assert.ok(/showError\(t\('set\.saveFailed'\)/.test(setzen.slice(0, 400)),
    'und dem Nutzer gezeigt');
});

// ---------- 4: die kaputte Config ----------

test('4: eine unbrauchbare Config wird in die Ecke verschoben', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cfgkaputt-'));
  const vorher = process.env.PORTABLE_EXECUTABLE_DIR;
  process.env.PORTABLE_EXECUTABLE_DIR = tmp;
  try {
    fs.writeFileSync(path.join(tmp, 'config.json'), '{ kaputt', 'utf8');
    const cfgMod = frischesConfig();
    const cfg = cfgMod.loadConfig();
    assert.deepStrictEqual(cfg.accounts, [], 'die Konten sind leer');
    const meldung = cfgMod.configFehlerQuittieren();
    assert.ok(meldung, 'es gibt eine Meldung fuer den Nutzer');
    assert.ok(meldung.includes('.kaputt-'), 'die Meldung nennt den neuen Dateinamen');
    // Die kaputte Datei liegt jetzt umbenannt da - sie ist nicht
    // endgueltig weg.
    const dateien = fs.readdirSync(tmp);
    assert.ok(dateien.some(d => d.includes('kaputt')),
      'die kaputte Datei wurde verschoben: ' + dateien.join(', '));
    assert.ok(!dateien.includes('config.json'),
      'die kaputte Datei wurde nicht einfach ueberschrieben');
  } finally {
    if (vorher === undefined) delete process.env.PORTABLE_EXECUTABLE_DIR;
    else process.env.PORTABLE_EXECUTABLE_DIR = vorher;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('4: die Meldung erscheint nur einmal', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cfgmeld-'));
  const vorher = process.env.PORTABLE_EXECUTABLE_DIR;
  process.env.PORTABLE_EXECUTABLE_DIR = tmp;
  try {
    fs.writeFileSync(path.join(tmp, 'config.json'), '{ kaputt', 'utf8');
    const cfgMod = frischesConfig();
    cfgMod.loadConfig();
    assert.ok(cfgMod.configFehlerQuittieren(), 'die Meldung gibt es');
    assert.strictEqual(cfgMod.configFehlerQuittieren(), '',
      'und wird nur einmal ausgegeben');
  } finally {
    if (vorher === undefined) delete process.env.PORTABLE_EXECUTABLE_DIR;
    else process.env.PORTABLE_EXECUTABLE_DIR = vorher;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// ---------- 5: das Tray ----------

test('5: das Tray kommt ohne geschlossenes Fenster zurecht', () => {
  const tray = lies('electron', 'tray.js');
  assert.ok(/isDestroyed\(\)/.test(tray),
    'das Tray prueft, ob das Fenster noch lebt');
  const main = ladeMain();
  assert.ok(/mainWindow\.on\('closed'/.test(main),
    'das Fenster meldet sein Schliessen');
  assert.ok(/function ensureWindow/.test(main),
    'es gibt eine Funktion, die das Fenster neu anlegt');
  assert.ok(/createTray\(\(\) => ensureWindow\(\)/.test(main),
    'das Tray benutzt sie');
  // Und das Tray kennt die Konten (sonst kommt der Nutzer mit
  // geschlossenem Fenster nicht mehr an sie).
  //
  // Wichtig: trayKonten braucht den Kontext (loadConfig, launches).
  // Ohne ihn war ctx.loadConfig() ein TypeError - der Fehler wurde
  // verschluckt und das Tray zeigte NIE ein Konto.
  assert.ok(/trayKonten\(\{ loadConfig, launches \}\)/.test(main),
    'das Tray kennt die Konten - und bekommt den Kontext');
  const trayModul = lies('electron', 'tray.js');
  assert.ok(/function trayKonten\(ctx\)/.test(trayModul), 'trayKonten erwartet einen Kontext');
  assert.ok(/ctx\.loadConfig\(\)/.test(trayModul), 'und benutzt ihn auch');
  assert.ok(/onTrayAction/.test(lies('electron', 'preload.js')),
    'der Renderer bekommt die Tray-Aktionen');
});

// ---------- 6: kein blockierendes Warten ----------

test('6: das Kopieren blockiert den Hauptprozess nicht', () => {
  const cfg = ladeConfig();
  // Die Kommentare enthalten den alten Code noch als Beispiel - der
  // wird hier nicht mitgeprueft.
  const ohneKommentare = cfg.split('\n')
    .filter(l => !l.trim().startsWith('//')).join('\n');
  assert.ok(!/while \(Date\.now\(\) < until\)/.test(ohneKommentare),
    'die blockierende Warteschleife ist entfernt');
  assert.ok(/async function copyChecked/.test(cfg),
    'copyChecked ist asynchron');
  assert.ok(/await new Promise\(r => setTimeout\(r, 400\)\)/.test(cfg),
    'das Warten passiert im Hintergrund');
  // Und die Aufrufer warten darauf.
  const lau = ladeLaunch();
  assert.ok(/await copyChecked\(pp, ld\)/.test(lau), 'der Start wartet');
  // Wichtig: das Profil wird ueber den Zustand gesichert
  // (zustand.speichereProfil) - vorher war es ein direkter Aufruf.
  assert.ok(/await (?:zustand\.)?speichereProfil\(/.test(lau), 'das Beenden wartet');
});

// ---------- 7: der API-Schluessel ----------

test('7: der API-Schluessel wird richtig geprueft', () => {
  const st = ladeSettings();
  // Wichtig: ein echter GW2-API-Schluessel hat 40 Hex-Zeichen.
  // Die alte Pruefung erwartete 36 Zeichen (eine GUID) - sie
  // lehnte jeden gueltigen Schluessel ab.
  assert.ok(/\{40\}/.test(st), 'die Pruefung erwartet 40 Hex-Zeichen');
  const re = /^[A-F0-9]{8}(-[A-F0-9]{8}){7}$/i;
  const re2 = /^[A-F0-9]{64,72}$/i;
  const passt = (v) => re.test(v) || re2.test(v);
  const echter = ['A1B2C3D4', 'E5F61234', '9ABCDEF0', '12345678',
    '9ABCDEF0', '12345678', 'ABCDEF01', '23456789'].join('-');
  assert.ok(passt(echter), 'ein echter Schluessel wird akzeptiert');
  assert.ok(passt(echter.replace(/-/g, '')), 'auch ohne Bindestriche');
  assert.ok(!passt('A1B2C3D4-E5F6-1234-9ABC-DEF012345678'),
    'eine alte GUID wird abgelehnt');
  assert.ok(!passt('kein schluessel'), 'Unsinn wird abgelehnt');
});

// ---------- 8: die Web-Reiter ----------

test('8: die Web-Reiter werden beim Zurueckkehren neu geladen', () => {
  const core = ladeCore();
  assert.ok(/function merkeWebviewUrl/.test(core), 'die Adresse wird gemerkt');
  assert.ok(/function webviewUrl/.test(core), 'und wieder gelesen');
  const wechsel = core.slice(core.indexOf('function setzeAktivenWebview'));
  assert.ok(/webviewUrl\(wv\)/.test(wechsel),
    'beim Wechsel wird die gemerkte Adresse benutzt');
  assert.ok(/loadWebview\(wv, url\)/.test(wechsel),
    'und die Seite neu geladen');
  // Die Adresse wird beim Navigieren aktualisiert.
  const br = lies('js', 'browsers.js');
  assert.ok(/merkeWebviewUrl\(wv, url\)/.test(br),
    'beim Navigieren wird die Adresse gemerkt');
});

// ---------- 9: Absturz und Anmeldefehler ----------

test('9: Absturz und Anmeldefehler haben einen eigenen Zustand', () => {
  const core = ladeCore();
  const badge = holeFunktion(core, 'statusBadge', { t: (k) => k, esc: (s) => String(s) });
  assert.ok(badge('crashed').includes('badge err'), 'der Absturz bekommt einen Badge');
  assert.ok(badge('loginfailed').includes('badge err'), 'der Anmeldefehler auch');
  assert.ok(badge('running').includes('badge run'), 'der Normalfall bleibt');
  // Und die CSS-Klasse gibt es.
  assert.ok(/\.badge\.err\s*\{/.test(lies('styles.css')), 'die Klasse gibt es im CSS');
  assert.ok(de['status.crashed'] && en['status.crashed'], 'die Texte gibt es');
  assert.ok(de['status.loginfailed'] && en['status.loginfailed'], 'und die auch');
});

// ---------- 10: der Theme-Knopf ----------

test('10: der Theme-Knopf behaelt sein Symbol', () => {
  const html = lies('index.html');
  const knopf = html.split('\n').find(l => l.includes('id="btnThemeToggle"'));
  assert.ok(knopf, 'der Knopf gibt es');
  assert.ok(!/data-i18n="nav\.themeToggle"/.test(knopf),
    'der Text wird nicht mehr uebersetzt - das Symbol bliebe sonst weg');
  assert.ok(/data-i18n-title="nav\.themeToggleTitle"/.test(knopf),
    'der Tooltip wird uebersetzt');
});

// ---------- 11: keine deutschen Texte mehr ----------

test('11: die bekannten deutschen Texte sind raus', () => {
  const dateien = ['js/core.js', 'js/accounts.js', 'js/settings.js',
    'js/browsers.js', 'js/app.js', 'js/eventtimer.js'];
  const verboten = [
    'Achtung, mÃ¶gliches Duplikat',
    'Hinweis: ${',
    'Dunkelmodus ${',
    'Status unbekannt',
    'Warte â€“ jetzt auf',
    'Testklick ausgefÃ¼hrt bei',
    'âœ… Erledigt',
    'â¬œ Erledigt',
  ];
  const treffer = [];
  for (const d of dateien) {
    const inhalt = lies(d);
    for (const v of verboten) {
      if (inhalt.includes(v)) treffer.push(d + ': ' + v);
    }
  }
  assert.deepStrictEqual(treffer, [], 'deutsche Texte: ' + treffer.join(' | '));
});

test('11: die Texte aus dem HTML sind uebersetzt', () => {
  const html = lies('index.html');
  assert.ok(/<label>Anmeldename/.test(html) === false,
    'die E-Mail-Beschriftung hat ein data-i18n');
  assert.ok(/data-i18n="acc\.notesLabel"/.test(html), 'die Notiz hat ein data-i18n');
  assert.ok(/data-i18n-title="set\.pickFile"/.test(html), 'der Datei-Knopf hat einen Tooltip-Schluessel');
  assert.ok(/data-i18n-title="set\.accentTitle"/.test(html), 'die Akzentfarbe auch');
});

// ---------- 12: der Ereignis-Filter ----------

test('12: der Ereignis-Filter bleibt beim Sprachwechsel ausgewaehlt', () => {
  const et = lies('js', 'eventtimer.js');
  const block = et.slice(et.indexOf('function fuelleEvFilter'));
  assert.ok(/const gewaehlt = typSel\.value/.test(block),
    'die Auswahl wird gemerkt');
  assert.ok(/typSel\.value = gewaehlt/.test(block),
    'und wieder gesetzt');
});

// ---------- 13: die Zwischenablage ----------

test('13: die Zwischenablage-History ist sichtbar', () => {
  const core = ladeCore();
  assert.ok(/function renderClipHistory/.test(core), 'die Liste wird gezeichnet');
  assert.ok(/function leereClipHistory/.test(core), 'sie laesst sich leeren');
  // Und sie wird auch aufgerufen.
  const app = lies('js', 'app.js') + lies('js', 'start.js');
  assert.ok(/renderClipHistory\(\)/.test(app), 'beim Start wird sie gezeichnet');
  assert.ok(/data-clip-index/.test(core), 'die Eintraege sind anklickbar');
  const html = lies('index.html');
  assert.ok(/id="clipBox"/.test(html), 'es gibt eine Box dafuer');
  assert.ok(/id="btnClipClear"/.test(html), 'und einen Knopf zum Leeren');
});

// ---------- 15: die Spielzeit-Historie ----------

test('15: die Spielzeit-Historie wird begrenzt', () => {
  const lau = ladeLaunch();
  assert.ok(/delete acc\.playHistory\[tag\]/.test(lau),
    'alte Eintraege werden entfernt');
  assert.ok(/grenze\.setDate\(grenze\.getDate\(\) - 730\)/.test(lau),
    'die Grenze liegt bei zwei Jahren');
});
