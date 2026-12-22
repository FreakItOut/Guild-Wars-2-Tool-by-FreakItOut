// ============================================================
// Tastenkuerzel
// ============================================================
// Erlaubt, die App ohne Maus zu bedienen - wichtig, wenn mehrere
// Konten offen sind und man schnell zwischen ihnen wechseln will.
//
//   Strg+1 .. Strg+9  Konto 1-9 starten
//   Alt+1 .. Alt+9    Web-Reiter 1-9 wechseln
//   Strg+S            Einstellungen speichern
//   Strg+F            In der Eventliste suchen
//   F5                Event-Timer aktualisieren
//   ESC               offenes Modal schliessen (siehe core.js)
//
// Hinweis: In Electron braucht "Strg" nicht zusaetzlich "Alt" - manche
// Tastenkombinationen (Alt+Tab) sind vom System belegt und werden
// deshalb nicht verwendet.

// Die Reiter werden NICHT hier festgeschrieben, sondern aus dem DOM
// geholt. Vorher stand hier eine zweite, harte Kopie der Reiterliste -
// ein neuer Reiter in index.html war mit Alt+1..9 nicht erreichbar.
// Die Liste der Tastenkuerzel.
//
// Wichtig: sie steht hier und nicht im HTML. So wird sie beim
// Sprachwechsel nicht vergessen, und sie steht an einer Stelle.
const KURZEL_LISTE = [
  { kuerzel: 'Strg+1 … Strg+9', text: 'shortcut.acc1' },
  { kuerzel: 'Alt+1 … Alt+9, Alt+0', text: 'shortcut.tab1' },
  { kuerzel: 'Strg+S', text: 'shortcut.save' },
  { kuerzel: 'Strg+F', text: 'shortcut.find' },
  { kuerzel: 'F5', text: 'shortcut.refresh' },
  { kuerzel: 'Strg+R', text: 'shortcut.reload' },
  { kuerzel: 'Strg+W', text: 'shortcut.closeModal' },
  { kuerzel: 'ESC', text: 'shortcut.esc' },
  { kuerzel: 'Strg + Mausrad', text: 'shortcut.fontSize' },
];

// Den Dialog mit den Tastenkuerzeln fuellen und zeigen.
function zeigeTastenkuerzel() {
  try {
    const liste = document.getElementById('shortcutList');
    if (liste) {
      liste.innerHTML = KURZEL_LISTE.map(k =>
        '<tr><td class="shortcut-key"><kbd>' + esc(k.kuerzel) + '</kbd></td>'
        + '<td>' + esc(t(k.text)) + '</td></tr>').join('');
    }
    const modal = document.getElementById('shortcutModal');
    if (modal) modalOeffnen(modal, document.getElementById('shortcutClose'));
  } catch (e) {
    logError('shortcuts.speichern', e);
  }
}

// Die Schriftgroesse der Oberflaeche.
//
// Wichtig: auf einem 4K-Bildschirm ist die Schrift winzig, auf einem
// Laptop zu gross. Die Oberflaeche hat feste Pixelgroessen -
// deshalb wird die ganze Oberflaeche skaliert.
const FONT_KEY = 'gw2-font';

function holeSchriftGroesse() {
  try {
    const w = Number(localStorage.getItem(FONT_KEY));
    return (w >= 0.7 && w <= 2) ? w : 1;
  } catch (e) { return 1; }
}

function setzeSchriftGroesse(wert) {
  const f = Math.min(2, Math.max(0.7, Number(wert) || 1));
  try { localStorage.setItem(FONT_KEY, String(f)); } catch (e) { /* egal */ }
  try {
    if (typeof ansichtZoomAnwenden === 'function') ansichtZoomAnwenden();
    else document.body.style.zoom = String(f);
  } catch (e) { logError('shortcuts.speichern', e); }
}

function tabReihe() {
  try {
    return Array.from(document.querySelectorAll('.tab-btn[data-view]'));
  } catch (e) {
    logError('shortcuts.speichern', e);
    return [];
  }
}

// ============================================================
// Der Knopf fuer den Dialog.
const btnShortcuts = document.getElementById('btnShortcuts');
if (btnShortcuts) btnShortcuts.addEventListener('click', zeigeTastenkuerzel);
const btnShortcutClose = document.getElementById('shortcutClose');
if (btnShortcutClose) btnShortcutClose.addEventListener('click', () => modalSchliessen(document.getElementById('shortcutModal')));

