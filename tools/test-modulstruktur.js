// ============================================================
// Tests fuer die Modulstruktur
// ============================================================
// Diese Tests sichern die Aufteilung des Codes ab:
//   #1  kein doppelter Cache in der Konfiguration
//   #3  die Zeitlogik liegt in einem eigenen Modul
//   #7  das PowerShell-Skript liegt als Datei vor
//   #8  der Start-/Stopp-Block liegt in launch.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ladeLaunch, ladeCore, ladeConfig, ladeIpc, ladeMain } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');

// Alle JavaScript-Dateien des Projekts.
function alleJsDateien() {
  const liste = [];
  for (const ordner of ['electron', 'js']) {
    const pfad = path.join(wurzel, ordner);
    for (const datei of fs.readdirSync(pfad)) {
      if (datei.endsWith('.js')) liste.push(path.join(pfad, datei));
    }
  }
  return liste;
}

test('keine doppelten Funktionsdefinitionen', () => {
  const probleme = [];
  for (const pfad of alleJsDateien()) {
    const c = fs.readFileSync(pfad, 'utf8');
    const zaehler = new Map();
    for (const m of c.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\(/g)) {
      zaehler.set(m[1], (zaehler.get(m[1]) || 0) + 1);
    }
    for (const [name, anzahl] of zaehler) {
      if (anzahl > 1) {
        probleme.push(path.relative(wurzel, pfad) + ': ' + name + ' (' + anzahl + 'x)');
      }
    }
  }
  assert.deepStrictEqual(probleme, [], 'doppelte Definitionen: ' + probleme.join(', '));
});

