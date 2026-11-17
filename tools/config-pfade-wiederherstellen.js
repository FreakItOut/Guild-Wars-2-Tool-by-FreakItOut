// Stellt die pfade.js aus dem gesicherten Original wieder her.
//
// Wichtig: Das Aufteilen schneidet pfade.js aus der Quelle. Wenn
// die Quelle schon die Fassade ist, entsteht Muell. Deshalb wird
// pfade.js hier immer aus dem Original (config.js.bak) geholt.
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const original = path.join(process.env.TEMP || '', 'config.js.bak');
if (!fs.existsSync(original)) {
  console.error('FEHLT: ' + original);
  process.exit(1);
}

const zeilen = fs.readFileSync(original, 'utf8').split(/\r?\n/);
// Die Zeilen 5 bis 141 (1-basiert) sind der Bereich "pfade.js".
//
// Wichtig: Der Block kommt 1:1 aus dem Original. Die Defaults
// (DEFAULT_CONFIG) sind das Herz der App - jede Abweichung
// (ein fehlendes Feld, ein anderer Standardwert) wuerde die
// Konfiguration kaputt machen.
let block = zeilen.slice(4, 141).join('\n');
// Die Requires zeigen jetzt auf den Unterordner.
block = block
  .replace("require('./i18n')", "require('../i18n')")
  .replace("require('./logging')", "require('../logging')")
  .replace("require('./config')", "require('../config')")
  .replace("require('../js/gemeinsam.js')", "require('../../js/gemeinsam.js')");

const kopf = [
  '// ============================================================',
  '// Die Pfade und die Standardwerte',
  '// ============================================================',
  '// Wichtig: Dieses Modul braucht keine gemeinsamen Werte - die',
  '// Funktionen stehen deshalb ausserhalb der Registrierung.',
  '',
  // Wichtig: Das Protokoll wird an einer Stelle gebraucht (beim',
  // Leeren des Caches). Ohne den Import war es "log is not defined".
  "const log = require('../logging');",
  '',
].join('\n');

const ziel = path.join(wurzel, 'electron', 'config');
fs.mkdirSync(ziel, { recursive: true });

// Wichtig: Der Bereich aus dem Original enthaelt keine Exporte
// (die standen weiter unten). Die kommen hier dazu.
const exporte = [
  '',
  '// Das Modul registrieren.',
  '//',
  '// Wichtig: Die Funktionen stehen ausserhalb - dieses Modul',
  '// braucht keine gemeinsamen Werte.',
  'function registriere(g) {',
  '  return { exeDir, preferredDataDir, dataDirPath, configPath };',
  '}',
  '',
  'module.exports = {',
  '  registriere,',
  '  exeDir, preferredDataDir, dataDirPath, configPath,',
  '  DEFAULT_CONFIG,',
  '};',
  '',
].join('\n');

fs.writeFileSync(path.join(ziel, 'pfade.js'), kopf + block + '\n' + exporte, 'utf8');
console.log('pfade.js aus dem Original wiederhergestellt (' + block.split('\n').length + ' Zeilen)');
