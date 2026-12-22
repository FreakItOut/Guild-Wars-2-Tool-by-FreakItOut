// Vergleicht Packaged-Screenshots mit den eingecheckten Referenzen.
// Standard: erzeugt neue PNGs in Temp, misst RGB-Diff und raeumt auf.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { BILDER, tempEntfernen } = require('./erzeuge-screenshots-Hilfen');
const {
  STANDARD_TOLERANZ,
  bewerteVergleich,
  dekodierePng,
  vergleicheBilder,
} = require('./png-vergleich');

const wurzel = path.join(__dirname, '..');
const standardExe = path.join(wurzel, 'dist', 'win-unpacked', 'Guild Wars 2 Tool by FreakItOut.exe');

function hilfe() {
  console.log('Aufruf: node tools/vergleiche-screenshots.js [optionen]\n\n'
    + '  --exe <datei>       Packaged-EXE (Standard dist/win-unpacked/...)\n'
    + '  --generated <dir>   Vorhandene PNGs vergleichen, nicht neu erzeugen\n'
    + '  --reference <dir>   Referenzordner (Standard docs/screenshots)\n'
    + '  --mean <0-255>      Max. mittlere RGB-Differenz (Standard 6)\n'
    + '  --max-ratio <0-1>   Max. Anteil Pixel mit Delta >32 (Standard 0.08)\n'
    + '  --keep-temp         Erzeugte Temp-PNGs zur Diagnose behalten\n'
    + '  --artefakte <dir>   PNGs und Vergleichs-Log in diesen Ordner kopieren\n'
    + '                      (CI laedt ihn bei Fehlschlag als Artifact hoch)\n');
}

function argumente() {
  const out = {
    exe: standardExe,
    generated: '',
    reference: path.join(wurzel, 'docs', 'screenshots'),
    meanDiff: STANDARD_TOLERANZ.meanDiff,
    maxChangedRatio: STANDARD_TOLERANZ.maxChangedRatio,
    keepTemp: false,
    artefakte: '',
  };
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const naechster = () => {
      if (!args[i + 1]) throw new Error('Wert fehlt: ' + arg);
      return args[++i];
    };
    if (arg === '--exe') out.exe = path.resolve(naechster());
    else if (arg.startsWith('--exe=')) out.exe = path.resolve(arg.slice(6));
    else if (arg === '--generated') out.generated = path.resolve(naechster());
    else if (arg.startsWith('--generated=')) out.generated = path.resolve(arg.slice(12));
    else if (arg === '--reference') out.reference = path.resolve(naechster());
    else if (arg.startsWith('--reference=')) out.reference = path.resolve(arg.slice(12));
    else if (arg === '--mean') out.meanDiff = Number(naechster());
    else if (arg.startsWith('--mean=')) out.meanDiff = Number(arg.slice(7));
    else if (arg === '--max-ratio') out.maxChangedRatio = Number(naechster());
    else if (arg.startsWith('--max-ratio=')) out.maxChangedRatio = Number(arg.slice(12));
    else if (arg === '--keep-temp') out.keepTemp = true;
    else if (arg === '--artefakte') out.artefakte = path.resolve(naechster());
    else if (arg.startsWith('--artefakte=')) out.artefakte = path.resolve(arg.slice(11));
    else throw new Error('Unbekanntes Argument: ' + arg);
  }
  if (!Number.isFinite(out.meanDiff) || out.meanDiff < 0 || out.meanDiff > 255) {
    throw new Error('--mean muss zwischen 0 und 255 liegen.');
  }
  if (!Number.isFinite(out.maxChangedRatio) || out.maxChangedRatio < 0 || out.maxChangedRatio > 1) {
    throw new Error('--max-ratio muss zwischen 0 und 1 liegen.');
  }
  return out;
}

