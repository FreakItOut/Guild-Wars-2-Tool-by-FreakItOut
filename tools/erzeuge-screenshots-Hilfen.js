// Hilfen fuer reproduzierbare Screenshots der gebauten App. Keine
// Abhaengigkeiten ausser Node 22 (fetch und WebSocket sind eingebaut).
const net = require('node:net');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');

const BILDER = Object.freeze([
  'main-dark.png',
  'einstellungen.png',
  'update.png',
  'sicherheit.png',
  'preisalarme.png',
  'hell.png',
  'diagnose.png',
]);

const warten = (ms) => new Promise(resolve => setTimeout(resolve, ms));

function tagVor(tage) {
  const d = new Date();
  d.setDate(d.getDate() - tage);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-'
    + String(d.getDate()).padStart(2, '0');
}

function zeitVor(tage, stunde, minute) {
  const d = new Date();
  d.setDate(d.getDate() - tage);
  d.setHours(stunde, minute, 0, 0);
  return d.toISOString();
}

function demoKonten() {
  const basis = [
    {
      id: 'demo-falke', name: 'Falke', profileFile: 'Local - Falke.dat',
      profileSize: 64880640, character: 'Falknerin Mira', spielzeit: 18642,
      letzteTage: 1, letzteMinuten: 95, notiz: 'Hauptkonto · PvE & Fraktale',
      tags: ['Hauptkonto', 'PvE'], historie: [135, 95, 0, 180, 60, 0, 110],
      sitzungen: [
        { tage: 1, stunde: 22, minute: 10, minuten: 95 },
        { tage: 3, stunde: 21, minute: 40, minuten: 180 },
      ],
    },
    {
      id: 'demo-graphit', name: 'Graphit', profileFile: 'Local - Graphit.dat',
      profileSize: 63963136, character: 'Steinwache Toran', spielzeit: 9740,
      letzteTage: 2, letzteMinuten: 142, notiz: 'Twink · WvW',
      tags: ['Twink', 'WvW'], historie: [45, 0, 142, 70, 0, 120, 0],
      sitzungen: [
        { tage: 2, stunde: 20, minute: 5, minuten: 142 },
        { tage: 5, stunde: 19, minute: 30, minuten: 120 },
      ],
    },
    {
      id: 'demo-abendrot', name: 'Abendrot', profileFile: 'Local - Abendrot.dat',
      profileSize: 65536000, character: 'Dämmerlicht Ylva', spielzeit: 5125,
      letzteTage: 4, letzteMinuten: 48, notiz: 'Saisonkonto · Raids',
      tags: ['Raid'], historie: [0, 48, 0, 30, 95, 0, 60],
      sitzungen: [
        { tage: 4, stunde: 21, minute: 15, minuten: 48 },
        { tage: 6, stunde: 20, minute: 45, minuten: 60 },
      ],
    },
  ];

  return basis.map(konto => {
    const historie = {};
    konto.historie.forEach((minuten, index) => {
      if (minuten > 0) historie[tagVor(index)] = minuten;
    });
    return {
      id: konto.id,
      name: konto.name,
      profileFile: konto.profileFile,
      profileSize: konto.profileSize,
      profileSavedAt: zeitVor(konto.letzteTage, 22, 30),
      email: '',
      notes: konto.notiz,
      tags: konto.tags,
      character: konto.character,
      provider: '',
      createdAt: zeitVor(120, 12, 0),
      lastPlayed: zeitVor(konto.letzteTage, 21, 0),
      lastLogin: zeitVor(konto.letzteTage, 20, 30),
      playMinutes: konto.spielzeit,
      playHistory: historie,
      lastSession: {
        minutes: konto.letzteMinuten,
        character: konto.character,
        crashed: false,
      },
      sessions: konto.sitzungen.map(sitzung => ({
        endedAt: zeitVor(sitzung.tage, sitzung.stunde, sitzung.minute),
        minutes: sitzung.minuten,
        character: konto.character,
        crashed: false,
      })),
      lastPid: 0,
    };
  });
}

