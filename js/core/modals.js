// ============================================================
// Modals
// ============================================================
let _fokusVorher = null;

// Die Werte der Eingabefelder beim Oeffnen.
//
// Wichtig: ohne diese Merkung schloss ESC den Dialog auch dann, wenn
// der Nutzer eine Notiz getippt hatte. Der Text war weg, ohne dass
// irgendwo etwas darauf hinwies.
const _modalStartWerte = new WeakMap();

function modalOeffnen(modal, erstesFeld) {
  if (!modal) return;
  _fokusVorher = document.activeElement;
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
    const ziel = erstesFeld || modal.querySelector('input, select, textarea, button');
    if (ziel) { try { ziel.focus(); } catch (e) { logError('core.zustand', e); } }
  }, 30);
}

function modalSchliessen(modal) {
  if (!modal) return;
  modal.classList.add('hidden');
  // Wichtig: die Passwortfelder werden geleert. Sonst bleibt das
  // Klartext-Passwort im DOM stehen, bis der Dialog das naechste Mal
  // geoeffnet wird.
  try {
    for (const el of modal.querySelectorAll('input[type="password"]')) el.value = '';
  } catch (e) { logError('core.zustand', e); }
  if (_fokusVorher && typeof _fokusVorher.focus === 'function') {
    try { _fokusVorher.focus(); } catch (e) { logError('core.zustand', e); }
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

  const offen = Array.from(document.querySelectorAll('.modal:not(.hidden)')).pop();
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
  const offen = Array.from(document.querySelectorAll('.modal:not(.hidden)')).pop();
  if (!offen) return;
  const felder = Array.from(offen.querySelectorAll('input, select, textarea, button, [tabindex]'))
    .filter(el => !el.disabled && el.offsetParent !== null && el.tabIndex !== -1);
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
  const offen = Array.from(document.querySelectorAll('.modal:not(.hidden)')).pop();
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
// Frage nach einem Passwort (z. B. fuer eine verschluesselte
// Sicherung).
//
// Wichtig: Electron hat kein window.prompt(). Der Dialog gehoert
// deshalb ins HTML und wird hier geoeffnet. Zurueck kommt das
// Passwort oder null (abgebrochen).
let _passwortWarten = null;

function fragePasswort(text, bestaetigen) {
  const modal = document.getElementById('passModal');
  const eingabe = /** @type {HTMLInputElement | null} */ (document.getElementById('passInput'));
  const eingabe2 = /** @type {HTMLInputElement | null} */ (document.getElementById('passInput2'));
  const wiederholung = document.getElementById('passWiederholung');
  const hinweis = document.getElementById('passText');
  const fehler = document.getElementById('passFehler');
  const ok = document.getElementById('passOk');
  const ab = document.getElementById('passCancel');
  if (!modal || !eingabe || !ok || !ab) return Promise.resolve(null);
  // Eine noch offene Anfrage sauber abschliessen.
  if (_passwortWarten) { const alt = _passwortWarten; _passwortWarten = null; alt(null); }
  if (hinweis) hinweis.textContent = String(text || '');
  if (fehler) fehler.textContent = '';
  eingabe.value = '';
  if (eingabe2) eingabe2.value = '';
  if (wiederholung) wiederholung.style.display = bestaetigen ? '' : 'none';
  return new Promise((resolve) => {
    const fertig = (wert) => {
      _passwortWarten = null;
      eingabe.onkeydown = null;
      ok.onclick = null;
      ab.onclick = null;
      modalSchliessen(modal);
      resolve(wert);
    };
    _passwortWarten = fertig;
    ok.onclick = () => {
      const wert = String(eingabe.value || '');
      if (!wert) {
        if (fehler) fehler.textContent = t('pass.missing');
        eingabe.focus();
        return;
      }
      if (bestaetigen && eingabe2 && String(eingabe2.value || '') !== wert) {
        if (fehler) fehler.textContent = t('pass.mismatch');
        eingabe2.focus();
        return;
      }
      fertig(wert);
    };
    ab.onclick = () => fertig(null);
    eingabe.onkeydown = (e) => {
      // ESC schliesst nur diesen Dialog - nicht das darunterliegende
      // Einstellungsfenster.
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        fertig(null);
      }
    };
    modalOeffnen(modal, eingabe);
  });
}

// Nach window legen, damit die anderen Module die Funktionen finden.
//
// Wichtig: Die Dateien teilen sich den globalen Scope. Ohne das
// waeren die Funktionen nach der Aufteilung unerreichbar.
if (typeof window !== 'undefined') {
  /* __exportiert */
  window.modalOeffnen = modalOeffnen;
  window.modalSchliessen = modalSchliessen;
  window.modalGeaendert = modalGeaendert;
  window.dialogSchliessenMitFrage = dialogSchliessenMitFrage;
  window.sucheLeeren = sucheLeeren;
  window.fragePasswort = fragePasswort;
}
