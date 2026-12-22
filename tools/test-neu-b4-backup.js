// ============================================================
// Ausbau 1.4: Sicherung (Windows-Verschluesselung, Cloud, Vorschau)
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2b4backup-'));
process.env.PORTABLE_EXECUTABLE_DIR = tmp;
delete process.env.OneDrive;
delete process.env.OneDriveConsumer;
delete process.env.OneDriveCommercial;

const config = require('../electron/config.js');
const vault = require('../electron/vault.js');
const backup = require('../electron/backup.js');
const winkrypto = require('../electron/backup-winkrypto.js');
const zip = require('../electron/zip.js');

const sicherungsOrdner = () => path.join(tmp, 'sicherung');

function mockSafeStorage() {
  return {
    isEncryptionAvailable: () => true,
    encryptString: (s) => Buffer.from('MOCK:' + String(s), 'utf8'),
    decryptString: (b) => {
      const s = Buffer.from(b).toString('utf8');
      if (!s.startsWith('MOCK:')) throw new Error('fremdes konto');
      return s.slice(5);
    },
  };
}

function leer() {
  try { fs.rmSync(sicherungsOrdner(), { recursive: true, force: true }); } catch (e) { /* egal */ }
  fs.mkdirSync(sicherungsOrdner(), { recursive: true });
}

function setzeConfig(extra) {
  const cfg = config.loadConfig();
  Object.assign(cfg, {
    backupDir: '', backupEncryptAuto: true,
    backupAutoKeep: 5, backupMaxAgeDays: 0, backupMaxTotalMb: 0,
    accounts: [{ id: 'a1', name: 'Alpha', profileFile: 'Local - Alpha.dat' }],
  }, extra || {});
  config.saveConfig(cfg);
  return cfg;
}

test('neu-b4-wenc: Puffer und Datei runden, falsches Konto scheitert', () => {
  const safe = mockSafeStorage();
  const klar = Buffer.from('geheimer inhalt 123', 'utf8');
  const enc = winkrypto.verschluesslePuffer(klar, safe);
  const obj = JSON.parse(enc.toString('utf8'));
  assert.strictEqual(obj.format, 'GW2WENC1');
  assert.strictEqual(obj.version, 1);
  assert.ok(obj.wrappedKey && obj.iv && obj.tag && obj.daten);
  assert.ok(!enc.toString('utf8').includes('geheimer inhalt'));
  assert.deepStrictEqual(winkrypto.entschluesslePuffer(enc, safe), klar);

  // Anderes Windows-Konto -> eigener Schluessel, Entschluesselung scheitert.
  const fremd = {
    isEncryptionAvailable: () => true,
    encryptString: (s) => Buffer.from('MOCK2:' + s, 'utf8'),
    decryptString: () => { throw new Error('DPAPI'); },
  };
  assert.throws(() => winkrypto.entschluesslePuffer(enc, fremd), (e) => e.code === 'FREMDES_KONTO');
  assert.throws(() => winkrypto.entschluesslePuffer(Buffer.from('kaputt'), safe), (e) => e.code === 'NICHT_ENTSCHLUESSELBAR');
  assert.throws(() => winkrypto.verschluesslePuffer(klar, null), (e) => e.code === 'NICHT_ENTSCHLUESSELBAR');

  const a = path.join(tmp, 'klar.bin');
  const b = path.join(tmp, 'klar.bin.wenc');
  const c = path.join(tmp, 'klar.zurueck');
  fs.writeFileSync(a, klar);
  winkrypto.verschluessleDatei(a, b, safe);
  assert.strictEqual(winkrypto.istDateiVerschluesselt(b), true);
  winkrypto.entschluessleDatei(b, c, safe);
  assert.deepStrictEqual(fs.readFileSync(c), klar);
  try { fs.unlinkSync(a); fs.unlinkSync(b); fs.unlinkSync(c); } catch (e) { /* egal */ }
});

