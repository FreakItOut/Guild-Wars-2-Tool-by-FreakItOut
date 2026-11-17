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
const { loadConfig, dataDirPath, profileDirPath } = require('./config');
const zip = require('./zip');
const krypto = require('./backup-krypto');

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
  const ext = path.extname(name);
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
async function erstelleZip(mitProfilen, automatisch, passwort) {
  const ziel = freierPfad(basisPfad(), (automatisch ? 'auto-' : '') + zeitStempel() + '.zip');
  fs.mkdirSync(path.dirname(ziel), { recursive: true });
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
            werkzeug: "FreakItOut's GW2 Tool",
            version: werkzeugVersion(),
            erstellt: new Date().toISOString(),
            mitProfilen: !!mitProfilen,
            verschluesselt: !!passwort,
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
    } else {
      fs.renameSync(klar, ziel);
    }
    return {
      ok: true, ordner: ziel, art: 'zip', dateien: r.dateien - 1,
      bytes, groesse: fs.statSync(ziel).size, automatisch: !!automatisch,
      verschluesselt: !!passwort,
    };
  } finally {
    try { if (fs.existsSync(klar)) fs.unlinkSync(klar); } catch (e) { /* egal */ }
  }
}

// Die Profilnamen in einer Sicherung (fuer "nur dieses Konto").
async function profileListe(datei, passwort) {
  try {
    const ziel = path.resolve(String(datei || ''));
    const basis = path.resolve(basisPfad());
    if (ziel !== basis && !ziel.startsWith(basis + path.sep)) {
      return { ok: false, fehler: 'das ist keine Sicherung dieses Programms' };
    }
    const verschluesselt = krypto.istDateiVerschluesselt(ziel);
    let arbeitsDatei = ziel;
    let temp = '';
    if (verschluesselt) {
      if (!passwort) return { ok: true, verschluesselt: true, profile: [] };
      temp = ziel + '.liste-' + process.pid;
      try { await krypto.entschluessleDatei(ziel, temp, passwort); }
      catch (e) { return { ok: false, fehler: 'passwort-falsch', code: 'PASSWORT_FALSCH' }; }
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
      return { ok: true, verschluesselt, profile };
    } finally {
      if (temp) { try { fs.unlinkSync(temp); } catch (e) { /* egal */ } }
    }
  } catch (e) {
    return { ok: false, fehler: e.message };
  }
}

