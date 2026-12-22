// ============================================================
// Ausbau 1.4: Diagnose-Assistent, Problem melden, API-Dashboard
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const diagnose = require('../electron/diagnose.js');
const api = require('../electron/api.js');

const ERLAUBTE_AKTIONEN = ['kalibrieren', 'einstellungen', 'sicherung', 'pfade', 'gwinden'];

test('neu-b4-diagnose: Assistent prueft nicht-destruktiv und liefert keine Secrets', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2b4diag-'));
  try {
    const exe = path.join(tmp, 'Gw2-64.exe');
    fs.writeFileSync(exe, 'x', 'utf8');
    const cfg = {
      configVersion: 4,
      gw2Exe: exe,
      launchBlish: false,
      apiKeyEnc: 'ENC-SECRET-KEY-123',
      lockEnabled: true,
      loginAutoDetect: true,
      updateDownloaded: null,
      accounts: [],
    };
    const r = await diagnose.diagAssistent({
      config: { DEFAULT_CONFIG: { configVersion: 4 }, loadConfig: () => cfg },
      loadConfig: () => cfg,
      dataDir: tmp,
      backup: {
        basisPfad: () => path.join(tmp, 'sicherung'),
        status: () => ({ anzahl: 2, letzteMs: Date.now(), letzteName: 'x.zip', alterTage: 0, defekt: false, defektName: null, geprueft: true }),
        istCloudPfad: () => false,
      },
      loginBild: { ladeLoginProfile: () => [{ profil: 'a' }], ladeLoginTemplate: () => null },
      vault: { istGesperrt: () => false },
    });
    assert.strictEqual(r.ok, true);
    assert.ok(Array.isArray(r.eintraege) && r.eintraege.length >= 8);
    assert.ok(typeof r.geprueftMs === 'number' && r.geprueftMs < 2000);
    let ok = 0, warn = 0, fail = 0;
    for (const e of r.eintraege) {
      assert.ok(typeof e.id === 'string' && e.id.length > 0);
      assert.ok(['ok', 'warn', 'fail'].includes(e.status));
      if (e.aktion !== undefined) assert.ok(ERLAUBTE_AKTIONEN.includes(e.aktion), 'Aktion: ' + e.aktion);
      if (e.status === 'ok') ok++;
      else if (e.status === 'warn') warn++;
      else fail++;
    }
    assert.deepStrictEqual(r.zusammenfassung, { ok, warn, fail });
    const text = JSON.stringify(r);
    assert.ok(!text.includes('ENC-SECRET-KEY-123'), 'API-Key-Inhalt darf nicht erscheinen');
    assert.ok(!text.includes(tmp), 'keine Dateipfade in den Werten');
    const ids = r.eintraege.map(e => e.id);
    for (const id of ['config', 'gw2Exe', 'blish', 'apiKey', 'schloss', 'backupOrdner', 'backupLetzte', 'loginTemplate', 'update', 'speicherplatz', 'logdatei']) {
      assert.ok(ids.includes(id), 'Eintrag fehlt: ' + id);
    }
    assert.strictEqual(r.eintraege.find(e => e.id === 'apiKey').status, 'ok');
    assert.strictEqual(r.eintraege.find(e => e.id === 'loginTemplate').status, 'ok');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('neu-b4-diagnose: fehlende Pfade/Kalibrierung ergeben Warnungen und Fehler', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2b4diag2-'));
  try {
    const cfg = {
      configVersion: 4,
      gw2Exe: path.join(tmp, 'fehlt.exe'),
      launchBlish: true,
      blishExe: '',
      loginAutoDetect: true,
      lockEnabled: true,
      updateDownloaded: { version: '1.4.0', pfad: path.join(tmp, 'fehlt-update.exe') },
      accounts: [],
    };
    const r = await diagnose.diagAssistent({
      config: { DEFAULT_CONFIG: { configVersion: 4 } },
      loadConfig: () => cfg,
      dataDir: tmp,
      backup: {
        basisPfad: () => path.join(tmp, 'sicherung'),
        status: () => ({ anzahl: 0, letzteMs: null, letzteName: null, alterTage: null, defekt: false, defektName: null, geprueft: false }),
        istCloudPfad: () => true,
      },
      loginBild: { ladeLoginProfile: () => [], ladeLoginTemplate: () => null },
      vault: { istGesperrt: () => true },
    });
    const byId = Object.fromEntries(r.eintraege.map(e => [e.id, e]));
    assert.strictEqual(byId.gw2Exe.status, 'fail');
    assert.strictEqual(byId.blish.status, 'warn');
    assert.strictEqual(byId.loginTemplate.status, 'warn');
    assert.strictEqual(byId.loginTemplate.aktion, 'kalibrieren');
    assert.strictEqual(byId.backupLetzte.status, 'warn');
    assert.strictEqual(byId.update.status, 'warn');
    assert.strictEqual(byId.schloss.status, 'warn');
    assert.ok(r.zusammenfassung.fail >= 1 && r.zusammenfassung.warn >= 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('neu-b4-diagnose: Problem melden erzeugt redigierte GitHub-URL', async () => {
  const assistent = {
    ok: true,
    geprueftMs: 5,
    zusammenfassung: { ok: 2, warn: 1, fail: 0 },
    eintraege: [
      { id: 'config', status: 'ok', wert: 'Version 4' },
      { id: 'test', status: 'warn', wert: 'apiKey=SUPERSECRET123 C:\\Users\\Alice\\AppData\\x user@example.org https://discord.com/api/webhooks/1/abcDEF' },
    ],
  };
  const r = await diagnose.diagProblem({ assistent, appVersion: '1.4.0' });
  assert.strictEqual(r.ok, true);
  assert.ok(r.titel.includes('1.4.0'));
  assert.ok(r.koerper.includes('1.4.0'));
  assert.ok(r.koerper.includes('ok: 2, warn: 1, fail: 0'));
  assert.ok(r.koerper.includes('Diagnose-ZIP'));
  assert.ok(!r.koerper.includes('SUPERSECRET123'));
  assert.ok(!r.koerper.includes('Alice'));
  assert.ok(!r.koerper.includes('user@example.org'));
  assert.ok(!r.koerper.includes('webhooks/1/abcDEF'));
  assert.ok(r.url.startsWith('https://github.com/FreakItOut/Guild-Wars-2-Tool-by-FreakItOut/issues/new?template=bug_report.yml&title='));
  assert.ok(r.url.includes('&body='));
  assert.ok(r.url.length <= diagnose.MAX_URL_LAENGE);
  const decoded = decodeURIComponent(r.url);
  assert.ok(!decoded.includes('SUPERSECRET123'));
  assert.ok(!decoded.includes('webhooks/1/abcDEF'));
  assert.ok(!decoded.includes('Alice'));
  // Sehr lange Eingaben werden begrenzt.
  const lang = await diagnose.diagProblem({
    assistent: { zusammenfassung: { ok: 0, warn: 0, fail: 0 }, eintraege: Array.from({ length: 200 }, (_, i) => ({ id: 'e' + i, status: 'warn', wert: 'x'.repeat(100) })) },
    appVersion: '1.4.0',
  });
  assert.ok(lang.url.length <= diagnose.MAX_URL_LAENGE);
});

test('neu-b4-api: Dashboard mit fehlenden Rechten/Teilausfaellen', async () => {
  const aufrufe = [];
  const mock = async (url) => {
    aufrufe.push(url);
    if (url.endsWith('/v2/account')) return { name: 'Konto.1234', fractal_level: 42, wvw_rank: 7, daily_ap: 100 };
    if (url.includes('/v2/wallet')) return [{ id: 1, value: 50000 }, { id: 4, value: 100 }];
    if (url.includes('/wizardsvault/daily')) return { objectives: [{ progress_current: 1, progress_complete: 1, meta: { claimed: false } }] };
    if (url.includes('/wizardsvault/weekly')) return { objectives: [] };
    if (url.endsWith('/v2/tokeninfo')) return { permissions: ['account', 'wallet', 'progression'] };
    if (url.endsWith('/v2/characters')) return [{ name: 'X', level: 80, world: 1 }];
    throw new Error('unerwartet: ' + url);
  };
  const r = await api.dashboard('KEY', { holeJson: mock });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.konto.name, 'Konto.1234');
  assert.strictEqual(r.konto.fraktal, 42);
  assert.strictEqual(r.gold, 50000);
  assert.strictEqual(r.gems, 100);
  assert.strictEqual(r.vaultDaily.fertig, 1);
  assert.strictEqual(r.vaultWeekly.fertig, 0);
  assert.deepStrictEqual(r.rechte, ['account', 'wallet', 'progression']);
  assert.deepStrictEqual(r.fehlendeRechte, ['characters']);
  assert.strictEqual(r.charaktere, null);
  assert.ok(!aufrufe.some(u => u.endsWith('/v2/characters')), 'ohne Scope keine Charakterabfrage');
});

test('neu-b4-api: Charaktere, Weltnamen, Limit 50', async () => {
  const viele = Array.from({ length: 60 }, (_, i) => ({ name: 'C' + i, level: 80, world: i % 2 ? 1001 : 2002, profession: 'Guardian' }));
  const mock = async (url) => {
    if (url.endsWith('/v2/account')) return { name: 'A', fractal_level: 1, wvw_rank: 2, daily_ap: 3 };
    if (url.includes('/v2/wallet')) return [{ id: 1, value: 1 }, { id: 4, value: 2 }];
    if (url.includes('/wizardsvault/daily')) return { objectives: [] };
    if (url.includes('/wizardsvault/weekly')) return { objectives: [] };
    if (url.endsWith('/v2/tokeninfo')) return { permissions: ['account', 'wallet', 'progression', 'characters'] };
    if (url.endsWith('/v2/characters')) return viele;
    if (url.includes('/v2/worlds')) return [{ id: 1001, name: 'Welt A' }, { id: 2002, name: 'Welt B' }];
    throw new Error('unerwartet: ' + url);
  };
  const r = await api.dashboard('KEY', { holeJson: mock });
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.fehlendeRechte, []);
  assert.strictEqual(r.charaktere.length, 50);
  assert.strictEqual(r.charaktere[0].name, 'C0');
  assert.strictEqual(r.charaktere[0].level, 80);
  assert.strictEqual(r.charaktere[0].world, 'Welt B');
  assert.strictEqual(r.charaktere[0].profession, 'Guardian');
  assert.strictEqual(r.charaktere[1].world, 'Welt A');
});

test('neu-b4-api: Teilbereiche einzeln null, 401 bleibt Gesamtfehler', async () => {
  const mock403 = async (url) => {
    if (url.endsWith('/v2/tokeninfo')) return { permissions: ['account', 'wallet', 'progression', 'characters'] };
    throw new Error('HTTP 403');
  };
  const r = await api.dashboard('KEY', { holeJson: mock403 });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.konto, null);
  assert.strictEqual(r.gold, null);
  assert.strictEqual(r.gems, null);
  assert.strictEqual(r.vaultDaily, null);
  assert.strictEqual(r.vaultWeekly, null);
  assert.strictEqual(r.charaktere, null);
  assert.deepStrictEqual(r.rechte, ['account', 'wallet', 'progression', 'characters']);
  assert.deepStrictEqual(r.fehlendeRechte, ['account', 'wallet', 'progression', 'characters']);

  const mock401 = async () => { throw new Error('HTTP 401'); };
  const r2 = await api.dashboard('KEY', { holeJson: mock401 });
  assert.strictEqual(r2.ok, false);
  assert.strictEqual(r2.code, 'key');
  const r3 = await api.dashboard('', { holeJson: mock401 });
  assert.strictEqual(r3.code, 'kein-key');
});
