// ============================================================
// Ausbau 1.3 Runde 2: Sicherungs-Hygiene, Status, Exportliste
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2b2backup-'));
process.env.PORTABLE_EXECUTABLE_DIR = tmp;
const config = require('../electron/config.js');
const backup = require('../electron/backup.js');
const zip = require('../electron/zip.js');

const sicherungsOrdner = () => path.join(tmp, 'sicherung');

function setzeRegeln(regeln) {
  const cfg = config.loadConfig();
  Object.assign(cfg, { backupDir: '', backupAutoKeep: 5, backupMaxAgeDays: 0, backupMaxTotalMb: 0 }, regeln || {});
  config.saveConfig(cfg);
}
function leereSicherungen() {
  try { fs.rmSync(sicherungsOrdner(), { recursive: true, force: true }); } catch (e) { /* egal */ }
  fs.mkdirSync(sicherungsOrdner(), { recursive: true });
}
function datei(name, groesse, alterTage, jetzt) {
  const p = path.join(sicherungsOrdner(), name);
  fs.writeFileSync(p, Buffer.alloc(groesse || 10, 7));
  const zeit = new Date((jetzt || Date.now()) - alterTage * 24 * 3600 * 1000);
  fs.utimesSync(p, zeit, zeit);
  return p;
}

test('neu-b2-backup: Altersgrenze loescht nur alte automatische Sicherungen', () => {
  const jetzt = Date.now();
  leereSicherungen();
  setzeRegeln({ backupAutoKeep: 5, backupMaxAgeDays: 10, backupMaxTotalMb: 0 });
  const alt = datei('auto-2025-01-01.zip', 50, 20, jetzt);
  const mittel = datei('auto-2026-01-01.zip', 50, 5, jetzt);
  const enc = datei('auto-enc.zip.enc', 50, 30, jetzt);
  const manuell = datei('2025-01-01.zip', 50, 40, jetzt);
  const fremd = path.join(sicherungsOrdner(), 'fremd.txt');
  fs.writeFileSync(fremd, 'nicht anfassen', 'utf8');
  const r = backup.raeumeAutomatischeAuf(config.loadConfig(), { jetzt });
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.geloescht, ['auto-2025-01-01.zip']);
  assert.ok(!fs.existsSync(alt));
  assert.ok(fs.existsSync(mittel));
  assert.ok(fs.existsSync(enc), 'verschluesselte ohne Passwort bleibt');
  assert.ok(fs.existsSync(manuell), 'manuelle Sicherung bleibt');
  assert.ok(fs.existsSync(fremd), 'fremde Datei bleibt');
  // Mit Passwort darf die verschluesselte alte Sicherung weg.
  const r2 = backup.raeumeAutomatischeAuf(config.loadConfig(), { jetzt, passwort: 'geheim123' });
  assert.ok(r2.geloescht.includes('auto-enc.zip.enc'));
  assert.ok(!fs.existsSync(enc));
  assert.ok(fs.existsSync(manuell));
});

test('neu-b2-backup: Anzahl und Gesamtgroesse beachten, Manuelles bleibt', () => {
  const jetzt = Date.now();
  leereSicherungen();
  setzeRegeln({ backupAutoKeep: 2, backupMaxAgeDays: 0, backupMaxTotalMb: 0 });
  const autos = [1, 2, 3, 4].map(i => datei('auto-' + i + '.zip', 100, 10 - i, jetzt));
  const manuell = datei('manuell.zip', 100, 50, jetzt);
  const r = backup.raeumeAutomatischeAuf(config.loadConfig(), { jetzt });
  assert.strictEqual(r.geloescht.length, 2);
  assert.ok(!fs.existsSync(autos[0]) && !fs.existsSync(autos[1]), 'aelteste automatische weg');
  assert.ok(fs.existsSync(autos[2]) && fs.existsSync(autos[3]));
  assert.ok(fs.existsSync(manuell));

  // Gesamtgroesse aller Sicherungen (inkl. manueller) begrenzen.
  leereSicherungen();
  const a1 = datei('auto-a.zip', 1000, 5, jetzt);
  const a2 = datei('auto-b.zip', 1000, 4, jetzt);
  const a3 = datei('auto-c.zip', 1000, 3, jetzt);
  const m = datei('manuell.zip', 100, 9, jetzt);
  setzeRegeln({ backupAutoKeep: 5, backupMaxAgeDays: 0, backupMaxTotalMb: 2500 / (1024 * 1024) });
  const r2 = backup.raeumeAutomatischeAuf(config.loadConfig(), { jetzt });
  assert.deepStrictEqual(r2.geloescht, ['auto-a.zip']);
  assert.ok(!fs.existsSync(a1));
  assert.ok(fs.existsSync(a2) && fs.existsSync(a3) && fs.existsSync(m));
  // Auch ein Ordner-Format kann automatisch sein und wird nur als
  // eigener Eintrag im Sicherungsordner geloescht.
  leereSicherungen();
  const ordner = path.join(sicherungsOrdner(), 'auto-alt');
  fs.mkdirSync(ordner, { recursive: true });
  fs.writeFileSync(path.join(ordner, 'config.json'), '{}', 'utf8');
  const altZeit = new Date(jetzt - 30 * 24 * 3600 * 1000);
  fs.utimesSync(ordner, altZeit, altZeit);
  setzeRegeln({ backupAutoKeep: 5, backupMaxAgeDays: 10, backupMaxTotalMb: 0 });
  const r3 = backup.raeumeAutomatischeAuf(config.loadConfig(), { jetzt });
  assert.ok(r3.geloescht.includes('auto-alt'));
  assert.ok(!fs.existsSync(ordner));
});

