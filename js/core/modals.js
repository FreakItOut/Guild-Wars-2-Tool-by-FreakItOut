// ============================================================
// Modals
// ============================================================
let _fokusVorher = null;

// Der Fokus vor dem Oeffnen - je Modal, damit verschachtelte Dialoge
// (z. B. Passwort-Dialog ueber den Einstellungen) richtig zurueckkehren.
const _modalFokusVorher = new WeakMap();
// Abbruch-Haken fuer Dialoge mit Promise (Passwort, Bestaetigung).
const _modalAbbrechen = new WeakMap();
// Stapel der offenen Dialoge (zuletzt geoeffneter zuletzt) und
// Z-Index-Zaehler, damit ein Dialog ueber einem anderen liegt.
const _modalStapel = [];
let _modalFolge = 0;

function oberstesOffenesModal() {
  for (let i = _modalStapel.length - 1; i >= 0; i--) {
    const m = _modalStapel[i];
    if (m && !m.classList.contains('hidden')) return m;
  }
  const liste = Array.from(document.querySelectorAll('.modal:not(.hidden)'));
  return liste.length ? liste[liste.length - 1] : null;
}

// Die Werte der Eingabefelder beim Oeffnen.
//
// Wichtig: ohne diese Merkung schloss ESC den Dialog auch dann, wenn
// der Nutzer eine Notiz getippt hatte. Der Text war weg, ohne dass
// irgendwo etwas darauf hinwies.
const _modalStartWerte = new WeakMap();

// Alle fokussierbaren, sichtbaren Elemente eines Dialogs.
function fokusierbareElemente(container) {
  if (!container) return [];
  return Array.from(container.querySelectorAll('a[href], button, input, select, textarea, [tabindex]'))
    .filter(el => !el.disabled && el.tabIndex !== -1
      && (el.offsetParent !== null || (typeof el.getClientRects === 'function' && el.getClientRects().length > 0)));
}

// Tab/Shift+Tab innerhalb eines Bereichs halten (auch fuer die Sperre).
function fokusFalleBehandeln(container, e) {
  if (!container || !e || e.key !== 'Tab') return false;
  const felder = fokusierbareElemente(container);
  if (!felder.length) return false;
  const erst = felder[0];
  const letzte = felder[felder.length - 1];
  const aktiv = document.activeElement;
  if (e.shiftKey && (aktiv === erst || !container.contains(aktiv))) {
    e.preventDefault();
    letzte.focus();
    return true;
  }
  if (!e.shiftKey && (aktiv === letzte || !container.contains(aktiv))) {
    e.preventDefault();
    erst.focus();
    return true;
  }
  return false;
}

function modalOeffnen(modal, erstesFeld) {
  if (!modal) return;
  const vorher = document.activeElement;
  _fokusVorher = vorher;
  _modalFokusVorher.set(modal, vorher);
  const pos = _modalStapel.indexOf(modal);
  if (pos >= 0) _modalStapel.splice(pos, 1);
  _modalStapel.push(modal);
  _modalFolge++;
  modal.style.zIndex = String(1000 + _modalFolge);
  modal.classList.remove('hidden');
  // Die Felder merken, damit spaeter erkannt werden kann, ob sich
  // etwas geaendert hat.
  //
  // Wichtig: Passwortfelder werden NICHT gemerkt. Sonst liegt eine
  // zweite Kopie des Klartext-Passworts im Speicher (im WeakMap-Eintrag
  // des Dialogs) - und zwar bis zum naechsten Oeffnen.
  const werte = {};
  for (const el of modal.querySelectorAll('input, textarea, select')) {
    if (el.type === 'password') continue;
    werte[el.id || el.name || ('f' + Object.keys(werte).length)] = el.value;
  }
  _modalStartWerte.set(modal, werte);
  // Kurze Verzoegerung, damit der Dialog sichtbar ist, bevor der
  // Fokus wandert.
  setTimeout(() => {
    const ziel = erstesFeld || fokusierbareElemente(modal)[0] || modal.querySelector('input, select, textarea, button');
    if (ziel) { try { ziel.focus(); } catch (e) { logError('core.zustand', e); } }
  }, 30);
}

