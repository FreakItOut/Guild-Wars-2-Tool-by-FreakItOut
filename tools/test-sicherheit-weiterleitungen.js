// ============================================================
// Tests fuer die dreizehnte Verbesserungsrunde
// ============================================================
//  1  Der Papierkorb und die Sicherung ohne prompt()
//  2  openExternal prueft das Schema
//  3  Die Navigationsbremse gilt auch fuer Weiterleitungen
//  4  Die Webviews laufen sandboxed
//  5  Die CSP ist enger
//  6  Nur echte Subdomains duerfen bleiben
//  7  Die Downloads landen im eigenen Ordner
//  8  Der Ladevorgang wird abgesichert
//  9  Der Startfehler wird sichtbar
// 10  Der Dateiname wird bereinigt
// 11  Der Profilname wird geprueft
// 12  Die Sperre merkt sich auch den Programm-Pfad
// 13  Der Anbieter steht nicht doppelt auf der Karte
// 14  Die Ueberschriften der Web-Reiter sind sichtbar
// 15  Die deutschen Halbsaetze sind raus
// 16  Die letzten festen Texte haben Schluessel
// 17  Die API-Schluessel-Laenge und die Mehrzahl stimmen
// 18  Der Speichern-Knopf wird waehrend des Speicherns deaktiviert
// 19  Die Oberflaechentests melden ihren Fehler
// 20  Die Skripte mit Netz oder Rechner laufen nur von Hand
// 21  Die README erklaert Datenordner, Papierkorb und Sicherung
// 22  Electron ist nicht mehr auf dem alten Stand
// 23  Die ArenaNet.log wird gekuerzt
// 24  Die PowerShell-Skripte bekommen ein BOM
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ladeSprache, ladeCore, ladeSettings, ladeIpc, ladeMain } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const de = ladeSprache('de');
const en = ladeSprache('en');

function ohneKommentare(text) {
  return String(text || '').split('\n')
    .filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l))
    .join('\n');
}

// ---------- 1: kein prompt() ----------

