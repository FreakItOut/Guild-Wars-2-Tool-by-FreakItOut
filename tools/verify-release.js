// ============================================================
// Release-Selbsttest
// ============================================================
// Laeuft im Release-Workflow NACH dem Veroeffentlichen und prueft
// das GitHub-Release von aussen, wie ein Update-Client es sieht:
//
//   1. Release existiert, ist kein Draft, Tag passt, und die Assets
//      tragen genau die erwarteten GitHub-normalisierten Namen
//      (Leerzeichen werden beim Upload zu Punkten): portable EXE,
//      Setup-EXE, Setup-blockmap, ZIP und SHA256SUMS.txt. Keine
//      latest.yml, keine Artefakte alter oder fremder Versionen.
//   2. SHA256SUMS.txt: jede Zeile nennt ein vorhandenes Asset, die
//      Summe passt zur GitHub-API-"digest" (falls vorhanden) UND
//      zum lokal berechneten Hash der heruntergeladenen Datei.
//   3. "gh attestation verify" fuer jedes Build-Artefakt (EXE,
//      Setup-EXE, ZIP, blockmap) liefert Exit 0.
//   4. electron/update-logik.js findet mit den echten Release-Assets
//      die richtigen Dateien: portable EXE fuer portable Installatio-
//      nen, Setup-EXE fuer installierte, SHA256SUMS.txt als Summen,
//      und die Version passt.
//
// Aufruf:
//   node tools/verify-release.js                 (Tag v<package.json-Version>)
//   node tools/verify-release.js --tag v1.4.0    (anderer Tag pruefen)
//   node tools/verify-release.js --alle          (Standard: alle Assets lokal hashen)
//   node tools/verify-release.js --schnell      (nur portable EXE lokal hashen,
//                                                 Rest nur gegen GitHub-digest)
//
// Braucht das "gh"-CLI und GH_TOKEN (im Workflow: secrets.GITHUB_TOKEN,
// Lesezugriff reicht). Keine Abhaengigkeiten ausser Node-Built-ins.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { githubName } = require('./veroeffentliche-github.js');
const updateLogik = require('../electron/update-logik.js');

