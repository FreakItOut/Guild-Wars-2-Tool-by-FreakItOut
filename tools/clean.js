// ============================================================
// Aufraeumen
// ============================================================
// Entfernt temporaere Build-Ordner und den alten Build-Ausgabeordner.
// Wird vor jedem Build ausgefuehrt ("npm run clean"), damit sich
// keine Reste von alten Builds aufbauen.
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const behalten = new Set(['release', 'node_modules']);

let entfernt = 0;
let bytes = 0;

function ordnerGroesse(pfad) {
  let summe = 0;
  try {
    for (const e of fs.readdirSync(pfad, { withFileTypes: true })) {
      const voll = path.join(pfad, e.name);
      if (e.isDirectory()) summe += ordnerGroesse(voll);
      else summe += fs.statSync(voll).size;
    }
  } catch (e) { /* nicht lesbar - ignorieren */ }
  return summe;
}

// Temporaere Build-Ordner (release2, releaseAB, checkBuild, check2, ...)
//
// Wichtig: das Muster muss auch "check2" treffen. Vorher passte es nur
// auf "checkbuild" - der Ordner "check2" (268 MB entpackter Build) blieb
// im Quellbaum liegen.
for (const e of fs.readdirSync(wurzel, { withFileTypes: true })) {
  if (!e.isDirectory()) continue;
  if (behalten.has(e.name)) continue;
  // "dist" ist der Build-Ausgabeordner von electron-builder. Er muss
  // mit weg, sonst liegen dort die Installer der alten Version und
  // werden beim Veroeffentlichen mit hochgeladen.
  if (e.name !== 'dist' && !/^(release|check|checkbuild|build)[a-z0-9_-]*$/i.test(e.name)) continue;
  const voll = path.join(wurzel, e.name);
  const groesse = ordnerGroesse(voll);
  try {
    fs.rmSync(voll, { recursive: true, force: true });
    entfernt++;
    bytes += groesse;
    console.log('  entfernt: ' + e.name + ' (' + (groesse / 1024 / 1024).toFixed(1) + ' MB)');
  } catch (err) {
    console.log('  konnte nicht entfernt werden: ' + e.name + ' - ' + err.message);
  }
}

// Alte EXE-Versionen im release-Ordner (nur die neueste behalten)
const release = path.join(wurzel, 'release');
if (fs.existsSync(release)) {
  const exes = fs.readdirSync(release)
    .filter(f => f.toLowerCase().endsWith('.exe'))
    .map(f => ({ f, t: fs.statSync(path.join(release, f)).mtimeMs }))
    .sort((a, b) => b.t - a.t);
  for (let i = 1; i < exes.length; i++) {
    const p = path.join(release, exes[i].f);
    const groesse = fs.statSync(p).size;
    try {
      fs.unlinkSync(p);
      entfernt++;
      bytes += groesse;
      console.log('  entfernt (alte EXE): ' + exes[i].f);
    } catch (e) { /* ignorieren */ }
  }
}

if (entfernt === 0) {
  console.log('Nichts zu entfernen.');
} else {
  console.log('Aufgeraeumt: ' + entfernt + ' Eintraege, ' + (bytes / 1024 / 1024).toFixed(1) + ' MB');
}