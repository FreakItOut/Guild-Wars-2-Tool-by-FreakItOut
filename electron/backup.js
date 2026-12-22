// ============================================================
// Sicherungen (Backups)
// ============================================================
// Ausgelagert aus ipc.js. Hier steht alles, was mit Sicherungen zu
// tun hat - das Anlegen, das Auflisten und das Zurueckspielen.
//
// Zwei Formen:
//   - ein Ordner mit den Dateien (die alte Form)
//   - eine ZIP-Datei (die neue Form - ein Ordner mit 60-MB-Profilen
//     laesst sich schwer kopieren, eine Datein schon)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { loadConfig, dataDirPath, profileDirPath } = require('./config');
const zip = require('./zip');
const krypto = require('./backup-krypto');
const winkrypto = require('./backup-winkrypto');
const vorschauModul = require('./backup-vorschau');
const log = require('./logging');

function istCloudPfad(pfad) {
  return vorschauModul.istCloudPfad(pfad);
}

function istCloudSperre(e, pfad) {
  return vorschauModul.istCloudSperre(e, pfad, basisPfad);
}

function vorschau(quelle, passwort) {
  return vorschauModul.vorschau(quelle, passwort, {
    liste, quellErlaubt, loadConfig, ordnerGroesse,
  });
}

// Die Version des Programms fuer das Manifest.
function werkzeugVersion() {
  try {
    return String(require('../package.json').version || '');
  } catch (e) {
    return '';
  }
}

// Der Ordner mit den Sicherungen im Datenordner.
const ORDNER = 'sicherung';

// Wie viele automatische Sicherungen aufbewahrt werden.
//
// Wichtig: eine automatische Sicherung entsteht beim ersten Start
// des Tages. Ohne diese Grenze waeren es nach einem Jahr 365
// Dateien - auch wenn sie klein sind.
const MAX_AUTOSICHERUNGEN = 5;

// Die Dateien, die immer gesichert werden.
//
// Wichtig: "localdaten.json" enthaelt den Farm-Tracker und die
// Zwischenablage-History. Ohne sie waere eine Sicherung nicht
// vollstaendig.
const KLEINE_DATEIEN = ['config.json', 'theme.json', 'localdaten.json'];

function basisPfad() {
  // Der Nutzer kann einen eigenen Ordner waehlen (z. B. OneDrive).
  // Ohne Angabe bleibt es beim Ordner neben der EXE.
  try {
    const gewaehlt = String(loadConfig().backupDir || '').trim();
    if (gewaehlt) return path.resolve(gewaehlt);
  } catch (e) { /* dann der Standard */ }
  return path.join(dataDirPath(), ORDNER);
}

// Der Zeitstempel im Dateinamen.
//
// Wichtig: ohne Doppelpunkte und Punkte - die sind in Dateinamen auf
// Windows nicht erlaubt.
function zeitStempel() {
  // Millisekunden mitnehmen. Sonst ueberschreibt ein Doppelklick auf
  // "Sicherung anlegen" die erste Sicherung, weil beide denselben
  // Sekundenstempel bekommen.
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 23);
}

// Einen freien Pfad finden (falls zwei Sicherungen im selben
// Millisekunden-Takt entstehen).
function freierPfad(basis, name) {
  const ext = /\.zip\.enc$/i.test(name) ? '.zip.enc'
    : (/\.zip\.wenc$/i.test(name) ? '.zip.wenc' : path.extname(name));
  const stamm = ext ? name.slice(0, -ext.length) : name;
  let ziel = path.join(basis, name);
  let i = 1;
  while (fs.existsSync(ziel)) {
    ziel = path.join(basis, stamm + '-' + i + ext);
    i++;
  }
  return ziel;
}

// Die kleinen Dateien und die Profile einsammeln.
function sammleDateien(mitProfilen) {
  const out = [];
  for (const datei of KLEINE_DATEIEN) {
    const quelle = path.join(dataDirPath(), datei);
    try {
      if (!fs.existsSync(quelle)) continue;
      out.push({ name: datei, quelle });
    } catch (e) { /* die Datei ist nicht lesbar */ }
  }
  if (mitProfilen) {
    let cfg = null;
    try { cfg = loadConfig(); } catch (e) { cfg = null; }
    for (const acc of (cfg && cfg.accounts) || []) {
      if (!acc || !acc.profileFile) continue;
      const name = path.basename(acc.profileFile);
      const quelle = path.join(profileDirPath(), name);
      try {
        if (!fs.existsSync(quelle)) continue;
        out.push({ name, quelle });
      } catch (e) { /* nicht lesbar */ }
    }
  }
  return out;
}

// Eine Sicherung als Ordner anlegen.
function erstelleOrdner(mitProfilen) {
  const ziel = freierPfad(basisPfad(), zeitStempel());
  fs.mkdirSync(ziel, { recursive: true });  let anzahl = 0;
  let bytes = 0;
  for (const e of sammleDateien(mitProfilen)) {
    try {
      fs.copyFileSync(e.quelle, path.join(ziel, e.name));
      anzahl++;
      bytes += fs.statSync(path.join(ziel, e.name)).size;
    } catch (e) { /* die Datei fehlt - dann ueberspringen */ }
  }
  return { ok: true, ordner: ziel, art: 'ordner', dateien: anzahl, bytes };
}

