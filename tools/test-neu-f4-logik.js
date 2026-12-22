// ============================================================
// Runde 4 (1.4.0): reine UI-Logik
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const f4 = require('../js/f4-logik.js');
const ws = require('../js/web-sitzung.js');
const kb = require('../js/keybindings-logik.js');
const tour = require('../js/tour-logik.js');

test('R4 Login-Test: Treffer, unsicher, niedriger Score und Fehler', () => {
  const gut = f4.loginTestBewerten({ ok: true, gefunden: true, score: 0.92, schwelle: 0.8 });
  assert.strictEqual(gut.ok, true);
  assert.strictEqual(gut.treffer, true);
  assert.strictEqual(gut.unsicher, false);
  assert.strictEqual(gut.score, 92);
  assert.strictEqual(gut.schwelle, 80);
  const knapp = f4.loginTestBewerten({ ok: true, gefunden: true, score: 0.7, schwelle: 0.8 });
  assert.strictEqual(knapp.treffer, false);
  assert.strictEqual(knapp.niedrig, true);
  assert.strictEqual(knapp.recalibrate, true);
  const keiner = f4.loginTestBewerten({ ok: true, gefunden: false, score: 0.4, schwelle: 0.8 });
  assert.strictEqual(keiner.unsicher, true);
  const fehler = f4.loginTestBewerten({ ok: false, fehler: 'kein-fenster' });
  assert.strictEqual(fehler.ok, false);
  assert.strictEqual(fehler.fehler, 'kein-fenster');
  const bild = f4.loginTestBewerten({ ok: true, gefunden: true, score: 90, schwelle: 80, bildDatenUrl: 'data:image/png;base64,AA' });
  assert.strictEqual(bild.treffer, true);
  assert.ok(bild.bildDatenUrl.startsWith('data:image/png'));
});

test('R4 Dashboard: Rechte, Charaktere (max 5), Vault und Reset-Countdown', () => {
  assert.deepStrictEqual(f4.dashboardRechteListe({ fehlendeRechte: ['account', 'wallet', ' '] }),
    ['account', 'wallet']);
  assert.deepStrictEqual(f4.dashboardRechteListe(null), []);
  const chars = f4.dashboardCharaktere({
    charaktere: Array.from({ length: 7 }, (_, i) => ({ name: 'C' + i, level: 80, world: 'W' + i })),
  }, 5);
  assert.strictEqual(chars.anzahl, 7);
  assert.strictEqual(chars.sichtbar.length, 5);
  assert.strictEqual(chars.weitere, 2);
  assert.strictEqual(chars.sichtbar[0].name, 'C0');
  assert.strictEqual(f4.vaultErledigt({ fertig: 3, gesamt: 3 }), true);
  assert.strictEqual(f4.vaultErledigt({ fertig: 1, gesamt: 3 }), false);
  assert.strictEqual(f4.vaultErledigt({ beansprucht: true, fertig: 0, gesamt: 3 }), true);
  // Reset: 23:30 UTC -> 30 Minuten, 01:15 -> 22 h 45 min.
  const d1 = Date.UTC(2026, 0, 2, 23, 30, 0);
  assert.deepStrictEqual(f4.tagesResetRest(d1), { ms: 30 * 60000, stunden: 0, minuten: 30 });
  const d2 = Date.UTC(2026, 0, 2, 1, 15, 0);
  assert.strictEqual(f4.tagesResetRest(d2).stunden, 22);
  assert.strictEqual(f4.tagesResetRest(d2).minuten, 45);
});

test('R4 Tracker-Ausnahmen: normalisieren, Duplikate, ungueltige und Limit', () => {
  const r = f4.trackerAllowlistNormalisieren('HTTPS://Example.com/path, example.com, CDN.Example.org:443, bad host!, foo..bar, 127.0.0.1');
  assert.deepStrictEqual(r.gueltig, ['example.com', 'cdn.example.org', '127.0.0.1']);
  assert.ok(r.ungueltig.length >= 1);
  assert.strictEqual(f4.trackerAllowlistText(['Example.COM', 'example.com', 'https://cdn.example.org/x']),
    'example.com, cdn.example.org');
  const viele = Array.from({ length: 130 }, (_, i) => 'h' + i + '.example');
  assert.strictEqual(f4.trackerAllowlistNormalisieren(viele).gueltig.length, 100);
});