// Desktop-Benachrichtigungen
// ============================================================
// Der Anmeldeklick dauert bis zu 91 Sekunden. Ohne Hinweis muss der
// Nutzer die Konto-Karte beobachten, um das Ergebnis zu sehen.
//
// Die Meldung geht ueber den Hauptprozess - dort wird die native
// Windows-Benachrichtigung erzeugt. Die Web-API des Renderers wird
// nur als Rueckfall genutzt, falls der Hauptprozess nicht antwortet.
const NOTIF_KEY = 'gw2-notify';

function benachrichtigungenAktiv() {
  try {
    const v = localStorage.getItem(NOTIF_KEY);
    if (v === 'off') return false;
    if (v === 'on') return true;
  } catch (e) { /* localStorage gesperrt */ }
  // Kein localStorage-Wert: die Config ist die Wahrheit. So wirkt
  // auch eine Aenderung aus dem Tray oder aus einem Import.
  try { return !(typeof config !== 'undefined' && config && config.notifyEnabled === false); }  catch (e) { logError('shortcuts.handler', e); }
  return true;
}

// Setzt die Benachrichtigungen an oder aus. Die Einstellung wird
// gespeichert, damit sie beim nächsten Start wieder gilt.
//
// Wichtig: sie wird auch in die Config geschrieben. Der Waelter fuer
// die Welt-Bosse laeuft im Hauptprozess - der kannte die Einstellung
// im localStorage nicht und meldete deshalb trotzdem (mit Ton).
function setzeBenachrichtigungen(an) {
  try { localStorage.setItem(NOTIF_KEY, an ? 'on' : 'off'); } catch (e) { logError('shortcuts.speichern', e); }
  try { if (typeof config !== 'undefined' && config) config.notifyEnabled = !!an; }  catch (e) { logError('shortcuts.handler', e); }
  try { window.api.setConfig({ notifyEnabled: !!an }); } catch (e) { logError('shortcuts.speichern', e); }
}

function zeigeMeldung(titel, text) {
  if (!benachrichtigungenAktiv()) return;
  // Hauptprozess bevorzugen - dort entsteht die native Meldung.
  try {
    if (window.api && typeof window.api.notify === 'function') {
      window.api.notify(titel, text).catch(() => {});
      return;
    }
  } catch (e) { /* Rueckfall auf die Web-API */ }
  try {
    if (typeof Notification === 'undefined') return;
    if (Notification.permission === 'denied') return;
    if (Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
      return;
    }
    new Notification(titel, { body: text, silent: true });
  } catch (e) {
    // Benachrichtigungen sind optional - ein Fehler darf nichts stoeren.
    logError('shortcuts.speichern', e);
  }
}

function initTastenkuerzel() {
  // Die gespeicherte Schriftgroesse anwenden.
  try { setzeSchriftGroesse(holeSchriftGroesse()); } catch (e) { /* egal */ }
  document.addEventListener('keydown', async (e) => {
    // In Eingabefeldern nur die Kuerzel zulassen, die dort sinnvoll sind.
    const inFeld = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '');
    await verarbeiteKuerzel({
      key: e.key,
      ctrlKey: e.ctrlKey,
      altKey: e.altKey,
      shiftKey: e.shiftKey,
      inFeld: inFeld,
      verhindern: () => { try { e.preventDefault(); } catch (err) { /* egal */ } },
    });
  });

  // Tastendruecke aus den Web-Reitern.
  //
  // Wichtig: in einem eingebetteten Webview erreicht der Tastendruck
  // das Host-Dokument nie ("You can not add keyboard ... event
  // listeners to webview"). Ohne diesen Weg waeren in 11 von 13
  // Reitern alle Kuerzel tot. Der Hauptprozess leitet sie deshalb
  // weiter.
  if (window.api.onShortcutKey) {
    window.api.onShortcutKey(d => {
      if (typeof istGesperrt === 'function' && istGesperrt()) return;
      verarbeiteKuerzel({
        key: d.key,
        ctrlKey: !!d.ctrlKey,
        altKey: !!d.altKey,
        shiftKey: !!d.shiftKey,
        inFeld: false,
        verhindern: () => { /* der Gast hat es schon gefangen */ },
      });
    });
  }
}