// Eine Sicherung als ZIP-Datei anlegen.
//
// Wichtig: der Inhalt wird erst gelesen und dann komprimiert. Bei
// 60-MB-Profilen braucht das kurz Speicher - aber es gibt keine
// Alternative, ohne die Datei mehrfach zu schreiben.
async function erstelleZip(mitProfilen, automatisch, passwort, optionen) {
  const o = optionen || {};
  let cfgBackup = {};
  try { cfgBackup = o.cfg || loadConfig() || {}; } catch (e) { cfgBackup = {}; }
  const autoEncrypt = !passwort && (!!automatisch || o.wenc === true) && cfgBackup.backupEncryptAuto !== false;
  const endung = passwort ? '.zip.enc' : (autoEncrypt ? '.zip.wenc' : '.zip');
  let ziel = freierPfad(basisPfad(), (automatisch ? 'auto-' : '') + zeitStempel() + endung);
  try { fs.mkdirSync(path.dirname(ziel), { recursive: true }); } catch (e) {
    if (istCloudSperre(e, ziel)) return { ok: false, fehler: 'cloud-gesperrt' };
    throw e;
  }
  const dateien = sammleDateien(mitProfilen);
  let bytes = 0;
  // Geschaetzt: die Manifest-Funktion bekommt die echten Groessen.
  const klar = ziel + '.klar';
  let manifest = null;
  try {
    const r = await zip.schreibeZipStrom(
      dateien.map(e => ({ name: e.name, quelle: e.quelle })),
      klar,
      {
        manifest: (liste) => {
          manifest = {
            werkzeug: "Guild Wars 2 Tool by FreakItOut",
            version: werkzeugVersion(),
            erstellt: new Date().toISOString(),
            mitProfilen: !!mitProfilen,
            verschluesselt: !!passwort || autoEncrypt,
            dateien: liste,
          };
          bytes = liste.reduce((s, d) => s + Number(d.groesse || 0), 0);
          return Buffer.from(JSON.stringify(manifest, null, 2), 'utf8');
        },
      },
    );
    // Wichtig: die Datei nach dem Schreiben pruefen - streamend, damit
    // grosse Sicherungen nicht im Speicher landen.
    const probe = await zip.pruefeZipDatei(klar, (manifest && manifest.dateien) || []);
    if (!probe.ok) {
      try { fs.unlinkSync(klar); } catch (e) { /* egal */ }
      return { ok: false, fehler: 'die Sicherung ist unlesbar: ' + probe.fehler };
    }
    if (passwort) {
      await krypto.verschluessleDatei(klar, ziel, passwort);
      try { fs.unlinkSync(klar); } catch (e) { /* egal */ }
      // Ein kleines Manifest neben der verschluesselten Datei. So kann
      // die Profilauswahl die Namen lesen, ohne die ganze Sicherung zu
      // entschluesseln (und ohne eine Klartext-Zwischendatei).
      try {
        fs.writeFileSync(ziel + '.manifest.json', JSON.stringify({
          dateien: (manifest && manifest.dateien) || [],
          verschluesselt: true,
        }, null, 2), 'utf8');
      } catch (e) { /* nur eine Erleichterung */ }
      // Und die verschluesselte Fassung einmal zurueckrechnen.
      const pruef = ziel + '.probe';
      try {
        await krypto.entschluessleDatei(ziel, pruef, passwort);
        const ok = await zip.pruefeZipDatei(pruef, (manifest && manifest.dateien) || []);
        if (!ok.ok) throw new Error(ok.fehler);
      } catch (e) {
        try { fs.unlinkSync(ziel); } catch (e2) { /* egal */ }
        return { ok: false, fehler: 'die verschluesselte Sicherung ist unlesbar: ' + e.message };
      } finally {
        try { fs.unlinkSync(pruef); } catch (e) { /* egal */ }
      }
    } else if (autoEncrypt) {
      try {
        await winkrypto.verschluessleDatei(klar, ziel);
        try { fs.unlinkSync(klar); } catch (e) { /* egal */ }
        try {
          fs.writeFileSync(ziel + '.manifest.json', JSON.stringify({
            dateien: (manifest && manifest.dateien) || [],
            verschluesselt: true,
            wenc: true,
          }, null, 2), 'utf8');
        } catch (e) { /* nur eine Erleichterung */ }
      } catch (eW) {
        // safeStorage nicht verfuegbar: lieber unverschluesselte ZIP als
        // eine gar nicht angelegte Sicherung; Hinweis wird geloggt.
        log.trotz(eW, 'backup.verschluesseln');
        ziel = freierPfad(basisPfad(), (automatisch ? 'auto-' : '') + zeitStempel() + '.zip');
        fs.renameSync(klar, ziel);
        return {
          ok: true, ordner: ziel, art: 'zip', dateien: r.dateien - 1,
          bytes, groesse: fs.statSync(ziel).size, automatisch: !!automatisch,
          verschluesselt: false, wenc: false, warnung: 'nicht-entschluesselbar',
        };
      }
    } else {
      fs.renameSync(klar, ziel);
    }
    return {
      ok: true, ordner: ziel, art: 'zip', dateien: r.dateien - 1,
      bytes, groesse: fs.statSync(ziel).size, automatisch: !!automatisch,
      verschluesselt: !!passwort || autoEncrypt, wenc: autoEncrypt,
    };
  } catch (e) {
    if (istCloudSperre(e, ziel)) return { ok: false, fehler: 'cloud-gesperrt' };
    return { ok: false, fehler: e.message };
  } finally {
    try { if (fs.existsSync(klar)) fs.unlinkSync(klar); } catch (e) { /* egal */ }
  }
}

// Die Profilnamen in einer Sicherung (fuer "nur dieses Konto").
async function profileListe(datei, passwort) {
  try {
    const ziel = path.resolve(String(datei || ''));
    if (!quellErlaubt(ziel)) {
      return { ok: false, fehler: 'das ist keine Sicherung dieses Programms' };
    }
    const istWenc = /\.zip\.wenc$/i.test(ziel) || winkrypto.istDateiVerschluesselt(ziel);
    const verschluesselt = istWenc || krypto.istDateiVerschluesselt(ziel);
    // Bei verschluesselten Sicherungen liegt das Manifest als kleine
    // Datei daneben. Sonst muesste die ganze ZIP entschluesselt werden,
    // nur um die Profilnamen anzuzeigen.
    if (verschluesselt) {
      try {
        const side = JSON.parse(fs.readFileSync(ziel + '.manifest.json', 'utf8'));
        const profile = (side.dateien || [])
          .map(d => path.basename(String(d.name || '')))
          .filter(n => /\.dat$/i.test(n));
        if (profile.length) return { ok: true, verschluesselt: true, wenc: istWenc, ...(istWenc ? { typ: 'wenc' } : {}), profile };
      } catch (e) { /* dann entschluesseln */ }
    }
    let arbeitsDatei = ziel;
    let temp = '';
    if (verschluesselt) {
      temp = ziel + '.liste-' + process.pid;
      if (istWenc) {
        try { winkrypto.entschluessleDatei(ziel, temp, null); }
        catch (e) { return { ok: false, fehler: e.message || 'nicht-entschluesselbar', code: e.code || 'NICHT_ENTSCHLUESSELBAR' }; }
      } else {
        if (!passwort) return { ok: true, verschluesselt: true, profile: [] };
        try { await krypto.entschluessleDatei(ziel, temp, passwort); }
        catch (e) { return { ok: false, fehler: 'passwort-falsch', code: 'PASSWORT_FALSCH' }; }
      }
      arbeitsDatei = temp;
    }
    try {
      let profile = [];
      const manifestBuf = await zip.leseZipEintrag(arbeitsDatei, 'manifest.json');
      if (manifestBuf) {
        try {
          const manifest = JSON.parse(manifestBuf.toString('utf8'));
          profile = (manifest.dateien || [])
            .map(d => path.basename(String(d.name || '')))
            .filter(n => /\.dat$/i.test(n));
        } catch (e) { /* dann aus den Eintraegen ableiten */ }
      }
      if (!profile.length) {
        profile = zip.listeZip(arbeitsDatei)
          .map(e => path.basename(e.name)).filter(n => /\.dat$/i.test(n));
      }
      return { ok: true, verschluesselt, ...(istWenc ? { wenc: true, typ: 'wenc' } : {}), profile };
    } finally {
      if (temp) { try { fs.unlinkSync(temp); } catch (e) { /* egal */ } }
    }
  } catch (e) {
    return { ok: false, fehler: e.message };
  }
}

