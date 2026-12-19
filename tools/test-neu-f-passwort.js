// ============================================================
// Ausbau 1.3: Wiederverwendbarer Passwort-Dialog
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const de = JSON.parse(lies('lang', 'de.json'));
const en = JSON.parse(lies('lang', 'en.json'));
const pl = require('../js/passwort-logik.js');

test('Passwort-Logik: Modi und Felder', () => {
  assert.deepStrictEqual(pl.passwortDialogFelder('eins'),
    { alt: false, passwort: true, wiederholung: false });
  assert.deepStrictEqual(pl.passwortDialogFelder('zwei'),
    { alt: false, passwort: true, wiederholung: true });
  assert.deepStrictEqual(pl.passwortDialogFelder('aendern'),
    { alt: true, passwort: true, wiederholung: true });
});

test('Passwort-Logik: Pflichtfelder und Wiederholung', () => {
  assert.deepStrictEqual(pl.passwortEingabenPruefen({ modus: 'eins', passwort: '' }),
    { ok: false, feld: 'passwort', key: 'pass.missing' });
  assert.deepStrictEqual(pl.passwortEingabenPruefen({ modus: 'zwei', passwort: 'abcdefgh', wiederholung: 'x' }),
    { ok: false, feld: 'wiederholung', key: 'pass.mismatch' });
  assert.deepStrictEqual(pl.passwortEingabenPruefen({ modus: 'aendern', alt: '', passwort: 'neu12345', wiederholung: 'neu12345' }),
    { ok: false, feld: 'alt', key: 'pass.missing' });
  assert.deepStrictEqual(pl.passwortEingabenPruefen({ modus: 'aendern', alt: 'alt12345', passwort: 'alt12345', wiederholung: 'alt12345' }),
    { ok: false, feld: 'passwort', key: 'pass.same' });
  assert.strictEqual(pl.passwortEingabenPruefen({ modus: 'eins', passwort: 'x' }).ok, true);
  assert.strictEqual(pl.passwortEingabenPruefen({ modus: 'zwei', passwort: 'langgenug', wiederholung: 'langgenug' }).ok, true);
  assert.strictEqual(pl.passwortEingabenPruefen({ modus: 'aendern', alt: 'alt12345', passwort: 'neu12345', wiederholung: 'neu12345' }).ok, true);
});

test('Passwort-Logik: Fehlercodes werden lokalisiert zugeordnet', () => {
  assert.strictEqual(pl.passwortFehlerSchluessel('passwort-kurz'), 'pass.tooShort');
  assert.strictEqual(pl.passwortFehlerSchluessel('falsch'), 'pass.wrong');
  assert.strictEqual(pl.passwortFehlerSchluessel('PASSWORT_FALSCH'), 'pass.wrong');
  assert.strictEqual(pl.passwortFehlerSchluessel('kein-safeStorage'), 'pass.noSafeStorage');
  assert.strictEqual(pl.passwortFehlerSchluessel('format'), 'pass.badFormat');
  assert.strictEqual(pl.passwortFehlerSchluessel('nicht-eingerichtet'), 'pass.notConfigured');
  assert.strictEqual(pl.passwortFehlerSchluessel('unbekannt'), '');
  for (const k of ['pass.wrong', 'pass.tooShort', 'pass.noSafeStorage', 'pass.badFormat',
    'pass.notConfigured', 'pass.same', 'pass.old', 'pass.new', 'pass.exportText',
    'pass.importText', 'pass.setupText', 'pass.changeText', 'pass.disableText']) {
    const teile = k.split('.');
    assert.ok(de[teile[0]] && de[teile[0]][teile[1]], 'de fehlt: ' + k);
    assert.ok(en[teile[0]] && en[teile[0]][teile[1]], 'en fehlt: ' + k);
  }
});

test('Passwort-Dialog: barrierearmes Modal mit allen Feldern', () => {
  const html = lies('index.html');
  assert.ok(/id="passModal"[^>]*role="dialog"[^>]*aria-modal="true"/.test(html));
  assert.ok(/aria-labelledby="passTitle"/.test(html));
  assert.ok(/aria-describedby="passText"/.test(html));
  for (const id of ['passTitle', 'passText', 'passAltWrap', 'passAlt', 'passInput',
    'passInput2', 'passWiederholung', 'passFehler', 'passOk', 'passCancel']) {
    assert.ok(html.includes('id="' + id + '"'), 'Feld fehlt: ' + id);
  }
  assert.ok(/id="passFehler"[^>]*role="alert"/.test(html));
  // Bestaetigungs-Dialog (kein window.confirm) und Lizenz-Dialog.
  assert.ok(/id="confirmModal"[^>]*role="dialog"[^>]*aria-modal="true"/.test(html));
  assert.ok(/id="licenseModal"[^>]*role="dialog"[^>]*aria-modal="true"/.test(html));
  assert.ok(/aria-labelledby="licenseTitle"[^>]*aria-describedby="licenseText"/.test(html));
});

test('Passwort-Dialog: Oeffnen, Validierung, Escape und Fokus', () => {
  const modals = lies('js', 'core', 'modals.js');
  const start = modals.indexOf('function passwortDialog(');
  assert.ok(start > 0, 'passwortDialog gibt es');
  const block = modals.slice(start, modals.indexOf('// Frage nach einem Passwort', start));
  assert.ok(/passwortEingabenPruefen\(werte\)/.test(block), 'Validierung wird benutzt');
  assert.ok(/fehler\.textContent = t\(pruef\.key\)/.test(block), 'Fehler erscheint im Dialog');
  assert.ok(/modalOeffnen\(modal, feldZuerst\)/.test(block), 'Fokus wandert in den Dialog');
  assert.ok(/_modalAbbrechen\.set\(modal, abbrechen\)/.test(block),
    'Escape/Abbrechen schliesst den Dialog sauber');
  assert.ok(/modalSchliessen\(modal\)/.test(block), 'Modal wird geschlossen');
  assert.ok(/passwortFehlerSchluessel\(code\)/.test(block), 'Fehlercodes werden uebersetzt');
  assert.ok(/ok\.disabled = true/.test(block), 'Doppelklick waehrend der Anfrage wird verhindert');
  // Kein prompt/alert/confirm in den neuen Dialogen.
  assert.ok(!/window\.prompt|window\.alert|window\.confirm/.test(block));
  const best = modals.slice(modals.indexOf('function bestaetigenDialog('));
  assert.ok(!/\bconfirm\(/.test(best.slice(0, 2500)), 'bestaetigenDialog nutzt kein window.confirm');
  // Fokus-Rueckgabe ueber die WeakMap je Modal.
  assert.ok(/_modalFokusVorher\.set\(modal, vorher\)/.test(modals));
  assert.ok(/_modalFokusVorher\.get\(modal\)/.test(modals));
  assert.ok(/fokusFalleBehandeln/.test(modals) && /fokusierbareElemente/.test(modals));
  const kurz = lies('js', 'shortcuts.js');
  assert.ok(/typeof istGesperrt === 'function' && istGesperrt\(\)/.test(kurz));
});
