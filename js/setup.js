// ============================================================
// Einrichtungsassistent
// ============================================================
// Beim ersten Start - solange noch kein Konto angelegt ist - laeuft
// der Assistent automatisch. Er findet das Spiel, legt das erste
// Konto an und startet GW2 einmal ohne Profil, damit sich der
// Nutzer anmelden kann. Das Tool merkt sich das Konto dabei.
//
// Der Assistent laesst sich auch ueber die Knoepfe "Erste Schritte"
// und "Erneut einrichten" in den Einstellungen starten.

let _setupSchritt = 1;
const _setupSchritte = 5;

// Den Anmelde-Knopf einmessen.
//
// GW2 meldet seinem Betriebssystem keine Bedienelemente - der Knopf
// wird deshalb ueber eine Bildschirmposition angeklickt. Die Position
// muss einmal vom Nutzer selbst gesetzt werden.
//
// Laeuft GW2 noch nicht, wird es im Einrichtungsmodus gestartet -
// genau so, wie es spaeter fuer das Einrichten gebraucht wird. Der
// Nutzer wartet auf den Anmeldebildschirm, klickt einmal selbst auf
// ANMELDEN (das ist die Einmessung) und meldet sich danach an.
//
// Das GW2-Fenster bleibt dabei offen: der Nutzt kann im Hauptmenue
// "AUTOMATISCH STARTEN" aktivieren, und beim Beenden wird das
// Local.dat als Profil gesichert.
async function setupEinmessen() {
  const knopf = document.getElementById('setupCalibBtn');
  const status = document.getElementById('setupCalibState');
  const setzen = (txt, farbe) => {
    if (!status) return;
    status.textContent = txt;
    status.style.color = farbe || '';
  };
  if (knopf) knopf.disabled = true;

  try {
    let pid = Number(window.runningPid) || 0;
    if (!pid) {
      // GW2 starten - der Anmeldebildschirm braucht eine laufende
      // Instanz, sonst gibt es keine Position zum Messen. Das ist
      // zugleich das Einrichten: dieselbe Instanz wird fuer beides
      // benutzt.
      //
      // Wichtig: das gewaehlte Konto - vorher wurde immer das erste
      // Konto benutzt, auch wenn der Nutzt ein anderes einrichtet.
      const konto = setupArbeitsKonto();
      if (!konto) {
        setzen(t('setup.calibNoAccount'), 'var(--err, #d9534f)');
        return;
      }
      setzen(t('setup.calibStarting'));
      const r = await window.api.launchSetup(konto.id);
      pid = Number(r && r.pid) || 0;
      if (!pid) {
        setzen(t('setup.calibFailed'), 'var(--err, #d9534f)');
        return;
      }
      // Das Fenster braucht einen Moment. Das Messskript wartet
      // selbst darauf - hier nur kurz die PID merken.
      window.runningPid = pid;
    }
    setzen(t('setup.calibWait'));
    const r = await window.api.calibratePlay(pid, 'login');
    if (r && r.ok) {
      setzen(t('setup.calibDone')
        .replace('{x}', Math.round(r.fx * 100))
        .replace('{y}', Math.round(r.fy * 100)), 'var(--ok, #7ec87e)');
      // Der Hinweis auf "AUTOMATISCH STARTEN" gehoert dazu: die Option
      // wird beim Beenden mit dem Konto gespeichert.
      const hinweis = document.getElementById('setupCalibHint');
      if (hinweis) hinweis.classList.remove('hidden');
    } else {
      setzen((r && r.error) ? r.error : t('setup.calibFailed'), 'var(--err, #d9534f)');
    }
  } catch (e) {
    setzen(t('msg.errorPrefix') + e.message, 'var(--err, #d9534f)');
  } finally {
    if (knopf) knopf.disabled = false;
  }
}

// Das Konto, das in diesem Durchlauf des Assistenten bearbeitet wird.
//
// Wichtig: setupSpeichern() wird zweimal aufgerufen (beim Wechsel von
// Schritt 3 auf 4 und am Ende). Ohne diese Merkung wuerde das Konto
// zweimal angelegt - es gaebe dann zwei Konten mit demselben Namen.
let _setupKontoId = '';