// Reste eines abgebrochenen Sicherungs- oder Wiederherstellungslaufs
// entfernen. Bei einem Stromausfall bleibt sonst eine `.bau.teil-*`-
// Datei liegen, die niemand mehr braucht.
function raeumeTempAuf() {
  let entfernt = 0;
  const ordner = new Set([basisPfad(), path.join(dataDirPath(), ORDNER), dataDirPath()]);
  for (const basis of ordner) {
    let namen = [];
    try { namen = fs.readdirSync(basis); } catch (e) { continue; }
    for (const name of namen) {
      if (!/\.(teil-.*|deflate|klar.*|probe|bau.*)$/i.test(name)
        && !/^\.restore-\d+$/i.test(name)) {
        // Verwaiste Sidecar-Dateien (die ZIP wurde geloescht).
        if (/\.manifest\.json$/i.test(name)) {
          const zipName = name.replace(/\.manifest\.json$/i, '');
          if (!fs.existsSync(path.join(basis, zipName))) {
            try { fs.unlinkSync(path.join(basis, name)); entfernt++; } catch (e) { /* egal */ }
          }
        }
        continue;
      }
      try { fs.rmSync(path.join(basis, name), { recursive: true, force: true }); entfernt++; }
      catch (e) { /* gesperrt - beim naechsten Start */ }
    }
  }
  return entfernt;
}

// Zusaetzlich freigegebene Sicherungsdateien (ueber "Aus Datei
// wiederherstellen"). Der Dialog im Hauptprozess traegt sie hier ein.
const _freigegeben = new Set();

function erlaube(pfad) {
  try { _freigegeben.add(path.resolve(String(pfad))); } catch (e) { /* egal */ }
}

function quellErlaubt(pfad) {
  try {
    const ziel = path.resolve(String(pfad || ''));
    if (_freigegeben.has(ziel)) return true;
    const basen = [basisPfad(), path.join(dataDirPath(), ORDNER)];
    return basen.some(b => {
      const basis = path.resolve(b);
      return ziel === basis || ziel.startsWith(basis + path.sep);
    });
  } catch (e) { return false; }
}

// Alle Sicherungen auflisten.
//
// Wichtig: nach "zeit" sortiert - die neueste steht hinten. So
// nimmt der Wiederherstellen-Knopf ohne Auswahl automatisch die
// neueste Sicherung.
function liste() {
  const out = [];
  const gesehen = new Set();
  // Auch den Standardordner listen. Sonst waeren alte Sicherungen
  // nach einem Wechsel des Sicherungsordners unsichtbar.
  const ordner = new Set([basisPfad(), path.join(dataDirPath(), ORDNER)]);
  for (const basis of ordner) {
    try {
      if (!fs.existsSync(basis)) continue;
      for (const n of fs.readdirSync(basis)) {
        const p = path.join(basis, n);
        const schluessel = path.resolve(p).toLowerCase();
        if (gesehen.has(schluessel)) continue;
        try {
          const st = fs.statSync(p);
          if (st.isDirectory()) {
            gesehen.add(schluessel);
            out.push({ ordner: p, name: n, zeit: st.mtimeMs, art: 'ordner', groesse: ordnerGroesse(p) });
          } else if (/\.(zip|zip\.enc|zip\.wenc)$/i.test(n)) {
            gesehen.add(schluessel);
            const istWenc = /\.zip\.wenc$/i.test(n);
            out.push({
              ordner: p, name: n, zeit: st.mtimeMs, art: 'zip',
              groesse: st.size,
              verschluesselt: istWenc || krypto.istDateiVerschluesselt(p),
              wenc: istWenc,
              ...(istWenc ? { typ: 'wenc' } : {}),
            });
          }
        } catch (e) { /* nicht lesbar */ }
      }
    } catch (e) { /* der Ordner fehlt */ }
  }
  out.sort((a, b) => a.zeit - b.zeit);
  return out;
}

// Die Groesse eines Ordners (fuer die Anzeige).
function ordnerGroesse(pfad) {
  let summe = 0;
  try {
    for (const e of fs.readdirSync(pfad, { withFileTypes: true })) {
      const voll = path.join(pfad, e.name);
      try {
        summe += e.isDirectory() ? ordnerGroesse(voll) : fs.statSync(voll).size;
      } catch (e2) { /* nicht lesbar */ }
    }
  } catch (e) { /* nicht lesbar */ }
  return summe;
}

