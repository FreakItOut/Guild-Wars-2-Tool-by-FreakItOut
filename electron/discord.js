// ============================================================
// Discord-Webhook
// ============================================================
// Meldungen des Tools lassen sich zusaetzlich in einen Discord-Kanal
// schicken (Boss-Timer, Preisalarme, Abstuerze). Der Webhook ist eine
// Adresse, die der Nutzer selbst in Discord anlegt.
//
// Wichtig: es werden NUR Adressen von Discord akzeptiert. Sonst
// koennte ein falsch eingetragener Wert (oder eine fremde Config)
// beliebige Server im Namen des Nutzers ansprechen - ein offenes Tor.
const https = require('https');
const { loadConfig, decryptText } = require('./config');
// Zentrales Protokoll fuer Fehler, die frueher still
// verschluckt wurden.
const log = require('./logging');


const ERLAUBT = /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/\d+\/[\w-]+$/i;

function sende(text, override, versuch) {
  const n = Number(versuch) || 0;
  return new Promise((resolve) => {
    let cfg = {};
    try { cfg = loadConfig(); } catch (e) { cfg = {}; }
    let url = String(override || cfg.discordWebhook || '').trim();
    if (!url && cfg.discordWebhookEnc) {
      try { url = String(decryptText(cfg.discordWebhookEnc) || '').trim(); } catch (e) { url = ''; }
    }
    if (!url) return resolve({ ok: false, grund: 'kein-webhook' });
    if (!ERLAUBT.test(url)) return resolve({ ok: false, grund: 'ungueltig' });
    const inhalt = String(text || '').slice(0, 1800);
    if (!inhalt) return resolve({ ok: false, grund: 'leer' });
    let erledigt = false;
    const fertig = (wert) => { if (!erledigt) { erledigt = true; resolve(wert); } };
    const daten = JSON.stringify({
      content: inhalt,
      username: 'Guild Wars 2 Tool by FreakItOut',
      // Wichtig: keine @everyone/@here aus Meldungen ausloesen.
      allowed_mentions: { parse: [] },
    });
    let req = null;
    try {
      req = https.request(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(daten),
          'User-Agent': 'Guild-Wars-2-Tool-by-FreakItOut',
        },
        timeout: 10000,
      }, (res) => {
        const teile = [];
        res.on('data', c => teile.push(c));
        res.on('end', () => {
          const ok = res.statusCode >= 200 && res.statusCode < 300;
          if (ok) { fertig({ ok: true }); return; }
          // Wichtig: Discord drosselt Webhooks (HTTP 429, retry_after in
          // Sekunden). Vorher galt das als Fehler und die Meldung war
          // verloren - bei mehreren Weltbossen kurz hintereinander.
          if (res.statusCode === 429 && n < 1) {
            let warte = 1;
            try {
              const j = JSON.parse(Buffer.concat(teile).toString('utf8'));
              warte = Number(j.retry_after) || 1;
            } catch (e) { /* dann die Standardsekunde */ }
            warte = Math.min(10, Math.max(1, warte));
            erledigt = true;
            setTimeout(() => { sende(text, override, n + 1).then(resolve); }, warte * 1000);
            return;
          }
          fertig({ ok: false, grund: 'HTTP ' + res.statusCode });
        });
      });
    } catch (e) {
      fertig({ ok: false, grund: e.message });
      return;
    }
    req.on('error', e => fertig({ ok: false, grund: e.message }));
    req.on('timeout', () => { try { req.destroy(); }  catch (e) { log.trotz(e, 'discord.senden'); } fertig({ ok: false, grund: 'Zeitueberschreitung' }); });
    req.write(daten);
    req.end();
  });
}

// Nur senden, wenn der Nutzer es eingeschaltet hat.
function sendeWennAktiv(text) {
  try {
    if (require('./vault').istGesperrt()) {
      log.logHinweis('discord', 'Discord-Meldung unterdrueckt (gesperrt)');
      return Promise.resolve({ ok: false, grund: 'gesperrt' });
    }
    const cfg = loadConfig();
    if (!cfg || !cfg.discordNotify) return Promise.resolve({ ok: false, grund: 'aus' });
  } catch (e) {
    return Promise.resolve({ ok: false, grund: 'aus' });
  }
  return sende(text);
}

module.exports = { sende, sendeWennAktiv, ERLAUBT };