const wurzel = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(wurzel, 'package.json'), 'utf8'));
const repo = String((pkg.repository && pkg.repository.url) || '')
  .replace(/^https:\/\/github\.com\//i, '')
  .replace(/\.git$/i, '');
const paketVersion = String(pkg.version || '').trim();

// ------------------------------------------------------------
// Reine Funktionen (auch aus tools/test-neu-d4-verify.js getestet)
// ------------------------------------------------------------

// Die erwarteten Release-Asset-Namen fuer eine Version. GitHub
// ersetzt beim Upload Leerzeichen durch Punkte, deshalb derselbe
// Name wie in tools/veroeffentliche-github.js.
function erwarteteAssetNamen(version, produktName) {
  const basis = githubName(produktName);
  const v = String(version || '');
  const setup = basis + '.Setup.' + v + '.exe';
  return {
    portabel: basis + '.' + v + '.exe',
    setup,
    blockmap: setup + '.blockmap',
    zip: basis + '-' + v + '-win.zip',
    summen: 'SHA256SUMS.txt',
  };
}

// SHA256SUMS-Zeilen lesen: "<hash>  <name>". Zurueck: Map Name->Hash
// plus die Zeilen, die kein gueltiges Format hatten.
function parseSummen(text) {
  const eintraege = new Map();
  const ungueltig = [];
  for (const zeile of String(text || '').split(/\r?\n/)) {
    const t = zeile.trim();
    if (!t) continue;
    const m = t.match(/^([a-f0-9]{64})\s+\*?(.+)$/i);
    if (!m) { ungueltig.push(zeile); continue; }
    eintraege.set(m[2].trim(), m[1].toLowerCase());
  }
  return { eintraege, ungueltig };
}

// Fehlen erwartete Assets? Liegen unerwartete (fremde/alte/latest.yml)
// Assets im Release? "unerwartet" faengt alles, was nicht zur aktuellen
// Version gehoert - Altheits-Artefakte haben eine andere Versions-
// nummer im Namen und landen damit automatisch in der Liste.
function pruefeAssetNamen(assets, erwartet) {
  const vorhanden = (Array.isArray(assets) ? assets : [])
    .map(a => String((a && a.name) || ''))
    .filter(Boolean);
  const fehlt = Object.values(erwartet).filter(n => !vorhanden.includes(n));
  const erlaubt = new Set(Object.values(erwartet));
  const unerwartet = vorhanden.filter(n => !erlaubt.has(n));
  return { ok: fehlt.length === 0 && unerwartet.length === 0, fehlt, unerwartet };
}

// GitHub-API-digest ("sha256:HEX") als kleinen Hex-String lesen.
function digestHash(asset) {
  const m = String((asset && asset.digest) || '').trim().match(/^sha256:([a-f0-9]{64})$/i);
  return m ? m[1].toLowerCase() : '';
}

// ------------------------------------------------------------
// CLI
// ------------------------------------------------------------
function argumente(argv) {
  const args = Array.isArray(argv) ? argv : process.argv.slice(2);
  const out = { tag: '', schnell: false };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const wert = () => {
      if (!args[i + 1]) throw new Error('Wert fehlt: ' + arg);
      return args[++i];
    };
    if (arg === '--tag') out.tag = wert();
    else if (arg.startsWith('--tag=')) out.tag = arg.slice(6);
    else if (arg === '--schnell') out.schnell = true;
    else if (arg === '--alle') out.schnell = false;
    else if (arg === '--help' || arg === '-h') out.hilfe = true;
    else throw new Error('Unbekanntes Argument: ' + arg);
  }
  if (out.tag && !/^v/i.test(out.tag)) out.tag = 'v' + out.tag;
  if (!out.tag) out.tag = 'v' + paketVersion;
  return out;
}

function hilfe() {
  console.log('Aufruf: node tools/verify-release.js [optionen]\n\n'
    + '  --tag <vX>    Release-Tag (Standard: v<package.json-Version>)\n'
    + '  --alle        alle Assets herunterladen und lokal hashen (Standard)\n'
    + '  --schnell     nur die portable EXE lokal hashen, Rest nur gegen\n'
    + '                die GitHub-digest pruefen\n');
}

// ------------------------------------------------------------
// gh-Hilfen
// ------------------------------------------------------------
function gh(args, optionen) {
  return spawnSync('gh', args, {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    ...optionen,
  });
}

function ghJson(args) {
  const r = gh(args);
  if (r.status !== 0 || r.error) {
    throw new Error('gh ' + args.join(' ') + ' schlug fehl: '
      + String(r.error ? r.error.message : (r.stderr || r.stdout || '')).trim().split('\n')[0]);
  }
  return JSON.parse(r.stdout);
}

function releaseHolen(tag) {
  const r = gh(['api', 'repos/' + repo + '/releases/tags/' + tag]);
  if (r.status !== 0) return null;
  return JSON.parse(r.stdout);
}

function sha256Datei(datei) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    const s = fs.createReadStream(datei);
    s.on('error', reject);
    s.on('data', c => h.update(c));
    s.on('end', () => resolve(h.digest('hex')));
  });
}

const warten = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// ------------------------------------------------------------
// Ablauf
// ------------------------------------------------------------
const fehlerListe = [];

function pass(name, detail) {
  console.log(`PASS ${name}${detail ? ' – ' + detail : ''}`);
}

function fail(name, fehler) {
  fehlerListe.push(name);
  console.error(`FAIL ${name} – ${fehler && fehler.message ? fehler.message : fehler}`);
}

