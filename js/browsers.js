// ============================================================
// Web-Reiter: Webseitenlisten und Browser-Werkzeugleiste
// ============================================================
// Teildatei von renderer.js. Die Dateien teilen sich den globalen
// Scope, deshalb keine Modul-Imports noetig - die Ladereihenfolge
// steht in index.html.

// ============================================================
// Web-Reiter
// ============================================================
// Jeder Web-Reiter steht hier mit allem, was er braucht:
//   prefix    - Praefix der Element-IDs (farmSelect, farmWebview ...)
//   view      - Name der Ansicht (data-view)
//   id        - ID der Sektion
//   titel     - Ueberschrift (Sprachschluessel)
//   hinweis   - kleiner Text neben der Ueberschrift (Sprachschluessel)
//   partition - Persistenzordner der Webview (Cookies, lokale Daten)
//   auswahl   - zeigt die Auswahlliste der Seiten an
//   erledigt  - zeigt den Knopf "Als erledigt markieren" an
//   sites     - die Webseiten selbst
//
// Die Sektionen werden daraus erzeugt (buildWebTabs). Im HTML stand
// dieselbe Werkzeugleiste elfmal fast wortgleich - jetzt gibt es sie
// nur noch einmal. Ein neuer Reiter braucht deshalb nur einen
// Eintrag hier und einen Knopf in der Kopfleiste.
const WEB_TABS = [
  {
    // Die eigenen Webseiten bekommen einen eigenen Reiter.
    //
    // Wichtig: vorher gab es nur die Moeglichkeit, sie in den
    // Einstellungen zu merken - und dann standen sie ganz hinten in
    // der Auswahlliste jedes Web-Reiters. Man konnte sie weder
    // sehen noch loeschen.
    prefix: 'own', view: 'ownsites', id: 'viewOwnSites',
    titel: 'sec.ownSites', hinweis: 'tab.ownSitesHint',
    partition: 'ownsites', auswahl: false, erledigt: false,
    eigene: true,
    sites: [],
  },
  {
    prefix: 'eff', view: 'efficiency', id: 'viewEfficiency',
    titel: 'tab.efficiency', hinweis: 'tab.efficiencyHint',
    partition: 'efficiency', auswahl: false, erledigt: false,
    sites: [
      { name: 'GW2 Efficiency', descKey: 'desc.efficiency', url: 'https://gw2efficiency.com/', apiKey: true },
    ],
  },
  {
    prefix: 'farm', view: 'farming', id: 'viewFarming',
    titel: 'sec.farming', hinweis: 'tab.farmingHint',
    partition: 'farming', auswahl: true, erledigt: true,
    sites: [
      { name: 'Fast Farming Community', descKey: 'desc.farmingCommunity', url: 'https://fast.farming-community.eu/' },
      { name: 'GW2 What To Farm', descKey: 'desc.gw2wtf', url: 'https://gw2wtf.com/' },
      { name: 'True Farming', descKey: 'desc.trueFarming', url: 'https://www.true-farming.com/' },
      { name: 'Peu Research Center', descKey: 'desc.peu', url: 'https://www.peuresearchcenter.com/' },
    ],
  },
  {
    prefix: 'trade', view: 'trading', id: 'viewTrading',
    titel: 'sec.trading', hinweis: 'tab.tradingHint',
    partition: 'trading', auswahl: true, erledigt: false,
    sites: [
      { name: 'GW2BLTC', descKey: 'desc.gw2bltc', url: 'https://www.gw2bltc.com/' },
      { name: 'GW2TP', descKey: 'desc.gw2tp', url: 'https://www.gw2tp.com/' },
    ],
  },
  {
    prefix: 'build', view: 'builds', id: 'viewBuilds',
    titel: 'sec.builds', hinweis: 'tab.buildsHint',
    partition: 'builds', auswahl: true, erledigt: false,
    sites: [
      { name: 'Metabattle', descKey: 'desc.metabattle', url: 'https://metabattle.com/wiki/MetaBattle_Wiki' },
      { name: 'Snowcrows', descKey: 'desc.snowcrows', url: 'https://snowcrows.com/en/home' },
      { name: 'Hardstuck GG', descKey: 'desc.hardstuck', url: 'https://hardstuck.gg/gw2/builds/' },
      { name: 'Discretize', descKey: 'desc.discretize', url: 'https://discretize.eu/builds/' },
      { name: 'GW2Skills', descKey: 'desc.gw2skills', url: 'https://de.gw2skills.net/editor/' },
      { name: 'GuildJen Builds', descKey: 'desc.guildjenBuilds', url: 'https://guildjen.com/builds/' },
      { name: 'GW2Mists', descKey: 'desc.gw2mists', url: 'https://gw2mists.com/' },
      { name: 'AW2 Help', descKey: 'desc.aw2', url: 'https://aw2.help/' },
    ],
  },
  {
    prefix: 'tool', view: 'tools', id: 'viewTools',
    titel: 'sec.tools', hinweis: 'tab.toolsHint',
    partition: 'tools', auswahl: true, erledigt: false,
    sites: [
      { name: 'GW2Crafts', descKey: 'desc.gw2crafts', url: 'https://gw2crafts.net/' },
      { name: 'GW2 Wiki', descKey: 'desc.gw2wiki', url: 'https://wiki-de.guildwars2.com/wiki/Hauptseite' },
      { name: 'Event Timer (Wiki)', descKey: 'desc.eventTimerWiki', url: 'https://wiki-de.guildwars2.com/wiki/Event-Timer' },
      // Wichtig: Der Rechner sagt, wie viele Pips und Tickets die
      // WvW-Belohnung bringt - Platzierung, Rang und Boni eingerechnet.
      // Das gab es vorher gar nicht.
      { name: 'WvW Pip Tally', descKey: 'desc.wvwPipTally', url: 'https://thryphore.github.io/wvw-pip-tally/' },
      // Wichtig: Rechnet den Handelsposten-Gewinn NACH den Steuern aus
      // und zeigt die laufenden WvW-Matches.
      //
      // Wichtig: Hier wird KEIN "apiKey: true" gesetzt. GW2 Ninja
      // nimmt den Schluessel nicht als Query-Parameter - der Nutzer
      // traegt ihn in den Einstellungen der Seite selbst ein. Mit
      // "apiKey: true" wuerde der Schluessel nur in der Adresse
      // stehen (und damit im Verlauf, in der Cloud-Sync und fuer
      // Erweiterungen sichtbar) - ohne Nutzen.
      { name: 'GW2 Ninja', descKey: 'desc.gw2Ninja', url: 'https://gw2.ninja/' },
    ],
  },
  {
    prefix: 'guide', view: 'guides', id: 'viewGuides',
    titel: 'sec.guides', hinweis: 'tab.guidesHint',
    partition: 'guides', auswahl: true, erledigt: false,
    sites: [
      { name: 'Tekkit\'s Workshop', descKey: 'desc.tekkit', url: 'https://tekkitsworkshop.net/guides/' },
      { name: 'Lore-Line Erfolge', descKey: 'desc.loreLine', url: 'https://loreline.de/erfolge/' },
      // Wichtig: Die offizielle Datenbank von ArenaNet. Rezepte,
      // Fertigkeitswerte, Preise, Marken und Buy-vs-Craft. Deutsch und
      // ohne API-Schluessel.
      { name: 'Offizielle Datenbank', descKey: 'desc.offizielleDatenbank', url: 'https://gw2.guildwars.games/de' },
    ],
  },
  {
    prefix: 'crafting', view: 'crafting', id: 'viewCrafting',
    titel: 'sec.crafting', hinweis: 'tab.craftingHint',
    partition: 'crafting', auswahl: true, erledigt: false,
    sites: [
      { name: 'The Legendary Quest', descKey: 'desc.legendaryQuest', url: 'https://redglow.github.io/TheLegendaryQuest/' },
      { name: 'Canicraft', descKey: 'desc.canicraft', url: 'https://canicraft.com/' },
    ],
  },
  {
    prefix: 'addon', view: 'addon', id: 'viewAddon',
    titel: 'sec.addon', hinweis: 'tab.addonHint',
    partition: 'addon', auswahl: true, erledigt: false,
    sites: [
      { name: 'RaidCore Nexus', descKey: 'desc.raidcore', url: 'https://raidcore.gg/Nexus' },
      { name: 'Blish HUD', descKey: 'desc.blish', url: 'https://blishhud.com/' },
    ],
  },
  {
    prefix: 'fashion', view: 'fashion', id: 'viewFashion',
    titel: 'sec.fashion', hinweis: 'tab.fashionHint',
    partition: 'fashion', auswahl: true, erledigt: false,
    sites: [
      { name: 'GW2 Fashions', descKey: 'desc.fashions', url: 'https://gw2fashions.com/' },
      { name: 'Dyes', descKey: 'desc.dyes', url: 'https://kulinda.github.io/dyes/' },
    ],
  },
  {
    prefix: 'homestead', view: 'homestead', id: 'viewHomestead',
    titel: 'sec.homestead', hinweis: 'tab.homesteadHint',
    partition: 'homestead', auswahl: true, erledigt: false,
    sites: [
      { name: 'Homestead Tool', descKey: 'desc.homesteadTool', url: 'https://gw2homesteadtool.com/' },
      { name: 'GW2 Homes', descKey: 'desc.gw2homes', url: 'https://gw2.homes/' },
      { name: 'Homestead Studio', descKey: 'desc.homesteadStudio', url: 'https://homesteadstudio.nl/' },
      { name: 'Deco Tools', descKey: 'desc.decoTools', url: 'https://gw2decotools.com/' },
    ],
  },
  {
    prefix: 'magicfind', view: 'magicfind', id: 'viewMagicfind',
    titel: 'sec.magicfind', hinweis: 'tab.magicfindHint',
    partition: 'magicfind', auswahl: false, erledigt: false,
    sites: [
      { name: 'Magisches Gespür', descKey: 'desc.magicFind', url: 'https://gw2.henahax.net/magicfind' },
    ],
  },
];

