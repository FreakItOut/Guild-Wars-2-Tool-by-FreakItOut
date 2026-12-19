// ============================================================
// Konto-Helfer und Konto-Karten
// ============================================================
function accName(accountId){ const a=(config?.accounts||[]).find(x=>x.id===accountId); return a ? a.name : accountId; }
function statusBadge(state, acc){
  // Wichtig: auch der Zustand "laeuft" braucht einen Badge. Ohne ihn
  // war der wichtigste Zustand der einzige ohne farbliche Hervorhebung
  // - die Klasse .badge.run war im CSS vorhanden, wurde aber nie
  // benutzt.
  if (state==='running') return '<span class="badge run">' + esc(t('status.running')) + '</span>';
  // GW2 laeuft, steht aber noch im Login-Bildschirm (Anmeldeklick laeuft).
  if (state==='login') return '<span class="badge warn">' + esc(t('status.login')) + '</span>';
  if (state==='setup') return '<span class="badge warn">' + esc(t('status.setup')) + '</span>';
  // Ein Absturz und eine gescheiterte Anmeldung sind eigene Zustaende.
  // Vorher fielen beide in den else-Zweig und zeigten "bereit" - nach
  // einem Absturz sah die Karte aus wie im Leerlauf.
  if (state==='crashed') return '<span class="badge err">' + esc(t('status.crashed')) + '</span>';
  if (state==='loginfailed') return '<span class="badge err">' + esc(t('status.loginfailed')) + '</span>';
  // Wichtig: auch der Fehlerzustand bekommt ein Badge. Vorher
  // stand dort nackter Text - optisch identisch zu einer Notiz,
  // obwohl es der schwerwiegendste Zustand ist.
  if (state==='error') return '<span class="badge err">' + esc(t('status.error')) + '</span>';
  // "Bereit" hiess bisher alles, was nicht laeuft - auch ein Konto, das
  // noch nie gespielt wurde und gar kein Profil hat. Das ist mehrdeutig:
  // "bereit" heisst nicht "kann starten".
  if (acc) {
    if (acc.setupOffen) return '<span class="badge warn">' + esc(t('status.setupOpen')) + '</span>';
    if (!Number(acc.playMinutes) && !acc.lastPlayed) {
      return '<span class="badge warn">' + esc(t('status.neverPlayed')) + '</span>';
    }
    if (!Number(acc.profileSize)) {
      return '<span class="badge warn">' + esc(t('status.noProfile')) + '</span>';
    }
  }
  return '<span class="badge ok">' + esc(t('status.ready')) + '</span>';
}

function accIsRunning(acc){
  const st = statuses[acc.id]?.state;
  // 'login' heisst: GW2 laeuft, steht aber noch im Login-Bildschirm.
  // Das zaehlt auch als laufend, sonst waere der Start-Knopf aktiv
  // und man koennte GW2 doppelt starten.
  if (st === 'running' || st === 'setup' || st === 'login') return true;
  return !!(externalStates && externalStates[acc.id] && externalStates[acc.id].running);
}

// Laeuft gerade ein anderes Konto?
//
// GW2 kann pro Windows-Benutzer nur einmal laufen - das Local.dat
// liegt im %APPDATA%. Wer ein zweites Konto starten will, muss das
// laufende zuerst beenden. Der Knopf "Wechseln" macht genau das in
// einem Schritt: laufende Instanz beenden, warten, anderes starten.
function laeuftAnderesKonto(acc){
  for (const a of config?.accounts || []) {
    if (!a || a.id === acc.id) continue;
    if (accIsRunning(a)) return true;
  }
  return false;
}

function playtimeText(acc){
  const mins = Number(acc.playMinutes) || 0;
  if (!mins) return '–';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? t('acc.hoursMinutes').replace('{h}', h).replace('{m}', m) : t('acc.minutesOnly').replace('{m}', m);
}

// Letzte Session als kurze Zeile
function sessionText(acc){
  const s = acc.lastSession;
  if (!s) return '';
  const bits = [];
  // "unter 1 Min." statt die Angabe einfach zu schlucken: sonst sieht man
  // nach einem kurzen Start ueberhaupt keine Session mehr und wundert sich,
  // wohin die Zeit gefahren ist.
  bits.push(s.minutes ? t('acc.minutesOnly').replace('{m}', s.minutes) : t('acc.underOneMin'));
  if (s.character) bits.push(s.character);
  if (s.crashed) bits.push(t('acc.crashed') + (s.exception ? ' (' + s.exception + ')' : ''));
  return bits.length ? t('acc.lastSession') + ' ' + bits.join(' · ') : '';
}

