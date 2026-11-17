// ============================================================
// Tests fuer die fuenfzehnte Verbesserungsrunde
// ============================================================
//  1  Der zuletzt offene Reiter wird gemerkt
//  2  Der API-Schluessel laesst sich pruefen
//  3  Die Zeichen aus der API stehen auf der Karte
//  4  Die Web-Reiter haben einen Zoom
//  5  Die Oberflaeche laesst sich vergroessern
//  6  Die Sitzungshistorie je Konto
//  7  Die Kontenliste gibt es als CSV
// 10  Der Web-Reiter im Vollbild
// 11  Die E-Mail auf der Karte ist anklickbar
// 12  Die Spielzeit nach Wochentag
// 14  Ein haengendes GW2 laesst sich beenden
// 15  Die Profile der geloeschten Konten verschwinden
// 16  Die Spielzeit-Historie wird beschnitten
// 17  Der Ereignisplan kommt aus den lokalen Daten
// 18  Der Cache wird auch beim Start geleert
// 20  Die Sicherung wird nach dem Schreiben geprueft
// 21  Die alten Protokolldateien sind erreichbar
// 22  Der Blish-Status aktualisiert sich
// 23  Das GW2-Fenster laesst sich nach vorne holen
// 24  Ein GW2-Patch wird erkannt
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ladeSprache, ladeCore, ladeSettings, ladeConfig, ladeIpc, ladeMain } = require('./sprach-test-helfer');
const { ladeLaunch } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const de = ladeSprache('de');
const en = ladeSprache('en');

// ---------- 1: der Reiter ----------

