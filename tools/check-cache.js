// Reproduziert den Migrations-Fehler direkt in der App.
const fs = require('fs');
const os = require('os');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cfgumst-'));
process.env.PORTABLE_EXECUTABLE_DIR = tmp;

const inhalt = { gw2Exe: 'x', useLoginClick: false, accounts: [] };
fs.writeFileSync(path.join(tmp, 'config.json'), JSON.stringify(inhalt), 'utf8');

const p = require.resolve(path.join(wurzel, 'electron', 'config.js'));
delete require.cache[p];
const cfg = require(p);

// Die geladene Config ansehen.
const roh = JSON.parse(fs.readFileSync(path.join(tmp, 'config.json'), 'utf8'));
console.log('ROH:', JSON.stringify(roh));
console.log('roh.useAutologin:', roh.useAutologin);
console.log('roh.useLoginClick:', roh.useLoginClick);

const gelesen = cfg.loadConfig();
console.log('useAutologin:', gelesen.useAutologin, '(erwartet: true)');

// Ist die Sicherung da? (sonst wird sie statt der Datei gelesen)
console.log('Sicherung vorhanden:', fs.existsSync(path.join(tmp, 'config.json.bak')));

try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