// Nutzungs-Heatmap aus der playHistory.
//
// Der Zeitraum ist einstellbar (7 / 30 / 90 Tage). Die Daten werden
// laenger gespeichert - angezeigt wird nur der eingestellte Bereich.
//
// Die Heatmap wird nur neu gezeichnet, wenn sich die Spielzeit
// geaendert hat. Sonst wuerde sie bei jedem Buchstaben im
// Suchfeld und jeder Statusaenderung komplett neu aufgebaut.
let _heatmapSignatur = '';

// Wie viele Tage die Heatmap zeigen soll.
function heatmapTage(){
  const n = Number(config?.heatmapDays) || 7;
  if (n === 30 || n === 90) return n;
  return 7;
}

// Die Kennzahl der Spielzeit-Historie eines Kontos: Anzahl der Tage
// und Summe der Minuten.
//
// Wichtig: das Ergebnis wird zwischengespeichert. Der Schluessel ist
// das Historie-Objekt selbst - aendert es sich (durch eine neue
// Buchung), ist der Cache ungueltig.
const _historieCache = new WeakMap();
function historieKennzahl(acc) {
  const h = acc && acc.playHistory;
  if (!h || typeof h !== 'object') return '0';
  const treffer = _historieCache.get(h);
  if (treffer !== undefined) return treffer;
  let summe = 0;
  let anzahl = 0;
  for (const k of Object.keys(h)) {
    summe += Number(h[k]) || 0;
    anzahl++;
  }
  const kennzahl = anzahl + '/' + summe;
  _historieCache.set(h, kennzahl);
  return kennzahl;
}

function renderHeatmap(){
  const box = document.getElementById('usageHeatmap');
  const sum = document.getElementById('usageSummary');
  if (!box || !sum) return;
  const accounts = config?.accounts || [];
  const tage = heatmapTage();
  // Ab 30 Tagen sind die Spalten zu schmal fuer eine
  // Wochentags-Beschriftung - dann gibt es nur die Monatsmarken.
  const kompakt = tage > 7;

  // Signatur aus der Spielzeit aller Konten bilden
  //
  // Wichtig: die Historie wird nicht bei jedem Tastendruck neu
  // durchsummiert. Vorher stand hier Object.keys + Object.values +
  // reduce ueber die ganze Historie ALLER Konten - bei 30 Konten x
  // 90 Tagen sind das tausende Operationen pro Tastendruck im
  // Suchfeld (spuerbare Verzoegerung).
  const signatur = tage + '|' + accounts
    .map(a => (a.id || '') + ':' + (Number(a.playMinutes) || 0) + ':' + historieKennzahl(a))
    .join('|');
  if (signatur === _heatmapSignatur && box.childElementCount) return;
  _heatmapSignatur = signatur;
  // map: "YYYY-MM-DD|Hour" -> Minuten
  const map = {};
  let total = 0;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - (tage - 1));
  cutoff.setHours(0, 0, 0, 0);
  const days = [];
  for (let i = 0; i < tage; i++) {
    const d = new Date(cutoff);
    d.setDate(cutoff.getDate() + i);
    days.push(d);
  }
  for (const acc of accounts) {
    const hist = acc.playHistory;
    if (!hist || typeof hist !== 'object') continue;
    for (const [day, mins] of Object.entries(hist)) {
      const d = new Date(day + 'T00:00:00');
      if (isNaN(d.getTime()) || d < cutoff) continue;
      // Stunden anteilig ueber den Tag verteilen, damit ein Tageswert sichtbar wird
      const h = new Date(day + 'T12:00:00');
      const hkey = day + '|' + h.getHours();
      map[hkey] = (map[hkey] || 0) + (Number(mins) || 0);
      total += Number(mins) || 0;
    }
  }
  let cells = '';
  days.forEach((d, i) => {
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const mins = map[day + '|12'] || 0;
    const lvl = mins <= 0 ? 0 : mins < 30 ? 1 : mins < 90 ? 2 : mins < 180 ? 3 : 4;
    const wdListe = Array.isArray(t('weekdays')) ? t('weekdays') : ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
    const wd = wdListe[d.getDay()];
    // Bei langen Zeitraeumen nur der Monatsanfang bekommt eine
    // Beschriftung - sonst stuende unter jeder Spalte ein Buchstabe.
    let lbl = '';
    if (!kompakt) {
      lbl = `<div class="hm-lbl">${esc(wd)}</div>`;
    } else if (d.getDate() === 1) {
      const monat = d.toLocaleDateString(typeof gebiet === 'function' ? gebiet() : 'de-DE', { month: 'short' });
      // Die erste Spalte sitzt am linken Rand - ihr Label darf nicht
      // nach links aus dem Kasten ragen.
      const cls = i === 0 ? 'hm-lbl hm-lbl-first' : 'hm-lbl';
      lbl = `<div class="${cls}">${esc(monat)}</div>`;
    }
    cells += `<div class="hm-col" title="${esc(day)} (${esc(wd)}): ${esc(mins)} ${esc(t('acc.minutes'))}">`
      + `<div class="hm-cell" data-l="${lvl}"></div>`
      + lbl + `</div>`;
  });
  box.innerHTML = cells;
  box.classList.toggle('kompakt', kompakt);
  if (total > 0) {
    const top = [...(config.accounts || [])]
      .filter(a => Number(a.playMinutes) > 0)
      .sort((a, b) => (b.playMinutes - a.playMinutes))[0];
    const h = Math.floor(total / 60), m = total % 60;
    sum.textContent = t('acc.lastDays').replace('{days}', tage).replace('{h}', h).replace('{m}', m)
      + (top ? t('acc.mostPlayed').replace('{name}', top.name) : '')
      + wochentagText();
  } else {
    sum.textContent = t('acc.noPlaytime');
  }
}

