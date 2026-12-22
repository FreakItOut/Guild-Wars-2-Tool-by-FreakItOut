// ============================================================
// Ausbau 1.4: Config-Defaults, Login-Profile und Live-Test
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2b4login-'));
process.env.PORTABLE_EXECUTABLE_DIR = tmp;

const config = require('../electron/config.js');
const voll = require('../electron/volltransfer.js');
const bildsuche = require('../electron/bildsuche.js');
const loginBild = require('../electron/login-bild.js');

function lcg(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
function muster(w, h, seed) {
  const rnd = lcg(seed || 1);
  const data = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      data[i] = Math.round(80 + 65 * Math.sin((x + seed) * 0.31) + rnd() * 80);
      data[i + 1] = Math.round(150 - x * 0.23 + rnd() * 70);
      data[i + 2] = Math.round(60 + y * 0.55 + rnd() * 100);
      data[i + 3] = 255;
    }
  }
  return { width: w, height: h, data };
}

test('neu-b4-config: neue Defaults und Normalisierung', () => {
  const d = config.DEFAULT_CONFIG;
  assert.strictEqual(d.configVersion, 4);
  assert.deepStrictEqual(d.trackerAllowlist, []);
  assert.strictEqual(d.webMemoryBudgetMb, 0);
  assert.strictEqual(d.backupEncryptAuto, true);
  assert.strictEqual(d.autoLoginEnabled, false);
  assert.strictEqual(d.autoLoginTime, '00:05');
  assert.strictEqual(d.autoLoginAccountId, '');
  assert.strictEqual(d.uiScale, 100);
  assert.strictEqual(d.highContrast, false);
  assert.deepStrictEqual(d.keybindings, {});
  assert.strictEqual(d.tourDone, false);
  assert.strictEqual(d.gw2PatchSeenMtime, 0);
  assert.strictEqual(d.gw2PatchOpen, null);

  const n = voll.normalisiereConfig({
    trackerAllowlist: ['Example.com', 3, '  ', 'foo.org'],
    webMemoryBudgetMb: 512,
    backupEncryptAuto: false,
    autoLoginEnabled: true,
    autoLoginTime: '06:30',
    autoLoginAccountId: 'a1',
    uiScale: 125,
    highContrast: true,
    keybindings: { reload: 'F5' },
    tourDone: true,
    keybindingsKaputt: 'x',
    gw2PatchOpen: 'kaputt',
    gw2PatchSeenMtime: 1234,
  });
  assert.deepStrictEqual(n.trackerAllowlist, ['example.com', 'foo.org']);
  assert.strictEqual(n.webMemoryBudgetMb, 512);
  assert.strictEqual(n.backupEncryptAuto, false);
  assert.strictEqual(n.autoLoginEnabled, true);
  assert.strictEqual(n.autoLoginTime, '06:30');
  assert.strictEqual(n.uiScale, 125);
  assert.deepStrictEqual(n.keybindings, { reload: 'F5' });
  assert.strictEqual(n.gw2PatchOpen, null);
  assert.strictEqual(n.gw2PatchSeenMtime, 1234);
  assert.strictEqual(voll.normalisiereConfig({ keybindings: ['x'] }).keybindings && typeof voll.normalisiereConfig({ keybindings: ['x'] }).keybindings, 'object');
  assert.deepStrictEqual(voll.normalisiereConfig({ keybindings: ['x'] }).keybindings, {});
});

test('neu-b4-login: Profilschluessel unterscheidet Monitor, DPI und Modus', () => {
  const a = loginBild.profilSchluessel({ monitorId: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, scaleFactor: 1, fullscreen: false });
  const b = loginBild.profilSchluessel({ monitorId: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, scaleFactor: 1.5, fullscreen: false });
  const c = loginBild.profilSchluessel({ monitorId: 2, bounds: { x: 1920, y: 0, width: 2560, height: 1440 }, scaleFactor: 1, fullscreen: false });
  const d = loginBild.profilSchluessel({ monitorId: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, scaleFactor: 1, fullscreen: true });
  assert.notStrictEqual(a, b);
  assert.notStrictEqual(a, c);
  assert.notStrictEqual(a, d);
  assert.match(a, /fenster/);
  assert.match(d, /vollbild/);
  assert.strictEqual(a, loginBild.profilSchluessel({ monitorId: '1', bounds: { x: 0, y: 0, width: 1920, height: 1080 }, scaleFactor: '1', fullscreen: false }));
});

