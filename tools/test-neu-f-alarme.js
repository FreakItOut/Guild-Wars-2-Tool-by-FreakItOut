// ============================================================
// Ausbau 1.3: Preisalarme (Stufen, Sparkline, Snooze)
// ============================================================
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');
const de = JSON.parse(lies('lang', 'de.json'));
const en = JSON.parse(lies('lang', 'en.json'));

function ladeAlerts(domApi) {
  const quelle = lies('js', 'alerts.js');
  const elemente = {};
  const sandbox = {
    console,
    document: {
      getElementById: (id) => elemente[id] || null,
      createElement: (tag) => ({ tagName: String(tag).toUpperCase(), children: [], appendChild(k) { this.children.push(k); return k; }, addEventListener() {} }),
    },
    window: { api: domApi || {} },
    t: (k) => ({
      'alerts.history': 'Verlauf: {text}',
      'alerts.historyNone': 'kein Verlauf',
      'alerts.snoozedUntil': 'stumm bis {time}',
      'alerts.current': 'Aktuell',
      'alerts.snooze': '1 h stumm',
      'alerts.snoozeTitle': 'Diesen Alarm eine Stunde stumm schalten',
      'alerts.removeTitle': 'Alarm entfernen',
      'alerts.loading': 'Wird geladen ...',
      'alerts.error': 'Fehler',
      'alerts.empty': 'Leer',
      'alerts.snoozed': 'Alarm stummgeschaltet.',
    }[k] || k),
    goldAnzeige: (k) => Math.floor(k / 10000) + ' G ' + Math.floor((k % 10000) / 100) + ' S',
    esc: (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),
    Date, Math, Number, Array, Object, JSON, Promise, String, isNaN,
    setTimeout, clearTimeout,
  };
  vm.createContext(sandbox);
  vm.runInContext(quelle, sandbox, { filename: 'alerts.js' });
  return { sandbox, elemente };
}

test('Alarme: Sparkline ist Inline-SVG mit aria-hidden und Theme-Farbe', () => {
  const { sandbox } = ladeAlerts();
  const jetzt = Date.now();
  const spark = vm.runInContext('alarmSparkline', sandbox);
  const svg = spark([{ t: jetzt - 3000, preis: 100 }, { t: jetzt - 2000, preis: 250 }, { t: jetzt - 1000, preis: 180 }]);
  assert.ok(/^<svg class="alert-spark"/.test(svg), 'Inline-SVG mit Klasse');
  assert.ok(/aria-hidden="true"/.test(svg), 'fuer Screenreader versteckt');
  assert.ok(/<polyline/.test(svg), 'Linienzug');
  assert.ok(!/😀|📈/.test(svg), 'keine Emojis');
  assert.strictEqual(spark([]), '');
  assert.ok(/<circle/.test(spark([{ t: jetzt - 1000, preis: 100 }])), 'einzelner Punkt wird gezeichnet');
  // Maximal 1008 Punkte im Zeitfenster.
  const viele = Array.from({ length: 1200 }, (_, i) => ({ t: jetzt - 200000 + i, preis: 100 + i }));
  const punkte = (/points="([^"]+)"/.exec(spark(viele)) || ['', ''])[1].trim().split(/\s+/);
  assert.strictEqual(punkte.length, 1008, 'Verlauf wird auf 1008 Punkte begrenzt');
  const text = vm.runInContext('alarmVerlaufText', sandbox)(
    [{ t: jetzt - 2000, preis: 10000 }, { t: jetzt - 1000, preis: 25000 }]);
  assert.strictEqual(text, 'Verlauf: 1 G 0 S – 2 G 50 S');
  const css = lies('styles.css');
  assert.ok(/\.alert-spark\s*\{[^}]*color:\s*var\(--accent\)/.test(css),
    'Sparkline nutzt die Theme-Akzentfarbe');
});

