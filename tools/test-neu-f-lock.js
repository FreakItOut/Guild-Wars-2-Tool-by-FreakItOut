// ============================================================
// Ausbau 1.3: Sperrbildschirm (Logik + Oberflaeche)
// ============================================================
// Die reine Sperr-Logik laeuft mit einem injizierten api, damit sie
// ohne Electron testbar ist. Dazu kommen Pruefungen fuer DOM, Styles
// und die Verdrahtung mit Tastensperre und Start.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const logik = require('../js/lock-logik.js');

test('Sperr-Logik: Timeouts und Status werden normalisiert', () => {
  for (const m of [5, 15, 30, 60, 120]) {
    assert.strictEqual(logik.lockTimeoutNormalisieren(m), m);
    assert.strictEqual(logik.lockTimeoutNormalisieren(String(m)), m);
  }
  assert.strictEqual(logik.lockTimeoutNormalisieren(7), 15);
  assert.strictEqual(logik.lockTimeoutNormalisieren(undefined), 15);
  assert.deepStrictEqual(logik.lockStatusNormalisieren({ eingerichtet: true, timeoutMinuten: 30 }),
    { eingerichtet: true, timeoutMinuten: 30, entsperrt: true });
  assert.deepStrictEqual(logik.lockStatusNormalisieren({ eingerichtet: true, timeoutMinuten: 30, entsperrt: false }),
    { eingerichtet: true, timeoutMinuten: 30, entsperrt: false });
  // Ohne Antwort gilt die Config als Rueckfall.
  assert.deepStrictEqual(logik.lockStatusNormalisieren(null, { lockEnabled: true, lockTimeoutMinutes: 60 }),
    { eingerichtet: true, timeoutMinuten: 60, entsperrt: true });
  assert.deepStrictEqual(logik.lockStatusNormalisieren(null, {}),
    { eingerichtet: false, timeoutMinuten: 15, entsperrt: true });
});

test('Sperr-Logik: Inaktivitaet sperrt erst nach der eingestellten Zeit', () => {
  const start = 1000000;
  const z = { eingerichtet: true, timeoutMinuten: 5, gesperrt: false };
  assert.strictEqual(logik.lockSollSperren(z, start + 4 * 60000, start), false);
  assert.strictEqual(logik.lockSollSperren(z, start + 5 * 60000, start), true);
  assert.strictEqual(logik.lockSollSperren(Object.assign({}, z, { gesperrt: true }),
    start + 60 * 60000, start), false);
  assert.strictEqual(logik.lockSollSperren(Object.assign({}, z, { eingerichtet: false }),
    start + 60 * 60000, start), false);
});

test('Sperr-Logik: Status laden, sperren, entsperren mit Mock-api', async () => {
  let jetzt = 5000000;
  const aufrufe = { sperren: 0, entsperren: 0, pruefen: [] };
  const api = {
    lockStatus: async () => ({ eingerichtet: true, timeoutMinuten: 15 }),
    lockPruefen: async (pw) => {
      aufrufe.pruefen.push(pw);
      return pw === 'geheim123' ? { ok: true } : { ok: false, fehler: 'falsch' };
    },
  };
  const l = logik.erstelleLockLogik(api, {
    jetzt: () => jetzt,
    onSperren: () => { aufrufe.sperren++; },
    onEntsperren: () => { aufrufe.entsperren++; },
  });
  const status = await l.statusLaden();
  assert.deepStrictEqual(status, { eingerichtet: true, timeoutMinuten: 15, entsperrt: true });
  assert.strictEqual(l.istGesperrt(), false);
  // Aktivitaet wird nur im entsperrten Zustand gemerkt.
  jetzt += 1000;
  l.aktivitaetMerken(jetzt);
  assert.strictEqual(l.sollSperren(), false);
  jetzt += 15 * 60000;
  assert.strictEqual(l.sollSperren(), true);
  assert.strictEqual(l.sperren(), true);
  assert.strictEqual(l.sperren(), false, 'zweites Sperren bewirkt nichts');
  assert.strictEqual(aufrufe.sperren, 1);
  // Waehrend der Sperre aendert Aktivitaet die Zeit nicht.
  const vorher = l.zustand().letzteAktivitaet;
  l.aktivitaetMerken(jetzt + 5);
  assert.strictEqual(l.zustand().letzteAktivitaet, vorher);
  // Falsches Passwort laesst gesperrt.
  const falsch = await l.entsperren('falsch');
  assert.deepStrictEqual(falsch, { ok: false, fehler: 'falsch' });
  assert.strictEqual(l.istGesperrt(), true);
  // Leeres Passwort wird nicht an die Pruefung geschickt.
  const leer = await l.entsperren('');
  assert.strictEqual(leer.ok, false);
  assert.strictEqual(aufrufe.pruefen.length, 1);
  // Richtiges Passwort entsperrt.
  const gut = await l.entsperren('geheim123');
  assert.strictEqual(gut.ok, true);
  assert.strictEqual(l.istGesperrt(), false);
  assert.strictEqual(aufrufe.entsperren, 1);
  assert.deepStrictEqual(aufrufe.pruefen, ['falsch', 'geheim123']);
});

