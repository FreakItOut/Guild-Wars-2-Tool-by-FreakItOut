# Sicherheitsrichtlinie

## Unterstützte Versionen

Sicherheitsupdates werden für das **jeweils neueste veröffentlichte Release** bereitgestellt. Ältere Releases werden nicht aktiv gepflegt. Die verwendete Version steht in der App in der Kopfzeile unter dem Titel beziehungsweise in den Einstellungen.

## Eine Sicherheitslücke melden

Bitte melde mögliche Sicherheitslücken **nicht als öffentliches Issue**. Nutze stattdessen GitHub Private Vulnerability Reporting:

**[Sicherheitslücke privat melden](https://github.com/FreakItOut/Guild-Wars-2-Tool-by-FreakItOut/security/advisories/new)**

Der Bericht ist zunächst nur für die Maintainer sichtbar. Dort lassen sich Reproduktion, Auswirkungen und ein möglicher Fix vertraulich abstimmen. Bitte veröffentliche Details auch nicht vorzeitig an anderer Stelle.

## Was in den Bericht gehört

Hilfreich sind insbesondere:

- verwendete App-Version und Installationsart (portable EXE oder Setup),
- Windows-Version,
- betroffener Bereich und mögliche Auswirkung,
- eine möglichst kleine Schrittfolge zur Reproduktion,
- erwartetes und tatsächliches Verhalten,
- relevante Protokoll- oder Diagnoseauszüge sowie ein möglicher Lösungsvorschlag.

Verwende für eine Reproduktion ausschließlich Testkonten und erfundene Beispieldaten.

## Keine echten Geheimnisse übermitteln

Sende **keine echten Passwörter, API-Schlüssel, Discord-Webhooks, `Local.dat`-Dateien, Kontosicherungen oder vollständigen Exporte**. Diese Dateien können den Zugriff auf ein Guild-Wars-2-Konto ermöglichen.

Protokoll und Diagnosebericht redigieren bekannte Geheimnisse automatisch. Prüfe alle Auszüge und Anhänge trotzdem selbst, bevor du sie hochlädst, und entferne zusätzlich private Pfade oder andere Angaben, die für die Analyse nicht erforderlich sind.

---

## Security policy (English summary)

Security fixes are provided for the **latest published release**. Please do not open a public issue for a suspected vulnerability. Use **[GitHub Private Vulnerability Reporting](https://github.com/FreakItOut/Guild-Wars-2-Tool-by-FreakItOut/security/advisories/new)** instead.

Include the app version, installation type, Windows version, impact and minimal reproduction steps. Use test data only. Never submit real passwords, API keys, webhooks, `Local.dat` files, account backups or full exports. Diagnostic data is redacted automatically, but review and redact every attachment yourself before submitting it.
