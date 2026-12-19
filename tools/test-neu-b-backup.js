// ============================================================
// Ausbau 1.3: Sicherungen (Selbsttest, Plan, vor Aenderungen)
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2neu-backup-'));
process.env.PORTABLE_EXECUTABLE_DIR = tmp;

const config = require('../electron/config.js');
const backup = require('../electron/backup.js');
const zip = require('../electron/zip.js');

test('neu-b-backup: Sicherung vor Aenderung hoechstens einmal pro Stunde', async () => {
  fs.writeFileSync(path.join(tmp, 'config.json'), JSON.stringify({ accounts: [], backupDir: '' }, null, 2), 'utf8');
  const r1 = await backup.sichereFallsNoetig(false, 'test');
  assert.strictEqual(r1.ok, true);
  assert.ok(r1.ordner && fs.existsSync(r1.ordner));
  const r2 = await backup.sichereFallsNoetig(false, 'test');
  assert.strictEqual(r2.ok, true);
  assert.strictEqual(r2.uebersprungen, true);
});

test('neu-b-backup: Selbsttest prueft ZIP, Manifest und ueberspringt Verschluesseltes', async () => {
  // Sicherungsordner leeren.
  for (const s of backup.liste()) {
    try { fs.rmSync(s.ordner, { recursive: true, force: true }); } catch (e) { /* egal */ }
    try { fs.unlinkSync(s.ordner + '.manifest.json'); } catch (e) { /* egal */ }
  }
  const ordner = path.join(tmp, 'sicherung');
  fs.mkdirSync(ordner, { recursive: true });
  fs.writeFileSync(path.join(tmp, 'config.json'), JSON.stringify({ accounts: [], backupDir: '' }, null, 2), 'utf8');
  const a = await backup.erstelleZip(false, false);
  assert.strictEqual(a.ok, true);
  const b = await backup.erstelleZip(false, false, 'geheim123');
  assert.strictEqual(b.ok, true);
  const e = await backup.pruefeSicherungen();
  assert.strictEqual(e.gesamt, 2);
  assert.strictEqual(e.ok, 1);
  assert.strictEqual(e.uebersprungen, 1);
  assert.deepStrictEqual(e.fehler, []);

  // Kaputtes ZIP (Manifest unlesbar) im Sicherungsordner.
  const kaputt = path.join(ordner, 'kaputt.zip');
  zip.schreibeZip([
    { name: 'manifest.json', inhalt: Buffer.from('{kaputt', 'utf8') },
  ], kaputt);
  const e2 = await backup.pruefeSicherungen();
  assert.strictEqual(e2.gesamt, 3);
  assert.strictEqual(e2.fehler.length, 1);
  assert.strictEqual(e2.fehler[0].name, 'kaputt.zip');
  assert.ok(e2.fehler[0].grund);
  try { fs.unlinkSync(kaputt); } catch (e) { /* egal */ }
});

test('neu-b-backup: taegliche geplante Sicherung mit Profilen, keine Doppelung am Tag', async () => {
  for (const s of backup.liste()) {
    try { fs.rmSync(s.ordner, { recursive: true, force: true }); } catch (e) { /* egal */ }
    try { fs.unlinkSync(s.ordner + '.manifest.json'); } catch (e) { /* egal */ }
  }
  const aus = await backup.geplanteSicherung({ backupScheduleEnabled: false });
  assert.strictEqual(aus.uebersprungen, true);
  const cfgAktiv = Object.assign({}, config.loadConfig(), {
    backupScheduleEnabled: true, backupScheduleDays: 1,
  });
  config.saveConfig(cfgAktiv);
  const r1 = await backup.geplanteSicherung(cfgAktiv);
  assert.strictEqual(r1.ok, true);
  assert.ok(r1.ordner && fs.existsSync(r1.ordner));
  assert.ok(path.basename(r1.ordner).startsWith('auto-'));
  // Manifest enthaelt Profile-Kennzeichnung (mitProfilen true).
  const probe = await zip.leseZipEintrag(r1.ordner, 'manifest.json');
  const manifest = JSON.parse(probe.toString('utf8'));
  assert.strictEqual(manifest.mitProfilen, true);
  const r2 = await backup.geplanteSicherung(cfgAktiv);
  assert.strictEqual(r2.uebersprungen, true);
  assert.strictEqual(r2.grund, 'heute');
  backup.stoppeZeitplan();
});

test('neu-b-backup: neuer Sicherungsordner wird respektiert', async () => {
  const eigener = path.join(tmp, 'eigener-sicherungsordner');
  const cfg = config.loadConfig();
  cfg.backupDir = eigener;
  config.saveConfig(cfg);
  const r = await backup.erstelleZip(false, false);
  assert.strictEqual(r.ok, true);
  assert.ok(r.ordner.startsWith(eigener));
  assert.ok(fs.existsSync(r.ordner));
});

test.after(() => {
  backup.stoppeZeitplan();
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* egal */ }
});
