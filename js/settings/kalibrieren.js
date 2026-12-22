// ============================================================
// Die Anmeldung einmessen
// ============================================================

async function pickFile(inputId, filters){
  const p = await window.api.openFile(filters);
  if (p) document.getElementById(inputId).value = p;
}
document.getElementById('setGw2ExePick').addEventListener('click', () => pickFile('setGw2Exe', [{name:'Executable',extensions:['exe']}]));
document.getElementById('setBlishExePick').addEventListener('click', () => pickFile('setBlishExe', [{name:'Executable',extensions:['exe']}]));

// ---- Beispiele fuer GW2-Startargumente ----
// Klick auf ein Beispiel fuegt es an das Feld an - aber nur, wenn es dort
// noch nicht steht. Sonst sammeln sich beim mehrfachen Klicken Dubletten.
const extraArgsEl = document.getElementById('setExtraArgs');

// Ein Argument kann aus mehreren Teilen bestehen ("-fps 60"). Das Feld
// zerlegt es beim Splitten in "-fps" und "60" - ein Vergleich des ganzen
// Arguments wuerde also nichts finden und es erneut anhaengen.
// Deshalb wird nur der Schluesselteil verglichen ("-fps"). Das genuegt:
// GW2-Argumente mit gleichem Namen haben verschiedene Werte, aber im
// Argumentfeld sollen ohnehin keine zwei gleichen Schluessel stehen.
function argEnthalten(teile, arg) {
  const key = arg.toLowerCase().split(/\s+/)[0];
  if (!key) return false;
  return teile.some(t => t.toLowerCase() === key);
}

for (const b of document.querySelectorAll('.arg-ex')) {
  b.addEventListener('click', () => {
    if (!extraArgsEl) return;
    const arg = b.dataset.arg || '';
    const teile = extraArgsEl.value.split(/\s+/).filter(Boolean);
    if (argEnthalten(teile, arg)) {
      // vorhanden -> kurz markieren, aber nichts doppelt einfuegen
      b.style.borderColor = 'var(--muted)';
      setTimeout(() => { b.style.borderColor = ''; }, 900);
      return;
    }
    teile.push(arg);
    extraArgsEl.value = teile.join(' ');
    b.style.borderColor = 'var(--accent)';
    setTimeout(() => { b.style.borderColor = ''; }, 900);
  });
}

// ---- Knopfpositionen einmessen ----
// Anmelde-Knopf einmessen.
//
// Der Spieleknopf wurde entfernt: GW2 soll das selbst ueber seine Option
// "AUTOMATISCH STARTEN" erledigen. Deshalb gibt es hier nur noch 'login'.
// Die Liste bleibt als Schleife, damit die Zugriffe fehltolerant bleiben,
// falls eine Ansicht fehlt (getElementById liefert sonst null).
//
// Wichtig: die Beschriftung wird nicht hier beim Laden der Datei
// ausgelesen. Zu diesem Zeitpunkt sind die Uebersetzungen noch nicht
// geladen (das passiert spaeter in initSprache()) - t() wuerde dann den
// Schluessel selbst zurueckgeben ("set.loginBtn").
const CALIB = {
  login: { state: 'calibStateLogin', btn: 'btnCalibrateLogin', labelKey: 'set.loginBtn' }
};

function setCalibText(el, txt, color) {
  if (!el) return;
  el.textContent = txt;
  el.style.color = color || '';
}

async function refreshCalibState() {
  try {
    const r = await window.api.calibratedPlay();
    if (!r) return;
    for (const kind of Object.keys(CALIB)) {
      const el = document.getElementById(CALIB[kind].state);
      if (!el) continue;
      // Wichtig: es gibt nur die Anmeldung. Der Spieleknopf wird nicht
      // mehr eingemessen - der Weg war nicht zuverlaessig.
      const fx = r.loginFx;
      const fy = r.loginFy;
      const ok = r.login;
      if (ok) {
        setCalibText(el, t('set.calibrated').replace('{x}', Math.round(fx * 100)).replace('{y}', Math.round(fy * 100)), 'var(--ok, #7ec87e)');
        el.classList.remove('muted');
        // Nach einem GW2-Update oder zwei fehlgeschlagenen Klicks
        // ist die Position wahrscheinlich veraltet. Der Hinweis steht
        // direkt am Status - dort sucht der Nutzer ihn.
        if (r.needsCalibration) {
          setCalibText(el, t('set.calibNeeded'), 'var(--warn, #d9a441)');
          el.classList.remove('muted');
        }
      } else {
        setCalibText(el, t('set.open'), '');
        el.classList.add('muted');
      }
    }
  } catch (e) {
    for (const kind of Object.keys(CALIB)) {
      setCalibText(document.getElementById(CALIB[kind].state), t('set.unknown'), '');
    }
  }
}