test('Alarme: Stufen werden angezeigt, alte Alarme bleiben lesbar', () => {
  const { sandbox } = ladeAlerts();
  const stufen = vm.runInContext('alarmStufenHtml', sandbox);
  const neu = stufen({
    richtung: 'below', zielText: '10 G 0 S',
    stufen: [
      { ziel: 100000, richtung: 'below', zielText: '10 G 0 S' },
      { ziel: 150000, richtung: 'above', zielText: '15 G 0 S' },
    ],
  });
  assert.ok(neu.includes('≤ 10 G 0 S'), 'erste Stufe');
  assert.ok(neu.includes('≥ 15 G 0 S'), 'zweite Stufe mit eigener Richtung');
  const alt = stufen({ richtung: 'above', zielText: '5 G 0 S' });
  assert.ok(alt.includes('≥ 5 G 0 S'), 'abwaertskompatibler Alarm ohne stufen');
  const ohneText = stufen({ richtung: 'below', stufen: [{ ziel: 20000, richtung: 'below' }] });
  assert.ok(ohneText.includes('≤ 2 G 0 S'), 'Zielpreis wird aus Kupfer formatiert');
});

test('Alarme: Liste mit Stufen, Verlauf, Snooze und stumm bis', async () => {
  const jetzt = Date.now();
  const alarme = [
    {
      id: 42, name: 'Ewigkeit', richtung: 'below', zielText: '100 G 0 S',
      kaufText: '90 G 0 S', verkaufText: '95 G 0 S',
      stufen: [
        { ziel: 1000000, richtung: 'below', zielText: '100 G 0 S' },
        { ziel: 800000, richtung: 'below', zielText: '80 G 0 S' },
      ],
      stummBis: jetzt + 3600000,
      verlauf: [{ t: jetzt - 2000, preis: 900000 }, { t: jetzt - 1000, preis: 950000 }],
    },
    { id: 7, name: 'Alter Alarm', richtung: 'above', zielText: '3 G 0 S', kaufText: '1 G 0 S', verkaufText: '2 G 0 S' },
  ];
  const { sandbox, elemente } = ladeAlerts({
    alertsStand: async () => ({ ok: true, alarme }),
  });
  elemente.alertListe = { innerHTML: '' };
  await vm.runInContext('ladePreisalarme()', sandbox);
  const html = elemente.alertListe.innerHTML;
  assert.ok(html.includes('Ewigkeit') && html.includes('Alter Alarm'));
  assert.ok(html.includes('≤ 100 G 0 S') && html.includes('≤ 80 G 0 S'),
    'alle Stufen werden angezeigt');
  assert.ok(html.includes('≥ 3 G 0 S'), 'alter Alarm ohne stufen bleibt korrekt');
  assert.ok(/class="alert-spark"/.test(html) && html.includes('aria-hidden="true"'));
  assert.ok(html.includes('Verlauf: 90 G 0 S – 95 G 0 S'), 'Textalternative Verlauf');
  assert.ok(/stumm bis \d{2}:\d{2}/.test(html), 'stumm bis HH:MM');
  assert.ok(/data-alert-snooze="42"/.test(html) && html.includes('1 h stumm'));
  assert.ok(/aria-label="Alarm entfernen"/.test(html), 'Loeschen-Knopf hat aria-label');
  assert.ok(/data-alert-remove="7"/.test(html));
});

test('Alarme: Formular mit zweiter Schwelle und Snooze-Aufruf', () => {
  const js = lies('js', 'alerts.js');
  assert.ok(/id="alertZiel2"/.test(js), 'zweite Schwelle im Formular');
  assert.ok(/id="alertRichtung2"/.test(js));
  assert.ok(/data-i18n-placeholder="' \+ K\.zweitePlatzhalter/.test(js));
  const start = js.indexOf('async function alarmHinzufuegen');
  const block = js.slice(start, js.indexOf('function initPreisalarme', start));
  assert.ok(/const stufen = \[\{ ziel: ziel, richtung: richtung \}\]/.test(block));
  assert.ok(/stufen\.push\(\{ ziel: ziel2/.test(block));
  assert.ok(/alertsAdd\(\{ id, ziel, richtung, stufen \}\)/.test(block),
    'alertsAdd bekommt stuf en-Array und erste Stufe');
  assert.ok(/alertsSnooze\(id, 1\)/.test(js), '1 h stumm ruft alertsSnooze(id, 1)');
  assert.ok(/aria-live="polite"/.test(js), 'Statusmeldung ist live');
  for (const k of ['alerts.secondLabel', 'alerts.secondTargetPlaceholder', 'alerts.snooze',
    'alerts.snoozeTitle', 'alerts.snoozed', 'alerts.snoozedUntil', 'alerts.history',
    'alerts.historyNone']) {
    const [a, b] = k.split('.');
    assert.ok(de[a] && de[a][b], 'de fehlt: ' + k);
    assert.ok(en[a] && en[a][b], 'en fehlt: ' + k);
  }
});