function erzeuge(optionen, ziel) {
  if (!fs.existsSync(optionen.exe)) throw new Error('Packaged-EXE fehlt: ' + optionen.exe);
  const skript = path.join(__dirname, 'erzeuge-screenshots.js');
  const lauf = spawnSync(process.execPath, [skript, '--exe', optionen.exe, '--out', ziel], {
    cwd: wurzel,
    stdio: 'inherit',
    timeout: 240000,
    windowsHide: false,
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1' },
  });
  if (lauf.error) throw lauf.error;
  if (lauf.status !== 0) throw new Error('Screenshot-Erzeugung fehlgeschlagen: Exit ' + lauf.status);
}

function vergleiche(optionen, generated) {
  let bestanden = 0;
  let fehlgeschlagen = 0;
  const zeilen = [];
  for (const name of BILDER) {
    try {
      const referenzPfad = path.join(optionen.reference, name);
      const bildPfad = path.join(generated, name);
      if (!fs.existsSync(referenzPfad)) throw new Error('Referenz fehlt: ' + referenzPfad);
      if (!fs.existsSync(bildPfad)) throw new Error('Erzeugtes Bild fehlt: ' + bildPfad);
      const diff = vergleicheBilder(
        dekodierePng(fs.readFileSync(referenzPfad)),
        dekodierePng(fs.readFileSync(bildPfad)),
      );
      const ok = bewerteVergleich(diff, optionen);
      const prozent = (diff.changedRatio * 100).toFixed(3);
      const zeile = `${ok ? 'PASS' : 'FAIL'} ${name}: mean=${diff.meanDiff.toFixed(3)}/255, `
        + `PixelDelta>32=${prozent}% (Toleranz mean<=${optionen.meanDiff}, Ratio<=${(optionen.maxChangedRatio * 100).toFixed(1)}%)`;
      console.log(zeile);
      zeilen.push(zeile);
      if (ok) bestanden++;
      else fehlgeschlagen++;
    } catch (fehler) {
      console.error(`FAIL ${name}: ${fehler.message}`);
      zeilen.push(`FAIL ${name}: ${fehler.message}`);
      fehlgeschlagen++;
    }
  }
  const summe = `Screenshot-Diff: ${bestanden} PASS, ${fehlgeschlagen} FAIL`;
  console.log(summe);
  zeilen.push(summe);
  return { fehlgeschlagen, zeilen };
}

// PNGs und Vergleichs-Log in den --artefakte-Ordner schreiben, damit
// die CI sie bei einem Fehlschlag als Artifact hochladen kann. Die
// Temp-PNGs werden trotzdem aufgeraeumt.
function schreibeArtefakte(optionen, generated, zeilen) {
  if (!optionen.artefakte) return;
  try {
    fs.mkdirSync(optionen.artefakte, { recursive: true });
    fs.cpSync(generated, path.join(optionen.artefakte, 'screenshots'), { recursive: true });
    const kopf = 'Screenshot-Vergleich vom ' + new Date().toISOString() + '\n'
      + `Toleranz: mean<=${optionen.meanDiff}, Ratio<=${optionen.maxChangedRatio}\n`
      + `Referenz: ${optionen.reference}\n\n`;
    fs.writeFileSync(path.join(optionen.artefakte, 'screenshot-vergleich.log'),
      kopf + zeilen.join('\n') + '\n', 'utf8');
  } catch (fehler) {
    console.error('WARNUNG: Vergleichs-Artefakte konnten nicht geschrieben werden: ' + fehler.message);
  }
}

async function lauf() {
  const optionen = argumente();
  let tmp = '';
  let generated = optionen.generated;
  try {
    if (!generated) {
      tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2-screenshot-diff-'));
      generated = tmp;
      erzeuge(optionen, generated);
    }
    const ergebnis = vergleiche(optionen, generated);
    schreibeArtefakte(optionen, generated, ergebnis.zeilen);
    return ergebnis.fehlgeschlagen;
  } finally {
    if (tmp) {
      if (optionen.keepTemp) console.log('Temp-Screenshots: ' + tmp);
      else await tempEntfernen(tmp);
    }
  }
}

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  hilfe();
} else {
  lauf().then(fehler => {
    if (fehler) process.exitCode = 1;
  }).catch(fehler => {
    console.error('FAIL Screenshot-Vergleich: ' + (fehler && fehler.stack ? fehler.stack : fehler));
    process.exitCode = 1;
  });
}