test('1: der zuletzt offene Reiter wird gemerkt', () => {
  // Wichtig: Der Reiter wird in js/start.js gemerkt (der Start ist
  // in Einzelteile aufgeteilt). Deshalb beide Dateien lesen.
  const app = lies('js', 'app.js') + lies('js', 'start.js');
  assert.ok(/localStorage\.setItem\('gw2-view'/.test(app),
    'der Reiter wird gespeichert');
  assert.ok(/localStorage\.getItem\('gw2-view'\)/.test(app),
    'und beim Start wiederhergestellt');
  // Wichtig: nur wenn es den Reiter noch gibt.
  assert.ok(/tab-btn\[data-view=/.test(app),
    'ein entfernter Reiter darf die Ansicht nicht verschwinden lassen');
});

// ---------- 2: der API-Schluessel ----------

test('2: der API-Schluessel laesst sich pruefen', () => {
  const settings = ladeSettings();
  assert.ok(/btnApiTest/.test(settings), 'der Knopf ist verdrahtet');
  assert.ok(/apiCharacters\(\)/.test(settings), 'er fragt die API ab');
  assert.ok(/set\.apiOk/.test(settings), 'und meldet das Ergebnis');
  assert.ok(/id="btnApiTest"/.test(lies('index.html')), 'der Knopf gibt es');
  assert.ok(de['set.apiOk'] && en['set.apiOk'], 'der Text gibt es');
});

// ---------- 3: die Zeichen auf der Karte ----------

test('3: die Zeichen aus der API stehen auf der Karte', () => {
  const core = ladeCore();
  assert.ok(/function ladeApiZeichen/.test(core), 'die Zeichen werden geholt');
  assert.ok(/function zeichenZusatz/.test(core), 'und auf der Karte ergaenzt');
  assert.ok(/zeichenZusatz\(acc\.character\)/.test(core),
    'der Zusatz steht bei einem passenden Zeichen');
  // Wichtig: nur bei einem passenden Namen - die Zeichen gehoeren ja
  // zu einem bestimmten Konto.
  assert.ok(/toLowerCase\(\) === String\(name\)\.toLowerCase\(\)/.test(core),
    'das Zeichen muss zum Konto passen');
});

// ---------- 4: der Zoom ----------

test('4: die Web-Reiter haben einen Zoom', () => {
  const browsers = lies('js', 'browsers.js');
  assert.ok(/const ZOOM_KEY = 'gw2-zoom'/.test(browsers), 'der Zoom wird gemerkt');
  assert.ok(/setZoomFactor/.test(browsers), 'und auf den Webview angewendet');
  assert.ok(/web\.zoomIn/.test(browsers) && /web\.zoomReset/.test(browsers),
    'und es gibt Knöpfe dafuer');
  const core = ladeCore();
  assert.ok(/wendeZoomAn/.test(core), 'auch beim Laden wird er angewendet');
});

// ---------- 5: die Schriftgroesse ----------

test('5: die Oberflaeche laesst sich vergroessern', () => {
  const sh = lies('js', 'shortcuts.js');
  assert.ok(/const FONT_KEY = 'gw2-font'/.test(sh), 'die Groesse wird gemerkt');
  assert.ok(/document\.body\.style\.zoom/.test(sh), 'und angewendet');
  assert.ok(/e\.deltaY/.test(sh), 'Strg+Mausrad aendert sie');
  assert.ok(/setzeSchriftGroesse\(holeSchriftGroesse\(\)\)/.test(sh),
    'beim Start wird sie gesetzt');
});

// ---------- 6: die Sitzungshistorie ----------

test('6: die Sitzungshistorie je Konto', () => {
  const lau = ladeLaunch();
  assert.ok(/acc\.sessions\.push/.test(lau), 'die Sitzungen werden gespeichert');
  assert.ok(/acc\.sessions\.length > 10/.test(lau), 'und nur die letzten zehn');
  const core = ladeCore();
  assert.ok(/function sitzungsVerlauf/.test(core), 'der Verlauf wird angezeigt');
  assert.ok(/acc\.sessions/.test(core), 'und steht auf der Karte');
});

// ---------- 7: die Kontenliste als CSV ----------

test('7: die Kontenliste gibt es als CSV', () => {
  const ipc = ladeIpc();
  assert.ok(/ipcMain\.handle\('stats:exportAccountsCsv'/.test(ipc), 'der Weg gibt es');
  assert.ok(/Name;E-Mail;Anbieter;Profil/.test(ipc), 'mit den richtigen Spalten');
  assert.ok(/id="btnExportAccountsCsv"/.test(lies('index.html')), 'der Knopf gibt es');
  assert.ok(/exportAccountsCsv/.test(ladeSettings()), 'und ist verdrahtet');
});

// ---------- 10: der Vollbild-Modus ----------

test('10: der Web-Reiter kann ohne Leiste angezeigt werden', () => {
  const browsers = lies('js', 'browsers.js');
  assert.ok(/classList\.toggle\('vollbild'\)/.test(browsers), 'der Modus gibt es');
  const css = lies('styles.css');
  assert.ok(/\.farm-browser\.vollbild/.test(css), 'und ist gestaltet');
  assert.ok(/\.farm-browser\.vollbild \.browser-toolbar/.test(css),
    'die Werkzeugleiste verschwindet');
});

// ---------- 11: die E-Mail ----------

test('11: die E-Mail auf der Karte ist anklickbar', () => {
  const core = ladeCore();
  assert.ok(/data-action="copyemail"/.test(core), 'die E-Mail ist ein Knopf');
  assert.ok(/data-email=/.test(core), 'und traegt die Adresse mit sich');
  const acc = lies('js', 'accounts.js');
  assert.ok(/copyemail/.test(acc), 'die Aktion gibt es');
  assert.ok(/copyText\(email\)/.test(acc), 'und kopiert sie');
});

// ---------- 12: der Wochentag ----------

test('12: die Spielzeit nach Wochentag', () => {
  const core = ladeCore();
  assert.ok(/function wochentagText/.test(core), 'die Auswertung gibt es');
  assert.ok(/proTag\[wd\]/.test(core), 'sie zaehlt je Wochentag');
  assert.ok(/wochentagText\(\)/.test(core), 'und steht in der Zusammenfassung');
  assert.ok(de['acc.mostWeekday'] && en['acc.mostWeekday'], 'der Text gibt es');
});

// ---------- 14: ein haengendes GW2 beenden ----------

test('14: ein haengendes GW2 laesst sich beenden', () => {
  const lau = ladeLaunch();
  assert.ok(/ipcMain\.handle\('launch:kill'/.test(lau), 'der Weg gibt es');
  const block = lau.slice(lau.indexOf("launch:kill'"), lau.indexOf("launch:kill'") + 2000);
  assert.ok(/istGw2Pid\(pid, false\)/.test(block),
    'nur eine echte GW2-Instanz wird beendet - sonst trifft es einen Fremdprozess');
  assert.ok(/process\.kill\(pid\)/.test(block), 'der Prozess wird beendet');
  const core = ladeCore();
  assert.ok(/data-action="kill"/.test(core), 'die Karte hat den Knopf');
  assert.ok(/killGw2/.test(lies('electron', 'preload.js')), 'der Weg existiert');
});

// ---------- 15: die Profile der geloeschten Konten ----------

test('15: die Profile der geloeschten Konten verschwinden', () => {
  const ipc = ladeIpc();
  const i = ipc.indexOf("ipcMain.handle('acc:emptyTrash'");
  assert.ok(i > 0, 'der Weg gibt es');
  const block = ipc.slice(i, i + 3000);
  assert.ok(/fs\.unlinkSync\(ziel\)/.test(block),
    'die Profildatei wird geloescht - sie ist je rund 60 MB');
  assert.ok(/benutzt/.test(block),
    'aber nur, wenn kein anderes Konto dieselbe Datei benutzt');
});

// ---------- 16: die Spielzeit-Historie ----------

test('16: die Spielzeit-Historie wird beschnitten', () => {
  const cfg = ladeConfig();
  assert.ok(/HISTORIE_TAGE/.test(cfg), 'die Grenze gibt es');
  assert.ok(/delete acc\.playHistory\[tag\]/.test(cfg),
    'die alten Tage werden entfernt');
});

// ---------- 17: der lokale Ereignisplan ----------

test('17: der Ereignisplan kommt aus den lokalen Daten', () => {
  const ev = lies('electron', 'evplan.js');
  assert.ok(/function lokalerPlan/.test(ev), 'die Funktion gibt es');
  assert.ok(/ladeEvDaten/.test(ev), 'sie liest die lokalen Daten');
  const block = ev.slice(ev.indexOf('function lokalerPlan'), ev.indexOf('function lokalerPlan') + 1200);
  assert.ok(/cycle/.test(block) && /offset/.test(block),
    'mit Zyklus und Startzeit');
  // Und sie wird benutzt, wenn der Abruf scheitert.
  assert.ok(/const lokal = lokalerPlan\(\)/.test(ev), 'und sie wird benutzt');
});

// ---------- 18: der Cache beim Start ----------

test('18: der Cache wird auch beim Start geleert', () => {
  const main = ladeMain();
  assert.ok(/raeumeCache\(dataDirPath\(\)\)/.test(main),
    'beim Start wird aufgeraeumt - sonst sammelt sich der Cache an');
  const quit = lies('electron', 'quit.js');
  assert.ok(/Partitions/.test(quit),
    'auch die Caches der Web-Partitions - dort waren die MB');
});

// ---------- 20: die Sicherung wird geprueft ----------

test('20: die Sicherung wird nach dem Schreiben geprueft', () => {
  const backup = lies('electron', 'backup.js');
  assert.ok(/leseZip(?:Puffer)?\(|pruefeZipDatei\(|listeZip\(/.test(backup), 'die Datei wird wieder gelesen');
  assert.ok(/geprueft/.test(backup), 'und das Ergebnis geprueft');
  assert.ok(/unlinkSync\(ziel\)/.test(backup),
    'eine kaputte Sicherung wird nicht behalten');
});

// ---------- 21: die Protokolldateien ----------

test('21: die alten Protokolldateien sind erreichbar', () => {
  const ipc = ladeIpc();
  assert.ok(/ipcMain\.handle\('log:list'/.test(ipc), 'die Liste gibt es');
  const i = ipc.indexOf("ipcMain.handle('log:read'");
  assert.ok(i > 0, 'und das Lesen');
  const block = ipc.slice(i, i + 1500);
  assert.ok(/automationsprotokoll-/.test(block), 'mit einer Datei aus dem Protokoll-Format');
  assert.ok(/path\.basename/.test(block) || /name = / .test(block),
    'und ohne fremde Pfade');
  const settings = ladeSettings();
  assert.ok(/fuelleLogListe/.test(settings), 'die Liste wird gefuellt');
  assert.ok(/readLogFile2/.test(settings), 'und eine Datei geladen');
});

// ---------- 22: der Blish-Status ----------

test('22: der Blish-Status aktualisiert sich', () => {
  const app = lies('js', 'app.js');
  assert.ok(/ladeBlishStatus\(\)\.then/.test(app),
    'der Status wird bei jeder Aenderung nachgeholt');
});

// ---------- 23: das GW2-Fenster nach vorne ----------

test('23: das GW2-Fenster laesst sich nach vorne holen', () => {
  const gw = lies('electron', 'gw2window.js');
  assert.ok(/SetForegroundWindow/.test(gw), 'das Fenster wird nach vorne geholt');
  assert.ok(/GW2_ACTIVATE/.test(gw), 'und die Aktion gibt es');
  const main = ladeMain();
  assert.ok(/ipcMain\.handle\('play:foreground'/.test(main), 'der Weg gibt es');
  const settings = ladeSettings();
  assert.ok(/gw2Foreground/.test(settings), 'der Knopf ist verdrahtet');
  assert.ok(/id="btnGw2Foreground"/.test(lies('index.html')), 'der Knopf gibt es');
});

// ---------- 26: die Web-Reiter laden ----------

test('26: die Web-Reiter laden (kein about:blank)', () => {
  const core = ladeCore();
  // 1. Die temporale Todeszone.
  const i = core.indexOf('function merkeWebviewUrl(wv, url) {');
  assert.ok(i > 0, 'die Funktion gibt es');
  const block = core.slice(i, i + 1200);
  const aufruf = block.indexOf('merkeWebviewUrlDauerhaft(wv, u)');
  const deklaration = block.indexOf('const u = String(url).trim()');
  assert.ok(deklaration > 0, 'die Variable u wird deklariert');
  assert.ok(aufruf > deklaration,
    'der Aufruf steht NACH der Deklaration - sonst bricht loadWebview() ab');
  // 2. Der zweite Weg beim Anhaengen.
  const j = core.indexOf('function assignWebviewSrc(wv, url) {');
  assert.ok(j > 0, 'die Zuweisung gibt es');
  const block2 = core.slice(j, j + 1600);
  assert.ok(/did-attach/.test(block2), 'es gibt den Weg ueber did-attach');
  assert.ok(!/let done = false/.test(block2),
    'kein done-Flag - es wuerde den zweiten Weg blockieren');
  assert.ok(/wv\.setAttribute\('src', url\)/.test(block2),
    'der src wird auch direkt gesetzt - das Ereignis kommt nicht immer');
  // Und der Test, der das abdeckt.
  assert.ok(fs.existsSync(path.join(wurzel, 'tools', 'pruefe-webladen.js')),
    'der Weg hat einen Oberflaechentest');
});

// ---------- 27: die Popups bleiben im Tool ----------

test('27: die Popups der Webseiten bleiben im Tool', () => {
  const main = ladeMain();
  // 1. Popups ueberhaupt erlauben.
  //
  // Wichtig: mit "disablePopups = true" wurde jedes Popup blockiert,
  // BEVOR der Handler gefragt wurde. Auch das Fenster des
  // Cookie-Banners. Die Zustimmung kam damit nie zustande, das
  // Banner blieb stehen - und jeder Klick darauf oeffnete im
  // externen Browser einen weiteren Tab.
  assert.ok(/webPreferences\.disablePopups = false/.test(main),
    'Popups sind erlaubt - der Handler entscheidet');
  const browsers = lies('js', 'browsers.js');
  assert.ok(/allowpopups/.test(browsers),
    'der Webview erlaubt Popups (das Attribut muss gesetzt sein)');
  // 2. Der Handler oeffnet im Tool, nicht im Browser.
  assert.ok(/return \{ action: 'deny' \}/.test(main),
    'ein Popup wird blockiert - es oeffnet sich nichts');
  const handler = main.slice(main.indexOf('setWindowOpenHandler'),
    main.indexOf('setWindowOpenHandler') + 2000);
  assert.ok(!/shell\.openExternal/.test(handler),
    'der Popup-Handler oeffnet nichts im externen Browser');
  // Und die fremden Seiten werden blockiert - es geht nichts auf.
  assert.ok(/blockiereNavigation/.test(main), 'fremde Seiten werden gemeldet');
  // 3. Die Navigationsbremse oeffnet auch im Tool.
  const wv = lies('electron', 'webview.js');
  assert.ok(/blockiereNavigation/.test(wv),
    'die Bremse fragt den Hauptprozess');
  const bremse = wv.slice(wv.indexOf('const pruefen = (event, url) =>'),
    wv.indexOf('const pruefen = (event, url) =>') + 1500);
  assert.ok(!/shell\.openExternal\(url\)/.test(bremse),
    'die Bremse oeffnet nichts im externen Browser');
  // Und der Weg ist getestet.
  assert.ok(fs.existsSync(path.join(wurzel, 'tools', 'pruefe-popup.js')),
    'der Weg hat einen Oberflaechentest');
});

// ---------- 28: der Popup-Modus ----------

test('28: der Nutzer kann waehlen, wo ein Popup erscheint', () => {
  // Wichtig: die Frage des Nutzers war, ob Popups nicht blockiert
  // werden koennen. Sie sind es nicht mehr - aber sie koennen im
  // Reiter statt in einem eigenen Fenster erscheinen.
  const cfg = ladeConfig();
  assert.ok(/popupModus: 'blockieren'/.test(cfg), 'die Voreinstellung gibt es');
  const main = ladeMain();
  assert.ok(/function popupModus\(\)/.test(main), 'der Modus wird gelesen');
  assert.ok(/popupModus\(\) === 'reiter'/.test(main),
    'und im Reiter-Modus ersetzt das Popup die Seite im Reiter');
  assert.ok(/contents\.loadURL\(url\)/.test(main), 'dorthin navigiert es');
  // Und die Auswahl in den Einstellungen.
  assert.ok(/id="setPopupModus"/.test(lies('index.html')), 'die Auswahl gibt es');
  assert.ok(/setPopupModus/.test(ladeSettings()), 'und sie wird gespeichert');
  assert.ok(de['set.popupModus'] && de['set.popupBlocked'] && de['set.popupInTab'],
    'die Texte gibt es');
});

// ---------- 25: der zweite Start holt das Fenster nach vorn ----------

test('25: der zweite Start holt das Fenster zuverlaessig nach vorn', () => {
  // Wichtig: der Nutzer meldete "die EXE oeffnet sich nicht". Die
  // Ursache: beim zweiten Start tat die laufende Instanz NICHTS, wenn
  // das Fenster geschlossen war (Tray-Betrieb). Die zweite Instanz
  // bemerkt die Einzelsperre und beendet sich - der Nutzer sah gar
  // nichts.
  const main = ladeMain();
  const i = main.indexOf("app.on('second-instance'");
  assert.ok(i > 0, 'der Handler gibt es');
  const block = main.slice(i, i + 1200);
  assert.ok(/ensureWindow\(\)/.test(block),
    'das Fenster wird neu erzeugt, wenn es geschlossen wurde');
  assert.ok(/setAlwaysOnTop/.test(block),
    'und wirklich nach vorn geholt - Windows holt show()+focus() sonst nicht nach vorn');
  // Und dasselbe im Tray.
  const tray = lies('electron', 'tray.js');
  assert.ok(/setAlwaysOnTop/.test(tray), 'das Tray holt das Fenster auch nach vorn');
  // Und der Weg ist getestet.
  assert.ok(fs.existsSync(path.join(wurzel, 'tools', 'pruefe-zweitestart.js')),
    'der Weg hat einen Oberflaechentest');
});


test('24: ein GW2-Patch wird erkannt', () => {
  const ipc = ladeIpc();
  assert.ok(/gw2VersionLast/.test(ipc), 'die letzte Version wird gemerkt');
  assert.ok(/out\.geaendert = true/.test(ipc), 'und die Aenderung gemeldet');
  const settings = ladeSettings();
  assert.ok(/set\.gw2Patched/.test(settings), 'der Hinweis wird angezeigt');
  assert.ok(de['set.gw2Patched'] && en['set.gw2Patched'], 'der Text gibt es');
});

// ---------- 29: der neue Reiter "Eigene Webseiten" ----------

test('29: der Reiter "Eigene Webseiten" mit Anlegen und Loeschen', () => {
  const browsers = lies('js', 'browsers.js');
  // Der Eintrag in der Reiterliste.
  assert.ok(/prefix: 'own'/.test(browsers), 'der Eintrag "Eigene Webseiten" gibt es');
  assert.ok(/eigene: true/.test(browsers),
    'er ist markiert als eigener Reiter');
  assert.ok(/view: 'ownsites'/.test(browsers), 'mit der eigenen Ansicht');
  // Der Knopf in der Reiterleiste.
  assert.ok(/data-view="ownsites"/.test(lies('index.html')),
    'der Knopf gibt es im HTML');
  // Die i18n-Schluessel.
  assert.ok(de['tab.ownSites'] && en['tab.ownSites'], 'tab.ownSites');
  assert.ok(de['tab.ownSitesHint'] && en['tab.ownSitesHint'], 'tab.ownSitesHint');
  assert.ok(de['sec.ownSites'] && en['sec.ownSites'], 'sec.ownSites');
  assert.ok(de['own.name'] && en['own.name'], 'own.name');
  assert.ok(de['own.url'] && en['own.url'], 'own.url');
  assert.ok(de['own.add'] && en['own.add'], 'own.add');
  assert.ok(de['own.delete'] && en['own.delete'], 'own.delete');
  assert.ok(de['own.none'] && en['own.none'], 'own.none');
  assert.ok(de['own.missing'] && en['own.missing'], 'own.missing');
  assert.ok(de['own.exists'] && en['own.exists'], 'own.exists');
  assert.ok(de['own.added'] && en['own.added'], 'own.added');
  assert.ok(de['own.deleted'] && en['own.deleted'], 'own.deleted');
  // Die Verwaltung: fuellen, hinzufuegen, loeschen.
  assert.ok(/function eigeneWebseitenKarte/.test(browsers), 'die Karte wird gebaut');
  assert.ok(/async function eigeneWebseitenFuellen/.test(browsers),
    'die Liste wird gefuellt');
  assert.ok(/async function eigeneWebseitenAktualisieren/.test(browsers),
    'die Liste wird nach Aenderung neu gezeichnet');
  assert.ok(/function eigeneWebseitenAlsSites/.test(browsers),
    'die eigenen Webseiten sind auch Auswahl');
  assert.ok(/async function eigeneWebseiteHinzufuegen/.test(browsers),
    'das Anlegen gibt es');
  // Wichtig: es wird NICHT mit prompt() gearbeitet (das blockiert
  // den Renderer und war die alte, umstaendliche Loesung).
  const hinzufuegen = browsers.slice(
    browsers.indexOf('async function eigeneWebseiteHinzufuegen'),
    browsers.indexOf('async function eigeneWebseiteHinzufuegen') + 4000);
  assert.ok(!/prompt\(/.test(hinzufuegen),
    'das Anlegen nutzt Eingabefelder, nicht prompt()');
  // Der Loesch-Knopf pro Eintrag.
  assert.ok(/data-own-del/.test(browsers), 'jeder Eintrag loeschbar');
  // Das Drop-Down mit den gespeicherten Seiten.
  assert.ok(de['own.saved'] && en['own.saved'], 'own.saved');
  assert.ok(/id = 'ownSiteSelect'/.test(browsers), 'das Drop-Down gibt es');
  assert.ok(/function eigeneAuswahlFuellen/.test(browsers), 'das Drop-Down wird gefuellt');
  assert.ok(/ownAuswahl\.addEventListener\('change'/.test(browsers),
    'die Auswahl laedt die Seite in den Webview');
  // Wichtig: die Seitenliste muss SYNCHRON sein. Als async-Funktion
  // kam in setupBrowser ein Promise an - "sites.length" war dann
  // undefined und die Auswahl warf einen TypeError.
  assert.ok(!/async function eigeneWebseitenAlsSites/.test(browsers),
    'die Seitenliste ist synchron');
  // Wichtig: die Verwaltung muss VOR der Browser-Karte stehen. Die
  // Browser-Karte hat "height:100%" und die Sektion "overflow:hidden" -
  // dahinter war das Formular unsichtbar und nicht bedienbar.
  const sektion = browsers.slice(browsers.indexOf('function webSektion'),
    browsers.indexOf('function erzeugeWebview'));
  assert.ok(/' own-tab'/.test(sektion),
    'die Sektion bekommt die eigene Anordnung');
  assert.ok(sektion.indexOf('eigeneWebseitenKarte()') < sektion.indexOf('section.appendChild(karte)'),
    'die Verwaltung steht vor dem Browser');
  // Das CSS.
  const css = lies('styles.css');
  assert.ok(/\.own-sites/.test(css), 'die Karte ist gestaltet');
  assert.ok(/\.view\.own-tab:not\(\.hidden\)/.test(css),
    'die Sektion ist als Spalte gestaltet - und laesst sich weiterhin ausblenden');
  assert.ok(/\.own-site-pick/.test(css), 'die Drop-Down-Zeile ist gestaltet');
  assert.ok(/\.own-site-form/.test(css), 'das Formular ist gestaltet');
  assert.ok(/\.own-site-list/.test(css), 'die Liste ist gestaltet');
  assert.ok(/\.own-site-row/.test(css), 'die Zeile ist gestaltet');
  assert.ok(/\.own-site-name/.test(css), 'der Name ist gestaltet');
  assert.ok(/\.own-site-url/.test(css), 'die Adresse ist gestaltet');
  // Die Einstellungen verweisen auf den Reiter (kein zweites Formular).
  const html = lies('index.html');
  assert.ok(/data-i18n="set.ownSiteHint"/.test(html),
    'die Einstellungen weisen auf den Reiter hin');
  assert.ok(!/id="btnAddOwnSite"/.test(html),
    'das alte Formular in den Einstellungen ist weg');
});

test('30: eigene Webseiten stehen nur im eigenen Reiter', () => {
  const browsers = lies('js', 'browsers.js');
  // Wichtig: die Auswahllisten der uebrigen Reiter enthalten NUR die
  // festen Seiten. Frueher wurden die eigenen Webseiten ueberall
  // angehaengt - dadurch standen sie z.B. auch unter "Homestead" im
  // Drop-Down, ohne dass man sie dort verwalten konnte.
  const anfang = browsers.indexOf('function fuelleWebAuswahl');
  const ende = browsers.indexOf('function fuelleAlleWebAuswahlen');
  assert.ok(anfang > 0 && ende > anfang, 'die Fuellfunktion gibt es');
  const fn = browsers.slice(anfang, ende);
  assert.ok(!/ownSites/.test(fn),
    'die Auswahllisten der anderen Reiter enthalten keine eigenen Webseiten');
  assert.ok(!/\.own\b/.test(fn), 'kein Sonderfall fuer eigene Seiten mehr');
  // Der alte Zusatz "(Eigene Seite)" ist damit ueberfluessig.
  assert.ok(!/browser\.own/.test(browsers), 'der alte Zusatz ist aus dem Code');
  assert.ok(!de['browser.own'] && !en['browser.own'], 'und aus den Sprachdateien');
  // Der eigene Reiter fuellt seine Auswahl weiterhin selbst.
  assert.ok(/function eigeneAuswahlFuellen/.test(browsers), 'die eigene Auswahl bleibt');
  assert.ok(/config\.ownSites/.test(browsers),
    'die eigenen Webseiten kommen aus der Config');
});

test('31: Webseiten sind standardmaessig dunkel', () => {
  const cfg = ladeConfig();
  const anfang = cfg.indexOf('const DEFAULT_CONFIG');
  assert.ok(anfang > 0, 'die Standardwerte gibt es');
  // Wichtig: Der Block muss bis zum echten Ende von DEFAULT_CONFIG
  // gelesen werden. Ein einfaches indexOf('};') landet in einem
  // anderen Modul (die Config ist in mehrere Dateien aufgeteilt).
  const block = cfg.slice(anfang);
  const ende = block.indexOf('\n};');
  const standard = ende > 0 ? block.slice(0, ende) : block.slice(0, 4000);
  // Wichtig: ohne diesen Schluessel war der Wert undefined - frische
  // Installationen starteten im hellen Modus.
  assert.ok(/darkWebsites:\s*true/.test(standard),
    'darkWebsites steht standardmaessig auf true');
  // Der Knopf in der Werkzeugleiste zeigt den Zustand an.
  const browsers = lies('js', 'browsers.js');
  assert.ok(/webDarkState\.set\(wv, true\)/.test(browsers),
    'der Dunkel-Knopf startet aktiv');
  // Wichtig: der Dunkelmodus kommt schon beim Aufbau der Seite, nicht
  // erst wenn sie fertig geladen ist - sonst stand sie sichtbar hell da.
  const main = ladeMain();
  assert.ok(/wc\.on\('dom-ready', anwenden\)/.test(main),
    'der Dunkelmodus kommt beim Aufbau der Seite');
  assert.ok(/wc\.on\('did-finish-load', anwenden\)/.test(main),
    'und wird nach dem Laden wiederholt');
  // Und der Webview ist schon vor dem Laden dunkel hinterlegt.
  assert.ok(/classList\.add\('dunkel'\)/.test(browsers),
    'der Webview startet mit dunklem Hintergrund');
  // Die Einstellung bleibt abschaltbar.
  const settings = ladeSettings();
  assert.ok(/darkWebsites: document\.getElementById\('setDarkWeb'\)\.checked/.test(settings),
    'die Einstellung laesst sich weiterhin umstellen');
});