// Der Wochentag mit der meisten Spielzeit.
//
// Wichtig: aus den vorhandenen Daten zu rechnen kostet nichts und
// beantwortet eine Frage, die sich bei der Heatmap immer stellt:
// "wann spiele ich eigentlich?"
function wochentagText() {
  try {
    const proTag = {};
    for (const acc of (config && config.accounts) || []) {
      const hist = acc && acc.playHistory;
      if (!hist || typeof hist !== 'object') continue;
      for (const tag of Object.keys(hist)) {
        const d = new Date(tag + 'T12:00:00');
        if (isNaN(d.getTime())) continue;
        const wd = d.getDay();
        proTag[wd] = (proTag[wd] || 0) + (Number(hist[tag]) || 0);
      }
    }
    const eintraege = Object.keys(proTag).map(w => [Number(w), proTag[w]])
      .filter(e => e[1] > 0)
      .sort((a, b) => b[1] - a[1]);
    if (!eintraege.length) return '';
    const wdListe = Array.isArray(t('weekdays')) ? t('weekdays') : ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
    const name = wdListe[eintraege[0][0]] || '';
    if (!name) return '';
    return t('acc.mostWeekday').replace('{day}', name);
  } catch (e) {
    logError('core.zustand', e);
    return '';
  }
}

// Signatur einer Konto-Karte: Veraendert sie sich, muss die Karte
// neu aufgebaut werden. So werden bei jedem Statusupdate nur die
// tatsaechlich geaenderten Karten angefasst.
function signatur(acc) {
  const st = statuses[acc.id]?.state || 'stopped';
  const ext = externalStates && externalStates[acc.id];
  return [
    acc.name, acc.profileFile, acc.notes, st,
    // Tags stehen auf der Karte - ohne sie hier bliebe sie nach dem
    // Speichern unveraendert (Diff-Rendering).
    Array.isArray(acc.tags) ? acc.tags.join(',') : '',
    acc.playMinutes, acc.lastPlayed,
      // Wichtig: "lastLogin" gehoert in die Signatur. Sonst erschien
      // die Zeile "Letzte Anmeldung" erst, wenn die Karte aus einem
      // anderen Grund neu gebaut wurde - praktisch also erst nach
      // dem Ende der Sitzung.
      acc.lastLogin || '',
    acc.lastSession ? acc.lastSession.minutes + '/' + (acc.lastSession.character || '') + '/' + (acc.lastSession.crashed ? 1 : 0) : '',
    ext && ext.running ? ext.pid : '',
    // Das Passwort und der Charakter tauchen in der Karte auf - ohne
    // sie waere die Karte nach dem Speichern nicht neu aufgebaut.
    acc.character || '',
    acc.passwordEnc ? 'pw' : '',
    // Der Anmeldeanbieter steht auf der Karte - ohne ihn hier wuerde
    // die Karte nach dem Aendern nicht neu aufgebaut.
    acc.provider || '',
    // Ebenso die Groesse des Profils und der Zustand der Einrichtung.
    acc.profileSize || 0,
    acc.setupOffen ? '1' : '',
    // Der Knopf "Wechseln" erscheint, wenn ein anderes Konto laeuft.
    // Ohne diesen Eintrag bliebe die Karte unveraendert, wenn ein
    // anderes Konto zu laufen beginnt - der Knopf kaeme dann gar nicht.
    laeuftAnderesKonto(acc) ? 'x' : '',
    // Der Blish-Status gehoert in die Signatur - sonst bleibt die
    // Karte stehen, wenn sich der Status aendert.
    blishStatus ? blishStatus.laeuft ? "b1" : "b0" : "",
    // Die Zeichen aus der API und die Sitzungshistorie gehoeren
    // auch in die Signatur - sonst bleiben die Karten stehen.
    apiZeichen.length ? apiZeichen.map(c => c.name + c.level).join(",") : "",
    (acc.sessions && acc.sessions.length) ? String(acc.sessions.length) : "",
  ].join('|');
}