function modalSchliessen(modal) {
  if (!modal) return;
  modal.classList.add('hidden');
  const pos = _modalStapel.indexOf(modal);
  if (pos >= 0) _modalStapel.splice(pos, 1);
  try { modal.style.zIndex = ''; } catch (e) { logError('core.zustand', e); }
  // Wichtig: die Passwortfelder werden geleert. Sonst bleibt das
  // Klartext-Passwort im DOM stehen, bis der Dialog das naechste Mal
  // geoeffnet wird.
  try {
    for (const el of modal.querySelectorAll('input[type="password"]')) el.value = '';
  } catch (e) { logError('core.zustand', e); }
  const vorher = _modalFokusVorher.get(modal) || _fokusVorher;
  _modalFokusVorher.delete(modal);
  if (vorher && vorher.isConnected !== false && typeof vorher.focus === 'function') {
    try { vorher.focus(); } catch (e) { logError('core.zustand', e); }
  }
  _fokusVorher = null;
  _modalStartWerte.delete(modal);
}

// Wurde im Dialog etwas geaendert?
function modalGeaendert(modal) {
  const werte = _modalStartWerte.get(modal);
  if (!werte) return false;
  for (const el of modal.querySelectorAll('input, textarea, select')) {
    const schluessel = el.id || el.name || '';
    if (!(schluessel in werte)) continue;
    if (String(el.value) !== String(werte[schluessel])) return true;
  }
  return false;
}

// ESC schliesst das oberste offene Modal.
//
// Wichtig: wenn im Dialog etwas getippt wurde, kommt erst eine
// Rueckfrage. Sonst sind Notiz, E-Mail, Charakter und Passwort nach
// einem reflexartigen ESC einfach weg.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;

  // Wichtig: Steht der Cursor in einem Suchfeld, leert ESC zuerst
  // das Feld - und schliesst erst beim zweiten ESC den Dialog.
  //
  // Vorher hat ESC im Suchfeld den ganzen Dialog zugemacht. Das war
  // doppelt unangenehm: Der Nutzer wollte nur die Suche loeschen
  // (nach einer falschen Eingabe) und hat stattdessen die
  // Einstellungen verloren - bei offenen Aenderungen kam erst die
  // Rueckfrage, sonst war alles weg.
  if (sucheLeeren(e)) return;

  const offen = oberstesOffenesModal();
  if (offen) {
    e.preventDefault();
    dialogSchliessenMitFrage(offen);
  }
});

// Leert das Suchfeld, in dem der Cursor steht.
//
// Wichtig: Zurueckgegeben wird true, wenn etwas geleert wurde. Dann
// darf der ESC-Handler nichts weiter machen.
//
// Es sind zwei Faelle:
//   1. Das Feld hat Text -> der Text wird geloescht.
//   2. Das Feld ist schon leer, aber der Filter laeuft noch ->
//      der Filter wird zurueckgesetzt (alle Eintraege kommen wieder).
//
// Wichtig: "input"-Ereignisse werden ausgeloest, damit die Liste
// neu gezeichnet wird. Ohne das blieb die gefilterte Liste stehen,
// obwohl das Feld leer war.
function sucheLeeren(e) {
  const el = e.target;
  if (!el || !el.tagName) return false;
  // Wichtig: Nur echte Suchfelder (type="search"). Die normalen
  // Textfelder (Name, E-Mail, Notiz, Passwort) duerfen NICHT
  // geleert werden - da waere der Inhalt nach einem ESC weg.
  //
  // Vorher war es umgekehrt: ESC hat immer den ganzen Dialog
  // zugemacht. Im Suchfeld wollte der Nutzer aber nur die Suche
  // loeschen - nach einer falschen Eingabe.
  if (el.tagName !== 'INPUT' || el.type !== 'search') return false;
  // Nur eigene Felder - nicht die in den Web-Reitern.
  //
  // Wichtig: Die Web-Reiter haben ihre eigenen Eingabefelder. Deren
  // ESC gehoert dem Gast - der soll nicht von hier aus reagieren.
  if (!el.closest('#settingsModal, .view')) return false;
  if (!el.id) return false;

  // Der Filter wird ueber das "input"-Ereignis zurueckgesetzt. Das
  // ist der Weg, den alle Suchfelder im Programm benutzen.
  //
  // Wichtig: Das Feld hat Text -> der Text wird geloescht.
  if (String(el.value || '') !== '') {
    e.preventDefault();
    e.stopPropagation();
    el.value = '';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.focus();
    return true;
  }

  // Das Feld ist schon leer. Dann gibt es nichts zu loeschen - ESC
  // darf den Dialog schliessen.
  //
  // Wichtig: Trotzdem wird ein "input"-Ereignis ausgeloest. Manche
  // Filter merken sich den letzten Stand (z. B. "nur laufende
  // Events") - ohne das bliebe die gefilterte Liste stehen, obwohl
  // das Suchfeld leer ist.
  el.dispatchEvent(new Event('input', { bubbles: true }));
  return false;
}