// Die eigentliche Kuerzel-Logik.
//
// Ausgelagert, damit sie sowohl vom Host-Dokument als auch von den
// aus den Web-Reitern weitergeleiteten Tastendruecken benutzt werden
// kann.
async function verarbeiteKuerzel(e) {
  const inFeld = !!e.inFeld;
  const verhindern = e.verhindern || (() => {});
  // Waehrend der Sperre sind alle Kuerzel blockiert.
  if (typeof istGesperrt === 'function' && istGesperrt()) { verhindern(); return; }
  const kbCfg = (typeof config !== 'undefined' && config) ? config.keybindings : undefined;
  const kbPasst = (aktion, standard) => (typeof keybindingPasst === 'function')
    ? keybindingPasst(kbCfg, aktion, e) : !!standard;

    // ---- Strg+K: Befehlspalette ----
    //
    // Wichtig: Die Palette hatte ihren eigenen Listener nur am
    // Hauptdokument. In einem Web-Reiter kam Strg+K nie an. Jetzt
    // laeuft es ueber denselben Weg wie die anderen Kuerzel.
    const paletteStandard = e.ctrlKey && !e.altKey && !e.shiftKey && String(e.key).toLowerCase() === 'k';
    if (kbPasst('palette', paletteStandard)) {
      verhindern();
      if (typeof paletteOeffnen === 'function') paletteOeffnen();
      return;
    }

    // ---- Strg+1 .. Strg+9: Konto starten ----
    //
    // Wichtig: nicht, wenn der Cursor in einem Eingabefeld steht. Ein
    // Versehen wuerde GW2 starten - das dauert 90 Sekunden bis zur
    // Anmeldung und wechselt dabei die Local.dat.
    if (e.ctrlKey && !e.altKey && !e.shiftKey && /^[1-9]$/.test(e.key) && !inFeld) {
      const nummer = Number(e.key);
      // Wichtig: ist ein Dialog offen, passiert gar nichts.
      //
      // Vorher wurde nur geprueft, ob der Cursor in einem
      // Eingabefeld steht. Im Einstellungsdialog (Fokus auf einem
      // Knopf) startete Strg+1 also GW2 - das Local.dat wurde
      // getauscht, und der Nutzer bekam 90 Sekunden lang nichts mit.
      if (document.querySelector('.modal:not(.hidden)')) return;
      // Wichtig: die ANGEZEIGTE Reihenfolge, nicht die der Config.
      // Sonst war Strg+2 nach dem Sortieren (Name, Spielzeit, ...)
      // ein anderes Konto - fuer den Nutzer nicht nachvollziehbar.
      const konten = (typeof filtereKonten === 'function')
        ? filtereKonten()
        : ((config && config.accounts) || []);
      const konto = konten[nummer - 1];
      if (!konto) return;
      verhindern();
      // Nicht doppelt starten
      if (accIsRunning(konto)) {
        appendLog(t('shortcut.alreadyRunning').replace('{name}', accName(konto.id)));
        return;
      }
      await onAccountAction(konto.id, 'start');
      return;
    }

    // ---- Alt+1 .. Alt+9, Alt+0: Web-Reiter wechseln ----
    //
    // Wichtig: die Reiter kommen aus dem DOM (siehe tabReihe). Vorher
    // stand hier eine zweite, harte Kopie der Liste - ein neuer Reiter
    // in index.html war nicht erreichbar. Alt+0 ist der zehnte Reiter.
    if (e.altKey && !e.ctrlKey && !e.shiftKey && /^[0-9]$/.test(e.key)) {
      const nummer = e.key === '0' ? 10 : Number(e.key);
      const reiter = tabReihe();
      const knopf = reiter[nummer - 1];
      if (!knopf) return;
      verhindern();
      knopf.click();
      return;
    }

    // ---- Strg+S: Einstellungen speichern ----
    const saveStandard = e.ctrlKey && !e.altKey && (e.key === 's' || e.key === 'S');
    if (kbPasst('save', saveStandard)) {
      const modal = document.getElementById('settingsModal');
      if (modal && !modal.classList.contains('hidden')) {
        verhindern();
        const knopf = document.getElementById('setSave');
        if (knopf) knopf.click();
        return;
      }
    }

    // ---- Strg+F: Eventliste-Suchfeld fokussieren ----
    //
    // Wichtig: das Suchfeld liegt im Event-Timer-Reiter. Ist dieser
    // nicht sichtbar, passiert beim Klick auf Strg+F gar nichts - der
    // Nutzer wusste nicht, woher die Suche kam. Deshalb wird der
    // Reiter vorher eingeblendet.
    const findStandard = (function () {
      if (e.ctrlKey && !e.altKey && (e.key === 'f' || e.key === 'F')) return true;
      return false;
    })();
    if (kbPasst('find', findStandard)) {
      // Wichtig: nur, wenn der Eventtimer sichtbar ist. Sonst
      // wurde die Taste in 11 von 13 Reitern abgefangen - die
      // Seitensuche in Metabattle und Co. war tot.
      const evSichtbar = document.querySelector('.view[data-view="events"]:not(.hidden)');
      if (!evSichtbar) return;
      const suche = document.getElementById('evSuche');
      if (!suche) return;
      verhindern();
      const reiter = document.querySelector('.tab-btn[data-view="events"]');
      if (reiter) reiter.click();
      // Der Reiterwechsel braucht einen Tick, dann ist der Abschnitt
      // sichtbar und das Feld kann den Fokus bekommen.
      setTimeout(() => {
        try { suche.focus(); suche.select(); } catch (err) { logError('shortcuts.speichern', err); }
      }, 60);
      return;
    }

    // ---- F5 und Strg+R: neu laden ----
    //
    // Ohne das abzufangen laedt Chromium die App neu - die Eingabe im
    // Suchfeld und das Protokoll sind weg. Das ist keine Kleinigkeit:
    // es sieht aus, als wuerde das Tool abstuerzen.
    const reloadStandard = e.ctrlKey && !e.altKey && !e.shiftKey && (e.key === 'r' || e.key === 'R');
    if (e.key === 'F5' || kbPasst('reload', reloadStandard)) {
      verhindern();
      if (e.key === 'F5') { ladeEventtimer(true); return; }
      // Strg+R laedt den aktiven Web-Reiter neu. Vorher wurde es
      // abgefangen und es passierte gar nichts - der Nutzer wusste
      // nicht, ob die Taste angekommen ist.
      try {
        const sichtbar = document.querySelector('.view:not(.hidden)');
        const wv = sichtbar ? sichtbar.querySelector('webview') : null;
        if (wv && wv.reload) wv.reload();
      } catch (err) { logError('shortcuts.speichern', err); }
      return;
    }

    // ---- Strg+Mausrad: die Schriftgroesse ----
    //
    // Wichtig: die Oberflaeche hat feste Pixelgroessen. Ohne das
    // muesste man die Systemschrift aendern - die betrifft aber
    // auch alle anderen Programme.
    if (e.ctrlKey && !e.altKey && !e.shiftKey && e.deltaY) {
      verhindern();
      setzeSchriftGroesse(holeSchriftGroesse() + (e.deltaY > 0 ? -0.1 : 0.1));
      return;
    }

    // ---- Strg+W: offenen Dialog schliessen ----
    //
    // Ohne das schliesst Strg+W das ganze Fenster. Die App laeuft
    // weiter (das Tray ist immer da) - der Nutzer glaubt, sie sei
    // abgestuerzt, waehrend GW2 weiterlaeuft.
    const closeStandard = e.ctrlKey && !e.altKey && !e.shiftKey && (e.key === 'w' || e.key === 'W');
    if (kbPasst('close', closeStandard)) {
      const offen = document.querySelector('.modal:not(.hidden)');
      if (offen) {
        verhindern();
        // Wichtig: mit Rueckfrage. ESC fragt nach, wenn im Dialog
        // etwas getippt wurde - Strg+W schloss vorher sofort. Der
        // Nutzer verlor so Notiz, E-Mail, Charakter und Passwort
        // ohne jede Meldung.
        if (typeof dialogSchliessenMitFrage === 'function') dialogSchliessenMitFrage(offen);
        else if (typeof modalSchliessen === 'function') modalSchliessen(offen);
        return;
      }
    }
}