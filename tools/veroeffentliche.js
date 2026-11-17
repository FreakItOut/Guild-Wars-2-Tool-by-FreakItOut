// ============================================================
// Veroeffentlichung: dist -> release
// ============================================================
// electron-builder schreibt nach dist/. Ausgeliefert wird aber der
// feste Ordner release/ - dort liegen auch die Nutzerdaten
// (config.json, Local - main.dat, theme.json). Dieses Skript kopiert
// nur die portable EXE und schreibt Pruefsumme und Changelog. Es
// loescht nur alte BAU-ARTEFAKTE (EXEs, ZIPs, Pruefsummen) - die
// Nutzerdaten (config.json, Local - *.dat, theme.json, Protokolle)
// bleiben unangetastet.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const wurzel = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(wurzel, 'package.json'), 'utf8'));
const dist = path.join(wurzel, 'dist');
const release = path.join(wurzel, 'release');
const name = pkg.build.productName + ' ' + pkg.version + '.exe';

// Dateiendungen, die Bau-Artefakte sind. Alles andere im
// release-Ordner sind Nutzerdaten und bleiben unberuehrt.
const ARTEFAKT_ENDUNGEN = ['.exe', '.zip', '.blockmap'];
const ARTEFAKT_NAMEN = ['SHA256SUMS.txt', 'CHANGELOG.md'];

// Alte Bau-Artefakte aus dem release-Ordner entfernen.
//
// Wichtig: Es werden NUR Artefakte entfernt, niemals Nutzerdaten.
// Die Liste ist bewusst eng gefasst - alles, was nicht hier
// aufgefuehrt ist, bleibt liegen.
function raeumeAlteArtefakte(ausserDiese) {
  const entfernt = [];
  let eintraege;
  try {
    eintraege = fs.readdirSync(release, { withFileTypes: true });
  } catch (e) {
    return entfernt;
  }
  for (const eintrag of eintraege) {
    if (!eintrag.isFile()) continue;              // Ordner bleiben
    const datei = eintrag.name;
    if (ausserDiese.has(datei)) continue;         // der neue Build
    const endung = path.extname(datei).toLowerCase();
    const istArtefakt = ARTEFAKT_ENDUNGEN.includes(endung)
      || ARTEFAKT_NAMEN.includes(datei);
    if (!istArtefakt) continue;                   // Nutzerdaten!
    try {
      fs.unlinkSync(path.join(release, datei));
      entfernt.push(datei);
    } catch (e) {
      console.warn('Konnte nicht entfernen: ' + datei + ' (' + e.message + ')');
    }
  }
  return entfernt;
}

function sha256(datei) {
  return crypto.createHash('sha256').update(fs.readFileSync(datei)).digest('hex');
}

// Existiert die Datei (und ist sie eine Datei)?
function existiertIn(pfad) {
  try {
    return fs.statSync(pfad).isFile();
  } catch (e) {
    return false;
  }
}

function main() {
  if (!fs.existsSync(dist)) {
    console.error('FEHLER: dist/ fehlt - zuerst "electron-builder --win" ausfuehren.');
    process.exit(1);
  }
  fs.mkdirSync(release, { recursive: true });

  const dateien = fs.readdirSync(dist).filter(n => /\.(exe|zip)$/i.test(n));
  // Auch im win-unpacked-Unterordner suchen (electron-builder legt
  // die portable EXE manchmal dort ab, wenn mehrere Targets aktiv sind).
  const unpacked = path.join(dist, 'win-unpacked');
  if (fs.existsSync(unpacked)) {
    for (const n of fs.readdirSync(unpacked).filter(x => /\.(exe)$/i.test(x))) {
      if (!dateien.includes(n)) dateien.push(n);
    }
  }
  const portable = dateien.find(n => n.toLowerCase() === name.toLowerCase())
    || dateien.find(n => /\.exe$/i.test(n) && !/setup/i.test(n) && n.includes(pkg.version));
  if (!portable) {
    console.error('FEHLER: keine portable EXE fuer Version ' + pkg.version + ' in dist/ gefunden.');
    console.error('Vorhanden: ' + dateien.join(', '));
    process.exit(1);
  }

  // Die portable EXE bekommt den festen Namen im release-Ordner.
  const ziel = path.join(release, name);
  const src = portable.includes('win-unpacked') ? path.join(dist, 'win-unpacked', portable) : path.join(dist, portable);

  // Alte Bau-Artefakte entfernen, damit der release-Ordner nicht
  // ueber die Jahre voller alter Versionen ist. Die Nutzerdaten
  // bleiben unangetastet.
  const behalten = new Set([name, 'SHA256SUMS.txt', 'CHANGELOG.md']);
  const entfernt = raeumeAlteArtefakte(behalten);
  if (entfernt.length > 0) {
    console.log('Alte Artefakte entfernt: ' + entfernt.join(', '));
  }

  fs.copyFileSync(src, ziel);
  console.log('Kopiert: ' + ziel);

  // Pruefsummen fuer alle Artefakte (portable, ZIP, Installer).
  //
  // Wichtig: Jede Datei wird ueber ihren echten Pfad gehasht. Die
  // Datei liegt je nach Build entweder direkt in dist/ oder in
  // dist/win-unpacked/. Vorher wurde der Pfad geraten - dann
  // fehlte die Datei und das Skript brach ab.
  const zeilen = [];
  const gesehen = new Set();
  for (const datei of dateien.slice().sort()) {
    const pfad = existiertIn(path.join(dist, datei))
      ? path.join(dist, datei)
      : path.join(dist, 'win-unpacked', datei);
    if (!existiertIn(pfad) || gesehen.has(pfad)) continue;
    gesehen.add(pfad);
    try {
      zeilen.push(sha256(pfad) + '  ' + datei);
    } catch (e) {
      console.warn('Pruefsumme nicht berechenbar: ' + datei + ' (' + e.message + ')');
    }
  }
  zeilen.push(sha256(ziel) + '  ' + name);
  fs.writeFileSync(path.join(release, 'SHA256SUMS.txt'), zeilen.join('\r\n') + '\r\n', 'utf8');
  console.log('Pruefsummen: ' + path.join(release, 'SHA256SUMS.txt'));

  const changelog = path.join(wurzel, 'CHANGELOG.md');
  if (fs.existsSync(changelog)) {
    fs.copyFileSync(changelog, path.join(release, 'CHANGELOG.md'));
    console.log('Changelog: ' + path.join(release, 'CHANGELOG.md'));
  }
  console.log('Fertig. Nutzerdaten im release-Ordner wurden nicht angefasst.');
}

main();