// Den Assistenten oeffnen und auf Schritt 1 stellen.
function setupOeffnen() {
  const modal = document.getElementById('setupModal');
  if (!modal) return;
  _setupSchritt = 1;
  // Ein neuer Durchlauf: das Konto wird neu angelegt (oder das
  // gewaehlte uebernommen).
  _setupKontoId = '';
  setupFuellung();
  // Die Sprachauswahl zeigt die aktuelle Sprache.
  const sprache = document.getElementById('setupLang');
  if (sprache) {
    const aktuell = (typeof currentLang !== 'undefined' && currentLang) || 'de';
    sprache.value = aktuell;
  }
  setupSchrittZeigen(1);
  modalOeffnen(modal, document.getElementById('setupExe'));
}

// Die Felder mit den vorhandenen Werten fuellen.
function setupFuellung() {
  const cfg = config || {};
  const exe = document.getElementById('setupExe');
  if (exe) exe.value = cfg.gw2Exe || '';
  const blish = document.getElementById('setupBlish');
  if (blish) blish.value = cfg.blishExe || '';
  setupKontenFuellen();
  const name = document.getElementById('setupName');
  // Wichtig: der Vorgabename "Main" wird nur gesetzt, wenn es ihn
  // noch nicht gibt. Sonst bekam man ungefragt ein zweites Konto mit
  // der Profildatei "Local - Main.dat" - also mit genau der Datei des
  // vorhandenen Kontos.
  if (name && !name.value) {
    const konten = (config && config.accounts) || [];
    const nameFrei = !konten.some(a => String(a.name || '').trim().toLowerCase() === 'main');
    name.value = nameFrei ? 'Main' : '';
  }
  setupProfilname();
  const info = document.getElementById('setupExeInfo');
  if (info) info.textContent = '';
  const bInfo = document.getElementById('setupBlishInfo');
  if (bInfo) bInfo.textContent = '';
}

// Die Kontoauswahl fuellen: die vorhandenen Konten plus "Neues Konto".
//
// Wichtig: vorher legte der Assistent nur das erste Konto an und
// verwarf die Eingaben kommentarlos, wenn schon eins da war. Der
// Nutzer hat dann geglaubt, sein zweites Konto sei eingerichtet.
function setupKontenFuellen() {
  const auswahl = document.getElementById('setupKonto');
  if (!auswahl) return;
  const konten = (config && config.accounts) || [];
  const teile = ['<option value="neu">' + esc(t('setup.newAccount')) + '</option>'];
  for (const k of konten) {
    teile.push('<option value="' + esc(k.id) + '">' + esc(k.name || k.id) + '</option>');
  }
  auswahl.innerHTML = teile.join('');
  // Wichtig: ist ein Konto vorhanden, wird es auch vorgewaehlt.
  //
  // Vorher stand "Neues Konto" immer an erster Stelle und war
  // voreingestellt. Der Assistent legte dann ungefragt ein zweites
  // Konto an - mit dem Vorgabename "Main" und damit mit der
  // Profildatei des vorhandenen Kontos. Wer den Assistenten nur
  // benutzt, um den Spielpfad zu korrigieren, bekam so ein
  // Zweitkonto auf derselben Local.dat.
  if (konten.length) {
    const erstes = konten[0];
    auswahl.value = erstes.id;
  }
  // Ist ein Konto vorgewaehlt, werden dessen Werte uebernommen.
  auswahl.onchange = () => setupKontoUebernehmen();
  setupKontoUebernehmen();
}

// Die Felder mit dem gewaehlten Konto fuellen.
function setupKontoUebernehmen() {
  const auswahl = document.getElementById('setupKonto');
  if (!auswahl) return;
  const konten = (config && config.accounts) || [];
  const gewaehlt = auswahl.value;
  const name = document.getElementById('setupName');
  const profil = document.getElementById('setupProfile');
  const email = document.getElementById('setupEmail');
  const anbieter = document.getElementById('setupProvider');
  if (gewaehlt && gewaehlt !== 'neu') {
    const k = konten.find(x => x.id === gewaehlt);
    if (k) {
      // Das gewaehlte Konto merken - der Assistent arbeitet damit.
      _setupKontoId = k.id;
      if (name) name.value = k.name || '';
      if (profil) { profil.value = k.profileFile || ''; profil.dataset.manuel = '1'; }
      if (email) email.value = k.email || '';
      // Der Anmeldeanbieter gilt nur fuer dieses Konto.
      if (anbieter) anbieter.value = k.provider || '';
      return;
    }
  }
  // Neues Konto: die Felder leeren, damit nichts vom vorherigen
  // Konto uebernommen wird.
  //
  // Wichtig: auch die Konto-ID muss weg. Sonst arbeitet der Assistent
  // weiter mit dem vorher gewaehlten Konto - beim Speichern wuerde
  // dieses Konto ueberschrieben und das neue ginge nie an.
  _setupKontoId = '';
  if (name) { name.value = ''; delete name.dataset.manuel; }
  if (profil) { profil.value = ''; delete profil.dataset.manuel; }
  if (email) email.value = '';
  if (anbieter) anbieter.value = '';
}