test('neu-b2-backup: Status prueft nur die neueste Sicherung und merkt sich das Ergebnis', async () => {
  leereSicherungen();
  setzeRegeln({});
  // Gueltige ZIP-Sicherung anlegen.
  const gut = await backup.erstelleZip(false, false);
  assert.strictEqual(gut.ok, true);
  let st = backup.status();
  assert.strictEqual(st.anzahl, 1);
  assert.strictEqual(st.letzteName, path.basename(gut.ordner));
  assert.ok(typeof st.letzteMs === 'number' && st.letzteMs > 0);
  assert.ok(typeof st.alterTage === 'number' && st.alterTage >= 0);
  assert.strictEqual(st.defekt, false);
  assert.strictEqual(st.defektName, null);
  assert.strictEqual(st.geprueft, false, 'vor der Pruefung nicht geprueft');

  await backup.pruefeNeuesteSicherung();
  st = backup.status();
  assert.strictEqual(st.geprueft, true);
  assert.strictEqual(st.defekt, false);
  assert.strictEqual(st.defektName, null);

  // Defekte neuere ZIP wird als neueste erkannt.
  const kaputt = path.join(sicherungsOrdner(), 'kaputt.zip');
  zip.schreibeZip([{ name: 'manifest.json', inhalt: Buffer.from('{kaputt', 'utf8') }], kaputt);
  const zukunft = new Date(Date.now() + 60000);
  fs.utimesSync(kaputt, zukunft, zukunft);
  await backup.pruefeNeuesteSicherung();
  st = backup.status();
  assert.strictEqual(st.letzteName, 'kaputt.zip');
  assert.strictEqual(st.defekt, true);
  assert.strictEqual(st.defektName, 'kaputt.zip');
  assert.strictEqual(st.geprueft, true);

  // Verschluesselte neueste Sicherung wird ohne Passwort uebersprungen.
  const vers = await backup.erstelleZip(false, false, 'geheim123');
  assert.strictEqual(vers.ok, true);
  const nochSpater = new Date(Date.now() + 120000);
  fs.utimesSync(vers.ordner, nochSpater, nochSpater);
  await backup.pruefeNeuesteSicherung();
  st = backup.status();
  assert.strictEqual(st.letzteName, path.basename(vers.ordner));
  assert.strictEqual(st.defekt, false);
  assert.strictEqual(st.defektName, null);
  assert.strictEqual(st.geprueft, false);
});

test('neu-b2-backup: Exportliste ist sortiert und enthaelt Typ/Verschluesselung', () => {
  const jetzt = Date.now();
  leereSicherungen();
  setzeRegeln({});
  datei('auto-alt.zip', 100, 5, jetzt);
  datei('manuell-neu.zip', 200, 1, jetzt);
  datei('vers.zip.enc', 300, 3, jetzt);
  const daten = backup.exportDaten();
  assert.strictEqual(daten.typ, 'gw2-tool-sicherungen');
  assert.strictEqual(daten.version, 1);
  assert.ok(daten.exportiert && !Number.isNaN(Date.parse(daten.exportiert)));
  assert.strictEqual(daten.sicherungen.length, 3);
  assert.deepStrictEqual(daten.sicherungen.map(s => s.name),
    ['manuell-neu.zip', 'vers.zip.enc', 'auto-alt.zip']);
  const auto = daten.sicherungen.find(s => s.name === 'auto-alt.zip');
  const manuell = daten.sicherungen.find(s => s.name === 'manuell-neu.zip');
  const vers = daten.sicherungen.find(s => s.name === 'vers.zip.enc');
  assert.strictEqual(auto.typ, 'auto');
  assert.strictEqual(auto.verschluesselt, false);
  assert.strictEqual(manuell.typ, 'manuell');
  assert.strictEqual(vers.typ, 'manuell');
  assert.strictEqual(vers.verschluesselt, true);
  for (const s of daten.sicherungen) {
    assert.ok(typeof s.groesse === 'number');
    assert.ok(!Number.isNaN(Date.parse(s.datum)));
  }
});

test.after(() => {
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* egal */ }
});