test('R4 Zoom je Host und abgestuerzte Reiter (web-sitzung.js)', () => {
  assert.strictEqual(ws.webZoomHost('https://Example.COM:443/a/b?x=1'), 'example.com');
  assert.strictEqual(ws.webZoomHost('keine url'), '');
  let karte = {};
  karte = ws.webZoomSitesSetzen(karte, 'example.com', 1.25);
  karte = ws.webZoomSitesSetzen(karte, 'cdn.example.org', 0.8);
  assert.strictEqual(ws.webZoomFuerHost(karte, 'EXAMPLE.com'), 1.25);
  assert.strictEqual(ws.webZoomFuerHost(karte, 'fehlt.org'), 1);
  // 1:1 entfernt den Eintrag.
  karte = ws.webZoomSitesSetzen(karte, 'cdn.example.org', 1);
  assert.deepStrictEqual(Object.keys(ws.webZoomSitesLesen(ws.webZoomSitesText(karte))), ['example.com']);
  assert.deepStrictEqual(ws.webZoomSitesLesen('{kaputt'), {});
  assert.deepStrictEqual(ws.webZoomSitesLesen('{"a.com":9,"b.com":1.1}'), { 'b.com': 1.1 });
  // Begrenzung auf 100 Eintraege.
  let gross = {};
  for (let i = 0; i < 120; i++) gross = ws.webZoomSitesSetzen(gross, 'h' + i + '.example', 1.1);
  assert.strictEqual(Object.keys(gross).length, 100);
  // Absturzzustand setzen/entfernen.
  let abst = ws.webAbsturzSetzen({}, 'farm', true);
  assert.strictEqual(ws.webAbsturzIst(abst, 'farm'), true);
  assert.strictEqual(ws.webAbsturzIst(ws.webAbsturzSetzen(abst, 'farm', false), 'farm'), false);
  assert.strictEqual(ws.webAbsturzIst(abst, 'trade'), false);
});

test('R4 Speicherbudget: LRU-Auswahl, aktiver Reiter bleibt, 80%-Ziel', () => {
  const reiter = [
    { id: 'a', mb: 100, zuletztMs: 100 },
    { id: 'b', mb: 100, zuletztMs: 300 },
    { id: 'c', mb: 100, zuletztMs: 200 },
    { id: 'd', mb: 100, zuletztMs: 400 },
  ];
  // 400 MB bei Budget 300: aeltester zuerst, bis unter 80% (240) -> a und c (Rest 200).
  assert.deepStrictEqual(f4.webBudgetEntladeListe(reiter, 300, 'b'), ['a', 'c']);
  // Aktiver Reiter wird nie entladen, auch wenn er der aelteste ist.
  assert.deepStrictEqual(f4.webBudgetEntladeListe(reiter, 300, 'a'), ['c', 'b']);
  // Unter Budget oder Budget aus -> nichts.
  assert.deepStrictEqual(f4.webBudgetEntladeListe(reiter, 500, 'b'), []);
  assert.deepStrictEqual(f4.webBudgetEntladeListe(reiter, 0, 'b'), []);
});

