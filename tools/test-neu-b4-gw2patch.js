// ============================================================
// Ausbau 1.4: GW2-Patch-Erkennung
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const patch = require('../electron/gw2patch.js');
const lies = (...teile) => fs.readFileSync(path.join(__dirname, '..', ...teile), 'utf8');

test('neu-b4-patch: reine Erkennung mit Toleranz und Version', () => {
  assert.strictEqual(patch.istNeuesUpdate(1000000, 0), false, 'Erstinitialisierung kein Fehlalarm');
  assert.strictEqual(patch.istNeuesUpdate(1000000, 1000000 - 30000), false, 'innerhalb 60 s Toleranz');
  assert.strictEqual(patch.istNeuesUpdate(1000000, 1000000 - 61000), true);
  assert.strictEqual(patch.istNeuesUpdate(1000000, 1000000, { version: '2.0', geseheneVersion: '1.0' }), true);
  assert.strictEqual(patch.istNeuesUpdate(1000000, 1000000, { version: '1.0', geseheneVersion: '1.0' }), false);
  assert.strictEqual(patch.istNeuesUpdate(0, 1000), false);
  assert.strictEqual(patch.PATCH_NOTES_URL, 'https://wiki.guildwars2.com/wiki/Game_updates');
});

test('neu-b4-patch: Status, Quittieren und neue Runde', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2b4patch-'));
  try {
    const exe = path.join(tmp, 'Gw2-64.exe');
    fs.writeFileSync(exe, 'exe', 'utf8');
    const cfg = { gw2Exe: exe, accounts: [] };
    const speicher = () => {};
    let backups = 0;
    let desktop = [];
    let version = '1.0.0';
    const deps = {
      backup: { erstelleZip: async (mit, auto) => { backups++; assert.strictEqual(mit, true); assert.strictEqual(auto, true); return { ok: true, ordner: path.join(tmp, 'auto-patch.zip') }; } },
      addons: { findeInstalliert: () => ({ treffer: { arcdps: { pfad: 'x' }, blish: null } }) },
      exeVersion: () => version,
      meldeDesktop: (t, text) => desktop.push([t, text]),
    };
    const o = { loadConfig: () => cfg, saveConfig: speicher, deps, jetzt: 5000 };
    // Initialisierung: nur Stand merken, keine Sicherung/Meldung.
    const r0 = await patch.pruefeAufUpdate(o);
    assert.strictEqual(r0.ok, true);
    assert.strictEqual(r0.initialisiert, true);
    assert.strictEqual(backups, 0);
    assert.strictEqual(desktop.length, 0);
    assert.strictEqual(cfg.gw2PatchOpen, null);
    assert.ok(cfg.gw2PatchSeenMtime > 0);

    // Neues Update (Toleranz ueberschritten).
    cfg.gw2PatchSeenMtime = cfg.gw2PatchSeenMtime - 120000;
    version = '2.0.0';
    desktop = [];
    const r1 = await patch.pruefeAufUpdate(o);
    assert.strictEqual(r1.ok, true);
    assert.strictEqual(r1.neu, true);
    assert.strictEqual(backups, 1, 'genau eine Sicherung');
    assert.strictEqual(desktop.length, 1);
    assert.match(desktop[0][0], /GW2 wurde aktualisiert/);
    assert.strictEqual(cfg.gw2PatchOpen.backupName, 'auto-patch.zip');
    const st = patch.status(cfg);
    assert.strictEqual(st.offen, true);
    assert.strictEqual(st.version, '2.0.0');
    assert.strictEqual(st.backupName, 'auto-patch.zip');
    assert.strictEqual(st.patchNotesUrl, patch.PATCH_NOTES_URL);
    assert.strictEqual(st.addons.arcdps, 'installiert');
    assert.strictEqual(st.addons.blish, 'nicht installiert');
    assert.ok(typeof st.seitMs === 'number');
    assert.ok(st.hinweis);

    // Zweite Pruefung ohne neues Update: keine weitere Sicherung.
    const r2 = await patch.pruefeAufUpdate(o);
    assert.strictEqual(r2.neu, false);
    assert.strictEqual(backups, 1);

    // Quittieren versteckt das Banner.
    assert.deepStrictEqual(patch.quittiere(cfg, speicher), { ok: true });
    assert.strictEqual(patch.status(cfg).offen, false);
    assert.strictEqual(cfg.gw2PatchOpen, null);
    assert.ok(cfg.gw2PatchQuittiert);

    // Neues Update danach: wieder offen.
    version = '2.1.0';
    cfg.gw2PatchSeenMtime = cfg.gw2PatchSeenMtime - 120000;
    const r3 = await patch.pruefeAufUpdate(o);
    assert.strictEqual(r3.neu, true);
    assert.strictEqual(backups, 2);
    assert.strictEqual(patch.status(cfg).offen, true);
    assert.strictEqual(patch.status(cfg).version, '2.1.0');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('neu-b4-patch: Sicherungsfehler blockiert nicht und wird als Hinweis gemeldet', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2b4patchfail-'));
  try {
    const exe = path.join(tmp, 'Gw2-64.exe');
    fs.writeFileSync(exe, 'exe', 'utf8');
    const cfg = { gw2Exe: exe, gw2PatchSeenMtime: Date.now() - 120000, gw2PatchSeenVersion: '' };
    const deps = {
      backup: { erstelleZip: async () => { throw new Error('Platte voll'); } },
      addons: { findeInstalliert: () => ({ treffer: {} }) },
      meldeDesktop: () => {},
    };
    const r = await patch.pruefeAufUpdate({ loadConfig: () => cfg, saveConfig: () => {}, deps, jetzt: 1234 });
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.neu, true);
    assert.strictEqual(r.backupName, '');
    assert.match(r.status.hinweis, /Sicherung fehlgeschlagen/);
    assert.strictEqual(r.status.offen, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('neu-b4-patch: Verdrahtung in main, start, IPC und Preload', () => {
  const main = lies('electron', 'main.js');
  assert.match(main, /gw2patch'\)\.planeStartPruefung/);
  const start = lies('electron', 'launch', 'start.js');
  assert.match(start, /gw2patch'\)\.pruefeAufUpdate/);
  const ipc = lies('electron', 'ipc', 'pfade.js');
  assert.match(ipc, /ipcMain\.handle\('gw2:patchStatus'/);
  assert.match(ipc, /ipcMain\.handle\('gw2:patchQuittieren'/);
  const preload = lies('electron', 'preload.js');
  assert.match(preload, /gw2PatchStatus: \(\) => ipcRenderer\.invoke\('gw2:patchStatus'\)/);
  assert.match(preload, /gw2PatchQuittieren: \(\) => ipcRenderer\.invoke\('gw2:patchQuittieren'\)/);
});