// Die Zeichen des API-Schluessels.
//
// Wichtig: sie gehoeren zu dem Konto, zu dem der API-Schluessel
// gehoert - nicht zu allen. Sie werden deshalb nur bei einem
// Zeichen angezeigt, dessen Name zum Konto passt.
let apiZeichen = [];

async function ladeApiZeichen() {
  try {
    if (!window.api || typeof window.api.apiCharacters !== 'function') return [];
    const r = await window.api.apiCharacters();
    apiZeichen = (r && r.ok && Array.isArray(r.characters)) ? r.characters : [];
  } catch (e) { apiZeichen = []; }
  return apiZeichen;
}

// Der Zusatz zu einem Zeichen auf der Konto-Karte.
function zeichenZusatz(name) {
  if (!name || !apiZeichen.length) return '';
  const z2 = apiZeichen.find(c => String(c.name || '').toLowerCase() === String(name).toLowerCase());
  if (!z2) return '';
  const teile = [];
  if (z2.level) teile.push('Level ' + z2.level);
  if (z2.world) teile.push(z2.world);
  if (!teile.length) return '';
  return ' (' + teile.join(', ') + ')';
}

// Der Blish-Status des Tools.
//
// Wichtig: der Status wird einmal geholt und dann gemerkt. Ohne
// das wuerde die Karte bei jedem Aufbau eine Meldung an den
// Hauptprozess schicken - bei 15 Konten sind das 15 Abfragen
// (PowerShell!) pro Aufbau.
let blishStatus = null;

async function ladeBlishStatus() {
  try {
    if (!window.api || typeof window.api.blishInfo !== 'function') return;
    blishStatus = await window.api.blishInfo();
  } catch (e) { blishStatus = null; }
}

// Der Hinweis auf der Konto-Karte.
function blishHinweis() {
  // Wichtig: nur wenn Blish ueberhaupt benutzt wird. Sonst steht
  // bei jedem Konto "Blish fehlt" - obwohl es niemanden stört.
  if (!config || !config.launchBlish || !config.blishExe) return '';
  if (!blishStatus) return '';
  const text = blishStatus.laeuft ? t('acc.blishRunning') : t('acc.blishMissing');
  return `<div class="meta">${esc(t('acc.blishShort'))}: ${esc(text)}</div>`;
}

// Die Historie der Sitzungen auf der Karte.
//
// Wichtig: vorher gab es nur die letzte Sitzung. Wie oft und wie
// lange gespielt wurde, war danach nicht mehr sichtbar.
function sitzungsVerlauf(acc) {
  const liste = Array.isArray(acc && acc.sessions) ? acc.sessions : [];
  if (!liste.length) return '';
  const zeilen = liste.slice().reverse().map(s => {
    const zeit = s.endedAt ? datumText(s.endedAt) : '';
    const min = Number(s.minutes) || 0;
    const ab = min < 60 ? (min + ' ' + t('acc.minutes'))
      : (Math.floor(min / 60) + ' ' + t('acc.hoursMinutes').split(' ')[0] + ' ' + Math.round((min % 60) / 6) + '0');
    const name = s.character ? (' - ' + s.character) : '';
    const st = s.crashed ? (' - ' + t('acc.crashed')) : '';
    return `<div class="meta">${esc(zeit)}: ${esc(ab)}${esc(name)}${esc(st)}</div>`;
  }).join('');
  return `<details class="acc-sessions"><summary>${esc(t('acc.sessionHistory'))} (${liste.length})</summary>${zeilen}</details>`;
}

