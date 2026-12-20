// ============================================================
// Ausbau 1.3 Runde 2: Master-Passwort-Vault
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const vault = require('../electron/vault.js');
const schloss = require('../electron/schloss.js');
const voll = require('../electron/volltransfer.js');

function mockSafe(verfuegbar = true) {
  return {
    isEncryptionAvailable: () => verfuegbar,
    encryptString: (text) => {
      if (!verfuegbar) throw new Error('aus');
      return Buffer.from('ENC:' + String(text), 'utf8');
    },
    decryptString: (buf) => {
      if (!verfuegbar) throw new Error('aus');
      const s = Buffer.from(buf).toString('utf8');
      if (!s.startsWith('ENC:')) throw new Error('kaputt');
      return s.slice(4);
    },
  };
}
function enc(text) {
  return Buffer.from('ENC:' + text, 'utf8').toString('base64');
}

let _tmp = null;
let _alterEnv = null;
function neuerOrdner(prefix) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  if (_tmp) { try { fs.rmSync(_tmp, { recursive: true, force: true }); } catch (e) { /* egal */ } }
  _tmp = tmp;
  process.env.PORTABLE_EXECUTABLE_DIR = tmp;
  return tmp;
}
function frischesConfig() {
  const p = require.resolve('../electron/config.js');
  delete require.cache[p];
  return require(p);
}
function liesRaw(tmp) {
  return fs.readFileSync(path.join(tmp, 'config.json'), 'utf8');
}

test('neu-b2-vault: Krypto-Rundlauf mit scrypt und AES-256-GCM', () => {
  const geheimnisse = { apiKey: 'KEY-123', accounts: [{ id: 'a1', password: 'pw-geheim' }] };
  const v = vault.verschluessleVault('geheim123', geheimnisse);
  assert.match(v.salt, /^[0-9a-f]{32}$/);
  assert.match(v.iv, /^[0-9a-f]{24}$/);
  assert.match(v.tag, /^[0-9a-f]{32}$/);
  assert.ok(typeof v.daten === 'string' && v.daten.length > 0);
  const roh = JSON.stringify(v);
  assert.ok(!roh.includes('pw-geheim') && !roh.includes('KEY-123'));
  assert.deepStrictEqual(vault.entschluessleVault(v, 'geheim123'), geheimnisse);
  assert.throws(() => vault.entschluessleVault(v, 'falsch123'), (e) => e && e.code === 'VAULT_FEHLER');
  const kaputt = { ...v, tag: v.tag.replace(/^./, c => (c === '0' ? '1' : '0')) };
  assert.throws(() => vault.entschluessleVault(kaputt, 'geheim123'));
  assert.notStrictEqual(vault.verschluessleVault('geheim123', geheimnisse).salt, v.salt);
});

