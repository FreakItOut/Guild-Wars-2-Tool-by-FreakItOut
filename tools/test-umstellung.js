// Tests fuer die Umstellung der alten Konfigurationsschluessel
// ============================================================
// Frueher gab es "useLoginClick" (Anmelden per Klick statt
// -autologin). Jetzt ist der Klick der Normalfall und -autologin die
// Ausnahme. Wer vorher ausdruecklich "kein Klick" gewaehlt hatte,
// muss -autologin behalten - sonst waere die Anmeldung nach dem
// Update weg.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeConfig } = require('./sprach-test-helfer');

const wurzel = path.join(__dirname, '..');

// Frisches config.js laden (ohne den Cache aus dem Lauf davor).
function frischesConfig() {
  const p = require.resolve('../electron/config.js');
  delete require.cache[p];
  return require(p);
}

// Eine Config mit dem angegebenen Inhalt schreiben und lesen.
function liesMit(inhalt) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cfgumst-'));
  const vorher = process.env.PORTABLE_EXECUTABLE_DIR;
  process.env.PORTABLE_EXECUTABLE_DIR = tmp;
  try {
    fs.writeFileSync(path.join(tmp, 'config.json'), JSON.stringify(inhalt), 'utf8');
    const cfg = frischesConfig();
    return cfg.loadConfig();
  } finally {
    if (vorher === undefined) delete process.env.PORTABLE_EXECUTABLE_DIR;
    else process.env.PORTABLE_EXECUTABLE_DIR = vorher;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

test('wer "kein Klick" gewaehlt hatte, bekommt -autologin', () => {
  const cfg = liesMit({ gw2Exe: 'x', useLoginClick: false, accounts: [] });
  assert.strictEqual(cfg.useAutologin, true,
    'useLoginClick:false wird zu useAutologin:true');
});

test('wer den Klick gewaehlt hatte, bekommt kein -autologin', () => {
  const cfg = liesMit({ gw2Exe: 'x', useLoginClick: true, accounts: [] });
  assert.strictEqual(cfg.useAutologin, false,
    'useLoginClick:true wird zu useAutologin:false');
});

test('eine ausdrueckliche Wahl von useAutologin bleibt', () => {
  const cfg = liesMit({ gw2Exe: 'x', useAutologin: true, useLoginClick: true, accounts: [] });
  assert.strictEqual(cfg.useAutologin, true,
    'useAutologin:true bleibt erhalten');
  const cfg2 = liesMit({ gw2Exe: 'x', useAutologin: false, useLoginClick: false, accounts: [] });
  assert.strictEqual(cfg2.useAutologin, false,
    'useAutologin:false bleibt erhalten');
});

test('der alte Schluessel verschwindet aus der Config', () => {
  const cfg = liesMit({ gw2Exe: 'x', useLoginClick: true, accounts: [] });
  assert.ok(!('useLoginClick' in cfg), 'useLoginClick wird entfernt');
});

test('die Umstellung liest den alten Wert vor dem Loeschen', () => {
  // Sonst waere der Wert immer undefined und die Umstellung waere
  // wirkungslos - jeder bekamme -autologin = false.
  const q = ladeConfig();
  // Wichtig: die Umstellung laeuft jetzt ueber die Migrationskette
  // (mit Versionsangabe in der Config) - nicht mehr als Einzelcode
  // verstreut im Laden.
  assert.ok(/cfg\.useAutologin = roh\.useLoginClick === false/.test(q),
    'die Umstellung gibt es');
  // Und sie muss VOR dem Loeschen der veralteten Schluessel laufen -
  // sonst waere der alte Wert immer undefined.
  const aufruf = q.indexOf('merged = migriereConfig(parsed, merged);');
  const loeschen = q.indexOf('for (const k of VERALTETE_SCHLUESSEL) delete merged[k];');
  assert.ok(aufruf > 0, 'die Migrationen werden aufgerufen');
  assert.ok(loeschen > 0, 'das Loeschen gibt es');
  assert.ok(aufruf < loeschen,
    'der alte Wert wird VOR dem Loeschen gelesen');
  // Und es muss die Roh-Config geprueft werden: in der zusammen-
  // gefassten steht useAutologin schon durch den Standardwert auf false.
  assert.ok(/if \(roh\.useAutologin === undefined\)/.test(q),
    'geprueft wird die Roh-Config, nicht die zusammengefasste');
});