// HTML einer einzelnen Konto-Karte.
function htmlKarte(acc, isRunning, st) {
  const ext = externalStates && externalStates[acc.id];
  const last = acc.lastPlayed ? datumText(acc.lastPlayed) : t('acc.never');
  const moreId = 'accMore-' + String(acc.id || '').replace(/[^a-zA-Z0-9_-]/g, '_');
  const extHint = (ext && ext.running && ext.pid && !ext.managed)
    ? `<div class="meta">${esc(t('acc.outsideTool'))} (PID ${esc(ext.pid)})</div>` : '';
  return `
      <div class="account-card" data-id="${esc(acc.id)}">
        <div class="name">${esc(acc.name)}</div>
        <!-- Wichtig: die Laufzeit der laufenden Sitzung. -->
      ${isRunning && laufzeitText(statuses[acc.id] && statuses[acc.id].laufzeitSeit) ? `<div class="meta acc-laufzeit">${esc(t('acc.runningFor'))} ${esc(laufzeitText(statuses[acc.id] && statuses[acc.id].laufzeitSeit))}</div>` : ''}
      ${isRunning && statuses[acc.id] && statuses[acc.id].admin ? `<div class="meta acc-admin">${esc(t('acc.admin'))}</div>` : ''}
      <div class="meta">${esc(t('acc.profile'))} ${esc(acc.profileFile)}${acc.profileSize ? ' (' + esc(groesseText(acc.profileSize)) + ')' : ''}</div>
      ${acc.profileSavedAt ? `<div class="meta">${esc(t('acc.profileSaved'))} ${esc(datumText(acc.profileSavedAt))}</div>` : ''}
      <!-- Wichtig: die E-Mail fehlte auf der Karte. Bei 10 Konten
           ist sie genau die Information, die man zuerst braucht,
           um die Karten auseinanderzuhalten. -->
      <!-- Wichtig: die E-Mail ist ein Knopf. Ein Klick kopiert
           sie - praktisch, wenn man sie an jemanden schickt. -->
      ${acc.email ? `<div class="meta"><button type="button" class="link-button" data-action="copyemail" data-email="${esc(acc.email)}" title="${esc(t('acc.copyEmail'))}">${esc(acc.email)}</button></div>` : ''}
      <!-- Und der Anmeldeanbieter: der globale zaehlt, wenn das
           Konto keinen eigenen hat. -->
      ${(acc.provider || config?.provider) ? `<div class="meta">${esc(t('acc.providerShort'))}: ${esc(acc.provider || config?.provider)}</div>` : ''}
        <!-- Und der Zusatz aus der API (Level, Welt). -->
        ${acc.character && zeichenZusatz(acc.character) ? `<div class="meta">${esc(zeichenZusatz(acc.character))}</div>` : ''}
        ${acc.character ? `<div class="meta">${esc(t('acc.character'))}: ${esc(acc.character)}</div>` : ''}
        <!-- Und der Blish-Status. Vorher stand er nur in den
             Einstellungen - wer ein Konto startet, sah aber, ob
             Blish ueberhaupt mitlaeuft. -->
        ${blishHinweis()}
        <div class="meta">${esc(t('acc.lastUsed'))} ${esc(last)}</div>
        ${acc.lastLogin ? `<div class="meta">${esc(t('acc.lastLogin'))} ${esc(datumText(acc.lastLogin))}</div>` : ''}
        <div class="meta">${esc(t('acc.playtimeTotal'))} ${esc(playtimeText(acc))}</div>
        ${acc.lastSession ? `<div class="meta">${esc(sessionText(acc))}</div>` : ''}
        ${extHint}
        ${acc.notes ? `<div class="meta">${esc(acc.notes)}</div>` : ''}
        ${Array.isArray(acc.tags) && acc.tags.length ? `<div class="meta acc-tags">${acc.tags.map(x => `<span class="tag">${esc(x)}</span>`).join(' ')}</div>` : ''}
        <div>${statusBadge(isRunning && st === 'stopped' ? 'running' : st, acc)}</div>
        <!-- Und die Historie der Sitzungen. -->
        ${sitzungsVerlauf(acc)}
        <div class="card-actions">
          <button class="btn btn-primary btn-sm" data-action="start" ${isRunning?'disabled':''}>${esc(t('acc.start'))}</button>
          ${(!isRunning && laeuftAnderesKonto(acc)) ? `<button class="btn btn-sm" data-action="switch" title="${esc(t('acc.switchTitle'))}">${esc(t('acc.switch'))}</button>` : ''}
          <button class="btn btn-danger btn-sm" data-action="stop" ${isRunning?'':'disabled'}>${esc(t('acc.stop'))}</button>
          <details class="acc-more">
            <summary class="btn btn-sm" title="${esc(t('acc.more'))}" aria-label="${esc(t('acc.more'))}" aria-expanded="false" aria-controls="${esc(moreId)}">…</summary>
            <div class="acc-more-menu" id="${esc(moreId)}">
              <button class="btn btn-sm" data-action="setup" ${isRunning?'disabled':''}>${esc(t('acc.setup'))}</button>
              <button class="btn btn-sm btn-danger" data-action="kill" title="${esc(t('acc.killTitle'))}">${esc(t('acc.kill'))}</button>
              ${isRunning ? `<button class="btn btn-sm" data-action="restart" title="${esc(t('acc.restartTitle'))}">${esc(t('acc.restart'))}</button>` : ''}
              <button class="btn btn-sm" data-action="health" title="${esc(t('acc.healthTitle'))}">${esc(t('acc.health'))}</button>
              ${acc.passwordEnc ? `<button class="btn btn-sm" data-action="copypw" title="${esc(t('acc.pwCopyTitle'))}">${esc(t('acc.copyPw'))}</button>` : ''}
              <button class="btn btn-sm" data-action="edit">${esc(t('acc.edit'))}</button>
              <button class="btn btn-sm" data-action="del">${esc(t('acc.delete'))}</button>
            </div>
          </details>
        </div>
      </div>`;
}