// Punkt 1: Release, Tag, Asset-Namen.
async function pruefeRelease(tag, erwartet) {
  // Kurz nach "gh release create" kann die Asset-Liste einen Moment
  // brauchen. Drei Versuche mit Abstand, bevor endgueltig FAIL.
  let release = null;
  for (let versuch = 1; versuch <= 3; versuch++) {
    release = releaseHolen(tag);
    if (release && pruefeAssetNamen(release.assets, erwartet).ok) return release;
    if (versuch < 3) {
      console.log('  Assets noch unvollstaendig, warte 10 s (Versuch ' + versuch + '/3)…');
      await warten(10000);
    }
  }
  if (!release) throw new Error('Release ' + tag + ' existiert nicht (gh api releases/tags).');
  if (release.draft) throw new Error('Release ' + tag + ' ist ein Draft.');
  if (String(release.tag_name || '') !== tag) {
    throw new Error('Tag passt nicht: Release nennt "' + release.tag_name + '", erwartet "' + tag + '".');
  }
  const namen = pruefeAssetNamen(release.assets, erwartet);
  if (!namen.ok) {
    const teile = [];
    if (namen.fehlt.length) teile.push('fehlende Assets: ' + namen.fehlt.join(', '));
    if (namen.unerwartet.length) {
      teile.push('unerwartete Assets (fremd/alt/latest.yml): ' + namen.unerwartet.join(', '));
    }
    throw new Error(teile.join('; '));
  }
  if (release.prerelease) {
    console.log('HINWEIS: Release ist als Prerelease markiert – der Stable-Kanal (releases/latest) sieht es nicht.');
  }
  return release;
}

// Punkt 2: SHA256SUMS.txt gegen digest und lokale Hashes.
// "status.lokal" wird schon nach dem Download gesetzt: Auch wenn
// eine Summe abweicht, kann Schritt 3 die vorhandenen Dateien
// noch attestieren.
async function pruefeSummen(release, erwartet, tmp, schnell, status) {
  const assets = release.assets;
  const nachName = new Map(assets.map(a => [String(a.name), a]));

  // Herunterladen: standardmaessig alles, im Schnellmodus nur die
  // portable EXE plus SHA256SUMS.txt.
  const lokal = schnell
    ? [erwartet.portabel, erwartet.summen]
    : Object.values(erwartet);
  const download = gh(['release', 'download', release.tag_name, '--repo', repo,
    '--dir', tmp, '--clobber', ...lokal.flatMap(n => ['--pattern', n])], { timeout: 15 * 60 * 1000 });
  if (download.status !== 0 || download.error) {
    throw new Error('gh release download schlug fehl: '
      + String(download.error ? download.error.message : (download.stderr || '')).trim().split('\n')[0]);
  }
  status.lokal = lokal;
  const summenPfad = path.join(tmp, erwartet.summen);
  if (!fs.existsSync(summenPfad)) throw new Error(erwartet.summen + ' fehlt im Download.');
  const summen = parseSummen(fs.readFileSync(summenPfad, 'utf8'));
  if (summen.ungueltig.length) {
    throw new Error('SHA256SUMS.txt hat ungueltige Zeilen: ' + JSON.stringify(summen.ungueltig));
  }

  const summenNamen = [...summen.eintraege.keys()];
  const artefakte = [erwartet.portabel, erwartet.setup, erwartet.blockmap, erwartet.zip];
  const fehlenInSummen = artefakte.filter(n => !summen.eintraege.has(n));
  if (fehlenInSummen.length) {
    throw new Error('SHA256SUMS.txt nennt nicht: ' + fehlenInSummen.join(', '));
  }
  const alteEintraege = summenNamen.filter(n => !artefakte.includes(n));
  if (alteEintraege.length) {
    throw new Error('SHA256SUMS.txt nennt unbekannte/alte Dateien: ' + alteEintraege.join(', '));
  }

  const abweichungen = [];
  for (const name of artefakte) {
    const asset = nachName.get(name);
    const erwartetHash = summen.eintraege.get(name);
    const digest = digestHash(asset);
    if (digest && digest !== erwartetHash) {
      abweichungen.push(name + ': GitHub-digest ' + digest.slice(0, 12) + '… ≠ Summen-Datei ' + erwartetHash.slice(0, 12) + '…');
    }
    if (lokal.includes(name)) {
      const lokalHash = await sha256Datei(path.join(tmp, name));
      if (lokalHash !== erwartetHash) {
        abweichungen.push(name + ': lokaler Hash ' + lokalHash.slice(0, 12) + '… ≠ Summen-Datei ' + erwartetHash.slice(0, 12) + '…');
      }
    } else if (!digest) {
      abweichungen.push(name + ': weder lokal gehasht noch mit GitHub-digest pruefbar');
    }
  }
  if (abweichungen.length) throw new Error(abweichungen.join('; '));
  return { lokal, artefakte };
}

