(() => {
  'use strict';

  const english = {
    skip: 'Skip to content',
    'nav.features': 'Features',
    'nav.security': 'Security',
    'alt.logo': 'Falcon logo of the Guild Wars 2 Tool',
    'hero.lead': 'All your accounts, game launches and essential GW2 tools in one local Windows app.',
    'hero.download': 'Download the latest version',
    'hero.source': 'View source on GitHub',
    'release.latest': 'Latest release:',
    'hero.factLocal': 'Data stays local',
    'hero.factTelemetry': 'No telemetry',
    'hero.factLicense': 'MIT license',
    'facts.label': 'Key facts',
    'alt.main': 'Main window with account list in the dark graphite design',
    'hero.caption': 'One window. All accounts. Straight into Guild Wars 2.',
    'features.title': 'Less admin. More play.',
    'features.intro': 'The tool handles recurring account tasks and brings together the sites you need while playing.',
    'feature.accounts.title': 'Multi-account & auto-login',
    'feature.accounts.text': 'Manage, switch and launch accounts with separate profiles at the click of a button. Credentials are protected by Windows safeStorage.',
    'feature.blish.text': 'Optionally start Blish HUD with the game and let the tool close it cleanly on exit.',
    'feature.web.title': 'Web tabs',
    'feature.web.text': 'Open builds, the trading post, guides and your own sites in the app, block trackers and mute sound per tab, with an overview of open tabs.',
    'feature.events.text': 'Keep track of meta events and world bosses, mark favourites, receive reminders and export times to your calendar.',
    'feature.prices.title': 'Price alerts',
    'feature.prices.text': 'Set multiple price thresholds per item, review its history and get notified when the trading post reaches your target.',
    'feature.backups.title': 'Backups',
    'feature.backups.text': 'ZIP backups with checksum manifests, optional password encryption and automatic backups before updates and restores.',
    'next.label': 'Current in 1.3.x',
    'next.title': 'More protection. Less maintenance.',
    'next.text': 'These features are part of the current release.',
    'next.export': 'Encrypted full export and import of all data',
    'next.updates': 'Automatic update download, update channels, skip and rollback',
    'next.vault': 'Master password/PIN and an encrypted vault for stored secrets',
    'next.login': 'Find the login button by image comparison, with the calibrated position as fallback',
    'next.web': 'Tracker blocking, mute control and an overview for web tabs',
    'next.restart': 'Optional automatic restart after a GW2 crash',
    'next.backup': 'Backup status, integrity checks and retention by age and size',
    'next.accessibility': 'Improved accessibility and focus management',
    'screenshots.title': 'Dark graphite. Or bright and clear.',
    'screenshots.intro': 'An uncluttered interface that adapts to the way you work, in German or English.',
    'screenshots.openMain': 'Open the main window screenshot',
    'screenshots.openSettings': 'Open the settings screenshot',
    'screenshots.openUpdate': 'Open the update settings screenshot',
    'screenshots.openLight': 'Open the light mode screenshot',
    'screenshots.openSecurity': 'Open the vault and lock settings screenshot',
    'screenshots.openPrices': 'Open the price alert screenshot',
    'alt.mainGallery': 'Account list and daily overview in the dark main window',
    'alt.settings': 'Settings with backup and update options',
    'alt.update': 'Update settings with automatic background download enabled',
    'alt.light': 'Main window with account list in light mode',
    'alt.security': 'Security settings with encrypted vault and lock options',
    'alt.prices': 'Price alert with history and a 24-hour or 7-day range switch',
    'screenshots.main': 'Main window and account management',
    'screenshots.settings': 'Settings and backup',
    'screenshots.update': 'Update channel and automatic download',
    'screenshots.light': 'Light mode',
    'screenshots.security': 'Vault and lock',
    'screenshots.prices': 'Price alerts with 24-hour and 7-day history',
    'install.title': 'Ready to play in minutes',
    'install.intro': 'The portable version needs neither installation nor a development environment.',
    'install.step1.title': 'Download and extract',
    'install.step1.text': 'Download the portable EXE from the latest release and extract it into its own writable folder.',
    'install.step2.title': 'Complete the setup wizard',
    'install.step2.text': 'Choose your language and Gw2-64.exe, optionally add Blish HUD and calibrate the login position.',
    'install.step3.title': 'Add an account and launch',
    'install.step3.text': 'Play Guild Wars 2 once and exit. The tool can then save your profile and launch the account directly.',
    'install.smartscreen.title': 'About SmartScreen',
    'install.smartscreen.text': 'The builds are not code-signed, so Windows may show a SmartScreen warning. Verify the download and its SHA256 checksum before running the file.',
    'install.setup.title': 'Setup as an alternative',
    'install.setup.text': 'The setup installs the app and enables self-updates. Both variants are available in the same release.',
    'install.requirements.title': 'System requirements',
    'install.requirements.text': 'Windows and a Guild Wars 2 installation. Node.js, npm and node_modules are not required to run the packaged app.',
    'security.title': 'Verify before you launch',
    'security.intro': 'Every release includes a SHA256SUMS.txt file. Compare its SHA256 value with the hash of your downloaded file.',
    'security.link': 'Open the release and checksums',
    'security.provenance': 'GitHub artifact attestation also proves that the release files came from this repository’s build workflow.',
    'security.attestationLink': 'Build provenance on GitHub',
    'security.codeHint': 'Replace the example name with the actual file name.',
    'links.title': 'Documentation & project',
    'links.intro': 'Detailed guides, changes and direct links to the project on GitHub.',
    'links.license': 'Free software under the',
    'links.label': 'Project links',
    'links.downloads': 'Downloads & checksums',
    'links.issues': 'Bugs & suggestions',
    'links.security': 'Security reports',
    'links.contributing': 'Get involved',
    'footer.disclaimer': 'An independent community project. Guild Wars 2 is a product of ArenaNet / NCsoft; this tool is not affiliated with either company.'
  };

  const translatable = [...document.querySelectorAll('[data-i18n]')];
  const germanText = new Map(translatable.map((element) => [element, element.textContent]));
  const altTranslatable = [...document.querySelectorAll('[data-i18n-alt]')];
  const germanAlt = new Map(altTranslatable.map((element) => [element, element.getAttribute('alt') || '']));
  const ariaTranslatable = [...document.querySelectorAll('[data-i18n-aria-label]')];
  const germanAria = new Map(ariaTranslatable.map((element) => [element, element.getAttribute('aria-label') || '']));
  const languageButtons = [...document.querySelectorAll('[data-language]')];
  const description = document.querySelector('meta[name="description"]');
  const germanTitle = document.title;
  const germanDescription = description ? description.content : '';
  let publishedReleaseDate = null;

  function updateReleaseDate() {
    const date = document.getElementById('release-date');
    if (!date) return;
    date.textContent = publishedReleaseDate
      ? new Intl.DateTimeFormat(document.documentElement.lang, { dateStyle: 'medium' }).format(publishedReleaseDate)
      : '';
  }

  function setLanguage(language) {
    const isEnglish = language === 'en';
    document.documentElement.lang = isEnglish ? 'en' : 'de';
    document.title = isEnglish
      ? 'Guild Wars 2 Tool by FreakItOut – Windows multi-account launcher'
      : germanTitle;
    if (description) {
      description.content = isEnglish
        ? 'Manage Guild Wars 2 accounts locally, launch them with auto-login and use web tools, events and price alerts in one Windows app.'
        : germanDescription;
    }

    for (const element of translatable) {
      const key = element.dataset.i18n;
      element.textContent = isEnglish ? (english[key] || germanText.get(element)) : germanText.get(element);
    }
    for (const element of altTranslatable) {
      const key = element.dataset.i18nAlt;
      element.setAttribute('alt', isEnglish ? (english[key] || germanAlt.get(element)) : germanAlt.get(element));
    }
    for (const element of ariaTranslatable) {
      const key = element.dataset.i18nAriaLabel;
      element.setAttribute('aria-label', isEnglish ? (english[key] || germanAria.get(element)) : germanAria.get(element));
    }
    updateReleaseDate();
    for (const button of languageButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.language === language));
    }
  }

  for (const button of languageButtons) {
    button.addEventListener('click', () => setLanguage(button.dataset.language));
  }
  const languageSwitch = document.querySelector('.language-switch');
  if (languageSwitch) languageSwitch.hidden = false;

  // Die Download-Links funktionieren auch ohne diese optionale Release-Anzeige.
  const repository = 'FreakItOut/Guild-Wars-2-Tool-by-FreakItOut';
  fetch(`https://api.github.com/repos/${repository}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json' }
  })
    .then((response) => {
      if (!response.ok) throw new Error('Release nicht verfügbar');
      return response.json();
    })
    .then((release) => {
      if (!release || typeof release.tag_name !== 'string') return;
      const version = document.getElementById('release-version');
      const date = document.getElementById('release-date');
      const info = document.getElementById('release-info');
      if (!version || !date || !info) return;
      version.textContent = release.tag_name;
      const published = new Date(release.published_at);
      publishedReleaseDate = Number.isNaN(published.getTime()) ? null : published;
      updateReleaseDate();
      info.hidden = false;
    })
    .catch(() => {
      // Ohne API-Zugriff bleibt die statische Seite vollständig nutzbar.
    });
})();
