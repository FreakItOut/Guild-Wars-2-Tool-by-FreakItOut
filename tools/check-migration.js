// Testet die Migration mit einer minimalen Kopie des Codes.
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const text = fs.readFileSync(path.join(wurzel, 'electron', 'config', 'laden.js'), 'utf8');

// Die beiden Teile extrahieren und in eine Funktion packen.
const mMIG = text.match(/const MIGRATIONEN = \{([\s\S]*?)\n  \};/);
const mFUNC = text.match(/function migriereConfig\(roh, cfg\) \{([\s\S]*?)\n  \}/);
if (!mMIG || !mFUNC) { console.log('nicht gefunden'); process.exit(1); }

const DEFAULT_CONFIG = { configVersion: 4, useAutologin: false };
const MIGRATIONEN = eval('({' + mMIG[1] + '})');
const migriereConfig = eval('(function migriereConfig(roh, cfg) {' + mFUNC[1] + '\n})');

const roh = { gw2Exe: 'x', useLoginClick: false, accounts: [] };
const cfg = { ...DEFAULT_CONFIG, ...roh, accounts: [] };
console.log('vor der Migration:', cfg.useAutologin);
const ergebnis = migriereConfig(roh, cfg);
console.log('nach der Migration:', ergebnis.useAutologin, '(erwartet: true)');
console.log('configVersion:', ergebnis.configVersion);
console.log('Migration 2 vorhanden:', typeof MIGRATIONEN[2]);
console.log('MIGRATIONEN Schluessel:', Object.keys(MIGRATIONEN).join(', '));
