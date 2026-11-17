// ============================================================
// Test: Die Oberflaechen-Tests duerfen die echten Daten nicht
// ============================================================
// Die Tests unter tools/pruefe-*.js starten die App. Ohne einen
// eigenen Ordner schreiben sie in die Config des Nutzers.
//
// Das ist tatsaechlich passiert: ein Test hat ein zweites Konto
// "Main" angelegt - mit derselben Profildatei wie das Original. Beide
// Konten haetten sich beim Start gegenseitig das Local.dat
// ueberschrieben.
//
// Und: seit die Config beim Zusammenfuehren nicht mehr loeschen kann,
// bleiben die Testkonten auch dann stehen, wenn der Test sie
// "aufraeumen" will. Das Aufraeumen laeuft jetzt ueber acc:delete.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const toolsDir = path.join(wurzel, 'tools');

const tests = fs.readdirSync(toolsDir)
  .filter(f => /^pruefe-.*\.js$/.test(f))
  .map(f => ({ name: f, quelle: fs.readFileSync(path.join(toolsDir, f), 'utf8') }));

test('jeder Oberflaechen-Test benutzt einen eigenen Ordner', () => {
  const ohne = [];
  for (const t of tests) {
    // Nur die Tests, die die App wirklich starten (also main.js
    // laden), sind gefaehrdet.
    if (!/require\([^)]*electron['"]\s*,\s*['"]main\.js/.test(t.quelle)
      && !/require\(path\.join\(__dirname, '\.\.', 'electron', 'main\.js'\)/.test(t.quelle)) continue;
    if (!/PORTABLE_EXECUTABLE_DIR/.test(t.quelle)) ohne.push(t.name);
  }
  assert.deepStrictEqual(ohne, [],
    'diese Tests schreiben in den echten Ordner: ' + ohne.join(', '));
});

test('der Kontolisten-Test raeumt ueber den eigenen Weg auf', () => {
  // Das Filtern der Liste loescht nichts mehr - beim Zusammenfuehren
  // bleiben Konten erhalten, die nicht im Renderer stehen.
  const t = tests.find(x => x.name === 'pruefe-kontoliste.js');
  assert.ok(t, 'der Test gibt es');
  assert.ok(/deleteAccount\(/.test(t.quelle),
    'das Aufraeumen laeuft ueber acc:delete');
  assert.ok(!/setConfig\(\{ accounts: .*filter/.test(t.quelle),
    'nicht mehr ueber das Filtern der Liste');
});