test('1: der Papierkorb und die Sicherung kommen ohne prompt() aus', () => {
  // Wichtig: Electron hat KEIN prompt() - es wirft "prompt() is not
  // supported". Beide Wege landeten dadurch im catch: ein geloeschtes
  // Konto war nicht wiederherstellbar.
  const jsDir = path.join(wurzel, 'js');
  for (const f of fs.readdirSync(jsDir).filter(x => x.endsWith('.js'))) {
    const quelle = ohneKommentare(lies('js', f));
    assert.ok(!/\bprompt\s*\(/.test(quelle),
      'js/' + f + ' benutzt kein prompt() mehr');
  }
  const html = lies('index.html');
  assert.ok(/id="setBackupListe"/.test(html), 'die Sicherung hat ein Listenfeld');
  assert.ok(/id="setTrashListe"/.test(html), 'der Papierkorb hat ein Listenfeld');
  const settings = ladeSettings();
  assert.ok(/getElementById\('setBackupListe'\)/.test(settings),
    'die Sicherung liest das Listenfeld');
  assert.ok(/getElementById\('setTrashListe'\)/.test(settings),
    'der Papierkorb liest das Listenfeld');
  assert.ok(/function fuelleAuswahllisten\(\)/.test(settings),
    'die Listen werden gefuellt');
  assert.ok(/listBackups\(\)/.test(settings) && /listTrash\(\)/.test(settings),
    'die Listen kommen aus dem Hauptprozess');
  // Und die Rueckfrage vor dem Wiederherstellen.
  assert.ok(/set\.restoreBackupConfirm/.test(settings),
    'vor dem Wiederherstellen wird nachgefragt');
});

// ---------- 2: openExternal ----------

test('2: openExternal laesst nur http(s) zu', () => {
  const ipc = ladeIpc();
  const i = ipc.indexOf("ipcMain.handle('shell:openExternal'");
  assert.ok(i > 0, 'der Handler gibt es');
  const block = ipc.slice(i, i + 900);
  assert.ok(/\^https\?:\\\/\\\//.test(block),
    'das Schema wird geprueft - ein "file://" wuerde sonst den Explorer oeffnen');
});

// ---------- 3: will-redirect ----------

test('3: die Navigationsbremse gilt auch fuer Weiterleitungen', () => {
  const wv = lies('electron', 'webview.js');
  assert.ok(/will-redirect/.test(wv),
    'der Redirect wird abgefangen - sonst konnte eine Seite eine fremde Seite nachladen');
  // Beide Wege muessen dieselbe Pruefung benutzen.
  const iBremse = wv.indexOf('const pruefen = (event, url) =>');
  assert.ok(iBremse > 0, 'die Pruefung ist eine eigene Funktion');
  const block = wv.slice(iBremse, iBremse + 2200);
  assert.ok(/will-navigate/.test(block) && /will-redirect/.test(block),
    'beide Ereignisse benutzen dieselbe Pruefung');
});

// ---------- 4: die Webviews laufen sandboxed ----------

test('4: die Webviews bekommen alle Optionen', () => {
  const main = ladeMain();
  const i = main.indexOf("'will-attach-webview'");
  assert.ok(i > 0, 'der Handler gibt es');
  const block = main.slice(i, i + 1800);
  assert.ok(/sandbox\s*=\s*true/.test(block), 'die Sandbox ist an');
  assert.ok(/webSecurity\s*=\s*true/.test(block), 'die Web-Sicherheit ist an');
  // Wichtig: die Popups sind seit Runde 15 ERLAUBT. Vorher wurden sie
  // blockiert - auch das Fenster des Cookie-Banners. Die Zustimmung
  // kam damit nie zustande.
  assert.ok(/disablePopups\s*=\s*false/.test(block),
    'die Popups sind erlaubt - der Handler entscheidet, wohin sie gehen');
  assert.ok(/delete webPreferences\.preload/.test(block),
    'das Preload wird entfernt');
});

// ---------- 5: die CSP ----------

test('5: die CSP laesst kein fremdes Skript zu', () => {
  const html = lies('index.html');
  const i = html.indexOf('Content-Security-Policy');
  assert.ok(i > 0, 'die CSP steht drin');
  const zeile = html.slice(i, html.indexOf('>', i));
  const scriptSrc = (zeile.match(/script-src ([^;]*)/) || ['', ''])[1];
  assert.ok(scriptSrc.indexOf("'unsafe-eval'") < 0, 'kein eval');
  assert.ok(scriptSrc.indexOf("'unsafe-inline'") < 0, 'kein Inline-Skript');
  assert.ok(/script-src 'self'/.test(zeile), 'nur eigene Skripte');
  const defaultSrc = (zeile.match(/default-src ([^;]*)/) || ['', ''])[1];
  assert.ok(defaultSrc.indexOf('https:') < 0, 'die Vorgabe erlaubt keine fremden Seiten');
  assert.ok(/object-src 'none'/.test(zeile), 'keine fremden Objekte');
  // Und keine Inline-Handler, die jetzt nicht mehr laufen wuerden.
  assert.ok(!/\son(click|load|error|change)\s*=/.test(html),
    'es gibt keine Inline-Handler im HTML');
});

// ---------- 6: nur echte Subdomains ----------

test('6: von der eigenen Domain geht es nur auf echte Subdomains', () => {
  const { gleicheDomain } = require(path.join(wurzel, 'electron', 'webview.js'));
  assert.equal(gleicheDomain('gw2.henahax.net', 'gw2.henahax.net'), true,
    'die eigene Domain darf bleiben');
  assert.equal(gleicheDomain('gw2.henahax.net', 'www.gw2.henahax.net'), true,
    'www ist erlaubt');
  assert.equal(gleicheDomain('gw2.henahax.net', 'api.gw2.henahax.net'), true,
    'eine echte Subdomain ist erlaubt');
  assert.equal(gleicheDomain('gw2.henahax.net', 'henahax.net'), false,
    'die Eltern-Domain ist NICHT erlaubt');
  assert.equal(gleicheDomain('gw2.henahax.net', 'boese.henahax.net'), false,
    'fremde Subdomains sind nicht erlaubt');
  assert.equal(gleicheDomain('gw2.henahax.net', 'gw2.henahax.net.evil.de'), false,
    'eine Domain, die nur aehnlich aussieht, ist nicht erlaubt');
  assert.equal(gleicheDomain('', 'gw2.henahax.net'), false, 'ohne Start ist nichts erlaubt');
});

// ---------- 7: die Downloads ----------

test('7: die Downloads landen in einem eigenen Ordner', () => {
  const main = ladeMain();
  assert.ok(/will-download/.test(main), 'der Download wird abgefangen');
  assert.ok(/downloads/.test(main), 'er landet im Ordner "downloads"');
  assert.ok(/path\.basename/.test(main),
    'der Name wird bereinigt - sonst legte eine Seite eine Datei ausserhalb des Ordners ab');
});

// ---------- 8/9: der Start ----------

test('8: der Ladevorgang wird abgesichert', () => {
  const main = ladeMain();
  assert.ok(/loadFile\([\s\S]{0,140}?\)\.catch\(/.test(main),
    'der Ladevorgang hat einen Fang - sonst sah der Nutzer eine weisse Flaeche');
  assert.ok(/did-fail-load/.test(main), 'ein Ladefehler wird gemeldet');
  assert.ok(/render-process-gone/.test(main), 'ein Absturz wird gemeldet');
  assert.ok(/unresponsive/.test(main), 'ein haengender Renderer wird gemeldet');
});

test('9: der Startfehler wird sichtbar', () => {
  const main = ladeMain();
  assert.ok(/dialog\.showErrorBox/.test(main),
    'der Fehler erscheint in einem Fenster - vorher blinkte die App nur kurz');
  assert.ok(/appendLogFile/.test(main), 'und steht im Protokoll');
});

// ---------- 10: der Dateiname ----------

test('10: der Dateiname wird bereinigt', () => {
  const { profilName } = require(path.join(wurzel, 'js', 'gemeinsam.js'));
  const name = profilName('Haupt: alt');
  assert.ok(!/[:<>"\\|?*]/.test(name),
    'die unerlaubten Windows-Zeichen sind weg: ' + name);
  assert.ok(/^Local - .*\.dat$/.test(name), 'der Name passt zum Muster: ' + name);
  assert.ok(profilName('').endsWith('.dat'), 'ohne Namen gibt es trotzdem einen Namen');
  assert.ok(profilName('x'.repeat(200)).length <= 'Local - '.length + 60 + '.dat'.length,
    'der Name ist nicht beliebig lang');
  assert.ok(!/[. ]$/.test(name.replace(/\.dat$/, '')),
    'kein Punkt am Ende - Windows mag das nicht');
});

// ---------- 11: der Profilname ----------

test('11: der Profilname aus dem Renderer wird geprueft', () => {
  const ipc = ladeIpc();
  assert.ok(/path\.basename/.test(ipc),
    'der Name wird auf den reinen Dateinamen reduziert');
  assert.ok(/\\\.dat\$/i.test(ipc), 'und es muss eine .dat-Datei sein');
  // Sowohl beim Speichern als auch beim Import.
  const iUpdate = ipc.indexOf("ipcMain.handle('acc:update'");
  const iImport = ipc.indexOf("ipcMain.handle('acc:import'");
  assert.ok(iUpdate > 0 && iImport > 0, 'beide Wege gibt es');
  const blockUpdate = ipc.slice(iUpdate, iUpdate + 2500);
  const blockImport = ipc.slice(iImport, iImport + 6000);
  assert.ok(/path\.basename/.test(blockUpdate), 'beim Speichern wird geprueft');
  assert.ok(/path\.basename/.test(blockImport), 'beim Import wird geprueft');
});

// ---------- 12: die Sperre ----------

test('12: die Sperre merkt sich auch den Programm-Pfad', () => {
  const quit = lies('electron', 'quit.js');
  assert.ok(/process\.pid\s*\+\s*'\s*\|\s*'/.test(quit) || /execPath/.test(quit),
    'die Sperre merkt sich PID und Pfad');
  assert.ok(/execPath/.test(quit),
    'Windows vergibt Prozessnummern wieder - ohne den Pfad blockiert ein Fremdprozess');
});

// ---------- 13: der Anbieter ----------

test('13: der Anbieter steht nicht doppelt auf der Karte', () => {
  const core = ohneKommentare(ladeCore());
  const treffer = core.split("acc.providerShort").length - 1;
  assert.equal(treffer, 1, 'der Anbieter steht genau einmal auf der Karte');
});

// ---------- 14: die Web-Reiter-Ueberschriften ----------

test('14: die Ueberschriften der Web-Reiter sind sichtbar', () => {
  const css = lies('styles.css');
  const block = (css.match(/\.farm-browser \.section-head \{[^}]*\}/g) || []).join('\n');
  assert.ok(block.length > 0, 'die Regel gibt es ueberhaupt');
  assert.ok(!/display\s*:\s*none/.test(block),
    'die Ueberschriften sind nicht mehr ausgeblendet');
});

// ---------- 15: die Halbsaetze ----------

test('15: die deutschen Halbsaetze sind raus', () => {
  // Wichtig: vorher standen die deutschen Teile fest im Code - in der
  // englischen Oberflaeche stand trotzdem der deutsche Satz.
  const verboten = [
    'Profil nicht \u00fcberschrieben: GW2 hat eine kleinere',
    'Profil unver\u00e4ndert',
    'Evtl. l\u00e4uft GW2 noch und sperrt die Datei',
    'der Anmelde-Knopf wird gedr\u00fcckt.',
    'Beim n\u00e4chsten Start wird dadurch',
    'Profil aus dem alten Ordner \u00fcbernommen',
  ];
  for (const datei of ['electron/launch.js', 'electron/config.js']) {
    const quelle = ohneKommentare(lies(...datei.split('/')));
    for (const s of verboten) {
      assert.ok(quelle.indexOf(s) < 0,
        datei + ': der Text "' + s + '" steht nicht mehr im Code');
    }
  }
  // Und die neuen Schluessel gibt es in beiden Sprachen.
  const schluessel = [
    'profile.notOverwritten', 'profile.unchanged', 'profile.fileLocked',
    'profile.savedAfter', 'profile.migrated', 'profile.oldProfileUsed',
    'hint.noProfile', 'hint.loginClick', 'hint.noCalibration',
    'crash.header', 'app.alreadyRunning', 'app.ok',
    'menu.cut', 'menu.copy', 'menu.paste', 'menu.selectAll',
    'quit.gw2Running', 'quit.quit', 'quit.cancel',
  ];
  for (const k of schluessel) {
    assert.ok(de[k], 'de.json hat ' + k);
    assert.ok(en[k], 'en.json hat ' + k);
  }
  // Die Dialoge und das Kontextmenue benutzen die Schluessel.
  const main = ladeMain();
  assert.ok(/tMain\('app\.alreadyRunning'\)/.test(main), 'der Dialog ist uebersetzt');
  assert.ok(/tMain\('menu\.paste'\)/.test(main), 'das Kontextmenue ist uebersetzt');
  const quit = lies('electron', 'quit.js');
  assert.ok(/tMain\('quit\.gw2Running'\)/.test(quit), 'der Beenden-Dialog ist uebersetzt');
  assert.ok(/require\('\.\/i18n'\)/.test(quit), 'quit.js laedt die Sprachdatei');
});

// ---------- 16: die letzten festen Texte ----------

test('16: die letzten festen Texte haben Schluessel', () => {
  const html = lies('index.html');
  assert.ok(/data-i18n="ev\.calculated"/.test(html), '"berechnet" ist uebersetzt');
  for (const k of ['set.bossWarn1', 'set.bossWarn3', 'set.bossWarn5', 'set.bossWarn10']) {
    assert.ok(html.indexOf('data-i18n="' + k + '"') > 0, k + ' steht im HTML');
    assert.ok(de[k] && en[k], k + ' gibt es in beiden Sprachen');
  }
  // Und kein fester deutscher Text mehr im HTML (ausser den Marken).
  const text = html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  assert.ok(text.indexOf('berechnet') < 0 || /data-i18n="ev\.calculated"/.test(html),
    'der Text "berechnet" haengt an einem Schluessel');
});

// ---------- 17: die API-Schluessel-Laenge und die Mehrzahl ----------

test('17: der API-Schluessel wird richtig geprueft', () => {
  const settings = ladeSettings();
  assert.ok(/\{40\}/.test(settings),
    'ein GW2-API-Schluessel hat 40 Hex-Zeichen - nicht 36 (das war eine GUID)');
  assert.ok(/msg\.apiKeyFormat/.test(settings), 'die Meldung wird angezeigt');
  assert.ok(/40 Hex-Zeichen/.test(de['msg.apiKeyFormat']),
    'und die Meldung nennt die richtige Laenge');
  assert.ok(/40 hex characters/.test(en['msg.apiKeyFormat']),
    'auch auf englisch');
  // Die alte Pruefung darf nicht mehr da sein.
  assert.ok(!/\{8\}\(-/.test(settings), 'die alte GUID-Pruefung ist weg');
});

test('17b: die Anzahl steht in der richtigen Form', () => {
  // Wichtig: "1 Konto" und "2 Konto" - so sah es der Nutzer.
  const core = ladeCore();
  assert.ok(/function anzahlText\(/.test(core), 'der Helfer gibt es');
  assert.ok(/acc\.countAllOne/.test(core), 'die Einzahl hat einen eigenen Schluessel');
  assert.equal(de['acc.countAll'], '{count} Konten');
  assert.equal(de['acc.countAllOne'], '{count} Konto');
  assert.equal(en['acc.countAll'], '{count} accounts');
  assert.equal(en['acc.countAllOne'], '{count} account');
  // Und ueberall benutzt, wo es hingehort.
  //
  // Wichtig: Der Kern wurde in Module aufgeteilt (js/core/*.js).
  // Deshalb werden alle zusammen geprueft.
  for (const datei of ['js/accounts.js']) {
    assert.ok(/anzahlText\(/.test(lies(...datei.split('/'))), datei + ' benutzt den Helfer');
  }
  const coreDateien = ladeCore();
  assert.ok(/anzahlText\(/.test(coreDateien),
    'der Kern benutzt den Helfer');
  const startDateien = lies('js', 'app.js') + lies('js', 'start.js');
  assert.ok(/anzahlText\(/.test(startDateien),
    'app.js oder start.js benutzt den Helfer');
});

// ---------- 18: der Speichern-Knopf ----------

test('18: der Speichern-Knopf wird waehrend des Speicherns deaktiviert', () => {
  const acc = lies('js', 'accounts.js');
  assert.ok(/speichernKnopf\.disabled = true/.test(acc), 'der Knopf wird gesperrt');
  assert.ok(/speichernKnopf\.disabled = false/.test(acc), 'und wieder freigegeben');
  // Der Knopf wird nur beim Bearbeiten gezeigt.
  const html = lies('index.html');
  const i = html.indexOf('id="accResetStats"');
  assert.ok(i > 0, 'der Knopf gibt es');
  assert.ok(html.slice(i, i + 60).indexOf('data-nur-bearbeiten="1"') > 0,
    'er wird nur beim Bearbeiten gezeigt');
});

// ---------- 19: die Exit-Codes ----------

test('19: die Oberflaechentests melden ihren Fehler', () => {
  const liste = lies('tools', 'pruefe-kontoliste.js');
  assert.ok(/app\.exit\(ok \? 0 : 1\)/.test(liste),
    'der Kontolisten-Test endet mit dem passenden Code - vorher immer mit 0');
  const verb = lies('tools', 'pruefe-verbindungen.js');
  assert.ok(/process\.exit\(1\)/.test(verb), 'der Verbindungstest meldet Fehler');
  assert.ok(/const fehler = \[\]/.test(verb), 'und sammelt sie');
});

// ---------- 20: die manuellen Skripte ----------

test('20: die Skripte mit Netz oder Rechner laufen nur von Hand', () => {
  const manuell = path.join(wurzel, 'tools', 'manuell');
  assert.ok(fs.existsSync(manuell), 'der Ordner fuer die manuellen Tests gibt es');
  for (const f of ['pruefe-api.js', 'pruefe-suche.js', 'pruefe-fenster.js']) {
    assert.ok(fs.existsSync(path.join(manuell, f)), f + ' liegt dort');
    assert.ok(!fs.existsSync(path.join(wurzel, 'tools', f)),
      f + ' laeuft nicht mehr im normalen Testlauf');
  }
  // Der Laufer nimmt nur die Dateien aus tools/ - die manuellen bleiben
  // damit aussen vor.
  const laufer = lies('tools', 'oberflaeche-tests.js');
  assert.ok(/toolsDir/.test(laufer) && !/manuell/.test(laufer),
    'der Laufer nimmt nur tools/*.js');
  assert.ok(fs.existsSync(path.join(wurzel, 'tools', 'manuell-tests.js')),
    'es gibt einen eigenen Laufer fuer die manuellen Tests');
  const p = JSON.parse(lies('package.json'));
  assert.ok(p.scripts['test:manuell'], 'npm run test:manuell gibt es');
});

// ---------- 21: die README ----------

test('21: die README erklaert den Datenordner, den Papierkorb und die Sicherung', () => {
  const rm = lies('README.md');
  assert.ok(/## Datenordner/.test(rm), 'der Datenordner steht drin');
  assert.ok(/## Tastenk\u00fcrzel/.test(rm), 'die Tastenkuerzel stehen drin');
  for (const kuerzel of ['Alt+0', 'Strg+R', 'Strg+W']) {
    assert.ok(rm.indexOf(kuerzel) > 0, kuerzel + ' steht in der README');
  }
  assert.ok(/Papierkorb/.test(rm), 'der Papierkorb steht drin');
  assert.ok(/sicherung/.test(rm) || /Sicherung/.test(rm), 'die Sicherung steht drin');
  assert.ok(/js\/gemeinsam\.js/.test(rm), 'js/gemeinsam.js steht in der Struktur');
  assert.ok(/tools\/manuell/.test(rm), 'der Ordner fuer die manuellen Tests steht drin');
});

// ---------- 22: Electron ----------

test('22: Electron ist nicht mehr auf dem alten Stand', () => {
  const p = JSON.parse(lies('package.json'));
  const version = String(p.devDependencies.electron).replace(/[^0-9.]/g, '');
  const haupt = Number(version.split('.')[0]);
  assert.ok(haupt >= 34,
    'Electron ' + version + ' ist keine abgelaufene Version mehr');
  // Und die installierte Version passt dazu.
  const installiert = require(path.join(wurzel, 'node_modules', 'electron', 'package.json')).version;
  assert.equal(installiert.split('.')[0], String(haupt),
    'die installierte Version passt zur package.json');
});

// ---------- 23: die ArenaNet.log ----------

test('23: die ArenaNet.log wird gekuerzt', () => {
  const log = lies('electron', 'gw2log.js');
  assert.ok(/function kuerzeLog\(/.test(log), 'die Kuerzung gibt es');
  assert.ok(/module\.exports/.test(log) && /kuerzeLog/.test(log.split('module.exports')[1] || ''),
    'und sie wird exportiert');
  const main = ladeMain();
  assert.ok(/gw2log\.kuerzeLog\(\)/.test(main), 'sie laeuft beim Start');
});

// ---------- 24: das BOM ----------

test('24: die PowerShell-Skripte bekommen ein BOM', () => {
  // Wichtig: PowerShell 5.1 liest eine .ps1-Datei ohne BOM als ANSI.
  // Die erste deutsche Fehlermeldung mit Umlaut waere dann zerstoert.
  for (const f of ['electron/gw2auto.js', 'electron/gw2window.js']) {
    const quelle = lies(...f.split('/'));
    assert.ok(/\\uFEFF/.test(quelle), f + ' schreibt das BOM');
  }
});