// Einen Dialog schliessen - mit Rueckfrage, wenn etwas geaendert wurde.
//
// Wichtig: ESC und Strg+W muessen sich gleich verhalten. Vorher hat
// ESC nachgefragt, Strg+W aber sofort geschlossen - der Nutzer hat
// im Konto-Dialog getippt und mit Strg+W alles verloren (Notiz,
// E-Mail, Charakter, Passwort).
function dialogSchliessenMitFrage(offen) {
  if (!offen) return;
  const abbrechen = _modalAbbrechen.get(offen);
  if (typeof abbrechen === 'function') {
    _modalAbbrechen.delete(offen);
    abbrechen();
    return;
  }
  if (modalGeaendert(offen)) {
    const weg = confirm(t('msg.discardChanges'));
    if (!weg) return;
  }
  modalSchliessen(offen);
}

// Der Fokus bleibt im Dialog.
//
// Ohne diese Sperre sprang der Fokus beim Tabben hinter den Dialog in
// die Seite - ein Enter loeste dann dort "Loeschen" oder einen anderen
// Knopf aus.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab') return;
  const offen = oberstesOffenesModal();
  if (!offen) return;
  const felder = fokusierbareElemente(offen);
  if (!felder.length) return;
  const erst = felder[0];
  const letzte = felder[felder.length - 1];
  const aktiv = document.activeElement;
  if (e.shiftKey && (aktiv === erst || !offen.contains(aktiv))) {
    e.preventDefault();
    letzte.focus();
  } else if (!e.shiftKey && (aktiv === letzte || !offen.contains(aktiv))) {
    e.preventDefault();
    erst.focus();
  }
});

// Enter bestaetigt den Dialog.
//
// Wichtig: in den Dialogen gibt es kein <form> - alle Knopf sind
// type="button". Enter hat deshalb gar keine Wirkung: der Nutzer
// tippt den Pfad ein, drueckt Enter, und nichts passiert. Er muss
// sich durch 5 bis 9 Tabstopps bis zum Knopf durchtasten.
//
// Deshalb: Enter in einem Eingabefeld loest den Hauptknopf des
// Dialogs aus.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  if (e.ctrlKey || e.altKey || e.shiftKey) return;
  const offen = oberstesOffenesModal();
  if (!offen) return;
  // Wichtig: in den EINSTELLUNGEN loest Enter nichts aus.
  //
  // Vorher loeste Enter den Hauptknopf aus - also "Speichern". Der
  // Nutzer wollte im Feld "Programmdatei" nur seinen Pfad bestaetigen
  // und landete in einem geschlossenen Dialog, in dem die
  // Aenderungen schon gespeichert waren. Ueberraschend und nicht
  // rueckgaengig zu machen.
  if (offen.id === 'settingsModal') return;
  const ziel = e.target;
  const tag = (ziel && ziel.tagName) || '';
  // Nur in Eingabefeldern - in einem Textarea ist Enter ein Zeilenumbruch.
  if (tag !== 'INPUT' && tag !== 'SELECT') return;
  // Der Knopf, der bei Enter gilt: der erste sichtbare "bettaetigt"
  // Knopf des Dialogs (der mit der Klasse btn-primary).
  const knopf = offen.querySelector('button.btn-primary:not([disabled])')
    || offen.querySelector('button:not([disabled])');
  if (!knopf) return;
  e.preventDefault();
  knopf.click();
});

// ============================================================
// Wiederverwendbarer Passwort-Dialog
// ============================================================
// Modi:
//   'eins'    - ein Passwort (Import, Sperre deaktivieren)
//   'zwei'    - Passwort zweimal (Export, Schloss einrichten)
//   'aendern' - alt + neu + neu
//
// opts: { titel, text, modus, okText, onSubmit }
// onSubmit bekommt { modus, alt, passwort, wiederholung } und liefert
// { ok: true, wert } oder { ok: false, fehler: <code> }.
let _passwortDialogAktiv = null;
let _bestaetigenAktiv = null;

