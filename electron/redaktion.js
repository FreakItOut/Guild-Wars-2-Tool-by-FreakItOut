// ============================================================
// Geheimnisse in Protokollen und Fehlertexten unkenntlich machen
// ============================================================
// Protokolle, Fehlerlog und Diagnoseberichte werden an Dritte
// weitergegeben. Discord-Webhooks, API-Schluessel, Passwoerter und
// Tokens duerfen dort nicht im Klartext stehen.
//
// Reine Textfunktion ohne Electron - testbar (tools/test-neu-b-*.js).
const PLATZHALTER = '[redigiert]';

function redigiere(text) {
  if (text === null || text === undefined) return '';
  let s = String(text);
  if (!s) return s;

  // Discord-Webhook-Adressen (inkl. discordapp.com, ptb/canary, v10).
  s = s.replace(/(?:https?:\/\/)?(?:[a-z0-9-]+\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/[^\s"'<>]+/gi,
    PLATZHALTER);

  // JSON-Zuweisungen: "apiKey":"...", "password":"...", "token":"...".
  s = s.replace(/("(?:password|passwort|secret|token|api[_-]?key|apikey|discordWebhook|discordWebhookEnc|passwordEnc|apiKeyEnc)"\s*:\s*)"(?:[^"\\]|\\.)*"/gi,
    '$1"' + PLATZHALTER + '"');

  // Authorization-Header mit Bearer-Token.
  s = s.replace(/(Authorization\s*:\s*Bearer\s+)[^\s"',;]+/gi, '$1' + PLATZHALTER);
  // Einzelne Bearer-Token.
  s = s.replace(/(\bBearer\s+)[A-Za-z0-9._~+\/=-]{4,}/gi, '$1' + PLATZHALTER);

  // Query-Parameter api_key=..., apikey=... (und bekannte Geheimnisnamen).
  s = s.replace(/([?&](?:api[_-]?key|apikey|access_token|token|secret|password|passwort)=)[^&#\s"']+/gi,
    '$1' + PLATZHALTER);

  // Zuweisungen wie apiKey=..., password: ..., token=...
  s = s.replace(/(\b(?:password|passwort|secret|token|api[_-]?key|apikey|discordWebhook|discordWebhookEnc|passwordEnc|apiKeyEnc)\b\s*[=:]\s*)("[^"]*"|'[^']*'|[^\s&,;"']+)/gi,
    '$1' + PLATZHALTER);

  // Lange Hex-/Base64-artige Werte in Query-Parametern.
  s = s.replace(/([?&][\w.-]+=)(?:[A-Fa-f0-9]{24,}|[A-Za-z0-9+\/_-]{32,}={0,2})(?=[&#\s"']|$)/g,
    '$1' + PLATZHALTER);

  return s;
}

module.exports = { redigiere, PLATZHALTER };