// Das Konto, mit dem der Assistent gerade arbeitet.
//
// Wichtig: bei einem neuen Konto wird es in Schritt 3 angelegt. Der
// Rueckfall auf das erste Konto darf nur greifen, wenn ueberhaupt noch
// kein Konto existiert.
//
// Vorher stand hier "das gewaehlte Konto oder das erste Konto" - bei
// einem neuen Konto wurde damit das ERSTE Konto eingerichtet: GW2
// startete im Einrichtungsmodus fuer das alte Konto, und das neue
// Profil landete beim alten Konto. Die Konten hatten danach
// vertauschte Profile.
function setupArbeitsKonto() {
  const konten = (config && config.accounts) || [];
  if (_setupKontoId) {
    const k = konten.find(x => x.id === _setupKontoId);
    if (k) return k;
  }
  // Nur wenn es genau ein Konto gibt, kann es das gemeinte sein. Bei
  // mehreren Konten waere das Raten gefaehrlich - dann wuerde beim
  // Einmessen das Profil eines fremden Kontos ueberschrieben.
  return konten.length === 1 ? konten[0] : null;
}

// Das Konto, mit dem der Assistent arbeitet.
//
// Leer, wenn ein neues Konto angelegt wird.
function setupGewaehltesKonto() {
  const auswahl = document.getElementById('setupKonto');
  if (!auswahl || !auswahl.value || auswahl.value === 'neu') return null;
  const konten = (config && config.accounts) || [];
  return konten.find(x => x.id === auswahl.value) || null;
}

// Der Profilname folgt dem Kontonamen.
function setupProfilname() {
  const name = document.getElementById('setupName');
  const profil = document.getElementById('setupProfile');
  if (!name || !profil) return;
  // Nur vorschlagen, solange der Nutzt nichts eingegeben hat.
  if (profil.dataset.manuel) return;
  const n = (name.value || '').trim();
  profil.value = n ? profilName(n) : '';
}

// Einen Schritt anzeigen.
function setupSchrittZeigen(nr) {
  _setupSchritt = Math.max(1, Math.min(_setupSchritte, nr));
  for (const el of document.querySelectorAll('#setupModal .setup-step')) {
    el.classList.toggle('hidden', Number(el.dataset.step) !== _setupSchritt);
  }
  const zurueck = document.getElementById('setupBack');
  const weiter = document.getElementById('setupNext');
  const start = document.getElementById('setupStart');
  const spaeter = document.getElementById('setupCancel');
  if (zurueck) zurueck.classList.toggle('hidden', _setupSchritt === 1);
  if (weiter) weiter.classList.toggle('hidden', _setupSchritt === _setupSchritte);
  if (start) start.classList.toggle('hidden', _setupSchritt !== _setupSchritte);
  if (spaeter) {
    // Auf dem letzten Schritt heisst "Abbrechen" "Später" - es wird
    // nichts verworfen, die Einstellungen werden gespeichert.
    spaeter.textContent = t(_setupSchritt === _setupSchritte ? 'setup.later' : 'acc.cancel');
  }
  // Laeuft GW2 schon (aus dem Einmess-Schritt), wird es nicht noch
  // einmal gestartet. Der Knopf schliesst den Assistenten.
  if (start && _setupSchritt === _setupSchritte) {
    start.textContent = t('setup.close');
  }
  const fortschritt = document.getElementById('setupProgress');
  if (fortschritt) {
    fortschritt.textContent = t('setup.step').replace('{nr}', String(_setupSchritt))
      .replace('{total}', String(_setupSchritte));
  }
  if (_setupSchritt === _setupSchritte) setupZusammenfassung();
}