// Das GW2-Fenster in den Vordergrund holen.
//
// Wichtig: beim Einmessen steht sonst der Hinweis "GW2 nicht im
// Vordergrund" - und der Nutzer muss selbst klicken, bevor der
// Testklick klappt.
const btnGw2Foreground = document.getElementById('btnGw2Foreground');
if (btnGw2Foreground) {
  btnGw2Foreground.addEventListener('click', async () => {
    const pid = window.runningPid ? Number(window.runningPid) : 0;
    if (!pid) {
      const el = document.getElementById('calibStateLogin');
      if (el) setCalibText(el, t('msg.gw2NotRunning'), 'var(--err, #d9534f)');
      return;
    }
    try {
      const r = await window.api.gw2Foreground(pid);
      if (r && r.ok) {
        appendLog(t('set.gw2ForegroundDone'));
      } else {
        appendLog(t('set.gw2ForegroundFailed') + ' ' + ((r && r.error) || ''));
      }
    } catch (e) {
      appendLog(t('set.gw2ForegroundFailed') + ' ' + e.message);
    }
  });
}

async function doCalibrate(kind) {
  const cfg = CALIB[kind];
  const el = document.getElementById(cfg.state);
  const btn = document.getElementById(cfg.btn);
  const pid = window.runningPid ? Number(window.runningPid) : 0;

  if (!pid) {
    setCalibText(el, t('msg.gw2NotRunning'), 'var(--err, #d9534f)');
    return;
  }
  if (btn) btn.disabled = true;
  setCalibText(el, t('set.calibWait').replace('{was}', t(cfg.labelKey).toUpperCase()), '');
  try {
    const r = await window.api.calibratePlay(pid, kind);
    if (r && r.ok) {
      setCalibText(el, t('set.calibrated').replace('{x}', Math.round(r.fx * 100)).replace('{y}', Math.round(r.fy * 100)), 'var(--ok, #7ec87e)');
      if (el) el.classList.remove('muted');
    } else {
      setCalibText(el, (r && r.error) ? r.error : t('set.calibFailed'), 'var(--err, #d9534f)');
    }
  } catch (e) {
    setCalibText(el, t('msg.errorPrefix') + e.message, 'var(--err, #d9534f)');
  }
  if (btn) btn.disabled = false;
}

for (const kind of Object.keys(CALIB)) {
  const btn = document.getElementById(CALIB[kind].btn);
  if (btn) btn.addEventListener('click', () => doCalibrate(kind));
}

// ---- Sofortiger Testklick auf eingemessene Position ----
// Klickt sofort auf die gespeicherte Position, ohne den Start neu zu machen.
// So sieht man unmittelbar, ob die Position sitzt.
async function doTestClick(kind) {
  const cfg = CALIB[kind];
  const stateEl = document.getElementById(cfg.state);
  const btn = document.getElementById(cfg.btn + 'Test') || document.getElementById(cfg.btn.replace('Calibrate', 'Test'));
  const pid = window.runningPid ? Number(window.runningPid) : 0;

  if (!pid) {
    setCalibText(stateEl, t('msg.gw2NotRunning'), 'var(--err, #d9534f)');
    return;
  }
  if (btn) btn.disabled = true;
  setCalibText(stateEl, t('set.calibTest').replace('{was}', t(cfg.labelKey).toUpperCase()), '');
  try {
    const r = await window.api.testClick(pid, kind);
    if (r && r.ok) {
      setCalibText(stateEl, t('set.calibTestDone')
        .replace('{x}', r.x).replace('{y}', r.y)
        .replace('{state}', r.vordergrund ? t('set.front') : t('set.notFront')), 'var(--ok, #7ec87e)');
      if (stateEl) stateEl.classList.remove('muted');
    } else {
      setCalibText(stateEl, (r && r.error) ? r.error : t('set.testFailed'), 'var(--err, #d9534f)');
    }
  } catch (e) {
    setCalibText(stateEl, t('msg.errorPrefix') + e.message, 'var(--err, #d9534f)');
  }
  if (btn) btn.disabled = false;
}