// Einen Eintrag entpacken, dabei SHA256/Groesse pruefen und erst dann
// an seinen Platz schieben. Der Staging-Ordner liegt im Datenordner,
// damit das Umbenennen auf derselben Platte passiert.
async function entpackeMitPruefung(zipDatei, eintrag, stagingPfad, soll) {
  const hash = crypto.createHash('sha256');
  let groesse = 0;
  const aus = fs.createWriteStream(stagingPfad);
  try {
    await zip.stromEintrag(zipDatei, eintrag, d => { hash.update(d); groesse += d.length; aus.write(d); });
    await new Promise((res, rej) => { aus.on('finish', res); aus.on('error', rej); aus.end(); });
    if (soll) {
      if (soll.groesse != null && Number(soll.groesse) !== groesse) {
        throw new Error('Groesse stimmt nicht: ' + eintrag.name);
      }
      if (soll.sha256 && hash.digest('hex') !== String(soll.sha256).toLowerCase()) {
        throw new Error('Pruefsumme stimmt nicht: ' + eintrag.name);
      }
    }
    return groesse;
  } catch (e) {
    try { aus.destroy(); } catch (e2) { /* egal */ }
    try { fs.unlinkSync(stagingPfad); } catch (e2) { /* egal */ }
    throw e;
  }
}

// Eine Sicherung zurueckspielen.
//
// "quelle" ist der Pfad aus der Liste. Er muss im Sicherungsordner
// liegen - sonst koennte ein fremder Pfad dazu fuehren, dass Dateien
// von irgendwoher kopiert werden.
async function wiederherstellen(quelle, passwort, nurProfil) {
  const basis = path.resolve(basisPfad());
  let ziel = String(quelle || '').trim();
  if (!ziel) {
    // Die neueste nehmen.
    const alle = liste();
    if (!alle.length) return { ok: false, fehler: 'es gibt keine Sicherung' };
    ziel = alle[alle.length - 1].ordner;
  }
  ziel = path.resolve(ziel);
  if (!quellErlaubt(ziel)) {
    return { ok: false, fehler: 'das ist keine Sicherung dieses Programms' };
  }
  if (!fs.existsSync(ziel)) return { ok: false, fehler: 'die Sicherung gibt es nicht mehr' };

  // Vor jeder Wiederherstellung eine Sicherung anlegen (hoechstens
  // eine pro Stunde; Fehler blockieren die Wiederherstellung nicht).
  await sichereFallsNoetig(true, 'wiederherstellen');

  // Die aktuelle Config noch sichern - falls die Wiederherstellung
  // das Falsche war.
  const jetzt = path.join(dataDirPath(), 'config.json');
  try {
    if (fs.existsSync(jetzt)) fs.copyFileSync(jetzt, jetzt + '.vor-wiederherstellung');
  } catch (e) { /* das Extra ist optional */ }

  let dateien = 0;
  let profile = 0;

  if (/\.(zip|zip\.enc|zip\.wenc)$/i.test(ziel)) {
    // Aus der ZIP-Datei. Verschluesselte Sicherungen werden zuerst in
    // eine temporaere ZIP entpackt - das passiert streamend.
    let arbeitsDatei = ziel;
    let tempZip = '';
    try {
      const istWenc = /\.zip\.wenc$/i.test(ziel) || winkrypto.istDateiVerschluesselt(ziel);
      if (istWenc) {
        tempZip = ziel + '.klar-' + process.pid;
        try {
          winkrypto.entschluessleDatei(ziel, tempZip, null);
        } catch (e) {
          return { ok: false, fehler: e.message || 'nicht-entschluesselbar', code: e.code || 'NICHT_ENTSCHLUESSELBAR' };
        }
        arbeitsDatei = tempZip;
      } else if (krypto.istDateiVerschluesselt(ziel)) {
        if (!passwort) {
          return { ok: false, fehler: 'passwort-noetig', code: 'PASSWORT' };
        }
        tempZip = ziel + '.klar-' + process.pid;
        try {
          await krypto.entschluessleDatei(ziel, tempZip, passwort);
        } catch (e) {
          return { ok: false, fehler: 'passwort-falsch', code: 'PASSWORT_FALSCH' };
        }
        arbeitsDatei = tempZip;
      }

      const eintraege = zip.listeZip(arbeitsDatei);

      // Das Manifest lesen (klein) und die Pruefsummen streamend
      // vergleichen, BEVOR etwas geschrieben wird.
      let manifest = null;
      const manifestBuf = await zip.leseZipEintrag(arbeitsDatei, 'manifest.json');
      if (manifestBuf) {
        try { manifest = JSON.parse(manifestBuf.toString('utf8')); }
        catch (e) { return { ok: false, fehler: 'das Manifest ist unlesbar' }; }
      }
      // Erst ALLES in einen Staging-Ordner entpacken und pruefen,
      // dann an die endgueltigen Plaetze schieben. So wird bei einer
      // beschaedigten Datei nichts halb ueberschrieben.
      const sollMap = new Map();
      if (manifest && Array.isArray(manifest.dateien)) {
        for (const d of manifest.dateien) {
          sollMap.set(path.basename(String(d.name || '')), d);
        }
      }

      const gewaehlt = nurProfil ? path.basename(String(nurProfil)) : '';
      if (gewaehlt && !/\.dat(\.bak)?$/i.test(gewaehlt)) {
        return { ok: false, fehler: 'das ist keine Profildatei' };
      }
      const treffer = gewaehlt ? eintraege.find(e => path.basename(e.name) === gewaehlt) : null;
      if (gewaehlt && !treffer) {
        return { ok: false, fehler: 'das Profil ist nicht in der Sicherung: ' + gewaehlt };
      }

      const staging = path.join(dataDirPath(), '.restore-' + process.pid);
      fs.mkdirSync(staging, { recursive: true });
      const geplant = [];
      try {
        const auswahl = gewaehlt ? [treffer] : eintraege;
        let nr = 0;
        for (const e of auswahl) {
          const name = path.basename(e.name);
          if (!name || name === 'manifest.json') continue;
          const istProfil = /\.dat(\.bak)?$/i.test(name);
          const istKlein = KLEINE_DATEIEN.includes(name);
          if (!gewaehlt && !istProfil && !istKlein) continue;
          const stagingPfad = path.join(staging, (nr++) + '-' + name);
          await entpackeMitPruefung(arbeitsDatei, e, stagingPfad, sollMap.get(name));
          geplant.push({
            staging: stagingPfad,
            ziel: istProfil ? path.join(profileDirPath(), name) : path.join(dataDirPath(), name),
            istProfil,
          });
        }
        // Alle Pruefungen bestanden - jetzt umbenennen.
        for (const p of geplant) {
          fs.mkdirSync(path.dirname(p.ziel), { recursive: true });
          try { fs.renameSync(p.staging, p.ziel); }
          catch (e) {
            try { if (fs.existsSync(p.ziel)) fs.unlinkSync(p.ziel); } catch (e2) { /* egal */ }
            fs.renameSync(p.staging, p.ziel);
          }
          if (p.istProfil) profile++;
          else dateien++;
        }
      } catch (e) {
        return { ok: false, fehler: 'die Sicherung ist beschaedigt: ' + e.message, code: 'MANIFEST' };
      } finally {
        try { fs.rmSync(staging, { recursive: true, force: true }); } catch (e) { /* egal */ }
      }
      return {
        ok: true, ordner: ziel, dateien, profile,
        nurProfil: !!gewaehlt, geprueft: !!manifest,
      };
    } catch (e) {
      return { ok: false, fehler: 'die Sicherung ist kaputt: ' + e.message };
    } finally {
      if (tempZip) { try { fs.unlinkSync(tempZip); } catch (e) { /* egal */ } }
    }
  } else {
    // Aus dem Ordner.
    for (const datei of KLEINE_DATEIEN) {
      const von = path.join(ziel, datei);
      try {
        if (fs.existsSync(von)) { fs.copyFileSync(von, path.join(dataDirPath(), datei)); dateien++; }
      } catch (e) { /* einzelne Dateien koennen fehlen */ }
    }
    try {
      for (const datei of fs.readdirSync(ziel)) {
        if (!/\.dat(\.bak)?$/i.test(datei)) continue;
        fs.copyFileSync(path.join(ziel, datei), path.join(profileDirPath(), datei));
        profile++;
      }
    } catch (e) { /* das Profil-Archiv fehlt vielleicht */ }
  }
  return { ok: true, ordner: ziel, dateien, profile };
}