// Die Zusammenfassung auf dem letzten Schritt fuellen.
async function setupZusammenfassung() {
  const box = document.getElementById('setupSummary');
  if (!box) return;
  const exe = (document.getElementById('setupExe') || {}).value || '';
  const blish = (document.getElementById('setupBlish') || {}).value || '';
  const name = (document.getElementById('setupName') || {}).value || '';
  const profil = (document.getElementById('setupProfile') || {}).value || '';

  // Ist der Anmelde-Knopf eingemessen? Ohne ihn kann das Tool den
  // Knopf nicht finden - dann startet GW2 ohne Anmeldung.
  let calText = t('setup.calibNotDone');
  try {
    const r = await window.api.calibratedPlay();
    if (r && r.login) {
      calText = t('setup.calibDone')
        .replace('{x}', Math.round(r.loginFx * 100))
        .replace('{y}', Math.round(r.loginFy * 100));
    }
  } catch (e) { /* der Status ist nicht wichtig genug fuer einen Fehler */ }

  // Die Profil-Datei entsteht erst, wenn GW2 beendet wurde. GW2 gibt
  // die Local.dat erst beim Beenden frei - vorher kann das Tool sie
  // nicht als Profil sichern.
  let profilText = t('setup.profilNochNicht');
  try {
    const konto = setupArbeitsKonto();
    if (konto) {
      const info = await window.api.profileInfo(konto.id);
      if (info && info.vorhanden) {
        profilText = t('setup.profilDa')
          .replace('{size}', Math.round(info.groesse / 1048576))
          .replace('{unit}', 'MB');
      }
    }
  } catch (e) { /* der Status ist nicht wichtig genug fuer einen Fehler */ }

  const gewaehlt = setupGewaehltesKonto();
  const anbieter = ((document.getElementById('setupProvider') || {}).value || '').trim();
  const zeilen = [
    [t('set.exeFile'), exe],
    [t('set.blishExe'), blish || t('setup.noBlish')],
    [t('setup.whichAccount'), gewaehlt ? (gewaehlt.name || gewaehlt.id) : t('setup.newAccount')],
    [t('acc.name'), name],
    [t('acc.profileFile'), profil],
    [t('acc.providerLabel'), anbieter || t('set.providerNone')],
    [t('setup.calibrate'), calText],
    [t('setup.profil'), profilText],
  ];
  box.innerHTML = zeilen.map(([k, v]) =>
    `<div class="setup-summary-row"><span class="muted small">${esc(k)}</span>`
    + `<span>${esc(v || '-')}</span></div>`).join('');
}

// Nach Blish HUD suchen.
async function setupBlishSuchen() {
  const info = document.getElementById('setupBlishInfo');
  const knopf = document.getElementById('setupBlishSearch');
  const feld = document.getElementById('setupBlish');
  if (knopf) knopf.disabled = true;
  if (info) info.textContent = t('setup.searching');
  try {
    const r = await window.api.findBlishExe();
    if (r && r.pfad) {
      feld.value = r.pfad;
      if (info) info.textContent = t('setup.found').replace('{path}', r.pfad);
    } else {
      if (info) info.textContent = t('setup.blishNotFound');
    }
  } catch (e) {
    if (info) info.textContent = t('setup.error').replace('{error}', e.message);
  } finally {
    if (knopf) knopf.disabled = false;
  }
}

// Die gefundenen Installationen auflisten.
//
// Wichtig: bei mehreren Treffern wurde immer der erste genommen. Wer
// ArenaNet und Steam installiert hat, konnte nicht waehlen - und das
// falsche Programm gestartet.
function setupFundorteFuellen(pfade) {
  const liste = document.getElementById('setupExeListe');
  const label = document.getElementById('setupExeListeLabel');
  if (!liste || !label) return;
  const viele = Array.isArray(pfade) && pfade.length > 1;
  label.classList.toggle('hidden', !viele);
  if (!viele) { liste.innerHTML = ''; return; }
  liste.innerHTML = pfade.map(p =>
    '<option value="' + esc(p) + '">' + esc(p) + '</option>').join('');
  const feld = document.getElementById('setupExe');
  if (feld) liste.value = feld.value;
  liste.onchange = () => {
    const f = document.getElementById('setupExe');
    if (f) f.value = liste.value;
  };
}

// Pruefen, ob der angegebene Pfad wirklich zu GW2 gehoert.
//
// Vorher wurde nur geprueft, ob das Feld nicht leer ist. Ein
// Tippfehler wurde gespeichert und fiel erst beim Start des Spiels
// auf - im letzten Schritt stand trotzdem "Alles bereit".
function setupPfadOk() {
  const feld = document.getElementById('setupExe');
  const info = document.getElementById('setupExeInfo');
  const pfad = ((feld || {}).value || '').trim();
  if (!pfad) {
    if (info) info.textContent = t('setup.exeMissing');
    return false;
  }
  if (!/\.exe$/i.test(pfad)) {
    if (info) info.textContent = t('setup.exeNotExe');
    return false;
  }
  // Existiert die Datei? Das wird im Hauptprozess geprueft (der
  // Renderer hat keinen Zugriff auf das Dateisystem).
  return true;
}