// Zuordnung Praefix -> Seiten. Wird fuer die Auswahllisten gebraucht.
const WEB_SITES = {};
for (const tab of WEB_TABS) WEB_SITES[tab.prefix] = tab.sites;

// Manche Seiten brauchen den GW2-API-Schluessel (GW2 Efficiency etwa).
//
// Die Einstellungen versprechen ausdruecklich, dass der Schluessel fuer
// die Webseiten da ist - bisher wurde er aber nirgends verwendet. Die
// Seite bekam ihn nie zu sehen.
function apiKeyFuerAktivesKonto() {
  const id = config && config.activeAccountId;
  const konto = id && Array.isArray(config.accounts)
    ? config.accounts.find(a => a.id === id)
    : null;
  return (konto && konto.apiKey) || (config && config.apiKey) || '';
}

function mitApiKey(url, seite) {
  if (!seite || !seite.apiKey) return url;
  const key = apiKeyFuerAktivesKonto();
  if (!key) return url;
  try {
    const u = new URL(url);
    if (!u.searchParams.get('api_key')) u.searchParams.set('api_key', key);
    return u.toString();
  } catch (e) {
    return url;
  }
}

// Den API-Schluessel aus einer Adresse entfernen.
//
// Wichtig: der Schluessel steht als Query-Parameter in der Adresse
// (das ist die einzige Moeglichkeit, wie die Seite ihn bekommt).
// Beim Knopf "extern oeffnen" waere er damit in der History des
// Systembrowsers, ggf. in der Cloud-Sync und fuer Browser-Erweiterungen
// sichtbar. Beim Anzeigen im Adressfeld stand er zudem sichtbar auf
// dem Bildschirm.
function ohneApiKey(url) {
  try {
    const u = new URL(String(url || ''));
    if (u.searchParams.has('api_key')) {
      u.searchParams.delete('api_key');
      return u.toString();
    }
  } catch (e) { /* keine URL - dann unveraendert zurueckgeben */ }
  return String(url || '');
}

// ============================================================
// Sektionen der Web-Reiter erzeugen
// ============================================================
// Die Sektion wird per DOM erzeugt und nicht per innerHTML - das
// <webview>-Element wird von Electron als eigener Baustein
// registriert und muss ein echtes Element sein.

// Ein Knopf der Werkzeugleiste.
function webKnopf(tab, teilen, sprachschluessel, symbol) {
  const knopf = document.createElement('button');
  knopf.id = tab.prefix + teilen;
  knopf.type = 'button';
  knopf.className = 'btn btn-sm';
  knopf.dataset.i18nTitle = sprachschluessel;
  knopf.dataset.i18nAriaLabel = sprachschluessel;
  knopf.title = symbol;
  knopf.setAttribute('aria-label', symbol);
  knopf.textContent = symbol;
  return knopf;
}

// Die Werkzeugleiste: Auswahlliste, zurueck/vor, neu laden, URL,
// extern oeffnen, dunkel schalten, Auswahl kopieren.
// Der Zoom der Web-Reiter.
//
// Wichtig: auf kleinen Bildschirmen sind die eingebetteten Seiten
// unlesbar. Ohne Zoom bleibt nur der Umweg ueber den externen
// Browser - und dann ist die Seite gar nicht im Tool.
//
// Der Zoom gilt je Reiter: Handelsseiten brauchen mehr, Build-Seiten
// weniger. Vorher gab es EINEN Wert fuer alle Reiter - wer die
// Handelsseite vergroesserte, bekam auch die Build-Seite riesig.
const ZOOM_KEY = 'gw2-zoom';

