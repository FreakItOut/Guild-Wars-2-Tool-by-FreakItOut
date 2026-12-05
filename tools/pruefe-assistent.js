// ============================================================
// Prueft den Einrichtungsassistenten
// ============================================================
// Laeuft mit einer leeren Config - so wie nach der ersten
// Installation. Der Assistent muss sich von selbst oeffnen, das
// Spiel finden, Blish HUD anbieten, das Konto anlegen, den
// Anmelde-Knopf einmessen und GW2 im Einrichtungsmodus starten.
if (!process.versions.electron) {
  console.log('Dieses Skript braucht Electron: electron tools/pruefe-assistent.js');
  process.exit(2);
}

const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const fehler = [];
// Fuer die Frage "ist GW2 auf diesem Rechner ueberhaupt installiert?".
// Auf dem CI-Runner ist es das nicht - dort darf der Test nicht daran
// scheitern, sondern muss den Rest des Assistenten mit der Attrappe
// weiterpruefen (siehe unten).
const setup = require(path.join(wurzel, 'electron', 'setup.js'));

function pruef(was, ok, extra) {
  console.log((ok ? '  OK   ' : '  FEHL ') + was + (extra ? '  [' + extra + ']' : ''));
  if (!ok) fehler.push(was + (extra ? ' [' + extra + ']' : ''));
}