// ============================================================
// Aufbewahrung / Hygiene
// ============================================================
function holeAufbewahrung(cfg) {
  const c = cfg && typeof cfg === 'object' ? cfg : {};
  let keep = MAX_AUTOSICHERUNGEN;
  const n = Number(c.backupAutoKeep);
  if (Number.isFinite(n) && n >= 1 && n <= 30) keep = Math.round(n);
  const alter = Number(c.backupMaxAgeDays);
  const maxAgeDays = Number.isFinite(alter) && alter > 0 ? alter : 0;
  const total = Number(c.backupMaxTotalMb);
  const maxTotalMb = Number.isFinite(total) && total > 0 ? total : 0;
  return { keep, maxAgeDays, maxTotalMb };
}

function istAutomatischeSicherung(s) {
  return !!(s && /^auto-/i.test(String(s.name || '')));
}

function istWencSicherung(s) {
  if (!s) return false;
  if (s.wenc === true) return true;
  if (/\.zip\.wenc$/i.test(String(s.name || ''))) return true;
  try {
    return s.art !== 'ordner' && winkrypto.istDateiVerschluesselt(s.ordner);
  } catch (e) { return false; }
}

function istPasswortVerschluesselt(s) {
  if (!s) return false;
  if (/\.zip\.enc$/i.test(String(s.name || ''))) return true;
  try {
    return s.art !== 'ordner' && krypto.istDateiVerschluesselt(s.ordner);
  } catch (e) { return false; }
}

function istSicherungVerschluesselt(s) {
  return istWencSicherung(s) || istPasswortVerschluesselt(s);
}

function pfadImSicherungsordner(pfad) {
  try {
    const ziel = path.resolve(String(pfad || ''));
    const basen = [basisPfad(), path.join(dataDirPath(), ORDNER)].map(b => path.resolve(b));
    return basen.some(b => ziel === b || ziel.startsWith(b + path.sep));
  } catch (e) { return false; }
}

// Einen Sicherungseintrag (ZIP/verschluesselte ZIP/Ordner) samt Sidecar
// loeschen - nur wenn er im Sicherungsordner liegt.
function entferneSicherungEintrag(s) {
  try {
    if (!s || !s.ordner) return false;
    const voll = path.resolve(String(s.ordner));
    if (!pfadImSicherungsordner(voll)) return false;
    if (s.art === 'ordner') {
      fs.rmSync(voll, { recursive: true, force: true });
    } else {
      if (fs.existsSync(voll)) fs.unlinkSync(voll);
    }
    try { if (fs.existsSync(voll + '.manifest.json')) fs.unlinkSync(voll + '.manifest.json'); } catch (e) { /* Sidecar */ }
    return true;
  } catch (e) {
    log.trotz(e, 'backup.aufraeumen');
    return false;
  }
}

// Automatische Sicherungen aufraeumen:
//   1. aelter als backupMaxAgeDays Tage loeschen (0 = aus)
//   2. danach aelteste automatische loeschen, bis Anzahl <= backupAutoKeep
//      UND Gesamtgroesse aller Sicherungen <= backupMaxTotalMb (0 = aus)
// Manuelle Sicherungen und verschluesselte ohne Passwort bleiben immer.
function raeumeAutomatischeAuf(cfgArg, optionen) {
  const o = optionen || {};
  let cfg = cfgArg;
  if (!cfg || typeof cfg !== 'object') {
    try { cfg = loadConfig(); } catch (e) { cfg = {}; }
  }
  const jetzt = Number.isFinite(Number(o.jetzt)) ? Number(o.jetzt) : Date.now();
  const passwort = o.passwort || '';
  const regeln = holeAufbewahrung(cfg);
  const geloescht = [];
  const geloeschtPfade = [];
  function entferne(s) {
    if (istPasswortVerschluesselt(s) && !passwort) return false;
    if (entferneSicherungEintrag(s)) {
      geloescht.push(String(s.name || path.basename(String(s.ordner || ''))));
      geloeschtPfade.push(String(s.ordner || ''));
      return true;
    }
    return false;
  }
  // 1. Altersgrenze (nur automatische).
  if (regeln.maxAgeDays > 0) {
    const grenze = jetzt - regeln.maxAgeDays * 24 * 3600 * 1000;
    const autos = liste().filter(istAutomatischeSicherung);
    for (const s of autos) {
      if (!(Number(s.zeit) < grenze)) continue;
      entferne(s);
    }
  }
  // 2. Anzahl und Gesamtgroesse.
  const maxBytes = regeln.maxTotalMb > 0 ? regeln.maxTotalMb * 1024 * 1024 : 0;
  let schutz = 0;
  while (schutz++ < 10000) {
    const aktuell = liste();
    const autos = aktuell.filter(istAutomatischeSicherung);
    const gesamt = aktuell.reduce((summe, s) => summe + (Number(s.groesse) || 0), 0);
    const zuViele = autos.length > regeln.keep;
    const zuGross = maxBytes > 0 && gesamt > maxBytes;
    if (!zuViele && !zuGross) break;
    const kandidat = autos
      .filter(s => !(istPasswortVerschluesselt(s) && !passwort))
      .sort((a, b) => Number(a.zeit) - Number(b.zeit))[0];
    if (!kandidat) break;
    if (!entferne(kandidat)) break;
  }
  if (geloescht.length) {
    log.logHinweis('backup', 'Sicherungen entfernt (' + geloescht.length + '): ' + geloescht.join(', '));
  }
  return { ok: true, geloescht, geloeschtPfade, regeln };
}

