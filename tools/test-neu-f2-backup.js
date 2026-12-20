// ============================================================
// Runde 2 (1.3.0): Sicherungsstatus, Grenzen und Export
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const bl = require('../js/backup-logik.js');

test('R2 Backup: Warnlogik alt/defekt/keine und backupWarnDays 0', () => {
  const jetzt = 1700000000000;
  const tag = 86400000;
  // Heute, keine Warnung.
  let b = bl.backupStatusBewerten({ anzahl: 3, letzteMs: jetzt - 1000, alterTage: 0, defekt: false, defektName: null }, 14, jetzt);
  assert.strictEqual(b.grund, '');
  assert.strictEqual(b.warnung, false);
  // Genau an der Schwelle -> Warnung alt.
  b = bl.backupStatusBewerten({ anzahl: 2, letzteMs: jetzt - 20 * tag, alterTage: 20, defekt: false, defektName: null }, 14, jetzt);
  assert.strictEqual(b.grund, 'alt');
  assert.strictEqual(b.warnung, true);
  assert.strictEqual(b.alterTage, 20);
  // Alter aus letzteMs, wenn alterTage fehlt.
  b = bl.backupStatusBewerten({ anzahl: 1, letzteMs: jetzt - 15 * tag, defekt: false }, 14, jetzt);
  assert.strictEqual(b.grund, 'alt');
  assert.strictEqual(b.alterTage, 15);
  // Warnung aus (0): nie alt.
  b = bl.backupStatusBewerten({ anzahl: 1, letzteMs: jetzt - 999 * tag, alterTage: 999, defekt: false }, 0, jetzt);
  assert.strictEqual(b.grund, '');
  assert.strictEqual(b.warnung, false);
  // Keine Sicherung.
  b = bl.backupStatusBewerten({ anzahl: 0, letzteMs: null, alterTage: null, defekt: false, defektName: null }, 14, jetzt);
  assert.strictEqual(b.grund, 'keine');
  assert.strictEqual(b.warnung, true);
  // Defekt hat Vorrang und nennt den Namen.
  b = bl.backupStatusBewerten({ anzahl: 2, letzteMs: jetzt, alterTage: 0, defekt: true, defektName: 'kaputt.zip' }, 14, jetzt);
  assert.strictEqual(b.grund, 'defekt');
  assert.strictEqual(b.defektName, 'kaputt.zip');
  assert.strictEqual(b.warnung, true);
  // Standard 14 Tage, wenn backupWarnDays fehlt.
  assert.strictEqual(bl.backupWarnTageNormalisieren(undefined), 14);
  assert.strictEqual(bl.backupWarnTageNormalisieren('0'), 0);
  assert.strictEqual(bl.backupStatusBewerten(null, 14, jetzt), null);
});

test('R2 Backup: Einstellungsfelder werden geladen, validiert und gespeichert', () => {
  const sandbox = {
    document: { getElementById: () => null, addEventListener() {} },
    window: {},
    console,
    logError() {},
    appendLog() {},
    t: (k) => k,
  };
  vm.createContext(sandbox);
  vm.runInContext(lies('js', 'settings', 'sicherung.js'), sandbox, { filename: 'sicherung.js' });
  const norm = sandbox.window.backupGrenzenNormalisieren;
  const pruef = sandbox.window.backupGrenzenPruefen;
  assert.deepStrictEqual(JSON.parse(JSON.stringify(norm({}))),
    { backupMaxAgeDays: 0, backupMaxTotalMb: 0, backupWarnDays: 14 });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(norm({
    backupMaxAgeDays: 30, backupMaxTotalMb: 500, backupWarnDays: 0,
  }))), { backupMaxAgeDays: 30, backupMaxTotalMb: 500, backupWarnDays: 0 });
  assert.strictEqual(pruef({ backupMaxAgeDays: 0, backupMaxTotalMb: 0, backupWarnDays: 0 }).ok, true);
  assert.strictEqual(pruef({ backupMaxAgeDays: 30, backupMaxTotalMb: 100, backupWarnDays: 365 }).ok, true);
  assert.strictEqual(pruef({ backupMaxAgeDays: 366, backupMaxTotalMb: 0, backupWarnDays: 14 }).ok, false);
  assert.strictEqual(pruef({ backupMaxAgeDays: 5, backupMaxTotalMb: 50, backupWarnDays: 14 }).ok, false);
  assert.strictEqual(pruef({ backupMaxAgeDays: 5, backupMaxTotalMb: 0, backupWarnDays: 500 }).ok, false);
  assert.strictEqual(pruef({ backupMaxAgeDays: 'x', backupMaxTotalMb: 0, backupWarnDays: 14 }).ok, false);
  const sich = lies('js', 'settings', 'sicherung.js');
  assert.ok(/backupMaxAgeDays/.test(sich) && /backupMaxTotalMb/.test(sich) && /backupWarnDays/.test(sich));
  assert.ok(/typeof window\.api\.backupExportListe !== 'function'/.test(sich));
  assert.ok(/set\.backupExportCanceled/.test(sich) && /set\.backupExportDone/.test(sich));
  const theme = lies('js', 'settings', 'theme.js');
  assert.ok(/backupGrenzenFormularPruefen/.test(theme), 'Speichern prueft die neuen Grenzen');
  assert.ok(/sammleSicherungFelder/.test(theme));
  const html = lies('index.html');
  for (const id of ['setBackupMaxAgeDays', 'setBackupMaxTotalMb', 'setBackupWarnDays',
    'btnBackupExport', 'setBackupExportInfo']) {
    assert.ok(html.includes('id="' + id + '"'), 'Element fehlt: ' + id);
  }
});

test('R2 Backup: Tagesuebersicht zeigt Status still und aktualisiert nach Aktionen', () => {
  const ueb = lies('js', 'uebersicht.js');
  assert.ok(/backupStatusAnzeige/.test(ueb) && /ladeBackupStatus/.test(ueb));
  assert.ok(/typeof window\.api\.backupStatus !== 'function'/.test(ueb), 'fehlende API bleibt still');
  assert.ok(/catch \(e\) \{[\s\S]{0,200}Fehler bleiben still/.test(ueb), 'Fehler bleiben still');
  assert.ok(/ladeBackupStatus\(false\)/.test(ueb), 'kein Dauer-Poll: Start laedt einmal');
  const html = lies('index.html');
  assert.ok(/id="dailyBackupStatus"[^>]*role="status"[^>]*aria-live="polite"/.test(html));
  assert.ok(html.indexOf('js/backup-logik.js') > 0
    && html.indexOf('js/backup-logik.js') < html.indexOf('js/uebersicht.js'),
    'backup-logik wird vor uebersicht geladen');
  assert.ok(/backupStatusNeuLaden\(\)/.test(lies('js', 'settings', 'blish.js')),
    'nach Sicherung anlegen wird der Status neu geladen');
  assert.ok(/backupStatusNeuLaden\(\)/.test(lies('js', 'settings', 'sicherung.js')),
    'nach Wiederherstellen/Import wird der Status neu geladen');
});
