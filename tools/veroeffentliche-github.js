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
const anzeigename = String((pkg.build && pkg.build.productName) || 'Guild Wars 2 Tool by FreakItOut');
// Das Repository steht in package.json - so gibt es nur eine Quelle.
const repo = String((pkg.repository && pkg.repository.url) || '')
  .replace(/^https:\/\/github\.com\//i, '')
  .replace(/\.git$/i, '');
const repoUrl = 'https://github.com/' + repo;
const dist = path.join(wurzel, 'dist');
const zielOrdner = path.join(wurzel, 'publish', 'v' + version);
const hochladen = process.argv.includes('--hochladen');
const trocken = process.argv.includes('--trocken');

function fehler(text) {
  console.error('FEHLER: ' + text);
  process.exit(1);
}

// GitHub ersetzt beim Asset-Upload Leerzeichen durch Punkte. Im
// publish-Ordner und in SHA256SUMS.txt muss deshalb derselbe Name
// stehen, den die Release-Seite spaeter zeigt - sonst findet
// electron/update-logik.js summeFuer() keinen Eintrag und die
// Pruefsummenpruefung wird still uebersprungen.
function githubName(name) {
  return String(name || '').replace(/ /g, '.');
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
    if (/\.(exe|zip|blockmap)$/i.test(name) && !/builder-(debug|effective-config)/i.test(name)) {
      out.push({ name, releaseName: githubName(name), voll, groesse: st.size });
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

// Nur die Artefakte der aktuellen Version hochladen.
//
// Wichtig: In dist/ liegen oft noch Reste der vorherigen Version. Ohne
// diese Pruefung landete ein 1.1.2-Installer unter dem Tag v1.2.0.
function pruefeArtefaktVersion(artefakte) {
  const falsch = artefakte
    .filter(a => /\.(exe|zip|blockmap)$/i.test(a.name))
    .filter(a => !a.name.includes(version));
  if (falsch.length) {
    console.warn('WARNUNG: Artefakte einer anderen Version werden uebersprungen: '
      + falsch.map(a => a.name).join(', '));
  }
  const passend = artefakte.filter(a => falsch.indexOf(a) < 0);
  const yml = passend.find(a => /^latest\.yml$/i.test(a.name));
  if (yml) {
    const text = fs.readFileSync(yml.voll, 'utf8');
    const m = text.match(/^\s*version:\s*([^\s]+)/m);
    if (m && m[1].trim() !== version) {
      fehler('latest.yml nennt Version ' + m[1].trim() + ', package.json sagt ' + version);
    }
  }
  return passend;
}

// Den Abschnitt der aktuellen Version aus dem Changelog holen.
function notesFuerVersion() {
  const changelog = path.join(wurzel, 'CHANGELOG.md');
  if (!fs.existsSync(changelog)) return '';
  const text = fs.readFileSync(changelog, 'utf8');
  const start = text.search(new RegExp('^##\\s+' + version.replace(/\./g, '\\.') + '\\b', 'm'));
  if (start < 0) return text.slice(0, 4000);
  const rest = text.slice(start);
  const naechste = rest.slice(1).search(/^##\s/m);
  return (naechste > 0 ? rest.slice(0, naechste + 1) : rest).trim();
}

async function main() {
  if (!version) fehler('package.json hat keine version.');
  const alle = sammleArtefakte();
  if (!alle.length) fehler('keine Artefakte in dist/ gefunden.');
  const artefakte = pruefeArtefaktVersion(alle);
  if (!artefakte.length) fehler('keine Artefakte fuer Version ' + version + ' in dist/ gefunden.');
  if (trocken) {
    console.log('Trockenlauf - gefunden:');
    for (const a of artefakte) {
      const name = a.releaseName || githubName(a.name);
      const hinweis = name === a.name ? '' : '  (Release-Name)';
      console.log('  ' + name + '  ' + a.groesse + ' Bytes' + hinweis);
    }
    return;
  }

  // Zwei lokale Namen duerfen nicht auf denselben Release-Namen
  // fallen - sonst wuerde eine Datei die andere ueberschreiben.
  const namen = new Set();
  for (const a of artefakte) {
    const name = a.releaseName || githubName(a.name);
    if (namen.has(name)) fehler('zwei Artefakte ergeben denselben Release-Namen: ' + name);
    namen.add(name);
  }

  fs.mkdirSync(zielOrdner, { recursive: true });
  const zeilen = [];
  const dateien = [];
  for (const a of artefakte) {
    // Die lokale dist-Datei bleibt unveraendert; nur die Kopie im
    // publish-Ordner bekommt den Namen, den GitHub speichert.
    const name = a.releaseName || githubName(a.name);
    const ziel = path.join(zielOrdner, name);
    fs.copyFileSync(a.voll, ziel);
    const summe = await sha256(ziel);
    zeilen.push(summe + '  ' + name);
    dateien.push(ziel);
    console.log('  ' + name + '  ' + summe.slice(0, 16) + ' …');
  }
  const summenDatei = path.join(zielOrdner, 'SHA256SUMS.txt');
  fs.writeFileSync(summenDatei, zeilen.join('\r\n') + '\r\n', 'utf8');
  dateien.push(summenDatei);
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
  // Erst den Arbeitsbaum und den Tag pruefen. Sonst legt gh den Tag
  // am HEAD des Remote-Standardbranches an - und der Release zeigt
  // auf einen aelteren Commit als die gebauten Dateien.
  const schmutz = spawnSync('git', ['status', '--porcelain'], { encoding: 'utf8' });
  if (String(schmutz.stdout || '').trim()) {
    fehler('der Arbeitsbaum ist nicht sauber - bitte zuerst committen.');
  }
  const head = String(spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout || '').trim();
  const tagDa = spawnSync('git', ['rev-parse', '-q', '--verify', 'refs/tags/' + tag], { encoding: 'utf8' });
  if (tagDa.status === 0) {
    const tagCommit = String(spawnSync('git', ['rev-list', '-n', '1', tag], { encoding: 'utf8' }).stdout || '').trim();
    if (tagCommit !== head) fehler('der Tag ' + tag + ' zeigt nicht auf HEAD.');
  } else {
    const t = spawnSync('git', ['tag', '-a', tag, '-m', anzeigename + ' ' + version], { encoding: 'utf8' });
    if (t.status !== 0) fehler('git tag ist fehlgeschlagen: ' + String(t.stderr || ''));
  }
  const p = spawnSync('git', ['push', 'origin', tag], { encoding: 'utf8' });
  if (p.status !== 0) fehler('git push ' + tag + ' ist fehlgeschlagen: ' + String(p.stderr || ''));

  const vorhanden = spawnSync('gh', ['release', 'view', tag], { encoding: 'utf8' });
  // Release-Notes nur fuer die aktuelle Version - nicht das ganze
  // Changelog. Die Datei liegt neben den Artefakten, wird aber nicht
  // mit hochgeladen ("dateien" enthaelt nur Artefakte und Summen).
  const notesDatei = path.join(zielOrdner, 'RELEASE_NOTES.md');
  fs.writeFileSync(notesDatei, notesFuerVersion() + '\n', 'utf8');
  const gemeinsam = ['--repo', repo];
  if (vorhanden.status === 0) {
    console.log('\nRelease ' + tag + ' gibt es schon - Dateien werden ergaenzt.');
    const r = spawnSync('gh', ['release', 'upload', tag, ...dateien, '--clobber', ...gemeinsam], { stdio: 'inherit' });
    if (r.status !== 0) fehler('gh release upload ist fehlgeschlagen.');
    const n = spawnSync('gh', ['release', 'edit', tag, '--notes-file', notesDatei, ...gemeinsam], { stdio: 'inherit' });
    if (n.status !== 0) fehler('gh release edit ist fehlgeschlagen.');
  } else {
    console.log('\nRelease ' + tag + ' wird angelegt.');
    const r = spawnSync('gh', [
      'release', 'create', tag, ...dateien,
      '--title', anzeigename + ' ' + version,
      '--notes-file', notesDatei,
      ...gemeinsam,
    ], { stdio: 'inherit' });
    if (r.status !== 0) fehler('gh release create ist fehlgeschlagen.');
  }
  console.log('\nFertig: ' + repoUrl + '/releases/tag/' + tag);
}

// Beim direkten Aufruf starten; beim Import aus einem Test (z. B. fuer
// githubName) bleibt das Modul ohne Nebenwirkungen.
if (require.main === module) {
  main().catch(e => fehler(e.message));
}

module.exports = { githubName };
