// ============================================================
// Ausbau 1.4: AddOn-Updater (ArcDPS und Blish HUD)
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const updater = require('../electron/addons-update.js');
const addons = require('../electron/addons.js');
const arcInstall = require('../electron/arc-install.js');

function sha256(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}
function md5(text) {
  return crypto.createHash('md5').update(text).digest('hex');
}
function tempOrdner() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'gw2b4addons-'));
}
function release(assets, tag) {
  return { tag_name: tag || 'v1.2.3', assets };
}

test('neu-b4-addons: Asset-Auswahl bevorzugt Installer, dann EXE, dann ZIP', () => {
  const zip = { name: 'Blish.HUD.zip', browser_download_url: 'https://github.com/blish-hud/Blish-HUD/releases/download/v1/Blish.HUD.zip' };
  const portable = { name: 'Blish HUD.exe', browser_download_url: 'https://github.com/blish-hud/Blish-HUD/releases/download/v1/Blish%20HUD.exe' };
  const installer = { name: 'BlishHUD-Setup-1.2.3.exe', browser_download_url: 'https://github.com/blish-hud/Blish-HUD/releases/download/v1/BlishHUD-Setup-1.2.3.exe' };
  const uninstall = { name: 'Uninstall.exe', browser_download_url: 'https://github.com/blish-hud/Blish-HUD/releases/download/v1/Uninstall.exe' };
  const quellZip = { name: 'source.zip', browser_download_url: 'https://github.com/blish-hud/Blish-HUD/releases/download/v1/source.zip' };
  const symbols = { name: 'Blish.Symbols.zip', browser_download_url: 'https://github.com/blish-hud/Blish-HUD/releases/download/v1/Blish.Symbols.zip' };

  assert.strictEqual(updater.waehleBlishAsset(release([zip, portable, installer, uninstall])).asset, installer);
  assert.strictEqual(updater.waehleBlishAsset(release([zip, portable, uninstall])).asset, portable);
  assert.strictEqual(updater.waehleBlishAsset(release([zip, portable, installer])).art, 'installer');
  assert.strictEqual(updater.waehleBlishAsset(release([zip, portable])).art, 'portable');
  assert.strictEqual(updater.waehleBlishAsset(release([zip, quellZip, symbols])).asset, zip);
  assert.strictEqual(updater.waehleBlishAsset(release([uninstall, { name: 'notes.txt', browser_download_url: 'https://x' }])), null);
  assert.strictEqual(updater.waehleBlishAsset(null), null);
  assert.strictEqual(updater.waehleBlishAsset({ assets: [] }), null);
});