function zoomKey(prefix) {
  return prefix ? 'gw2-zoom-' + prefix : ZOOM_KEY;
}

function holeZoom(prefix) {
  try {
    const eigen = prefix ? Number(localStorage.getItem(zoomKey(prefix))) : NaN;
    if (eigen >= 0.5 && eigen <= 3) return eigen;
    const w = Number(localStorage.getItem(ZOOM_KEY));
    return (w >= 0.5 && w <= 3) ? w : 1;
  } catch (e) { return 1; }
}

function setzeZoom(prefix, wert) {
  if (typeof prefix === 'number' && wert === undefined) { wert = prefix; prefix = ''; }
  const neu = Math.min(3, Math.max(0.5, Number(wert) || 1));
  try { localStorage.setItem(zoomKey(prefix), String(neu)); } catch (e) { /* egal */ }
  if (prefix && typeof webZoomHostMerken === 'function') webZoomHostMerken(prefix, neu);
  if (!prefix) {
    // Ohne Reiter gilt der Wert fuer alle.
    try { localStorage.setItem(ZOOM_KEY, String(neu)); } catch (e) { /* egal */ }
    document.querySelectorAll('webview').forEach(wv => {
      try { if (wv.setZoomFactor) wv.setZoomFactor(neu); }  catch (e) { logError('browsers.sektion', e); }
    });
    return;
  }
  const wv = document.getElementById(prefix + 'Webview');
  try { if (wv && wv.setZoomFactor) wv.setZoomFactor(neu); } catch (e) { /* egal */ }
}

// Den Zoom auf einen Webview anwenden.
function wendeZoomAn(wv) {
  try {
    if (!wv) return;
    const prefix = String(wv.id || '').replace(/Webview$/, '');
    const wert = holeZoom(prefix);
    if (wv.setZoomFactor) wv.setZoomFactor(wert);
    else wv.setAttribute('zoomfactor', String(wert));
  } catch (e) { /* egal */ }
}
function webWerkzeugleiste(tab) {
  const leiste = document.createElement('div');
  leiste.className = 'browser-toolbar';
  if (tab.auswahl) {
    const auswahl = document.createElement('select');
    auswahl.id = tab.prefix + 'Select';
    auswahl.className = 'btn view-switch farm-site-select';
    const option = document.createElement('option');
    option.value = '';
    option.dataset.i18n = 'browser.choose';
    auswahl.appendChild(option);
    leiste.appendChild(auswahl);
  }
  leiste.appendChild(webKnopf(tab, 'Back', 'btn.back', '◀'));
  leiste.appendChild(webKnopf(tab, 'Forward', 'btn.forward', '▶'));
  leiste.appendChild(webKnopf(tab, 'Reload', 'btn.reload', '⟳'));

  // Die Adresszeile.
  //
  // Wichtig: das ist ein Eingabefeld, kein blosses Textfeld. Vorher
  // konnte man keine Adresse eingeben - eine eigene Seite (etwa
  // item64.com/item/12345) war damit nicht erreichbar.
  const url = document.createElement('input');
  url.id = tab.prefix + 'Url';
  url.className = 'muted small web-url';
  url.type = 'text';
  url.spellcheck = false;
  url.placeholder = 'https://…';
  url.title = t('web.addressHint');
  leiste.appendChild(url);

  leiste.appendChild(webKnopf(tab, 'OpenExternal', 'btn.openExternal', '↗'));
  leiste.appendChild(webKnopf(tab, 'Dark', 'btn.dark', '◐'));
  leiste.appendChild(webKnopf(tab, 'Copy', 'btn.copy', '⧉'));
  if (tab.erledigt) leiste.appendChild(webKnopf(tab, 'Done', 'btn.done', '⬜'));
  // Der Zoom.
  {
    const knopf = (text, schluessel, fn) => {
      const b = document.createElement('button');
      b.className = 'btn btn-sm';
      b.textContent = text;
      b.title = t(schluessel);
      b.dataset.i18nTitle = schluessel;
      b.dataset.i18nAriaLabel = schluessel;
      b.setAttribute('aria-label', t(schluessel));
      b.addEventListener('click', fn);
      return b;
    };
    leiste.appendChild(knopf('-', 'web.zoomOut', () => setzeZoom(tab.prefix, holeZoom(tab.prefix) - 0.1)));
    leiste.appendChild(knopf('+', 'web.zoomIn', () => setzeZoom(tab.prefix, holeZoom(tab.prefix) + 0.1)));
    leiste.appendChild(knopf('1:1', 'web.zoomReset', () => setzeZoom(tab.prefix, 1)));
  }
  // Und der Vollbild-Modus.
  {
    const b = document.createElement('button');
    b.className = 'btn btn-sm';
    b.textContent = '⛶';
    b.title = t('web.fullscreen');
    b.dataset.i18nTitle = 'web.fullscreen';
    b.dataset.i18nAriaLabel = 'web.fullscreen';
    b.setAttribute('aria-label', t('web.fullscreen'));
    b.addEventListener('click', () => {
      const karte = leiste.closest('.farm-browser');
      if (karte) karte.classList.toggle('vollbild');
    });
    leiste.appendChild(b);
  }

  // Und die Wochenuebersicht der Farm-Routen.
  //
  // Wichtig: welche Route an wie vielen Tagen lief. Vorher gab es nur
  // "heute erledigt" - welche Route an welchem Tag lief, war danach
  // nicht mehr sichtbar.
  if (tab.erledigt) {
    const woche = document.createElement('span');
    woche.id = tab.prefix + 'Woche';
    woche.className = 'muted small farm-week';
    leiste.appendChild(woche);
  }

  return leiste;
}

// Die Webview selbst. Jede bekommt einen eigenen Persistenzordner,
// damit sich die Webseiten nicht gegenseitig die Cookies teilen.
//
// Wichtig: das Attribut "keepalive" gibt es beim <webview> nicht
// (Electron listet es nicht auf) - es hat also nie gewirkt. Der
// Kommentar im Kern-Modul versprach daraufhin etwas Falsches.
function webViewElement(tab) {
  const wv = document.createElement('webview');
  wv.id = tab.prefix + 'Webview';
  wv.setAttribute('src', 'about:blank');
  wv.setAttribute('partition', 'persist:' + tab.partition);
  // Wichtig: Popups erlauben. Ohne das wird das Fenster des
  // Cookie-Banners geblockt - die Zustimmung kommt gar nicht
  // zustande und das Banner bleibt fuer immer stehen.
  //
  // Es oeffnet sich trotzdem hoechstens ein Fenster je Reiter
  // (siehe electron/main.js).
  wv.setAttribute('allowpopups', 'true');
  wv.className = 'farm-webview';
  // Der Hintergrund des <webview> ist sichtbar, bevor die Seite
  // gezeichnet ist. Im Dunkelmodus waere das ein weisser Blitz.
  if (typeof config !== 'undefined' && config && config.darkWebsites) {
    wv.classList.add('dunkel');
  }
  return wv;
}

