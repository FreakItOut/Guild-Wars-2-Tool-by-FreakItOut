// ============================================================
// Ausbau 1.3 Runde 2 Nachtrag: Login-Template und Umrechnung
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const bildsuche = require('../electron/bildsuche.js');
const loginBild = require('../electron/login-bild.js');
const login = require('../electron/launch/login.js');

function lcg(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
function muster(width, height, seed) {
  const rnd = lcg(seed || 1);
  const data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      data[i] = Math.round(80 + 70 * Math.sin((x + seed) * 0.3) + rnd() * 80);
      data[i + 1] = Math.round(150 - x * 0.25 + rnd() * 60);
      data[i + 2] = Math.round(60 + y * 0.5 + rnd() * 100);
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}

test('neu-b3-login: Klickposition aus Bildkoordinaten und Fenster-Bounds', () => {
  const r = loginBild.rechneKlickposition({
    trefferX: 100, trefferY: 50, offsetX: 48, offsetY: 27,
    bildBreite: 960, bildHoehe: 540,
    fensterBounds: { x: 200, y: 100, width: 1920, height: 1080 },
  });
  assert.strictEqual(r.bildX, 148);
  assert.strictEqual(r.bildY, 77);
  assert.ok(Math.abs(r.relativX - 148 / 960) < 1e-9);
  assert.ok(Math.abs(r.relativY - 77 / 540) < 1e-9);
  assert.ok(Math.abs(r.dipX - (200 + (148 / 960) * 1920)) < 1e-9);
  assert.ok(Math.abs(r.dipY - (100 + (77 / 540) * 1080)) < 1e-9);
  // Ohne Bounds bleiben dipX/dipY null, relativ bleibt berechenbar.
  const ohne = loginBild.rechneKlickposition({ trefferX: 0, trefferY: 0, offsetX: 10, offsetY: 5, bildBreite: 100, bildHoehe: 50 });
  assert.strictEqual(ohne.relativX, 0.1);
  assert.strictEqual(ohne.relativY, 0.1);
  assert.strictEqual(ohne.dipX, null);
  assert.strictEqual(loginBild.rechneKlickposition({ bildBreite: 0, bildHoehe: 0 }), null);
});

test('neu-b3-login: Fensterquelle nach Titel, PID und GW2-Name waehlen', () => {
  const b1 = { width: 10, height: 10, data: Buffer.alloc(400, 1) };
  const b2 = { width: 20, height: 20, data: Buffer.alloc(1600, 2) };
  const q = [
    { id: 'window:1:0', name: 'Browser', bild: b2 },
    { id: 'window:2:0', name: 'Alpha \u2013 Guild Wars 2', bild: b1 },
    { id: 'window:3:0', name: 'Beta \u2013 Guild Wars 2', bild: b2 },
  ];
  assert.strictEqual(loginBild.waehleFensterQuelle(q, { titelListe: ['Beta \u2013 Guild Wars 2'] }).id, 'window:3:0');
  assert.strictEqual(loginBild.waehleFensterQuelle(q, { titelListe: ['alpha'] }).id, 'window:2:0');
  assert.strictEqual(loginBild.waehleFensterQuelle(q, { pid: 3 }).id, 'window:3:0');
  // Ohne Titel: unter mehreren GW2-Fenstern die groessere Flaeche.
  assert.strictEqual(loginBild.waehleFensterQuelle(q, {}).id, 'window:3:0');
  // Keine Zuordnung -> null (kein blindes Groesstes-Fenster ohne Schalter).
  const ohneGw2 = [
    { id: 'window:1:0', name: 'Editor', bild: b2 },
    { id: 'window:2:0', name: 'Browser', bild: b1 },
  ];
  assert.strictEqual(loginBild.waehleFensterQuelle(ohneGw2, { titelListe: ['Guild Wars 2'] }), null);
  assert.strictEqual(loginBild.waehleFensterQuelle(ohneGw2, { fallbackGroesstes: true }).id, 'window:1:0');
  assert.strictEqual(loginBild.waehleFensterQuelle([], {}), null);
  // Leere Thumbnails werden uebersprungen.
  const leer = [
    { id: 'window:1:0', name: 'Guild Wars 2', thumbnail: { isEmpty: () => true, toPNG: () => Buffer.alloc(0) } },
    { id: 'window:2:0', name: 'Guild Wars 2', bild: b1 },
  ];
  assert.strictEqual(loginBild.waehleFensterQuelle(leer, {}).id, 'window:2:0');
});

test('neu-b3-login: Screenshot aus NativeImage (toPNG) und Timeout', async () => {
  const bild = muster(40, 30, 4);
  const png = bildsuche.schreibePng(bild);
  const quelle = { id: 'window:5:0', name: 'Alpha \u2013 Guild Wars 2', thumbnail: { isEmpty: () => false, toPNG: () => png } };
  const dc = { getSources: async () => [quelle] };
  loginBild.setzeScreenshotCacheZurueck();
  const r = await loginBild.holeFensterScreenshot(5, { desktopCapturer: dc, titelListe: ['Alpha \u2013 Guild Wars 2'] });
  assert.ok(r && r.bild);
  assert.strictEqual(r.bild.width, 40);
  assert.strictEqual(r.bild.height, 30);
  assert.strictEqual(r.quelle.name, 'Alpha \u2013 Guild Wars 2');
  assert.strictEqual(await loginBild.holeFensterScreenshot(5, { desktopCapturer: null }), null);
  // Haengender Capturer wird per Timeout abgebrochen.
  const langsam = { getSources: () => new Promise(() => {}) };
  const r2 = await loginBild.holeFensterScreenshotMitTimeout(5, { desktopCapturer: langsam, timeoutMs: 200, drosselMs: 0 });
  assert.strictEqual(r2, null);
});

test('neu-b3-login: Template speichern, laden, ersetzen, entfernen', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2b3login-'));
  try {
    const bild = muster(96, 54, 8);
    const meta = {
      breite: 96, hoehe: 54, fensterBreite: 960, fensterHoehe: 540,
      relativX: 0.25, relativY: 0.75, offsetX: 48, offsetY: 27,
    };
    const r = loginBild.speichereLoginTemplate(tmp, bild, meta);
    assert.strictEqual(r.ok, true);
    assert.ok(fs.existsSync(path.join(tmp, 'login-template.png')));
    assert.ok(fs.existsSync(path.join(tmp, 'login-template.json')));
    const geladen = loginBild.ladeLoginTemplate(tmp);
    assert.ok(geladen);
    assert.strictEqual(geladen.bild.width, 96);
    assert.strictEqual(geladen.bild.height, 54);
    assert.ok(geladen.bild.data.equals(bild.data));
    assert.strictEqual(geladen.meta.relativX, 0.25);
    assert.strictEqual(geladen.meta.fensterBreite, 960);
    // Ersetzen
    const neu = muster(96, 54, 9);
    assert.strictEqual(loginBild.speichereLoginTemplate(tmp, neu, meta).ok, true);
    assert.ok(loginBild.ladeLoginTemplate(tmp).bild.data.equals(neu.data));
    // Entfernen
    assert.strictEqual(loginBild.entferneLoginTemplate(tmp), 2);
    assert.strictEqual(loginBild.ladeLoginTemplate(tmp), null);
    assert.strictEqual(loginBild.entferneLoginTemplate(tmp), 0);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('neu-b3-login: Kalibrierung erfasst Template, Login findet die Position', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2b3erf-'));
  try {
    const shot = muster(960, 540, 12);
    const dc = {
      getSources: async () => [{ id: 'window:7:0', name: 'Alpha \u2013 Guild Wars 2', thumbnail: { isEmpty: () => false, toPNG: () => bildsuche.schreibePng(shot) } }],
    };
    const cfg = {
      loginClickFX: 0.37, loginClickFY: 0.64,
      accounts: [{ id: 'a1', name: 'Alpha' }], activeAccountId: 'a1',
      loginAutoDetect: true,
    };
    const r = await loginBild.erfasseLoginTemplate(7, tmp, { cfg, desktopCapturer: dc });
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.meta.breite, 96);
    assert.strictEqual(r.meta.hoehe, 54);
    assert.strictEqual(r.meta.fensterBreite, 960);
    assert.strictEqual(r.meta.fensterHoehe, 540);
    assert.ok(Math.abs(r.meta.relativX - 0.37) < 1e-9);

    const geladen = loginBild.ladeLoginTemplate(tmp);
    assert.ok(geladen);
    // Login: gleicher Screenshot -> Treffer an der richtigen relativen Position.
    const pos = await loginBild.ermittlePosition({
      pid: 7, cfg, dataDir: tmp,
      holeScreenshot: async () => ({ bild: shot }),
    });
    assert.strictEqual(pos.gefunden, true);
    assert.strictEqual(pos.quelle, 'bild');
    assert.ok(Math.abs(pos.fx - 0.37) < 0.01, 'fx: ' + pos.fx);
    assert.ok(Math.abs(pos.fy - 0.64) < 0.01, 'fy: ' + pos.fy);
    assert.ok(pos.score > 0.9, 'score: ' + pos.score);

    // Auch ueber die aus login.js exportierte Funktion.
    const pos2 = await login.ermittleLoginPosition({
      pid: 7, cfg, dataDir: tmp,
      holeScreenshot: async () => ({ bild: shot }),
    });
    assert.strictEqual(pos2.gefunden, true);

    // Fallback: ausgeschaltet, kein Template, kein Screenshot, kein Treffer.
    const aus = await loginBild.ermittlePosition({ pid: 7, cfg: { ...cfg, loginAutoDetect: false }, dataDir: tmp });
    assert.strictEqual(aus.gefunden, false);
    assert.strictEqual(aus.quelle, 'kalibrierung');
    assert.strictEqual(aus.fx, 0.37);
    assert.strictEqual(aus.fy, 0.64);
    const ohneTpl = await loginBild.ermittlePosition({ pid: 7, cfg, dataDir: path.join(tmp, 'leer') });
    assert.strictEqual(ohneTpl.gefunden, false);
    const ohneShot = await loginBild.ermittlePosition({
      pid: 7, cfg, dataDir: tmp, holeScreenshot: async () => null,
    });
    assert.strictEqual(ohneShot.gefunden, false);
    assert.match(ohneShot.hinweis, /Screenshot/i);
    const falscherShot = muster(960, 540, 99);
    const keinTreffer = await loginBild.ermittlePosition({
      pid: 7, cfg, dataDir: tmp, holeScreenshot: async () => ({ bild: falscherShot }),
    });
    assert.strictEqual(keinTreffer.gefunden, false);
    assert.strictEqual(keinTreffer.fx, 0.37);
    assert.ok(keinTreffer.score < 0.82);
    // Fehler im Screenshot -> Fallback, kein Wurf.
    const fehler = await loginBild.ermittlePosition({
      pid: 7, cfg, dataDir: tmp, holeScreenshot: async () => { throw new Error('kaputt'); },
    });
    assert.strictEqual(fehler.gefunden, false);
    assert.strictEqual(fehler.fx, 0.37);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('neu-b3-login: Defaults und Login-Verdrahtung', () => {
  const config = require('../electron/config.js');
  assert.strictEqual(config.DEFAULT_CONFIG.loginAutoDetect, true);
  assert.strictEqual(config.DEFAULT_CONFIG.blockTrackers, true);
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'electron', 'launch', 'login.js'), 'utf8');
  assert.ok(/Bildvergleich: Treffer score=/.test(quelle));
  assert.ok(/Fallback auf Kalibrierung/.test(quelle));
  assert.ok(/loginBild\.ermittlePosition|ermittleLoginPosition\(/.test(quelle));
  const main = fs.readFileSync(path.join(__dirname, '..', 'electron', 'main.js'), 'utf8');
  assert.ok(/erfasseLoginTemplate\(pidNum/.test(main));
});
