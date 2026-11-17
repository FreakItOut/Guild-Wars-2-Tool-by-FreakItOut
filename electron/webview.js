// ============================================================
// Web-Reiter: Tastenkuerzel und Navigation
// ============================================================
// Ausgelagert aus main.js. Hier steht alles, was mit den
// eingebetteten Seiten zu tun hat.
const { shell } = require('electron');

// Die Tastenkuerzel, die auch in einem Web-Reiter gelten sollen.
const WEBVIEW_KUERZEL = ['F5', 'f', 'r', 'k', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

// Tastendruecke aus einem Webview an den Renderer weiterleiten.
//
// Wichtig: Electron laesst keine Tasten-Listener auf einem <webview>
// zu ("You can not add keyboard, mouse, and scroll event listeners to
// webview"). Die Ereignisse des Gasts erreichen das Host-Dokument
// also nie - ohne diese Weiterleitung waeren in den 11 Web-Reitern
// alle Kuerzel tot.
function webviewKuerzelWeiterleiten(contents, getWindow) {
  contents.on('before-input-event', (event, input) => {
    if (!input || input.type !== 'keyDown') return;
    const key = String(input.key || '');
    if (!WEBVIEW_KUERZEL.includes(key)) return;
    // Nur die Kuerzel des Tools abfangen. F5 laedt sonst die
    // Gastseite statt des Event-Timers.
    const istUnser = key === 'F5'
      || (input.control && !input.alt && /^[1-9]$/.test(key))
      || (input.alt && !input.control && /^[1-9]$/.test(key))
      || (input.control && !input.alt && (key === 'f' || key === 'F' || key === 'r' || key === 'R' || key === 'k' || key === 'K'));
    if (!istUnser) return;
    try { event.preventDefault(); } catch (e) { /* egal */ }
    const w = getWindow && getWindow();
    if (!w || w.isDestroyed()) return;
    try {
      w.webContents.send('shortcut:key', {
        key: key,
        ctrlKey: !!input.control,
        altKey: !!input.alt,
        shiftKey: !!input.shift,
      });
    } catch (e) { /* Fenster nicht geladen */ }
  });
}

// Die Webview auf ihrer Seite halten.
//
// Wichtig: beim <webview> hat das preventDefault() im
// will-navigate-Ereignis KEINE Wirkung (Electron sagt das ausdruecklich).
// Im Hauptprozess auf dem webContents wirkt es dagegen. Deshalb wird
// die Bremsung hier gemacht und nicht im Renderer.
//
// Regel: die Seite darf innerhalb ihrer Domain bleiben. Ein Link auf
// eine fremde Seite oeffnet sich im normalen Browser.
function webviewNavigationBremsen(contents, ctx) {
  let startHost = '';
  contents.on('did-start-navigation', (_e, url) => {
    // Wichtig: der Host wird bei jeder erlaubten Navigation
    // aktualisiert. Vorher blieb der erste Host stehen - nach einem
    // Reiterwechsel galt dadurch die Bremse der alten Seite.
    try {
      const host = new URL(url).hostname.toLowerCase();
      if (host) startHost = host;
    } catch (e) { /* egal */ }
  });
  // Die eigentliche Pruefung. Sie gilt fuer will-navigate UND fuer
  // will-redirect.
  //
  // Wichtig: bei einer serverseitigen Weiterleitung (301/302) feuert
  // will-navigate NICHT. Ohne den Redirect-Handler konnte eine
  // (kompromittierte) Seite eine beliebige fremde Seite in das Tool
  // holen - mit den Cookies der Partition und ohne jede Meldung.
  const pruefen = (event, url) => {
    try {
      const ziel = new URL(url);
      const zielHost = ziel.hostname.toLowerCase();
      if (!/^https?:$/.test(ziel.protocol)) { event.preventDefault(); return; }
      // Ist noch keine eigene Domain bekannt, ist das die erste echte
      // Navigation - die wird erlaubt und merkt sich den Host.
      //
      // Wichtig: about:blank hat keinen Hostnamen. Das ist keine
      // Domain - deshalb wird nichts gemerkt (sonst waere die Bremse
      // aus und die Webview duerfte auf fremde Seiten springen).
      if (!startHost) {
        if (!zielHost) return;
        startHost = zielHost;
        return;
      }
      // Die eigene Domain (mit www.) darf bleiben.
      if (gleicheDomain(startHost, zielHost)) return;
      // Wichtig: hier wird JEDE fremde Hauptnavigation geblockt.
      //
      // Bilder, Schriften und CSS werden davon NICHT beruehrt - die
      // loesen kein will-navigate aus. Eine Ausnahme fuer "Assets"
      // an dieser Stelle waere deshalb wirkungslos UND gefaehrlich:
      // sie wuerde jede fremde Seite erlauben, sobald der Start-Host
      // "gw2" enthaelt.
      event.preventDefault();
      // Wichtig: die fremde Seite wird geblockt - es oeffnet sich
      // NICHTS.
      //
      // Vorher ging sie in den externen Browser, danach in ein Fenster
      // im Tool. Beides hat der Nutzer als "unerwenschte Tabs"
      // empfunden. Jetzt bleibt die Seite stehen.
      //
      // Ausweichen kann man ueber die Adresszeile (die umgeht die
      // Bremse, weil sie nicht vom Benutzer in der Seite ausgeloest
      // wird) oder ueber den Knopf in der Werkzeugleiste.
      try {
        if (ctx && typeof ctx.blockiereNavigation === 'function') {
          ctx.blockiereNavigation(url, contents);
        }
      } catch (e) { /* egal */ }
    } catch (e) {
      try { event.preventDefault(); } catch (e2) { /* egal */ }
    }
  };

  contents.on('will-navigate', (event, url) => {
    pruefen(event, url);
  });

  contents.on('will-redirect', (event, url) => {
    pruefen(event, url);
  });
}

// Gehoeren zwei Hosts zur selben Seite? (example.com ~ www.example.com)
//
// Wichtig: ein leerer Host bedeutet "unbekannt" - und das ist NICHT
// "gleich". Vorher gab ein leerer Host "true" zurueck: war die erste
// Navigation about:blank, blieb startHost leer, und die Bremse war
// damit komplett aus - die Webview durfte auf beliebige Seiten
// springen (und deren Cookies lagen in derselben Partition).
function gleicheDomain(a, b) {
  if (!a || !b) return false;
  const kurz = (h) => h.replace(/^www\./, '');
  if (kurz(a) === kurz(b)) return true;
  // Wichtig: nur echte Subdomains der Start-Domain sind erlaubt.
  //
  // Vorher war der Vergleich symmetrisch - damit war auch die
  // Parent-Domain erlaubt (von gw2.henahax.net auch henahax.net),
  // und von dort aus jede Subdomain. Die Zielseite erbt dann die
  // Cookies der Partition.
  return kurz(b).endsWith('.' + kurz(a));
}

module.exports = { webviewKuerzelWeiterleiten, webviewNavigationBremsen, gleicheDomain };