// Die Namen der Persistenzordner - fuer das Leeren des Caches.
function webPartitions() {
  return WEB_TABS.map(t => 'persist:' + t.partition);
}

// Die eigenen Webseiten: anlegen, ansehen und loeschen.
//
// Wichtig: das ist ein eigener Reiter. Vorher konnten die eigenen
// Webseiten nur in den Einstellungen gemerkt werden - und sie
// standen dann ganz hinten in der Auswahlliste jedes Web-Reiters.
// Loeschen gab es gar nicht.
// Diese Karte steht UNTER dem Browser des Reiters (und zusaetzlich in
// den Einstellungen). Sie enthaelt das Formular zum Anlegen und die
// Liste mit den Loesch-Knoepfen.
function eigeneWebseitenKarte() {
  const karte = document.createElement('div');
  karte.className = 'card own-sites';

  const kopf = document.createElement('div');
  kopf.className = 'section-head';
  const ueberschrift = document.createElement('h2');
  const titel = document.createElement('span');
  titel.dataset.i18n = 'sec.ownSites';
  ueberschrift.appendChild(titel);
  kopf.appendChild(ueberschrift);
  const hinweis = document.createElement('span');
  hinweis.className = 'muted small';
  const hinweisText = document.createElement('span');
  hinweisText.dataset.i18n = 'tab.ownSitesHint';
  hinweis.appendChild(hinweisText);
  kopf.appendChild(hinweis);
  karte.appendChild(kopf);

  // Die gespeicherten Webseiten als Drop-Down.
  //
  // Wichtig: das ist die Stelle, an der man die gemerkten Seiten
  // auswaehlt und im Reiter oeffnet. Vorher gab es sie gar nicht.
  const auswahlZeile = document.createElement('div');
  auswahlZeile.className = 'row own-site-pick';
  const auswahlLabel = document.createElement('span');
  auswahlLabel.className = 'muted small';
  auswahlLabel.dataset.i18n = 'own.saved';
  auswahlZeile.appendChild(auswahlLabel);
  const auswahl = document.createElement('select');
  auswahl.id = 'ownSiteSelect';
  auswahl.className = 'btn view-switch farm-site-select';
  auswahlZeile.appendChild(auswahl);
  karte.appendChild(auswahlZeile);

  // Das Formular zum Anlegen.
  //
  // Wichtig: die Beschriftungen stehen als data-i18n im Element. Der
  // Abschnitt wird erzeugt, BEVOR die Sprachdatei geladen ist - ein
  // t() wuerde hier nur den Schluessel selbst zurueckgeben.
  const form = document.createElement('div');
  form.className = 'own-site-form row';
  const nameFeld = document.createElement('input');
  nameFeld.id = 'ownSiteName';
  nameFeld.type = 'text';
  nameFeld.dataset.i18nPlaceholder = 'own.name';
  form.appendChild(nameFeld);
  const urlFeld = document.createElement('input');
  urlFeld.id = 'ownSiteUrl';
  urlFeld.type = 'text';
  urlFeld.dataset.i18nPlaceholder = 'own.url';
  form.appendChild(urlFeld);
  const knopf = document.createElement('button');
  knopf.id = 'btnOwnAdd';
  knopf.type = 'button';
  knopf.className = 'btn btn-primary btn-sm';
  knopf.dataset.i18n = 'own.add';
  form.appendChild(knopf);
  karte.appendChild(form);

  // Die Liste.
  const liste = document.createElement('div');
  liste.id = 'ownSiteListe';
  liste.className = 'own-site-list';
  karte.appendChild(liste);

  const info = document.createElement('span');
  info.id = 'ownSiteInfo';
  info.className = 'muted small';
  karte.appendChild(info);

  return karte;
}

// Die Auswahlliste mit den gespeicherten Webseiten fuellen.
function eigeneAuswahlFuellen() {
  const sel = document.getElementById('ownSiteSelect');
  if (!sel) return;
  const eigene = (config && Array.isArray(config.ownSites)) ? config.ownSites : [];
  const bisher = sel.value;
  sel.innerHTML = '<option value="">' + esc(t('browser.choose')) + '</option>'
    + eigene.filter(s => s && s.url).map(s =>
      '<option value="' + esc(s.url) + '">' + esc(s.name || s.url) + '</option>').join('');
  if (bisher && eigene.some(s => s.url === bisher)) sel.value = bisher;
}

// Die Liste der eigenen Webseiten fuellen (mit Loesch-Knoepfen).
//
// Die Liste steht im Reiter "Eigene Webseiten" UND in den
// Einstellungen - deshalb wird der Container uebergeben.
async function eigeneWebseitenFuellen(containerId) {
  const liste = document.getElementById(containerId || 'ownSiteListe');
  if (!liste) return;
  const eigene = (config && Array.isArray(config.ownSites)) ? config.ownSites : [];
  if (!eigene.length) {
    liste.innerHTML = '<div class="muted small">' + esc(t('own.none')) + '</div>';
    return;
  }
  liste.innerHTML = eigene.map((s, i) =>
    '<div class="own-site-row">'
      + '<span class="own-site-name">' + esc(s.name || s.url) + '</span>'
      + '<span class="muted small own-site-url">' + esc(s.url || '') + '</span>'
      + '<button type="button" class="btn btn-sm btn-danger" data-own-del="' + i + '">'
        + esc(t('own.delete')) + '</button>'
      + '</div>').join('');
  // Die Loesch-Knoepfe verdrahten.
  liste.querySelectorAll('[data-own-del]').forEach(b => {
    b.addEventListener('click', async () => {
      const idx = Number(b.dataset.ownDel);
      try {
        const cfg = await window.api.getConfig();
        const rest = (cfg.ownSites || []).slice();
        const weg = rest.splice(idx, 1)[0];
        if (!weg) return;
        config = await window.api.setConfig({ ownSites: rest });
        await eigeneWebseitenAktualisieren();
        appendLog(t('own.deleted').replace('{name}', weg.name || weg.url));
      } catch (e) { logError('browsers.auswahl', e); }
    });
  });
}

// Nach einer Aenderung alles aktualisieren, was die eigenen Webseiten
// zeigt: die Listen im Reiter und in den Einstellungen - und die
// Auswahllisten der Web-Reiter (dort stehen die eigenen Webseiten
// mit drin).
async function eigeneWebseitenAktualisieren() {
  await eigeneWebseitenFuellen('ownSiteListe');
  // Die Auswahlliste des Reiters aktualisieren (eine Stelle, eine
  // Funktion - sonst laufen die Listen nach dem Loeschen auseinander).
  eigeneAuswahlFuellen();
  // Die uebrigen Web-Reiter bleiben unberuehrt: dort stehen nur die
  // festen Seiten, nicht die eigenen.
}

