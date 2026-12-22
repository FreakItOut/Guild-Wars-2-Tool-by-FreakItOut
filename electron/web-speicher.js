// ============================================================
// Speicherverbrauch der Web-Reiter
// ============================================================
// Reine Summen-/Formatierlogik ist von der Electron-Abfrage getrennt
// und ohne Electron testbar. Es werden keine URLs oder Pfade geliefert.
let _cache = { zeit: 0, wert: null };

function runde1(n) {
  const x = Number(n);
  if (!Number.isFinite(x)) return 0;
  return Math.round(x * 10) / 10;
}

// eintraege: [{ id, pid, kb }] (Arbeitsspeicher in Kilobyte)
function summiereSpeicher(eintraege) {
  const liste = (Array.isArray(eintraege) ? eintraege : []).map(e => {
    const kb = Number(e && (e.kb !== undefined ? e.kb : e.workingSetSize));
    const mb = runde1((Number.isFinite(kb) && kb > 0 ? kb : 0) / 1024);
    return {
      id: Number(e && e.id) || 0,
      pid: Number(e && e.pid) || 0,
      mb,
    };
  });
  const gesamt = runde1(liste.reduce((s, e) => s + e.mb, 0));
  return { gesamtMb: gesamt, anzahl: liste.length, reiter: liste };
}

function setzeCacheZurueck() {
  _cache = { zeit: 0, wert: null };
}

async function ermittleWebSpeicher(optionen) {
  const o = optionen || {};
  const jetzt = Date.now();
  const cacheMs = Number.isFinite(Number(o.cacheMs)) ? Math.max(0, Number(o.cacheMs)) : 2000;
  if (!o.keinCache && cacheMs > 0 && _cache.wert && (jetzt - _cache.zeit) < cacheMs) {
    return _cache.wert;
  }
  let wcModul = o.webContents;
  if (!wcModul) {
    try { wcModul = require('electron').webContents; } catch (e) { wcModul = null; }
  }
  let alle = [];
  try {
    if (wcModul && typeof wcModul.getAllWebContents === 'function') {
      alle = wcModul.getAllWebContents() || [];
    }
  } catch (e) { alle = []; }
  const rohe = [];
  for (const wc of alle) {
    try {
      if (!wc) continue;
      const typ = typeof wc.getType === 'function' ? wc.getType() : '';
      if (typ !== 'webview') continue;
      const id = Number(wc.id) || 0;
      let pid = 0;
      try {
        if (typeof wc.getOSProcessId === 'function') pid = Number(wc.getOSProcessId()) || 0;
        else if (typeof wc.getProcessId === 'function') pid = Number(wc.getProcessId()) || 0;
      } catch (e) { pid = 0; }
      let kb = 0;
      try {
        if (typeof wc.getProcessMemoryInfo === 'function') {
          const info = await Promise.resolve(wc.getProcessMemoryInfo());
          if (info && typeof info === 'object') {
            kb = Number(info.workingSetSize);
            if (!Number.isFinite(kb) || kb <= 0) kb = Number(info.privateBytes) || 0;
          }
        }
      } catch (e) { kb = 0; }
      rohe.push({ id, pid, kb: Number.isFinite(kb) && kb > 0 ? kb : 0 });
    } catch (e) { /* einzelnes WebContents ueberspringen */ }
  }
  const ergebnis = summiereSpeicher(rohe);
  if (!o.keinCache) _cache = { zeit: Date.now(), wert: ergebnis };
  return ergebnis;
}

module.exports = { summiereSpeicher, ermittleWebSpeicher, setzeCacheZurueck, runde1 };
