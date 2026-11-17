// ============================================================
// Release bei GitHub veroeffentlichen
// ============================================================
// Bisher hat tools/veroeffentliche.js nur die portable EXE nach
// release/ kopiert. Installer, ZIP, latest.yml und die .blockmap
// blieben in dist/ liegen und wurden von Hand hochgeladen - dabei
// fehlte schnell eine Datei.
//
// Dieses Skript sammelt ALLE Artefakte in publish/<version>/,
// schreibt die Pruefsummen und laedt sie mit "gh" hoch. Der Ordner
// publish/ ist ein reiner Staging-Ordner und wird nicht ins
// Repository aufgenommen.
//
// Aufruf:
//   node tools/veroeffentliche-github.js                  (nur sammeln)
//   node tools/veroeffentliche-github.js --hochladen      (gh release)
//   node tools/veroeffentliche-github.js --trocken        (nichts schreiben)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const wurzel = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(wurzel, 'package.json'), 'utf8'));
const version = String(pkg.version || '').trim();
const dist = path.join(wurzel, 'dist');
const zielOrdner = path.join(wurzel, 'publish', 'v' + version);
const hochladen = process.argv.includes('--hochladen');
const trocken = process.argv.includes('--trocken');

function fehler(text) {
  console.error('FEHLER: ' + text);
  process.exit(1);
}

// Die Artefakte, die zu einem Release gehoeren.
// Bewusst ueber die Endung gesucht: electron-builder aendert die
// Schreibweise je nach Target ("Setup" gross, ZIP klein).
function sammleArtefakte() {
  if (!fs.existsSync(dist)) fehler('dist/ fehlt - zuerst "npm run build" ausfuehren.');
  const out = [];
  for (const name of fs.readdirSync(dist)) {
    const voll = path.join(dist, name);
    let st = null;
    try { st = fs.statSync(voll); } catch (e) { continue; }
    if (!st.isFile()) continue;
    if (/\.(exe|zip|blockmap|yml)$/i.test(name) && !/builder-(debug|effective-config)/i.test(name)) {
      out.push({ name, voll, groesse: st.size });
    }
  }
  // Die portable EXE steckt bei electron-builder je nach Target direkt
  // in dist/. "win-unpacked" enthaelt die ungepackte Programmdatei
  // (246 MB) - die gehoert NICHT ins Release. Falls die portable EXE
  // fehlt, wird nur gewarnt (tools/veroeffentliche.js kennt einen
  // weiteren Suchpfad).
  if (!out.some(a => /\.exe$/i.test(a.name) && !/setup/i.test(a.name))) {
    console.warn('WARNUNG: keine portable EXE in dist/ gefunden.');
  }
  if (!out.some(a => /setup.*\.exe$/i.test(a.name))) {
    console.warn('WARNUNG: kein Setup-Installer gefunden - der In-App-Update nutzt dann die portable EXE.');
  }
  if (!out.some(a => /^latest\.yml$/i.test(a.name))) {
    console.warn('WARNUNG: latest.yml fehlt. electron-builder erzeugt sie nur mit publish-Konfiguration.');
  }
  return out;
}

function sha256(datei) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    const s = fs.createReadStream(datei);
    s.on('error', reject);
    s.on('data', c => h.update(c));
    s.on('end', () => resolve(h.digest('hex')));
  });
}

async function main() {
  if (!version) fehler('package.json hat keine version.');
  const artefakte = sammleArtefakte();
  if (!artefakte.length) fehler('keine Artefakte in dist/ gefunden.');
  if (trocken) {
    console.log('Trockenlauf - gefunden:');
    for (const a of artefakte) console.log('  ' + a.name + '  ' + a.groesse + ' Bytes');
    return;
  }
  fs.mkdirSync(zielOrdner, { recursive: true });
  const zeilen = [];
  for (const a of artefakte) {
    const ziel = path.join(zielOrdner, a.name);
    fs.copyFileSync(a.voll, ziel);
    const summe = await sha256(ziel);
    zeilen.push(summe + '  ' + a.name);
    console.log('  ' + a.name + '  ' + summe.slice(0, 16) + ' …');
  }
  const summenDatei = path.join(zielOrdner, 'SHA256SUMS.txt');
  fs.writeFileSync(summenDatei, zeilen.join('\r\n') + '\r\n', 'utf8');
  console.log('\nGesammelt in ' + zielOrdner);

  if (!hochladen) {
    console.log('\nNicht hochgeladen. Zum Hochladen:');
    console.log('  node tools/veroeffentliche-github.js --hochladen');
    return;
  }

  // "gh" pruefen - ohne Anmeldung waere der Aufruf nur ein Fehler.
  const gh = spawnSync('gh', ['--version'], { encoding: 'utf8' });
  if (gh.status !== 0) {
    fehler('gh (GitHub CLI) ist nicht installiert oder nicht im PATH.');
  }
  const tag = 'v' + version;
  const vorhanden = spawnSync('gh', ['release', 'view', tag], { encoding: 'utf8' });
  const dateien = fs.readdirSync(zielOrdner).map(n => path.join(zielOrdner, n));
  const gemeinsam = ['--repo', 'FreakItOut/GW2-Tool'];
  if (vorhanden.status === 0) {
    console.log('\nRelease ' + tag + ' gibt es schon - Dateien werden ergaenzt.');
    const r = spawnSync('gh', ['release', 'upload', tag, ...dateien, '--clobber', ...gemeinsam], { stdio: 'inherit' });
    if (r.status !== 0) fehler('gh release upload ist fehlgeschlagen.');
  } else {
    console.log('\nRelease ' + tag + ' wird angelegt.');
    const r = spawnSync('gh', [
      'release', 'create', tag, ...dateien,
      '--title', 'FreakItOut\'s GW2 Tool ' + version,
      '--notes-file', path.join(wurzel, 'CHANGELOG.md'),
      ...gemeinsam,
    ], { stdio: 'inherit' });
    if (r.status !== 0) fehler('gh release create ist fehlgeschlagen.');
  }
  console.log('\nFertig: https://github.com/FreakItOut/GW2-Tool/releases/tag/' + tag);
}

main().catch(e => fehler(e.message));