// Die eigenen Webseiten als Seitenliste - fuer die Auswahlliste des
// Reiters "Eigene Webseiten".
function eigeneWebseitenAlsSites() {
  const eigenen = (config && Array.isArray(config.ownSites)) ? config.ownSites : [];
  return eigenen
    .filter(s => s && s.url)
    .map(s => ({ name: s.name || s.url, desc: s.url, url: s.url, own: true }));
}

// Eine eigene Webseite anlegen.
async function eigeneWebseiteHinzufuegen() {
  const nameFeld = document.getElementById('ownSiteName');
  const urlFeld = document.getElementById('ownSiteUrl');
  const info = document.getElementById('ownSiteInfo');
  if (!nameFeld || !urlFeld) return;
  const name = nameFeld.value.trim();
  const url = urlFeld.value.trim();
  if (!name || !url) {
    if (info) info.textContent = t('own.missing');
    return;
  }
  // Ohne Schema wird https:// angenommen.
  const voll = /^https?:\/\//i.test(url) ? url : 'https://' + url;
  try {
    const cfg = await window.api.getConfig();
    const liste = (cfg.ownSites || []).slice();
    if (liste.some(s => String(s.url || '').toLowerCase() === voll.toLowerCase())) {
      if (info) info.textContent = t('own.exists');
      return;
    }
    liste.push({ name: name, url: voll });
    config = await window.api.setConfig({ ownSites: liste });
    nameFeld.value = '';
    urlFeld.value = '';
    await eigeneWebseitenAktualisieren();
    if (info) info.textContent = t('own.added').replace('{name}', name);
    appendLog(t('own.added').replace('{name}', name));
  } catch (e) {
    if (info) info.textContent = t('err.unknown') + ' ' + e.message;
    logError('browsers.auswahl', e);
  }
}

// Eine komplette Sektion fuer einen Web-Reiter.
function webSektion(tab) {
  const section = document.createElement('section');
  section.id = tab.id;
  section.className = 'view hidden' + (tab.eigene ? ' own-tab' : '');
  section.dataset.view = tab.view;

  const karte = document.createElement('div');
  karte.className = 'card farm-browser';

  const kopf = document.createElement('div');
  kopf.className = 'section-head';
  const ueberschrift = document.createElement('h2');
  const titel = document.createElement('span');
  titel.dataset.i18n = tab.titel;
  ueberschrift.appendChild(titel);
  kopf.appendChild(ueberschrift);
  const hinweis = document.createElement('span');
  hinweis.className = 'muted small';
  const hinweisText = document.createElement('span');
  hinweisText.dataset.i18n = tab.hinweis;
  hinweis.appendChild(hinweisText);
  kopf.appendChild(hinweis);
  karte.appendChild(kopf);

  karte.appendChild(webWerkzeugleiste(tab));
  // Wichtig: der <webview> wird hier NOCH NICHT erzeugt.
  //
  // Jeder <webview> bekommt von Electron einen eigenen Gastprozess
  // und eine eigene persistente Partition (der Cache davon lag in
  // den 840 MB im portablen Ordner). Mit 11 Reitern waren das 11
  // Prozesse und 11 Partitionen - obwohl nur ein Reiter sichtbar
  // ist. Jetzt wird der Webview erst erzeugt, wenn der Reiter zum
  // ersten Mal geoeffnet wird (siehe setupBrowser).
  karte.dataset.webviewSlot = '1';
  _webKarten.set(tab.prefix, karte);

  // Wichtig: beim Reiter "Eigene Webseiten" ist die Verwaltung die
  // Hauptsache - sie steht deshalb OBEN, der Browser darunter.
  //
  // Vorher stand die Browser-Karte oben. Sie hat "height:100%" und die
  // Sektion hat "overflow:hidden" - damit lag die Verwaltung komplett
  // ausserhalb des sichtbaren Bereichs. Drop-Down, Formular und Liste
  // waren zwar im DOM, aber unsichtbar und nicht bedienbar.
  if (tab.eigene) {
    section.appendChild(eigeneWebseitenKarte());
  }
  // Wichtig: die Zusatz-Karten stehen OBEN, der Browser darunter -
  // dieselbe Anordnung wie bei den eigenen Webseiten. Die Karte hat
  // "height:100%" und die Sektion "overflow:hidden"; darunter waere
  // die Zusatz-Karte nicht sichtbar.
  // Wichtig: Die Feature-Karten starten OFFEN (nicht eingeklappt).
  // Das war vorher auch so - wer sie wegklicken will, nutzt den
  // Toggle-Button. So bricht es niemandem, der die Karten direkt
  // benutzen will.
  if (tab.prefix === 'trade' && typeof preisalarmKarte === 'function') {
    section.classList.add('feature-tab');
    section.appendChild(preisalarmKarte());
  }
  if (tab.prefix === 'trade' && typeof tpRechnerKarte === 'function') {
    section.classList.add('feature-tab');
    section.appendChild(tpRechnerKarte());
  }
  if (tab.prefix === 'trade' && typeof itemSucheKarte === 'function') {
    section.classList.add('feature-tab');
    section.appendChild(itemSucheKarte());
  }
  // Toggle-Button für die zusätzlichen Tools (Preisalarme + Rechner + Suche)
  //
  // Wichtig: Der Button wird erst NACH dem Anhängen der Browser-Karte
  // eingefuegt. Vorher war er im Header der ersten Feature-Karte -
  // und verschwand mit den Karten, wenn sie eingeklappt wurden.
  // Dann konnte der Nutzer sie nie wieder aufrufen.
  if (tab.prefix === 'addon' && typeof addonKarte === 'function') {
    section.classList.add('feature-tab');
    section.appendChild(addonKarte());
  }
  section.appendChild(karte);

  // Der Toggle-Button fuer die Trade-Tools.
  //
  // Er sitzt im Kopf der Browser-Karte. Die ist immer sichtbar -
  // auch wenn die Zusatz-Karten eingeklappt sind. Deshalb bleibt
  // der Button immer erreichbar.
  if (tab.prefix === 'trade') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-sm btn-toggle-tools';
    btn.id = 'btnToggleTradeTools';
    // Die Karten sind offen - der Button klappt sie ein.
    btn.textContent = t('trade.toolsHide') || 'Weniger anzeigen';
    btn.setAttribute('aria-controls', 'alertKarte tpKarte itemKarte');
    btn.setAttribute('aria-expanded', 'true');
    btn.addEventListener('click', () => {
      // Nur die Feature-Karten umschalten - die Browser-Karte
      // bleibt immer da.
      const alleKarten = section.querySelectorAll('.feature-card');
      if (!alleKarten.length) return;
      const alleOffen = Array.from(alleKarten).every(k => !k.classList.contains('collapsed-tools'));
      // Alle offen -> alle einklappen. Sonst -> alle ausklappen.
      alleKarten.forEach(k => k.classList.toggle('collapsed-tools', alleOffen));
      btn.setAttribute('aria-expanded', alleOffen ? 'false' : 'true');
      btn.textContent = alleOffen
        ? (t('trade.toolsToggle') || 'Zusätzliche Tools')
        : (t('trade.toolsHide') || 'Weniger anzeigen');
    });
    // Der Header der Browser-Karte. Der Button gehoert dorthin,
    // weil die Browser-Karte nicht eingeklappt werden kann.
    const head = karte.querySelector('.section-head');
    if (head) head.appendChild(btn);
  }
  return section;
}