// Den Anmeldeanbieter aus dem GW2-Pfad erraten.
//
// Wichtig: nur setzen, wenn der Nutzer noch nichts gewaehlt hat -
// sonst wuerde eine bewusste Auswahl ueberschrieben. Der Pfad ist ein
// guter Hinweis: Steam legt GW2 unter "...\steamapps\common\Guild Wars
// 2" ab, Epic unter "...\Epic Games\Guild Wars 2".
function setupAnbieterErkennen(pfad) {
  const feld = document.getElementById('setupProvider');
  if (!feld || feld.value) return;
  const p = String(pfad || '').toLowerCase();
  if (p.indexOf('steamapps') >= 0) { feld.value = 'Steam'; return; }
  if (p.indexOf('epic games') >= 0) { feld.value = 'Epic'; }
}

// Das Spiel suchen.
async function setupSuchen() {
  const info = document.getElementById('setupExeInfo');
  const knopf = document.getElementById('setupExeSearch');
  const feld = document.getElementById('setupExe');
  if (knopf) knopf.disabled = true;
  if (info) info.textContent = t('setup.searching');
  try {
    const r = await window.api.findGw2Exe();
    if (r && r.pfad) {
      feld.value = r.pfad;
      if (info) {
        info.textContent = (r.gefunden && r.gefunden.length > 1)
          ? t('setup.found').replace('{path}', r.pfad)
            + ' ' + t('setup.foundMore').replace('{count}', String(r.gefunden.length - 1))
          : t('setup.found').replace('{path}', r.pfad);
      }
      setupFundorteFuellen(r.gefunden || []);
      // Den Anbieter am Pfad erkennen - Steam legt GW2 unter
      // "steamapps\common" ab, Epic unter "Epic Games".
      try { setupAnbieterErkennen(r.pfad); } catch (e) { /* egal */ }
    } else {
      if (info) info.textContent = t('setup.notFound');
      setupFundorteFuellen([]);
    }
  } catch (e) {
    if (info) info.textContent = t('setup.error').replace('{error}', e.message);
  } finally {
    if (knopf) knopf.disabled = false;
  }
}