function demoAlarm() {
  const jetzt = Date.now();
  return {
    id: 19721,
    name: 'Ektoplasmakugel (Demo)',
    ziel: 15000,
    richtung: 'below',
    benachrichtigt: true,
    stufen: [{ ziel: 15000, richtung: 'below', benachrichtigt: true }],
    stummBis: 0,
    verlauf: Array.from({ length: 29 }, (_, index) => ({
      t: jetzt - (28 - index) * 6 * 3600 * 1000,
      preis: 12000 + (index % 7) * 250,
    })),
  };
}

function erzeugeDemoConfig() {
  return {
    configVersion: 4,
    setupDone: true,
    lang: 'de',
    gw2Exe: 'C:\\Program Files\\Guild Wars 2\\Gw2-64.exe',
    extraArgs: '-windowed',
    steamAppId: '1284210',
    blishExe: '',
    launchBlish: false,
    saveProfileOnExit: true,
    setWindowTitle: true,
    windowPlacement: 'off',
    windowMonitor: 0,
    autoRetryLogin: false,
    useAutologin: false,
    darkWebsites: true,
    popupModus: 'blockieren',
    provider: '',
    apiKeyEnc: null,
    accounts: demoKonten(),
    activeAccountId: 'demo-falke',
    notifyEnabled: true,
    notifySound: true,
    bossWarnMinutes: 5,
    autostart: false,
    startMinimized: false,
    globalHotkeys: true,
    crashRestart: true,
    backupDir: '',
    backupAutoKeep: 5,
    backupScheduleEnabled: true,
    backupScheduleDays: 1,
    backupMaxAgeDays: 30,
    backupMaxTotalMb: 500,
    backupWarnDays: 14,
    backupEncryptAuto: true,
    updateChannel: 'stable',
    updateAutoDownload: true,
    updateDownloaded: null,
    lockEnabled: false,
    lockHash: '',
    lockTimeoutMinutes: 15,
    vault: null,
    heatmapDays: 7,
    ownEvents: [],
    ownSites: [],
    eventFavorites: [],
    eventLeads: {},
    priceAlerts: [demoAlarm()],
    alertRearmPercent: 1,
    discordWebhook: '',
    discordNotify: false,
    // Darstellung/Bedienung fuer reproduzierbare Aufnahmen: kein Rundgang,
    // Standard-Skalierung und kein Hochkontrast, damit kein Overlay die
    // Screenshots verdeckt.
    tourDone: true,
    highContrast: false,
    uiScale: 100,
  };
}

function pruefePng(png) {
  const signatur = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!Buffer.isBuffer(png) || png.length < 24 || !png.subarray(0, 8).equals(signatur)) {
    throw new Error('Keine gültige PNG-Datei.');
  }
  if (png.length < 10000) throw new Error('PNG ist unerwartet klein.');
  if (png.length >= 1024 * 1024) throw new Error('PNG ist größer als 1 MB.');
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  if (width !== 1280 || height !== 800) {
    throw new Error(`PNG hat ${width}x${height} statt 1280x800 Pixel.`);
  }
  return { width, height };
}

function waehleRendererZiel(ziele) {
  const ziel = (Array.isArray(ziele) ? ziele : []).find(eintrag => eintrag
    && eintrag.type === 'page'
    && typeof eintrag.url === 'string'
    && eintrag.url.includes('index.html')
    && typeof eintrag.webSocketDebuggerUrl === 'string'
    && eintrag.webSocketDebuggerUrl.startsWith('ws'));
  if (!ziel) throw new Error('Kein Renderer-Target der App gefunden.');
  return ziel;
}

function findeFreienPort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(fehler => fehler ? reject(fehler) : resolve(port));
    });
  });
}

class CdpVerbindung {
  constructor(socket) {
    this.socket = socket;
    this.naechsteId = 1;
    this.ausstehend = new Map();
    this.listener = new Map();
    socket.addEventListener('message', async ereignis => {
      try {
        const text = typeof ereignis.data === 'string' ? ereignis.data : await ereignis.data.text();
        const nachricht = JSON.parse(text);
        if (!nachricht.id && nachricht.method) {
          const handler = this.listener.get(nachricht.method) || [];
          for (const funktion of handler) funktion(nachricht.params || {});
          return;
        }
        if (!nachricht.id || !this.ausstehend.has(nachricht.id)) return;
        const { resolve, reject, timer } = this.ausstehend.get(nachricht.id);
        this.ausstehend.delete(nachricht.id);
        clearTimeout(timer);
        if (nachricht.error) reject(new Error(nachricht.error.message || JSON.stringify(nachricht.error)));
        else resolve(nachricht.result || {});
      } catch (fehler) {
        this.ablehnen(fehler);
      }
    });
    socket.addEventListener('close', () => this.ablehnen(new Error('CDP-Verbindung geschlossen.')));
  }