// Das gefilterte Ergebnis wird zwischengespeichert. Das Filtern
// lief bei jedem Tastendruck im Suchfeld ueber alle Konten.
let _filterCache = null;
let _filterCacheKey = '';

function filtereKonten() {
  // Wichtig: geloeschte Konten (im Papierkorb) werden nicht
  // angezeigt. Sie bleiben in der Config, damit sie wiederhergestellt
  // werden koennen - ein loeschtes Konto war sonst unwiederbringlich.
  const all = (config?.accounts || []).filter(a => !a || !a.deletedAt);
  const q = (accSearchEl?.value || '').trim().toLowerCase();
  const filter = accFilterEl?.value || 'all';
  const sortierung = (accSortEl && accSortEl.value) || 'config';

  // Signatur aus Config-Stand, Suchbegriff, Filter und Sortierung
  //
  // Wichtig: auch der Zustand der extern laufenden Instanzen und
  // der letzte Spieltag gehoeren dazu. accIsRunning() richtet sich
  // nach externalStates - ohne sie im Schluessel waere der Filter
  // "Laufend" veraltet, sobald eine Instanz ausserhalb des Tools
  // laeuft.
  //
  // Und die Sortierung gehoert auch in den Schluessel: sonst lieferte
  // der Cache die alte Reihenfolge zurueck - das Auswahlfeld waere
  // dann wirkungslos.
  const key = all.length + '|' + q + '|' + filter + '|' + sortierung + '|' +
    all.map(a => {
      const st = statuses[a.id]?.state || '';
      const ext = externalStates && externalStates[a.id];
      const extTeil = ext ? (ext.running ? '1' : '0') + (ext.managed ? 'm' : 'x') + (ext.pid || '') : '-';
      // Der Anmeldeanbieter gehoert dazu: ohne ihn bliebe die
      // gefilterte Liste (und damit die Karte) auf dem alten Stand -
      // nach dem Wechsel des Anbieters stuende weiter der alte.
      return (a.id || '') + (a.name || '') + (a.notes || '') + (a.email || '') + st
        + '|' + extTeil + '|' + (a.lastPlayed || '') + '|' + (a.provider || '')
        + '|' + (a.character || '') + '|' + (Array.isArray(a.tags) ? a.tags.join(',') : '');
    }).join(',');
  if (_filterCache && _filterCacheKey === key) return _filterCache;

  const gefiltert = all.filter(acc => {
    if (q) {
      // Wichtig: der Zeichennamen und der Anmeldeanbieter gehoeren
      // dazu. "Wer war das noch mal?" beantwortet bei vielen Konten
      // nur der Zeichennamen - und der stand nicht in der Suche.
      const hay = [acc.name, acc.email, acc.profileFile, acc.notes,
        acc.character, acc.provider,
        Array.isArray(acc.tags) ? acc.tags.join(' ') : ''].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (filter === 'running') return accIsRunning(acc);
    if (filter === 'ready') return !accIsRunning(acc);
    if (filter === 'played') return !!acc.lastPlayed;
    if (filter === 'never') return !acc.lastPlayed;
    return true;
  });

  // Sortieren.
  //
  // Wichtig: vorher standen die Konten immer in der Reihenfolge der
  // Config. Bei 15 Konten wusste niemand mehr, welches "Strg+2" ist.
  const sortiert = gefiltert.slice();
  if (sortierung === 'name') {
    sortiert.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'de'));
  } else if (sortierung === 'used') {
    sortiert.sort((a, b) => String(b.lastPlayed || '').localeCompare(String(a.lastPlayed || '')));
  } else if (sortierung === 'time') {
    sortiert.sort((a, b) => (Number(b.playMinutes) || 0) - (Number(a.playMinutes) || 0));
  }

  _filterCache = sortiert;
  _filterCacheKey = key;
  return sortiert;
}