// Alle Sicherungen auflisten.
//
// Wichtig: nach "zeit" sortiert - die neueste steht hinten. So
// nimmt der Wiederherstellen-Knopf ohne Auswahl automatisch die
// neueste Sicherung.
function liste() {
  const basis = basisPfad();
  const out = [];
  try {
    if (!fs.existsSync(basis)) return out;
    for (const n of fs.readdirSync(basis)) {
      const p = path.join(basis, n);
      try {
        const st = fs.statSync(p);
        if (st.isDirectory()) {
          out.push({ ordner: p, name: n, zeit: st.mtimeMs, art: 'ordner', groesse: ordnerGroesse(p) });
        } else if (/\.zip$/i.test(n)) {
          let verschluesselt = false;
          try {
            const fd = fs.openSync(p, 'r');
            try {
              const kopf = Buffer.alloc(krypto.MAGIC.length);
              fs.readSync(fd, kopf, 0, kopf.length, 0);
              verschluesselt = krypto.istVerschluesselt(kopf);
            } finally { fs.closeSync(fd); }
          } catch (e) { /* nicht lesbar - dann eben ohne Angabe */ }
          out.push({ ordner: p, name: n, zeit: st.mtimeMs, art: 'zip', groesse: st.size, verschluesselt });
        }
      } catch (e) { /* nicht lesbar */ }
    }
  } catch (e) { /* der Ordner fehlt */ }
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

// Einen Eintrag aus der ZIP in eine Datei schreiben. Erst in eine
// temporaere Datei, dann umbenennen - ein Abbruch darf keine halbe
// Local.dat hinterlassen.
async function schreibeEintrag(zipDatei, eintrag, zielPfad) {
  const tmp = zielPfad + '.' + process.pid + '.tmp';
  const aus = fs.createWriteStream(tmp);
  try {
    await zip.stromEintrag(zipDatei, eintrag, d => { aus.write(d); });
    await new Promise((res, rej) => {
      aus.on('finish', res);
      aus.on('error', rej);
      aus.end();
    });
    try { fs.renameSync(tmp, zielPfad); }
    catch (e) {
      try { if (fs.existsSync(zielPfad)) fs.unlinkSync(zielPfad); } catch (e2) { /* egal */ }
      fs.renameSync(tmp, zielPfad);
    }
  } catch (e) {
    try { aus.destroy(); } catch (e2) { /* egal */ }
    try { fs.unlinkSync(tmp); } catch (e2) { /* egal */ }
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
  if (ziel !== basis && !ziel.startsWith(basis + path.sep)) {
    return { ok: false, fehler: 'das ist keine Sicherung dieses Programms' };
  }
  if (!fs.existsSync(ziel)) return { ok: false, fehler: 'die Sicherung gibt es nicht mehr' };

  // Die aktuelle Config noch sichern - falls die Wiederherstellung
  // das Falsche war.
  const jetzt = path.join(dataDirPath(), 'config.json');
  try {
    if (fs.existsSync(jetzt)) fs.copyFileSync(jetzt, jetzt + '.vor-wiederherstellung');
  } catch (e) { /* das Extra ist optional */ }

  let dateien = 0;
  let profile = 0;

  if (/\.zip$/i.test(ziel)) {
    // Aus der ZIP-Datei. Verschluesselte Sicherungen werden zuerst in
    // eine temporaere ZIP entpackt - das passiert streamend.
    let arbeitsDatei = ziel;
    let tempZip = '';
    try {
      if (krypto.istDateiVerschluesselt(ziel)) {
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
      if (manifest && Array.isArray(manifest.dateien)) {
        const probe = await zip.pruefeZipDatei(arbeitsDatei, manifest.dateien);
        if (!probe.ok) {
          return { ok: false, fehler: 'die Sicherung ist beschaedigt: ' + probe.fehler, code: 'MANIFEST' };
        }
      }

      // Nur ein Profil zurueckspielen: die Config und die anderen
      // Konten bleiben unberuehrt.
      const gewaehlt = nurProfil ? path.basename(String(nurProfil)) : '';
      if (gewaehlt) {
        if (!/\.dat(\.bak)?$/i.test(gewaehlt)) {
          return { ok: false, fehler: 'das ist keine Profildatei' };
        }
        const treffer = eintraege.find(e => path.basename(e.name) === gewaehlt);
        if (!treffer) {
          return { ok: false, fehler: 'das Profil ist nicht in der Sicherung: ' + gewaehlt };
        }
        try {
          fs.mkdirSync(profileDirPath(), { recursive: true });
          await schreibeEintrag(arbeitsDatei, treffer, path.join(profileDirPath(), gewaehlt));
          return {
            ok: true, ordner: ziel, dateien: 0, profile: 1,
            nurProfil: true, geprueft: !!manifest,
          };
        } catch (e) {
          return { ok: false, fehler: 'das Profil konnte nicht geschrieben werden: ' + e.message };
        }
      }

      for (const e of eintraege) {
        const name = path.basename(e.name);
        if (!name || name === 'manifest.json') continue;
        if (/\.dat(\.bak)?$/i.test(name)) {
          try {
            fs.mkdirSync(profileDirPath(), { recursive: true });
            await schreibeEintrag(arbeitsDatei, e, path.join(profileDirPath(), name));
            profile++;
          } catch (e2) { /* das Ziel ist nicht schreibbar */ }
          continue;
        }
        if (!KLEINE_DATEIEN.includes(name)) continue;
        try {
          await schreibeEintrag(arbeitsDatei, e, path.join(dataDirPath(), name));
          dateien++;
        } catch (e2) { /* nicht schreibbar */ }
      }
      return { ok: true, ordner: ziel, dateien, profile, geprueft: !!manifest };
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
    // Gab es heute schon eine? Dann nichts tun.
    const vonHeute = vorhanden.filter(n => n.indexOf(heute) >= 0);
    if (vonHeute.length) return { ok: true, uebersprungen: true };
    const r = await erstelleZip(false, true);
    // Und die Zahl begrenzen. Die Einstellung steht in der Config,
    // damit der Nutzer sie ohne neuen Build aendern kann.
    let max = MAX_AUTOSICHERUNGEN;
    try {
      const n = Number(loadConfig().backupAutoKeep);
      if (Number.isFinite(n) && n >= 1 && n <= 30) max = Math.round(n);
    } catch (e) { /* dann gilt der Standard */ }
    const autos = liste().filter(s => s.name.indexOf('auto-') === 0);
    for (let i = 0; i < autos.length - max; i++) {
      try { fs.unlinkSync(autos[i].ordner); } catch (e) { /* nicht erreichbar */ }
    }
    return r;
  } catch (e) {
    return { ok: false, fehler: e.message };
  }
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

module.exports = {
  erstelleOrdner, erstelleZip, liste, profileListe, wiederherstellen,
  automatischeSicherung, speicherplatz, basisPfad,
  MAX_AUTOSICHERUNGEN, KLEINE_DATEIEN,
};
