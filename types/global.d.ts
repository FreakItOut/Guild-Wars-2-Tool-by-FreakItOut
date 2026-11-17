// ============================================================
// Globale Typen fuer die Renderer-Module
// ============================================================
// Die Module unter js/ teilen sich den globalen Scope (keine
// Modul-Imports, die Ladereihenfolge steht in index.html). Damit die
// Typen trotzdem passen, sind die gemeinsamen Bezeichner hier
// deklariert.

/** Ein Konto aus der Konfiguration. */
interface Gw2Konto {
  id: string;
  name: string;
  profileFile: string;
  provider: string;
  email?: string;
  character?: string;
  passwordEnc?: string | null;
  notes?: string;
  blishArgs?: string;
  playMinutes?: number;
  playHistory?: Record<string, number>;
  lastPlayed?: string | null;
  createdAt?: string;
  lastPid?: number;
  lastSession?: {
    minutes: number;
    character?: string;
    crashed?: boolean;
    exception?: string;
  } | null;
}

/** Die Konfiguration der App. */
interface Gw2Config {
  gw2Exe: string;
  localDatDir: string;
  profileDir?: string;
  extraArgs: string;
  blishExe: string;
  blishDelayMs: number;
  credentialLoginDelayMs: number;
  launchBlish: boolean;
  saveProfileOnExit: boolean;
  setWindowTitle: boolean;
  windowPlacement: string;
  windowMonitor: number;
  autoRetryLogin: boolean;
  darkWebsites: boolean;
  provider: string;
  apiKeyEnc?: string | null;
  /** Nur zur Laufzeit vorhanden: der entschluesselte Schluessel. */
  apiKey?: string;
  /** GW2 mit -autologin starten? Standard ist aus - der Anmelde-Knopf
   *  wird angeklickt (das ist der verlaessliche Weg). */
  useAutologin: boolean;
  /** Die Position des Anmelde-Knopfes, relativ zum GW2-Fenster. */
  loginClickFX?: number;
  loginClickFY?: number;
  /** Der Einrichtungsassistent laeuft, solange hier nichts steht. */
  setupDone?: boolean;
  lastAccountId?: string | null;
  accounts: Gw2Konto[];
}

/** Der Laufstatus eines Kontos. */
interface Gw2Status {
  accountId: string;
  state: 'setup' | 'running' | 'stopped' | 'error';
  pid?: number;
  code?: number;
  error?: string;
}

/** Die API-Bruecke aus dem Hauptprozess. */
interface Gw2Api {
  getConfig(): Promise<Gw2Config>;
  setConfig(payload: Partial<Gw2Config>): Promise<Gw2Config>;
  openFile(filters: { name: string; extensions: string[] }[]): Promise<string | null>;
  openDir(): Promise<string | null>;
  openPath(p: string): Promise<boolean>;
  showInFolder(p: string): Promise<boolean>;
  openExternal(url: string): Promise<void>;
  gw2Running(): Promise<boolean>;
  gw2Health(accountId: string): Promise<{ pid: number; lebt: boolean; auszug: { crashed: boolean; exception: string | null; when: string | null } | null }>;
  launchStart(accountId: string): Promise<void>;
  launchSetup(accountId: string): Promise<void>;
  launchStop(accountId: string): Promise<void>;
  launchStates(): Promise<Gw2Status[]>;
  exportAccounts(): Promise<{ ok: boolean; count: number; filePath: string }>;
  importAccounts(payload: string): Promise<{ ok: boolean; added: number }>;
  passwordInfo(accountId: string): Promise<{ available: boolean; hasPassword: boolean }>;
  listMonitors(): Promise<{ index: number; label: string; width: number; height: number }[]>;
  calibratePlay(pid: number, kind: string): Promise<{ ok: boolean; fx: number; fy: number }>;
  testClick(pid: number, kind: string): Promise<{ ok: boolean; message: string }>;
  calibratedPlay(): Promise<{ ok: boolean; fx: number; fy: number; needsCalibration?: boolean }>;
  copyText(text: string): Promise<void>;
  saveTheme(theme: { accent: string; surface: string }): Promise<{ ok: boolean }>;
  loadTheme(): Promise<{ ok: boolean; theme: { accent: string; surface: string } }>;
  setAccountPassword(accountId: string, password: string): Promise<{ ok: boolean; hasPassword: boolean }>;
  appPaths(): Promise<{ config: string; profileDir: string; gw2Local: string }>;
  eventPlan(): Promise<{ ok: boolean; plan: Record<string, { cycle: number; offset: number; dauer: number }>; stand: string }>;
  onLog(cb: (data: { accountId: string; msg: string }) => void): void;
  onStatus(cb: (data: Gw2Status) => void): void;
  setLang(lang: string): Promise<boolean>;
  // Die Befehlspalette. Sie ist ein eigenes Fenster - diese
  // Aufrufe laufen ueber den Hauptprozess.
  paletteOeffnen(): void;
  paletteSchliessen(): void;
  paletteFrage(text: string): void;
  paletteWahl(id: string): void;
  paletteListe(liste: { id: string; titel: string; art?: string; unter?: string }[]): void;
  onPaletteEintraege(cb: (daten: { liste: { id: string; titel: string; art?: string; unter?: string }[] }) => void): void;
  onPaletteWahl(cb: (id: string) => void): void;
  onPaletteBerechne(cb: (text: string) => void): void;
  // Die Texte der Palette (Sprache) kommen aus dem Hauptprozess.
  onPaletteTexte(cb: (daten: { title?: string; placeholder?: string; foot?: string; empty?: string; close?: string }) => void): void;
  // Sicherungen.
  createBackup(opts?: { mitProfilen?: boolean; passphrase?: string }): Promise<{ ok: boolean; ordner?: string; dateien?: number; bytes?: number; verschluesselt?: boolean; fehler?: string }>;
  restoreBackup(ordner: string, passwort?: string): Promise<{ ok: boolean; dateien?: number; profile?: number; geprueft?: boolean; fehler?: string; code?: string }>;
  // Der Sammelbericht fuer ein Issue.
  bundleDiagnostics(text: string): Promise<{ ok: boolean; datei?: string; fehler?: string }>;
}

declare global {
  interface Window {
    api: Gw2Api;
    runningPid?: number;
  }
}

export {};