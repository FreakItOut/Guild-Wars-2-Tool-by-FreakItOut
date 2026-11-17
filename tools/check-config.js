// Prueft, ob das neue config.js richtig funktioniert.
const path = require('path');
const c = require(path.join(__dirname, '..', 'electron', 'config.js'));
console.log('config.js geladen. Exports:', Object.keys(c).length);
const cfg = c.loadConfig();
console.log('loadConfig() funktioniert:', !!cfg, '| accounts:', (cfg.accounts || []).length);
console.log('configVersion:', cfg.configVersion);
console.log('splitArgs:', c.splitArgs('a "b c" d').join('|'));
console.log('pruefeArgumente:', JSON.stringify(c.pruefeArgumente('-windowed -unbekannt')));
const enc = c.encryptText('geheim');
console.log('encryptText:', enc ? 'ok (' + enc.length + ' Zeichen)' : 'leer (kein safeStorage)');
console.log('DEFAULT_CONFIG:', typeof c.DEFAULT_CONFIG, '| configVersion:', c.DEFAULT_CONFIG.configVersion);