test('neu-b4-wenc: automatische Sicherung wird .zip.wenc und laesst sich wiederherstellen', async () => {
  vault.setzeSafeStorageMock(mockSafeStorage());
  // Profil-Datei fuer die Wiederherstellung.
  const profileOrdner = config.profileDirPath();
  fs.mkdirSync(profileOrdner, { recursive: true });
  fs.writeFileSync(path.join(profileOrdner, 'Local - Alpha.dat'), 'profil-inhalt', 'utf8');
  setzeConfig();
  leer();

  const r = await backup.erstelleZip(true, true);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.wenc, true);
  assert.strictEqual(r.verschluesselt, true);
  assert.match(path.basename(r.ordner), /^auto-.*\.zip\.wenc$/);
  assert.strictEqual(fs.existsSync(r.ordner), true);

  // Datei ist kein ZIP mehr und enthaelt die Profildaten nicht im Klartext.
  const roh = fs.readFileSync(r.ordner);
  assert.notStrictEqual(roh[0], 0x50); // kein "PK"
  assert.ok(!roh.toString('utf8').includes('Local - Alpha.dat'));
  const zwischen = path.join(tmp, 'zwischen.zip');
  winkrypto.entschluessleDatei(r.ordner, zwischen, null);
  const namen = zip.listeZip(zwischen).map(e => path.basename(String(e.name || '')));
  assert.ok(namen.includes('Local - Alpha.dat'));
  try { fs.unlinkSync(zwischen); } catch (e) { /* egal */ }

  // Liste und Selbsttest erkennen die Datei als Verschluesselung.
  const liste = backup.liste();
  assert.strictEqual(liste.length, 1);
  assert.strictEqual(liste[0].wenc, true);
  assert.strictEqual(liste[0].verschluesselt, true);
  const pruef = await backup.pruefeSicherungen();
  assert.strictEqual(pruef.gesamt, 1);
  assert.strictEqual(pruef.ok, 1);
  assert.deepStrictEqual(pruef.fehler, []);

  // Vorschau ohne Schreiben.
  const vorher = fs.readdirSync(profileOrdner);
  const v = await backup.vorschau(r.ordner);
  assert.strictEqual(v.ok, true);
  assert.strictEqual(v.typ, 'wenc');
  assert.strictEqual(v.verschluesselt, true);
  assert.ok(v.konten.includes('Alpha'));
  assert.ok(v.dateien >= 1);
  assert.ok(Array.isArray(v.configAenderungen));
  assert.deepStrictEqual(fs.readdirSync(profileOrdner), vorher);

  // Wiederherstellen auf fremdem Konto scheitert mit Code.
  const fremd = {
    isEncryptionAvailable: () => true,
    encryptString: () => Buffer.from('x'),
    decryptString: () => { throw new Error('DPAPI'); },
  };
  vault.setzeSafeStorageMock(fremd);
  const rFremd = await backup.wiederherstellen(r.ordner);
  assert.strictEqual(rFremd.ok, false);
  assert.strictEqual(rFremd.code, 'FREMDES_KONTO');
  const vFremd = await backup.vorschau(r.ordner);
  assert.strictEqual(vFremd.ok, false);
  assert.strictEqual(vFremd.code, 'FREMDES_KONTO');

  // Eigenes Konto: Wiederherstellen klappt.
  vault.setzeSafeStorageMock(mockSafeStorage());
  const wied = await backup.wiederherstellen(r.ordner);
  assert.strictEqual(wied.ok, true);
  assert.ok(wied.profile >= 1);
  assert.strictEqual(fs.readFileSync(path.join(profileOrdner, 'Local - Alpha.dat'), 'utf8'), 'profil-inhalt');

  // Defekte wenc wird als Fehler erkannt (nicht still uebersprungen).
  const kaputt = path.join(sicherungsOrdner(), 'auto-kaputt.zip.wenc');
  fs.writeFileSync(kaputt, '{"format":"GW2WENC1","wrappedKey":"x","iv":"x","tag":"x","daten":"x"}', 'utf8');
  const p2 = await backup.pruefeSicherungen();
  assert.ok(p2.fehler.some(f => f.name === 'auto-kaputt.zip.wenc'));
  vault.setzeSafeStorageMock(null);
});

test('neu-b4-wenc: backupEncryptAuto=false und fehlendes safeStorage fallen auf ZIP zurueck', async () => {
  setzeConfig({ backupEncryptAuto: false });
  leer();
  const r = await backup.erstelleZip(false, true);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.wenc, false);
  assert.strictEqual(r.verschluesselt, false);
  assert.match(path.basename(r.ordner), /^auto-.*\.zip$/);

  setzeConfig({ backupEncryptAuto: true });
  leer();
  vault.setzeSafeStorageMock(null);
  const f = await backup.erstelleZip(false, true);
  assert.strictEqual(f.ok, true);
  assert.strictEqual(f.wenc, false);
  assert.strictEqual(f.verschluesselt, false);
  assert.strictEqual(f.warnung, 'nicht-entschluesselbar');
  assert.match(path.basename(f.ordner), /^auto-.*\.zip$/);
});

test('neu-b4-backup: Cloud-Erkennung und Status', async () => {
  const cloudBasis = path.join(tmp, 'OneDrive - Firma');
  fs.mkdirSync(path.join(cloudBasis, 'Sicherungen'), { recursive: true });
  process.env.OneDrive = cloudBasis;
  assert.strictEqual(backup.istCloudPfad(cloudBasis), true);
  assert.strictEqual(backup.istCloudPfad(path.join(cloudBasis, 'Sicherungen')), true);
  assert.strictEqual(backup.istCloudPfad(path.join(tmp, 'anderer-ordner')), false);
  assert.strictEqual(backup.istCloudPfad(path.join(tmp, 'C:\\Users\\x\\Dropbox\\Sicherung')), true);
  assert.strictEqual(backup.istCloudPfad(path.join(tmp, 'lokal')), false);
  assert.strictEqual(backup.istCloudPfad(''), false);
  assert.strictEqual(backup.istCloudSperre(Object.assign(new Error('busy'), { code: 'EBUSY' }), path.join(cloudBasis, 'x')), true);
  assert.strictEqual(backup.istCloudSperre(Object.assign(new Error('busy'), { code: 'EBUSY' }), path.join(tmp, 'lokal')), false);
  assert.strictEqual(backup.istCloudSperre(Object.assign(new Error('full'), { code: 'ENOSPC' }), cloudBasis), false);

  setzeConfig({ backupDir: path.join(cloudBasis, 'Sicherungen'), backupEncryptAuto: false });
  const r = await backup.erstelleZip(false, false);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(backup.status().cloudPfad, true);
  setzeConfig({ backupDir: path.join(tmp, 'lokal') });
  delete process.env.OneDrive;
  assert.strictEqual(backup.status().cloudPfad, false);
  setzeConfig({ backupDir: '' });
});