// Nur noch 'login' - der Spieleknopf wird nicht mehr angeklickt.
for (const kind of Object.keys(CALIB)) {
  const btn = document.getElementById('btnTest' + kind.charAt(0).toUpperCase() + kind.slice(1));
  if (btn) btn.addEventListener('click', () => doTestClick(kind));
}
// ---- Live-Test des Anmelde-Bildvergleichs ----
let _loginTestLaeuft = false;

async function loginTestStarten() {
  const btn = document.getElementById('btnLoginTest');
  const info = document.getElementById('loginTestInfo');
  const bild = document.getElementById('loginTestBild');
  if (_loginTestLaeuft) return null;
  if (!window.api || typeof window.api.loginTest !== 'function') {
    if (info) info.textContent = t('loginTest.failed').replace('{error}', '?');
    return null;
  }
  _loginTestLaeuft = true;
  if (btn) btn.disabled = true;
  if (info) info.textContent = t('loginTest.loading');
  if (bild) { bild.classList.add('hidden'); bild.removeAttribute('src'); }
  let r = null;
  try {
    r = await window.api.loginTest();
  } catch (e) {
    logError('settings.kalibrieren', e);
    if (info) info.textContent = t('loginTest.failed').replace('{error}', (e && e.message) || String(e));
    _loginTestLaeuft = false;
    if (btn) btn.disabled = false;
    return null;
  }
  const bewertung = (typeof loginTestBewerten === 'function')
    ? loginTestBewerten(r)
    : (r && r.ok ? { ok: true, treffer: r.gefunden === true, unsicher: r.gefunden !== true, recalibrate: r.gefunden !== true, score: Number(r.score) <= 1 ? Math.round(Number(r.score) * 100) : Math.round(Number(r.score)), schwelle: Number(r.schwelle) <= 1 ? Math.round(Number(r.schwelle) * 100) : Math.round(Number(r.schwelle)), bildDatenUrl: r.bildDatenUrl || '' } : { ok: false, fehler: (r && (r.fehler || r.error)) || 'unbekannt' });
  if (info) {
    if (!bewertung || !bewertung.ok) {
      const code = String((bewertung && bewertung.fehler) || '');
      if (/kein-fenster|gw2|nicht-gefunden|laeuft-nicht/i.test(code)) {
        info.textContent = t('loginTest.noWindow');
      } else {
        info.textContent = t('loginTest.failed').replace('{error}', code || '?');
      }
    } else if (bewertung.treffer) {
      info.textContent = t('loginTest.hit')
        .replace('{score}', bewertung.score === null ? '?' : bewertung.score)
        .replace('{schwelle}', bewertung.schwelle === null ? '?' : bewertung.schwelle);
    } else {
      let text = t('loginTest.uncertain');
      if (bewertung.niedrig || bewertung.recalibrate) text += ' ' + t('loginTest.recalibrate');
      info.textContent = text;
    }
  }
  if (bild && r && r.ok && r.bildDatenUrl) {
    bild.src = String(r.bildDatenUrl);
    bild.classList.remove('hidden');
  }
  _loginTestLaeuft = false;
  if (btn) btn.disabled = false;
  return bewertung;
}

const btnLoginTest = document.getElementById('btnLoginTest');
if (btnLoginTest) btnLoginTest.addEventListener('click', () => { loginTestStarten(); });

// Nach window legen, damit die anderen Dateien die Funktionen finden.
//
// Wichtig: Die Dateien teilen sich den globalen Scope. Ohne das
// waeren die Funktionen nach der Aufteilung unerreichbar.
if (typeof window !== 'undefined') {
  /* __exportiert */
  window.argEnthalten = argEnthalten;
  window.doCalibrate = doCalibrate;
  window.doTestClick = doTestClick;
  window.pickFile = pickFile;
  window.refreshCalibState = refreshCalibState;
  window.setCalibText = setCalibText;
  window.loginTestStarten = loginTestStarten;
}