// Punkt 3: Attestierungen der Build-Artefakte.
function pruefeAttestierungen(tmp, artefakte, lokal) {
  const pruefbare = artefakte.filter(n => lokal.includes(n));
  if (!pruefbare.length) throw new Error('kein heruntergeladenes Artefakt zum Attestieren.');
  const fehlschlaege = [];
  for (const name of pruefbare) {
    const r = gh(['attestation', 'verify', path.join(tmp, name), '--repo', repo], { timeout: 5 * 60 * 1000 });
    if (r.status !== 0 || r.error) {
      fehlschlaege.push(name + ': '
        + String(r.error ? r.error.message : (r.stderr || r.stdout || '')).trim().split('\n')[0]);
    } else {
      console.log('  Attestierung ok: ' + name);
    }
  }
  if (fehlschlaege.length) throw new Error(fehlschlaege.join('; '));
  return pruefbare.join(', ');
}

// Punkt 4: Update-Logik mit den echten Release-Assets.
function pruefeUpdateLogik(release, erwartet, version, summenText) {
  const assets = release.assets;
  const erwartetError = (text) => { throw new Error(text); };

  const portabel = updateLogik.waehleFuerInstallation(assets, true);
  if (!portabel.asset || portabel.asset.name !== erwartet.portabel || portabel.art !== 'portable') {
    erwartetError('portable Installation waehlt nicht die portable EXE: '
      + JSON.stringify({ name: portabel.asset && portabel.asset.name, art: portabel.art }));
  }
  const setup = updateLogik.waehleFuerInstallation(assets, false);
  if (!setup.asset || setup.asset.name !== erwartet.setup || setup.art !== 'setup') {
    erwartetError('installierte Version waehlt nicht die Setup-EXE: '
      + JSON.stringify({ name: setup.asset && setup.asset.name, art: setup.art }));
  }
  const wahl = updateLogik.waehleAsset(assets);
  if (!wahl.sums || wahl.sums.name !== erwartet.summen) {
    erwartetError('waehleAsset findet SHA256SUMS.txt nicht: '
      + JSON.stringify({ sums: wahl.sums && wahl.sums.name }));
  }
  if (!wahl.zip || wahl.zip.name !== erwartet.zip) {
    erwartetError('waehleAsset findet das ZIP nicht: '
      + JSON.stringify({ zip: wahl.zip && wahl.zip.name }));
  }
  if (updateLogik.vergleicheVersionen(updateLogik.releaseVersion(release), version) !== 0) {
    erwartetError('Release-Version "' + updateLogik.releaseVersion(release)
      + '" passt nicht zur erwarteten Version ' + version + '.');
  }
  for (const name of [erwartet.portabel, erwartet.setup, erwartet.blockmap, erwartet.zip]) {
    if (!name.includes(version)) erwartetError('Asset-Name ohne Version: ' + name);
    if (!updateLogik.summeFuer(summenText, name)) {
      erwartetError('summeFuer() findet keinen SHA256SUMS-Eintrag für ' + name);
    }
  }
  return 'portable EXE / Setup-EXE / Summen / ZIP korrekt gewaehlt';
}