// Die Laufzeit der laufenden Sitzung.
//
// Wichtig: bei 5 Konten und Rotation ist das die wichtigste Zahl
// ueberhaupt - sie war nur durch Zaehlen zu beantworten. Der Wert
// kommt aus dem Startzeitpunkt (im Status "running").
function laufzeitText(startedAt) {
  const start = Number(startedAt) || 0;
  if (!start) return '';
  const min = Math.max(0, Math.floor((Date.now() - start) / 60000));
  if (min < 60) return t('acc.runningMinutes').replace('{m}', min);
  const std = Math.floor(min / 60);
  return t('acc.runningHours').replace('{h}', std).replace('{m}', min % 60);
}

// Die Zahl mit dem passenden Wort ausgeben.
//
// Wichtig: "1 Konto" und "2 Konto" - so sah es der Nutzer. Der
// Text kommt jetzt aus zwei Schluesseln: einer fuer die Einzahl
// und einer fuer die Mehrzahl.
function anzahlText(einzel, mehr, n) {
  return t(Number(n) === 1 ? einzel : mehr);
}

function renderAccounts(){
  const all = config?.accounts || [];
  const accounts = filtereKonten();
  if (accCountEl) {
    accCountEl.textContent = accounts.length === all.length
      ? anzahlText('acc.countAllOne', 'acc.countAll', all.length).replace('{count}', all.length)
      : t('acc.countFiltered').replace('{shown}', accounts.length).replace('{total}', all.length);
  }

  if (!all.length) {
    accountListEl.innerHTML = '<div class="acc-empty">'
      + '<div class="acc-empty-mark" aria-hidden="true">⬡</div>'
      + '<h3>' + esc(t('acc.emptyTitle')) + '</h3>'
      + '<p class="muted">' + esc(t('acc.empty')) + '</p>'
      + '<button type="button" class="btn btn-primary" id="btnEmptyAdd">' + esc(t('acc.emptyAdd')) + '</button>'
      + '</div>';
    accountListEl.dataset.leer = '1';
    return;
  }
  if (!accounts.length) {
    accountListEl.innerHTML = t('acc.noFilterMatch');
    accountListEl.dataset.leer = '1';
    renderHeatmap();
    return;
  }
  // Diff-Rendering: vorhandene Karten werden nur ersetzt, wenn sich
  // ihr Inhalt geaendert hat. Das spart bei vielen Konten und
  // haeufigen Statuswechseln deutlich Arbeit.
  //
  // Wichtig: Steht im Container noch die Leermeldung (ein reiner
  // Textknoten, keine Karten), muss sie vorher weg. Sonst bliebe
  // "Noch keine Konten" stehen und die Karten kaemen dahinter.
  for (const kind of Array.from(accountListEl.childNodes)) {
    const istKarte = kind.nodeType === 1 && kind.classList.contains('account-card');
    if (!istKarte) kind.remove();
  }
  accountListEl.dataset.leer = '';

  const vorhandene = new Map();
  accountListEl.querySelectorAll('.account-card').forEach(card => {
    vorhandene.set(card.dataset.id, card);
  });

  // Wichtig: der Tastaturfokus wird gemerkt.
  //
  // Das Diff-Rendering ersetzt das komplette innerHTML der Karte -
  // alle Knöpfe werden neu erzeugt. Wer per Tastatur auf "Bearbeiten"
  // oder "Loeschen" stand, verlor dadurch bei JEDEM Statuswechsel
  // den Fokus (der Sprung auf body). Das ist der Kern des Problems
  // "der Fokus springt aus dem Dialog".
  const fokusEl = document.activeElement;
  let fokusKarte = '';
  let fokusAktion = '';
  if (fokusEl && fokusEl.dataset && fokusEl.dataset.action) {
    const karteEl = fokusEl.closest ? fokusEl.closest('.account-card') : null;
    if (karteEl && karteEl.dataset.id) {
      fokusKarte = karteEl.dataset.id;
      fokusAktion = fokusEl.dataset.action;
    }
  }

  for (const acc of accounts) {
    const st = statuses[acc.id]?.state || 'stopped';
    const isRunning = accIsRunning(acc);
    const sig = signatur(acc);
    const karte = vorhandene.get(acc.id);
    if (karte) {
      if (karte.dataset.signatur === sig) continue; // unveraendert
      const tmp = document.createElement('div');
      tmp.innerHTML = htmlKarte(acc, isRunning, st);
      const neu = tmp.firstElementChild;
      karte.innerHTML = neu.innerHTML;
      karte.dataset.signatur = sig;
    } else {
      const tmp = document.createElement('div');
      tmp.innerHTML = htmlKarte(acc, isRunning, st);
      const neu = tmp.firstElementChild;
      neu.dataset.signatur = sig;
      accountListEl.appendChild(neu);
    }
  }

  // Und den Fokus wiederherstellen.
  if (fokusKarte && fokusAktion) {
    try {
      const ziel = accountListEl.querySelector('.account-card[data-id="'
        + String(fokusKarte).replace(/"/g, '\\"') + '"] [data-action="'
        + String(fokusAktion).replace(/"/g, '\\"') + '"]');
      if (ziel && ziel.focus) ziel.focus();
    } catch (e) { logError('core.zustand', e); }
  }

  // Karten geloeschter Konten entfernen
  for (const [id, card] of vorhandene) {
    if (!accounts.find(a => a.id === id)) card.remove();
  }

  // Und die Reihenfolge der Karten angleichen.
  //
  // Wichtig: das Diff-Rendering ersetzt nur den INHALT einer Karte -
  // die Karten selbst bleiben an ihrer Stelle. Nach dem Sortieren
  // (Name, Spielzeit, ...) war die Liste deshalb nicht sortiert: die
  // Reihenfolge im Bild blieb die der Config.
  const aktuelleReihenfolge = Array.from(
    accountListEl.querySelectorAll('.account-card')).map(c => c.dataset.id);
  const sollReihenfolge = accounts.map(a => a.id);
  const mussSortiert = aktuelleReihenfolge.length !== sollReihenfolge.length
    || aktuelleReihenfolge.some((id, i) => id !== sollReihenfolge[i]);
  if (mussSortiert) {
    // appendChild verschiebt eine vorhandene Karte an das Ende -
    // in der Reihenfolge der Liste.
    for (const acc of accounts) {
      const karte = vorhandene.get(acc.id);
      if (karte) accountListEl.appendChild(karte);
    }
  }

  // Klick-Handler fuer die Karten-Knoepfe.
  //
  // Wichtig: Der Handler haengt am Container, nicht an den Knoepfen.
  // Das Diff-Rendering ersetzt den Inhalt der Karte bei jedem
  // Statuswechsel - die neuen Knoepfe waeren dann ohne Funktion.
  // Genau das war der Fehler: nach dem ersten Start war kein Knopf
  // der Konto-Karte mehr klickbar.
  //
  // Der Container selbst wird nie ersetzt, deshalb genuegt ein
  // Handler fuer alle Karten.
  if (!accountListEl.dataset.gebunden) {
    accountListEl.dataset.gebunden = '1';
    // Aufklappbares Kontomenue: aria-expanded mit dem Zustand fuehren.
    accountListEl.addEventListener('toggle', (e) => {
      const d = e.target;
      if (!d || !d.matches || !d.matches('details.acc-more')) return;
      const s = d.querySelector('summary');
      if (s) s.setAttribute('aria-expanded', d.open ? 'true' : 'false');
    }, true);
    accountListEl.addEventListener('click', (e) => {
      if (e.target.closest('#btnEmptyAdd')) {
        openAccountModal(null);
        return;
      }
      const btn = e.target.closest('button[data-action]');
      if (!btn || btn.disabled) return;
      const card = btn.closest('.account-card');
      if (!card) return;
      onAccountAction(card.dataset.id, btn.dataset.action);
    });
  }
  renderHeatmap();
}

// Nach window legen, damit die anderen Module die Funktionen finden.
//
// Wichtig: Die Dateien teilen sich den globalen Scope. Ohne das
// waeren die Funktionen nach der Aufteilung unerreichbar.
if (typeof window !== 'undefined') {
  /* __exportiert */
  window.accName = accName;
  window.statusBadge = statusBadge;
  window.accIsRunning = accIsRunning;
  window.laeuftAnderesKonto = laeuftAnderesKonto;
  window.playtimeText = playtimeText;
  window.sessionText = sessionText;
  window.heatmapTage = heatmapTage;
  window.historieKennzahl = historieKennzahl;
  window.renderHeatmap = renderHeatmap;
  window.wochentagText = wochentagText;
  window.signatur = signatur;
  window.ladeApiZeichen = ladeApiZeichen;
  window.zeichenZusatz = zeichenZusatz;
  window.ladeBlishStatus = ladeBlishStatus;
  window.blishHinweis = blishHinweis;
  window.sitzungsVerlauf = sitzungsVerlauf;
  window.htmlKarte = htmlKarte;
  window.filtereKonten = filtereKonten;
  window.laufzeitText = laufzeitText;
  window.anzahlText = anzahlText;
  window.renderAccounts = renderAccounts;
}