// Die Einstellungen des Assistenten speichern.
// Legt das Konto an, wenn es noch nicht gibt.
//
// "fertig" heisst: die Einrichtung ist abgeschlossen. Dann wird das
// Konto nicht mehr als "unvollstaendig" markiert.
async function setupSpeichern(fertig) {
  const exe = ((document.getElementById('setupExe') || {}).value || '').trim();
  const blish = ((document.getElementById('setupBlish') || {}).value || '').trim();
  const name = ((document.getElementById('setupName') || {}).value || '').trim() || 'Main';
  const profil = ((document.getElementById('setupProfile') || {}).value || '').trim() || profilName(name);
  const email = ((document.getElementById('setupEmail') || {}).value || '').trim();
  // Der Anmeldeanbieter gilt nur fuer dieses Konto. Leer heisst: die
  // globale Einstellung aus den Tool-Einstellungen wird benutzt.
  const provider = ((document.getElementById('setupProvider') || {}).value || '').trim();

  // Wichtig: setupDone wird erst gesetzt, wenn die Einrichtung
  // ABGESCHLOSSEN ist. Vorher stand es schon in Schritt 3 auf true -
  // brach der Nutzer danach ab, oeffnete sich der Assistent beim
  // naechsten Start nicht mehr, und GW2 startete ohne eingemessenen
  // Anmelde-Knopf (die Anmeldung schlug dann fehl).
  const payload = { gw2Exe: exe, setupDone: !!(config && config.setupDone) };
  // Blish HUD ist optional: ohne Pfad wird es auch nicht gestartet.
  //
  // Wichtig: der Pfad wird geprueft. Der GW2-Pfad wurde immer
  // geprueft, der Blish-Pfad nie - ein Tippfehler wurde gespeichert
  // und stand bei JEDEM Start als "blish.pathInvalid" im Protokoll.
  if (blish) {
    let ok = false;
    try { ok = await window.api.fileExists(blish); } catch (e) { ok = false; }
    if (!ok) {
      showError(t('setup.blishNotFound'), blish);
      return null;
    }
    payload.blishExe = blish;
    payload.launchBlish = true;
  } else {
    // Wichtig: die globale Einstellung bleibt erhalten. Der Assistent
    // soll sie nicht ungefragt abschalten - das Feld ist optional.
    payload.blishExe = (config && config.blishExe) || '';
    payload.launchBlish = !!(config && config.launchBlish);
  }

  // Anbieter Steam, aber Steam nicht installiert? Das faellt sonst erst
  // beim Start auf - nach 30 Sekunden vergeblicher Wartezeit.
  if (provider === 'Steam') {
    let pfad = '';
    try { pfad = (await window.api.findSteamExe()).pfad || ''; } catch (e) { pfad = ''; }
    if (!pfad) {
      showError(t('setup.steamNotFound'));
      return null;
    }
  }

  // Wichtig: der Fehler wird abgefangen und angezeigt. Vorher stand
  // hier ein nackter await - ein Schreibfehler (Platte voll,
  // Virenscan sperrt die Datei) rejectete unbehandelt: kein
  // Fehlerfenster, kein Protokolleintrag, und der Knopf wirkte tot.
  try {
    config = await window.api.setConfig(payload);
  } catch (e) {
    logError('setup.assistent', e);
    showError(t('set.saveFailed'), (e && e.message ? e.message : String(e)));
    return null;
  }

  // Das Konto anlegen oder aendern.
  //
  // Wichtig: vorher wurde nur dann ein Konto angelegt, wenn noch keins
  // da war. Sonst wurden Name, Profil und E-Mail kommentarlos
  // verworfen - der Nutzer glaubte, sein zweites Konto sei
  // eingerichtet, weil die Zusammenfassung den eingegebenen Namen
  // zeigte.
  //
  // Das Konto wird ueber den eigenen Weg gespeichert, damit die
  // Historie (Spielzeit, letzte Sitzung) nicht angefasst wird.
  const gewaehlt = setupGewaehltesKonto();
  try {
    // Wichtig: setupSpeichern() wird zweimal aufgerufen - beim Wechsel
    // von Schritt 3 auf 4 und noch einmal am Ende. Ohne diese Merkung
    // wuerde das Konto zweimal angelegt (zwei Konten mit demselben
    // Namen).
    let kontoId = gewaehlt ? gewaehlt.id : (_setupKontoId || '');
    if (!kontoId) kontoId = neueId();

    // Duplikatpruefung.
    //
    // Wichtig: der Konto-Dialog fragt bei gleichem Namen, gleicher
    // E-Mail oder gleicher Profildatei nach - der Assistent tat das
    // nicht. Zwei Konten mit derselben Profildatei sind gefaehrlich:
    // beim Start wird das eine Profil ueber das andere gelegt, beim
    // Loeschen eines Kontos verschwindet das gemeinsame Profil fuer
    // beide.
    const konten = (config && config.accounts) || [];
    // Wichtig: leere Felder werden NICHT verglichen.
    //
    // Das E-Mail-Feld ist optional. Vorher wurde ein leeres E-Mail
    // mit einem leeren E-Mail verglichen - das passte auf JEDES
    // Konto ohne E-Mail. Der Dialog meldete dann "Grund: E-Mail"
    // (inhaltlich Unsinn) - und wer das bestaetigte, bekam ein zweites
    // Konto mit derselben Profildatei.
    const gleichWenn = (a, b) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
    const doppelte = konten.filter(a => {
      if (a.id === kontoId) return false;
      const gleich = gleichWenn(a.name, name)
        || gleichWenn(a.email, email)
        || gleichWenn(a.profileFile, profil);
      return gleich && (name || email || profil);
    });
    if (doppelte.length) {
      const detail = doppelte.map(d => {
        const gruende = [];
        if (gleichWenn(d.name, name)) gruende.push('Name');
        if (gleichWenn(d.email, email)) gruende.push('E-Mail');
        if (gleichWenn(d.profileFile, profil)) gruende.push('Profil');
        return '"' + d.name + '" (' + gruende.join(', ') + ')';
      }).join('\n');
      const proceed = confirm(t('acc.duplicateConfirm').replace('{detail}', detail));
      if (!proceed) return null;
    }
    _setupKontoId = kontoId;
    await window.api.updateAccount({
      id: kontoId, name, profileFile: profil, email, provider,
      notes: (gewaehlt && gewaehlt.notes) || '',
      // Waehrend der Einrichtung ist das Konto noch nicht fertig. Bricht
      // der Nutzer ab, steht hier "true" - und die Karte zeigt einen
      // Hinweis. Sonst bleibt ein Konto ohne Profil und ohne
      // eingemessene Position zurueck, und niemand weiss davon.
      setupOffen: !fertig,
    });
    config = await window.api.getConfig();
  } catch (e) {
    logError('setup.assistent', e);
    appendLog(t('msg.errorPrefix') + e.message);
    // Wichtig: der Fehler muss sichtbar sein und der Assistent darf
    // nicht weiterlaufen. Vorher wurde nur protokolliert - der
    // Nutzer kam in Schritt 4 und glaubte, das Konto sei angelegt.
    showError(t('set.saveFailed'), (e && e.message ? e.message : String(e)));
    return null;
  }

  renderAccounts();
  updateRunningBox();
  return config;
}

