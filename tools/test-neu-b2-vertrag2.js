// ============================================================
// Ausbau 1.3 Runde 2: Config-Felder, IPC/Preload, Sperrzustand
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const lies = (...teile) => fs.readFileSync(path.join(__dirname, '..', ...teile), 'utf8');
const config = require('../electron/config.js');
const voll = require('../electron/volltransfer.js');
const tray = require('../electron/tray.js');

test('neu-b2-vertrag: neue Defaults und Normalisierung', () => {
  const d = config.DEFAULT_CONFIG;
  assert.strictEqual(d.configVersion, 4);
  assert.strictEqual(d.updateAutoDownload, false);
  assert.strictEqual(d.crashRestart, false);
  assert.strictEqual(d.backupMaxAgeDays, 0);
  assert.strictEqual(d.backupMaxTotalMb, 0);
  assert.strictEqual(d.backupWarnDays, 14);
  assert.strictEqual(d.alertRearmPercent, 1);
  assert.strictEqual(d.vault, null);

  const n = voll.normalisiereConfig({
    updateAutoDownload: true, crashRestart: true,
    backupMaxAgeDays: 30, backupMaxTotalMb: 500, backupWarnDays: 7,
    alertRearmPercent: 2,
    vault: { salt: 'aa', iv: 'bb', tag: 'cc', daten: 'dd' },
    eventLeads: ['kaputt'], miniBounds: null,
  });
  assert.strictEqual(n.updateAutoDownload, true);
  assert.strictEqual(n.crashRestart, true);
  assert.strictEqual(n.backupMaxAgeDays, 30);
  assert.strictEqual(n.backupMaxTotalMb, 500);
  assert.strictEqual(n.backupWarnDays, 7);
  assert.strictEqual(n.alertRearmPercent, 2);
  assert.deepStrictEqual(n.vault, { salt: 'aa', iv: 'bb', tag: 'cc', daten: 'dd' });
  assert.deepStrictEqual(voll.normalisiereConfig({ vault: 'kaputt' }).vault, null);
  assert.deepStrictEqual(voll.normalisiereConfig({ vault: ['x'] }).vault, null);
});

test('neu-b2-vertrag: IPC/Preload-Namen der Runde 2', () => {
  const preload = lies('electron', 'preload.js');
  const erwartet = [
    ['lockSperren', 'lock:sperren'],
    ['backupStatus', 'backup:status'],
    ['backupExportListe', 'backup:exportListe'],
  ];
  for (const [name, kanal] of erwartet) {
    assert.ok(preload.includes(name + ':'), 'preload kennt ' + name);
    assert.ok(preload.includes("ipcRenderer.invoke('" + kanal + "'"), 'preload ruft ' + kanal);
  }
  assert.match(preload, /onEventZeige: \(cb\) => ipcRenderer\.on\('ev:zeige'/);
  const alle = [];
  for (const ordner of [path.join(__dirname, '..', 'electron', 'ipc'), path.join(__dirname, '..', 'electron')]) {
    for (const name of fs.readdirSync(ordner)) {
      if (!name.endsWith('.js')) continue;
      const datei = path.join(ordner, name);
      if (datei === path.join(__dirname, '..', 'electron', 'ipc')) continue;
      const c = fs.readFileSync(datei, 'utf8');
      for (const m of c.matchAll(/ipcMain\.handle\('([^']+)'/g)) alle.push(m[1]);
    }
  }
  for (const [, kanal] of erwartet) assert.ok(alle.includes(kanal), 'Handler fehlt: ' + kanal);
  const system = lies('electron', 'ipc', 'system.js');
  assert.match(system, /entsperrt: !vault\.istGesperrt\(\)/);
  assert.match(system, /ipcMain\.handle\('lock:sperren'/);
  assert.match(system, /fehler: 'gesperrt'/);
});

test('neu-b2-vertrag: Sperrzustand wirkt auf Tray, Benachrichtigungen, Hotkeys, CLI, Start', () => {
  const t = lies('electron', 'tray.js');
  assert.match(t, /tray\.tooltipLocked/);
  assert.match(t, /u2013 gesperrt/);
  assert.match(t, /if \(istGesperrt\(\)\) \{/);
  assert.match(t, /tray\.tooltipLocked/);
  assert.match(t, /if \(istGesperrt\(\)\) return \[\];/);
  const ms = lies('electron', 'main', 'meldungen.js');
  assert.match(ms, /if \(vault\.istGesperrt\(\)\)/);
  assert.match(ms, /Absturzmeldung unterdrueckt/);
  assert.match(ms, /Kontomeldung unterdrueckt/);
  const sys = lies('electron', 'system.js');
  assert.match(sys, /Hotkey ignoriert: gesperrt/);
  assert.match(sys, /Start per Argument ignoriert: gesperrt/);
  assert.match(sys, /grund: 'gesperrt'/);
  const start = lies('electron', 'launch', 'start.js');
  assert.match(start, /if \(require\('\.\.\/vault'\)\.istGesperrt\(\)\) throw new Error\('gesperrt'\)/);
  const fenster = lies('electron', 'main', 'fenster.js');
  assert.match(fenster, /Tray-Aktion ignoriert: gesperrt/);
  const discord = lies('electron', 'discord.js');
  assert.match(discord, /istGesperrt\(\)/);
});

test('neu-b2-vertrag: Tray-Tooltip gesperrt mit Fallback und Text', () => {
  const fallback = tray.tooltipText([{ name: 'Alpha', running: true }], (k) => k, true);
  assert.strictEqual(fallback, 'Guild Wars 2 Tool by FreakItOut \u2013 gesperrt');
  const uebersetzt = tray.tooltipText([], () => 'Gesperrt!', true);
  assert.strictEqual(uebersetzt, 'Gesperrt!');
  const normal = tray.tooltipText([{ name: 'Alpha', running: true }], (k) => k, false);
  assert.ok(normal.includes('Alpha'));
});

test('neu-b2-vertrag: Backup-IPC und Sicherungsliste', () => {
  const konten = lies('electron', 'ipc', 'konten.js');
  assert.match(konten, /ipcMain\.handle\('backup:status'/);
  assert.match(konten, /ipcMain\.handle\('backup:exportListe'/);
  assert.match(konten, /gw2-tool-sicherungen\.json/);
  assert.match(konten, /backup\.exportDaten\(\)/);
  assert.match(konten, /abgebrochen: true/);
  const backup = lies('electron', 'backup.js');
  assert.match(backup, /planeStartPruefung/);
  assert.match(backup, /20000/);
  assert.match(backup, /erstelleZip\(false, true\)/);
  assert.match(backup, /MAX_AUTOSICHERUNGEN = 5/);
  const main = lies('electron', 'main.js');
  assert.match(main, /backup\.planeStartPruefung\(\)/);
});