test('neu-b4-login: max. 8 Profile, aeltestes wird ersetzt', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2b4prof-'));
  try {
    const bild = muster(96, 54, 5);
    const meta = { breite: 96, hoehe: 54, fensterBreite: 960, fensterHoehe: 540, relativX: 0.5, relativY: 0.5, offsetX: 48, offsetY: 27 };
    for (let i = 0; i < 10; i++) {
      const r = loginBild.speichereLoginProfile(dir, 'key-' + i, bild, meta, { erstellt: 1000 + i });
      assert.strictEqual(r.ok, true);
      assert.strictEqual(r.anzahl, Math.min(8, i + 1));
    }
    const geladen = loginBild.ladeLoginProfile(dir);
    assert.strictEqual(geladen.length, 8);
    const keys = geladen.map(p => p.profil).sort();
    assert.ok(!keys.includes('key-0') && !keys.includes('key-1'));
    assert.ok(keys.includes('key-2') && keys.includes('key-9'));
    const dateien = fs.readdirSync(path.join(dir, 'login-profile')).filter(n => /\.png$/.test(n));
    assert.strictEqual(dateien.length, 8);
    // Erneutes Speichern desselben Schluessels ersetzt nur diesen.
    assert.strictEqual(loginBild.speichereLoginProfile(dir, 'key-9', muster(96, 54, 7), meta, { erstellt: 2000 }).ok, true);
    assert.strictEqual(loginBild.ladeLoginProfile(dir).filter(p => p.profil === 'key-9').length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('neu-b4-login: Kalibrierung speichert Profile je Umgebung, Login waehlt passendes/bestes', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2b4mult-'));
  try {
    const shotA = muster(960, 540, 11);
    const umgA = { monitorId: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, scaleFactor: 1, fullscreen: false };
    const cfgA = {
      loginClickFX: 0.30, loginClickFY: 0.60, loginAutoDetect: true,
      accounts: [{ id: 'a1', name: 'Alpha' }], activeAccountId: 'a1',
    };
    const rA = await loginBild.erfasseLoginTemplate(5, dir, {
      cfg: cfgA, umgebung: umgA,
      desktopCapturer: { getSources: async () => [{ id: 'window:5:0', name: 'Alpha \u2013 Guild Wars 2', thumbnail: { isEmpty: () => false, toPNG: () => bildsuche.schreibePng(shotA) } }] },
      erstellt: 100,
    });
    assert.strictEqual(rA.ok, true);
    assert.strictEqual(loginBild.ladeLoginProfile(dir).length, 1);
    assert.ok(fs.existsSync(path.join(dir, 'login-template.png')), 'Legacy-Fallback bleibt');

    const shotB = muster(960, 540, 29);
    const umgB = { monitorId: 2, bounds: { x: 1920, y: 0, width: 2560, height: 1440 }, scaleFactor: 1.5, fullscreen: true };
    const cfgB = { ...cfgA, loginClickFX: 0.72, loginClickFY: 0.22 };
    const rB = await loginBild.erfasseLoginTemplate(6, dir, {
      cfg: cfgB, umgebung: umgB,
      desktopCapturer: { getSources: async () => [{ id: 'window:6:0', name: 'Alpha \u2013 Guild Wars 2', thumbnail: { isEmpty: () => false, toPNG: () => bildsuche.schreibePng(shotB) } }] },
      erstellt: 200,
    });
    assert.strictEqual(rB.ok, true);
    assert.strictEqual(loginBild.ladeLoginProfile(dir).length, 2, 'alte Umgebung bleibt erhalten');

    const posB = await loginBild.ermittlePosition({ pid: 6, cfg: cfgB, dataDir: dir, umgebung: umgB, holeScreenshot: async () => ({ bild: shotB }) });
    assert.strictEqual(posB.gefunden, true);
    assert.strictEqual(posB.profil, rB.profil);
    assert.ok(Math.abs(posB.fx - 0.72) < 0.02, 'fx: ' + posB.fx);
    assert.ok(Math.abs(posB.fy - 0.22) < 0.02, 'fy: ' + posB.fy);
    assert.ok(posB.score > 0.82);

    // Unbekannte Umgebung: bestes Profil aus allen wird verwendet.
    const umgC = { monitorId: 9, bounds: { x: 0, y: 0, width: 1280, height: 720 }, scaleFactor: 1, fullscreen: false };
    const posA = await loginBild.ermittlePosition({ pid: 5, cfg: cfgA, dataDir: dir, umgebung: umgC, holeScreenshot: async () => ({ bild: shotA }) });
    assert.strictEqual(posA.gefunden, true);
    assert.strictEqual(posA.profil, rA.profil);
    assert.ok(Math.abs(posA.fx - 0.30) < 0.02);

    // Nicht-Treffer und Fehler -> Fallback auf Kalibrierung.
    const kein = await loginBild.ermittlePosition({ pid: 5, cfg: cfgB, dataDir: dir, umgebung: umgB, holeScreenshot: async () => ({ bild: muster(960, 540, 77) }) });
    assert.strictEqual(kein.gefunden, false);
    assert.strictEqual(kein.fx, 0.72);
    assert.strictEqual(kein.quelle, 'kalibrierung');
    const deaktiviert = await loginBild.ermittlePosition({ pid: 5, cfg: { ...cfgB, loginAutoDetect: false }, dataDir: dir });
    assert.strictEqual(deaktiviert.gefunden, false);
    assert.strictEqual(deaktiviert.hinweis, 'deaktiviert');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('neu-b4-login: Legacy-Einzeldatei bleibt als Fallback lesbar', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2b4legacy-'));
  try {
    const shot = muster(960, 540, 44);
    const bild = bildsuche.schneideBild(shot, 300, 200, 96, 54);
    const meta = { breite: 96, hoehe: 54, fensterBreite: 960, fensterHoehe: 540, relativX: 348 / 960, relativY: 227 / 540, offsetX: 48, offsetY: 27 };
    assert.strictEqual(loginBild.speichereLoginTemplate(dir, bild, meta).ok, true);
    assert.strictEqual(loginBild.ladeLoginProfile(dir).length, 0);
    const pos = await loginBild.ermittlePosition({
      pid: 1, cfg: { loginAutoDetect: true, loginClickFX: 0.1, loginClickFY: 0.1 }, dataDir: dir,
      umgebung: { monitorId: 1, bounds: { x: 0, y: 0, width: 100, height: 100 }, scaleFactor: 1, fullscreen: false },
      holeScreenshot: async () => ({ bild: shot }),
    });
    assert.strictEqual(pos.gefunden, true);
    assert.strictEqual(pos.profil, 'legacy');
    assert.ok(Math.abs(pos.fx - 348 / 960) < 0.02);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('neu-b4-login: Live-Test liefert Markierung und PNG-Data-URL ohne Schreiben', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2b4live-'));
  try {
    const shot = muster(960, 540, 61);
    const umg = { monitorId: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, scaleFactor: 1, fullscreen: false };
    const cfg = { loginClickFX: 0.40, loginClickFY: 0.50, loginAutoDetect: true };
    const r = await loginBild.erfasseLoginTemplate(3, dir, {
      cfg, umgebung: umg,
      desktopCapturer: { getSources: async () => [{ id: 'window:3:0', name: 'Guild Wars 2', thumbnail: { isEmpty: () => false, toPNG: () => bildsuche.schreibePng(shot) } }] },
      erstellt: 10,
    });
    assert.strictEqual(r.ok, true);
    const vorher = fs.readdirSync(dir).sort().join(',');
    const live = await loginBild.testeLoginLive({ pid: 3, cfg, dataDir: dir, umgebung: umg, screenshot: shot, schwelle: 0.82 });
    assert.strictEqual(live.ok, true);
    assert.strictEqual(live.gefunden, true);
    assert.ok(live.score > 0.9);
    assert.strictEqual(live.schwelle, 0.82);
    assert.strictEqual(live.profil, r.profil);
    assert.ok(typeof live.x === 'number' && typeof live.y === 'number');
    assert.ok(live.markierung && live.markierung.w > 0 && live.markierung.h > 0);
    assert.match(live.bildDatenUrl, /^data:image\/png;base64,/);
    const png = Buffer.from(live.bildDatenUrl.split(',')[1], 'base64');
    const bild = bildsuche.lesePng(png);
    assert.ok(bild && bild.width <= 960 && bild.height <= 540);
    assert.strictEqual(fs.readdirSync(dir).sort().join(','), vorher, 'Live-Test schreibt keine Dateien');

    // Kein Treffer: Markierung an der eingemessenen Position.
    const kein = await loginBild.testeLoginLive({ pid: 3, cfg: { ...cfg, loginClickFX: 0.2, loginClickFY: 0.8 }, dataDir: dir, umgebung: umg, screenshot: muster(960, 540, 88) });
    assert.strictEqual(kein.ok, true);
    assert.strictEqual(kein.gefunden, false);
    assert.ok(kein.markierung);
    assert.ok(Math.abs((kein.markierung.x + kein.markierung.w / 2) / 960 - 0.2) < 0.02);
    assert.match(kein.bildDatenUrl, /^data:image\/png;base64,/);

    // Kein Fenster / kein Screenshot.
    const weg = await loginBild.testeLoginLive({ pid: 3, cfg, dataDir: dir, holeScreenshot: async () => null });
    assert.deepStrictEqual(weg, { ok: false, fehler: 'kein-fenster' });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test.after(() => {
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* egal */ }
});
