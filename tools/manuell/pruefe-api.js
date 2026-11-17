// WICHTIG: nur von Hand laufen lassen.
// Prueft die GW2-API mit dem gespeicherten Schluessel.
const { app } = require('electron');
const path = require('path');

const wurzel = path.join(__dirname, '..', '..');
process.env.PORTABLE_EXECUTABLE_DIR = path.join(wurzel, 'release');

const { loadConfig, decryptText } = require(path.join(wurzel, 'electron', 'config.js'));
const gw2api = require(path.join(wurzel, 'electron', 'api.js'));

app.whenReady().then(async () => {
  const cfg = loadConfig();
  const key = cfg.apiKey || (cfg.apiKeyEnc ? decryptText(cfg.apiKeyEnc) : '');
  console.log('API-Schluessel hinterlegt: ' + (key ? 'ja (' + key.length + ' Zeichen)' : 'nein'));
  if (!key) { app.exit(0); return; }
  const r = await gw2api.characters(key);
  console.log('Ergebnis: ' + JSON.stringify(r, null, 2));
  app.exit(r.ok ? 0 : 1);
});