async function main() {
  const optionen = argumente();
  if (optionen.hilfe) { hilfe(); return; }
  const version = optionen.tag.replace(/^v/i, '');
  if (version !== paketVersion) {
    console.log('HINWEIS: pruefe Tag ' + optionen.tag + ', package.json sagt v' + paketVersion + '.');
  }
  const erwartet = erwarteteAssetNamen(version, (pkg.build && pkg.build.productName) || 'Guild Wars 2 Tool by FreakItOut');

  const ghDa = gh(['--version']);
  if (ghDa.status !== 0 || ghDa.error) {
    throw new Error('gh (GitHub CLI) ist nicht installiert oder nicht im PATH.');
  }
  if (!process.env.GH_TOKEN && !process.env.GITHUB_TOKEN) {
    console.log('HINWEIS: weder GH_TOKEN noch GITHUB_TOKEN gesetzt – gh nutzt die gespeicherte Anmeldung.');
  }

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2-verify-release-'));
  let summenText = '';
  let heruntergeladen = [];
  try {
    // 1. Release, Tag, Asset-Namen
    let release = null;
    await (async () => {
      try {
        release = await pruefeRelease(optionen.tag, erwartet);
        pass('1 Release/Tag/Asset-Namen', optionen.tag + ': '
          + release.assets.length + ' Assets, alle Namen erwartungskonform');
      } catch (fehler) {
        fail('1 Release/Tag/Asset-Namen', fehler);
        throw fehler; // Ohne Release ist der Rest nicht pruefbar.
      }
    })();

    // 2. Summen (digest + lokal)
    const downloadStatus = { lokal: [] };
    let summenErgebnis = null;
    try {
      summenErgebnis = await pruefeSummen(release, erwartet, tmp, optionen.schnell, downloadStatus);
      pass('2 SHA256SUMS stimmen', (optionen.schnell
        ? 'lokal gehasht: ' + erwartet.portabel + '; '
        : 'alle Assets lokal gehasht; ')
        + 'GitHub-digest abgeglichen');
      summenText = fs.readFileSync(path.join(tmp, erwartet.summen), 'utf8');
    } catch (fehler) {
      fail('2 SHA256SUMS stimmen', fehler);
    }
    heruntergeladen = downloadStatus.lokal;

    // 3. Attestierungen (nur fuer Dateien, die lokal vorliegen)
    const attestierbar = heruntergeladen.some(n => n !== erwartet.summen);
    if (attestierbar) {
      const artefakte = summenErgebnis
        ? summenErgebnis.artefakte
        : [erwartet.portabel, erwartet.setup, erwartet.blockmap, erwartet.zip]
          .filter(n => heruntergeladen.includes(n));
      try {
        const detail = pruefeAttestierungen(tmp, artefakte, heruntergeladen);
        pass('3 Attestierungen verifiziert', detail);
      } catch (fehler) {
        fail('3 Attestierungen verifiziert', fehler);
      }
    } else {
      fail('3 Attestierungen verifiziert', 'keine heruntergeladenen Dateien (Summen-Schritt schlug fehl).');
    }

    // 4. Update-Logik
    try {
      const detail = pruefeUpdateLogik(release, erwartet, version, summenText);
      pass('4 Update-Logik waehlt korrekt', detail);
    } catch (fehler) {
      fail('4 Update-Logik waehlt korrekt', fehler);
    }
  } finally {
    try {
      fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch (e) {
      console.error('WARNUNG: Temp-Ordner konnte nicht entfernt werden: ' + tmp);
    }
  }

  if (fehlerListe.length) {
    console.error('\nRelease-Verifikation: ' + (4 - fehlerListe.length) + ' PASS, ' + fehlerListe.length + ' FAIL');
    process.exitCode = 1;
  } else {
    console.log('\nRelease-Verifikation: 4 PASS, 0 FAIL');
  }
}

// Beim direkten Aufruf starten; beim Import aus dem Unit-Test ohne
// Nebenwirkungen bleiben.
if (require.main === module) {
  main().catch(fehler => {
    console.error('FEHLER: ' + (fehler && fehler.message ? fehler.message : fehler));
    process.exit(1);
  });
}

module.exports = { erwarteteAssetNamen, parseSummen, pruefeAssetNamen, digestHash, argumente };