// Alles speichern und den Assistenten beenden.
//
// Der letzte Knopf startet nichts: die Einrichtung passiert beim
// Einmessen - dort wird GW2 gestartet, der Nutzt meldet sich an
// und beendet das Spiel wieder. Beim Beenden wird das Profil
// gesichert.
async function setupFertig() {
  const cfg = await setupSpeichern(true);
  // Wichtig: das Ergebnis wird geprueft. Liefert setupSpeichern()
  // null zurueck, wurde das Konto NICHT angelegt (der Nutzer hat die
  // Dublettenfrage abgelehnt, oder das Speichern ist gescheitert).
  //
  // Vorher wurde das Ergebnis ignoriert: der Assistent meldete
  // "Einrichtung abgeschlossen", schloss sich - und das Konto
  // existierte nie. Zusaetzlich wurde setupDone gesetzt, damit der
  // Assistent beim naechsten Start nicht mehr aufkam.
  if (cfg === null) {
    showError(t('set.saveFailed'), t('setup.notSaved'));
    return;
  }
  // Erst jetzt gilt die Einrichtung als abgeschlossen. Dann oeffnet
  // sich der Assistent beim naechsten Start nicht mehr von selbst -
  // aber nur, weil wirklich alles fertig ist.
  try {
    const c = await window.api.getConfig();
    c.setupDone = true;
    await window.api.setConfig({ setupDone: true });
    config = c;
  } catch (e) {
    logError('setup.assistent', e);
    showError(t('set.saveFailed'), (e && e.message ? e.message : String(e)));
    return;
  }
  const modal = document.getElementById('setupModal');
  if (modal) modalSchliessen(modal);
  appendLog(t('setup.done'));
  // Laeuft GW2 noch, wird darauf hingewiesen: das Profil entsteht
  // erst beim Beenden von GW2.
  const pid = Number(window.runningPid) || 0;
  if (pid) {
    const konto = setupArbeitsKonto();
    appendLog(t('setup.alreadyRunning').replace('{name}', (konto && konto.name) || ''));
  }
}

