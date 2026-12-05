// ============================================================
// Gemeinsame Typen fuer das Guild Wars 2 Tool
// ============================================================
// Diese Datei beschreibt die Datenformen, die zwischen Hauptprozess
// und Renderer fliessen. Sie wird von tsconfig.json erfasst.
//
// Wichtig: Die Typen sind Absicht - kein "any". Wenn sich die
// Datenform aendert, meldet der Compiler die Stellen, die noch
// auf der alten Form stehen.

// Ein Konto des Nutzers.
interface Gw2Account {
  id: string;
  name: string;
  email?: string;
  /** Verschluesseltes Passwort (Base64). Leer, wenn keines gesetzt ist. */
  passwordEnc?: string;
  /** Verschluesselter API-Schluessel (Base64). Leer, wenn keiner gesetzt ist. */
  apiKeyEnc?: string;
  /** Der GW2-Charaktername. */
  character?: string;
  /** Der Anmeldeanbieter (z. B. "steam", "arena"). Leer = Portal. */
  provider?: string;
  /** Der Pfad zur Local.dat dieses Kontos. */
  profileFile?: string;
  /** Eigene Startargumente fuer dieses Konto. */
  extraArgs?: string;
  /** Verzoegerung vor dem Start in Millisekunden. */
  delayMs?: number;
  /** Eigene Notizen des Nutzers. */
  notes?: string;
  /** Eigene Schlagworte (Tags) fuer die Suche. */
  tags?: string[];
  /** Letzte Anmeldung (ISO-Zeitstempel). */
  lastUsed?: string;
  /** Die ID des Kontos, das gerade laeuft. */
  running?: boolean;
  /** Startargument-Preset, das gewaehlt ist. */
  argPreset?: string;
  /** Kalibrierte Klickposition fuer den Login-Knopf. */
  loginPosition?: { x: number; y: number };
  /** Automatischer Login beim Start. */
  useAutologin?: boolean;
  /** Wie der Login passieren soll. */
  loginMode?: 'click' | 'autologin';
  /** Die GW2-Version, die zuletzt gesehen wurde. */
  gw2Version?: string;
  /** Zeitstempel des letzten Absturzes. */
  lastCrash?: string;
}

// Die ganze Konfiguration (config.json).
interface Gw2Config {
  configVersion: number;
  gw2Exe: string;
  localDatDir: string;
  extraArgs: string;
  argPresets: Array<{ name: string; args: string }>;
  blishExe: string;
  launchBlish: boolean;
  blishDelayMs: number;
  credentialLoginDelayMs: number;
  saveProfileOnExit: boolean;
  setWindowTitle: boolean;
  windowPlacement: 'off' | 'monitor' | 'max';
  windowMonitor?: number;
  windowWidth?: number;
  windowHeight?: number;
  /** Die Oberflaechen-Sprache: "de" oder "en". */
  lang: 'de' | 'en';
  darkWebsites: boolean;
  notifications: boolean;
  notifySound: boolean;
  discordWebhook: string;
  discordNotify: boolean;
  quietHoursEnabled: boolean;
  quietFrom: string;
  quietTo: string;
  bossWarnMinutes: number;
  autoRetry: boolean;
  /** Wie viele Webviews gleichzeitig geladen bleiben. */
  webKeepAlive: number;
  popupMode: 'tab' | 'window';
  /** Der Pfad zum Blish-HUD-Profil. */
  blishProfile?: string;
  /** Die Konten des Nutzers. */
  accounts: Gw2Account[];
  /** Der zuletzt benutzte Reiter. */
  lastTab?: string;
  /** Der zuletzt benutzte Account. */
  lastAccountId?: string;
  /** Farben und Theme. */
  accent?: string;
  surface?: string;
  theme?: 'dark' | 'light';
  /** Einstellungen fuer die Ereignis-Benachrichtigungen. */
  ownEvents?: OwnEvent[];
  /** Eigene Webseiten des Nutzers. */
  ownSites?: OwnSite[];
  /** Der Umfang der Heatmap in Tagen. */
  heatmapDays?: number;
}

/** Ein eigenes Ereignis, das der Nutzer angelegt hat. */
interface OwnEvent {
  name: string;
  zone: string;
}

/** Eine eigene Webseite des Nutzers. */
interface OwnSite {
  name: string;
  url: string;
}

/** Ein Preisalarm. */
interface PriceAlert {
  id: number;
  itemId: number;
  /** Der Zielpreis in Gold. */
  target: number;
  /** "below" = kaufen, wenn der Preis faellt. */
  direction: 'below' | 'above';
}

/** Das Ergebnis einer IPC-Antwort. */
interface IpcResult<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}

/** Die Antwort auf eine Artikel-Suche. */
interface ItemSearchResult {
  ok: boolean;
  items: Array<{ id: number; de: string; en: string }>;
}

/** Der Zustand eines Kontos fuer die Anzeige. */
interface AccountStatus {
  id: string;
  running: boolean;
  status: 'ready' | 'running' | 'starting' | 'stopping' | 'crashed'
    | 'loginfailed' | 'setup' | 'never' | 'outsideTool';
  pid?: number;
  /** Wie lange das Konto schon laeuft (Minuten). */
  minutes?: number;
}

/** Ein Eintrag im Ereignisplan. */
interface EventEntry {
  id: string;
  name: string;
  type: string;
  zone?: string;
  /** Der Zeitpunkt (ISO). */
  when?: string;
  /** Die Dauer in Minuten. */
  duration?: number;
  expansion?: string;
}
