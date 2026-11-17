// ============================================================
// Beenden der App
// ============================================================
// Ausgelagert aus main.js. Hier steht alles, was beim Beenden
// wichtig ist: die Sperre fuer den Datenordner und die Rueckfrage,
// wenn GW2 noch laeuft.
const fs = require('fs');
const path = require('path');
const { tMain } = require('./i18n');
// Zentrales Protokoll fuer Fehler, die frueher still
// verschluckt wurden.
const log = require('./logging');


// Die Sperrdatei im Datenordner.
//
// Wichtig: die Einzelsperre von Electron haengt am userData-Ordner.
// Zwei portable Kopien teilen sich diesen Ordner - die zweite startet
// gar nicht, sondern holt nur das Fenster der ersten nach vorne. Der
// Nutzer glaubt, die zweite Kopie zu benutzen, arbeitet aber mit
// deren Konten und Profilen.
//
// Deshalb gibt es zusaetzlich diese Sperre im Datenordner selbst.
const SPERRE_DATEI = '.gw2-sperre';

function pruefeDatenSperre(datenOrdner) {
  const datei = path.join(datenOrdner, SPERRE_DATEI);
  try {
    fs.mkdirSync(datenOrdner, { recursive: true });
  } catch (e) { /* der Ordner gibt es schon */ }
  // Ist die Sperre von einem Prozess, der nicht mehr lebt? Dann ist
  // sie alt (der Rechner wurde ausgeschaltet, oder das Tool wurde
  // gekillt). Sonst wuerde das Tool sich nicht mehr starten lassen.
  try {
    const roh = fs.readFileSync(datei, 'utf8').trim();
    const teile = roh.split('|');
    const pid = Number(teile[0]) || 0;
    const pfad = (teile[1] || '').trim();
    if (pid && pid !== process.pid) {
      let lebt = true;
      try { process.kill(pid, 0); } catch (e) { lebt = (e && e.code === 'EPERM'); }
      // Wichtig: gehoert die PID zu einem anderen Programm, ist
      // die Sperre nicht mehr von uns - dann wird sie entfernt.
      const fremd = lebt && pfad && pfad !== String(process.execPath || '');
      if (!lebt || fremd) fs.unlinkSync(datei);
    }
  } catch (e) { /* keine oder unlesbare Sperre - dann einfach anlegen */ }
  try {
    // 'wx' schlaegt fehl, wenn die Datei schon da ist.
    // Wichtig: nicht nur die PID, sondern auch der Pfad der EXE.
    // Windows vergibt PIDs wieder - nach einem Neustart kann die
    // alte PID zu einem Fremdprozess gehoeren. Dann hat das Tool
    // dauerhaft geblockt, obwohl es diese Instanz gar nicht gibt.
    const inhalt = String(process.pid) + '|' + String(process.execPath || '');
    fs.writeFileSync(datei, inhalt, { flag: 'wx' });
    return { ok: true, datei };
  } catch (e) {
    return { ok: false, datei };
  }
}

function loeseDatenSperre(datenOrdner) {
  try {
    const datei = path.join(datenOrdner, SPERRE_DATEI);
    if (fs.existsSync(datei)) fs.unlinkSync(datei);
  } catch (e) { /* egal */ }
}

// Die Caches des eingebetteten Browsers aufraeumen.
//
// Wichtig: Electron raeumt die nie auf. Nach ein paar Wochen sind
// das hunderte MB - und die liegen im portablen Ordner, den der
// Nutzer mitnimmt oder auf eine Festplatte kopiert.
//
// Wichtig: die Partitions bleiben. Dort liegen die Cookies der
// eingebetteten Webseiten - ohne sie waere bei jedem Web-Reiter
// die Anmeldung weg.
const CACHE_ORDNER = [
  'Cache', 'Code Cache', 'GPUCache', 'DawnGraphiteCache',
  'DawnWebGPUCache', 'blob_storage', 'Shadercache', 'Crashpad',
];

