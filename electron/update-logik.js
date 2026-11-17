// ============================================================
// Reine Logik der Update-Pruefung
// ============================================================
// Dieses Modul kennt kein Electron. Dadurch laesst es sich ohne
// laufende App testen (tools/test-update-logik.js).
//
// In electron/update.js stehen die Netzwerk- und Dateizugriffe; hier
// nur die Regeln: Welche Version ist neuer, welches Asset passt?

// Zwei Versionen vergleichen: -1, 0 oder 1.
//
// Wichtig: nur die Zahlen zaehlen. "v1.2.3" und "1.2.3-beta" sind
// dieselbe Version; ein vorangestelltes "v" ist kein Unterschied.
function vergleicheVersionen(a, b) {
  const teile = (v) => String(v || '')
    .trim()
    .replace(/^v/i, '')
    .split('-')[0]
    .split('.')
    .map(n => parseInt(n, 10) || 0);
  const x = teile(a);
  const y = teile(b);
  const len = Math.max(x.length, y.length);
  for (let i = 0; i < len; i++) {
    const dx = x[i] || 0;
    const dy = y[i] || 0;
    if (dx > dy) return 1;
    if (dx < dy) return -1;
  }
  return 0;
}

// Aus den Assets das passende Bild waehlen.
//
// Reihenfolge: Installer (Setup) vor portabler EXE vor ZIP.
function waehleAsset(assets) {
  const liste = Array.isArray(assets) ? assets : [];
  const name = (a) => String((a && a.name) || '');
  const setup = liste.find(a => /setup.*\.exe$/i.test(name(a)));
  const portabel = liste.find(a => /\.exe$/i.test(name(a)) && !/setup|uninstall/i.test(name(a)));
  const zip = liste.find(a => /\.zip$/i.test(name(a)));
  const sums = liste.find(a => /sha256|sums/i.test(name(a)));
  return { setup, portabel, zip, sums };
}

// Welches Asset passt zu DIESER Installation?
//
// Wichtig: Eine portable Installation darf nicht den Installer
// herunterladen - sie kann ihn zwar starten, wuerde damit aber eine
// zweite Installation anlegen. Umgekehrt soll eine installierte
// Version den Installer bekommen, damit die Verknuepfungen stimmen.
function waehleFuerInstallation(assets, portabel) {
  const a = waehleAsset(assets);
  if (portabel) return { asset: a.portabel || a.setup || a.zip, art: a.portabel ? 'portable' : (a.setup ? 'setup' : (a.zip ? 'zip' : '')) };
  return { asset: a.setup || a.portabel || a.zip, art: a.setup ? 'setup' : (a.portabel ? 'portable' : (a.zip ? 'zip' : '')) };
}

// Eine SHA256SUMS-Zeile finden: "<hash>  <dateiname>".
function summeFuer(text, dateiname) {
  const ziel = String(dateiname || '').trim();
  if (!ziel) return '';
  for (const zeile of String(text || '').split(/\r?\n/)) {
    const m = zeile.trim().match(/^([a-f0-9]{64})\s+\*?(.+)$/i);
    if (m && m[2].trim() === ziel) return m[1].toLowerCase();
  }
  return '';
}

module.exports = { vergleicheVersionen, waehleAsset, waehleFuerInstallation, summeFuer };