test('neu-b4-backup: Vorschau einer ZIP listet Konten und Aenderungen, ohne zu schreiben', async () => {
  setzeConfig({ backupEncryptAuto: false });
  leer();
  const cfgDatei = path.join(tmp, 'config.json');
  const vorherConfig = fs.readFileSync(cfgDatei, 'utf8');
  const zipPfad = path.join(sicherungsOrdner(), 'vorschau.zip');
  const inhalt = JSON.stringify({
    configVersion: 4,
    accounts: [{ id: 'b2', name: 'Beta' }],
    backupEncryptAuto: false,
    theme: 'dunkel',
  });
  const daten = Buffer.from('profil', 'utf8');
  const manifest = {
    dateien: [
      { name: 'config.json', groesse: Buffer.byteLength(inhalt), sha256: require('crypto').createHash('sha256').update(inhalt).digest('hex') },
      { name: 'Local - Alpha.dat', groesse: daten.length, sha256: require('crypto').createHash('sha256').update(daten).digest('hex') },
    ],
  };
  zip.schreibeZip([
    { name: 'config.json', inhalt: Buffer.from(inhalt, 'utf8') },
    { name: 'Local - Alpha.dat', inhalt: daten },
    { name: 'manifest.json', inhalt: Buffer.from(JSON.stringify(manifest), 'utf8') },
  ], zipPfad);

  const ordnerVorher = fs.readdirSync(sicherungsOrdner()).sort();
  const v = await backup.vorschau(zipPfad);
  assert.strictEqual(v.ok, true);
  assert.strictEqual(v.typ, 'zip');
  assert.strictEqual(v.verschluesselt, false);
  assert.ok(v.konten.includes('Beta'));
  assert.ok(v.configAenderungen.includes('accounts'));
  assert.deepStrictEqual(fs.readdirSync(sicherungsOrdner()).sort(), ordnerVorher);
  assert.strictEqual(fs.readFileSync(cfgDatei, 'utf8'), vorherConfig);

  // Ohne Quelle wird die neueste Sicherung genommen.
  const v2 = await backup.vorschau();
  assert.strictEqual(v2.ok, true);

  // Fremde Datei ist keine Sicherung.
  const fremd = path.join(tmp, 'fremd.zip');
  fs.writeFileSync(fremd, 'x');
  const v3 = await backup.vorschau(fremd);
  assert.strictEqual(v3.ok, false);
  assert.match(v3.fehler, /keine Sicherung/);

  // Passwortgeschuetzte ZIP braucht das richtige Passwort.
  const enc = await backup.erstelleZip(false, false, 'geheim123');
  assert.strictEqual(enc.ok, true);
  const ohnePw = await backup.vorschau(enc.ordner);
  assert.strictEqual(ohnePw.ok, false);
  assert.strictEqual(ohnePw.code, 'PASSWORT');
  const falsch = await backup.vorschau(enc.ordner, 'falsch');
  assert.strictEqual(falsch.ok, false);
  assert.strictEqual(falsch.code, 'PASSWORT_FALSCH');
  const richtig = await backup.vorschau(enc.ordner, 'geheim123');
  assert.strictEqual(richtig.ok, true);
  assert.strictEqual(richtig.typ, 'enc');
  assert.ok(richtig.konten.includes('Alpha'));
});

test('neu-b4-backup: Verdrahtung von Vorschau, Tray und Backup-Hinweisen', () => {
  const lies = (...teile) => fs.readFileSync(path.join(__dirname, '..', ...teile), 'utf8');
  const ipc = lies('electron', 'ipc', 'konten.js');
  assert.match(ipc, /ipcMain\.handle\('backup:vorschau'/);
  assert.match(ipc, /extensions: \['zip', 'enc', 'wenc'\]/);
  const preload = lies('electron', 'preload.js');
  assert.match(preload, /backupVorschau: \(quelle, passwort\) => ipcRenderer\.invoke\('backup:vorschau', quelle, passwort\)/);
  const tray = lies('electron', 'tray.js');
  assert.match(tray, /tMain\('tray\.backupNow'\)/);
  assert.match(tray, /backup\.erstelleZip\(true, false\)/);
  assert.match(lies('electron', 'config', 'pfade.js'), /backupEncryptAuto: true/);
});

test.after(() => {
  vault.setzeSafeStorageMock(null);
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* egal */ }
});
