# Changelog

## 1.4.0 – 2026-12-22

### Anmeldung
- **„Erkennung testen“**: In den Einstellungen lässt sich die
  Bildvergleich-Erkennung bei laufendem GW2 im Anmeldebildschirm prüfen. Das
  Ergebnis nennt Treffer-Score und Schwelle und zeigt eine Vorschau mit
  Markierung des gefundenen Knopfs; bei keinem sicheren Treffer wird
  angezeigt, dass die eingemessene Position verwendet wird.
- **Mehrere Login-Muster**: Für jeden Monitor/DPI-Wert und getrennt nach
  Fenster- und Vollbildmodus entsteht ein eigenes Muster (höchstens 8, das
  älteste wird ersetzt). Ist die Erkennung unsicher, dient wie bisher die
  eingemessene Position als Rückfall. Ein erneutes Einmessen erzeugt oder
  aktualisiert das passende Muster.

### GW2-Patch-Erkennung
- **Neues Spiel-Update erkennen**: Das Tool erkennt an der GW2-EXE
  (Änderungszeit und optional Dateiversion), wenn GW2 aktualisiert wurde.
  Dabei entsteht einmalig eine automatische Sicherung mit Profilen, und
  lokal erkannte AddOns werden als Hinweis geprüft.
- **Hinweis**: Eine Desktop-Meldung und ein quittierbares Banner im
  Hauptfenster weisen auf das Update hin; das Banner enthält einen Link auf
  die Patch-Hinweise
  ([Game updates](https://wiki.guildwars2.com/wiki/Game_updates)).

### Diagnose-Assistent & Problem melden
- **Diagnose-Assistent**: Schnelle Prüfliste für Konfiguration, GW2-Pfad,
  Blish HUD, vorhandenen API-Schlüssel, Schloss, Sicherungsordner (inklusive
  Cloud-Hinweis), letzte Sicherung, Login-Muster, Update-Stand, Speicherplatz
  und Protokollierbarkeit – jeweils mit Status (OK, Hinweis, Fehler), Wert und
  passender Aktion.
- **Problem melden**: Öffnet ein vorausgefülltes, redigiertes GitHub-Issue
  (ohne Benutzerpfade und Geheimnisse) mit der Zusammenfassung des
  Assistenten und dem Hinweis, die Diagnose-ZIP anzuhängen.

### API-Dashboard
- **Übersicht in der Seitenleiste**: Das Tool prüft die API-Rechte und meldet
  fehlende Scopes, zeigt die Charakterliste, einen Tages-Reset-Countdown
  (00:00 UTC), den Vault-Status (täglich/wöchentlich automatisch) sowie Gold
  und Gems.

### AddOn-Updater
- **ArcDPS und Blish HUD aktualisieren**: Updates kommen aus den offiziellen
  Quellen und werden vor dem Austausch per Prüfsumme geprüft. Die vorhandene
  Datei wird als `.bak` gesichert; schlägt etwas fehl, wird automatisch
  zurückgerollt. Bei Installer- oder Neustartbedarf zeigt das Tool einen
  entsprechenden Hinweis.

### Sicherungen
- **Automatische Sicherungen standardmäßig verschlüsselt**: Automatische
  Sicherungen werden Windows-gebunden verschlüsselt abgelegt (`.zip.wenc`,
  AES-256-GCM mit `safeStorage`). Die Option `backupEncryptAuto` lässt sich
  abschalten; manuelle Sicherungen mit Passwort (`.zip.enc`) bleiben
  unverändert.
- **Cloud-Hinweis und klare Fehlermeldungen**: Liegt der Sicherungsordner in
  einem Cloud-Ordner (OneDrive, Dropbox, …), erscheint ein Hinweis; gesperrte
  Dateien werden verständlich gemeldet.
- **Tray „Sicherung jetzt“**: Eine Sicherung lässt sich direkt aus dem Tray
  starten.
- **Wiederherstellungs-Vorschau**: Vor dem Wiederherstellen zeigt das Tool
  Dateien, betroffene Konten und geänderte Config-Schlüssel an.

### Web-Reiter
- **Zoom pro Seite**: Der Zoom wird je Seite gemerkt (`gw2-zoom-sites`).
- **Tracker-Ausnahmen**: Eine Allowlist (`trackerAllowlist`) nimmt Hostnamen
  vom Tracking-Schutz aus.
- **Speicherbudget**: Mit `webMemoryBudgetMb` werden inaktive Reiter bei
  Überschreitung automatisch nach LRU entladen.
- **Abgestürzte Reiter**: Abgestürzte Reiter lassen sich in der
  Reiter-Übersicht wiederherstellen.

### Bedienung & Barrierefreiheit
- **UI-Skalierung 90–130 %** und **Hochkontrast-Palette** in den
  Einstellungen.
- **Shortcut-Editor**: In-App-Kürzel (`keybindings`) lassen sich anpassen,
  zurücksetzen und auf Konflikte prüfen; `Strg+Alt+1…9` bleiben fest.
- **Rundgang**: Beim ersten Start führt ein Rundgang durch die Oberfläche
  (`tourDone`); er lässt sich in den Einstellungen erneut starten.

### Tagesautomation
- **Automatische Anmeldung zu fester lokaler Zeit**: Optional startet das Tool
  täglich zur eingestellten Zeit (`autoLoginEnabled`, `autoLoginTime`,
  `autoLoginAccountId`) ein Konto – nur bei laufender, entsperrter App und
  höchstens einmal pro Tag. Die Einstellungen zeigen den nächsten Lauf an.

### Prüfungen & Release
- **Release-Selbsttest** `tools/verify-release.js`: prüft im Release-Workflow
  nach dem Veröffentlichen Asset-Namen, SHA256SUMS (gegen GitHub-digest und
  lokale Hashes), Attestierungen und die Update-Logik.
- **CI-Artefakte**: Bei einem Fehlschlag lädt der Build-Job E2E- und
  Screenshot-Artefakte hoch.
- **Windows-Matrix**: Neuer Job `check-2022` prüft auf Windows Server 2022;
  der Branch-Schutz verlangt `check`, `build` und `check-2022`.
- **Electron 45.8.2**, **890 Unit-Tests**, **38 Oberflächentests**, E2E-Test
  und Screenshot-Vergleich der gebauten EXE.

## 1.3.1 – 2026-12-21

### Anmeldung
- **Anmeldung per Bildvergleich**: Bei der Kalibrierung speichert das Tool ein
  kleines Muster des Anmeldeknopfs. Beim Start sucht es den Knopf damit im
  GW2-Fenster; bei einem unsicheren Fund dient die eingemessene Position als
  Rückfall. Die automatische Erkennung lässt sich in den Einstellungen
  abschalten. Wer sie nutzen möchte, muss einmal erneut einmessen, damit das
  Muster entsteht.

### Web-Reiter
- **Tracking- und Werbedienste blockieren**: Eingebettete Web-Reiter blockieren
  bekannte Tracker- und Ad-Domains; der Schutz lässt sich abschalten.
- **Ton pro Reiter stummschalten**: Der Zustand bleibt gespeichert.
- **Übersicht offener Web-Reiter**: Reiter lassen sich aktivieren, neu laden
  oder schließen.

### Prüfungen & CI
- **E2E-Test der gebauten EXE**: Start und Versionsanzeige, Schloss/Vault,
  Sicherung und Selbsttest, Einstellungen, Web-Navigation und
  Screenshot-Erzeugung werden im Packaged-Build geprüft.
- **Automatischer Screenshot-Vergleich im CI-Build-Job** erkennt Layout- und
  Design-Regressionen anhand von Farbdifferenzen und abweichenden Pixeln.

## 1.3.0 – 2026-12-21

### Start & System
- **Autostart**: Das Tool lässt sich beim Windows-Start automatisch starten
  und dabei minimiert öffnen.
- **Globale Hotkeys**: `Strg+Alt+1` bis `Strg+Alt+9` starten die Konten 1–9
  auch dann, wenn das Tool nicht im Vordergrund ist. Die Kürzel sind in den
  Einstellungen abschaltbar.
- **Kommandozeile und Jump-List**: `--start-konto` startet ein Konto über die
  Kommandozeile; Aufgaben in der Jump-List der Taskleiste ergänzen den
  Schnellstart.
- **Tray-Tooltip** zeigt die laufenden Konten an.
- **Benachrichtigungen**: Ein Klick auf eine Benachrichtigung holt das Fenster
  in den Vordergrund.
- **Automatischer Neustart nach einem GW2-Absturz**: optional höchstens zwei
  Versuche mit 10 beziehungsweise 30 Sekunden Wartezeit.

### Updates
- **Fortsetzbarer Download**: Ein unterbrochener Update-Download kann
  fortgesetzt werden, statt von vorn zu beginnen.
- **Aufräumen**: Alte Update-Dateien werden automatisch entfernt.
- **Update-Kanal**: Umschalten zwischen **Stabil** und **Beta**.
- **Version überspringen** und **Rollback** auf die vorherige EXE.
- **Taskleisten-Fortschritt** zeigt den Fortschritt beim Update an.
- **Automatischer Update-Download**: Neue Versionen lassen sich optional im
  Hintergrund laden; der Tray-Eintrag **„Update installieren“** startet die
  Installation des bereitliegenden Updates.

### Sicherung
- **Verschlüsselter Komplett-Export und -Import**: Die gesamten Daten lassen
  sich mit einem Passwort sichern und wieder einlesen (AES-256-GCM, Schlüssel
  über scrypt). Die Geheimnisse werden über `safeStorage` mitgeführt.
- **Automatische Sicherung** vor jedem Update und vor jeder Wiederherstellung.
- **Tägliche Sicherung** zusätzlich zu den bisherigen Sicherungen.
- **Integritäts-Selbsttest** prüft die Sicherung auf Unversehrtheit.
- **Aufbewahrung nach Alter und Gesamtgröße**: Die erweiterte automatische
  Aufräumregel gilt ausschließlich für automatische Sicherungen; manuelle
  Sicherungen bleiben unangetastet.
- **Sicherungsstatus in der Tagesübersicht** warnt bei einer alten, fehlenden
  oder defekten letzten Sicherung. Beim Start wird die neueste Sicherung
  geprüft.
- **Export der Sicherungsliste** für Übersicht und Diagnose.

### Oberfläche
- **Web-Reiter**: eigene Navigationsleiste, automatisches Neuladen nach einem
  Absturz und Wiederherstellen der Sitzung.
- **Eventtimer**: Vorwarnzeit pro Event einstellbar; Filter nach **Alle**,
  **Favoriten** und **Eigene**. Ein Klick auf eine Event- oder
  Weltboss-Benachrichtigung öffnet den Event-Reiter. Favoriten lassen sich
  per Drag & Drop oder mit Hoch/Runter-Schaltflächen sortieren.
- **Preisalarme**: mehrere Schwellen pro Alarm, Stummschaltung und eine
  Verlaufssparkline mit bis zu sieben Tagen Verlauf und Zeitraum-Umschalter
  **24 h / 7 Tage**. Eine Wiedervorwarnung erfolgt erst nach einstellbarem
  Abstand zur Schwelle (Standard 1 %).
- **Barrierefreiheit**: Fokusfallen in Dialogen, weitere `aria`-Attribute,
  verbesserter Kontrast und Beachtung von `prefers-reduced-motion`.
- **Lizenz- und Drittanbieter-Dialog** in der App.

### Sicherheit
- **Master-Passwort/PIN-Sperre** für die Oberfläche mit automatischer Sperre
  nach einem Inaktivitäts-Timeout.
- **Verschlüsselter Vault**: Das Master-Passwort schützt gespeicherte
  Passwörter, API-Schlüssel und den Discord-Webhook zusätzlich mit
  AES-256-GCM und scrypt. Solange das Tool gesperrt ist, zeigt der Tray keine
  Kontonamen, kontobezogene Desktop-/Discord-Meldungen werden unterdrückt und
  Starts per Hotkey, Kommandozeile oder Tray bleiben bis zum Entsperren
  wirkungslos. Ein Komplett-Import übernimmt kein fremdes Schloss.
- **Redaktion von Geheimnissen** in Protokoll und Diagnosebericht.

### Diagnose
- **Laufzeitprofil im Diagnose-ZIP**: Startzeiten, Prozessübersicht und letzte
  Renderer-Abstürze ergänzen den Sammelbericht.

### Veröffentlichung, CI & Prüfungen
- **Herkunftsnachweis für Release-Dateien** durch GitHub Artifact Attestation.
- **GitHub-Pages-Landingpage** sowie Community-Dateien mit Issue-Formularen,
  `SECURITY.md` und `CONTRIBUTING.md`; Branch-Schutz für `main`.
- **Dependabot** hält npm-Abhängigkeiten und GitHub Actions wöchentlich aktuell.
- **electron-builder 26.18.1** und `tar`-Override; der npm-Audit meldet
  **0 High-/Critical-Schwachstellen**.
- **Wöchentlicher npm-Audit-Workflow** meldet Sicherheitslücken, ohne
  automatisch zu ändern oder zu pushen.
- **Smoke-Test der gebauten EXE** in der CI.
- `npm run test:coverage` prüft angehobene Mindestwerte für die Abdeckung.
- **783 Unit-Tests und 38 Oberflächentests** prüfen den Release-Stand.
- `THIRD_PARTY_NOTICES.md` liegt dem Paket bei.

## 1.2.0 – 2026-12-05

### Veröffentlichung
- Veröffentlichung unter dem Namen **Guild Wars 2 Tool by FreakItOut**.

### Sicherung
- Jede ZIP enthält ein **Manifest** mit Größe und SHA256 je Datei.
  Beim Wiederherstellen wird zuerst geprüft – erst danach wird
  geschrieben. Eine beschädigte `Local.dat` kann kein Konto mehr
  überschreiben.
- Sicherungen lassen sich **mit einem Passwort verschlüsseln**
  (AES-256-GCM, Schlüssel über scrypt). Das Passwort wird nirgends
  gespeichert.
- Wie viele automatische Sicherungen behalten werden, steht jetzt in
  der Config (`backupAutoKeep`, 1–30).
- **Eigener Sicherungsordner** (z. B. OneDrive) und **einzelnes Profil**
  wiederherstellen, ohne Konten und Einstellungen anzufassen.
- **Sichern und Wiederherstellen sind gesperrt, solange GW2 läuft** –
  sonst kann die Datei mitten im Schreiben gelesen oder die
  Wiederherstellung beim Beenden überschrieben werden.
- Große Sicherungen werden **streamend** geschrieben und geprüft
  (kein Einfrieren der Oberfläche, kein 300-MB-Speicherbedarf).
- Zwei Sicherungen im selben Millisekunden-Takt überschreiben sich
  nicht mehr.
- Hash und ZIP-Inhalt stammen aus **einem Lesevorgang**; eine
  gleichzeitig geänderte `config.json` macht die Sicherung nicht mehr
  ungültig.
- **Sicherung aus Datei** zurückspielen (USB-Stick, anderer Ordner).
- **Einzelnes Profil** exportieren/importieren im Konto-Dialog.
- Verschlüsselte Sicherungen heißen `.zip.enc`; das Passwort wird
  zweimal abgefragt.
- Abgebrochene Sicherungsläufe hinterlassen keine Temp-Dateien mehr.

### Updates
- **Die Update-Prüfung funktioniert wieder.** Sie lief über
  `electron-updater` – und die Bibliothek stand in `devDependencies`.
  Im fertigen Paket fehlte sie, jeder Aufruf scheiterte still. Jetzt
  wird die GitHub-Releases-API direkt gelesen; die App bleibt ohne
  `node_modules`.
- Die **portable EXE tauscht sich beim Beenden selbst** aus: neue
  Datei danebenlegen, warten, kopieren, neu starten.
- Die Prüfsumme wird geprüft (`digest` der API oder
  `SHA256SUMS.txt`). Stimmt sie nicht, wird die Datei gelöscht.
- Ein **geladenes Update überlebt einen Neustart** und kann danach
  installiert werden.
- Bei einer neuen Version erscheint eine **Windows-Meldung** und ein
  **Tray-Eintrag**.
- Das Release-Skript nimmt nur den Changelog-Abschnitt der aktuellen
  Version und prüft, dass alle Artefakte zur Versionsnummer passen.
- Der Tag wird vor dem Release erzeugt und gepusht; der Arbeitsbaum
  muss sauber sein.
- Der Update-Download zeigt **Fortschritt**, lässt sich **abbrechen**
  und prüft vorher den freien Speicher.
- Ein fehlgeschlagener portabler Austausch landet in
  `gw2-tool-update.log` statt in einem unsichtbaren `pause`.

### Oberfläche
- **Neues Erscheinungsbild**: Graphitflächen, Stahlgrau und das Falkenrot
  aus dem Logo als einzige Akzentfarbe. Bahnschrift für Überschriften,
  kompaktere Karten mit Statuskante, ruhigere Knopfhierarchie (nur die
  Hauptaktion ist rot gefüllt), einreihige Reiterleiste, dezentes
  Hex-Muster in der Kopfleiste und ein aufgeräumter Heller Modus.
- **Reiterleiste mit Pfeilen und Mausrad**: Die hinteren Reiter sind
  jetzt sichtbar erreichbar.
- **Kontokarten aufgeräumt**: Start/Stopp/Wechseln bleiben sichtbar,
  alles andere liegt im „…“-Menü.
- **Leerzustand mit Aktion**: Ohne Konten gibt es ein gestaltetes Feld
  mit direktem „+ Konto“-Knopf.
- **Inline-SVG-Icons** statt Emojis in der Kopfleiste.
- **Theme-Vorgaben** (Falkenrot, Tiefrot, Glutrot) und Migration der
  alten Standardfarben auf die neue Palette.
- **Heller Modus ohne Aufblitzen**: Der Modus wird vor dem ersten
  Zeichnen aus `localStorage` gesetzt; `color-scheme` passt native
  Steuerelemente an.
- **Responsive**: Eventzeilen stapeln unter 900/600 px, Einstellungen
  werden unter 760 px einspaltig; ein eigener Layout-Test prüft das.
- **Kleine Schriftgrößen** angehoben (Badges, Metazeilen).
- **Tagesübersicht** in der Seitenleiste: Vault, Gold und Status aller
  Konten auf einen Blick - mit Häkchen für „Vault erledigt".
- **Event-Timer als kleines, immer sichtbares Fenster** (`Immer im
  Vordergrund` im Event-Reiter); Events unter 5 Minuten werden farbig
  markiert, der Countdown läuft weiter.
- **Sitzungslimit pro Konto**: nach X Minuten wird GW2 freundlich
  beendet und das Profil gesichert.
- **Profil exportieren/importieren** im Konto-Dialog.
- Der Mini-Timer verschwindet nicht mehr mit dem Hauptfenster im Tray.
- **Strg+K** öffnet die Befehlspalette jetzt auch aus einem Web-Reiter.
- Datums- und Zeitangaben folgen der **Sprache der Oberfläche**, nicht
  der Windows-Sprache.
- **Alle Daten löschen** in „Info & Diagnose" entfernt Config, Konten,
  Profile, Sicherungen und Caches nach zwei Rückfragen.
- Ein Preisalarm lässt sich **einzeln** entfernen, auch wenn für denselben
  Artikel ein Alarm in beide Richtungen existiert.
- Gleichnamige Sicherungen aus zwei Ordnern sind jetzt unterscheidbar
  (der volle Pfad ist der Wert; der Ordnername steht in der Anzeige).
- Manifest-Dateien verschlüsselter Sicherungen werden bei der
  Aufbewahrung mit gelöscht; verwaiste Sidecars räumt der Start auf.
- Der Sammelbericht öffnet den Ordner wieder (der Pfad liegt in
  Dokumente und war von der Allowlist ausgeschlossen).
- Die Befehlspalette ist jetzt auch auf Englisch (Titel, Suche,
  Schließen-Knopf, Fußzeile, Leer-Text).

### Diagnose
- Neuer **Sammelbericht (ZIP)**: Bericht, Umgebung, Einstellungen
  ohne Konten und Geheimnisse, Protokoll und Sicherungsliste in einer
  Datei für ein Issue. Der Ordner öffnet sich nach dem Schreiben.

### Anmeldung
- Nach einem **GW2-Update** oder **zwei fehlgeschlagenen Klicks** gilt
  die Anmelde-Position als veraltet. Der Hinweis steht direkt an der
  Einmessung; ein erfolgreicher Start setzt ihn zurück.

### Prüfungen
- `check-i18n` liest alle Unterordner. Vorher fehlten `js/core`,
  `js/settings`, `electron/ipc`, `electron/main`, `electron/launch`
  und `electron/config` – 317 falsche Warnungen waren die Folge.
- Die Testdateien heißen nach ihrem Thema (`test-sicherheit-downloads.js`
  statt `test-runde18.js`); einmalige Umbau-Skripte liegen in
  `tools/archiv/`.
- Die CI prüft die **Testabdeckung** und baut das Paket. Ein neuer
  `check:paket` schaut in die `app.asar` – der fehlende
  `electron-updater` wäre damit sofort aufgefallen.
- `npm run publish:github` sammelt alle Artefakte und lädt sie hoch.
- Neue Tests: streamendes ZIP, verschlüsselte Sicherung mit einzelnem
  Profil, Mini-Fenster des Event-Timers, Layout bei 1280/900/600 px.
- `check:js` läuft jetzt auch in `npm run check`.
- Ein Tag-Release-Workflow baut und veröffentlicht über GitHub Actions.

### API
- Antworten werden über **ETag** zwischengespeichert; bei 429 und
  5xx wird einmal mit kurzer Pause wiederholt.

## 1.1.2 – 2026-11-17

### Steam
- **Offline-Modus wird erkannt** und im Protokoll gemeldet, bevor GW2 startet.
- **Steam Cloud** wird erkannt; das Tool warnt, dass Steam die `Local.dat`
  überschreiben kann.
- Ein zweiter Start über Steam meldet jetzt die eigentliche Ursache
  („Steam startet nur eine Instanz") statt „GW2 läuft bereits".

### Sicherung
- Neuer Knopf **„Ohne Profile"**: eine Sicherung nur mit Einstellungen,
  ohne `Local.dat` – gefahrlos weiterzugeben.

### Benachrichtigungen
- Discord-Webhook beachtet **Rate-Limits** (HTTP 429, `retry_after`) und
  wiederholt die Meldung einmal, statt sie zu verlieren.

### AddOns
- ArcDPS: Die Prüfsumme der installierten DLL wird gemerkt; ändert sie
  sich, steht das im Protokoll.

### Komfort
- Nach einem **GW2-Update** weist das Tool darauf hin, die Anmelde-Position
  neu einzumessen.
- Befehlspalette: **„Alle Reiter entladen"** gibt Speicher frei.
- Das Passwortfeld heißt jetzt ehrlich „nur zur Aufbewahrung – nicht für
  die Anmeldung".

## 1.1.1 – 2026-11-17

### Start über Steam
- Guild Wars 2 wird jetzt **über Steam** gestartet (`-applaunch`), nicht mehr
  direkt über die EXE. Das behebt den Fehler `9999` („Es gibt ein Problem mit
  Steam").
- Steam wird bei Bedarf automatisch gestartet und abgewartet, statt blind
  8 Sekunden zu warten.
- Die GW2-PID wird über einen **Vorher/Nachher-Vergleich** der Prozessliste
  bestimmt. Läuft schon ein zweites GW2, wird nicht mehr die falsche Instanz
  übernommen.
- Argumente werden für die Windows-Kommandozeile korrekt gequotet.
- Die Steam-App-ID ist in den Einstellungen änderbar (Standard: `1284210`).

### Blish HUD
- Läuft GW2 mit Administratorrechten, wird Blish HUD ebenfalls erhöht gestartet
  – sonst kann es nicht auf den GW2-Prozess zugreifen.
- Der Admin-Status wird auf der Konto-Karte angezeigt.

### Assistent
- Der Anmeldeanbieter wird aus dem GW2-Pfad erkannt (`steamapps` → Steam,
  `Epic Games` → Epic).

### Sitzungsende
- **Profil wird jetzt auch bei Steam-Konten gesichert.** Vorher lief die
  Sicherung nur im Prozess-Exit-Handler – den gibt es beim Start über Steam
  nicht, das Konto musste sich neu anmelden.
- Blish HUD wird nicht mehr geschlossen, während GW2 noch läuft.
- Das Sitzungs-Polling fragt nur noch den Prozessstatus ab (`lebt`) statt
  alle 5 Sekunden `tasklist` zu starten.

### Aufgeräumt
- Steam- und Blish-Start liegen in eigenen Modulen (`launch/steam.js`,
  `launch/blishStart.js`) und sind mit Tests abgedeckt.
- Der Admin-Check wird pro Prozess zwischengespeichert und beim Abmelden
  verworfen.
- Der Überwachungs-Timer einer Steam-Sitzung wird beim Stoppen beendet.
- Die Steam-App-ID wird auf Ziffern geprüft.
- Der Assistent warnt, wenn „Steam" gewählt ist, aber Steam fehlt.
- Datums-Helfer für Tests (`tools/datum-helfer.js`) – keine festen Daten mehr.

## 1.1.0 – 2026-10-23

### Sicherheit und Zuverlässigkeit
- Hauptfenster-Navigation auf die eigene Oberfläche beschränkt.
- Webview-Berechtigungen nur noch über eine Allowlist.
- `path:open` und `path:show` nur noch für erlaubte Verzeichnisse.
- Downloads werden pro Sitzung registriert, verdächtige Dateitypen warnen.
- Globale Fehlerbehandlung und Erkennung abgestürzter Webviews mit einmaligem Neuladen.
- Konfiguration und Konten werden beim Speichern zusammengeführt, damit Spielzeit-Historie nicht verloren geht.

### Neue Funktionen
- **API-Schlüssel pro Konto** – verschlüsselt gespeichert, Vorrang vor dem globalen Schlüssel.
- **Artikel-Suche** – Namen suchen und die Artikel-ID direkt in den Preisalarm übernehmen.
- **ArcDPS-Installation** – nur von der offiziellen HTTPS-Adresse, mit Bestätigung, Sicherung der alten DLL und SHA256-Anzeige.
- **Befehlspalette** – Fuzzy-Suche, zuletzt benutzte Befehle, Aktionen für Datenordner und Fehlerprotokoll.
- **Handelsgebühren-Rechner** – 5 % Listung, 10 % Verkauf, aufgerundet, Netto-Anzeige.
- **Startargument-Presets** – Argumente benennen, speichern und wieder laden.
- **Konto-Tags** – Konten kennzeichnen und filtern.
- **Ruhezeiten** – Desktop-, Discord- und Welt-Boss-Meldungen pausieren.
- **Event-Favoriten und ICS-Export** – Favoriten zuerst, Kalenderdatei für den nächsten Plan.
- **Info & Diagnose** – System-, Speicher- und Loginformationen, Fehlerprotokoll, Diagnosebericht.

### Oberfläche
- Suchfeld in den Einstellungen.
- Aria-Labels, `aria-live` und `prefers-reduced-motion`.
- Dark Mode für Webseiten als Standard.
- Eigene Webseiten nur im Reiter „Eigene Webseiten“.

### Build und Tests
- Ausgabe nach `dist/`, Veröffentlichung nach `release/` mit SHA256-Prüfsumme und Changelog.
- Portable EXE, ZIP und NSIS-Installer.
- Electron-Fuses: kein `runAsNode`, keine `NODE_OPTIONS`, nur `app.asar`.
- Eigener Linter, Vertragstests für Preload/IPC/Config und Coverage-Skript.
- GitHub-Actions-Workflow für Typprüfung, Sprachprüfung, Lint, Unit- und Oberflächentests.

### Entfernt
- Die Selbst-Update-Funktion wurde entfernt. Updates erfolgen bewusst manuell über die neue EXE.