function passwortDialog(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const modal = document.getElementById('passModal');
  const titel = document.getElementById('passTitle');
  const text = document.getElementById('passText');
  const altWrap = document.getElementById('passAltWrap');
  const altFeld = /** @type {HTMLInputElement | null} */ (document.getElementById('passAlt'));
  const eingabe = /** @type {HTMLInputElement | null} */ (document.getElementById('passInput'));
  const eingabe2 = /** @type {HTMLInputElement | null} */ (document.getElementById('passInput2'));
  const wiederholung = document.getElementById('passWiederholung');
  const fehler = document.getElementById('passFehler');
  const ok = /** @type {HTMLButtonElement | null} */ (document.getElementById('passOk'));
  const ab = document.getElementById('passCancel');
  const label = document.getElementById('passLabel');
  const label2 = document.getElementById('passLabel2');
  if (!modal || !eingabe || !ok || !ab) {
    return Promise.resolve({ ok: false, abgebrochen: true });
  }
  if (_passwortDialogAktiv) {
    const alt = _passwortDialogAktiv;
    _passwortDialogAktiv = null;
    alt.abbrechen();
  }
  const modus = (o.modus === 'zwei' || o.modus === 'aendern') ? o.modus : 'eins';
  const felder = (typeof passwortDialogFelder === 'function')
    ? passwortDialogFelder(modus)
    : { alt: modus === 'aendern', wiederholung: modus !== 'eins' };
  if (titel) titel.textContent = o.titel || t('pass.title');
  if (text) text.textContent = o.text || '';
  if (fehler) fehler.textContent = '';
  if (altWrap) altWrap.style.display = felder.alt ? '' : 'none';
  if (altFeld) altFeld.value = '';
  eingabe.value = '';
  if (eingabe2) eingabe2.value = '';
  if (wiederholung) wiederholung.style.display = felder.wiederholung ? '' : 'none';
  if (label) label.textContent = modus === 'aendern' ? t('pass.new') : t('pass.label');
  if (label2) label2.textContent = t('pass.repeat');
  if (ok) {
    ok.textContent = o.okText || t('pass.ok');
    ok.disabled = false;
  }
  try {
    eingabe.setAttribute('autocomplete', modus === 'eins' ? 'current-password' : 'new-password');
    if (altFeld) altFeld.setAttribute('autocomplete', 'current-password');
    if (eingabe2) eingabe2.setAttribute('autocomplete', 'new-password');
  } catch (e) { logError('core.zustand', e); }
  return new Promise((resolve) => {
    let beendet = false;
    const aufraeumen = () => {
      ok.onclick = null;
      ab.onclick = null;
      _modalAbbrechen.delete(modal);
      if (_passwortDialogAktiv && _passwortDialogAktiv.modal === modal) _passwortDialogAktiv = null;
    };
    const schliessen = (ergebnis) => {
      if (beendet) return;
      beendet = true;
      aufraeumen();
      modalSchliessen(modal);
      resolve(ergebnis);
    };
    const abbrechen = () => schliessen({ ok: false, abgebrochen: true });
    _passwortDialogAktiv = { modal, abbrechen };
    _modalAbbrechen.set(modal, abbrechen);
    let laeuft = false;
    ok.onclick = async () => {
      if (laeuft) return;
      const werte = {
        modus,
        alt: altFeld ? String(altFeld.value || '') : '',
        passwort: String(eingabe.value || ''),
        wiederholung: eingabe2 ? String(eingabe2.value || '') : '',
      };
      const pruef = (typeof passwortEingabenPruefen === 'function')
        ? passwortEingabenPruefen(werte)
        : { ok: true };
      if (!pruef.ok) {
        if (fehler) fehler.textContent = t(pruef.key);
        const ziel = pruef.feld === 'alt' && altFeld ? altFeld
          : (pruef.feld === 'wiederholung' && eingabe2 ? eingabe2 : eingabe);
        try { ziel.focus(); } catch (e) { logError('core.zustand', e); }
        return;
      }
      if (typeof o.onSubmit !== 'function') {
        schliessen({ ok: true, wert: werte });
        return;
      }
      laeuft = true;
      ok.disabled = true;
      try {
        const r = await o.onSubmit(werte);
        if (r && r.abgebrochen) {
          schliessen({ ok: false, abgebrochen: true });
          return;
        }
        if (r && r.ok) {
          schliessen({ ok: true, wert: r.wert });
          return;
        }
        const code = String((r && r.fehler) || '');
        const key = (typeof passwortFehlerSchluessel === 'function') ? passwortFehlerSchluessel(code) : '';
        if (fehler) {
          fehler.textContent = key ? t(key)
            : (typeof o.fehlerText === 'function' ? o.fehlerText(code) : t('pass.unknownError').replace('{error}', code || '?'));
        }
        if (code === 'falsch' || code === 'PASSWORT_FALSCH' || code === 'passwort-kurz') {
          if (code === 'falsch' && modus === 'aendern' && altFeld) {
            altFeld.value = '';
            try { altFeld.focus(); } catch (e) { logError('core.zustand', e); }
          } else {
            eingabe.value = '';
            try { eingabe.focus(); } catch (e) { logError('core.zustand', e); }
          }
        }
      } catch (e) {
        logError('core.zustand', e);
        if (fehler) fehler.textContent = t('pass.unknownError').replace('{error}', (e && e.message) || String(e));
      } finally {
        laeuft = false;
        ok.disabled = false;
      }
    };
    ab.onclick = abbrechen;
    const feldZuerst = felder.alt && altFeld ? altFeld : eingabe;
    modalOeffnen(modal, feldZuerst);
  });
}