test('neu-b2-vault: Einrichten, Speichern ohne Geheimnisse, Sperren/Entsperren, Passwortwechsel, Deaktivieren', () => {
  const tmp = neuerOrdner('gw2vault-');
  vault.setzeSafeStorageMock(mockSafe(true));
  const cfgMod = frischesConfig();
  const start = cfgMod.loadConfig();
  start.accounts = [{ id: 'a1', name: 'Alpha', passwordEnc: enc('pw1'), apiKeyEnc: enc('key1') }];
  start.apiKeyEnc = enc('rootkey');
  start.discordWebhookEnc = enc('https://discord.com/api/webhooks/1/token');
  cfgMod.saveConfig(start);

  // Einrichten
  const cfg = cfgMod.loadConfig();
  const r = vault.einrichten(cfg, 'master123');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.status.eingerichtet, true);
  assert.strictEqual(r.status.entsperrt, true);
  cfgMod.saveConfig(cfg);
  let rawText = liesRaw(tmp);
  let raw = JSON.parse(rawText);
  assert.strictEqual(raw.lockEnabled, true);
  assert.match(raw.lockHash, /^scrypt\$/);
  assert.ok(raw.vault && raw.vault.salt && raw.vault.iv && raw.vault.tag && raw.vault.daten);
  assert.ok(!('apiKeyEnc' in raw));
  assert.ok(!('discordWebhookEnc' in raw));
  assert.ok(!('passwordEnc' in raw.accounts[0]));
  for (const geheim of ['pw1', 'key1', 'rootkey', 'webhooks/1/token', enc('pw1'), enc('rootkey')]) {
    assert.ok(!rawText.includes(geheim), 'Geheimnis auf Platte: ' + geheim);
  }

  // Entsperrt: loadConfig liefert die Geheimnisse wie gewohnt
  let c = cfgMod.loadConfig();
  assert.strictEqual(cfgMod.decryptText(c.accounts[0].passwordEnc), 'pw1');
  assert.strictEqual(cfgMod.decryptText(c.apiKeyEnc), 'rootkey');
  assert.strictEqual(cfgMod.decryptText(c.discordWebhookEnc), 'https://discord.com/api/webhooks/1/token');

  // Geheimnis aendern und speichern: nur im Vault, nicht auf der Platte
  c.accounts[0].passwordEnc = enc('pw2');
  cfgMod.saveConfig(c);
  rawText = liesRaw(tmp);
  raw = JSON.parse(rawText);
  assert.ok(raw.vault && !rawText.includes('pw2') && !rawText.includes(enc('pw2')));

  // Sperren
  vault.sperren();
  assert.strictEqual(vault.istGesperrt(), true);
  let locked = cfgMod.loadConfig();
  assert.ok(!locked.accounts[0].passwordEnc);
  assert.ok(!locked.apiKeyEnc);
  assert.ok(!locked.discordWebhookEnc);
  assert.strictEqual(locked.discordWebhook, '');
  assert.ok(locked.vault && locked.vault.salt);
  const vaultVorher = JSON.stringify(locked.vault);
  // Save waehrend gesperrt: weder Klartext noch Blobs, Vault/Schloss bleiben erhalten
  const hashVorher = locked.lockHash;
  locked.accounts[0].passwordEnc = enc('hack');
  locked.apiKey = 'klartext-key';
  locked.vault = { salt: '00', iv: '00', tag: '00', daten: '' };
  locked.lockEnabled = false;
  locked.lockHash = '';
  cfgMod.saveConfig(locked);
  rawText = liesRaw(tmp);
  raw = JSON.parse(rawText);
  assert.strictEqual(JSON.stringify(raw.vault), vaultVorher, 'Vault bleibt erhalten');
  assert.strictEqual(raw.lockEnabled, true, 'Schloss bleibt trotz Payload aktiv');
  assert.strictEqual(raw.lockHash, hashVorher, 'Hash bleibt erhalten');
  for (const geheim of ['hack', enc('hack'), 'klartext-key', enc('pw2')]) {
    assert.ok(!rawText.includes(geheim), 'gesperrt gespeichert: ' + geheim);
  }

  // Falsches Passwort
  let ur = vault.entsperren(cfgMod.loadConfig(), 'falsch123');
  assert.deepStrictEqual({ ok: ur.ok, fehler: ur.fehler }, { ok: false, fehler: 'falsch' });
  assert.strictEqual(vault.istGesperrt(), true);
  // Gesperrt darf man nicht neu einrichten
  assert.strictEqual(vault.einrichten(cfgMod.loadConfig(), 'anderes12').fehler, 'gesperrt');

  // Richtiges Passwort
  ur = vault.entsperren(cfgMod.loadConfig(), 'master123');
  assert.strictEqual(ur.ok, true);
  assert.strictEqual(vault.istGesperrt(), false);
  c = cfgMod.loadConfig();
  assert.strictEqual(cfgMod.decryptText(c.accounts[0].passwordEnc), 'pw2');
  assert.strictEqual(cfgMod.decryptText(c.apiKeyEnc), 'rootkey');

  // Passwort aendern
  const saltAlt = JSON.parse(liesRaw(tmp)).vault.salt;
  const cc = cfgMod.loadConfig();
  const ar = vault.aendern(cc, 'master123', 'neuespw1');
  assert.strictEqual(ar.ok, true);
  cfgMod.saveConfig(cc);
  const nachWechsel = JSON.parse(liesRaw(tmp));
  assert.notStrictEqual(nachWechsel.vault.salt, saltAlt, 'neues Salt beim Passwortwechsel');
  assert.strictEqual(vault.entsperren(cfgMod.loadConfig(), 'master123').fehler, 'falsch');
  assert.strictEqual(vault.entsperren(cfgMod.loadConfig(), 'neuespw1').ok, true);
  assert.strictEqual(cfgMod.decryptText(cfgMod.loadConfig().accounts[0].passwordEnc), 'pw2');

  // Deaktivieren
  const ac = cfgMod.loadConfig();
  assert.strictEqual(vault.aus(ac, 'falsch123').fehler, 'falsch');
  const ausR = vault.aus(ac, 'neuespw1');
  assert.strictEqual(ausR.ok, true);
  cfgMod.saveConfig(ac);
  const ohne = JSON.parse(liesRaw(tmp));
  assert.strictEqual(ohne.lockEnabled, false);
  assert.strictEqual(ohne.lockHash, '');
  assert.strictEqual(ohne.vault, null);
  assert.strictEqual(ohne.accounts[0].passwordEnc, enc('pw2'));
  assert.strictEqual(ohne.apiKeyEnc, enc('rootkey'));
  assert.strictEqual(ohne.discordWebhookEnc, enc('https://discord.com/api/webhooks/1/token'));
  assert.strictEqual(vault.istGesperrt(), false);
});

