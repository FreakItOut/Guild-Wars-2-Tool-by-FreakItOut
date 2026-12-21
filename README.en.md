# Guild Wars 2 Tool by FreakItOut

[Deutsch](README.md) · **English**

[![CI – Check](https://img.shields.io/github/actions/workflow/status/FreakItOut/Guild-Wars-2-Tool-by-FreakItOut/check.yml?branch=main&label=Check)](https://github.com/FreakItOut/Guild-Wars-2-Tool-by-FreakItOut/actions/workflows/check.yml)
[![Latest release](https://img.shields.io/github/v/release/FreakItOut/Guild-Wars-2-Tool-by-FreakItOut?label=Release)](https://github.com/FreakItOut/Guild-Wars-2-Tool-by-FreakItOut/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

[Live website](https://freakitout.github.io/Guild-Wars-2-Tool-by-FreakItOut/) · [Public repository](https://github.com/FreakItOut/Guild-Wars-2-Tool-by-FreakItOut) · [Changelog](CHANGELOG.en.md) · License: [MIT](LICENSE)

[Contributing](CONTRIBUTING.md) · [Report a vulnerability privately](SECURITY.md)

A Windows utility for **Guild Wars 2** that manages, starts and
monitors multiple accounts — with built-in websites, notifications and
a backup that doesn't break anything.

The interface is available in German and English.

---

## Screenshots

| Main window (dark) | Vault and lock | Price alerts |
|---|---|---|
| ![Main window with account list and backup status in the dark graphite design](docs/screenshots/main-dark.png) | ![Security settings with vault information and lock options](docs/screenshots/sicherheit.png) | ![Price alert with sparkline and range switch](docs/screenshots/preisalarme.png) |

| Backup and retention | Updates | Light mode |
|---|---|---|
| ![Backup settings with retention, integrity check and export](docs/screenshots/einstellungen.png) | ![Update settings with automatic background download](docs/screenshots/update.png) | ![Main window in light mode](docs/screenshots/hell.png) |

---

## Contents

1. [What the tool can do](#what-the-tool-can-do)
2. [Screenshots](#screenshots)
3. [Quick start](#quick-start)
4. [The tabs in detail](#the-tabs-in-detail)
5. [Accounts](#accounts)
6. [Notifications](#notifications)
7. [The setup wizard](#the-setup-wizard)
8. [Settings](#settings)
9. [Keyboard shortcuts](#keyboard-shortcuts)
10. [Data folder](#data-folder)
11. [Backup and restore](#backup-and-restore)
12. [Troubleshooting](#troubleshooting)
13. [FAQ](#faq)

---

## What the tool can do

### Managing accounts

- Multiple GW2 accounts in one list — with display name, character,
  e-mail, notes and **tags** you can filter by.
- **One click starts an account.** The tool starts GW2, waits for the
  window, clicks the login button and logs in using the stored profile.
- **Every account has its own GW2 profile** (`Local - <Name>.dat`). On
  start the profile is copied into the active `Local.dat`, on exit it
  is copied back. This way the accounts don't overwrite each other.
- **Passwords are encrypted** — with Windows encryption
  (`safeStorage`), so they're tied to your Windows account. They are
  never stored in plain text.
- **One API key per account** (optional). It is encrypted too and takes
  precedence over the global key.
- **Health check**: shows whether the process is running and when the
  last crash happened.
- **Switch account**: ends the running instance and starts the other
  account — without you having to log in again.
- **Export and import** accounts as JSON. API keys and passwords are
  *not* included.

### Starting and stopping GW2

- **Launch arguments** globally or per account, with **presets** you
  can name and reload.
- The tool **checks the arguments** and warns about typos
  (`-fps 60` instead of `-fps60`) and about arguments it sets itself.
- **Login delay** is configurable (at least 5 seconds) — per account or
  globally.
- **Blish HUD** is started along with it and shut down cleanly (first
  `SIGTERM` so Blish can save its profile; only then `SIGKILL`).
- **Hard-kill** a hanging GW2 if it won't quit.
- **Automatic restart after a crash**: Optionally, the tool restarts GW2 at
  most twice after a crash — first after 10 seconds, then after 30 seconds.
- **Window management**: set the title to the account name, place GW2
  on a specific monitor, fullscreen or windowed.
- **Find the login button by image comparison**: Calibration stores a small
  template of the login button. At startup, the tool finds this template in
  the GW2 window and falls back to the calibrated position if a match is
  uncertain. Detection can be disabled. Calibrate once more to create the
  template before using it.
- **Autostart and start minimized**: The tool can start automatically with
  Windows and open minimized.
- **Global hotkeys**: `Ctrl+Alt+1` to `Ctrl+Alt+9` start accounts 1–9 even
  when the tool is not in the foreground (global, can be disabled in the
  settings).
- **Command line and jump list**: `--start-konto` starts an account from the
  command line; jump list tasks on the taskbar add another quick-start route.

### Notifications

- **Desktop notifications** with sound (the sound can be turned off).
- **Discord** via webhook — for messages that should also be visible
  while you're playing.
- **World boss warnings** with advance notice.
- **Quiet hours**: a time window (it may span midnight) during which
  desktop, Discord and world boss notifications are paused.
- **Login and session messages come from the main process** — so they
  appear even when the window is closed and you're playing.
- **Crash notification**: if GW2 crashes during a session, you get a
  message instead of a silent exit.

### Embedded websites

14 tabs with GW2 sites, all inside the app — no switching to a
browser:

| Tab | Content |
|---|---|
| **GW2 Efficiency** | Achievements and collections |
| **Farming websites** | Gold/h, routes, community sites |
| **Trading post** | Prices, charts, watchlists |
| **Builds** | PvP, WvW and PvE builds |
| **Tools** | Calculators and overviews, WvW reward, trading post profit after taxes |
| **Guides** | Legendary collection, events, guides, official ArenaNet database |
| **Crafting** | Recipes, materials, profitability |
| **AddOns** | Blish HUD and ArcDPS |
| **Fashion** | Clothing, armour, dyes |
| **Homestead** | Floor plans and decoration templates |
| **Magic find** | Magic-find tracker |
| **Own websites** | your own pages in the "Own websites" tab |
| **Eventtimer** | Schedule for meta events |

On top of that:

- **Price alerts**: a price alert notifies you when an item on the
  trading post reaches a price. Each alert supports **multiple thresholds**;
  alerts can be muted and show up to **7 days of history as a sparkline**,
  switchable between **24 hours and 7 days**. A repeat alert requires a
  configurable distance from the threshold (1% by default). The item ID can
  be taken straight from the **item search**.
- **Web tabs**: every tab has its own **navigation bar**, reloads
  automatically after a **crash** and restores the **session** after a
  restart. You can **mute sound per tab** with the state remembered, and an
  **overview of open tabs** lets you activate, reload or close them.
- **Block tracking and advertising services**: Embedded web tabs block known
  tracker and ad domains; this protection can be disabled.
- **ArcDPS installation** directly from the app — only from the
  official HTTPS address, with confirmation, a backup of the old DLL
  and a SHA256 display.
- **Farming websites** can be configured: how many tabs stay open,
  whether a page is kept in the foreground, and when a page is
  reloaded on return.
- **Own websites**: create your own URLs, open them in a tab, pick
  them from the drop-down.
- **Command palette** (`Ctrl + K`): fuzzy search across all commands,
  plus the most recently used ones. It opens as its **own window** —
  that always stays on top and can be closed with the **Close button**
  or with `ESC`.

### Eventtimer

- The **schedule** is loaded in the background, not at startup — so
  starting stays fast.
- **Favourites** first, plus an **ICS export** for your calendar.
- **Advance warning per event** is configurable; the list can be filtered
  by **All**, **Favorites** and **Own**.
- **Event notifications**: Clicking an event or world boss notification opens
  the event tab.
- **Reorder favorites** by drag and drop or with the up/down buttons.
- **Reset times** (daily 00:00 UTC, weekly Monday 07:30 UTC) are
  included.
- **Own reminders** can be created.
- The watcher runs in the **main process** — so notifications arrive
  even when the window is closed and the tool is running in the tray.

### Data and security

- **Backup** of the config and accounts (ZIP, with a timestamp). Each
  ZIP contains a manifest with checksums; backups with profiles can be
  encrypted with a password. The backup also contains the `Local.dat` —
  with it anyone can take over the account, so **don't share it**.
- **Encrypted full export and import**: All data can be exported and
  imported with a password (AES-256-GCM, key via scrypt). Secrets protected
  by `safeStorage` are included.
- **Automatic and daily backup**: A backup is created automatically before
  every update and every restore; there is also a daily backup. An
  **integrity self-test** verifies the backup.
- **Automatic backup retention**: Limit the count, maximum age and total
  size. Age and total-size rules delete automatic backups only, never
  manually created ones.
- **Backup status and export**: The daily overview warns when the latest
  backup is old, missing or damaged, and the newest backup is checked at
  startup. The backup list can be exported.
- **Recycle bin**: deleted accounts land there and can be restored.
  When deleting permanently, you can delete the profile file too.
- **Config and accounts are merged when saving** — the playtime
  history is not lost in the process.
- **Export and import** of the settings.
- **Info & diagnostics**: system, memory and log information, the
  error log and a diagnostic report to send in. The report contains
  **no account data**. The **collect report (ZIP)** adds environment,
  settings, log and a **runtime profile** with startup timings, a process
  overview and recent renderer crashes. **Secrets are redacted in the log and
  diagnostic report.**
- **Update**: the check uses the GitHub releases. The portable version
  downloads the new EXE next to itself and swaps it on exit; the setup
  version runs the installer. Downloads are **resumable**, old update
  files are cleaned up, and progress appears on the taskbar. Optionally, new
  versions are **downloaded automatically in the background**; the **Install
  update** tray entry installs a downloaded update. You can also choose the
  **Stable/Beta update channel**, **skip a version** and **roll back to the
  previous EXE**.
- **Master password/PIN lock and vault**: The interface can be locked with a
  master password or PIN; after an inactivity timeout the tool locks
  automatically. The master password protects stored passwords, API keys and
  the Discord webhook in an **encrypted vault** (AES-256-GCM, key derived via
  scrypt). While locked, the tray shows **no account names**, account-related
  desktop and Discord notifications are suppressed, and account launches via
  hotkey, `--start-konto` or the tray have no effect. Unlock first to work
  with accounts and secrets. A full import does **not** import somebody
  else's lock.
- **License and third-party dialog**: A dedicated dialog in the app shows
  the license notices (see also [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)).

### Operation

- **The version is in the header** — below the title. That way you see
  at a glance which version is running. It matters when you have
  downloaded a new EXE: if you still see the old version, the old copy
  is still starting.
- **Keyboard shortcuts** for accounts 1–9, web tabs 1–10, search,
  reload, close dialog and font size (`Ctrl` + mouse wheel).
- **Tray menu**: show window, accounts, running accounts, eventtimer,
  stop all accounts, notifications on/off, open data folder, quit. The
  **tray tooltip** shows the running accounts; clicking a notification
  brings the window to the front.
- **Search field** in the settings.
- **Accessibility**: aria labels, `aria-live`, **focus traps** in dialogs,
  improved **contrast** and `prefers-reduced-motion`.
- **Dark mode** for the embedded websites (default).
- **Language**: German or English, including for the event names.

---

## Quick start

### Installation

1. Download `Guild.Wars.2.Tool.by.FreakItOut.1.3.1.exe`.
2. **Extract it somewhere** (e.g. `C:\Programs\GuildWars2Tool`).
3. Double-click the EXE.

The tool is **portable** — it needs no installation. It puts
everything next to itself: `config.json`, the profiles, the logs and
the backups. If you copy the folder to another computer, everything
comes along.

> **Alternative:** `Guild.Wars.2.Tool.by.FreakItOut.Setup.1.3.1.exe` installs
> the tool with an installer. That version can update itself.

### First steps

On first start the **setup wizard** opens:

1. **Language** — German or English.
2. **Path to GW2** — the full path to `Gw2-64.exe`. The wizard finds it
   on its own, but you can check the path.
3. **Blish HUD** — optional. Everything works just as well without
   Blish, so the field can stay empty.
4. **Calibrate the login position** — see
   [The setup wizard](#the-setup-wizard).
5. **Create a profile** — play GW2 once and quit it. On exit GW2
   releases the `Local.dat`, and the tool builds the profile from it.
   Only then does GW2 start with your account in future, without you
   having to enter anything each time.

After that you can create and start accounts.

---

## The tabs in detail

### Accounts

The main view. All accounts live here, sorted by name, last played or
custom order. Each card shows the name, the character and the status.

- **Start account** — the button starts GW2 with that account.
- **Edit account** — name, e-mail, character, notes, tags, login
  provider, API key, password, extra arguments and login delay.
- **Switch to this account** — ends the running instance and starts
  the other account.
- **Stop and restart account**.
- **Delete account** — goes to the recycle bin and is recoverable.
- **Profile info** — how large the profile file is.

### The web tabs

Along the top of the card bar. Every tab is its own process — more
tabs mean faster switching, but also more memory. In the settings
under **Data & storage** you set how many tabs stay open and whether
pages are kept in the foreground.

Popups and foreign pages are not opened. A link that wants to open a
new window is intercepted.

### Eventtimer

The schedule for meta events. A **watcher** in the main process
notifies you when a world boss appears — even when the window is
closed. Favourites are at the top, the **ICS export** puts all
appointments into your calendar.

### Own websites

Create, name and open your own URLs in a tab. They also appear in the
tab's drop-down so you can switch quickly.

---

## Accounts

### Creating an account

**+ New account** at the top right. Only the display name is
required; everything else can be added later.

| Field | Meaning |
|---|---|
| **Display name** | How the account is listed and how the GW2 window is titled. |
| **Character** | Optional — just a note for yourself. |
| **E-mail** | Optional — the GW2 login name. |
| **Tags** | Comma-separated, e.g. `PvP, WvW, farm`. You can filter by them. |
| **Login provider** | Optional — must match the stored account, otherwise the login fails. |
| **GW2 API key** | Optional, for websites that need a key. Stored encrypted. |
| **Password** | Optional. Stored with Windows encryption. |
| **Extra arguments** | Only for this account, e.g. `-autologin`. |
| **Login delay** | Only for this account, in milliseconds (at least 5000). |

### Profiles and Local.dat

GW2 looks for the `Local.dat` in exactly two places — **not** next to
the EXE. That's why the tool works with two directories:

- **Profile archive** — `Local - <Name>.dat` per account, next to the
  EXE.
- **active Local.dat** — where GW2 actually reads it.

On start the profile is copied into the active file, on exit it's
copied back. That way you can switch GW2 accounts without logging in
again every time.

> Important: The first time you have to **play GW2 once and quit it**.
> Only then does GW2 release the `Local.dat`.

### Passwords and encryption

Passwords are encrypted with `safeStorage` — Windows encryption, tied
to your Windows account.

That means: **Nobody can read them who doesn't have your Windows
account.** But they're only as well protected as that account.

If the settings say that no encryption is available on the system,
passwords can neither be stored nor used at start. Then use the
`Local.dat` login.

---

## Notifications

### Desktop notifications

| Notification | When |
|---|---|
| Login completed | GW2 has logged in. |
| Login failed | The login click didn't work. |
| GW2 has crashed | The session ended with an error. |
| Session ended | `{name} is finished.` |
| World boss appears | The boss is there. |
| World boss starts soon | The advance warning. |

The sound follows the setting and applies to all messages from the main
process.

> Important: The login and session messages come from the **main
> process**, not from the window. So you get them even when the tool is
> running in the tray and you're playing.

### Discord

Enter a **Discord webhook address** in the settings. Only webhook
addresses are accepted.

### Quiet hours

A time window during which desktop, Discord and world boss
notifications are paused. It may span midnight.

---

## The setup wizard

You can start the wizard again at any time — for example when the game
is somewhere else (**Settings → General → Setup wizard**).

### Step 4: Calibrate the login position

GW2 reports **no UI elements whatsoever** to its operating system. The
login button simply isn't "clickable". During calibration, the tool stores a
small template of the button and uses image comparison to find it in the GW2
window at startup. If a match is uncertain, it clicks the additional fixed
screen position you calibrated.

**Here's how to do it:**

1. **Start GW2 manually** and wait until the login screen is up. That
   can take 20–40 seconds.
2. Click **"Calibrate"** in the tool.
3. **"Bring GW2 to the foreground"** — so the GW2 window is on top.
4. **Click the screen**, exactly where the login button is.
5. Done. The position is saved and survives changes to the window size
   or the screen resolution.

The template for image comparison is only created during this calibration.
Calibrate once more if you want to use automatic detection. You can disable
it in the settings at any time.

Afterwards you log in completely normally.

### Step 5: Create a profile

1. **Play GW2 once** and quit it.
2. On exit GW2 releases the `Local.dat`.
3. The tool builds the profile from it.

Only then does GW2 start with your account in future, without you
having to enter anything each time.

---

## Settings

Via the gear icon at the top right.

### Window

- **Set window title to the account name** — the title then contains
  the account name, so you can tell several instances apart.
- **Placement type** — *off*, *fullscreen* or *windowed*.
- **Monitor** — which monitor GW2 appears on.
- **Bring to foreground** — helpful when calibrating.
- **Popup mode** — how popups and foreign pages are handled.

### Notifications

- Desktop notifications on/off.
- Sound on/off.
- **Quiet hours** with a time window.
- **World boss warning** with advance notice.

### Discord & messages

- Discord webhook address.
- Quiet hours for Discord.

### Data & storage

- **API key** (global) — for websites that need a key.
- **Launch arguments** globally, plus **presets** to name and reload.
- **Login delay** globally (at least 5 seconds).
- **Blish delay** — the wait time before Blish HUD starts.
- **Login auto-detection** — finds the login button by image comparison, with
  the calibrated position as fallback.
- **Block tracking and advertising services** — can be disabled for embedded
  web tabs.
- **Tab behaviour** — how many web tabs stay open, whether pages are
  kept in the foreground, whether a page is reloaded on return.
- **Usage heatmap** — how many days it should show.

### Backup, recycle bin & log

- **Create backup** and **list backups**.
- **Restore backup**.
- **Automatic backup** before update and restore, **daily backup** and
  **integrity self-test**.
- **Retention** for automatic backups by count, age and total size; the age
  and total-size rules do not apply to manual backups.
- **Export the backup list**. The daily overview shows the latest backup
  status, and the tool checks the newest backup at startup.
- **Empty recycle bin**.
- Open the **log** — all the tool's messages land there. The file is
  deleted automatically after 30 days.
- View and clear the **error log** (renderer errors).

### Export

- Export and re-import the settings as JSON.
- Export and import accounts as JSON.

> For the settings, **accounts and API keys are not exported**. For
> accounts, passwords and API keys are not included.

### Info & diagnostics

- System information, memory sizes, paths.
- The most recent errors.
- A **diagnostic report** to send in — with versions, paths, memory
  sizes and the latest errors. **It contains no account data.**
- A **collect report (ZIP)**: the same report plus environment,
  settings without accounts or secrets, log, backup list and a **runtime
  profile** (startup timings, processes, recent renderer crashes).

### Updates

The check reads the GitHub releases. The **portable** version downloads
the new EXE next to itself and swaps it on exit. The **setup** version
runs the downloaded installer. Both verify the SHA256 checksum before
installing.

Downloads are resumable and show progress on the taskbar; old update
files are cleaned up. Optionally, the tool downloads a new version in the
background. Once it is ready, the tray shows **Install update**. Under
**Updates** you can choose the **Stable/Beta** channel, skip a version or
roll back to the previous EXE. The tool creates an automatic backup before
an update.

---

## Keyboard shortcuts

These shortcuts work throughout the app.

| Shortcut | Action |
|---|---|
| `Ctrl+Alt+1` to `Ctrl+Alt+9` | Start account 1–9 (global, can be disabled in the settings) |
| `Ctrl+K` | Command palette |
| `Ctrl+1` to `Ctrl+9` | Start account 1–9 |
| `Alt+1` to `Alt+9`, `Alt+0` | Switch to web tab 1–10 |
| `Ctrl+S` | Save settings |
| `Ctrl+F` | Search in the event list |
| `F5` | Refresh the event timer |
| `Ctrl+R` | Reload the active web tab |
| `Ctrl+W` | Close the open dialog |
| `ESC` | Clear the search field, then close the open window |

> **Important:** When the cursor is in a search field, `ESC` **clears the
> text first**. The dialog stays open — only the second `ESC` closes
> it. The normal input fields (name, e-mail, notes, password) are
> **not** cleared; there `ESC` asks whether the changes should be
> discarded.
>
> The **command palette** is its own window. It always stays on top and
> can be closed with the **Close button** or with `ESC`.
| `Ctrl + mouse wheel` | Change the font size |

> **Important:** `Ctrl + 1`–`9` only start an account when the cursor
> is **not** in an input field and **no dialog is open**. Otherwise a
> slip would start GW2 — that takes 90 seconds until login and swaps
> the `Local.dat` in the process.
>
> `Ctrl + F` only works in the eventtimer tab. In the other tabs the
> page itself remains responsible for its own search.
>
> The order of the accounts is the **displayed** one (after sorting),
> not the one in the config. Otherwise `Ctrl + 2` would be a different
> account after sorting.
>
> The shortcuts `Ctrl+Alt+1`–`9` work **globally**, also when another
> window has focus, and can be disabled in the settings. `--start-konto`
> also starts an account from the command line.
>
> **When the lock is active:** Hotkeys, `--start-konto` and tray entries do
> not launch an account while the tool is locked. Unlock it first; account
> names are hidden in the tray during that time.

---

## Data folder

Everything is **next to the EXE**. The portable folder is therefore
completely self-contained.

| File / folder | Content |
|---|---|
| `config.json` | Settings, accounts, playtime history |
| `config.json.bak` | Automatic backup of the config (fallback) |
| `Local - <Name>.dat` | The account profiles |
| `sicherung/` | The ZIP backups |
| `automationsprotokoll-YYYY-MM-DD.txt` | The log (30 days) |
| `rendererfehler.log` | The renderer errors |
| `eventplan.json` | The event schedule |
| `theme.json` | Accent colour and background |
| `downloads/` | Downloaded files |

The **%APPDATA% folder** is not used — nothing is stored there. That
means: if you copy the folder to a new computer, everything comes
along, including theme, language and the completed checkboxes.

You find the data folder via the tray menu (**Open data folder**) or in
the settings under **Info & diagnostics**.

---

## Backup and restore

### Automatic

Every change to the config creates `config.json.bak`. If the config
itself is unreadable, it gets moved aside and the accounts show up as
empty — you can then check the file by hand.

In addition, the tool creates an automatic backup before every update and
every restore and keeps a **daily backup**. An **integrity self-test**
verifies the backup. The newest backup is checked at startup, and the daily
overview warns if it is old, missing or damaged.

Automatic backups can be retained by count, age and total size. The age and
total-size rules delete **automatic backups only**, not manually created
ones. The backup list can be exported.

### Manual

**Settings → Backup, recycle bin & log → Create backup.** The result
is a ZIP file in the `sicherung/` folder, with a timestamp in the name.
Each ZIP contains a `manifest.json` with size and SHA256 per file; the
restore verifies it first. Backups with profiles can be encrypted with
AES-256-GCM; the password is not stored anywhere. You can also choose a
different backup folder (e.g. OneDrive) and restore a single profile
without touching accounts or settings. The **encrypted full export**
saves all data (including secrets protected by `safeStorage`) with a
password (AES-256-GCM, key via scrypt) and can be read back through the
import. It does **not** import somebody else's master password or lock.

> **Important:** The backup also contains the `Local.dat` of the
> accounts. With it, anyone can take over the account. **Don't share
> it.**

### Restoring

**Restore backup** — the config and the accounts are reset to the
state of the backup. The playtime history is not lost in the process.
Restoring is only allowed while GW2 is closed; a running session would
overwrite the profile on exit.

### Recycle bin

Deleted accounts land in the recycle bin and can be restored. When
deleting permanently, the tool asks whether the profile file should be
deleted too.

---

## Troubleshooting

### The tool doesn't start GW2

1. Is GW2 already running? A second start is refused.
2. Is the **path to GW2** correct? It must point to the `Gw2-64.exe`,
   with the full path.
3. Is the **login delay** too short? It must be at least 5000 ms.
4. Is there a **profile**? If not: play GW2 once and quit it.

### The login doesn't work

The tool clicks the login button at a **calibrated position**. If GW2
opens its window somewhere else, the position no longer matches.

→ Settings → Setup wizard → Step 4 → calibrate again.

### "A password is stored – encrypted with your Windows account"

That's the normal case when Windows encryption works. The password is
**not** in plain text on disk — but anyone with access to your Windows
account can decrypt it.

If it says "**No encryption is available on this system**", that's tied
to the Windows login (e.g. a network drive folder). Then the
`Local.dat` login is the only option.

### The window is gone

With the tray, the tool keeps running in the background. **Tray icon →
Show window.** Or: just start the tool again — it brings the existing
window to the front.

### Where do I find the log?

- **Daily log** — `automationsprotokoll-YYYY-MM-DD.txt` in the data
  folder. Deleted automatically after 30 days.
- **Error log** — `rendererfehler.log` in the same folder.

You can view both directly in the settings.

### Something went wrong — how do I report it?

1. **Info & diagnostics → Diagnostic report** — generate it.
2. Send the file along. It contains versions, paths, memory sizes and
   the latest errors, but **no account data**.

---

## FAQ

### Can I copy the tool to another computer?

Yes. The whole folder is portable. Copy the complete folder and the
config, profiles and settings come along. The encrypted passwords are
tied to the **Windows account** — on another computer they can't be
decrypted. Then re-enter the password.

### Does the tool start several GW2 instances at once?

No — deliberately not. GW2 reads the `Local.dat` from a fixed folder; two
instances would overwrite each other's profile. The tool therefore starts
**one account at a time**. For another account use **Switch account**: the
running instance is closed, the profile is saved, and the other account is
started. That usually takes only a few seconds.

Steam adds another limit: Steam only starts a game once. A second start
through Steam is therefore refused with a hint.

### Does the tool update itself?

Both variants can optionally **download a new version automatically in the
background**. You start installation through **Install update** in the tray
or the update settings. The portable EXE is replaced on exit; the setup
version starts the installer. Without automatic download enabled, you still
download updates manually from the release page.

### Where does the data go?

Nowhere. There is no telemetry and no server. Everything stays local
on your computer.

### Can I use GW2 without Blish HUD?

Yes. Blish is completely optional.

### Why is my window brought to the foreground after the start?

Because otherwise GW2 would start in the background and you'd think
nothing happened. You can change this in the tray menu.

---

## For developers

The code is split into modules — see
[`docs/aufteilung.md`](docs/aufteilung.md).

```bash
npm install
npm start           # Start from source
npm run check       # Types, languages, lint, structure, tests, UI
npm test            # Unit tests
npm run test:coverage # Unit tests with minimum coverage (lines 55, branches 65, functions 55)
npm run test:ui     # Interface tests
npm run lint        # own linter
npm run test:built  # start the built EXE for 15 s and check for errors
npm run audit       # npm audit (high/critical)
npm run build:ci    # build the unpacked package (no release)
npm run check:paket # inspect app.asar
npm run build       # full build to dist/
node tools/baue.js  # produce the build
```

`npm run test:built` starts the built EXE (without an argument the newest
one from `release/` or `dist/win-unpacked/`, or with a path:
`npm run test:built -- "<path to exe>"`), lets it run for 15 seconds and
then terminates the whole process tree. An early exit, a spawn error or an
error line in the log leads to a non-zero exit code; the run is time-bound
and does not hang.

### CI and quality checks

- **Prüfen** (`.github/workflows/check.yml`): type check, language files,
  lint, unit tests, test coverage and UI tests; in the build job the
  package is built, checked with `check:paket` and then the built EXE from
  `dist/win-unpacked/` is started as a smoke test via `npm run test:built`
  for 15 seconds (`ELECTRON_DISABLE_SECURITY_WARNINGS=1`, with a timeout
  and clean process-tree termination).
- **E2E and screenshot comparison**: `tools/e2e-built.js` checks startup,
  lock/vault, backup/self-test, settings, web navigation and screenshot
  generation in the packaged build. `tools/vergleiche-screenshots.js` then
  creates new screenshots in a temp folder and compares colour differences
  and changed pixel ratios with the references.
- **Dependabot** (`.github/dependabot.yml`): updates npm packages and
  GitHub Actions weekly on Mondays, grouped by `electron`,
  `electron-builder`, `typescript` and `actions`, commit prefix
  `chore(deps)`.
- **Audit** (`.github/workflows/audit.yml`): runs weekly and on
  `workflow_dispatch` on Ubuntu with Node 22, runs
  `npm audit --audit-level=high --package-lock-only` and writes the result
  to the step summary. No auto-fix, no push.
- **Third-party notices**: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
  is included in the package via `build.files`.

### Release artifact provenance

After building, the release workflow creates GitHub build-provenance
attestations for `dist/*.exe`, `dist/*.zip` and `dist/*.blockmap`. You can
verify that an artifact came from this repository's release workflow:

```bash
gh attestation verify "<file>" --repo FreakItOut/Guild-Wars-2-Tool-by-FreakItOut
```

This requires an authenticated, current GitHub CLI. Attestation does not
replace checking `SHA256SUMS.txt` or a code signature; it proves the build
artifact's provenance.

### After the build

`node tools/baue.js` creates the EXE files **and updates the installed
version** in the folder of the already installed copy (see
`tools/aktualisiere-installiert.js`).

That matters: the installed version keeps running after a build.
Without the update you test the old copy and wonder why a new
function is missing. That has happened more than once.

The **user data** (config.json, profiles, logs) is **not** touched
while doing so.

If the program is still running, the update is skipped — then close
the window first.

### Structure

| Folder / file | Content |
|---|---|
| `electron/` | The main process |
| `electron/main/` | Notifications, log, window |
| `electron/ipc/` | The 85 IPC handlers |
| `electron/config/` | Reading, writing and migrating the config |
| `electron/launch/` | Starting and stopping GW2 |
| `js/` | The renderer |
| `js/core/` | State, log, modals |
| `js/settings/` | The settings dialog |
| `js/gemeinsam.js` | Shared helpers for renderer and main process |
| `lang/` | `de.json` and `en.json` |
| `tools/` | Checks, splits, the build |
| `tools/manuell/` | The manual tests (with eyes fine) |
| `docs/` | More |

### The manual tests

Some things can't be checked automatically — the looks, the timing, the
feel of operating it. That's what `tools/manuell/` is for:

```bash
npm run test:manuell
```

### Signing

The build is **not signed**. A certificate comes in via the
environment:

- `CSC_LINK` — the path to the `.pfx` file
- `CSC_KEY_PASSWORD` — its password

```bash
npm run build:sign
```

Without those two variables electron-builder produces an **unsigned**
EXE. Windows then asks for confirmation on first start (SmartScreen).
The key does **not** belong in the repository.

---

## Imprint

Guild Wars 2 Tool by FreakItOut is a utility for Guild Wars 2.
Guild Wars 2 is a product of ArenaNet / NCsoft. This tool is in no
way affiliated with either of them.

---

## License

This project is released under the **MIT license**. The full text is
in [LICENSE](LICENSE). Notices for included third-party components are in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

---

*Version 1.3.1*
