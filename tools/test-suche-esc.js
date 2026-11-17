// ============================================================
// Tests fuer das ESC in den Suchfeldern
// ============================================================
// ESC loescht zuerst den Text im Suchfeld und schliesst erst beim
// zweiten ESC den Dialog.
//
// Wichtig: Vorher hat ESC im Suchfeld den ganzen Dialog zugemacht.
// Der Nutzer wollte nur die Suche loeschen (nach einer falschen
// Eingabe) - und hat stattdessen die Einstellungen verloren.
//
// Das hier prueft die Funktion wirklich - mit einem nachgebauten
// DOM. So wird nicht nur nach dem Text gesucht, sondern das
// Verhalten nachgestellt.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');

// Die Funktion aus dem Modul holen.
//
// Wichtig: Das Modul ist ein Skript fuer den Renderer - es laeuft
// im Browser. Fuer den Test wird nur die Funktion herausgeschnitten
// und in einer Umgebung ausgefuehrt, die das noetige Minimum
// bietet.
function ladeFunktion() {
  const quelle = lies('js', 'core', 'modals.js');
  const start = quelle.indexOf('function sucheLeeren(e) {');
  assert.ok(start > 0, 'die Funktion sucheLeeren gibt es');
  // Die Funktion endet bei der ersten Zeile, die nur "}" ist.
  const rest = quelle.slice(start);
  const ende = rest.indexOf('\n}');
  const code = rest.slice(0, ende + 2);
  // In einer Funktion ausfuehren, damit sie nach aussen sichtbar wird.
  const fabrik = new Function(code + '\nreturn sucheLeeren;');
  return fabrik();
}

// Ein Eingabefeld nachbauen.
function feld({ id, type = 'search', wert = '', inView = true, inModal = false }) {
  const el = {
    tagName: 'INPUT',
    type,
    id,
    value: wert,
    focused: false,
    preventDefaultCalled: false,
    stopPropagationCalled: false,
    dispatchEvent(ev) {
      // Der Filter setzt den Wert zurueck - das entspricht dem
      // echten Verhalten der Suchfelder.
      if (ev && ev.type === 'input') this.inputGefeuert = true;
      return true;
    },
    focus() { this.focused = true; },
    closest(selektor) {
      // Nur die beiden Bereiche gelten als "eigen".
      const teile = selektor.split(',').map(x => x.trim());
      for (const t of teile) {
        if (t === '#settingsModal' && inModal) return { id: 'settingsModal' };
        if (t === '.view' && inView) return { className: 'view' };
      }
      return null;
    },
  };
  return el;
}

// Ein Tastendruck nachbauen.
function taste(key, ziel) {
  return {
    key,
    target: ziel,
    preventDefault() { this.preventDefaultCalled = true; },
    stopPropagation() { this.stopPropagationCalled = true; },
  };
}

// ---------- 1: das Suchfeld wird geleert ----------

test('1: ESC leert das Suchfeld', () => {
  const sucheLeeren = ladeFunktion();
  const el = feld({ id: 'accSearch', wert: 'mein konto' });
  const e = taste('Escape', el);

  const geleert = sucheLeeren(e);

  assert.strictEqual(geleert, true, 'die Funktion meldet, dass sie geleert hat');
  assert.strictEqual(el.value, '', 'der Text ist weg');
  assert.ok(el.inputGefeuert, 'der Filter wurde neu gezeichnet');
  assert.ok(e.preventDefaultCalled, 'die Taste wurde abgefangen');
  assert.ok(e.stopPropagationCalled, 'der Dialog wurde nicht geschlossen');
});

// ---------- 2: der Dialog bleibt beim ersten ESC offen ----------

test('2: beim ersten ESC bleibt der Dialog offen', () => {
  const sucheLeeren = ladeFunktion();
  const el = feld({ id: 'setSearch', wert: 'discord', inView: false, inModal: true });
  const e = taste('Escape', el);

  assert.strictEqual(sucheLeeren(e), true, 'das Suchfeld hat den ESC bekommen');
  assert.strictEqual(el.value, '', 'der Text ist weg');
  // Und das Feld behaelt den Fokus - der Nutzer kann weitertippen.
  assert.ok(el.focused, 'der Fokus bleibt im Feld');
});

// ---------- 3: ein leeres Feld laesst den Dialog schliessen ----------

test('3: ein leeres Feld laesst den ESC durch', () => {
  const sucheLeeren = ladeFunktion();
  const el = feld({ id: 'accSearch', wert: '' });
  const e = taste('Escape', el);

  assert.strictEqual(sucheLeeren(e), false,
    'die Funktion meldet false - der Dialog darf schliessen');
  assert.ok(!e.preventDefaultCalled, 'die Taste wurde nicht abgefangen');
});

