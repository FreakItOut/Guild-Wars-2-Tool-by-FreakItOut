# Mitmachen

Danke für dein Interesse an **Guild Wars 2 Tool by FreakItOut**. Fehlerberichte, Verbesserungsvorschläge, Dokumentation und Pull Requests sind willkommen.

**Deutsch** · [Kurzfassung auf Englisch](#contributing-english-summary)

## Vor der Arbeit

- Nutze die [Issue-Vorlagen](https://github.com/FreakItOut/Guild-Wars-2-Tool-by-FreakItOut/issues/new/choose) für Fehler und Funktionswünsche. Bei größeren Änderungen kläre den Ansatz bitte zuerst im Issue, damit keine doppelte Arbeit entsteht.
- Sicherheitslücken gehören **nicht in öffentliche Issues oder Pull Requests**. Folge stattdessen der [Sicherheitsrichtlinie](SECURITY.md) und nutze die private Meldung.
- Erstelle für deine Änderung einen Branch von `main`, zum Beispiel `fix/konto-start` oder `docs/installation`.

## Entwicklungsumgebung

Vorausgesetzt werden Windows, Node.js 22 und npm. Aus einem frischen Clone:

```bash
npm ci
node tools/start-vorbereiten.js
npm start
```

`tools/start-vorbereiten.js` erzeugt Dateien, die nicht im Repository liegen, aber für App und Prüfungen benötigt werden. Der Schritt entspricht dem CI-Workflow.

## Prüfungen

Vor einem Pull Request bitte ausführen:

```bash
npm run check
```

Der Befehl umfasst Typprüfung, Sprachdateien, Lint, Strukturprüfungen, Unit-Tests und Oberflächentests. Für gezielte Arbeit stehen außerdem zur Verfügung:

```bash
npm test              # Unit-Tests
npm run test:coverage # Unit-Tests mit Mindestabdeckung
npm run test:ui       # Oberflächentests in Electron
npm run lint          # projekteigener Linter
```

Die Oberflächentests starten Electron-Fenster. Wenn etwas nicht ausgeführt werden konnte, erkläre das im Pull Request statt einen grünen Lauf zu behaupten.

## Code und Inhalte

- Halte dich an die vorhandene Modulstruktur und den Stil der umgebenden Dateien.
- Kommentare und fachliche Bezeichnungen im Code sind überwiegend deutsch. Schreibe kurze, erklärende Kommentare statt Offensichtliches zu wiederholen.
- Vermeide unnötige neue Abhängigkeiten. Ist eine neue Dependency erforderlich, begründe sie vorab im Issue oder Pull Request.
- Neue oder geänderte sichtbare Texte müssen in `lang/de.json` **und** `lang/en.json` gepflegt werden. Achte auf Platzhalter und Tastaturbedienung.
- Ergänze oder aktualisiere Tests für geändertes Verhalten. UI-Änderungen brauchen nach Möglichkeit einen Oberflächentest und Screenshots im Pull Request.
- Aktualisiere Dokumentation, wenn sich Bedienung oder Verhalten ändern. Nutzerrelevante Änderungen gehören unter **„Unveröffentlicht“** in `CHANGELOG.md` und `CHANGELOG.en.md`; Version, Datum und Release-Einträge übernimmt der Release-Prozess.
- Ändere `THIRD_PARTY_NOTICES.md`, wenn sich gebündelte Drittanbieter-Komponenten oder deren Hinweise ändern.

## Geheimnisse und Testdaten

Passwörter, API-Schlüssel, Discord-Webhooks, Tokens und Signaturzertifikate gehören niemals ins Repository. Nutze Testkonten und erfundene Daten. Committe keine `Local.dat`, Kontosicherungen, vollständigen Exporte oder ungeprüften Diagnoseberichte. Protokolle und Diagnosen redigieren Geheimnisse, müssen aber trotzdem vor dem Teilen kontrolliert werden.

Codesignierung und der Umgang mit Signaturzertifikaten sind für normale Beiträge nicht erforderlich und nicht Teil dieses Ablaufs.

## Pull Request

1. Arbeite auf einem kleinen, thematisch abgegrenzten Branch.
2. Führe `npm run check` aus und halte die Änderungen nachvollziehbar.
3. Beschreibe im Pull Request **Was**, **Tests** und bei UI-Änderungen **Screenshots**. Die PR-Vorlage führt durch diese Punkte.
4. Nenne offene Fragen, Einschränkungen und nicht ausgeführte Prüfungen ausdrücklich.

---

## Contributing (English summary)

Thanks for contributing. Use the issue forms for bugs and feature requests, and discuss larger changes before implementation. Never report vulnerabilities publicly; follow [SECURITY.md](SECURITY.md) and use GitHub Private Vulnerability Reporting.

Create a focused branch from `main`. On Windows with Node.js 22 and npm, run:

```bash
npm ci
node tools/start-vorbereiten.js
npm run check
```

Follow the existing module structure and code style. Comments are primarily German. Avoid unnecessary dependencies, keep all user-facing strings in both `lang/de.json` and `lang/en.json`, and update tests and documentation with behavior changes. Add user-visible changes to the **Unreleased** sections of both changelog files; maintainers handle versions and releases.

Never commit credentials, API keys, tokens, `Local.dat` files, account backups, full exports or unreviewed diagnostics. Code signing is out of scope for regular contributions. Use the pull request template to describe the change, verification and UI screenshots, and disclose any checks you could not run.
