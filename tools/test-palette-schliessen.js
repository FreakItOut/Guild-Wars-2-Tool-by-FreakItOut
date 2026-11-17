// ============================================================
// Tests fuer die Befehlspalette
// ============================================================
// Die Palette war vorher ein Overlay im Hauptfenster. Der
// "Schliessen"-Knopf und ESC haben dort nicht zuverlaessig
// gewirkt - auf manchen Rechnern kam der Klick nicht an.
//
// Deshalb ist die Palette jetzt ein eigenes Fenster:
//
//   electron/main/palette.js        das Fenster (Hauptprozess)
//   electron/main/palette.html      die Oberflaeche
//   electron/main/palette-fenster.js die Anzeige
//   js/befehlspalette.js            die Liste im Hauptfenster
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');

// ---------- 1: die Dateien sind da ----------

test('1: die Palette hat ihre eigenen Dateien', () => {
  for (const datei of [
    'electron/main/palette.js',
    'electron/main/palette.html',
    'electron/main/palette-fenster.js',
  ]) {
    assert.ok(fs.existsSync(path.join(wurzel, datei)), datei + ' gibt es');
  }
});

// ---------- 2: die Palette ist ein eigenes Fenster ----------

test('2: die Palette ist ein eigenes Fenster', () => {
  const p = lies('electron', 'main', 'palette.js');
  assert.ok(/new BrowserWindow\(/.test(p), 'sie erzeugt ein BrowserWindow');
  // Wichtig: Das Fenster liegt immer oben. Sonst waere es hinter dem
  // Hauptfenster.
  assert.ok(/alwaysOnTop: true/.test(p), 'das Fenster liegt immer oben');
  // Und es hat keinen Rahmen - es soll wie das alte Overlay aussehen.
  assert.ok(/frame: false/.test(p), 'das Fenster hat keinen Rahmen');
  // Wichtig: "focusable" - ohne das bekommen die Klicks und die
  // Tastatur das Fenster nicht.
  assert.ok(/setFocusable\(true\)/.test(p), 'das Fenster kann den Fokus bekommen');
});

// ---------- 3: der Knopf schliesst das Fenster ----------

test('3: der Knopf schliesst das Fenster', () => {
  const h = lies('electron', 'main', 'palette.html');
  assert.ok(/id="schliessen"/.test(h), 'der Knopf hat die Id schliessen');
  const f = lies('electron', 'main', 'palette-fenster.js');
  assert.ok(/getElementById\('schliessen'\)/.test(f), 'der Knopf wird gesucht');
  assert.ok(/paletteSchliessen/.test(f), 'der Knopf ruft paletteSchliessen');
  // Wichtig: Es darf KEIN "require" geben - das Fenster laeuft mit
  // "nodeIntegration: false". Vorher stand dort ein
  // "require('electron')" - das hat die ganze Datei zum Absturz
  // gebracht und der Knopf bekam nie seinen Handler.
  //
  // Wichtig: Die Kommentare erwaehnen "require" - deshalb wird der
  // Code ohne die Kommentare geprueft.
  const code = f.split('\n')
    .filter(z => !/^\s*(\/\/|\*|\/\*)/.test(z))
    .join('\n');
  assert.ok(!/require\(/.test(code), 'die Datei braucht kein require');
});

// ---------- 4: ESC schliesst das Fenster ----------

test('4: ESC schliesst das Fenster', () => {
  const f = lies('electron', 'main', 'palette-fenster.js');
  // Wichtig: Das muss im Fenster selbst passieren. Ein rahmenloses
  // Fenster bekommt die Tastaturereignisse nicht vom Hauptprozess.
  assert.ok(/document\.addEventListener\('keydown'[\s\S]{0,400}?Escape[\s\S]{0,300}?paletteSchliessen/.test(f),
    'ESC wird im Fenster behandelt');
  // Und der Hauptprozess auch - fuer den Fall, dass das Fenster
  // doch den Fokus hat.
  const p = lies('electron', 'main', 'palette.js');
  assert.ok(/on\('keydown'[\s\S]{0,400}?Escape[\s\S]{0,300}?paletteSchliessen/.test(p),
    'der Hauptprozess behandelt ESC auch');
});

// ---------- 5: die Liste kommt vom Hauptfenster ----------

test('5: die Liste kommt vom Hauptfenster', () => {
  // Wichtig: Das Paletten-Fenster kennt den Zustand nicht
  // (config, WEB_TABS). Die Treffer rechnet das Hauptfenster.
  const b = lies('js', 'befehlspalette.js');
  assert.ok(/function paletteFiltern/.test(b), 'das Hauptfenster filtert');
  assert.ok(/paletteListe/.test(b), 'das Hauptfenster schickt die Liste');
  const p = lies('electron', 'main', 'palette.js');
  assert.ok(/palette:eintraege/.test(p), 'die Liste geht an das Fenster');
});

// ---------- 6: die Auswahl wird ausgefuehrt ----------

test('6: die Auswahl wird ausgefuehrt', () => {
  const b = lies('js', 'befehlspalette.js');
  assert.ok(/function paletteAusfuehren/.test(b), 'es gibt paletteAusfuehren');
  // Wichtig: Die Reiter werden ueber ihren Namen angesprochen. Vorher
  // hatte jeder Eintrag eine eigene Funktion - die konnte nicht
  // ueber IPC geschickt werden.
  assert.ok(/id\.startsWith\('tab:'\)/.test(b), 'die Reiter werden behandelt');
  assert.ok(/data-view/.test(b), 'der Reiter wird angeklickt');
});

// ---------- 7: der Knopf ist sichtbar ----------

test('7: der Knopf ist gut sichtbar', () => {
  const h = lies('electron', 'main', 'palette.html');
  assert.ok(/class="schliessen"/.test(h), 'der Knopf hat die Klasse schliessen');
  // Wichtig: Der Text steht drin - ein "×" waere in der dunklen
  // Oberflaeche fast unsichtbar.
  assert.ok(/>Schließen</.test(h), 'der Knopf hat einen Text');
  // Und er steht VOR dem Eingabefeld? Nein - daneben. Der Knopf
  // muss gross genug sein.
  assert.ok(/white-space:\s*nowrap/.test(h), 'der Text bleibt in einer Zeile');
  assert.ok(/padding:\s*0\s+16px/.test(h), 'der Knopf hat Innenabstand');
});
