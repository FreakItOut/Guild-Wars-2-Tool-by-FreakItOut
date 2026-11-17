// ============================================================
// Tests fuer die neuen Webseiten
// ============================================================
// Wichtig: Eine Webseite, die nicht mehr erreichbar ist, bringt
// dem Nutzer nichts - er klickt drauf und sieht eine Fehlermeldung.
//
// Deshalb wird jede Seite regelmaessig geprueft. Der Test laeuft
// aber nicht im normalen Testlauf - da wuerde er das Netz belasten
// und bei Offline-Betrieb fehlschlagen.
//
// Aufruf:  node tools/pruefe-webseiten.js
const https = require('https');
const http = require('http');
const path = require('path');
const fs = require('fs');

const wurzel = path.join(__dirname, '..');

// Die Seiten aus dem Programm holen.
//
// Wichtig: Nicht hart aufschreiben - sonst weiss der Test nichts
// von den Aenderungen im Programm.
function alleSeiten() {
  const quelle = fs.readFileSync(path.join(wurzel, 'js', 'browsers.js'), 'utf8');
  const treffer = [...quelle.matchAll(/url:\s*'([^']+)'/g)].map(m => m[1]);
  // Und die eigenen Seiten aus der Standard-Konfiguration.
  const cfg = fs.readFileSync(path.join(wurzel, 'electron', 'config', 'pfade.js'), 'utf8');
  const eigen = [...cfg.matchAll(/url:\s*'([^']+)'/g)].map(m => m[1]);
  return [...new Set([...treffer, ...eigen])];
}

function pruefe(url) {
  return new Promise((fertig) => {
    let fertigGesetzt = false;
    const fertigMit = (status) => {
      if (fertigGesetzt) return;
      fertigGesetzt = true;
      fertig(status);
    };
    try {
      const u = new URL(url);
      const client = u.protocol === 'http:' ? http : https;
      const anfrage = client.get(url, {
        timeout: 12000,
        headers: {
          // Wichtig: Manche Seiten antworten nur auf einen Browser.
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'text/html,application/xhtml+xml',
        },
        rejectUnauthorized: false,
      }, (antwort) => {
        anfrage.destroy();
        fertigMit(antwort.statusCode);
      });
      anfrage.on('error', (e) => fertigMit('FEHLER: ' + e.message));
      anfrage.on('timeout', () => { anfrage.destroy(); fertigMit('TIMEOUT'); });
    } catch (e) {
      fertigMit('FEHLER: ' + e.message);
    }
  });
}

(async () => {
  const seiten = alleSeiten();
  console.log('Pruefe ' + seiten.length + ' Webseiten...\n');
  let tot = 0;
  let warnung = 0;
  for (const url of seiten) {
    let status = await pruefe(url);
    // Einmal wiederholen: kurze Aussetzer und Rate-Limits sollen den
    // Testlauf nicht rot machen. Ein echter 404 bleibt rot.
    if (typeof status !== 'number') {
      await new Promise(r => setTimeout(r, 1200));
      status = await pruefe(url);
    }
    const hart = status === 404 || status === 410;
    const ok = typeof status === 'number' && status < 400;
    if (!ok && hart) tot++;
    else if (!ok) warnung++;
    console.log(
      (ok ? '  OK   ' : (hart ? '  TOT  ' : '  WARN '))
      + String(status).padEnd(10) + url
    );
  }
  console.log('\n' + (tot ? tot + ' Seiten antworten nicht.'
    : (warnung ? 'Alle Seiten erreichbar (mit ' + warnung + ' Warnungen).' : 'Alle Seiten antworten.')));
  process.exit(tot ? 1 : 0);
})();
