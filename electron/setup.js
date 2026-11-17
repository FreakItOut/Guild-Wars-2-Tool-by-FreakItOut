// ============================================================
// Einrichtungsassistent: Suche nach dem Spiel
// ============================================================
// Beim ersten Start weiss das Tool noch nicht, wo Guild Wars 2
// installiert ist. Der Assistent sucht die exe-Datei und schlaegt die
// Fundorte vor.
//
// Gesucht wird in den ueblichen Orten:
//   <Laufwerk>:\Guild Wars 2\Gw2-64.exe
//   <Laufwerk>:\Program Files\Guild Wars 2\Gw2-64.exe
//   <Laufwerk>:\Program Files (x86)\ArenaNet\Gw2\Gw2-64.exe
//   <Laufwerk>:\Program Files (x86)\Steam\steamapps\common\Guild Wars 2\Gw2-64.exe
//   <Laufwerk>:\Program Files\Epic Games\Guild Wars 2\Gw2-64.exe
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

// Die exe-Datei, nach der gesucht wird.
//
// Wichtig: es gibt zwei. Der 32-Bit-Client heisst "Gw2.exe", der
// 64-Bit "Gw2-64.exe". Wer noch den alten Client hat, wurde bisher
// gar nicht gefunden.
const EXE_NAME = 'Gw2-64.exe';
const EXE_NAME_ALT = 'Gw2.exe';

// Verzeichnisse auf jedem Laufwerk, in denen GW2 liegen kann.
//
// Wichtig: die echten Installationsorte fehlten hier - ArenaNet legt
// unter "Program Files (x86)\ArenaNet\Gw2" ab, Steam unter
// "Steam\steamapps\common\Guild Wars 2", Epic unter
// "Epic Games\Guild Wars 2". Die App unterstuetzt -provider Steam
// und Epic, fand die Installationen aber nicht.
const MUSTER = [
  'Guild Wars 2',
  'Program Files\\Guild Wars 2',
  'Program Files (x86)\\Guild Wars 2',
  'Games\\Guild Wars 2',
  'Gw2',
  // ArenaNet (Standard-Installation)
  'Program Files (x86)\\ArenaNet\\Gw2',
  'Program Files\\ArenaNet\\Gw2',
  'ArenaNet\\Gw2',
  // Steam
  'Program Files (x86)\\Steam\\steamapps\\common\\Guild Wars 2',
  'Program Files\\Steam\\steamapps\\common\\Guild Wars 2',
  'Steam\\steamapps\\common\\Guild Wars 2',
  'SteamLibrary\\steamapps\\common\\Guild Wars 2',
  'Games\\steamapps\\common\\Guild Wars 2',
  // Epic
  'Program Files (x86)\\Epic Games\\Guild Wars 2',
  'Program Files\\Epic Games\\Guild Wars 2',
  'Epic Games\\Guild Wars 2',
];

// Die festen Laufwerke des Systems ermitteln.
//
// Ohne PowerShell geht es nicht direkt - Node kennt keine Liste der
// Laufwerke. PowerShell ist aber auf jedem Windows vorhanden. Kommt
// die Liste nicht zustande, werden die ueblichen Laufwerke geraten.
//
// Wichtig: die Liste wird zwischengespeichert. Eine CIM-Abfrage
// dauert leicht eine bis drei Sekunden - und sie wurde bei jedem
// Suchlauf mehrfach gemacht. Das haette den Assistenten sichtbar
// hängen lassen.
let _laufwerkeCache = null;

function laufwerke() {
  if (_laufwerkeCache) return Promise.resolve(_laufwerkeCache);
  return new Promise((resolve) => {
    // DriveType 2 = USB, 3 = lokale Festplatte. Netzlaufwerke
    // (DriveType 4) werden bewusst weggelassen - dort liegt GW2 nicht.
    const ps = 'Get-CimInstance Win32_LogicalDisk -Filter "DriveType=2 OR DriveType=3" '
      + '| Select-Object -ExpandProperty DeviceID';
    try {
      execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps],
        { windowsHide: true, timeout: 5000, encoding: 'utf8' },
        (err, stdout) => {
          if (err) { _laufwerkeCache = standardLaufwerke(); resolve(_laufwerkeCache); return; }
          const liste = String(stdout || '')
            .split(/\r?\n/).map(s => s.trim().toUpperCase())
            .filter(s => /^[A-Z]:$/.test(s));
          _laufwerkeCache = liste.length ? liste : standardLaufwerke();
          resolve(_laufwerkeCache);
        });
    } catch (e) {
      _laufwerkeCache = standardLaufwerke();
      resolve(_laufwerkeCache);
    }
  });
}

