// ============================================================
// Runde 2 (1.3.0): Preisalarme (Zeitfenster, Rearm)
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');

function ladeAlerts(domApi) {
  const quelle = lies('js', 'alerts.js');
  const elemente = {};
  let gespeichert = null;
  const sandbox = {
    console,
    document: {
      getElementById: (id) => elemente[id] || null,
      createElement: (tag) => ({ tagName: String(tag).toUpperCase(), children: [], appendChild(k) { this.children.push(k); return k; }, addEventListener() {} }),
    },
    window: { api: domApi || {} },
    t: (k) => ({
      'alerts.history': 'Verlauf: {text}',
      'alerts.historyNone': 'Noch kein Verlauf',
      'alerts.rearmHint': 'Erneut melden, wenn sich der Preis um {percent} % von der Schwelle entfernt hat.',
      'alerts.rearmHintOff': '0 % = sofort wieder melden.',
      'alerts.rearmSaved': 'gespeichert',
    }[k] || k),
    goldAnzeige: (k) => Math.floor(k / 10000) + ' G ' + Math.floor((k % 10000) / 100) + ' S',
    esc: (s) => String(s === undefined || s === null ? '' : s),
    Date, Math, Number, Array, Object, JSON, Promise, String, isNaN,
    setTimeout, clearTimeout,
  };
  vm.createContext(sandbox);
  vm.runInContext(quelle, sandbox, { filename: 'alerts.js' });
  return { sandbox, elemente, gespeichert: () => gespeichert };
}

test('R2 Alarme: Zeitfenster filtert Verlauf (24 h / 7 Tage) und begrenzt auf 1008', () => {
  const { sandbox } = ladeAlerts();
  const filtern = vm.runInContext('alarmVerlaufFiltern', sandbox);
  const spark = vm.runInContext('alarmSparkline', sandbox);
  const text = vm.runInContext('alarmVerlaufText', sandbox);
  const jetzt = 1700000000000;
  const stunde = 3600000;
  const verlauf = [
    { t: jetzt - 8 * 24 * stunde, preis: 100 },
    { t: jetzt - 25 * stunde, preis: 200 },
    { t: jetzt - 2 * stunde, preis: 300 },
    { t: jetzt - 1000, preis: 400 },
  ];
  const nur24 = filtern(verlauf, '24h', jetzt);
  assert.deepStrictEqual(nur24.map(p => p.preis), [300, 400]);
  const sieben = filtern(verlauf, '7d', jetzt);
  assert.deepStrictEqual(sieben.map(p => p.preis), [200, 300, 400]);
  assert.strictEqual(nur24.length, 2);
  const viele = Array.from({ length: 1100 }, (_, i) => ({ t: jetzt - 100000 + i, preis: 100 + i }));
  assert.strictEqual(filtern(viele, '24h', jetzt).length, 1008);
  // Text: kein Eintrag im Fenster -> "Noch kein Verlauf".
  assert.strictEqual(text([{ t: jetzt - 48 * stunde, preis: 100 }], '24h', jetzt), 'Noch kein Verlauf');
  assert.strictEqual(text([{ t: jetzt - 2 * stunde, preis: 10000 }], '24h', jetzt), 'Verlauf: 1 G 0 S');
  // Sparkline zeichnet nur die Eintraege im Fenster.
  const punkte = (/points="([^"]+)"/.exec(spark([
    { t: jetzt - 48 * stunde, preis: 1 },
    { t: jetzt - 2 * stunde, preis: 10 },
    { t: jetzt - 1000, preis: 20 },
  ], '24h', jetzt)) || ['', ''])[1].trim().split(/\s+/);
  assert.strictEqual(punkte.length, 2);
  assert.strictEqual(spark([{ t: jetzt - 48 * stunde, preis: 1 }], '24h', jetzt), '');
});

test('R2 Alarme: Rearm-Auswahl, Validierung und Speichern', async () => {
  const { sandbox } = ladeAlerts({
    setConfig: async (p) => { sandbox._gespeichert = p; return { ok: true, alertRearmPercent: p.alertRearmPercent }; },
  });
  const norm = vm.runInContext('alarmRearmNormalisieren', sandbox);
  for (const v of [0, 0.5, 1, 2, 5, '0', '0.5', '1', '2', '5']) {
    assert.strictEqual(norm(v), Number(v));
  }
  for (const v of [-1, 3, 10, 'abc', null, undefined, '']) {
    assert.strictEqual(norm(v), 1, 'ungueltig faellt auf 1 % zurueck: ' + v);
  }
  const speichern = vm.runInContext('alarmRearmSpeichern', sandbox);
  await speichern('2');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(sandbox._gespeichert)), { alertRearmPercent: 2 });
  const js = lies('js', 'alerts.js');
  assert.ok(/id="alertRearm"/.test(js) && /data-alert-range="24h"/.test(js) && /data-alert-range="7d"/.test(js));
  assert.ok(/aria-pressed="true"/.test(js), 'Zeitraum-Umschalter ist barrierearm');
  assert.ok(/alertRearmPercent/.test(js), 'Rearm wird in der Config gespeichert');
  assert.ok(/value="0\.5"/.test(js) && /value="1"/.test(js) && /value="5"/.test(js));
  const de = JSON.parse(lies('lang', 'de.json'));
  const en = JSON.parse(lies('lang', 'en.json'));
  assert.strictEqual(de.alerts.historyNone, 'Noch kein Verlauf');
  for (const k of ['rangeLabel', 'range24', 'range7d', 'rearmLabel', 'rearmOff', 'rearm05',
    'rearm1', 'rearm2', 'rearm5', 'rearmHint', 'rearmHintOff', 'rearmSaved']) {
    assert.ok(de.alerts[k] && en.alerts[k], 'alerts.' + k + ' fehlt');
  }
});