// ---------- 4: die normalen Textfelder bleiben unberuehrt ----------

test('4: ESC loescht keine normalen Eingabefelder', () => {
  const sucheLeeren = ladeFunktion();
  // Das Feld des Kontodialogs (Name).
  const el = feld({ id: 'accName', type: 'text', wert: 'Mein Konto', inView: false, inModal: true });
  const e = taste('Escape', el);

  assert.strictEqual(sucheLeeren(e), false, 'die Funktion fasst es nicht an');
  assert.strictEqual(el.value, 'Mein Konto', 'der Text ist noch da');
  assert.ok(!e.preventDefaultCalled, 'die Taste wurde nicht abgefangen');
});

// ---------- 5: die Felder der Web-Reiter bleiben unberuehrt ----------

test('5: die Suchfelder der Web-Reiter bleiben unberuehrt', () => {
  const sucheLeeren = ladeFunktion();
  // Ein Feld, das weder in einem Reiter noch im Einstellungsdialog
  // liegt - z. B. in einem eingebetteten Webview.
  const el = feld({ id: 'gastFeld', wert: 'text', inView: false, inModal: false });
  const e = taste('Escape', el);

  assert.strictEqual(sucheLeeren(e), false, 'die Funktion fasst es nicht an');
  assert.strictEqual(el.value, 'text', 'der Text ist noch da');
});

// ---------- 6: alle vier Suchfelder sind erfasst ----------

test('6: alle vier Suchfelder sind type="search"', () => {
  const html = lies('index.html');
  for (const id of ['accSearch', 'logSearch', 'evSuche', 'setSearch']) {
    const m = new RegExp('id="' + id + '"[^>]*type="search"').exec(html);
    assert.ok(m, id + ' ist ein Suchfeld');
  }
});

// ---------- 7: der ESC-Handler ruft die Funktion ----------

test('7: der ESC-Handler leert zuerst die Suche', () => {
  const core = lies('js', 'core', 'modals.js');
  // Der ESC-Handler muss die Suche VOR dem Schliessen pruefen.
  const escBlock = core.slice(core.indexOf("e.key !== 'Escape'"));
  const suchePos = escBlock.indexOf('sucheLeeren(e)');
  const modalPos = escBlock.indexOf('dialogSchliessenMitFrage(offen)');
  assert.ok(suchePos > 0, 'der ESC-Handler ruft sucheLeeren');
  assert.ok(modalPos > suchePos,
    'die Suche wird zuerst geprueft, danach der Dialog');
});

// ---------- 8: die Kuerzelliste nennt das Verhalten ----------

test('8: die Kuerzelliste erklaert ESC', () => {
  const kurz = lies('js', 'shortcuts.js');
  assert.ok(/ESC/.test(kurz), 'ESC steht in der Kuerzelliste');
  // Und die Sprachdatei erklaert, was passiert.
  const de = JSON.parse(lies('lang', 'de.json'));
  const en = JSON.parse(lies('lang', 'en.json'));
  assert.ok(de.shortcut && de.shortcut.esc, 'es gibt einen Text fuer ESC');
  assert.ok(en.shortcut && en.shortcut.esc, 'es gibt einen Text fuer ESC (EN)');
  // Wichtig: Der Text muss sagen, dass zuerst der Text geloescht wird.
  assert.ok(/Suchfeld/i.test(de.shortcut.esc), 'der deutsche Text erklaert die Suche');
  assert.ok(/search field/i.test(en.shortcut.esc), 'der englische Text erklaert die Suche');
});

// ---------- 9: die README erklaert es auch ----------

test('9: die README erklaert das Verhalten von ESC', () => {
  const de = lies('README.md');
  const en = lies('README.en.md');
  assert.ok(/ESC/.test(de), 'ESC steht in der deutschen README');
  assert.ok(/ESC/.test(en), 'ESC steht in der englischen README');
  // Wichtig: Die README muss sagen, dass die normalen Eingabefelder
  // NICHT geleert werden - sonst waertet der Nutzer sich ueber den
  // Datenverlust.
  assert.ok(/nicht.*geleert|werden\s+nicht/i.test(de),
    'die deutsche README warnt vor dem Leeren der Eingabefelder');
  assert.ok(/not.*cleared|are\s+not/i.test(en),
    'die englische README warnt vor dem Leeren der Eingabefelder');
});