// Den Webview eines Reiters erzeugen (beim ersten Oeffnen).
//
// Wichtig: das Erzeugen passiert erst jetzt. Vorher wurden alle 11
// Webviews beim Start angelegt (11 Gastprozesse, 11 persistente
// Partitionen).
// Die Karten der Web-Reiter (Prefix -> Karte).
//
// Wichtig: der Webview wird erst beim ersten Oeffnen des Reiters
// erzeugt. Dafuer muss die Karte bekannt sein - sie wird hier
// gemerkt, statt sie im DOM zu suchen.
const _webKarten = new Map();

// Abstuerze einer Webview.
//
// Ein Gastprozess kann abstuerzen (kaputte Seite, Speicher voll). Ohne
// Behandlung blieb dann eine leere Flaeche stehen. Bei einem Absturz
// erscheint sofort ein lokalisierter Hinweis mit "Neu laden"-Knopf;
// nach dem Neuladen (dom-ready) verschwindet er wieder.
const _webviewCrash = new WeakMap();
function behandleWebviewAbsturz(tab, wv) {
  const jetzt = Date.now();
  const stand = _webviewCrash.get(wv) || { count: 0, last: 0 };
  // Doppelte Ereignisse (crashed + render-process-gone) nicht zaehlen.
  if (jetzt - stand.last < 4000) return;
  stand.count++;
  stand.last = jetzt;
  _webviewCrash.set(wv, stand);
  if (typeof webTabAbsturzMerken === 'function') webTabAbsturzMerken(tab.prefix);
  const name = t(tab.titel);
  try { appendLog(t('web.crashed').replace('{name}', name)); }  catch (e) { logError('browsers.webview', e); }
  const karte = _webKarten.get(tab.prefix);
  if (!karte) return;
  let box = karte.querySelector('.web-crash');
  if (!box) {
    box = document.createElement('div');
    box.className = 'web-crash';
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    const text = document.createElement('span');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-sm';
    btn.textContent = t('web.reload');
    btn.addEventListener('click', () => {
      box.remove();
      try { wv.reload(); }  catch (e) { logError('browsers.webview', e); }
      if (typeof webNavAktualisieren === 'function') webNavAktualisieren();
    });
    box.appendChild(text);
    box.appendChild(btn);
    karte.insertBefore(box, karte.firstChild);
  }
  const textEl = box.querySelector('span');
  if (textEl) {
    const meldung = stand.count > 1
      ? t('web.crashedReload').replace('{name}', name)
      : t('web.crashed').replace('{name}', name);
    textEl.textContent = t('web.crashedTitle') + ' – ' + meldung;
  }
}

function erzeugeWebview(tab) {
  const karte = _webKarten.get(tab.prefix);
  if (!karte) return null;
  const wv = webViewElement(tab);
  if (typeof wendeWebMuteAn === 'function') wendeWebMuteAn(wv, tab.prefix);
  // Beide Ereignisnamen abfangen: "crashed" ist aelter,
  // "render-process-gone" ist der aktuelle. Je nach Electron-Version
  // kommt nur eines davon an.
  try {
    wv.addEventListener('render-process-gone', () => behandleWebviewAbsturz(tab, wv));
    wv.addEventListener('crashed', () => behandleWebviewAbsturz(tab, wv));
    wv.addEventListener('dom-ready', () => {
      const box = karte.querySelector('.web-crash');
      if (box) box.remove();
      if (typeof webTabAbsturzBeheben === 'function') webTabAbsturzBeheben(tab.prefix);
    });
  } catch (e) { logError('browsers.auswahl', e); }
  karte.appendChild(wv);
  return wv;
}

// Den Reiter zu einer Ansicht finden.
function tabFuerView(view) {
  for (const t of WEB_TABS) if (t.view === view) return t;
  return null;
}

// Erzeugt alle Web-Reiter-Sektionen. Muss vor dem Uebersetzen laufen,
// damit die Beschriftungen in der richtigen Sprache erscheinen.
function buildWebTabs() {
  const ziel = document.getElementById('webTabs');
  if (!ziel) return;
  ziel.textContent = '';
  for (const tab of WEB_TABS) {
    ziel.appendChild(webSektion(tab));
  }
}

// Alle Webview-Reiter haben dieselbe Bedienung: Auswahlliste, zurueck/vor/
// neu laden, URL-Anzeige, extern oeffnen, dunkel schalten, Auswahl kopieren.
// Frueher stand das sechsmal fast wortgleich im Code - jetzt einmal hier.
// Fuellt die Auswahlliste eines Web-Reiters neu. Wird nach einem
// Sprachwechsel gebraucht, weil die Beschreibungen uebersetzt werden.
//
// Die Beschreibungen stehen als Sprachschluessel in der Liste (descKey).
// Sie werden erst hier aufgeloest - beim Laden der Datei sind die
// Uebersetzungen noch nicht da, ein t() an dieser Stelle wuerde also
// immer den Schluessel selbst zurueckgeben.
function fuelleWebAuswahl(prefix, sites) {
  const sel = document.getElementById(prefix + 'Select');
  if (!sel) return;
  const bisher = sel.value;
  // Wichtig: hier stehen NUR die festen Seiten des Reiters.
  //
  // Frueher wurden die eigenen Webseiten zusaetzlich in jede Liste
  // gehaengt. Dadurch tauchten sie in allen Reitern auf (z.B. unter
  // "Homestead") und liessen sich dort nicht verwalten. Sie gehoeren
  // ausschliesslich in den Reiter "Eigene Webseiten".
  sel.innerHTML = '<option value="">' + esc(t('browser.choose')) + '</option>' +
    sites.map(s => `<option value="${esc(s.url)}">${isFarmDone(s.url) ? '✅ ' : ''}${esc(s.name)} – ${esc(s.descKey ? t(s.descKey) : (s.desc || ''))}</option>`).join('');
  if (bisher) sel.value = bisher;
}

// Alle Web-Auswahllisten neu fuellen (nach Sprachwechsel).
function fuelleAlleWebAuswahlen() {
  for (const [prefix, sites] of Object.entries(WEB_SITES)) {
    fuelleWebAuswahl(prefix, sites);
  }
}

