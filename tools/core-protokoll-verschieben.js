// Verschiebt die Protokoll-Funktionen von konto.js nach protokoll.js.
//
// Wichtig: Der Schnitt von core.js hat die Filter-Funktionen ins
// Konto-Modul geschoben - logisch gehoeren sie zum Protokoll.
const fs = require('fs');
const path = require('path');

const ordner = path.join(__dirname, '..', 'js', 'core');
const kontoPfad = path.join(ordner, 'konto.js');
const protokollPfad = path.join(ordner, 'protokoll.js');

const BLOCK = `// Aktiver Filter fuer das Ereignisprotokoll.
let _logFilter = '';
function setzeLogFilter(text) {
  _logFilter = String(text || '');
  wendeLogFilterAn();
}

// Blendet die Protokoll-Eintraege aus, die nicht zum Filter passen.
function wendeLogFilterAn() {
  const suche = _logFilter.trim().toLowerCase();
  const eintraege = logBox.querySelectorAll('.entry');
  let sichtbar = 0;
  for (const el of eintraege) {
    const treffer = !suche || el.textContent.toLowerCase().includes(suche);
    el.style.display = treffer ? '' : 'none';
    if (treffer) sichtbar++;
  }
  const zaehler = document.getElementById('logCount');
  if (zaehler) {
    zaehler.textContent = suche
      ? t('acc.logCount').replace('{shown}', sichtbar).replace('{total}', eintraege.length)
      : '';
  }
}

function appendLog(msg){
  const d=document.createElement('div');
  d.className='entry';
  const zeit=new Date().toLocaleTimeString();
  d.textContent=\`[\${zeit}] \${msg}\`;
  logBox.prepend(d);
  while (logBox.childElementCount > 200) logBox.removeChild(logBox.lastChild);
  // Nur anzeigen, wenn der aktive Filter passt
  if (_logFilter) {
    const suche = _logFilter.trim().toLowerCase();
    d.style.display = d.textContent.toLowerCase().includes(suche) ? '' : 'none';
  }
}

`;

function main() {
  let konto = fs.readFileSync(kontoPfad, 'utf8');
  let protokoll = fs.readFileSync(protokollPfad, 'utf8');

  // Aus konto.js entfernen (falls noch vorhanden).
  const alt = konto.indexOf('// Aktiver Filter fuer das Ereignisprotokoll.');
  const ende = konto.indexOf('function statusBadge(state, acc){');
  if (alt >= 0 && ende > alt) {
    konto = konto.slice(0, alt) + konto.slice(ende);
    fs.writeFileSync(kontoPfad, konto, 'utf8');
    console.log('konto.js: die Filter-Funktionen entfernt');
  } else {
    console.log('konto.js: die Filter-Funktionen sind schon weg');
  }

  // In protokoll.js einfuegen (vor den Knoepfen).
  if (protokoll.includes('function setzeLogFilter(')) {
    console.log('protokoll.js: die Filter-Funktionen sind schon da');
  } else {
    const marker = '// Die Kn';
    const pos = protokoll.indexOf(marker);
    if (pos < 0) {
      console.error('protokoll.js: die Einfuegestelle wurde nicht gefunden');
      process.exit(1);
    }
    protokoll = protokoll.slice(0, pos) + BLOCK + protokoll.slice(pos);
    fs.writeFileSync(protokollPfad, protokoll, 'utf8');
    console.log('protokoll.js: die Filter-Funktionen eingefuegt');
  }

  // Die Exporte anpassen.
  let p = fs.readFileSync(protokollPfad, 'utf8');
  if (!p.includes('window.setzeLogFilter = setzeLogFilter;')) {
    p = p.replace(
      '  /* __exportiert */',
      '  /* __exportiert */\n  window.setzeLogFilter = setzeLogFilter;\n  window.wendeLogFilterAn = wendeLogFilterAn;\n  window.appendLog = appendLog;'
    );
    fs.writeFileSync(protokollPfad, p, 'utf8');
    console.log('protokoll.js: die Exporte ergaenzt');
  }
}

main();