test('neu-b4-addons: SHA256-Digest, Pruefsumme und MD5sum-Format', () => {
  const digest = sha256('inhalt');
  assert.strictEqual(updater.erwarteterSha256({ digest: 'sha256:' + digest }), digest);
  assert.strictEqual(updater.erwarteterSha256({ digest: digest.toUpperCase() }), digest);
  assert.strictEqual(updater.erwarteterSha256({ sha256: 'sha256:' + digest }), digest);
  assert.strictEqual(updater.erwarteterSha256({ digest: 'sha512:abc' }), '');
  assert.strictEqual(updater.erwarteterSha256(null), '');

  const tmp = tempOrdner();
  try {
    const datei = path.join(tmp, 'a.bin');
    fs.writeFileSync(datei, 'inhalt', 'utf8');
    assert.deepStrictEqual(updater.pruefeSha256(datei, digest), { ok: true, berechnet: digest });
    assert.strictEqual(updater.pruefeSha256(datei, sha256('anders')).ok, false);
    assert.strictEqual(updater.pruefeSha256(datei, sha256('anders')).fehler, 'pruefsumme');
    assert.strictEqual(updater.pruefeSha256(datei, '').fehler, 'kein-digest');
    assert.strictEqual(updater.pruefeSha256(path.join(tmp, 'fehlt'), digest).fehler, 'pruefsumme');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  assert.strictEqual(updater.parseMd5sum('ABCdef0123456789abcdef0123456789  d3d11.dll\n'), 'abcdef0123456789abcdef0123456789');
  assert.strictEqual(updater.parseMd5sum(''), '');
  assert.strictEqual(updater.parseMd5sum('zu kurz'), '');
});

test('neu-b4-addons: Ersetzen sichert .bak und rollt bei Fehler zurueck', () => {
  const tmp = tempOrdner();
  try {
    const ziel = path.join(tmp, 'd3d11.dll');
    const quelle = path.join(tmp, 'neu.dll');
    fs.writeFileSync(ziel, 'alt', 'utf8');
    fs.writeFileSync(quelle, 'neue version', 'utf8');

    const ok = updater.ersetzeMitRollback(ziel, quelle);
    assert.strictEqual(ok.ok, true);
    assert.strictEqual(fs.readFileSync(ziel, 'utf8'), 'neue version');
    assert.strictEqual(fs.readFileSync(ziel + '.bak', 'utf8'), 'alt');
    assert.ok(ok.groesse > 0);

    // Fehler beim Umbenennen: alte Datei wird wiederhergestellt.
    fs.writeFileSync(ziel, 'alt', 'utf8');
    fs.writeFileSync(quelle, 'kaputte version', 'utf8');
    const kaputtFs = { ...fs, renameSync: () => { throw new Error('gesperrt'); } };
    const bad = updater.ersetzeMitRollback(ziel, quelle, { fs: kaputtFs });
    assert.strictEqual(bad.ok, false);
    assert.strictEqual(bad.zurueckgerollt, true);
    assert.match(bad.fehler, /gesperrt/);
    assert.strictEqual(fs.readFileSync(ziel, 'utf8'), 'alt');
    assert.strictEqual(fs.readFileSync(ziel + '.bak', 'utf8'), 'alt');
    assert.deepStrictEqual(fs.readdirSync(tmp).filter(n => n.includes('.tmp')), []);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('neu-b4-addons: ArcDPS laedt, prueft MD5 und aktualisiert mit Backup', async () => {
  const tmp = tempOrdner();
  try {
    const exe = path.join(tmp, 'Gw2-64.exe');
    fs.writeFileSync(exe, 'gw2', 'utf8');
    const ziel = path.join(tmp, 'bin64', 'd3d11.dll');
    fs.mkdirSync(path.dirname(ziel), { recursive: true });
    fs.writeFileSync(ziel, 'alte dll', 'utf8');
    let cfg = { gw2Exe: exe, arcdpsSha256: '' };
    const gut = 'neue dll bytes';
    const deps = {
      tempDir: tmp,
      ladeDatei: async (url, zielDatei) => {
        assert.strictEqual(url, updater.ARCDPS_URL);
        fs.writeFileSync(zielDatei, gut, 'utf8');
        return { groesse: gut.length };
      },
      holeText: async (url) => {
        assert.strictEqual(url, updater.ARCDPS_MD5_URL);
        return md5(gut) + '  d3d11.dll\n';
      },
    };
    const r = await updater.aktualisiereArcdps({
      loadConfig: () => cfg, saveConfig: (c) => { cfg = c; }, deps,
    });
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.key, 'arcdps');
    assert.strictEqual(r.version, md5(gut));
    assert.strictEqual(fs.readFileSync(ziel, 'utf8'), gut);
    assert.strictEqual(fs.readFileSync(ziel + '.bak', 'utf8'), 'alte dll');
    assert.strictEqual(cfg.arcdpsSha256, sha256(gut));

    // Falsche Pruefsumme: Ziel bleibt unveraendert.
    fs.writeFileSync(ziel, 'alte dll', 'utf8');
    const schlecht = await updater.aktualisiereArcdps({
      loadConfig: () => cfg, saveConfig: () => {},
      deps: { ...deps, holeText: async () => md5('etwas anderes') + '  d3d11.dll' },
    });
    assert.strictEqual(schlecht.ok, false);
    assert.strictEqual(schlecht.fehler, 'pruefsumme');
    assert.strictEqual(fs.readFileSync(ziel, 'utf8'), 'alte dll');

    // Ohne GW2 keine Aktion.
    const ohne = await updater.aktualisiereArcdps({ loadConfig: () => ({ gw2Exe: path.join(tmp, 'fehlt.exe') }), deps });
    assert.strictEqual(ohne.ok, false);
    assert.strictEqual(ohne.fehler, 'kein-gw2');

    // Fehlender Download bricht sauber ab.
    const leer = await updater.aktualisiereArcdps({
      loadConfig: () => cfg, deps: { ...deps, ladeDatei: async () => ({ ok: false, fehler: 'netz' }) },
    });
    assert.strictEqual(leer.ok, false);
    assert.strictEqual(leer.fehler, 'netz');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('neu-b4-addons: Blish portable EXE, Installer und ZIP', async () => {
  const tmp = tempOrdner();
  try {
    const inhalt = 'blish neue exe';
    const digest = sha256(inhalt);
    const ziel = path.join(tmp, 'Blish HUD.exe');
    fs.writeFileSync(ziel, 'alte blish exe', 'utf8');
    let cfg = { blishExe: ziel };
    const lade = async (url, datei) => { fs.writeFileSync(datei, inhalt, 'utf8'); return { groesse: inhalt.length }; };
    const asset = (name, extra) => ({
      name,
      browser_download_url: 'https://github.com/blish-hud/Blish-HUD/releases/download/v1.2.3/' + encodeURIComponent(name),
      digest: 'sha256:' + digest,
      ...(extra || {}),
    });

    // Portable EXE wird direkt ersetzt.
    const r = await updater.aktualisiereBlish({
      loadConfig: () => cfg,
      deps: {
        tempDir: tmp, ladeDatei: lade,
        holeJson: async () => release([asset('Blish HUD.exe')]),
      },
    });
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.key, 'blish');
    assert.strictEqual(r.version, 'v1.2.3');
    assert.strictEqual(r.neustartNoetig, true);
    assert.strictEqual(fs.readFileSync(ziel, 'utf8'), inhalt);
    assert.strictEqual(fs.readFileSync(ziel + '.bak', 'utf8'), 'alte blish exe');

    // Installer wird gestartet, Backup bleibt, Neustart-Hinweis.
    fs.writeFileSync(ziel, 'alte blish exe', 'utf8');
    let installerPfad = '';
    const rInst = await updater.aktualisiereBlish({
      loadConfig: () => cfg,
      deps: {
        tempDir: tmp, ladeDatei: lade,
        holeJson: async () => release([asset('BlishHUD-Setup-1.2.3.exe')]),
        starteInstaller: async (p) => { installerPfad = p; return { ok: true }; },
      },
    });
    assert.strictEqual(rInst.ok, true);
    assert.strictEqual(rInst.installerGestartet, true);
    assert.strictEqual(rInst.neustartNoetig, true);
    assert.match(rInst.hinweis, /Installer/i);
    assert.ok(installerPfad && !fs.existsSync(installerPfad), 'temporaere Installer-Datei aufgeraeumt');
    assert.strictEqual(fs.readFileSync(ziel, 'utf8'), 'alte blish exe');

    // Fehler beim Installer-Start rollt die Sicherung zurueck.
    fs.writeFileSync(ziel + '.bak', 'alte blish exe', 'utf8');
    const rFehler = await updater.aktualisiereBlish({
      loadConfig: () => cfg,
      deps: {
        tempDir: tmp, ladeDatei: lade,
        holeJson: async () => release([asset('BlishHUD-Setup-1.2.3.exe')]),
        starteInstaller: async () => { throw new Error('start kaputt'); },
      },
    });
    assert.strictEqual(rFehler.ok, false);
    assert.strictEqual(rFehler.zurueckgerollt, true);
    assert.strictEqual(fs.readFileSync(ziel, 'utf8'), 'alte blish exe');

    // ZIP: wird als .update.zip abgelegt mit Hinweis.
    const rZip = await updater.aktualisiereBlish({
      loadConfig: () => cfg,
      deps: {
        tempDir: tmp, ladeDatei: lade,
        holeJson: async () => release([asset('Blish.HUD.zip')]),
      },
    });
    assert.strictEqual(rZip.ok, true);
    assert.strictEqual(rZip.archivPfad, ziel + '.update.zip');
    assert.strictEqual(fs.readFileSync(rZip.archivPfad, 'utf8'), inhalt);
    assert.match(rZip.hinweis, /Archiv/i);
    assert.strictEqual(rZip.neustartNoetig, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('neu-b4-addons: Blish lehnt fremde Quelle, fehlenden/falschen Digest und Fehler ab', async () => {
  const tmp = tempOrdner();
  try {
    const inhalt = 'blah';
    const digest = sha256(inhalt);
    const ziel = path.join(tmp, 'Blish HUD.exe');
    fs.writeFileSync(ziel, 'alt', 'utf8');
    const cfg = { blishExe: ziel };
    const lade = async (url, datei) => { fs.writeFileSync(datei, inhalt, 'utf8'); return { groesse: inhalt.length }; };

    const falscheQuelle = await updater.aktualisiereBlish({
      loadConfig: () => cfg,
      deps: {
        tempDir: tmp, ladeDatei: lade,
        holeJson: async () => release([{ name: 'Blish.exe', browser_download_url: 'https://boese.example/Blish.exe', digest: 'sha256:' + digest }]),
      },
    });
    assert.strictEqual(falscheQuelle.ok, false);
    assert.strictEqual(falscheQuelle.fehler, 'quelle');

    const keinDigest = await updater.aktualisiereBlish({
      loadConfig: () => cfg,
      deps: {
        tempDir: tmp, ladeDatei: lade,
        holeJson: async () => release([{ name: 'Blish.exe', browser_download_url: 'https://github.com/blish-hud/Blish-HUD/releases/download/v1/Blish.exe' }]),
      },
    });
    assert.strictEqual(keinDigest.ok, false);
    assert.strictEqual(keinDigest.fehler, 'kein-digest');

    const falscherDigest = await updater.aktualisiereBlish({
      loadConfig: () => cfg,
      deps: {
        tempDir: tmp, ladeDatei: lade,
        holeJson: async () => release([{ name: 'Blish.exe', browser_download_url: 'https://github.com/blish-hud/Blish-HUD/releases/download/v1/Blish.exe', digest: 'sha256:' + sha256('anders') }]),
      },
    });
    assert.strictEqual(falscherDigest.ok, false);
    assert.strictEqual(falscherDigest.fehler, 'pruefsumme');
    assert.strictEqual(fs.readFileSync(ziel, 'utf8'), 'alt');

    const keinRelease = await updater.aktualisiereBlish({
      loadConfig: () => cfg, deps: { tempDir: tmp, holeJson: async () => null },
    });
    assert.strictEqual(keinRelease.ok, false);
    assert.strictEqual(keinRelease.fehler, 'kein-release');

    const unbekannt = await updater.installiereUpdate('foo');
    assert.strictEqual(unbekannt.ok, false);
    assert.strictEqual(unbekannt.fehler, 'unbekannt');

    assert.strictEqual(typeof addons.updateInstall, 'function');
    assert.strictEqual(typeof arcInstall.aktualisiereArcdps, 'function');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('neu-b4-addons: Verdrahtung in IPC und Preload', () => {
  const lies = (...teile) => fs.readFileSync(path.join(__dirname, '..', ...teile), 'utf8');
  const ipc = lies('electron', 'ipc', 'erweiterungen.js');
  assert.match(ipc, /ipcMain\.handle\('addons:updateInstall'/);
  assert.match(ipc, /addons-update'\)\.installiereUpdate/);
  const preload = lies('electron', 'preload.js');
  assert.match(preload, /addonsUpdateInstall: \(key\) => ipcRenderer\.invoke\('addons:updateInstall', key\)/);
});