// Knöpfe des Assistenten verdrahten.
(function setupKnöpfe() {
  const el = (id) => document.getElementById(id);
  if (!el('setupModal')) return;

  const suchen = el('setupExeSearch');
  if (suchen) suchen.addEventListener('click', () => setupSuchen());

  const auswaehlen = el('setupExePick');
  if (auswaehlen) {
    auswaehlen.addEventListener('click', async () => {
      try {
        const p = await window.api.openFile([{ name: 'Gw2-64.exe', extensions: ['exe'] }]);
        if (p) {
          el('setupExe').value = p;
          const info = el('setupExeInfo');
          if (info) info.textContent = '';
        }
      } catch (e) { logError('setup.assistent', e); }
    });
  }

  const name = el('setupName');
  if (name) {
    name.addEventListener('input', () => setupProfilname());
  }
  const profil = el('setupProfile');
  if (profil) {
    profil.addEventListener('input', () => { profil.dataset.manuel = '1'; });
  }

  // Blish HUD (optional)
  const bSuchen = el('setupBlishSearch');
  if (bSuchen) bSuchen.addEventListener('click', () => setupBlishSuchen());
  const bAuswaehlen = el('setupBlishPick');
  if (bAuswaehlen) {
    bAuswaehlen.addEventListener('click', async () => {
      try {
        const p = await window.api.openFile([{ name: 'Blish HUD.exe', extensions: ['exe'] }]);
        if (p) {
          el('setupBlish').value = p;
          const info = el('setupBlishInfo');
          if (info) info.textContent = '';
        }
      } catch (e) { logError('setup.assistent', e); }
    });
  }

  const zurueck = el('setupBack');
  if (zurueck) zurueck.addEventListener('click', () => setupSchrittZeigen(_setupSchritt - 1));

  const weiter = el('setupNext');
  if (weiter) {
    weiter.addEventListener('click', async () => {
      // Auf Schritt 1 muss das Spiel gefunden sein.
      //
      // Wichtig: es wird nicht nur geprueft, ob das Feld gefuellt ist -
      // die Datei muss auch wirklich existieren. Sonst stand im letzten
      // Schritt "Alles bereit", obwohl GW2 an dieser Stelle gar nicht
      // laeuft.
      if (_setupSchritt === 1) {
        const info = el('setupExeInfo');
        if (!setupPfadOk()) return;
        const p = ((el('setupExe') || {}).value || '').trim();
        try {
          const da = await window.api.fileExists(p);
          if (!da) {
            if (info) info.textContent = t('setup.exeNotFound');
            return;
          }
          if (info) info.textContent = '';
        } catch (e) {
          if (info) info.textContent = t('setup.error').replace('{error}', e.message);
          return;
        }
      }
      // Vor dem Einmess-Schritt wird gespeichert: das Konto muss
      // existieren, damit GW2 fuer die Einmessung gestartet werden
      // kann.
      if (_setupSchritt === 3) {
        try {
          const erg = await setupSpeichern();
          // Bei einem Duplikat wird nicht weitergemacht.
          if (erg === null) return;
        } catch (e) {
          // Wichtig: nach einem Speicherfehler wird NICHT
          // weitergemacht. Vorher ging der Assistent trotzdem in
          // Schritt 4 - dort schlug dann das Einmessen mit "kein
          // Konto" fehl, und der Nutzer bekam eine Kette
          // widerspruechlicher Meldungen ohne Ursache.
          logError('setup.assistent', e);
          showError(t('set.saveFailed'), (e && e.message ? e.message : String(e)));
          return;
        }
      }
      setupSchrittZeigen(_setupSchritt + 1);
    });
  }

  const abbrechen = el('setupCancel');
  if (abbrechen) {
    abbrechen.addEventListener('click', async () => {
      // "Spaeter" heisst: nichts mehr speichern, nur schliessen.
      //
      // Vorher wurde auch im letzten Schritt gespeichert - der Knopf
      // stand da als "Spaeter" und hat doch gespeichert. Auf den
      // Schritten 1-4 hiess derselbe Knopf "Abbrechen" und speicherte
      // nicht. Dieselbe Schaltfläche bedeutete je nach Schritt etwas
      // anderes.
      //
      // Wichtig: der gefundene Spielpfad wird trotzdem gesichert.
      // Er steckt in Schritt 1 - und wird erst in Schritt 3/4
      // gespeichert. Bricht der Nutzer vorher ab, war die ganze
      // Suche umsonst, und der Text behauptete das Gegenteil.
      const pfad = ((el('setupExe') || {}).value || '').trim();
      const blish = ((el('setupBlish') || {}).value || '').trim();
      if (pfad || blish) {
        try {
          await window.api.setConfig({ gw2Exe: pfad, blishExe: blish });
          config = await window.api.getConfig();
        } catch (e) {
          logError('setup.assistent', e);
        }
      }
      const modal = el('setupModal');
      if (modal) modalSchliessen(modal);
      appendLog(t('setup.laterSaved'));
    });
  }

  const start = el('setupStart');
  // Wichtig: der Fehler wird abgefangen. Ohne das wurde die
  // Ablehnung (unbehandelt) still - der Knopf wirkte dann tot.
  if (start) start.addEventListener('click', () => {
    setupFertig().catch((e) => {
      logError('setup.assistent', e);
      showError(t('set.saveFailed'), (e && e.message ? e.message : String(e)));
    });
  });

  // Sprache im Assistenten umschalten. Der Text des Assistenten wird
  // danach neu aufgebaut - sonst stehen die Ueberschriften noch in
  // der alten Sprache.
  const sprache = el('setupLang');
  if (sprache) {
    sprache.addEventListener('change', async () => {
      try {
        setLanguage(sprache.value);
        // Kurz warten, bis die Uebersetzungen geladen sind.
        await new Promise(r => setTimeout(r, 250));
        setupSchrittZeigen(_setupSchritt);
      } catch (e) { logError('setup.assistent', e); }
    });
  }

  // Anmelde-Knopf einmessen
  const calib = el('setupCalibBtn');
  if (calib) calib.addEventListener('click', () => setupEinmessen());
})();
