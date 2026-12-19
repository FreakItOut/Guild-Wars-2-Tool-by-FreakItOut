# Drittanbieter-Hinweise

Guild Wars 2 Tool by FreakItOut steht unter der MIT-Lizenz (siehe
[LICENSE](LICENSE)). Das Paket enthält zusätzlich folgende Komponenten von
Drittanbietern. Diese Datei fasst die Hinweise zusammen; die vollständigen
Lizenztexte stehen in den jeweiligen Artefakten (z. B. `LICENSE.electron.txt`
und `LICENSES.chromium.html` im entpackten Paket) und in den
Upstream-Repositories.

## Laufzeitkomponenten

### Electron

- Lizenz: MIT
- Copyright: Copyright (c) Electron contributors; Copyright (c) 2013-2020 GitHub Inc.
- Upstream: https://github.com/electron/electron · Lizenz: https://github.com/electron/electron/blob/main/LICENSE

### Chromium

- Lizenz: BSD-3-Clause und weitere Open-Source-Lizenzen (in
  `LICENSES.chromium.html` gebündelt)
- Copyright: Copyright The Chromium Authors
- Upstream: https://www.chromium.org/ · Lizenz: https://chromium.googlesource.com/chromium/src/+/main/LICENSE

### Node.js

- Lizenz: MIT (enthält weitere Lizenzen für gebündelte Drittkomponenten)
- Copyright: Copyright Node.js contributors. All rights reserved.
- Upstream: https://nodejs.org/ · Lizenz: https://github.com/nodejs/node/blob/main/LICENSE

## Von electron-builder verwendete/gebündelte Komponenten

electron-builder selbst ist ein Build-Werkzeug; Teile davon sowie die
folgenden Komponenten werden beim Erzeugen der Pakete verwendet oder in die
Artefakte aufgenommen.

### electron-builder und builder-util

- Lizenz: MIT
- Copyright: Copyright (c) 2015 Loopline Systems; electron-builder wird von
  Vladimir Krivosheev / der electron-userland-Community gepflegt.
- Upstream: https://github.com/electron-userland/electron-builder ·
  Lizenztexte: `LICENSE` in den npm-Paketen `electron-builder` und
  `builder-util`

### app-builder / app-builder-bin

- Lizenz: MIT
- Copyright: Copyright (c) 2020 Vladimir Krivosheev
- Upstream: https://github.com/develar/app-builder · Lizenz: `LICENSE` im
  npm-Paket `app-builder-bin`

### NSIS (Installer)

- Lizenz: zlib/libpng für NSIS selbst; die mitgelieferten
  Kompressionsmodule stehen unter eigenen Lizenzen (bzip2; LZMA unter
  Common Public License 1.0).
- Copyright: Copyright (C) 1999-2018 Contributors (im Einzelnen siehe
  `COPYING` der NSIS-Distribution)
- Upstream: https://nsis.sourceforge.io/ · Lizenz: https://nsis.sourceforge.io/License

### 7-Zip (7za.exe)

- Lizenz: GNU LGPL v2.1 oder später, mit unRAR-Einschränkung; die
  npm-Verpackung `7zip-bin` steht unter MIT.
- Copyright: Copyright (C) Igor Pavlov; `7zip-bin`: Copyright (c) 2016
  Vladimir Krivosheev
- Upstream: https://www.7-zip.org/ · Lizenz: https://www.7-zip.org/license.txt

## Nur für Entwicklung/Build

### TypeScript

- Lizenz: Apache-2.0
- Copyright: Copyright Microsoft Corp.
- Upstream: https://www.typescriptlang.org/ · Lizenz:
  https://github.com/microsoft/TypeScript/blob/main/LICENSE.txt

TypeScript ist eine Dev-Abhängigkeit und wird nicht in die Anwendung
eingebettet.

---

Guild Wars 2 ist ein Produkt von ArenaNet / NCsoft. Dieses Tool steht in
keiner Verbindung zu beiden.
