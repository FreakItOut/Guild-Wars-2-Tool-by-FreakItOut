// ============================================================
// Ausbau 1.3: Config-Felder, IPC/Preload-Verdrahtung, Quelltext
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const config = require('../electron/config.js');

test('neu-b-vertrag: DEFAULT_CONFIG enthaelt alle neuen Felder', () => {
  const d = config.DEFAULT_CONFIG;
  assert.strictEqual(d.configVersion, 4);
  assert.strictEqual(d.autostart, false);
  assert.strictEqual(d.startMinimized, false);
  assert.strictEqual(d.globalHotkeys, true);
  assert.strictEqual(d.updateChannel, 'stable');
  assert.strictEqual(d.skipUpdateVersion, '');
  assert.strictEqual(d.backupScheduleEnabled, false);
  assert.strictEqual(d.backupScheduleDays, 1);
  assert.strictEqual(d.lockEnabled, false);
  assert.strictEqual(d.lockHash, '');
  assert.strictEqual(d.lockTimeoutMinutes, 15);
  assert.strictEqual(d.miniBounds, null);
  assert.deepStrictEqual(d.eventLeads, {});
});

test('neu-b-vertrag: neue IPC-Kanaele sind in Preload und Handlern vorhanden', () => {
  const preload = lies('electron', 'preload.js');
  const erwartet = [
    ['systemRefresh', 'system:refresh'],
    ['updateRollbackInfo', 'update:rollbackInfo'],
    ['updateRollback', 'update:rollback'],
    ['vollExport', 'vollExport:speichern'],
    ['vollImport', 'vollImport:laden'],
    ['alertsSnooze', 'alerts:snooze'],
    ['backupSelftest', 'backup:selftest'],
    ['lockStatus', 'lock:status'],
    ['lockEinrichten', 'lock:einrichten'],
    ['lockAendern', 'lock:aendern'],
    ['lockAus', 'lock:aus'],
    ['lockPruefen', 'lock:pruefen'],
    ['lizenzen', 'app:lizenzen'],
  ];
  for (const [name, kanal] of erwartet) {
    assert.ok(preload.includes(name + ':'), 'preload kennt ' + name);
    assert.ok(preload.includes("ipcRenderer.invoke('" + kanal + "'"), 'preload ruft ' + kanal);
  }
  assert.match(preload, /checkUpdate:\s*\(opts\)\s*=>\s*ipcRenderer\.invoke\('update:check', opts\)/);
  const alle = [];
  for (const ordner of [path.join(wurzel, 'electron', 'ipc'), path.join(wurzel, 'electron')]) {
    for (const name of fs.readdirSync(ordner)) {
      if (!name.endsWith('.js')) continue;
      const datei = path.join(ordner, name);
      if (datei === path.join(wurzel, 'electron', 'ipc')) continue;
      const c = fs.readFileSync(datei, 'utf8');
      for (const m of c.matchAll(/ipcMain\.handle\('([^']+)'/g)) alle.push(m[1]);
    }
  }
  for (const [, kanal] of erwartet) {
    assert.ok(alle.includes(kanal), 'Handler fehlt: ' + kanal);
  }
  for (const k of ['update:check', 'update:download', 'update:install', 'update:cancel', 'update:releases']) {
    assert.ok(alle.includes(k), 'bestehender Update-Kanal fehlt: ' + k + ' (nur direkt in electron/ipc.js)');
  }
});

test('neu-b-vertrag: main.js verdrahtet System, Update-Aufraeumen und Rollback', () => {
  const main = lies('electron', 'main.js');
  assert.match(main, /system\.initialisiere\(/);
  assert.match(main, /system\.starteKontoAusArgumenten\(/);
  assert.match(main, /raeumeAlteUpdateDateienAuf\(\)/);
  assert.match(main, /bestaetigeUpdateStart/);
  assert.match(main, /beimStartFehlgeschlagen\(\)/);
  assert.match(main, /backup\.starteZeitplan\(\)/);
  assert.match(main, /meldeHotkeysAb\(\)/);
});

test('neu-b-vertrag: Tray-Tooltip und Start minimiert', () => {
  const tray = lies('electron', 'tray.js');
  assert.match(tray, /tooltipText/);
  assert.match(tray, /kein Konto laeuft/);
  assert.match(tray, /10 \* 1000/);
  const fenster = lies('electron', 'main', 'fenster.js');
  assert.match(fenster, /minimiertStarten/);
  assert.match(fenster, /show: !minimiert/);
});

test('neu-b-vertrag: Toast-Klick holt das Fenster', () => {
  const meld = lies('electron', 'main', 'meldungen.js');
  assert.match(meld, /meldung\.on\('click'/);
  assert.match(meld, /fensterHolen\(\)/);
  assert.match(meld, /w\.show\(\)/);
  assert.match(meld, /w\.focus\(\)/);
});

test('neu-b-vertrag: Event-Leads nutzen den Event-Schluessel', () => {
  const ev = lies('electron', 'evplan.js');
  assert.match(ev, /cfg\.eventLeads/);
  assert.match(ev, /warnMinFuer\(b\.key\)/);
  assert.match(ev, /hasOwnProperty\.call\(leads, key\)/);
});

test('neu-b-vertrag: Seed eines Containers nutzt scrypt und AES-256-GCM', () => {
  const v = lies('electron', 'volltransfer.js');
  assert.match(v, /scryptSync/);
  assert.match(v, /aes-256-gcm/);
  assert.match(v, /gw2-tool-voll/);
});
