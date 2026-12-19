// ============================================================
// Ausbau 1.3: Redaktion von Geheimnissen in Logs
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { redigiere } = require('../electron/redaktion.js');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');

test('neu-b-redaktion: Discord-Webhooks werden redigiert', () => {
  const s = redigiere('Fehler bei https://discord.com/api/webhooks/123456/abcdefTOKEN');
  assert.ok(!s.includes('abcdefTOKEN'));
  assert.ok(s.includes('[redigiert]'));
  const s2 = redigiere('https://discordapp.com/api/webhooks/1/xyz und https://ptb.discord.com/api/v10/webhooks/2/abc');
  assert.ok(!s2.includes('webhooks/1/xyz'));
  assert.ok(!s2.includes('webhooks/2/abc'));
  assert.strictEqual((s2.match(/\[redigiert\]/g) || []).length, 2);
});

test('neu-b-redaktion: Query-Parameter und Header', () => {
  const a = redigiere('GET https://api.example/x?api_key=SUPERSECRET&foo=1');
  assert.ok(!a.includes('SUPERSECRET'));
  assert.ok(a.includes('api_key=[redigiert]'));
  const b = redigiere('Authorization: Bearer abc.def.ghi');
  assert.ok(!b.includes('abc.def.ghi'));
  assert.ok(b.includes('[redigiert]'));
  const c = redigiere('Bearer eyJhbGciOiJIUzI1NiJ9.payload.signature');
  assert.ok(!c.includes('eyJhbGciOiJIUzI1NiJ9'));
  const d = redigiere('https://x/y?token=0123456789abcdef0123456789abcdef01234567&z=1');
  assert.ok(!d.includes('0123456789abcdef0123456789abcdef01234567'));
});

test('neu-b-redaktion: JSON- und Key-Value-Zuweisungen', () => {
  const json = redigiere('{"apiKey":"ABCDEF","password":"geheim","token":"tok123"}');
  assert.ok(!json.includes('ABCDEF'));
  assert.ok(!json.includes('geheim'));
  assert.ok(!json.includes('tok123'));
  const kv = redigiere('apiKey=KEY-123 passwort=meinpw secret: s3cr3t');
  assert.ok(!kv.includes('KEY-123'));
  assert.ok(!kv.includes('meinpw'));
  assert.ok(!kv.includes('s3cr3t'));
  assert.ok(kv.includes('[redigiert]'));
});

test('neu-b-redaktion: Randfaelle und Idempotenz', () => {
  assert.strictEqual(redigiere(null), '');
  assert.strictEqual(redigiere(undefined), '');
  assert.strictEqual(redigiere('normaler Text'), 'normaler Text');
  const einmal = redigiere('api_key=abc123');
  assert.strictEqual(redigiere(einmal), einmal);
});

test('neu-b-redaktion: Log- und Diagnosewege benutzen redigiere', () => {
  assert.match(lies('electron', 'logging.js'), /redigiere\(/);
  assert.match(lies('electron', 'main', 'meldungen.js'), /redigiere\(msg\)/);
  const prot = lies('electron', 'ipc', 'protokoll.js');
  assert.match(prot, /log:error/);
  assert.match(prot, /redigiere\(zeit/);
  assert.match(prot, /redigiere\(protokoll\)/);
  assert.match(prot, /redigiere\(String\(text/);
  assert.match(prot, /redigiere\(JSON\.stringify\(kopie/);
});