test('R4 Backup-Vorschau: injizierbares api, Fehler und Abbruch', async () => {
  let aufruf = null;
  const api = {
    backupVorschau: async (quelle, pw) => {
      aufruf = { quelle, pw };
      return { ok: true, dateien: 12, konten: ['Main'], configAenderungen: ['extraArgs'], verschluesselt: true, typ: 'enc' };
    },
  };
  const r = await f4.backupVorschauAbfragen(api, 'ordner1', 'pw1234');
  assert.deepStrictEqual(aufruf, { quelle: 'ordner1', pw: 'pw1234' });
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.vorschau.konten, ['Main']);
  assert.deepStrictEqual(r.vorschau.configAenderungen, ['extraArgs']);
  assert.strictEqual(r.vorschau.verschluesselt, true);
  const fehler = await f4.backupVorschauAbfragen({ backupVorschau: async () => ({ ok: false, fehler: 'PASSWORT_FALSCH' }) }, 'x', 'y');
  assert.deepStrictEqual({ ok: fehler.ok, fehler: fehler.fehler }, { ok: false, fehler: 'PASSWORT_FALSCH' });
  const abbruch = await f4.backupVorschauAbfragen({ backupVorschau: async () => ({ ok: false, abgebrochen: true }) }, 'x', '');
  assert.strictEqual(abbruch.abgebrochen, true);
  const ohne = await f4.backupVorschauAbfragen({}, 'x', '');
  assert.strictEqual(ohne.ok, false);
  const wirft = await f4.backupVorschauAbfragen({ backupVorschau: async () => { throw new Error('kaputt'); } }, 'x', '');
  assert.strictEqual(wirft.fehler, 'kaputt');
  // .wenc wird ohne Passwort abgefragt (leerer String).
  let pwWenc = null;
  await f4.backupVorschauAbfragen({ backupVorschau: async (_q, pw) => { pwWenc = pw; return { ok: true }; } }, 'x.wenc', '');
  assert.strictEqual(pwWenc, '');
});

test('R4 Normalisierung: uiScale, Speicherbudget, Auto-Login-Zeit', () => {
  assert.strictEqual(f4.uiScaleNormalisieren(110), 110);
  assert.strictEqual(f4.uiScaleNormalisieren(130), 130);
  assert.strictEqual(f4.uiScaleNormalisieren(105), 100);
  assert.strictEqual(f4.uiScaleNormalisieren('90'), 90);
  assert.strictEqual(f4.webMemoryBudgetNormalisieren(''), 0);
  assert.strictEqual(f4.webMemoryBudgetNormalisieren(0), 0);
  assert.strictEqual(f4.webMemoryBudgetNormalisieren(200), 200);
  assert.strictEqual(f4.webMemoryBudgetNormalisieren(4000), 4000);
  assert.ok(Number.isNaN(f4.webMemoryBudgetNormalisieren(150)));
  assert.ok(Number.isNaN(f4.webMemoryBudgetNormalisieren(5000)));
  assert.strictEqual(f4.autoLoginTimeNormalisieren('7:05'), '07:05');
  assert.strictEqual(f4.autoLoginTimeNormalisieren('24:00'), '00:05');
  assert.strictEqual(f4.autoLoginTimeNormalisieren('quatsch'), '00:05');
});