function setupBrowser(prefix, sites) {
  // Der Reiter "Eigene Webseiten" hat keine feste Seitenliste - seine
  // Seiten sind die eigenen Webseiten des Nutzers.
  //
  // Wichtig: die Liste und der Knopf werden auch dann aktualisiert,
  // wenn der Reiter schon einmal offen war. Sonst waere die Liste
  // leer, bis man den Reiter wechselt.
  const eigenerTab = WEB_TABS.find(x => x.prefix === prefix);
  if (eigenerTab && eigenerTab.eigene) {
    sites = eigeneWebseitenAlsSites();
    eigeneWebseitenAktualisieren();
    const ownKnopf = document.getElementById('btnOwnAdd');
    if (ownKnopf && !ownKnopf.dataset.gebunden) {
      ownKnopf.dataset.gebunden = '1';
      ownKnopf.addEventListener('click', () => { eigeneWebseiteHinzufuegen(); });
    }
    // Die Auswahlliste mit den gespeicherten Seiten fuellen.
    eigeneAuswahlFuellen();
    // Und die Auswahl verdrahten: die gewaehlte Seite landet im
    // Webview des Reiters. Der Webview wird erst weiter unten
    // erzeugt - deshalb wird er hier erst beim Auswaehlen gesucht.
    const ownAuswahl = document.getElementById('ownSiteSelect');
    if (ownAuswahl && !ownAuswahl.dataset.gebunden) {
      ownAuswahl.dataset.gebunden = '1';
      ownAuswahl.addEventListener('change', () => {
        const url = ownAuswahl.value;
        if (!url) return;
        const zielWv = document.getElementById('ownWebview');
        if (!zielWv || zielWv.dataset.fertig !== '1') return;
        const seite = eigeneWebseitenAlsSites().find(s => s.url === url);
        try { loadWebview(zielWv, mitApiKey(url, seite)); } catch (e) { logError('browsers.auswahl', e); }
      });
    }
  }
  // Wichtig: der Webview wird erst jetzt erzeugt.
  //
  // Vorher wurden alle 11 Webviews beim Start angelegt - jeder mit
  // einem eigenen Gastprozess und einer persistenten Partition (der
  // Cache davon lag in den 840 MB im portablen Ordner), obwohl nur
  // ein Reiter sichtbar ist.
  //
  // Ist der Reiter schon einmal offen gewesen, ist alles verdrahtet
  // und es passiert nichts mehr (sonst waeren die Knöpfe doppelt
  // belegt).
  let wv = document.getElementById(prefix + 'Webview');
  if (wv && wv.dataset.fertig === '1') return;
  if (!wv) {
    for (const t of WEB_TABS) {
      if (t.prefix === prefix) { wv = erzeugeWebview(t); break; }
    }
    if (!wv) return;
  }
  wv.dataset.fertig = '1';
  if (typeof wendeWebMuteAn === 'function') { wendeWebMuteAn(wv, prefix); try { wv.addEventListener('dom-ready', () => wendeWebMuteAn(wv, prefix)); } catch (e) { logError('browsers.auswahl', e); } }
  if (typeof webSitzungAktualisieren === 'function') webSitzungAktualisieren(prefix, prefix);
  const sel = document.getElementById(prefix + 'Select');   // optional

  // Links, die ein neues Fenster oeffnen wollen (target="_blank"),
  // werden im externen Browser geoeffnet. Sonst wuerde die Webview
  // entweder nichts tun oder die ganze Seite ersetzen.
  //
  // Der <webview>-Baustein hat keine Methode setWindowOpenHandler -
  // der Handler steht deshalb im Hauptprozess (electron/main.js).
  // Ein Aufruf hier schlug immer fehl.
  // Die Navigation wird im Hauptprozess eingeschraenkt.
  //
  // Wichtig: beim <webview> hat das preventDefault() im
  // will-navigate-Ereignis KEINE Wirkung (Electron sagt das
  // ausdruecklich). Der Handler hier hat also nie etwas bewirkt -
  // die Webview konnte auf fremde Seiten wegnavigieren.
  //
  // Die Bremsung steht deshalb in electron/webview.js.

  const backBtn = document.getElementById(prefix + 'Back');
  const fwdBtn = document.getElementById(prefix + 'Forward');
  const reloadBtn = document.getElementById(prefix + 'Reload');
  const urlLabel = document.getElementById(prefix + 'Url');
  const openExtBtn = document.getElementById(prefix + 'OpenExternal');
  const dBtn = document.getElementById(prefix + 'Dark');
  const cBtn = document.getElementById(prefix + 'Copy');

  if (sel) {
    fuelleWebAuswahl(prefix, sites);
    sel.addEventListener('change', () => {
      if (!sel.value) return;
      const seite = sites.find(s => s.url === sel.value);
      loadWebview(wv, mitApiKey(sel.value, seite));
    });
  }
  if (backBtn) backBtn.addEventListener('click', () => { try { if (wv.canGoBack()) wv.goBack(); } catch (e) { logError('browsers.auswahl', e); } });
  if (fwdBtn) fwdBtn.addEventListener('click', () => { try { if (wv.canGoForward()) wv.goForward(); } catch (e) { logError('browsers.auswahl', e); } });
  if (reloadBtn) reloadBtn.addEventListener('click', () => { try { wv.reload(); } catch (e) { logError('browsers.auswahl', e); } });
  if (openExtBtn) openExtBtn.addEventListener('click', async () => {
    const url = webviewAktuelleUrl(wv);
    // Wichtig: der API-Schluessel wird entfernt. Sonst landet er in
    // der History des Systembrowsers (und ggf. in dessen Cloud-Sync).
    if (url) { try { await window.api.openExternal(ohneApiKey(url)); } catch (e) { logError('browsers.auswahl', e); } }
  });
  // Der Knopf muss den Zustand anzeigen. Steht der Dunkelmodus in der
  // Config (jetzt Standard), wird die Seite beim Laden bereits dunkel
  // geschaltet - ohne diese Zeile wuerde der erste Klick ihn
  // "einschalten", obwohl die Seite schon dunkel ist.
  if (dBtn && config && config.darkWebsites) {
    try { webDarkState.set(wv, true); } catch (e) { /* egal */ }
    dBtn.classList.add('btn-primary');
    dBtn.title = t('btn.darkLight');
  }
  if (dBtn) dBtn.addEventListener('click', () => toggleWebDark(wv, dBtn));
  if (cBtn) cBtn.addEventListener('click', () => copyFromWebview(wv));

  // Die Adresse anzeigen - und eine eigene Adresse erlauben.
  //
  // Wichtig: das Feld ist ein Eingabefeld. Mit Enter wird die
  // eingegebene Adresse geladen - damit sind auch eigene Seiten
  // erreichbar (z.B. eine Item-Seite auf item64.com).
  const updateUrl = () => {
    if (!urlLabel) return;
    try {
      // Wichtig: der Webview ist am Anfang noch gar nicht bereit.
      // getURL() wirft dann einen Fehler - und der landete
      // 106-mal im Fehlerprotokoll, ohne dass etwas passiert waere.
      // Deshalb wird hier stillschweigend zurueckgegeben.
      const aktuell = webviewAktuelleUrl(wv);
      // Wichtig: der API-Schluessel wird nicht angezeigt. Er stand
      // vorher sichtbar in der Adresszeile (und damit auf dem
      // Bildschirm und in der Zwischenablage, falls der Nutzer den
      // Text kopiert).
      const ohne = ohneApiKey(aktuell);
      // Nur setzen, wenn der Nutzt nicht gerade tippt.
      if (document.activeElement !== urlLabel) urlLabel.value = ohne || '';
    } catch (e) { /* der Webview ist noch nicht bereit - das ist normal */ }
    if (typeof webNavAktualisieren === 'function') webNavAktualisieren();
  };
  wv.addEventListener('dom-ready', updateUrl);
  wv.addEventListener('did-navigate', updateUrl);
  wv.addEventListener('did-navigate-in-page', updateUrl);
  if (urlLabel) {
    urlLabel.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const wert = String(urlLabel.value || '').trim();
      if (!wert) return;
      // Ohne Schema wird https:// angenommen.
      let ziel = /^https?:\/\//i.test(wert) ? wert : 'https://' + wert;
      // Wichtig: die Anzeige enthaelt keinen API-Schluessel. Beim
      // Neuladen muss er aber wieder dran - sonst verliert die Seite
      // (z.B. die GW2-Efficiency) ihre Berechtigung.
      try {
        const aktuell = webviewAktuelleUrl(wv);
        if (aktuell && ohneApiKey(aktuell) === ziel) ziel = aktuell;
      } catch (err) { /* egal */ }
      try { wv.setAttribute('src', ziel); wv.src = ziel; } catch (err) { logError('browsers.auswahl', err); }
      merkeWebviewUrl(wv, ziel);
    });
  }

  if (sites.length) {
    // Wichtig: die zuletzt besuchte Adresse wird genommen, wenn es
    // eine gibt. Sonst landet man nach jedem Neustart wieder auf
    // der Startseite der Seite.
    let ziel = sites[0].url;
    let site = sites[0];
    try {
      const gemerkt = (config && config.webUrls && config.webUrls[prefix]) || '';
      if (gemerkt) {
        ziel = gemerkt;
        const treffer = sites.find(s => gemerkt.indexOf(String(s.url).split('?')[0]) === 0);
        if (treffer) site = treffer;
      }
    } catch (e) { logError('browsers.auswahl', e); }
    if (sel) {
      const passend = sites.find(s => ziel.indexOf(String(s.url).split('?')[0]) === 0) || site;
      sel.value = passend.url;
    }
    loadWebview(wv, mitApiKey(ziel, site));
  }
  const doneBtn = document.getElementById(prefix + 'Done');
  if (doneBtn) {
    // Die Basis-Adresse der Seite.
    //
    // Wichtig: der Haken muss an der Basis-Adresse haengen, nicht an
    // der genauen Unterseite. Vorher speicherte der Knopf die aktuelle
    // URL, die Auswahlliste pruefte aber die Basis-URL - auf einer
    // Unterseite blieb der Haken in der Liste also leer.
    const basisUrl = () => {
      const aktuell = webviewAktuelleUrl(wv);
      for (const s of sites) {
        if (aktuell && aktuell.indexOf(s.url.split('?')[0]) === 0) return s.url;
      }
      return aktuell;
    };
    const updateDoneBtn = () => {
      const url = webviewAktuelleUrl(wv);
      // Die aktuelle Adresse merken. Beim Reiterwechsel wird der
      // Webview entladen - beim Zurueckkehren muss die Seite wieder
      // geladen werden, und zwar mit der Adresse, auf der man war.
      if (url) merkeWebviewUrl(wv, url);
      const done = isFarmDone(basisUrl());
      doneBtn.textContent = done ? '✅ ' + t('btn.doneMarked') : '⬜ ' + t('btn.doneUnmarked');
      doneBtn.classList.toggle('btn-primary', done);
      doneBtn.title = done ? t('btn.doneWhen') : t('btn.doneTitle');
    };
    doneBtn.addEventListener('click', () => {
      // Die Wochenuebersicht mitaktualisieren.
      const woche = document.getElementById(prefix + 'Woche');
      if (woche) woche.textContent = farmWochenUebersicht();
      const url = basisUrl();
      if (url) {
        toggleFarmDone(url);
        updateDoneBtn();
        if (sel) {
          [...sel.options].forEach(o => {
            if (o.value === url) {
              o.textContent = (isFarmDone(url) ? '✅ ' : '') + o.textContent.replace(/^✅ /, '');
            }
          });
        }
      }
    });
    wv.addEventListener('did-navigate', updateDoneBtn);
    wv.addEventListener('dom-ready', updateDoneBtn);
    // Die Wochenuebersicht fuellen.
    const woche = document.getElementById(prefix + 'Woche');
    if (woche) woche.textContent = farmWochenUebersicht();
    updateDoneBtn();
  }
  updateUrl();
}