test('die Konfiguration hat genau einen Cache-Verwerfer', () => {
  const c = ladeConfig();
  const anzahl = [...c.matchAll(/function\s+leereConfigCache\s*\(/g)].length;
  assert.strictEqual(anzahl, 1, 'leereConfigCache ist einmal definiert');
  // Der Cache muss auch den Zeitstempel zuruecksetzen, sonst meldet
  // configGeaendert() danach faelschlich "geaendert".
  assert.ok(/function leereConfigCache\s*\(\)\s*\{\s*_cfgRoh = null;\s*_cfgMtime = 0;/.test(c),
    'leereConfigCache setzt auch den Zeitstempel zurueck');
});

test('die Konfiguration prueft den Aenderungszeitpunkt', () => {
  const c = ladeConfig();
  assert.ok(/function configGeaendert\s*\(/.test(c), 'configGeaendert gibt es');
  assert.ok(/configGeaendert\(\);/.test(c), 'loadConfig ruft configGeaendert auf');
  // Beide Funktionen sind nur fuer die config.js zustaendig - sie
  // werden von aussen nicht gebraucht.
  //
  // Wichtig: Geprueft wird nur der Export-Block der Fassade. Sonst
  // wuerde der Regex quer durch alle Module laufen.
  const fassade = fs.readFileSync(path.join(wurzel, 'electron', 'config.js'), 'utf8');
  const exportBlock = fassade.match(/module\.exports\s*=\s*\{([\s\S]*?)\n\};/);
  assert.ok(exportBlock, 'die Fassade hat einen Export-Block');
  assert.ok(!/configGeaendert/.test(exportBlock[1]),
    'configGeaendert wird nicht exportiert');
  assert.ok(!/leereConfigCache/.test(exportBlock[1]),
    'leereConfigCache wird nicht exportiert');
});

test('das Kopieren vergleicht den Inhalt, nicht nur Groesse und Zeit', () => {
  const c = ladeConfig();
  assert.ok(/function dateiFingerabdruck\s*\(/.test(c), 'dateiFingerabdruck gibt es');
  // Wichtig: der Vergleich ist asynchron (await) - vorher wurden
  // zweimal 65 MB blockierend gelesen und gehasht. Die Oberflaeche
  // stand dabei mehrere Sekunden still.
  assert.ok(/await dateiFingerabdruck\(src\) === await dateiFingerabdruck\(dst\)/.test(c),
    'copyChecked vergleicht die Fingerabdruecke');
  assert.ok(/createReadStream/.test(c),
    'und liest die Datei streamend (ohne den Hauptprozess zu blockieren)');
  assert.ok(!/Math\.abs\(a\.mtimeMs - b\.mtimeMs\) < 2000/.test(c),
    'die alte Toleranz von 2 Sekunden ist entfernt');
});

test('die Zeitlogik liegt in js/eventtimer-logik.js', () => {
  const logik = lies('js', 'eventtimer-logik.js');
  for (const fn of ['naechsterSpawn', 'laeuftGerade', 'aktuellerSpawnBeginn',
    'naechsterTagesReset', 'naechsterWoechentlicherReset', 'sortiereErweiterungen']) {
    assert.ok(new RegExp('function\\s+' + fn + '\\s*\\(').test(logik),
      fn + ' liegt in der Logik');
  }
  assert.ok(/EXP_REIHENFOLGE/.test(logik), 'EXP_REIHENFOLGE liegt in der Logik');

  // Im Eventtimer duerfen die Funktionen nicht noch einmal stehen.
  const timer = lies('js', 'eventtimer.js');
  for (const fn of ['naechsterSpawn', 'laeuftGerade', 'naechsterTagesReset',
    'naechsterWoechentlicherReset', 'sortiereErweiterungen']) {
    assert.ok(!new RegExp('function\\s+' + fn + '\\s*\\(').test(timer),
      fn + ' ist nicht doppelt im Eventtimer');
  }
});

test('das PowerShell-Skript liegt als Datei vor', () => {
  const ps = path.join(wurzel, 'electron', 'scripts', 'auto.ps1');
  assert.ok(fs.existsSync(ps), 'electron/scripts/auto.ps1 fehlt');
  const inhalt = fs.readFileSync(ps, 'utf8');
  assert.ok(inhalt.includes('$ErrorActionPreference'), 'Skript hat den Kopf');
  assert.ok(inhalt.includes('Say "STEP=start"'), 'Skript hat den Startschritt');
  assert.ok(inhalt.length > 5000, 'Skript hat Inhalt (' + inhalt.length + ' Zeichen)');

  // Im JavaScript darf es nicht mehr als Text stehen.
  const gw2auto = lies('electron', 'gw2auto.js');
  assert.ok(!/const PS = \[/.test(gw2auto), 'kein PowerShell-Text mehr im JavaScript');
  assert.ok(/scripts['"],\s*['"]auto\.ps1/.test(gw2auto), 'die Datei wird geladen');
});

test('das PowerShell-Skript ist gueltig', () => {
  const ps = path.join(wurzel, 'electron', 'scripts', 'auto.ps1');
  const inhalt = fs.readFileSync(ps, 'utf8');
  // Paarige Anfuehrungszeichen und Klammern - eine grobe Pruefung,
  // die einen beim Wegschneiden der Datei halbierten Text aufdeckt.
  const anfuehrungszeichen = (inhalt.match(/"/g) || []).length;
  assert.strictEqual(anfuehrungszeichen % 2, 0, 'gerade Anzahl Anfuehrungszeichen');
  const klammernAuf = (inhalt.match(/\{/g) || []).length;
  const klammernZu = (inhalt.match(/\}/g) || []).length;
  assert.strictEqual(klammernAuf, klammernZu, 'geschweifte Klammern passen zusammen');
});

test('der Start-/Stopp-Block liegt in electron/launch.js', () => {
  const main = ladeMain();
  const launch = ladeLaunch();

  // Die Handler sind in launch.js...
  for (const handler of ['launch:start', 'launch:setup', 'launch:stop', 'launch:states']) {
    assert.ok(launch.includes("ipcMain.handle('" + handler + "'"),
      handler + ' liegt in launch.js');
    assert.ok(!main.includes("ipcMain.handle('" + handler + "'"),
      handler + ' steht nicht mehr in main.js');
  }
  // ...und main.js meldet sie an.
  assert.ok(/registerLaunch\(\{/.test(main), 'main.js ruft registerLaunch auf');
  assert.ok(/require\('\.\/launch'\)/.test(main), 'main.js laedt launch.js');
});

test('main.js ist deutlich kuerzer geworden', () => {
  // Wichtig: Hier wird nur die main.js selbst gemessen. Die Module
  // in electron/main/ sind eigene Dateien - die zaehlen nicht hier.
  //
  // Vorher standen in main.js ueber 1400 Zeilen. Jetzt sind es noch
  // gut 700 - der Rest liegt in electron/main/.
  const main = lies('electron', 'main.js');
  const zeilen = main.split('\n').length;
  // Wichtig: die Grenze ist weich. main.js waechst, wenn etwas
  // hinzukommt, das der Hauptprozess selbst braucht (z.B. die
  // Desktop-Meldung beim Anmelden). Das Ziel ist "deutlich kuerzer
  // als am Anfang" - nicht "darf nie wachsen".
  assert.ok(zeilen < 800, 'main.js hat ' + zeilen + ' Zeilen (vorher 1422)');
});

test('die Module des Hauptprozesses liegen in electron/main/', () => {
  // Wichtig: Ohne diese Module waere main.js wieder 1400 Zeilen
  // lang. Der Test sichert die Aufteilung ab.
  const ordner = path.join(wurzel, 'electron', 'main');
  assert.ok(fs.existsSync(ordner), 'der Ordner electron/main/ existiert');
  const dateien = fs.readdirSync(ordner).filter(f => f.endsWith('.js'));
  assert.ok(dateien.length >= 3, 'es sind mehrere Module (' + dateien.length + ')');
  // Jedes Modul muss eine registriere-Funktion haben.
  //
  // Wichtig: Ausgenommen ist "palette-fenster.js" - das ist das Skript
  // im Fenster der Befehlspalette. Es laeuft im Browser des Fensters
  // und kennt keinen Zustand. Es ist kein Modul des Hauptprozesses.
  for (const d of dateien) {
    if (d === 'palette-fenster.js' || d === 'mini-fenster.js') continue;
    const inhalt = fs.readFileSync(path.join(ordner, d), 'utf8');
    assert.ok(/function registriere\(ctx\)/.test(inhalt),
      d + ' hat eine registriere-Funktion');
    // Wichtig: Manche Module geben ausser der Funktion noch
    // Konstanten frei (z. B. die Liste der Webview-Berechtigungen).
    assert.ok(/module\.exports\s*=\s*\{[^}]*\bregistriere\b[^}]*\}/.test(inhalt),
      d + ' gibt die registriere-Funktion weiter');
  }
  // Und main.js muss sie einbinden.
  //
  // Wichtig: Ausgenommen ist "palette-fenster.js" - das laedt die
  // HTML-Datei des Paletten-Fensters, nicht main.js.
  const main = lies('electron', 'main.js');
  for (const d of dateien) {
    if (d === 'palette-fenster.js' || d === 'mini-fenster.js') continue;
    assert.ok(main.includes("require('./main/" + d.replace(/\.js$/, '') + "')"),
      'main.js bindet ' + d + ' ein');
  }
  // Und das Fenster-Skript wird von der HTML-Datei geladen.
  const paletteHtml = lies('electron', 'main', 'palette.html');
  assert.ok(paletteHtml.includes('palette-fenster.js'),
    'die Palette-HTML laedt palette-fenster.js');
});

test('die Benachrichtigung laeuft ueber den Hauptprozess', () => {
  const preload = lies('electron', 'preload.js');
  assert.ok(/notify:/.test(preload), 'preload.js meldet notify weiter');
  const ipc = ladeIpc();
  assert.ok(/ipcMain\.handle\('notify:show'/.test(ipc), 'ipc.js hat den Handler');
  assert.ok(/new Notification\(/.test(ipc), 'ipc.js erzeugt die Benachrichtigung');
});

test('der Zeitplan wird regelmaessig aktualisiert', () => {
  const ipc = ladeIpc() + lies('electron', 'evplan.js');
  // Der Cache im Hauptprozess muss ablaufen, sonst waere die
  // regelmaessige Aktualisierung wirkungslos.
  assert.ok(/EV_PLAN_MAX_AGE/.test(ipc), 'der Plan-Cache hat ein Ablaufdatum');
  assert.ok(/Date\.now\(\) - evPlanStand < EV_PLAN_MAX_AGE/.test(ipc),
    'der Cache wird nur innerhalb der Frist verwendet');

  const timer = lies('js', 'eventtimer.js');
  assert.ok(/function startePlanAktualisierung/.test(timer), 'der Plan-Timer gibt es');
  assert.ok(/30 \* 60 \* 1000/.test(timer), 'der Plan wird alle 30 Minuten geholt');

  const app = lies('js', 'app.js') + lies('js', 'start.js');
  assert.ok(/startePlanAktualisierung\(\)/.test(app), 'der Plan-Timer wird gestartet');
});

test('der Eventtimer meldet neue Spawns', () => {
  // Wichtig: die Pruefung laeuft im HAUPTPROZESS. Die Timer des
  // Renderers sterben, sobald das Fenster geschlossen wird - und
  // "Tool zu, GW2 spielen, im Tray lassen" ist der Normalfall. Dann
  // kam gar keine Welt-Boss-Meldung mehr.
  const plan = lies('electron', 'evplan.js');
  assert.ok(/function pruefeSpawns/.test(plan), 'die Spawn-Pruefung gibt es');
  assert.ok(/istWeltBoss|Welt-Boss/.test(plan), 'nur Welt-Bosses werden gemeldet');
  assert.ok(/function startWächter/.test(plan), 'der Wächter gibt es');
  const main = ladeMain();
  assert.ok(/evplan\.startWächter\(/.test(main),
    'der Wächter laeuft im Hauptprozess');
  // Und der Renderer startet ihn NICHT mehr.
  const app = lies('js', 'app.js') + lies('js', 'start.js');
  assert.ok(!/starteSpawnPruefung\(\)/.test(app),
    'der Renderer startet keine eigene Spawn-Pruefung');
});

test('es kann nur eine Instanz laufen', () => {
  // Ohne Sperre startet das Tool mehrfach. Jede Instanz hat einen
  // eigenen Zustand und schreibt beim Beenden das Local.dat als
  // Profil - die zweite Instanz zerstoert dabei das Profil der
  // ersten (65 MB mit Konto wurden so zu 23 MB ohne Konto).
  const main = ladeMain();
  assert.ok(/app\.requestSingleInstanceLock\(\)/.test(main),
    'die Einzelinstanz-Sperre wird angefordert');
  assert.ok(/second-instance/.test(main),
    'ein zweiter Start holt das laufende Fenster nach vorne');
  assert.ok(/if \(!einzigeInstanz\) \{\s*app\.quit\(\);/.test(main),
    'die zweite Instanz beendet sich sofort');
});

test('die Knoepfe der Konto-Karte bleiben nach dem Start klickbar', () => {
  // Das Diff-Rendering ersetzt den Inhalt der Konto-Karte bei jedem
  // Statuswechsel. Haengen die Klick-Handler direkt an den Knoepfen,
  // waeren die neuen Knoepfe ohne Funktion - nach dem ersten Start
  // waere kein Knopf der Karte mehr klickbar.
  //
  // Deshalb muss der Handler am Container haengen und den Knopf beim
  // Klick heraus suchen.
  const core = ladeCore();
  assert.ok(/accountListEl\.addEventListener\('click'/.test(core),
    'der Klick-Handler haengt am Container');
  assert.ok(/e\.target\.closest\('button\[data-action\]'\)/.test(core),
    'der Knopf wird beim Klick herausgesucht');
  assert.ok(!/card\.querySelectorAll\('button'\)\.forEach\(btn => \{\s*btn\.addEventListener/.test(core),
    'keine Klick-Handler direkt an den Knoepfen');
  // Das Diff-Rendering ersetzt den Karten-Inhalt - das ist der Grund
  // fuer die Ereignisdelegation.
  assert.ok(/karte\.innerHTML = neu\.innerHTML;/.test(core),
    'das Diff-Rendering ersetzt den Karten-Inhalt');
});
