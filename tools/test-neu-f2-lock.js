// ============================================================
// Runde 2 (1.3.0): Sperre/Vault-UI
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const logik = require('../js/lock-logik.js');
const pwLogik = require('../js/passwort-logik.js');
const de = JSON.parse(lies('lang', 'de.json'));
const en = JSON.parse(lies('lang', 'en.json'));

test('R2 Lock: entsperrt-Flag wird normalisiert und Start sperrt sofort', async () => {
  assert.strictEqual(logik.lockStatusNormalisieren({ eingerichtet: true, entsperrt: false }).entsperrt, false);
  assert.strictEqual(logik.lockStatusNormalisieren({ eingerichtet: true }).entsperrt, true);
  assert.strictEqual(logik.lockStatusNormalisieren({ eingerichtet: false, entsperrt: false }).entsperrt, true);
  let hauptSperren = 0;
  let anzeigen = 0;
  let entsperrt = 0;
  const api = {
    lockStatus: async () => ({ eingerichtet: true, timeoutMinuten: 15, entsperrt: false }),
    lockSperren: async () => { hauptSperren++; return { ok: true }; },
    lockPruefen: async (pw) => pw === 'geheim123' ? { ok: true } : { ok: false, fehler: 'falsch' },
  };
  const l = logik.erstelleLockLogik(api, {
    onSperren: () => { anzeigen++; },
    onEntsperren: () => { entsperrt++; },
  });
  const status = await l.statusLaden();
  assert.strictEqual(status.entsperrt, false);
  assert.strictEqual(l.istGesperrt(), true);
  assert.strictEqual(hauptSperren, 1, 'lockSperren wird beim Sperren aufgerufen');
  assert.strictEqual(anzeigen, 1);
  const ok = await l.entsperren('geheim123');
  assert.strictEqual(ok.ok, true);
  assert.strictEqual(l.istGesperrt(), false);
  assert.strictEqual(entsperrt, 1);
  // Inaktivitaetstimer: nach dem Entsperren zaehlt wieder neue Aktivitaet.
  assert.strictEqual(l.sollSperren(Date.now() + 60000), false);
});

test('R2 Lock: Timeout-Sperre ruft lockSperren auf und Fehlercodes sind lokalisiert', async () => {
  let hauptSperren = 0;
  let jetzt = 1000000;
  const l = logik.erstelleLockLogik({
    lockStatus: async () => ({ eingerichtet: true, timeoutMinuten: 5, entsperrt: true }),
    lockSperren: () => { hauptSperren++; },
    lockPruefen: async () => ({ ok: false, fehler: 'vault-fehler' }),
  }, { jetzt: () => jetzt });
  await l.statusLaden();
  jetzt += 5 * 60000;
  assert.strictEqual(l.sollSperren(), true);
  assert.strictEqual(l.sperren(), true);
  assert.strictEqual(hauptSperren, 1);
  const r = await l.entsperren('irgendwas');
  assert.strictEqual(r.ok, false);
  assert.strictEqual(pwLogik.passwortFehlerSchluessel('gesperrt'), 'pass.gesperrt');
  assert.strictEqual(pwLogik.passwortFehlerSchluessel('vault-fehler'), 'pass.vaultError');
  assert.strictEqual(pwLogik.passwortFehlerSchluessel('kein-safeStorage'), 'pass.noSafeStorage');
  for (const k of ['gesperrt', 'vaultError']) {
    assert.ok(de.pass[k] && en.pass[k], 'pass.' + k + ' fehlt');
    assert.ok(de.lock[k] && en.lock[k], 'lock.' + k + ' fehlt');
  }
  const lockJs = lies('js', 'lock.js');
  assert.ok(/lockSperren/.test(lockJs), 'lock.js reicht lockSperren an den Hauptprozess weiter');
  assert.ok(/lockTimerNeuStarten/.test(lockJs), 'Inaktivitaetstimer wird neu gestartet');
  assert.ok(/pass\.gesperrt/.test(lockJs) && /pass\.vaultError/.test(lockJs));
});

test('R2 Sicherheit: Vault-/Hintergrund-Hinweise und Status neu laden', () => {
  const html = lies('index.html');
  for (const k of ['set.lockVaultHint', 'set.lockBackgroundHint']) {
    assert.ok(html.includes('data-i18n="' + k + '"'), 'Hinweis fehlt: ' + k);
    const [a, b] = k.split('.');
    assert.ok(de[a] && de[a][b], 'de fehlt: ' + k);
    assert.ok(en[a] && en[a][b], 'en fehlt: ' + k);
  }
  assert.ok(/Vault/.test(de.set.lockVaultHint));
  assert.ok(/Master-Passwort/.test(de.set.lockVaultHint));
  assert.ok(/Hintergrund-Benachrichtigungen/.test(de.set.lockBackgroundHint));
  const sec = lies('js', 'settings', 'sicherheit.js');
  assert.ok(/lockStatusAktualisieren/.test(sec), 'Status wird nach Aenderungen neu geladen');
  assert.ok(/jetztSperren\(min\)/.test(sec), 'Jetzt sperren nutzt die Sperr-Logik');
  assert.ok(/lockSperren/.test(sec), 'Rueckfall ruft lockSperren direkt');
});