test('R4 Tastenkürzel: Normalisierung, Konflikt, Ändern, Zurücksetzen, Match', () => {
  assert.strictEqual(kb.keybindingNormalisieren('ctrl + shift + k'), 'Strg+Shift+K');
  assert.strictEqual(kb.keybindingNormalisieren('Alt+F5'), 'Alt+F5');
  assert.strictEqual(kb.keybindingNormalisieren('K'), '', 'ohne Modifikator ungueltig');
  assert.strictEqual(kb.keybindingNormalisieren('Strg+'), '');
  assert.strictEqual(kb.keybindingAusEvent({ key: 'k', ctrlKey: true }), 'Strg+K');
  assert.strictEqual(kb.keybindingAusEvent({ key: 'Control', ctrlKey: true }), '');
  assert.strictEqual(kb.keybindingAusEvent({ key: 'K', ctrlKey: true, metaKey: true }), '');
  assert.deepStrictEqual(kb.keybindingsEffektiv({}), kb.KEYBINDING_DEFAULTS);
  assert.strictEqual(kb.keybindingsEffektiv({ palette: 'strg+shift+p' }).palette, 'Strg+Shift+P');
  const aendern = kb.keybindingsAendern({}, 'palette', 'Strg+Shift+P');
  assert.deepStrictEqual(aendern, { palette: 'Strg+Shift+P' });
  assert.strictEqual(kb.keybindingsKonflikt(aendern, 'find', 'Strg+Shift+P'), 'palette');
  assert.strictEqual(kb.keybindingsKonflikt(aendern, 'find', 'Strg+F'), '', 'eigene Kombination erlaubt');
  assert.deepStrictEqual(kb.keybindingsAendern(aendern, 'find', 'Strg+Shift+P'), aendern, 'Konflikt speichert nicht');
  assert.deepStrictEqual(kb.keybindingsAendern(aendern, 'palette', 'Strg+K'), {}, 'Standard nicht speichern');
  assert.deepStrictEqual(kb.keybindingsZuruecksetzen(aendern, 'palette'), {});
  assert.deepStrictEqual(kb.keybindingsZuruecksetzen(aendern), {});
  assert.strictEqual(kb.keybindingPasst(aendern, 'palette', { key: 'P', ctrlKey: true, shiftKey: true }), true);
  assert.strictEqual(kb.keybindingPasst(aendern, 'palette', { key: 'k', ctrlKey: true }), false);
  assert.strictEqual(kb.keybindingPasst({}, 'find', { key: 'f', ctrlKey: true }), true);
});

test('R4 Rundgang: Schritte und Startbedingung', () => {
  assert.strictEqual(tour.TOUR_SCHRITTE.length, 4);
  assert.strictEqual(tour.tourSchrittNormalisieren(99), 3);
  assert.strictEqual(tour.tourSchrittNormalisieren(-3), 0);
  assert.strictEqual(tour.tourSollStarten({ setupDone: true, tourDone: false }, 0, false), true);
  assert.strictEqual(tour.tourSollStarten({ setupDone: true, tourDone: true }, 0, false), false);
  assert.strictEqual(tour.tourSollStarten({ setupDone: false, tourDone: false }, 0, false), false);
  assert.strictEqual(tour.tourSollStarten({ setupDone: true, tourDone: false }, 1, false), false);
  assert.strictEqual(tour.tourSollStarten({ setupDone: true, tourDone: false }, 0, true), false);
});

test('R4 i18n: neue Schluessel in DE/EN inkl. tray.backupNow', () => {
  const { ladeSprache } = require('./sprach-test-helfer');
  const de = ladeSprache('de');
  const en = ladeSprache('en');
  assert.strictEqual(Object.keys(de).length, Object.keys(en).length);
  assert.strictEqual(de['tray.backupNow'], 'Sicherung jetzt');
  assert.strictEqual(en['tray.backupNow'], 'Back up now');
  for (const k of [
    'set.loginTest', 'set.loginTestHint', 'loginTest.loading', 'loginTest.hit',
    'loginTest.uncertain', 'loginTest.recalibrate', 'loginTest.noWindow', 'loginTest.failed',
    'patch.detected', 'patch.notes', 'patch.backup', 'patch.addons',
    'diagAssistent.start', 'diagAssistent.problem', 'diagAssistent.summary',
    'set.backupEncryptAuto', 'set.backupCloudHint', 'set.backupPreviewTitle',
    'set.trackerAllowlist', 'set.webMemoryBudget', 'set.uiScale', 'set.highContrast',
    'set.keybindingsTitle', 'keybinding.palette', 'tour.step1Title', 'tour.step4Text',
    'dash.missingRights', 'dash.characters', 'dash.vaultDone', 'dash.resetIn',
    'addons.updateAction', 'addons.updateConfirm', 'webnav.crashed', 'webnav.restore',
    'set.autoLoginEnabled', 'set.autoLoginHint',
  ]) {
    assert.ok(de[k], 'de fehlt: ' + k);
    assert.ok(en[k], 'en fehlt: ' + k);
  }
  assert.ok(lies('lang', 'de.json').includes('Sicherung jetzt'));
  assert.ok(lies('lang', 'en.json').includes('Back up now'));
});
