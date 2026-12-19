// ============================================================
// Ausbau 1.3: Verschluesselter Komplett-Export / Import
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const voll = require('../electron/volltransfer.js');

function mockSafeStorage(verfuegbar = true) {
  return {
    isEncryptionAvailable: () => verfuegbar,
    encryptString: (text) => {
      if (!verfuegbar) throw new Error('aus');
      return Buffer.from('ENC:' + text, 'utf8');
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

const cfgBeispiel = () => ({
  accounts: [{
    id: 'a1', name: 'Alpha', email: 'a@example.org',
    passwordEnc: enc('pw-geheim'),
    apiKeyEnc: enc('KEY-123'),
    playHistory: { '2026-01-01': 30 },
  }],
  apiKeyEnc: enc('CFG-KEY'),
  discordWebhook: 'https://discord.com/api/webhooks/1/abc',
  eventLeads: { 'Shadow Behemoth|Queensdale': 5 },
  priceAlerts: [{ id: 1, name: 'X', ziel: 100, richtung: 'below' }],
  totalUnbekannt: 'darf-nicht-mit',
});

test('neu-b-volltransfer: Export liefert Containerformat ohne Klartext', () => {
  const c = voll.exportiereContainer(cfgBeispiel(), { accent: '#123456', mode: 'light' }, 'geheim123', mockSafeStorage());
  assert.strictEqual(c.typ, 'gw2-tool-voll');
  assert.strictEqual(c.version, 1);
  assert.match(c.salt, /^[0-9a-f]{32}$/);
  assert.match(c.iv, /^[0-9a-f]{24}$/);
  assert.match(c.tag, /^[0-9a-f]{32}$/);
  assert.ok(c.daten && typeof c.daten === 'string');
  const roh = JSON.stringify(c);
  for (const geheim of ['pw-geheim', 'KEY-123', 'CFG-KEY', 'webhooks/1/abc']) {
    assert.ok(!roh.includes(geheim), 'Klartext geheim im Container: ' + geheim);
  }
});

test('neu-b-volltransfer: Rundlauf entschluesselt und verschluesselt wieder', () => {
  const safe = mockSafeStorage();
  const c = voll.exportiereContainer(cfgBeispiel(), { accent: '#123456', surface: '#000', mode: 'light' }, 'geheim123', safe);
  const r = voll.importiereContainer(JSON.stringify(c), 'geheim123', safe);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.anzahlKonten, 1);
  assert.strictEqual(r.config.accounts[0].name, 'Alpha');
  assert.strictEqual(r.config.accounts[0].password, undefined, 'kein Klartext im Ergebnis');
  assert.strictEqual(r.config.accounts[0].passwordEnc, enc('pw-geheim'));
  assert.strictEqual(r.config.accounts[0].apiKeyEnc, enc('KEY-123'));
  assert.strictEqual(r.config.apiKeyEnc, enc('CFG-KEY'));
  assert.strictEqual(r.config.discordWebhook, '', 'kein Klartext-Webhook');
  assert.strictEqual(r.config.discordWebhookEnc, enc('https://discord.com/api/webhooks/1/abc'));
  assert.deepStrictEqual(r.config.eventLeads, { 'Shadow Behemoth|Queensdale': 5 });
  assert.strictEqual(r.config.totalUnbekannt, undefined, 'unbekannter Schluessel wird nicht uebernommen');
  assert.deepStrictEqual(r.theme, { accent: '#123456', surface: '#000', mode: 'light' });
  assert.strictEqual(r.config.configVersion, 4);
});

test('neu-b-volltransfer: Fehlerfaelle', () => {
  assert.deepStrictEqual(voll.exportiereContainer({}, null, 'kurz', mockSafeStorage()), { ok: false, fehler: 'passwort-kurz' });
  assert.strictEqual(voll.exportiereContainer({}, null, 'geheim123', mockSafeStorage(false)).fehler, 'kein-safeStorage');
  const c = voll.exportiereContainer({ accounts: [] }, null, 'geheim123', mockSafeStorage());
  assert.strictEqual(voll.importiereContainer(c, 'falsch123', mockSafeStorage()).fehler, 'falsch');
  assert.strictEqual(voll.importiereContainer({ typ: 'etwas' }, 'geheim123', mockSafeStorage()).fehler, 'format');
  assert.strictEqual(voll.importiereContainer(c, 'geheim123', mockSafeStorage(false)).fehler, 'kein-safeStorage');
  assert.strictEqual(voll.importiereContainer('kein json', 'geheim123', mockSafeStorage()).fehler, 'format');
});

test('neu-b-volltransfer: Listen und bekannte Schluessel werden normalisiert', () => {
  const n = voll.normalisiereConfig({
    accounts: 'kaputt',
    priceAlerts: [null, { id: 1 }, 'x'],
    ownSites: { a: 1 },
    eventLeads: ['x'],
    miniBounds: [1, 2],
    unbekannt: 42,
    lockTimeoutMinutes: 30,
  });
  assert.deepStrictEqual(n.accounts, []);
  assert.strictEqual(n.priceAlerts.length, 1);
  assert.deepStrictEqual(n.ownSites, []);
  assert.deepStrictEqual(n.eventLeads, {});
  assert.strictEqual(n.miniBounds, null);
  assert.strictEqual(n.unbekannt, undefined);
  assert.strictEqual(n.lockTimeoutMinutes, 30);
});