// Die automatische Sicherung beim ersten Start des Tages.
//
// Wichtig: nur die kleinen Dateien. Die Profile sind je rund 60 MB -
// eine taegliche Sicherung davon waere nach einem Jahr 20 GB. Wer die
// Profile sichern will, legt eine Sicherung von Hand an.
async function automatischeSicherung() {
  try {
    const basis = basisPfad();
    const heute = new Date().toISOString().slice(0, 10);
    const vorhanden = fs.existsSync(basis) ? fs.readdirSync(basis) : [];
    // Gab es heute schon eine? Dann nichts tun (aber alte aufraeumen).
    const vonHeute = vorhanden.filter(n => n.indexOf(heute) >= 0);
    if (vonHeute.length) {
      let auf = { geloescht: [] };
      try { auf = raeumeAutomatischeAuf(loadConfig()); } catch (e) { /* egal */ }
      return { ok: true, uebersprungen: true, geloescht: auf.geloescht };
    }
    const r = await erstelleZip(false, true);
    let auf = { geloescht: [] };
    try { auf = raeumeAutomatischeAuf(loadConfig()); } catch (e) { log.trotz(e, 'backup.aufraeumen'); }
    if (r && typeof r === 'object') r.geloescht = auf.geloescht;
    return r;
  } catch (e) {
    return { ok: false, fehler: e.message };
  }
}

// ============================================================
// Ausbau 1.3: Sicherung vor Aenderungen, Zeitplan, Selbsttest
// ============================================================

// Hoechstens eine Sicherung pro Stunde vor Update/Wiederherstellung.
async function sichereFallsNoetig(mitProfilen, grund) {
  try {
    const jetzt = Date.now();
    let letzte = 0;
    try {
      for (const s of liste()) letzte = Math.max(letzte, Number(s.zeit) || 0);
    } catch (e) { letzte = 0; }
    if (letzte && (jetzt - letzte) < 60 * 60 * 1000) {
      return { ok: true, uebersprungen: true, grund: 'vorhanden' };
    }
    const r = await erstelleZip(!!mitProfilen, false, '', { wenc: true });
    if (r && r.ok) {
      log.logHinweis('backup', 'Sicherung vor ' + String(grund || 'Aenderung')
        + ' angelegt: ' + path.basename(r.ordner || ''));
    }
    return r;
  } catch (e) {
    log.trotz(e, 'backup.vorher');
    return { ok: false, fehler: e.message };
  }
}

// Taegliche geplante Sicherung (mit Profilen) - nur wenn eingeschaltet.
async function geplanteSicherung(cfgArg) {
  try {
    let cfg = cfgArg;
    if (!cfg) cfg = loadConfig();
    if (!cfg || !cfg.backupScheduleEnabled) return { ok: true, uebersprungen: true, grund: 'aus' };
    const tage = Math.max(1, Math.min(365, Math.round(Number(cfg.backupScheduleDays) || 1)));
    const autos = liste().filter(s => /^auto-/i.test(String(s.name || '')));
    const heute = new Date().toISOString().slice(0, 10);
    if (autos.some(s => String(s.name || '').indexOf(heute) >= 0)) {
      return { ok: true, uebersprungen: true, grund: 'heute' };
    }
    const letzte = autos.reduce((m, s) => Math.max(m, Number(s.zeit) || 0), 0);
    if (letzte && (Date.now() - letzte) < tage * 24 * 3600 * 1000) {
      return { ok: true, uebersprungen: true, grund: 'zu-frueh' };
    }
    const r = await erstelleZip(true, true);
    let auf = { geloescht: [] };
    try { auf = raeumeAutomatischeAuf(loadConfig()); } catch (e) { log.trotz(e, 'backup.aufraeumen'); }
    if (r && typeof r === 'object') r.geloescht = auf.geloescht;
    return r;
  } catch (e) {
    log.trotz(e, 'backup.plan');
    return { ok: false, fehler: e.message };
  }
}

let _planStart = null;
let _planTimer = null;

// Beim Start und danach stuendlich pruefen, ob eine geplante Sicherung faellig ist.
function starteZeitplan() {
  stoppeZeitplan();
  const pruefen = () => { geplanteSicherung().catch(e => log.trotz(e, 'backup.plan')); };
  _planStart = setTimeout(() => {
    _planStart = null;
    pruefen();
    _planTimer = setInterval(pruefen, 60 * 60 * 1000);
    if (_planTimer.unref) _planTimer.unref();
  }, 3000);
  if (_planStart.unref) _planStart.unref();
  return { stop: stoppeZeitplan };
}

function stoppeZeitplan() {
  if (_planStart) { clearTimeout(_planStart); _planStart = null; }
  if (_planTimer) { clearInterval(_planTimer); _planTimer = null; }
}