function raeumeCache(datenOrdner) {
  let entfernt = 0;
  let bytes = 0;
  const ordner = [];
  for (const name of CACHE_ORDNER) ordner.push(name);
  // Wichtig: auch die Caches der Web-Partitions.
  //
  // Die eingebetteten Webseiten haben je eine eigene Partition mit
  // einem eigenen Cache. Ohne das waeren das nach ein paar
  // Wochen hunderte MB im portablen Ordner.
  try {
    const partDir = path.join(datenOrdner, 'Partitions');
    if (fs.existsSync(partDir)) {
      for (const p of fs.readdirSync(partDir)) {
        for (const name of CACHE_ORDNER) {
          ordner.push(path.join('Partitions', p, name));
        }
      }
    }
  } catch (e) { /* kein Partitions-Ordner - dann eben nicht */ }
  for (const name of ordner) {
    const p = path.join(datenOrdner, name);
    try {
      if (!fs.existsSync(p)) continue;
      bytes += ordnerGroesse(p);
      fs.rmSync(p, { recursive: true, force: true });
      entfernt++;
    } catch (e) { /* gesperrt oder nicht erreichbar - dann eben nicht */ }
  }
  return { entfernt, bytes };
}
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

function registriereBeenden(ctx) {
  const { launches, loadConfig, saveConfig, dialog, app, logToRenderer, beendeVerwaisteBlishHuds } = ctx;
  // Der Datenordner - dort liegen die Caches des eingebetteten
  // Browsers.
  const datenOrdner = (ctx && ctx.datenOrdner) || null;
  let beendeGefragt = false;

  // Beim Beenden fragen, wenn noch GW2 laeuft.
  //
  // Wichtig: die Profilsicherung haengt am exit-Handler des
  // GW2-Prozesses. Beendet der Nutzer das Tool, waehrend GW2 laeuft,
  // wird das Profil NICHT gesichert - und beim naechsten Start legt
  // das alte Profil das Local.dat wieder ueber. Alles aus dieser
  // Sitzung (Charakter, Einstellungen) waere weg.
  app.on('before-quit', (event) => {
    if (beendeGefragt) return;
    const laufend = [...launches.values()].filter(l => l && l.gw2 && !l.gw2.killed);
    if (!laufend.length) return;
    beendeGefragt = true;
    event.preventDefault();
    let antwort = 1;
    try {
      antwort = dialog.showMessageBoxSync({
        type: 'warning',
        buttons: [tMain('quit.quit'), tMain('quit.cancel')],
        defaultId: 1,
        cancelId: 1,
        title: tMain('quit.gw2RunningTitle'),
        message: tMain('quit.gw2Running'),
        detail: tMain('quit.gw2RunningDetail'),
      });
    } catch (e) { antwort = 0; }
    if (antwort !== 0) { beendeGefragt = false; return; }
    // Die PID nicht stehen lassen - sie wuerde den naechsten Start
    // blockieren, obwohl kein GW2 mehr laeuft.
    try {
      const cfg = loadConfig();
      let geaendert = false;
      for (const acc of cfg.accounts || []) {
        if (acc.lastPid) { acc.lastPid = 0; geaendert = true; }
      }
      if (geaendert) saveConfig(cfg);
    }  catch (e) { log.trotz(e, 'quit.cache'); }
    try { if (logToRenderer) logToRenderer('', 'Das Tool wurde bei laufendem GW2 beendet.'); }  catch (e) { log.trotz(e, 'quit.cache'); }
    // Wichtig: die Blish-HUDs beenden, deren GW2 schon weg ist.
    // Sonst bleiben sie als Waisenprozesse zurueck - und beim
    // naechsten Start schreiben sie ihr altes Profil zurueck.
    try { if (beendeVerwaisteBlishHuds) beendeVerwaisteBlishHuds(); }  catch (e) { log.trotz(e, 'quit.beenden'); }
    app.quit();
  });

  // Und noch einmal beim endgueltigen Beenden: GW2 kann in der
  // Zwischenzeit gestorben sein - dann gehoert das Blish jetzt auch.
  app.on('will-quit', () => {
    // Den Browser-Cache aufraeumen. Das Fenster ist zu dieser
    // Zeit schon zu - die Dateien sind also nicht mehr belegt.
    try {
      const r = raeumeCache(datenOrdner);
      if (r.entfernt) logToRenderer('', 'Cache aufgeraeumt: ' + r.entfernt + ' Ordner');
    } catch (e) { /* egal */ }
    try { if (beendeVerwaisteBlishHuds) beendeVerwaisteBlishHuds(); }  catch (e) { log.trotz(e, 'quit.beenden'); }
  });
}

module.exports = { pruefeDatenSperre, loeseDatenSperre, registriereBeenden, raeumeCache, SPERRE_DATEI };
