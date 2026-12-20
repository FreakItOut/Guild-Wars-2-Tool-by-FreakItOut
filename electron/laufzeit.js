// ============================================================
// Laufzeitprofil fuer die Diagnose
// ============================================================
// Sammelt Startzeit-Messpunkte und die letzten Renderer-Abstuerze
// (Ringpuffer). Der reine Reduktions-Helfer fuer app.getAppMetrics()
// entfernt alle Benutzerpfade und behaelt nur Typ, PID, CPU und
// Speicher - so landet nichts Persoenliches im Diagnose-ZIP.
const START = Date.now();
const MAX_ABSTUERZE = 20;

const _marken = { modulstart: 0 };
const _abstuerze = [];

function markiere(name, jetztMs) {
  const key = String(name || '').trim();
  if (!key) return null;
  if (Object.prototype.hasOwnProperty.call(_marken, key)) return _marken[key];
  const jetzt = Number.isFinite(Number(jetztMs)) ? Number(jetztMs) : Date.now();
  _marken[key] = Math.max(0, Math.round(jetzt - START));
  return _marken[key];
}

function startMarken() {
  return { ..._marken };
}

function merkeAbsturz(daten) {
  const d = daten && typeof daten === 'object' ? daten : {};
  let exitCode = null;
  if (d.exitCode !== undefined && d.exitCode !== null && Number.isFinite(Number(d.exitCode))) {
    exitCode = Number(d.exitCode);
  }
  const eintrag = {
    zeit: new Date().toISOString(),
    reason: String(d.reason || 'unbekannt'),
    exitCode,
    quelle: d.quelle === 'webview' ? 'webview' : 'host',
  };
  _abstuerze.push(eintrag);
  while (_abstuerze.length > MAX_ABSTUERZE) _abstuerze.shift();
  return eintrag;
}

function abstuerze() {
  return _abstuerze.map(x => ({ ...x }));
}

// app.getAppMetrics() auf die harmlosen Felder reduzieren.
function reduziereProzesse(metriken) {
  const liste = Array.isArray(metriken) ? metriken : [];
  return liste.map(m => {
    const quelle = m && typeof m === 'object' ? m : {};
    const cpu = quelle.cpu && typeof quelle.cpu === 'object' ? quelle.cpu : {};
    const mem = quelle.memory && typeof quelle.memory === 'object' ? quelle.memory : {};
    const cpuRoh = cpu.percentCPUUsage !== undefined ? cpu.percentCPUUsage : quelle.cpuProzent;
    const memRoh = mem.workingSetSize !== undefined ? mem.workingSetSize : quelle.speicherKb;
    const cpuProzent = Number(cpuRoh);
    const speicherKb = Number(memRoh);
    return {
      type: String(quelle.type || ''),
      pid: Number(quelle.pid) || 0,
      cpuProzent: Number.isFinite(cpuProzent) ? cpuProzent : 0,
      speicherKb: Number.isFinite(speicherKb) ? speicherKb : 0,
    };
  });
}

function baueBericht(opts) {
  const o = opts || {};
  return {
    erstellt: new Date().toISOString(),
    start: startMarken(),
    prozesse: reduziereProzesse(o.metriken || o.prozesse || []),
    abstuerze: abstuerze(),
  };
}

// Nur fuer Tests: Zustand frisch beginnen.
function zuruecksetzen() {
  for (const k of Object.keys(_marken)) delete _marken[k];
  _marken.modulstart = 0;
  _abstuerze.length = 0;
}

module.exports = {
  markiere,
  startMarken,
  merkeAbsturz,
  abstuerze,
  reduziereProzesse,
  baueBericht,
  zuruecksetzen,
  MAX_ABSTUERZE,
};