// Integritaets-Selbsttest fuer alle Sicherungen im Sicherungsordner.
// Verschluesselte Sicherungen werden ohne Passwort uebersprungen.
async function pruefeSicherungen(passwort) {
  const ergebnis = { gesamt: 0, ok: 0, fehler: [], uebersprungen: 0 };
  const eintraege = liste();
  ergebnis.gesamt = eintraege.length;
  for (const s of eintraege) {
    const name = String(s.name || '');
    try {
      if (s.art === 'ordner') {
        const dateien = fs.readdirSync(s.ordner);
        if (!dateien.length) { ergebnis.fehler.push({ name, grund: 'Ordner ist leer' }); continue; }
        for (const d of dateien) fs.accessSync(path.join(s.ordner, d), fs.constants.R_OK);
        ergebnis.ok++;
        continue;
      }
      const istWenc = istWencSicherung(s);
      let arbeitsDatei = s.ordner;
      let temp = '';
      if (istWenc) {
        temp = s.ordner + '.selftest-' + process.pid;
        try { winkrypto.entschluessleDatei(s.ordner, temp, null); }
        catch (e) { ergebnis.fehler.push({ name, grund: e.message || 'nicht-entschluesselbar' }); continue; }
        arbeitsDatei = temp;
      } else if (istPasswortVerschluesselt(s)) {
        if (!passwort) { ergebnis.uebersprungen++; continue; }
        temp = s.ordner + '.selftest-' + process.pid;
        try { await krypto.entschluessleDatei(s.ordner, temp, passwort); }
        catch (e) { ergebnis.fehler.push({ name, grund: 'Passwort falsch oder Datei beschaedigt' }); continue; }
        arbeitsDatei = temp;
      }
      try {
        const eintraegeZip = zip.listeZip(arbeitsDatei);
        const manifestBuf = await zip.leseZipEintrag(arbeitsDatei, 'manifest.json');
        if (!manifestBuf) { ergebnis.fehler.push({ name, grund: 'Manifest fehlt' }); continue; }
        let manifest = null;
        try { manifest = JSON.parse(manifestBuf.toString('utf8')); }
        catch (e) { ergebnis.fehler.push({ name, grund: 'Manifest unlesbar' }); continue; }
        const soll = Array.isArray(manifest && manifest.dateien) ? manifest.dateien : [];
        const probe = await zip.pruefeZipDatei(arbeitsDatei, soll);
        if (!probe.ok) { ergebnis.fehler.push({ name, grund: probe.fehler }); continue; }
        const sollNamen = new Set(soll.map(d => path.basename(String(d.name || ''))));
        const unbekannt = eintraegeZip.find(e => {
          const bn = path.basename(String(e.name || ''));
          return bn !== 'manifest.json' && !sollNamen.has(bn);
        });
        if (unbekannt) { ergebnis.fehler.push({ name, grund: 'Eintrag nicht im Manifest: ' + unbekannt.name }); continue; }
        ergebnis.ok++;
      } finally {
        if (temp) { try { fs.unlinkSync(temp); } catch (e) { /* egal */ } }
      }
    } catch (e) {
      ergebnis.fehler.push({ name, grund: e.message });
    }
  }
  return ergebnis;
}

// Speicherplatz im Datenordner.
//
// Wichtig: das steht in den Einstellungen. Ohne diese Zahlen wusste
// der Nutzer nicht, wohin die 60 MB pro Konto verschwinden.
function speicherplatz() {
  const basis = dataDirPath();
  const out = { ordner: basis, profile: 0, sicherungen: 0, cache: 0, sonstige: 0, frei: 0, konten: 0 };
  try {
    const eintraege = fs.readdirSync(basis, { withFileTypes: true });
    for (const e of eintraege) {
      const voll = path.join(basis, e.name);
      if (e.isDirectory()) {
        if (e.name === 'sicherung') { out.sicherungen += ordnerGroesse(voll); continue; }
        if (/^(cache|code cache|gpucache|dawngraphitecache|dawnwebgpucache|blob_storage|shadercache)$/i.test(e.name)) {
          out.cache += ordnerGroesse(voll);
          continue;
        }
        if (e.name === 'Partitions' || e.name === 'Network' || e.name === 'Local Storage') {
          out.sonstige += ordnerGroesse(voll);
          continue;
        }
        // Alles andere: die Profile.
        let istProfil = false;
        try {
          for (const f of fs.readdirSync(voll)) {
            if (/\.dat$/i.test(f)) { istProfil = true; break; }
          }
        } catch (e2) { /* nicht lesbar */ }
        if (istProfil) out.profile += ordnerGroesse(voll);
        else out.sonstige += ordnerGroesse(voll);
      } else if (/\.dat$/i.test(e.name)) {
        out.profile += fs.statSync(voll).size;
      }
    }
  } catch (e) { /* der Ordner fehlt */ }
  // Liegt der Sicherungsordner ausserhalb des Datenordners, fehlt er
  // in der Schleife oben. Dann hier nachtragen.
  try {
    const basis = path.resolve(basisPfad());
    const standard = path.resolve(path.join(dataDirPath(), ORDNER));
    if (basis !== standard) out.sicherungen += ordnerGroesse(basis);
  } catch (e) { /* nicht erreichbar */ }
  try {
    const cfg = loadConfig();
    out.konten = (cfg.accounts || []).length;
  } catch (e) { /* die Config ist kaputt */ }
  try {
    // Der freie Platz auf der Platte.
    const { execFileSync } = require('child_process');
    const ps = "$d = Get-PSDrive -Name ((Get-Item '" + String(basis).replace(/'/g, "''") + "').PSDrive.Name); [math]::Round($d.Free/1MB)";
    const r = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps],
      { encoding: 'utf8', windowsHide: true, timeout: 8000 });
    // Wichtig: der Wert ist in MB, nicht in Bytes.
    out.frei = Math.round(Number(String(r || '').trim()) || 0);
  } catch (e) { /* der freie Platz ist nur eine Zusatzangabe */ }
  out.gesamt = out.profile + out.sicherungen + out.cache + out.sonstige;
  return out;
}

// ============================================================
// Status der neuesten Sicherung (backup:status)
// ============================================================
let _letztePruefung = { schluessel: '', defekt: false, defektName: null, geprueft: false };

function statusSchluessel(eintrag) {
  if (!eintrag) return '';
  return String(eintrag.name || '') + '|' + Number(eintrag.zeit || 0) + '|' + Number(eintrag.groesse || 0);
}