test('neu-b2-vault: Altbestand ohne Vault (nur Hash) bleibt nutzbar', () => {
  const tmp = neuerOrdner('gw2vaultlegacy-');
  vault.setzeSafeStorageMock(mockSafe(true));
  const cfgMod = frischesConfig();
  const legacy = {
    configVersion: 4,
    accounts: [{ id: 'a1', name: 'Alt', passwordEnc: enc('legacy-pw') }],
    apiKeyEnc: enc('legacy-key'),
    lockEnabled: true,
    lockHash: schloss.hashePasswort('altpass1'),
    vault: null,
  };
  fs.writeFileSync(path.join(tmp, 'config.json'), JSON.stringify(legacy, null, 2), 'utf8');
  vault.zuruecksetzen();
  let cfg = cfgMod.loadConfig();
  assert.strictEqual(vault.istGesperrt(), true);
  assert.ok(!cfg.accounts[0].passwordEnc, 'gesperrt keine Geheimnisse');
  assert.strictEqual(cfg.vault, null);
  assert.strictEqual(vault.entsperren(cfg, 'altpass1').ok, true);
  cfg = cfgMod.loadConfig();
  assert.strictEqual(cfgMod.decryptText(cfg.accounts[0].passwordEnc), 'legacy-pw');
  assert.strictEqual(cfgMod.decryptText(cfg.apiKeyEnc), 'legacy-key');
  assert.strictEqual(vault.aendern(cfg, 'altpass1', 'neuespw1').ok, true);
  assert.strictEqual(cfg.vault, null, 'Altbestand legt keinen Vault an');
  assert.strictEqual(vault.aus(cfg, 'neuespw1').ok, true);
  assert.strictEqual(cfg.lockEnabled, false);
  assert.strictEqual(cfg.vault, null);
});

test('neu-b2-vault: Fehlercodes', () => {
  neuerOrdner('gw2vaulterr-');
  vault.setzeSafeStorageMock(mockSafe(true));
  vault.zuruecksetzen();
  const cfgMod = frischesConfig();
  const cfg = cfgMod.loadConfig();
  assert.strictEqual(vault.einrichten(cfg, 'kurz').fehler, 'passwort-kurz');
  assert.strictEqual(vault.einrichten(cfg, 'langgenug1', mockSafe(false)).fehler, 'kein-safeStorage');
  assert.strictEqual(vault.entsperren(cfg, 'irgendwas').fehler, 'nicht-eingerichtet');
  assert.strictEqual(vault.aendern(cfg, 'alt', 'neu12345').fehler, 'nicht-eingerichtet');
  assert.strictEqual(vault.aus(cfg, 'pw').fehler, 'nicht-eingerichtet');
  const kaputtCfg = {
    lockEnabled: true,
    lockHash: schloss.hashePasswort('master123'),
    vault: { salt: '00', iv: '00', tag: '00', daten: '' },
  };
  assert.strictEqual(vault.entsperren(kaputtCfg, 'master123').fehler, 'vault-fehler');
  assert.strictEqual(vault.einrichten({}, 'langgenug1', mockSafe(false)).fehler, 'kein-safeStorage');
});

test('neu-b2-vault: Komplett-Export gesperrt, Import ohne Schloss', () => {
  const tmp = neuerOrdner('gw2vaultvoll-');
  vault.setzeSafeStorageMock(mockSafe(true));
  const cfgMod = frischesConfig();
  const start = cfgMod.loadConfig();
  start.accounts = [{ id: 'a1', name: 'Alpha', passwordEnc: enc('pw1') }];
  start.apiKeyEnc = enc('key1');
  cfgMod.saveConfig(start);
  const cfg = cfgMod.loadConfig();
  assert.strictEqual(vault.einrichten(cfg, 'master123').ok, true);
  cfgMod.saveConfig(cfg);

  vault.sperren();
  const gesperrt = voll.exportiereContainer(cfgMod.loadConfig(), null, 'exportpw1', mockSafe(true));
  assert.deepStrictEqual({ ok: gesperrt.ok, fehler: gesperrt.fehler }, { ok: false, fehler: 'gesperrt' });

  assert.strictEqual(vault.entsperren(cfgMod.loadConfig(), 'master123').ok, true);
  const container = voll.exportiereContainer(cfgMod.loadConfig(), null, 'exportpw1', mockSafe(true));
  assert.strictEqual(container.typ, 'gw2-tool-voll');
  const importiert = voll.importiereContainer(container, 'exportpw1', mockSafe(true));
  assert.strictEqual(importiert.ok, true);
  assert.strictEqual(importiert.config.lockEnabled, false);
  assert.strictEqual(importiert.config.lockHash, '');
  assert.strictEqual(importiert.config.vault, null);
  assert.strictEqual(importiert.config.accounts[0].passwordEnc, enc('pw1'));
  vault.nachImport();
  cfgMod.saveConfig(importiert.config);
  const raw = JSON.parse(liesRaw(tmp));
  assert.strictEqual(raw.lockEnabled, false);
  assert.strictEqual(raw.vault, null);
  assert.ok(!('passwordEnc' in raw.accounts[0]) || raw.accounts[0].passwordEnc === enc('pw1'));
  const geladen = cfgMod.loadConfig();
  assert.strictEqual(cfgMod.decryptText(geladen.accounts[0].passwordEnc), 'pw1');
  assert.strictEqual(vault.istGesperrt(), false);
});

test.after(() => {
  vault.setzeSafeStorageMock(null);
  if (_tmp) { try { fs.rmSync(_tmp, { recursive: true, force: true }); } catch (e) { /* egal */ } }
  if (_alterEnv === undefined) delete process.env.PORTABLE_EXECUTABLE_DIR;
  else process.env.PORTABLE_EXECUTABLE_DIR = _alterEnv;
});