// Aktualisiert den Fenstertitel mit dem naechsten Event. Damit sieht man
// ohne Klick in die App, wann der naechste Meta-Event startet.
function aktualisiereTitel() {
  const basis = "Guild Wars 2 Tool by FreakItOut";
  try {
    const daten = uebernimmPlan(_evPlan);
    const kommende = daten
      .map(e => ({ e: e, w: naechsterSpawn(e) }))
      .filter(x => x.w && x.w.getTime() > Date.now())
      .sort((a, b) => a.w - b.w);
    if (kommende.length === 0) {
      if (document.title !== basis) document.title = basis;
      return;
    }
    const erstes = kommende[0];
    const minuten = Math.max(0, Math.round((erstes.w.getTime() - Date.now()) / 60000));
    const zeit = erstes.w.toLocaleTimeString(typeof gebiet === 'function' ? gebiet() : 'de-DE', { hour: '2-digit', minute: '2-digit' });
    // Der Name des Ereignisses gehoert in die Sprache der Oberflaeche.
    // Vorher stand hier immer der deutsche Name - auch wenn die
    // Oberflaeche auf English stand.
    const name = (typeof evName === 'function' ? evName(erstes.e) : erstes.e.de) || erstes.e.de;
    // Wichtig: der Titel wird nur gesetzt, wenn er sich aendert. Das
    // hier laeuft jede Sekunde - jeder Wechsel loest im Fenstermanager
    // einen nativen Titel-Update aus.
    const titel = name + ' in ' + minuten + ' min (' + zeit + ') - ' + basis;
    if (document.title !== titel) document.title = titel;
  } catch (e) {
    if (document.title !== basis) document.title = basis;
  }
}