async function pruefeEintragSicherung(s, passwort) {
  const name = String(s.name || '');
  try {
    if (s.art === 'ordner') {
      const dateien = fs.readdirSync(s.ordner);
      if (!dateien.length) return { defekt: true, geprueft: true, grund: 'Ordner ist leer' };
      for (const d of dateien) fs.accessSync(path.join(s.ordner, d), fs.constants.R_OK);
      return { defekt: false, geprueft: true };
    }
    const istWenc = istWencSicherung(s);
    let arbeitsDatei = s.ordner;
    let temp = '';
    try {
      if (istWenc) {
        temp = s.ordner + '.status-' + process.pid;
        try { winkrypto.entschluessleDatei(s.ordner, temp, null); }
        catch (e) { return { defekt: true, geprueft: true, grund: e.message || 'nicht-entschluesselbar' }; }
        arbeitsDatei = temp;
      } else if (istPasswortVerschluesselt(s)) {
        if (!passwort) return { defekt: false, geprueft: false, uebersprungen: true };
        temp = s.ordner + '.status-' + process.pid;
        try { await krypto.entschluessleDatei(s.ordner, temp, passwort); }
        catch (e) { return { defekt: true, geprueft: true, grund: 'Passwort falsch oder Datei beschaedigt' }; }
        arbeitsDatei = temp;
      }
      const eintraegeZip = zip.listeZip(arbeitsDatei);
      const manifestBuf = await zip.leseZipEintrag(arbeitsDatei, 'manifest.json');
      if (!manifestBuf) return { defekt: true, geprueft: true, grund: 'Manifest fehlt' };
      let manifest = null;
      try { manifest = JSON.parse(manifestBuf.toString('utf8')); }
      catch (e) { return { defekt: true, geprueft: true, grund: 'Manifest unlesbar' }; }
      const soll = Array.isArray(manifest && manifest.dateien) ? manifest.dateien : [];
      const probe = await zip.pruefeZipDatei(arbeitsDatei, soll);
      if (!probe.ok) return { defekt: true, geprueft: true, grund: probe.fehler };
      const sollNamen = new Set(soll.map(d => path.basename(String(d.name || ''))));
      const unbekannt = eintraegeZip.find(e => {
        const bn = path.basename(String(e.name || ''));
        return bn !== 'manifest.json' && !sollNamen.has(bn);
      });
      if (unbekannt) return { defekt: true, geprueft: true, grund: 'Eintrag nicht im Manifest: ' + unbekannt.name };
      return { defekt: false, geprueft: true };
    } finally {
      if (temp) { try { fs.unlinkSync(temp); } catch (e) { /* egal */ } }
    }
  } catch (e) {
    return { defekt: true, geprueft: true, grund: e.message, name };
  }
}

// Die neueste Sicherung pruefen und das Ergebnis merken. Wird beim
// Start einmal aufgerufen; backup:status prueft nicht erneut.
async function pruefeNeuesteSicherung(opts) {
  const o = opts || {};
  const passwort = o.passwort || '';
  const alle = liste();
  const neueste = alle.length ? alle[alle.length - 1] : null;
  if (!neueste) {
    _letztePruefung = { schluessel: '', defekt: false, defektName: null, geprueft: false };
    return { ok: true, anzahl: 0, letzteMs: null, letzteName: null, alterTage: null, defekt: false, defektName: null, geprueft: false };
  }
  const r = await pruefeEintragSicherung(neueste, passwort);
  _letztePruefung = {
    schluessel: statusSchluessel(neueste),
    defekt: !!r.defekt,
    defektName: r.defekt ? String(neueste.name || '') : null,
    geprueft: !!r.geprueft,
  };
  if (r.defekt) {
    log.logHinweis('backup', 'Neueste Sicherung defekt: ' + String(neueste.name || '')
      + (r.grund ? ' (' + r.grund + ')' : ''));
  }
  return { ok: true, ...status() };
}

function planeStartPruefung(opts) {
  const o = opts || {};
  const delayMs = Number.isFinite(Number(o.delayMs)) ? Math.max(0, Number(o.delayMs)) : 20000;
  const timer = setTimeout(() => {
    pruefeNeuesteSicherung(o).catch(e => log.trotz(e, 'backup.startpruefung'));
  }, delayMs);
  if (timer && typeof timer.unref === 'function') timer.unref();
  return timer;
}

function status() {
  const alle = liste();
  const neueste = alle.length ? alle[alle.length - 1] : null;
  const schluessel = statusSchluessel(neueste);
  const passend = !!schluessel && _letztePruefung.schluessel === schluessel;
  const defekt = !!(passend && _letztePruefung.defekt);
  const letzteMs = neueste ? Number(neueste.zeit) : null;
  return {
    anzahl: alle.length,
    letzteMs,
    letzteName: neueste ? String(neueste.name || '') : null,
    alterTage: letzteMs !== null ? Math.max(0, Math.floor((Date.now() - letzteMs) / (24 * 3600 * 1000))) : null,
    defekt,
    defektName: defekt ? (_letztePruefung.defektName || (neueste ? String(neueste.name || '') : null)) : null,
    geprueft: !!(passend && _letztePruefung.geprueft),
    cloudPfad: istCloudPfad(basisPfad()),
  };
}

// ============================================================
// Sicherungsliste fuer den Export (backup:exportListe)
// ============================================================
function listeFuerExport() {
  return liste()
    .slice()
    .sort((a, b) => Number(b.zeit) - Number(a.zeit))
    .map(s => ({
      name: String(s.name || ''),
      groesse: Number(s.groesse) || 0,
      datum: new Date(Number(s.zeit) || 0).toISOString(),
      typ: istAutomatischeSicherung(s) ? 'auto' : 'manuell',
      verschluesselt: istSicherungVerschluesselt(s),
    }));
}

function exportDaten() {
  return {
    typ: 'gw2-tool-sicherungen',
    version: 1,
    exportiert: new Date().toISOString(),
    sicherungen: listeFuerExport(),
  };
}

module.exports = {
  istCloudPfad, istCloudSperre, vorschau,
  istWencSicherung, istPasswortVerschluesselt,
  erstelleOrdner, erstelleZip, liste, profileListe, wiederherstellen,
  automatischeSicherung, speicherplatz, basisPfad, raeumeTempAuf,
  erlaube, quellErlaubt,
  sichereFallsNoetig, geplanteSicherung, starteZeitplan, stoppeZeitplan,
  pruefeSicherungen,
  holeAufbewahrung, raeumeAutomatischeAuf,
  raeumeAuf: raeumeAutomatischeAuf, aufraeumen: raeumeAutomatischeAuf,
  pruefeNeuesteSicherung, planeStartPruefung, status,
  listeFuerExport, exportDaten,
  MAX_AUTOSICHERUNGEN, KLEINE_DATEIEN,
};