// Die Laufwerke, auf denen GW2 am ehesten liegt.
function standardLaufwerke() {
  return ['C:', 'D:', 'E:', 'F:'];
}

// Nach Gw2-64.exe suchen.
//
// Rueckgabe: { gefunden: [...], pfad: '...' oder '' }
// "gefunden" enthaelt alle Treffer, "pfad" den wahrscheinlichsten:
// der eingestellte, falls es ihn noch gibt, sonst der erste Treffer.
async function findeGw2Exe(configPath) {
  const gefunden = [];

  // 1. Der eingestellte Pfad - wenn die Datei noch da ist, ist er der
  //    richtige (der Nutzer hat ihn ja selbst gewaehlt).
  if (configPath) {
    try { if (fs.existsSync(configPath)) gefunden.push(configPath); }  catch (e) { /* existsSync wirft praktisch nie */ }
  }

  // 2. Die ueblichen Orte auf allen Laufwerken.
  const scheiben = await laufwerke();
  for (const lw of scheiben) {
    for (const muster of MUSTER) {
      for (const exe of [EXE_NAME, EXE_NAME_ALT]) {
        const p = path.join(lw + '\\', muster, exe);
        try { if (fs.existsSync(p)) gefunden.push(p); }  catch (e) { /* existsSync wirft praktisch nie */ }
      }
    }
  }

  // 3. Der Pfad, der neben der Local.dat liegt - dort ist GW2
  //    installiert, auch wenn es in einem ganz anderen Ordner liegt.
  //    Die Local.dat findet sich im Benutzerordner (Dokumente oder
  //    AppData), der Pfad dorthin laesst sich aber nicht zurueckrechnen.
  //
  //    Stattdessen: der erste gefundene Treffer genuegt.

  // Ohne Dopplungen
  const einmalig = [];
  for (const p of gefunden) if (!einmalig.includes(p)) einmalig.push(p);

  // Findet die schnelle Suche nichts, wird die Wurzel aller Laufwerke
  // durchsucht. GW2 liegt nicht immer in einem der bekannten Ordner -
  // dann findet die Suche sonst gar nichts.
  if (!einmalig.length) {
    for (const p of await findeTief()) {
      if (!einmalig.includes(p)) einmalig.push(p);
    }
  }

  return {
    gefunden: einmalig,
    pfad: configPath && einmalig.includes(configPath) ? configPath : (einmalig[0] || ''),
  };
}

// Alle Verzeichnisse eines Laufswerks, in denen GW2 liegen koennte -
// fuer die ausfuehrliche Suche, falls die schnelle nichts findet.
//
// Wichtig: vorher wurden nur die direkten Kinder der Laufwerkswurzel
// geprueft. Die echten Installationsorte liegen aber drei bis vier
// Ebenen tief (Program Files\Steam\steamapps\common\Guild Wars 2).
// Deshalb wird jetzt eine echte Tiefensuche gemacht - mit einer
// Grenze, damit sie nicht ewig laeuft.
const SUCHE_TIEFE = 5;

async function findeTief() {
  const treffer = [];
  const scheiben = await laufwerke();
  // Wichtig: der Zaehler begrenzt die Suche. Ohne Grenze lief sie
  // auf grossen Laufwerken ueber Minuten - und blockierte dabei den
  // Hauptprozess.
  const zaehler = { n: 0 };
  for (const lw of scheiben) {
    await sucheVerzeichnis(lw + '\\', 0, treffer, zaehler);
    if (zaehler.n >= SUCHE_MAX_ORDNER) break;
  }
  return treffer;
}

// Eine Ebene tiefer suchen.
//
// Wichtig: die Verzeichnisse werden asynchron gelesen. Vorher standen
// hier readdirSync und existsSync - die Suche blockierte den
// Hauptprozess (Fenster, Tray und der Welt-Boss-Waelter reagierten
// nicht mehr) und der Nutzer bekam "Programm antwortet nicht".
//
// Zusaetzlich wird nach jedem Ordner kurz nach Luft geschnappt, damit
// die Oberflaeche dazwischen zeichnen kann.
const SUCHE_MAX_ORDNER = 20000;

