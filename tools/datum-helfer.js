// ============================================================
// Datums-Helfer fuer Tests
// ============================================================
// Wichtig: Testdaten mit einem FESTEN Datum werden nach ein paar Tagen
// falsch. Genau das ist passiert: pruefe-heatmap.js schrieb den
// 2026-10-20 in die Spielzeit, und als der Tag aus dem 7-Tage-Fenster
// fiel, schlug der Test ohne jede Code-Aenderung fehl.
//
// Deshalb liefert heute() das lokale Datum im Format JJJJ-MM-TT.
function heute(d) {
  const x = d instanceof Date ? d : new Date();
  return x.getFullYear() + '-'
    + String(x.getMonth() + 1).padStart(2, '0') + '-'
    + String(x.getDate()).padStart(2, '0');
}

// Ein Datum vor N Tagen (gleiches Format).
function vorTagen(n, d) {
  const x = d instanceof Date ? new Date(d.getTime()) : new Date();
  x.setDate(x.getDate() - (Number(n) || 0));
  return heute(x);
}

module.exports = { heute, vorTagen };