// Eine Pruefung, die auf diesem Rechner nicht sinnvoll ist (keine
// Installation vorhanden). Sie zaehlt nicht als Fehler, wird aber
// sichtbar als uebersprungen protokolliert.
function uebersprungen(was, grund) {
  console.log('  OK   (uebersprungen) ' + was + ': ' + grund);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gw2setup-'));
const datenDir = path.join(tmp, 'tool');
fs.mkdirSync(datenDir, { recursive: true });
process.env.PORTABLE_EXECUTABLE_DIR = datenDir;
process.env.APPDATA = tmp;

// Attrappe statt GW2 (cmd.exe beendet sich von selbst).
const attrappe = process.env.ComSpec || 'C:\\Windows\\System32\\cmd.exe';

// Eine leere Config - wie nach der ersten Installation.
fs.writeFileSync(path.join(datenDir, 'config.json'), JSON.stringify({
  gw2Exe: '', extraArgs: '', blishExe: '', launchBlish: false,
  accounts: [], setupDone: false,
}, null, 2), 'utf8');

require(path.join(wurzel, 'electron', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 4000));
  const fenster = BrowserWindow.getAllWindows()[0];
  if (!fenster) { console.log('Kein Fenster'); app.exit(1); return; }
  fenster.webContents.on('console-message', (_e, _l, msg) => {
    if (/Error|Exception|undefined is not/i.test(msg)) console.log('  RENDERER: ' + msg);
  });

  const auswerten = (code) => fenster.webContents.executeJavaScript(code);

  console.log('--- Der Assistent muss sich von selbst oeffnen ---');
  let z = JSON.parse(await auswerten(`JSON.stringify({
    offen: !document.getElementById('setupModal').classList.contains('hidden'),
    sichtbarerSchritt: [...document.querySelectorAll('#setupModal .setup-step')]
      .filter(e => !e.classList.contains('hidden')).map(e => e.dataset.step),
    fortschritt: (document.getElementById('setupProgress')||{}).textContent || '',
    sprache: (document.getElementById('setupLang')||{}).value || '',
    optionen: [...(document.getElementById('setupLang')||{options:[]}).options]
      .map(o => o.value),
  })`));
  pruef('der Assistent ist offen', z.offen === true);
  pruef('Schritt 1 wird angezeigt', JSON.stringify(z.sichtbarerSchritt) === '["1"]',
    JSON.stringify(z.sichtbarerSchritt));
  pruef('es gibt eine Sprachauswahl', JSON.stringify(z.optionen) === '["de","en"]',
    JSON.stringify(z.optionen));
  pruef('die Sprachauswahl zeigt die aktuelle Sprache',
    z.sprache === 'de' || z.sprache === 'en', z.sprache);
  // Die Sprache merken und am Ende wiederherstellen - der Test soll
  // die Einstellung des Nutzers nicht veraendern.
  const spracheVorher = z.sprache;
  const erwartet = spracheVorher === 'en'
    ? { titel: /Welcome/, schritt: /Find Guild Wars 2/, fortschritt: /Step 1 of 5/ }
    : { titel: /Willkommen/, schritt: /Guild Wars 2 finden/, fortschritt: /Schritt 1 von 5/ };
  pruef('der Fortschritt wird angezeigt', erwartet.fortschritt.test(z.fortschritt), z.fortschritt);

  console.log('--- Sprache umschalten ---');
  // Keine Variablen deklarieren - die Skripte laufen alle im selben
  // Kontext, ein zweites "const" waere ein Syntaxfehler.
  await auswerten(`document.getElementById('setupLang').value = 'en';
    document.getElementById('setupLang').dispatchEvent(new Event('change')); 'ok'`);
  // Wichtig: nicht nur fest warten. Unter Last (alle Oberflaechen-
  // Tests nacheinander) kann der Sprachwechsel laenger dauern; dann
  // stand hier noch "Schritt 1 von 5". Bis zu 5 Sekunden nachfassen.
  for (let i = 0; i < 25; i++) {
    await new Promise(r => setTimeout(r, 200));
    z = JSON.parse(await auswerten(`JSON.stringify({
      titel: (document.getElementById('setupTitle')||{}).textContent || '',
      schrittTitel: (document.querySelector('#setupModal .setup-step[data-step="1"] .sec-title')||{}).textContent || '',
      fortschritt: (document.getElementById('setupProgress')||{}).textContent || '',
      sprache: (document.getElementById('setupLang')||{}).value || '',
    })`));
    if (/Step 1 of 5/.test(z.fortschritt) && /Welcome/.test(z.titel)) break;
  }
  pruef('die Oberflaeche ist jetzt auf Englisch', /Welcome/.test(z.titel), z.titel);
  pruef('auch der Schritttext ist uebersetzt', /Find Guild Wars 2/.test(z.schrittTitel),
    z.schrittTitel);
  pruef('der Fortschritt ist uebersetzt', /Step 1 of 5/.test(z.fortschritt), z.fortschritt);
  // Auf die Ausgangssprache zurueck.
  await auswerten(`document.getElementById('setupLang').value = ${JSON.stringify(spracheVorher)};
    document.getElementById('setupLang').dispatchEvent(new Event('change')); 'ok'`);
  await new Promise(r => setTimeout(r, 1200));

  console.log('--- Das Spiel suchen ---');
  await auswerten(`document.getElementById('setupExeSearch').click(); 'ok'`);
  await new Promise(r => setTimeout(r, 4000));
  z = JSON.parse(await auswerten(`JSON.stringify({
    exe: (document.getElementById('setupExe')||{}).value || '',
    info: (document.getElementById('setupExeInfo')||{}).textContent || '',
  })`));
  // Auf dem CI-Runner ist Guild Wars 2 nicht installiert. Dann findet
  // die Suche nichts - das ist kein Fehler des Assistenten. Der Test
  // prueft das gegen die Hauptprozess-Suche und setzt den Pfad sonst
  // manuell auf die Attrappe, damit der restliche Ablauf (Schritte 2-5)
  // weiter geprueft wird. Ist GW2 installiert, bleibt alles wie vorher.
  let gw2Installiert = z.exe.length > 0;
  if (!gw2Installiert) {
    try {
      const r = await setup.findeGw2Exe('');
      gw2Installiert = !!(r && r.pfad);
    } catch (e) { gw2Installiert = false; }
  }
  if (!gw2Installiert) {
    uebersprungen('ein Pfad wurde gefunden', 'kein GW2 installiert - Pfad manuell gesetzt');
    uebersprungen('der Fund wird gemeldet', 'kein GW2 installiert - Pfad manuell gesetzt');
    await auswerten(`document.getElementById('setupExe').value = ${JSON.stringify(attrappe)};
      document.getElementById('setupExe').dispatchEvent(new Event('input', { bubbles: true })); 'ok'`);
  } else {
    pruef('ein Pfad wurde gefunden', z.exe.length > 0, z.exe);
    pruef('der Fund wird gemeldet', z.info.length > 0, z.info.slice(0, 80));
  }

  console.log('--- Weiter zu Schritt 2 (Blish HUD) ---');
  await auswerten(`document.getElementById('setupNext').click(); 'ok'`);
  await new Promise(r => setTimeout(r, 400));
  z = JSON.parse(await auswerten(`JSON.stringify({
    schritt: [...document.querySelectorAll('#setupModal .setup-step')]
      .filter(e => !e.classList.contains('hidden')).map(e => e.dataset.step),
  })`));
  pruef('Schritt 2 wird angezeigt', JSON.stringify(z.schritt) === '["2"]', JSON.stringify(z.schritt));
  pruef('Blish HUD ist optional', await auswerten(
    `!!document.getElementById('setupBlish') && !!document.getElementById('setupBlishSearch')`));

  console.log('--- Nach Blish HUD suchen ---');
  await auswerten(`document.getElementById('setupBlishSearch').click(); 'ok'`);
  await new Promise(r => setTimeout(r, 4000));
  z = JSON.parse(await auswerten(`JSON.stringify({
    blish: (document.getElementById('setupBlish')||{}).value || '',
    info: (document.getElementById('setupBlishInfo')||{}).textContent || '',
  })`));
  // Blish HUD ist optional und auf dem CI-Runner ebenfalls nicht
  // installiert. Dann wird der Pfad wie bei GW2 manuell auf die
  // Attrappe gesetzt - der Assistent muss trotzdem weiterlaufen.
  let blishInstalliert = z.blish.length > 0;
  if (!blishInstalliert) {
    try {
      const r = await setup.findeBlishExe('');
      blishInstalliert = !!(r && r.pfad);
    } catch (e) { blishInstalliert = false; }
  }
  if (!blishInstalliert) {
    uebersprungen('Blish HUD wurde gefunden', 'kein Blish HUD installiert - Pfad manuell gesetzt');
    uebersprungen('der Fund wird gemeldet', 'kein Blish HUD installiert - Pfad manuell gesetzt');
    await auswerten(`document.getElementById('setupBlish').value = ${JSON.stringify(attrappe)};
      document.getElementById('setupBlish').dispatchEvent(new Event('input', { bubbles: true })); 'ok'`);
  } else {
    pruef('Blish HUD wurde gefunden', z.blish.length > 0, z.blish);
    pruef('der Fund wird gemeldet', z.info.length > 0, z.info.slice(0, 80));
  }

  console.log('--- Weiter zu Schritt 3 (Konto) ---');
  await auswerten(`document.getElementById('setupNext').click(); 'ok'`);
  await new Promise(r => setTimeout(r, 400));
  z = JSON.parse(await auswerten(`JSON.stringify({
    schritt: [...document.querySelectorAll('#setupModal .setup-step')]
      .filter(e => !e.classList.contains('hidden')).map(e => e.dataset.step),
    name: (document.getElementById('setupName')||{}).value || '',
    profil: (document.getElementById('setupProfile')||{}).value || '',
  })`));
  pruef('Schritt 3 wird angezeigt', JSON.stringify(z.schritt) === '["3"]', JSON.stringify(z.schritt));
  pruef('der Kontoname ist vorbelegt', z.name.length > 0, z.name);
  pruef('der Profilname folgt dem Kontonamen', /Local - /.test(z.profil), z.profil);

  console.log('--- Weiter zu Schritt 4 (Anmelde-Knopf einmessen) ---');
  await auswerten(`document.getElementById('setupNext').click(); 'ok'`);
  await new Promise(r => setTimeout(r, 600));
  z = JSON.parse(await auswerten(`JSON.stringify({
    schritt: [...document.querySelectorAll('#setupModal .setup-step')]
      .filter(e => !e.classList.contains('hidden')).map(e => e.dataset.step),
    calibBtn: !!document.getElementById('setupCalibBtn'),
    autoStartHinweis: !!document.getElementById('setupCalibHint'),
  })`));
  pruef('Schritt 4 wird angezeigt', JSON.stringify(z.schritt) === '["4"]', JSON.stringify(z.schritt));
  pruef('der Einmessen-Knopf gibt es', z.calibBtn === true);
  pruef('der Schritt heisst "Anmelde-Knopf einmessen und anmelden"',
    /Anmelde-Knopf einmessen und anmelden/.test(await auswerten(
      `document.querySelector('#setupModal .setup-step[data-step="4"] .sec-title').textContent`)));
  pruef('der Hinweis auf "AUTOMATISCH STARTEN" ist da', z.autoStartHinweis === true);
  // Das Konto muss schon angelegt sein, damit GW2 fuer die Einmessung
  // gestartet werden kann.
  const cfgNachSchritt3 = JSON.parse(fs.readFileSync(path.join(datenDir, 'config.json'), 'utf8'));
  pruef('das Konto ist bereits angelegt (GW2 kann starten)',
    (cfgNachSchritt3.accounts || []).length === 1,
    String((cfgNachSchritt3.accounts || []).length));

  console.log('--- Weiter zu Schritt 5 (Fertig) ---');
  await auswerten(`document.getElementById('setupNext').click(); 'ok'`);
  await new Promise(r => setTimeout(r, 600));
  z = JSON.parse(await auswerten(`JSON.stringify({
    schritt: [...document.querySelectorAll('#setupModal .setup-step')]
      .filter(e => !e.classList.contains('hidden')).map(e => e.dataset.step),
    zusammenfassung: (document.getElementById('setupSummary')||{}).textContent || '',
    startSichtbar: !document.getElementById('setupStart').classList.contains('hidden'),
    startText: (document.getElementById('setupStart')||{}).textContent || '',
  })`));
  pruef('Schritt 5 wird angezeigt', JSON.stringify(z.schritt) === '["5"]', JSON.stringify(z.schritt));
  pruef('die Zusammenfassung nennt Blish', /Blish/.test(z.zusammenfassung),
    z.zusammenfassung.slice(0, 90));
  pruef('die Zusammenfassung nennt das Einmessen', /eingemessen/.test(z.zusammenfassung),
    z.zusammenfassung.slice(0, 160));
  pruef('der Knopf "Jetzt einrichten" erscheint', z.startSichtbar === true);
  pruef('der Knopf heisst jetzt "Schließen"', /Schließen/.test(z.startText), z.startText);
  pruef('die Zusammenfassung nennt das Profil', /Profil/.test(z.zusammenfassung),
    z.zusammenfassung.slice(0, 220));
  pruef('die Zusammenfassung sagt, dass das Profil noch fehlt',
    /noch nicht gespeichert/.test(z.zusammenfassung),
    z.zusammenfassung.slice(0, 260));

  console.log('--- Speichern und schliessen ---');
  // Der letzte Knopf startet nichts mehr - die Einrichtung passiert
  // beim Einmessen. Er speichert nur und schliesst den Assistenten.
  await auswerten(`document.getElementById('setupExe').value = ${JSON.stringify(attrappe)};
    document.getElementById('setupStart').click(); 'ok'`);
  await new Promise(r => setTimeout(r, 2000));

  const cfg = JSON.parse(fs.readFileSync(path.join(datenDir, 'config.json'), 'utf8'));
  pruef('das Konto wurde angelegt', (cfg.accounts || []).length === 1,
    JSON.stringify((cfg.accounts || []).map(a => a.name)));
  pruef('der Kontoname stimmt', cfg.accounts[0] && cfg.accounts[0].name === 'Main',
    cfg.accounts[0] && cfg.accounts[0].name);
  pruef('die Profildatei passt zum Namen',
    cfg.accounts[0] && cfg.accounts[0].profileFile === 'Local - Main.dat',
    cfg.accounts[0] && cfg.accounts[0].profileFile);
  pruef('der Blish-Pfad wurde uebernommen', typeof cfg.blishExe === 'string' && cfg.blishExe.length > 0,
    cfg.blishExe);
  pruef('der Assistent ist als erledigt markiert', cfg.setupDone === true);
  pruef('-autologin ist nicht eingeschaltet', cfg.useAutologin !== true,
    String(cfg.useAutologin));
  // Der Assistent ist zu und GW2 wurde NICHT gestartet.
  const zustand = JSON.parse(await auswerten(`JSON.stringify({
    offen: !document.getElementById('setupModal').classList.contains('hidden'),
  })`));
  pruef('der Assistent ist geschlossen', zustand.offen === false);

  console.log(fehler.length ? ('FEHLER: ' + fehler.length) : 'Alle Prüfungen bestanden.');
  for (const f of fehler) console.log('  ! ' + f);
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  app.exit(fehler.length ? 1 : 0);
});