async function sucheVerzeichnis(ordner, tiefe, treffer, zaehler) {
  if (tiefe > SUCHE_TIEFE) return;
  if (zaehler.n >= SUCHE_MAX_ORDNER) return;
  let eintraege = [];
  try { eintraege = await fs.promises.readdir(ordner, { withFileTypes: true }); }
  catch (e) { return; }
  for (const e of eintraege) {
    if (!e.isDirectory()) continue;
    zaehler.n++;
    if (zaehler.n >= SUCHE_MAX_ORDNER) return;
    // Systemordner ueberspringen - da ist GW2 nicht, und die Suche
    // wuerde sich dort festbeissen.
    const name = e.name.toLowerCase();
    if (name === 'windows' || name === '$recycle.bin' || name === 'system volume information') continue;
    const p = path.join(ordner, e.name);
    for (const exe of [EXE_NAME, EXE_NAME_ALT]) {
      const ziel = path.join(p, exe);
      try { if (await fs.promises.access(ziel).then(() => true, () => false)) treffer.push(ziel); }
      catch (err) { /* nicht lesbar - weiter */ }
    }
    await sucheVerzeichnis(p, tiefe + 1, treffer, zaehler);
    // Kurz Luft holen - sonst blockiert die Suche die Oberflaeche
    // wieder fuer ganze Ordnerketten.
    await new Promise(r => setImmediate(r));
  }
}

// ============================================================
// Blish HUD suchen (optional)
// ============================================================
// Blish HUD legt sich standardmaessig in den Dokumenten-Ordner
// ab. Der Pfad wird fuer den Assistenten gebraucht - Blish ist
// aber freiwillig, der Assistent kommt auch ohne zurecht.
const BLISH_NAME = 'Blish HUD.exe';

async function findeBlishExe(configPath) {
  const gefunden = [];
  const os = require('os');
  const heim = os.homedir();

  // 1. Der eingestellte Pfad
  if (configPath) {
    try { if (fs.existsSync(configPath)) gefunden.push(configPath); }  catch (e) { /* existsSync wirft praktisch nie */ }
  }

  // 2. Die ueblichen Orte
  const orte = [
    path.join(heim, 'Documents', 'Blish.HUD', BLISH_NAME),
    path.join(heim, 'Documents', 'Blish HUD', BLISH_NAME),
    path.join(heim, 'AppData', 'Local', 'Blish HUD', BLISH_NAME),
  ];
  for (const p of orte) {
    try { if (fs.existsSync(p)) gefunden.push(p); }  catch (e) { /* existsSync wirft praktisch nie */ }
  }

  // 3. In den Wurzelverzeichnissen der Laufwerke
  const scheiben = await laufwerke();
  for (const lw of scheiben) {
    for (const ordner of ['Blish.HUD', 'Blish HUD', 'BlishHUD']) {
      const p = path.join(lw + '\\', ordner, BLISH_NAME);
      try { if (fs.existsSync(p)) gefunden.push(p); }  catch (e) { /* existsSync wirft praktisch nie */ }
    }
  }

  const einmalig = [];
  for (const p of gefunden) if (!einmalig.includes(p)) einmalig.push(p);

  return {
    gefunden: einmalig,
    pfad: configPath && einmalig.includes(configPath) ? configPath : (einmalig[0] || ''),
  };
}

const STEAM_NAME = 'steam.exe';

// Nach steam.exe suchen.
async function findeSteamExe() {
  const orte = [
    'C:\\Program Files (x86)\\Steam',
    'C:\\Program Files\\Steam',
    'C:\\Steam',
    'D:\\Steam',
    'D:\\SteamLibrary',
  ];
  for (const ordner of orte) {
    const p = path.join(ordner, STEAM_NAME);
    try { if (fs.existsSync(p)) return p; } catch (e) { /* weiter */ }
  }
  // Suche in den Laufwerken
  const scheiben = await laufwerke();
  for (const lw of scheiben) {
    const p = path.join(lw + '\\', 'Steam', STEAM_NAME);
    try { if (fs.existsSync(p)) return p; } catch (e) { /* weiter */ }
    const p2 = path.join(lw + '\\', 'Program Files (x86)', 'Steam', STEAM_NAME);
    try { if (fs.existsSync(p2)) return p2; } catch (e) { /* weiter */ }
    const p3 = path.join(lw + '\\', 'Program Files', 'Steam', STEAM_NAME);
    try { if (fs.existsSync(p3)) return p3; } catch (e) { /* weiter */ }
  }
  return '';
}

module.exports = { findeGw2Exe, findeTief, findeBlishExe, findeSteamExe, laufwerke, EXE_NAME, BLISH_NAME, STEAM_NAME };