// Frage nach einem Passwort (z. B. fuer eine verschluesselte
// Sicherung). Liefert das Passwort oder null (abgebrochen).
async function fragePasswort(text, bestaetigen) {
  const r = await passwortDialog({
    titel: t('pass.title'),
    text: String(text || ''),
    modus: bestaetigen ? 'zwei' : 'eins',
    onSubmit: async (w) => ({ ok: true, wert: w.passwort }),
  });
  return (r && r.ok) ? r.wert : null;
}

// Bestaetigungs-Dialog statt window.confirm (in Electron unzuverlaessig).
function bestaetigenDialog(text, opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const modal = document.getElementById('confirmModal');
  const titel = document.getElementById('confirmTitle');
  const textEl = document.getElementById('confirmText');
  const ok = document.getElementById('confirmOk');
  const ab = document.getElementById('confirmCancel');
  if (!modal || !ok || !ab) return Promise.resolve(false);
  if (_bestaetigenAktiv) {
    const alt = _bestaetigenAktiv;
    _bestaetigenAktiv = null;
    alt.abbrechen();
  }
  if (titel) titel.textContent = o.titel || t('confirm.title');
  if (textEl) textEl.textContent = String(text || '');
  if (ok) ok.textContent = o.okText || t('confirm.ok');
  if (ab) ab.textContent = o.cancelText || t('confirm.cancel');
  return new Promise((resolve) => {
    let beendet = false;
    const aufraeumen = () => {
      ok.onclick = null;
      ab.onclick = null;
      _modalAbbrechen.delete(modal);
      if (_bestaetigenAktiv && _bestaetigenAktiv.modal === modal) _bestaetigenAktiv = null;
    };
    const schliessen = (wert) => {
      if (beendet) return;
      beendet = true;
      aufraeumen();
      modalSchliessen(modal);
      resolve(!!wert);
    };
    const abbrechen = () => schliessen(false);
    _bestaetigenAktiv = { modal, abbrechen };
    _modalAbbrechen.set(modal, abbrechen);
    ok.onclick = () => schliessen(true);
    ab.onclick = abbrechen;
    modalOeffnen(modal, ab);
  });
}

// Nach window legen, damit die anderen Module die Funktionen finden.
//
// Wichtig: Die Dateien teilen sich den globalen Scope. Ohne das
// waeren die Funktionen nach der Aufteilung unerreichbar.
if (typeof window !== 'undefined') {
  /* __exportiert */
  window.oberstesOffenesModal = oberstesOffenesModal;
  window.fokusierbareElemente = fokusierbareElemente;
  window.fokusFalleBehandeln = fokusFalleBehandeln;
  window.modalOeffnen = modalOeffnen;
  window.modalSchliessen = modalSchliessen;
  window.modalGeaendert = modalGeaendert;
  window.dialogSchliessenMitFrage = dialogSchliessenMitFrage;
  window.sucheLeeren = sucheLeeren;
  window.passwortDialog = passwortDialog;
  window.bestaetigenDialog = bestaetigenDialog;
  window.fragePasswort = fragePasswort;
}