  static async verbinden(adresse) {
    const socket = new WebSocket(adresse);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Zeitüberschreitung beim CDP-Verbindungsaufbau.')), 10000);
      socket.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
      socket.addEventListener('error', () => { clearTimeout(timer); reject(new Error('CDP-WebSocket-Fehler.')); }, { once: true });
    });
    return new CdpVerbindung(socket);
  }

  on(methode, funktion) {
    if (!this.listener.has(methode)) this.listener.set(methode, []);
    this.listener.get(methode).push(funktion);
  }

  ablehnen(fehler) {
    for (const { reject, timer } of this.ausstehend.values()) {
      clearTimeout(timer);
      reject(fehler);
    }
    this.ausstehend.clear();
  }

  senden(methode, parameter = {}) {
    const id = this.naechsteId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.ausstehend.delete(id);
        reject(new Error(`Zeitüberschreitung bei CDP ${methode}.`));
      }, 25000);
      this.ausstehend.set(id, { resolve, reject, timer });
      this.socket.send(JSON.stringify({ id, method: methode, params: parameter }));
    });
  }

  async js(ausdruck) {
    const antwort = await this.senden('Runtime.evaluate', {
      expression: ausdruck,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (antwort.exceptionDetails) {
      const detail = antwort.exceptionDetails.exception;
      throw new Error(detail && detail.description ? detail.description : antwort.exceptionDetails.text);
    }
    return antwort.result ? antwort.result.value : undefined;
  }

  schliessen() {
    this.ablehnen(new Error('CDP-Verbindung beendet.'));
    try { this.socket.close(); } catch (e) { /* bereits geschlossen */ }
  }
}

async function warteAufRenderer(port, timeoutMs = 40000) {
  const ende = Date.now() + timeoutMs;
  let letzterFehler = null;
  while (Date.now() < ende) {
    try {
      const antwort = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (antwort.ok) return waehleRendererZiel(await antwort.json());
    } catch (fehler) {
      letzterFehler = fehler;
    }
    await warten(200);
  }
  throw new Error('Renderer-Target nicht rechtzeitig gefunden: ' + String(letzterFehler));
}

async function warteBis(cdp, pruefung, beschreibung, timeoutMs = 25000) {
  const ende = Date.now() + timeoutMs;
  let letzter = null;
  while (Date.now() < ende) {
    try {
      letzter = await cdp.js(pruefung);
      if (letzter && letzter.ok) return letzter;
    } catch (fehler) {
      letzter = { ok: false, fehler: fehler.message };
    }
    await warten(180);
  }
  throw new Error(`Nicht bereit (${beschreibung}): ${JSON.stringify(letzter)}`);
}

async function prozessBaumBeenden(kind) {
  if (!kind || !kind.pid || kind.exitCode !== null) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(kind.pid), '/T', '/F'], {
      stdio: 'ignore', windowsHide: true, timeout: 15000,
    });
  } else {
    try { process.kill(-kind.pid, 'SIGTERM'); } catch (e) { /* bereits beendet */ }
  }
  for (let i = 0; i < 30 && kind.exitCode === null; i++) await warten(100);
}

async function tempEntfernen(tmp) {
  let letzterFehler = null;
  for (let i = 0; i < 40; i++) {
    try {
      fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 2, retryDelay: 100 });
      if (!fs.existsSync(tmp)) return;
    } catch (fehler) {
      letzterFehler = fehler;
    }
    await warten(200);
  }
  throw new Error('Temp-Ordner konnte nicht entfernt werden: ' + tmp + ' (' + String(letzterFehler) + ')');
}

module.exports = {
  BILDER,
  CdpVerbindung,
  erzeugeDemoConfig,
  findeFreienPort,
  pruefePng,
  prozessBaumBeenden,
  tempEntfernen,
  waehleRendererZiel,
  warteAufRenderer,
  warteBis,
  warten,
};