test('Sperr-Logik: ohne eingerichtetes Schloss wird nicht gesperrt', async () => {
  const l = logik.erstelleLockLogik({
    lockStatus: async () => ({ eingerichtet: false, timeoutMinuten: 15 }),
  });
  await l.statusLaden();
  assert.strictEqual(l.sperren(), false);
  assert.strictEqual(l.istGesperrt(), false);
});

test('Sperr-Logik: entsperrt=false sperrt beim Start und ruft lockSperren', async () => {
  const aufrufe = { sperren: 0, anzeigen: 0 };
  const l = logik.erstelleLockLogik({
    lockStatus: async () => ({ eingerichtet: true, timeoutMinuten: 15, entsperrt: false }),
    lockSperren: () => { aufrufe.sperren++; return Promise.resolve({ ok: true }); },
  }, { onSperren: () => { aufrufe.anzeigen++; } });
  const status = await l.statusLaden();
  assert.strictEqual(status.entsperrt, false);
  assert.strictEqual(l.istGesperrt(), true, 'Start mit gesperrtem Vault sperrt sofort');
  assert.strictEqual(aufrufe.sperren, 1, 'Hauptprozess wird informiert');
  assert.strictEqual(aufrufe.anzeigen, 1);
});

test('Sperrbildschirm: DOM, Aria und Styles sind vorhanden', () => {
  const html = lies('index.html');
  assert.ok(/id="lockScreen"[^>]*role="dialog"[^>]*aria-modal="true"/.test(html),
    'Vollflaechiges Overlay mit role=dialog');
  for (const id of ['lockTitle', 'lockText', 'lockPasswort', 'lockFehler', 'btnLockEntsperren']) {
    assert.ok(html.includes('id="' + id + '"'), 'Element fehlt: ' + id);
  }
  assert.ok(/aria-labelledby="lockTitle"/.test(html));
  assert.ok(/aria-describedby="lockText"/.test(html));
  assert.ok(/id="lockFehler"[^>]*role="alert"[^>]*aria-live="assertive"/.test(html));
  assert.ok(/id="lockPasswort"[^>]*type="password"/.test(html));
  const css = lies('styles.css');
  assert.ok(/\.lock-screen\s*\{[^}]*position:\s*fixed/.test(css), 'Overlay ist fixiert');
  const z = /\.[^\{]*lock-screen\s*\{[^}]*z-index:\s*(\d+)/.exec(css);
  assert.ok(z && Number(z[1]) >= 1000, 'Sperrbildschirm liegt ueber allen Dialogen');
  assert.ok(/\.lock-screen\.hidden\s*\{\s*display:\s*none/.test(css));
});

test('Sperrbildschirm: Tastensperre, Fokus und Start-Verdrahtung', () => {
  const lock = lies('js', 'lock.js');
  assert.ok(/addEventListener\('keydown',\s*lockTastaturBehandeln,\s*true\)/.test(lock),
    'Capture-Handler faengt Tasten vor der App ab');
  assert.ok(/e\.key === 'Escape'/.test(lock) && /stopImmediatePropagation\(\)/.test(lock),
    'Escape/Shortcuts werden waehrend der Sperre blockiert');
  assert.ok(/fokusFalleBehandeln\(screen, e\)/.test(lock), 'Fokus bleibt im Sperrbildschirm');
  assert.ok(/60000/.test(lock), 'minuetliche Pruefung der Inaktivitaet');
  assert.ok(/mousemove/.test(lock) && /mousedown/.test(lock) && /touchstart/.test(lock),
    'Maus, Tastatur und Touch werden als Aktivitaet erkannt');
  assert.ok(/lockPruefen/.test(lock), 'Entsperren laeuft ueber lockPruefen');
  assert.ok(/lockSperren/.test(lock), 'Hauptprozess wird beim Sperren informiert');
  assert.ok(/inert/.test(lock), 'App dahinter wird waehrend der Sperre deaktiviert');
  const kurz = lies('js', 'shortcuts.js');
  assert.ok(/typeof istGesperrt === 'function' && istGesperrt\(\)/.test(kurz),
    'Tastenkuerzel sind waehrend der Sperre aus');
  const palette = lies('js', 'befehlspalette.js');
  assert.ok(/istGesperrt\(\)/.test(palette), 'Befehlspalette bleibt waehrend der Sperre zu');
  const start = lies('js', 'start.js');
  assert.ok(/startSperre\(\)/.test(start), 'der Start richtet die Sperre ein');
  const html = lies('index.html');
  const iLogik = html.indexOf('js/lock-logik.js');
  const iLock = html.indexOf('js/lock.js');
  assert.ok(iLogik > 0 && iLock > iLogik, 'lock.js wird nach der reinen Logik geladen');
});
