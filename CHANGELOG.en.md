# Changelog

> Older releases before 1.2.0 are summarized briefly. The detailed
> German changelog is in [CHANGELOG.md](CHANGELOG.md).

## 1.4.0 – 2026-12-22

### Login
- **Test detection**: In the settings, the image comparison detection can be
  checked while GW2 is running at the login screen. The result shows the match
  score and threshold and a preview with the found button marked; if there is
  no confident match, the tool states that the calibrated position is used.
- **Multiple login templates**: A separate template is stored per
  monitor/DPI value and for windowed and fullscreen mode (at most 8, the
  oldest is replaced). If detection is uncertain, the calibrated position
  remains the fallback. Recalibrating creates or updates the matching
  template.

### GW2 patch detection
- **Detect new game updates**: The tool detects from the GW2 EXE (modification
  time and optionally file version) when GW2 has been updated. It creates a
  one-time automatic backup including profiles and checks locally detected
  add-ons for a hint.
- **Notice**: A desktop notification and a dismissible banner in the main
  window point to the update; the banner links to the patch notes
  ([Game updates](https://wiki.guildwars2.com/wiki/Game_updates)).

### Diagnostic assistant & report a problem
- **Diagnostic assistant**: A quick check list for configuration, GW2 path,
  Blish HUD, API key present, lock, backup folder (including cloud notice),
  latest backup, login template, update state, free disk space and log
  writability – each with status (OK, notice, error), value and a matching
  action.
- **Report a problem**: Opens a pre-filled, redacted GitHub issue (without
  user paths or secrets) with the assistant summary and a note to attach the
  diagnostics ZIP.

### API dashboard
- **Overview in the sidebar**: The tool checks API permissions and reports
  missing scopes, shows the character list, a daily reset countdown
  (00:00 UTC), the vault status (daily/weekly automatically) as well as gold
  and gems.

### Add-on updater
- **Update ArcDPS and Blish HUD**: Updates come from official sources and are
  checked by checksum before replacement. The existing file is backed up as
  `.bak`; on failure the tool rolls back automatically. If an installer or
  restart is required, the tool shows a matching notice.

### Backups
- **Automatic backups encrypted by default**: Automatic backups are stored
  encrypted and bound to the Windows account (`.zip.wenc`, AES-256-GCM with
  `safeStorage`). The option `backupEncryptAuto` can be disabled; manual
  password-protected backups (`.zip.enc`) remain unchanged.
- **Cloud notice and clear errors**: If the backup folder is inside a cloud
  folder (OneDrive, Dropbox, …), a notice appears; locked files are reported
  in plain language.
- **Tray “Backup now”**: A backup can be started directly from the tray.
- **Restore preview**: Before restoring, the tool shows files, affected
  accounts and changed config keys.

### Web tabs
- **Zoom per site**: Zoom is remembered per site (`gw2-zoom-sites`).
- **Tracker exceptions**: An allowlist (`trackerAllowlist`) excludes host
  names from tracker blocking.
- **Memory budget**: With `webMemoryBudgetMb`, inactive tabs are unloaded
  automatically by LRU when the budget is exceeded.
- **Crashed tabs**: Crashed tabs can be restored from the tab overview.

### Usability & accessibility
- **UI scaling 90–130 %** and a **high-contrast palette** in the settings.
- **Shortcut editor**: In-app shortcuts (`keybindings`) can be customised,
  reset and checked for conflicts; `Ctrl+Alt+1…9` remain fixed.
- **Tour**: On first start a tour guides through the interface (`tourDone`);
  it can be started again from the settings.

### Daily automation
- **Automatic login at a fixed local time**: Optionally the tool starts an
  account daily at the configured time (`autoLoginEnabled`, `autoLoginTime`,
  `autoLoginAccountId`) – only while the app is running and unlocked, and at
  most once per day. The settings show the next run.

### Checks & release
- **Release self-test** `tools/verify-release.js`: after publishing, the
  release workflow checks asset names, SHA256SUMS (against GitHub digest and
  local hashes), attestations and the update logic.
- **CI artifacts**: On failure, the build job uploads E2E and screenshot
  artifacts.
- **Windows matrix**: New `check-2022` job runs on Windows Server 2022;
  branch protection requires `check`, `build` and `check-2022`.
- **Electron 45.8.2**, **890 unit tests**, **38 interface tests**, E2E test and
  screenshot comparison of the built EXE.

## 1.3.1 – 2026-12-21

### Login
- **Login by image comparison**: Calibration stores a small template of the
  login button. At startup, the tool uses this template to find the button in
  the GW2 window; if a match is uncertain, it falls back to the calibrated
  position. Automatic detection can be disabled in the settings. To use it,
  calibrate once more so the template is created.

### Web tabs
- **Block tracking and advertising services**: Embedded web tabs block known
  tracker and ad domains; this protection can be disabled.
- **Mute sound per tab**: The mute state is remembered.
- **Overview of open web tabs**: Activate, reload or close tabs from one place.

### Checks & CI
- **E2E test of the packaged EXE**: Startup and version display, lock/vault,
  backup and self-test, settings, web navigation and screenshot generation are
  checked in the packaged build.
- **Automatic screenshot comparison in the CI build job** detects layout and
  visual regressions through colour differences and changed pixel ratios.

## 1.3.0 – 2026-12-21

### Startup & system
- **Autostart**: The tool can start automatically with Windows and open
  minimized.
- **Global hotkeys**: `Ctrl+Alt+1` to `Ctrl+Alt+9` start accounts 1–9 even
  when the tool is not in the foreground. The shortcuts can be disabled in
  the settings.
- **Command line and jump list**: `--start-konto` starts an account from the
  command line; jump list tasks on the taskbar add another quick-start route.
- **Tray tooltip** shows the running accounts.
- **Notifications**: Clicking a notification brings the window to the front.
- **Automatic restart after a GW2 crash**: optionally up to two attempts with
  10 and 30 seconds of backoff.

### Updates
- **Resumable download**: An interrupted update download can be resumed
  instead of starting over.
- **Cleanup**: Old update files are removed automatically.
- **Update channel**: Switch between **Stable** and **Beta**.
- **Skip version** and **rollback** to the previous EXE.
- **Taskbar progress** shows update progress.
- **Automatic update download**: New versions can optionally be downloaded in
  the background; the **Install update** tray entry installs a downloaded
  update.

### Backup
- **Encrypted full export and import**: All data can be exported and
  imported with a password (AES-256-GCM, key derived via scrypt). Secrets are
  included via `safeStorage`.
- **Automatic backup** before every update and before every restore.
- **Daily backup** in addition to the existing backups.
- **Integrity self-test** verifies that a backup is intact.
- **Retention by age and total size**: The extended cleanup rule applies only
  to automatic backups; manual backups remain untouched.
- **Backup status in the daily overview** warns when the latest backup is old,
  missing or damaged. The newest backup is checked at startup.
- **Backup list export** for overview and diagnostics.

### Interface
- **Web tabs**: own navigation bar, automatic reload after a crash and
  session restore.
- **Event timer**: configurable advance warning per event; filters for
  **All**, **Favorites** and **Own**. Clicking an event or world boss
  notification opens the event tab. Favorites can be reordered by drag and
  drop or with up/down buttons.
- **Price alerts**: multiple thresholds per alert, mute and a history
  sparkline with up to seven days of history and a **24 h / 7 days** range
  switch. A repeat alert requires a configurable distance from the threshold
  (1% by default).
- **Accessibility**: focus traps in dialogs, additional `aria` attributes,
  improved contrast and respect for `prefers-reduced-motion`.
- **License and third-party dialog** inside the app.

### Security
- **Master password/PIN lock** for the interface, with automatic locking
  after an inactivity timeout.
- **Encrypted vault**: The master password additionally protects stored
  passwords, API keys and the Discord webhook with AES-256-GCM and scrypt.
  While locked, the tray shows no account names, account-related desktop and
  Discord notifications are suppressed, and launches via hotkey, command line
  or tray have no effect until the tool is unlocked. A full import does not
  import somebody else's lock.
- **Secret redaction** in the log and diagnostic report.

### Diagnostics
- **Runtime profile in the diagnostics ZIP**: Startup timings, process
  overview and recent renderer crashes are added to the collect report.

### Publication, CI & checks
- **Release artifact provenance** through GitHub artifact attestation.
- **GitHub Pages landing page** and community files with issue forms,
  `SECURITY.md` and `CONTRIBUTING.md`; branch protection for `main`.
- **Dependabot** keeps npm dependencies and GitHub Actions up to date weekly.
- **electron-builder 26.18.1** and a `tar` override; npm audit reports
  **0 high/critical vulnerabilities**.
- **Weekly npm audit workflow** reports vulnerabilities without changing
  anything or pushing automatically.
- **Smoke test of the built EXE** in CI.
- `npm run test:coverage` checks raised minimum coverage values.
- **783 unit tests and 38 interface tests** check the release state.
- `THIRD_PARTY_NOTICES.md` is included in the package.

## 1.2.0 – 2026-12-05

### Publication
- Published under the name **Guild Wars 2 Tool by FreakItOut**.

### Backup
- Every ZIP contains a **manifest** with size and SHA256 per file. On
  restore it is verified first — only then is anything written. A damaged
  `Local.dat` can no longer overwrite an account.
- Backups can be **encrypted with a password** (AES-256-GCM, key via
  scrypt). The password is not stored anywhere.
- How many automatic backups are kept is now in the config
  (`backupAutoKeep`, 1–30).
- **Custom backup folder** (e.g. OneDrive) and restoring a **single
  profile** without touching accounts or settings.
- **Backing up and restoring are locked while GW2 is running** — otherwise
  the file could be read mid-write or a restore could be overwritten on
  exit.
- Large backups are written and verified **as a stream** (no UI freeze, no
  300 MB memory requirement).
- Two backups in the same millisecond no longer overwrite each other.
- Hash and ZIP content come from **one read**; a `config.json` changed at
  the same time no longer invalidates the backup.
- **Restore from file** (USB stick, another folder).
- Export/import a **single profile** in the account dialog.
- Encrypted backups are named `.zip.enc`; the password is asked for twice.
- Aborted backup runs no longer leave temp files behind.

### Updates
- **Update checking works again.** It ran through `electron-updater` — and
  the library was in `devDependencies`. In the packaged app it was missing,
  so every call failed silently. It now reads the GitHub releases API
  directly; the app remains without `node_modules`.
- The **portable EXE swaps itself on exit**: place the new file next to it,
  wait, copy, restart.
- The checksum is verified (`digest` from the API or `SHA256SUMS.txt`). If
  it does not match, the file is deleted.
- A **downloaded update survives a restart** and can be installed
  afterwards.
- A new version shows a **Windows notification** and a **tray entry**.
- The release script takes only the changelog section of the current
  version and verifies that all artifacts match the version number.
- The tag is created and pushed before the release; the working tree must
  be clean.
- The update download shows **progress**, can be **cancelled** and checks
  free disk space beforehand.
- A failed portable swap is logged to `gw2-tool-update.log` instead of an
  invisible `pause`.

### Interface
- **New look**: graphite surfaces, steel grey and the falcon red from the
  logo as the only accent colour. Bahnschrift for headings, more compact
  cards with a status edge, calmer button hierarchy (only the primary
  action is filled red), single-row tab bar, subtle hex pattern in the
  header and a tidy light mode.
- **Tab bar with arrows and mouse wheel**: tabs further back are now
  reachable.
- **Tidied account cards**: start/stop/switch stay visible, everything else
  lives in the "…" menu.
- **Empty state with action**: without accounts there is a designed panel
  with a direct "+ Account" button.
- **Inline SVG icons** instead of emojis in the header.
- **Theme presets** (falcon red, deep red, ember red) and migration of the
  old default colours to the new palette.
- **Light mode without flashing**: the mode is set from `localStorage`
  before the first paint; `color-scheme` matches native controls.
- **Responsive**: event rows stack below 900/600 px, settings become a
  single column below 760 px; a dedicated layout test checks this.
- **Small font sizes** raised (badges, meta lines).
- **Daily overview** in the sidebar: vault, gold and status of all accounts
  at a glance — with a check mark for "vault done".
- **Event timer as a small always-visible window** (`Always on top` in the
  event tab); events under 5 minutes are highlighted in colour, the
  countdown keeps running.
- **Session limit per account**: after X minutes GW2 is closed gracefully
  and the profile saved.
- **Profile export/import** in the account dialog.
- The mini timer no longer disappears with the main window into the tray.
- **Ctrl+K** opens the command palette from a web tab too.
- Dates and times follow the **interface language**, not the Windows
  language.
- **Delete all data** in "Info & diagnostics" removes config, accounts,
  profiles, backups and caches after two confirmations.
- A price alert can be **removed individually**, even when an alert in both
  directions exists for the same item.
- Backups with the same name from two folders are now distinguishable (the
  full path is the value; the folder name is shown in the display).
- Manifest files of encrypted backups are deleted with retention; orphaned
  sidecars are cleaned up at startup.
- The collect report opens the folder again (the path is in Documents and
  was excluded by the allowlist).
- The command palette is now also in English (title, search, close button,
  footer, empty text).

### Diagnostics
- New **collect report (ZIP)**: report, environment, settings without
  accounts and secrets, log and backup list in one file for an issue. The
  folder opens after writing.

### Login
- After a **GW2 update** or **two failed clicks** the login position is
  considered outdated. The hint is shown directly at the calibration; a
  successful start resets it.

### Checks
- `check-i18n` reads all subfolders. Previously `js/core`,
  `js/settings`, `electron/ipc`, `electron/main`, `electron/launch` and
  `electron/config` were missing — 317 false warnings were the result.
- Test files are named after their topic (`test-sicherheit-downloads.js`
  instead of `test-runde18.js`); one-off restructuring scripts are in
  `tools/archiv/`.
- CI checks **test coverage** and builds the package. A new `check:paket`
  looks into `app.asar` — the missing `electron-updater` would have been
  caught immediately.
- `npm run publish:github` collects all artifacts and uploads them.
- New tests: streaming ZIP, encrypted backup with a single profile, event
  timer mini window, layout at 1280/900/600 px.
- `check:js` now also runs in `npm run check`.
- A tag release workflow builds and publishes via GitHub Actions.

### API
- Responses are cached via **ETag**; on 429 and 5xx the request is retried
  once after a short pause.

## 1.1.2 – 2026-11-17 (summary)

- **Steam**: detect offline mode and Steam Cloud, report the actual cause
  when Steam refuses a second instance.
- **Backup**: new "Without profiles" button for a settings-only backup.
- **Notifications**: Discord webhook respects rate limits (HTTP 429,
  `retry_after`) and retries once.
- **AddOns**: remember the ArcDPS DLL checksum and log when it changes.
- **Convenience**: hint to recalibrate the login position after a GW2
  update; command palette action "Unload all tabs"; clearer password field
  label.

## 1.1.1 – 2026-11-17 (summary)

- **Steam launch**: start GW2 through Steam (`-applaunch`) to fix error
  9999; start and wait for Steam, determine the GW2 PID by before/after
  comparison, quote command-line arguments, make the Steam app ID
  configurable (default `1284210`).
- **Blish HUD**: start elevated when GW2 runs as administrator and show the
  admin status on the account card.
- **Setup wizard**: detect the login provider from the GW2 path.
- **Session end**: save the profile for Steam accounts too, leave Blish HUD
  running while GW2 is running, poll only process liveness instead of
  calling `tasklist` every 5 seconds.
- **Cleanup**: Steam and Blish start in their own tested modules, cache the
  admin check per process, stop the Steam session watcher on stop, validate
  the Steam app ID as digits, warn when Steam is selected but missing, and
  use shared date helpers in tests.

## 1.1.0 – 2026-10-23 (summary)

- **Security and reliability**: restrict main window navigation to the app,
  allowlist webview permissions, restrict `path:open` and `path:show` to
  allowed folders, register downloads per session and warn on suspicious
  file types, add global error handling and reload crashed webviews once,
  merge config and accounts on save so playtime history is preserved.
- **New features**: per-account API keys (encrypted), item search, ArcDPS
  installation from the official HTTPS address with confirmation and old
  DLL backup, command palette, trading post fee calculator, launch
  argument presets, account tags, quiet hours, event favourites and ICS
  export, "Info & diagnostics".
- **Interface**: search field in settings, aria labels, `aria-live`,
  `prefers-reduced-motion`, dark mode for web pages by default, own
  websites only in the "Own websites" tab.
- **Build and tests**: output to `dist/`, publication to `release/` with
  SHA256 checksums and changelog; portable EXE, ZIP and NSIS installer;
  Electron fuses (no `runAsNode`, no `NODE_OPTIONS`, only `app.asar`);
  custom linter, contract tests and coverage script; GitHub Actions
  workflow.
- **Removed**: the built-in self-update feature; updates are deliberately
  done manually with the new EXE.
