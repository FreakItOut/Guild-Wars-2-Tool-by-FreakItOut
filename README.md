# Guild Wars 2 Tool by FreakItOut

**Deutsch** · [English](README.en.md)

[![CI – Prüfen](https://img.shields.io/github/actions/workflow/status/FreakItOut/Guild-Wars-2-Tool-by-FreakItOut/check.yml?branch=main&label=Pr%C3%BCfen)](https://github.com/FreakItOut/Guild-Wars-2-Tool-by-FreakItOut/actions/workflows/check.yml)
[![Neueste Release](https://img.shields.io/github/v/release/FreakItOut/Guild-Wars-2-Tool-by-FreakItOut?label=Release)](https://github.com/FreakItOut/Guild-Wars-2-Tool-by-FreakItOut/releases/latest)
[![Lizenz: MIT](https://img.shields.io/badge/Lizenz-MIT-blue.svg)](LICENSE)

[Live-Webseite](https://freakitout.github.io/Guild-Wars-2-Tool-by-FreakItOut/) · [Öffentliches Repository](https://github.com/FreakItOut/Guild-Wars-2-Tool-by-FreakItOut) · [Changelog](CHANGELOG.md) · Lizenz: [MIT](LICENSE)

[Mitmachen](CONTRIBUTING.md) · [Sicherheitslücke privat melden](SECURITY.md)

Ein Windows-Werkzeug für **Guild Wars 2**, das mehrere Konten verwaltet,
startet und überwacht — mit eingebauten Webseiten, Benachrichtigungen
und einer Sicherung, die nichts kaputtmacht.

Die Oberfläche ist auf Deutsch und Englisch verfügbar.

---

## Screenshots

| Hauptfenster (dunkel) | Vault und Sperre | Preisalarme |
|---|---|---|
| ![Hauptfenster mit Kontoliste und Sicherungsstatus im dunklen Graphit-Design](docs/screenshots/main-dark.png) | ![Sicherheitseinstellungen mit Vault-Hinweis und Sperroptionen](docs/screenshots/sicherheit.png) | ![Preisalarm mit Sparkline und Zeitraum-Umschalter](docs/screenshots/preisalarme.png) |

| Sicherung und Aufbewahrung | Updates | Heller Modus |
|---|---|---|
| ![Sicherungseinstellungen mit Aufbewahrung, Integritätsprüfung und Export](docs/screenshots/einstellungen.png) | ![Update-Einstellungen mit automatischem Hintergrund-Download](docs/screenshots/update.png) | ![Hauptfenster im hellen Modus](docs/screenshots/hell.png) |

| Diagnose-Assistent |
|---|
| ![Info und Diagnose mit Diagnose-Assistent, Problem melden und Sammelbericht](docs/screenshots/diagnose.png) |

---

## Inhalt

1. [Was das Tool kann](#was-das-tool-kann)
2. [Screenshots](#screenshots)
3. [Schnellstart](#schnellstart)
4. [Die Reiter im Detail](#die-reiter-im-detail)
5. [Konten](#konten)
6. [Benachrichtigungen](#benachrichtigungen)
7. [Der Einrichtungsassistent](#der-einrichtungsassistent)
8. [Einstellungen](#einstellungen)
9. [Tastenkürzel](#tastenkürzel)
10. [Datenordner](#datenordner)
11. [Sicherung und Wiederherstellung](#sicherung-und-wiederherstellung)
12. [Fehlersuche](#fehlersuche)
13. [Häufige Fragen](#häufige-fragen)

---

## Was das Tool kann

### Konten verwalten

- Mehrere GW2-Konten in einer Liste — mit Anzeigename, Charakter,
  E-Mail, Notiz und **Tags**, nach denen sich filtern lässt.
- **Ein Klick startet ein Konto.** Das Tool startet GW2, wartet auf das
  Fenster, klickt den Anmelde-Knopf an und meldet sich mit dem
  hinterlegten Profil an.
- **Jedes Konto hat sein eigenes GW2-Profil** (`Local - <Name>.dat`).
  Beim Start wird das Profil in die aktive `Local.dat` kopiert, beim
  Beenden wieder zurück. So überschreiben sich die Konten nicht.
- **Passwörter werden verschlüsselt** gespeichert — mit der
  Windows-Verschlüsselung (`safeStorage`), also an dein Windows-Konto
  gebunden. Im Klartext steht sie nie auf der Platte.
- **Ein API-Schlüssel pro Konto** (optional). Der wird ebenfalls
  verschlüsselt gespeichert und hat Vorrang vor dem globalen Schlüssel.
- **Health-Check**: zeigt, ob der Prozess läuft und wann der letzte
  Absturz war.
- **Konto wechseln**: die laufende Instanz wird beendet und das andere
  Konto gestartet — ohne dass du dich neu anmelden musst.
- **Konto-Export und -Import** als JSON. API-Schlüssel und Passwörter
  werden dabei *nicht* mitgenommen.

### GW2 starten und stoppen

- **Startargumente** global oder pro Konto, mit **Presets**, die du
  benennen und wieder laden kannst.
- Das Tool **prüft die Argumente** und warnt bei Tippfehlern
  (`-fps 60` statt `-fps60`) und bei Argumenten, die es selbst setzt.
- **Anmelde-Verzögerung** einstellbar (mindestens 5 Sekunden) — je
  nach Konto oder global.
- **Blish HUD** wird mitgestartet und sauber beendet (erst `SIGTERM`,
  damit Blish sein Profil speichern kann; erst danach `SIGKILL`).
- **Hängendes GW2** lässt sich hart beenden, falls es sich nicht
  beenden lässt.
- **Automatischer Neustart nach einem Absturz**: Auf Wunsch startet das Tool
  GW2 nach einem Absturz höchstens zweimal neu — zuerst nach 10, dann nach
  30 Sekunden.
- **Fenster-Management**: Titel auf den Kontonamen setzen, GW2 auf
  einen bestimmten Monitor platzieren, Vollbild oder Fenstermodus.
- **Anmelde-Knopf per Bildvergleich finden**: Bei der Kalibrierung entsteht
  ein kleines Muster des Anmeldeknopfs. Beim Start sucht das Tool dieses
  Muster im GW2-Fenster; bei einem unsicheren Fund dient die eingemessene
  Position als Rückfall. Die Erkennung lässt sich abschalten. Um sie zu
  nutzen, musst du einmal erneut einmessen, damit das Muster gespeichert wird.
- **Erkennung testen und mehrere Muster**: In den Einstellungen prüft
  **„Erkennung testen“** die Erkennung bei laufendem GW2 im Anmeldebildschirm,
  zeigt Treffer-Score und Schwelle und eine Vorschau mit Markierung des
  gefundenen Knopfs. Pro Monitor/DPI-Wert und getrennt nach Fenster- und
  Vollbildmodus wird ein eigenes Muster gespeichert (höchstens 8, das älteste
  wird ersetzt). Ein erneutes Einmessen erzeugt oder aktualisiert das passende
  Muster.
- **GW2-Patch-Erkennung**: Das Tool erkennt an der GW2-EXE, wenn GW2
  aktualisiert wurde, legt einmalig eine automatische Sicherung mit Profilen
  an, prüft lokal erkannte AddOns auf einen Hinweis und meldet das Update per
  Desktop-Meldung und Banner mit Link auf die
  [Patch-Hinweise](https://wiki.guildwars2.com/wiki/Game_updates). Das Banner
  lässt sich quittieren.
- **Automatische Anmeldung zur geplanten Zeit**: Optional startet das Tool
  täglich zu einer festen lokalen Uhrzeit ein gewähltes Konto – nur bei
  laufender, entsperrter App und höchstens einmal pro Tag. Die Einstellungen
  zeigen den nächsten Lauf an.
- **Autostart und minimiert starten**: Das Tool lässt sich beim
  Windows-Start automatisch starten und dabei minimiert öffnen.
- **Globale Hotkeys**: `Strg+Alt+1` bis `Strg+Alt+9` starten die Konten
  1–9 auch dann, wenn das Tool nicht im Vordergrund ist (global, in den
  Einstellungen abschaltbar).
- **Kommandozeile und Jump-List**: `--start-konto` startet ein Konto über
  die Kommandozeile; Aufgaben in der Jump-List der Taskleiste ergänzen den
  Schnellstart.

### Benachrichtigungen

- **Desktop-Meldungen** mit Ton (der Ton lässt sich abschalten).
- **Discord** über Webhook — für Meldungen, die auch im Spiel
  sichtbar sein sollen.
- **Welt-Boss-Warnungen** mit Vorlauf.
- **Ruhezeiten**: ein Zeitfenster (es darf über Mitternacht gehen), in
  dem Desktop-, Discord- und Welt-Boss-Meldungen pausieren.
- **Anmelde- und Sitzungsmeldungen kommen aus dem Hauptprozess** —
  sie erscheinen auch, wenn das Fenster zu ist und du gerade spielst.
- **Absturzmeldung**: wenn GW2 während einer Sitzung abstürzt, bekommst
  du eine Meldung statt eines stillen Ausstiegs.

### Webseiten eingebettet

14 Reiter mit GW2-Seiten, alle in der App — kein Wechseln zum Browser:

| Reiter | Inhalt |
|---|---|
| **GW2 Efficiency** | Erfolge und Sammlungen |
| **Farming-Webseiten** | Gold/h, Routen, Community-Seiten |
| **Handelsposten** | Preise, Graphen, Warnlisten |
| **Builds** | PvP-, WvW- und PvE-Builds |
| **Tools** | Rechner und Übersichten, WvW-Belohnung, Handelsposten-Gewinn nach Steuern |
| **Guides** | Legendäre Sammlung, Events, Anleitungen, offizielle ArenaNet-Datenbank |
| **Crafting** | Rezepte, Materialien, Rentabilität |
| **AddOns** | Blish HUD und ArcDPS |
| **Fashion** | Kleidung, Rüstung, Farben |
| **Homestead** | Grundrisse und Deko-Vorlagen |
| **Magisches Gespür** | Magic-Find-Tracker |
| **Eigene Webseiten** | deine eigenen Seiten im Reiter „Eigene Webseiten“ |
| **Eventtimer** | Zeitplan für Meta-Events |

Dazu:

- **Preisalarme**: ein Preisalarm meldet sich, wenn ein Gegenstand
  auf der Handelsposten-Seite einen Preis erreicht. Pro Alarm lassen sich
  **mehrere Schwellen** setzen; Alarme können stummgeschaltet werden und
  zeigen bis zu **7 Tage Verlauf als Sparkline**, umschaltbar zwischen
  **24 Stunden und 7 Tagen**. Eine Wiedervorwarnung erfolgt erst nach einem
  einstellbaren Abstand zur Schwelle (Standard 1 %). Die Artikel-ID lässt
  sich direkt aus der **Artikelsuche** übernehmen.
- **Web-Reiter**: jeder Reiter hat eine eigene **Navigationsleiste**, lädt
  sich nach einem **Absturz** automatisch neu und stellt die **Sitzung**
  nach einem Neustart wieder her. Der **Ton lässt sich pro Reiter
  stummschalten** (Zustand gespeichert); eine **Übersicht offener Reiter**
  ermöglicht Aktivieren, Neu laden und Schließen.
- **Tracker- und Werbedienste blockieren**: Eingebettete Web-Reiter blockieren
  bekannte Tracker- und Ad-Domains; der Schutz lässt sich abschalten.
- **Tracker-Ausnahmen**: Bestimmte Hostnamen lassen sich als Allowlist vom
  Tracking-Schutz ausnehmen, wenn eine Seite sonst nicht vollständig
  funktioniert.
- **Zoom pro Seite**: Der Zoom eines Web-Reiters wird pro Seite gemerkt
  (`gw2-zoom-sites`).
- **Speicherbudget**: Ein einstellbares Budget für Web-Reiter (0 = aus) entlädt
  inaktive Reiter automatisch nach LRU, wenn der Speicher überschritten wird.
- **Abgestürzte Reiter wiederherstellen**: In der Reiter-Übersicht lassen sich
  abgestürzte Reiter gezielt wiederherstellen.
- **AddOn-Updater**: ArcDPS und Blish HUD lassen sich direkt aus der App
  aktualisieren. Die Dateien kommen aus den offiziellen Quellen und werden vor
  dem Austausch per Prüfsumme geprüft; die vorhandene Datei wird als `.bak`
  gesichert, bei einem Fehler wird automatisch zurückgerollt. Bei einem
  Installer oder nötigem Neustart zeigt das Tool einen Hinweis.
- **ArcDPS-Installation** direkt aus der App — nur von der offiziellen
  HTTPS-Adresse, mit Bestätigung, Backup der alten DLL und SHA256-Anzeige.
- **Farming-Webseiten** lassen sich konfigurieren: wie viele Reiter
  offen bleiben, ob eine Seite im Vordergrund gehalten wird, und wann
  eine Seite beim Zurückkehren neu geladen wird.
- **Eigene Webseiten**: eigene URLs anlegen, im Reiter öffnen, aus
  dem Drop-Down wählen.
- **Befehlspalette** (`Strg + K`): Fuzzy-Suche über alle Befehle, dazu
  die zuletzt benutzten. Sie öffnet sich als **eigenes Fenster** — das
  liegt immer oben und lässt sich über den **Schließen-Knopf** oder
  mit `ESC` schließen. `Strg + K` wirkt jetzt auch in den Web-Reitern.

### Eventtimer

- Der **Zeitplan** wird im Hintergrund geladen, nicht beim Start — der
  Start bleibt dadurch schnell.
- **Favoriten** zuerst, dazu ein **ICS-Export** für den Kalender.
- **Vorwarnzeit pro Event** einstellbar; die Liste lässt sich nach
  **Alle**, **Favoriten** und **Eigene** filtern.
- **Event-Benachrichtigungen**: Ein Klick auf eine Event- oder
  Weltboss-Meldung öffnet den Event-Reiter.
- **Favoriten sortieren**: per Drag & Drop oder mit den Hoch/Runter-Knöpfen.
- **Immer im Vordergrund**: Der Timer lässt sich als kleines Fenster
  öffnen und bleibt beim Spielen sichtbar. Events unter 5 Minuten
  werden farbig markiert.
- **Tagesübersicht** in der Seitenleiste: Vault, Gold und Status aller
  Konten auf einen Blick, mit Häkchen für „Vault erledigt".
- **API-Dashboard**: Die Seitenleiste prüft die API-Rechte und meldet fehlende
  Scopes, zeigt die Charakterliste, einen Tages-Reset-Countdown (00:00 UTC),
  den Vault-Status (täglich/wöchentlich automatisch) sowie Gold und Gems.
- **Sitzungslimit pro Konto**: nach X Minuten wird GW2 freundlich
  beendet und das Profil gesichert.
- **Profil exportieren/importieren** direkt im Konto-Dialog.
- **Reset-Zeiten** (täglich 00:00 UTC, wöchentlich Montag 07:30 UTC)
  sind eingetragen.
- **Eigene Erinnerungen** lassen sich anlegen.
- Der Wächter läuft im **Hauptprozess** — Meldungen kommen also auch,
  wenn das Fenster geschlossen ist und das Tool im Tray läuft.

### Daten und Sicherheit

- **Sicherung** der Config und der Konten (ZIP, mit Zeitstempel).
  Jede ZIP trägt ein Manifest mit Prüfsummen; manuelle Sicherungen mit
  Profilen lassen sich zusätzlich mit einem Passwort verschlüsseln
  (`.zip.enc`). Automatische Sicherungen werden standardmäßig Windows-gebunden
  verschlüsselt abgelegt (`.zip.wenc`, AES-256-GCM mit `safeStorage`, Option
  `backupEncryptAuto`). Der Sicherungsordner ist frei wählbar, Sicherungen
  lassen sich aus einer beliebigen Datei zurückspielen, und ein einzelnes
  Profil lässt sich wiederherstellen, ohne die Konten anzufassen.
  Vor dem Wiederherstellen zeigt eine **Vorschau** die betroffenen Dateien,
  Konten und geänderten Config-Schlüssel. Liegt der Sicherungsordner in einem
  Cloud-Ordner (OneDrive, Dropbox, …), erscheint ein Hinweis; gesperrte
  Dateien werden klar gemeldet. Im Tray gibt es **„Sicherung jetzt“**.
  Die Sicherung enthält die `Local.dat` — damit kann jeder das
  Konto übernehmen, also **nicht weitergeben**.
- **Verschlüsselter Komplett-Export und -Import**: Alle Daten lassen sich
  mit einem Passwort exportieren und wieder importieren (AES-256-GCM,
  Schlüssel über scrypt). Die über `safeStorage` geschützten Geheimnisse
  werden mitgeführt.
- **Automatische und tägliche Sicherung**: Vor jedem Update und vor jeder
  Wiederherstellung wird automatisch gesichert; zusätzlich gibt es eine
  tägliche Sicherung. Ein **Integritäts-Selbsttest** prüft die Sicherung.
  Automatische Sicherungen sind standardmäßig mit dem Windows-Konto
  verschlüsselt (`.zip.wenc`); die Option `backupEncryptAuto` schaltet das ab.
- **Aufbewahrung automatischer Sicherungen**: Anzahl, maximales Alter und
  Gesamtgröße lassen sich begrenzen. Die Regeln nach Alter und Gesamtgröße
  löschen nur automatische Sicherungen, niemals manuell angelegte.
- **Sicherungsstatus und Export**: Die Tagesübersicht warnt bei einer alten,
  fehlenden oder defekten letzten Sicherung; beim Start wird die neueste
  Sicherung geprüft. Die Sicherungsliste lässt sich exportieren.
- **Papierkorb**: gelöschte Konten landen dort und lassen sich
  wiederherstellen. Beim endgültigen Löschen kann die Profildatei
  mitgelöscht werden.
- **Konfiguration und Konten werden beim Speichern zusammengeführt** —
  die Spielzeit-Historie geht dabei nicht verloren.
- **Export und Import** der Einstellungen.
- **Info & Diagnose**: System-, Speicher- und Loginformationen, das
  Fehlerprotokoll und ein Diagnosebericht zum Mitschicken. Der Bericht
  enthält **keine Kontodaten**. Der **Sammelbericht (ZIP)** packt
  zusätzlich Umgebung, Einstellungen, Protokoll und ein **Laufzeitprofil**
  mit Startzeiten, Prozessübersicht und letzten Renderer-Abstürzen in eine
  Datei. **Geheimnisse werden in Protokoll und Diagnosebericht redigiert.**
  **Alle Daten löschen** entfernt Config, Konten, Profile, Sicherungen
  und Caches nach zwei Rückfragen.
- **Diagnose-Assistent und Problem melden**: Der **Diagnose-Assistent** prüft
  in einer schnellen Liste Konfiguration, GW2-Pfad, Blish HUD, vorhandenen
  API-Schlüssel, Schloss, Sicherungsordner (inklusive Cloud-Hinweis), letzte
  Sicherung, Login-Muster, Update-Stand, Speicherplatz und Protokollierbarkeit
  – jeweils mit Status (OK, Hinweis, Fehler), Wert und passender Aktion.
  **„Problem melden“** öffnet ein vorausgefülltes, redigiertes GitHub-Issue
  (ohne Benutzerpfade und Geheimnisse) mit der Zusammenfassung des
  Assistenten; die Diagnose-ZIP wird auf Wunsch angehängt.
- **Update**: Die Prüfung läuft über die GitHub-Releases. Die portable
  Version lädt die neue EXE neben sich und tauscht sie beim Beenden
  aus; die Setup-Version startet den Installer. Der Download ist
  **fortsetzbar**, alte Update-Dateien werden aufgeräumt, und der
  Fortschritt erscheint in der Taskleiste. Optional lädt das Tool neue
  Versionen **automatisch im Hintergrund**; der Tray-Eintrag
  **„Update installieren“** installiert ein bereitliegendes Update. Wählbar
  sind außerdem der **Update-Kanal Stabil/Beta**, **Version überspringen**
  und ein **Rollback auf die vorherige EXE**.
- **Master-Passwort/PIN-Sperre und Vault**: Die Oberfläche lässt sich mit
  einem Master-Passwort oder einer PIN sperren; nach einem
  Inaktivitäts-Timeout sperrt das Tool automatisch. Das Master-Passwort
  schützt gespeicherte Passwörter, API-Schlüssel und den Discord-Webhook in
  einem **verschlüsselten Vault** (AES-256-GCM, Schlüssel über scrypt).
  Solange gesperrt ist, zeigt der Tray **keine Kontonamen**, kontobezogene
  Desktop-/Discord-Meldungen werden unterdrückt und Konto-Starts per Hotkey,
  `--start-konto` oder Tray bleiben wirkungslos. Zum Arbeiten mit Konten und
  Geheimnissen musst du zuerst entsperren. Ein Komplett-Import übernimmt
  **kein fremdes Schloss**.
- **Lizenz- und Drittanbieter-Dialog**: In der App zeigt ein eigener Dialog
  die Lizenzhinweise (siehe auch [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)).

### Bedienung

- **Die Version steht in der Kopfzeile** — unter dem Titel. So siehst du
  sofort, welche Version gerade läuft. Das ist wichtig, wenn du eine
  neue EXE heruntergeladen hast: siehst du noch die alte Version,
  startet noch die alte Kopie.
- **Tastenkürzel** für Konto 1–9, Web-Reiter 1–10, Suche, Neuladen,
  Dialog schließen und Schriftgröße (`Strg` + Mausrad). Die In-App-Kürzel
  lassen sich in den Einstellungen anpassen (`keybindings`), zurücksetzen und
  auf Konflikte prüfen; `Strg+Alt+1…9` bleiben fest.
- **Tray-Menü**: Fenster anzeigen, Konten, laufende Konten, Eventtimer,
  **Sicherung jetzt**, alle Konten beenden, Benachrichtigungen an/aus,
  Datenordner öffnen, Beenden. Der **Tray-Tooltip** zeigt die laufenden
  Konten; ein Klick auf eine Benachrichtigung holt das Fenster in den
  Vordergrund.
- **Suchfeld** in den Einstellungen.
- **Darstellung**: **UI-Skalierung 90–130 %** und eine **Hochkontrast-Palette**
  für kräftige Rahmen und stärkere Kontraste; die eingebetteten Webseiten
  werden nicht mitskaliert.
- **Rundgang**: Beim ersten Start führt ein kurzer Rundgang durch die
  Oberfläche (`tourDone`); er lässt sich in den Einstellungen erneut starten.
- **Barrierefreiheit**: Aria-Labels, `aria-live`, **Fokusfallen** in
  Dialogen, verbesserter **Kontrast**, Hochkontrast-Palette und
  `prefers-reduced-motion`.
- **Dark Mode** für die eingebetteten Webseiten (Standard).
- **Sprache**: Deutsch oder Englisch, auch für die Eventnamen.

---

## Schnellstart

### Installation

1. `Guild.Wars.2.Tool.by.FreakItOut.1.4.0.exe` herunterladen.
2. Die Datei **irgendwohin entpacken** (z. B. `C:\Programme\GuildWars2Tool`).
3. Doppelklick auf die EXE.

Das Tool ist **portabel** — es braucht keine Installation. Es legt
alles neben sich ab: `config.json`, die Profile, die Protokolle und
die Sicherungen. Wenn du den Ordner auf einen anderen Rechner
kopierst, ist alles mit dabei.

> **Alternative:** `Guild.Wars.2.Tool.by.FreakItOut.Setup.1.4.0.exe` installiert
> das Tool mit einem Installer. Diese Version kann sich selbst
> aktualisieren.

### Erste Schritte

Beim ersten Start öffnet sich der **Einrichtungsassistent**:

1. **Sprache** — Deutsch oder Englisch.
2. **Pfad zu GW2** — der vollständige Pfad zur `Gw2-64.exe`.
   Der Assistent sucht von allein, aber der Pfad lässt sich prüfen.
3. **Blish HUD** — optional. Ohne Blish funktioniert alles genauso.
4. **Anmelde-Position einmessen** — siehe [Der Einrichtungsassistent](#der-einrichtungsassistent).
5. **Profil anlegen** — GW2 einmal spielen und beenden. Beim Beenden
   gibt GW2 die `Local.dat` frei, und das Tool legt daraus das Profil
   an. Erst dadurch startet GW2 künftig mit deinem Konto, ohne dass
   du jedes Mal etwas eingeben musst.

Danach führt beim ersten Start ein kurzer **Rundgang** durch die Oberfläche
(Konten, Reiter, Tagesübersicht, Einstellungen). Er lässt sich in den
Einstellungen unter **Info & Diagnose** erneut starten. Danach kannst du
Konten anlegen und starten.

---

## Die Reiter im Detail

### Konten

Die Hauptansicht. Hier liegen alle Konten, sortiert nach Name,
Zuletzt gespielt oder Reihenfolge. Jede Karten-Karte zeigt den Namen,
den Charakter und den Status.

- **Konto starten** — die Schaltfläche startet GW2 mit diesem Konto.
- **Konto bearbeiten** — Name, E-Mail, Charakter, Notiz, Tags,
  Anmeldeanbieter, API-Schlüssel, Passwort, Zusatzargumente und
  Anmelde-Verzögerung.
- **Konto wechseln** — beendet die laufende Instanz und startet
  das andere Konto.
- **Konto beenden und neu starten**.
- **Konto löschen** — landet im Papierkorb und ist wiederherstellbar.
- **Profil-Info** — wie groß die Profildatei ist.

### Die Web-Reiter

Oben in der Kartenleiste. Jeder Reiter ist ein eigener Prozess — mehr
Reiter bedeuten schnelleres Wechseln, aber auch mehr Speicher. Im
Einstellungen-Dialog unter **Daten & Speicherplatz** stellst du ein,
wie viele Reiter offen bleiben und ob Seiten im Vordergrund gehalten
werden.

Popups und fremde Seiten werden nicht geöffnet. Ein Link, der ein neues
Fenster öffnen will, wird abgefangen.

### Eventtimer

Der Zeitplan der Meta-Events. Ein **Wächter** im Hauptprozess meldet
sich, wenn ein Welt-Boss erscheint — auch dann, wenn das Fenster zu
ist. Favoriten stehen oben, der **ICS-Export** legt alle Termine in
deinen Kalender.

### Eigene Webseiten

Eigene URLs anlegen, benennen und im Reiter öffnen. Sie tauchen auch
im Drop-Down des Reiters auf, damit du schnell wechseln kannst.

---

## Konten

### Ein Konto anlegen

**+ Neues Konto** oben rechts. Pflicht ist nur der Anzeigename; alles
andere kann später ergänzt werden.

| Feld | Bedeutung |
|---|---|
| **Anzeigename** | Wie das Konto in der Liste heißt und wie das GW2-Fenster heißt. |
| **Charakter** | Optional — nur für dich als Notiz. |
| **E-Mail** | Optional — der GW2-Anmeldename. |
| **Tags** | Kommagetrennt, z. B. `PvP, WvW, farm`. danach lässt sich filtern. |
| **Anmeldeanbieter** | Optional — muss zum gespeicherten Konto passen, sonst schlägt die Anmeldung fehl. |
| **GW2-API-Schlüssel** | Optional, für Webseiten, die einen Schlüssel brauchen. Wird verschlüsselt gespeichert. |
| **Passwort** | Optional. Wird mit der Windows-Verschlüsselung gespeichert. |
| **Zusatzargumente** | Nur für dieses Konto, z. B. `-autologin`. |
| **Anmelde-Verzögerung** | Nur für dieses Konto, in Millisekunden (mindestens 5000). |

### Profile und Local.dat

GW2 sucht die `Local.dat` an genau zwei Stellen — **nicht** neben der
EXE. Deshalb arbeitet das Tool mit zwei Verzeichnissen:

- **Profil-Archiv** — `Local - <Name>.dat` für jedes Konto, neben der
  EXE.
- **aktive Local.dat** — dort, wo GW2 sie wirklich liest.

Beim Start wird das Profil in die aktive Datei kopiert, beim Beenden
zurück. So kannst du GW2 wechseln, ohne dich jedes Mal neu anzumelden.

> Wichtig: Beim ersten Mal muss GW2 **einmal durchgespielt und
> beendet** werden. Erst dann gibt GW2 die `Local.dat` frei.

### Passwörter und Verschlüsselung

Passwörter werden mit `safeStorage` verschlüsselt — das ist die
Windows-Verschlüsselung, die an dein Windows-Konto gebunden ist.

Das heißt: **Niemand kann sie lesen, der nicht dein Windows-Konto hat.**
Aber sie sind auch nur so gut geschützt wie dieses Konto.

Steht in den Einstellungen, dass auf dem System keine Verschlüsselung
verfügbar ist, lassen sich Passwörter weder speichern noch beim Start
verwenden. Dann nutze die `Local.dat`-Anmeldung.

---

## Benachrichtigungen

### Desktop-Meldungen

| Meldung | Wann |
|---|---|
| Anmeldung abgeschlossen | GW2 ist angemeldet. |
| Anmeldung fehlgeschlagen | Der Anmeldeklick hat nicht gewirkt. |
| GW2 ist abgestürzt | Die Sitzung ist mit einem Fehler beendet. |
| Sitzung beendet | `{name} ist fertig.` |
| Welt-Boss erscheint | Der Boss ist da. |
| Welt-Boss startet gleich | Die Vorwarnung. |

Der Ton lässt sich abschalten — er richtet sich nach der Einstellung
und gilt für alle Meldungen aus dem Hauptprozess.

> Wichtig: Die Anmelde- und Sitzungsmeldungen kommen aus dem
> **Hauptprozess**, nicht aus dem Fenster. Du bekommst sie also auch,
> wenn das Tool im Tray läuft und du gerade spielst.

### Discord

Trage in den Einstellungen eine **Discord-Webhook-Adresse** ein. Es
werden nur Webhook-Adressen akzeptiert.

### Ruhezeiten

Ein Zeitfenster, in dem Desktop-, Discord- und Welt-Boss-Meldungen
pausieren. Es darf über Mitternacht gehen.

---

## Der Einrichtungsassistent

Der Assistent lässt sich jederzeit erneut starten — zum Beispiel wenn
das Spiel woanders liegt (**Einstellungen → Allgemein → Einrichtungsassistent**).

### Schritt 4: Anmelde-Position einmessen

GW2 meldet seinem Betriebssystem **keinerlei Bedienelemente**. Der
Anmelde-Knopf ist also nicht „anklickbar“. Bei der Kalibrierung speichert
das Tool deshalb ein kleines Muster des Knopfs und sucht dieses beim Start
per Bildvergleich im GW2-Fenster. Bei einem unsicheren Fund klickt es auf die
zusätzlich eingemessene feste Bildschirmposition.

**So gehst du vor:**

1. GW2 **manuell starten** und warten, bis der Anmeldebildschirm
   steht. Das kann 20–40 Sekunden dauern.
2. Im Tool auf **„Einmessen“** klicken.
3. **„GW2 in den Vordergrund holen“** — damit das GW2-Fenster oben
   liegt.
4. Den **Bildschirm anklicken**, und zwar genau auf die Stelle, wo der
   Anmelde-Knopf sitzt.
5. Fertig. Die Position ist gespeichert und überlebt auch eine
   Änderung der Fenstergröße oder der Bildschirmauflösung.

Das Muster für den Bildvergleich entsteht erst bei dieser Kalibrierung.
Wenn du die automatische Erkennung verwenden möchtest, miss dafür einmal
erneut ein. In den Einstellungen lässt sie sich jederzeit abschalten.

Du meldest dich danach ganz normal an.

### Schritt 5: Profil anlegen

1. GW2 **einmal durchspielen** und wieder beenden.
2. Beim Beenden gibt GW2 die `Local.dat` frei.
3. Das Tool legt daraus das Profil an.

Erst dadurch startet GW2 künftig mit deinem Konto, ohne dass du jedes
Mal etwas eingeben musst.

---

## Einstellungen

Über das Zahnrad-Symbol oben rechts.

### Fenster & Darstellung

- **Fenstertitel auf Kontonamen setzen** — der Titel enthält dann den
  Namen des Kontos, damit man mehrere Instanzen unterscheiden kann.
- **Art der Platzierung** — *Monitor füllen* oder *Nur maximieren*.
- **Monitor** — auf welchem Monitor GW2 erscheint.
- **UI-Skalierung** — 90, 100, 110, 120 oder 130 %; die eingebetteten
  Webseiten werden nicht mitskaliert.
- **Farben** — Akzentfarbe, Hintergrund, Presets (*Falkenrot*, *Tiefrot*,
  *Glutrot*) und *Standardfarben*.
- **Eingebettete Webseiten dunkel darstellen**.
- **Hoher Kontrast** für kräftige Rahmen und stärkere Kontraste.
- **Popup-Modus** — wie Popups und fremde Seiten behandelt werden.

### Start & System

- **Nach einem Absturz automatisch neu starten** (max. 2 Versuche).
- **Automatisch mit Windows starten**, **minimiert im Tray starten**.
- **Globale Hotkeys** (`Strg+Alt+1`–`9`) an/aus.
- **Automatische Anmeldung**: Konto zur geplanten lokalen Uhrzeit starten,
  Uhrzeit und Konto wählen; angezeigt wird der nächste geplante Lauf. Die
  Anmeldung erfolgt höchstens einmal pro Tag und nur bei laufender,
  entsperrter App.

### Tastenkürzel

- In-App-Kürzel (Befehlspalette, Speichern, Event-Suche, Neuladen,
  Dialog schließen) anpassen, zurücksetzen und auf Konflikte prüfen.
  `Escape` bricht die Aufnahme ab; `Strg+Alt+1…9` bleiben fest.

### Blish HUD

- **Programmdatei** und **Startverzögerung**, **automatisch starten**,
  **Blish-Status prüfen**, **Blish-Profil zurücksetzen**.

### Benachrichtigungen

- **Vorwarnung vor einem Welt-Boss** mit Vorlauf.
- **Ruhezeiten** mit Zeitfenster (auch über Mitternacht).
- **Nutzungs-Heatmap** — wie viele Tage sie zeigen soll.
- Desktop-Meldungen an/aus, Ton an/aus, **bei fehlgeschlagenem Login einmal
  neu starten**.

### Webseiten

- **Popups der Webseiten** — blockieren oder im Reiter anzeigen.
- **Eigene Webseiten** im Reiter „Eigene Webseiten“ verwalten.
- **Gleichzeitig geladene Webseiten**, **Entladen nach** X Minuten.
- **Speicherbudget für Web-Reiter** (MB, 0 = aus; 200–4000 MB) — bei
  Überschreitung werden inaktive Reiter nach LRU entladen.
- **Tracker-Ausnahmen** (Allowlist, kommagetrennte Hostnamen).
- **Web-Reiter nach Neustart wiederherstellen**, **Tracker- und Werbedienste
  blockieren**, **Webseiten-Cache leeren**.

### Daten & Speicherplatz

- **Profil-Archiv**, **aktive `Local.dat`**, **Protokolldatei**,
  **installierte GW2-Version**, **Datenordner öffnen**, Speicherplatz.
- Der globale **API-Schlüssel**, die **Startargumente** mit **Presets** und die
  **Anmelde-Verzögerung** (mindestens 5 Sekunden) stehen im Abschnitt
  **Guild Wars 2**; die **Blish-Verzögerung** unter **Blish HUD**.

### Sicherung, Papierkorb & Protokoll

- **Sicherungen anlegen** und **Sicherungen auflisten**.
- **Automatische Sicherungen mit Windows-Konto verschlüsseln** (Standard,
  `.zip.wenc`; Option `backupEncryptAuto`). Manuelle Sicherungen mit
  Passwort (`.zip.enc`) bleiben unverändert; beim Wiederherstellen wird das
  Passwort abgefragt.
- **Wiederherstellungs-Vorschau** vor dem Wiederherstellen: Dateien,
  betroffene Konten und geänderte Config-Schlüssel.
- **Automatische Sicherung** vor Update und Wiederherstellung, **tägliche
  Sicherung** und **Integritäts-Selbsttest** (*Sicherungen prüfen*).
- **Aufbewahrung** automatischer Sicherungen nach Anzahl, Alter und
  Gesamtgröße; die beiden letzten Regeln gelten nicht für manuelle Sicherungen.
- **Cloud-Hinweis**, wenn der Sicherungsordner in OneDrive/Dropbox/… liegt;
  gesperrte Dateien werden klar gemeldet.
- **Sicherungsliste exportieren**, verschlüsselter **Komplett-Export/-Import**.
  Den Status der letzten Sicherung zeigt die Tagesübersicht; beim Start prüft
  das Tool die neueste Sicherung.
- **Papierkorb**, **Protokoll**, **Fehlerprotokoll**, CSV-Exporte und
  Einstellungen übertragen (ohne Konten und API-Schlüssel).

### Export

- Einstellungen als JSON exportieren und wieder importieren.
- Konten als JSON exportieren und importieren.
- Spielzeit und Konten als CSV (Excel) exportieren.

> Bei den Einstellungen werden **Konten und API-Schlüssel nicht
> exportiert**. Bei den Konten werden Passwörter und API-Schlüssel
> nicht mitgenommen.

### Info & Diagnose

- **Diagnose-Assistent** und **Problem melden** (vorausgefülltes, redigiertes
  GitHub-Issue; Diagnose-ZIP anhängen), **Rundgang erneut starten**.
- System-Informationen, Speichergrößen, Pfade.
- Die letzten Fehler.
- Ein **Diagnosebericht** zum Mitschicken — mit Versionen, Pfaden,
  Speichergrößen und den letzten Fehlern. **Er enthält keine
  Kontodaten.**
- Ein **Sammelbericht (ZIP)**: derselbe Bericht plus Umgebung,
  Einstellungen ohne Konten und Geheimnisse, Protokoll, Sicherungsliste und
  **Laufzeitprofil** (Startzeiten, Prozesse, letzte Renderer-Abstürze). Der
  Ordner öffnet sich nach dem Schreiben.
- **Alle Daten löschen** nach zwei Rückfragen.

### Updates

Die Prüfung liest die GitHub-Releases. Die **portable** Version legt
die neue EXE neben sich ab und tauscht sie beim Beenden aus. Die
**Setup**-Version startet den heruntergeladenen Installer. Beide
prüfen die SHA256-Prüfsumme, bevor sie installieren.

Der Download ist fortsetzbar und zeigt den Fortschritt in der Taskleiste;
alte Update-Dateien werden aufgeräumt. Optional lädt das Tool eine neue
Version automatisch im Hintergrund. Ist sie bereit, erscheint im Tray der
Eintrag **„Update installieren“**. Unter **Updates** lässt sich der Kanal
**Stabil/Beta** wählen, eine Version überspringen oder auf die vorherige EXE
zurückrollen. Vor einem Update legt das Tool automatisch eine Sicherung an.

---

## Tastenkürzel

Diese Kürzel gelten in der ganzen App. Die **In-App-Kürzel** (Befehlspalette,
Einstellungen speichern, Eventliste durchsuchen, Web-Reiter neu laden,
Dialog schließen) lassen sich in den Einstellungen unter **Tastenkürzel**
anpassen, zurücksetzen und auf Konflikte prüfen. Die **globalen Hotkeys**
(`Strg+Alt+1`–`9`) bleiben unverändert und sind in den Einstellungen
abschaltbar; `Strg+Alt+1`–`9` können nicht umbelegt werden.

| Kürzel | Wirkung |
|---|---|
| `Strg+Alt+1` bis `Strg+Alt+9` | Konto 1–9 starten (global, in den Einstellungen abschaltbar) |
| `Strg+K` | Befehlspalette |
| `Strg+1` bis `Strg+9` | Konto 1–9 starten |
| `Alt+1` bis `Alt+9`, `Alt+0` | Web-Reiter 1–10 wechseln |
| `Strg+S` | Einstellungen speichern |
| `Strg+F` | In der Eventliste suchen |
| `F5` | Event-Timer aktualisieren |
| `Strg+R` | Aktiven Web-Reiter neu laden |
| `Strg+W` | Offenen Dialog schließen |
| `ESC` | Suchfeld leeren, dann offenes Fenster schließen |

> **Wichtig:** Steht der Cursor in einem Suchfeld, leert `ESC` **zuerst
> den Text**. Der Dialog bleibt offen — erst der zweite `ESC` schließt
> ihn. Die normalen Eingabefelder (Name, E-Mail, Notiz, Passwort)
> werden **nicht** geleert; dort fragt `ESC` nach, ob die Änderungen
> verworfen werden sollen.
>
> Die **Befehlspalette** ist ein eigenes Fenster. Es liegt immer oben
> und lässt sich über den **Schließen-Knopf** oder mit `ESC` schließen.
| `Strg + Mausrad` | Schriftgröße ändern |

> **Wichtig:** `Strg + 1`–`9` starten nur dann ein Konto, wenn der
> Cursor **nicht** in einem Eingabefeld steht und **kein Dialog offen**
> ist. Sonst würde ein Versehen GW2 starten — das dauert 90 Sekunden
> bis zur Anmeldung und wechselt dabei die `Local.dat`.
>
> `Strg + F` wirkt nur im Eventtimer-Reiter. In den anderen Reitern
> bleibt die Seite selbst für ihre Suche zuständig.
>
> Die Reihenfolge der Konten ist die **angezeigte** (nach dem
> Sortieren), nicht die in der Config. Sonst wäre `Strg + 2` nach
> dem Sortieren ein anderes Konto.
>
> Die Kürzel `Strg+Alt+1`–`9` gelten **global**, also auch bei anderem
> Fensterfokus, und sind in den Einstellungen abschaltbar. `--start-konto`
> startet ein Konto zusätzlich über die Kommandozeile.
>
> **Bei aktivem Schloss:** Solange das Tool gesperrt ist, starten weder
> Hotkeys noch `--start-konto` oder Tray-Einträge ein Konto. Entsperre das
> Tool zuerst; im Tray werden währenddessen keine Kontonamen angezeigt.

---

## Datenordner

Alles liegt **neben der EXE**. Der portable Ordner ist damit
vollständig selbstständig.

| Datei / Ordner | Inhalt |
|---|---|
| `config.json` | Einstellungen, Konten, Spielzeit-Historie |
| `config.json.bak` | Automatische Sicherung der Config (Rückfallebene) |
| `Local - <Name>.dat` | Die Profile der Konten |
| `sicherung/` | Die ZIP- / `.zip.enc`- / `.zip.wenc`-Sicherungen |
| `automationsprotokoll-JJJJ-MM-TT.txt` | Das Protokoll (30 Tage) |
| `rendererfehler.log` | Die Fehler des Renderers |
| `eventplan.json` | Der Event-Zeitplan |
| `theme.json` | Akzentfarbe und Hintergrund |
| `downloads/` | Heruntergeladene Dateien |

Der **%APPDATA%-Ordner** wird nicht benutzt — dort liegt nichts. Das
bedeutet: Kopierst du den Ordner auf einen neuen Rechner, ist alles
mit dabei, inklusive Theme, Sprache und der Erledigt-Häkchen.

Den Datenordner findest du über das Tray-Menü (**Datenordner öffnen**)
oder in den Einstellungen unter **Info & Diagnose**.

---

## Sicherung und Wiederherstellung

### Automatisch

Bei jeder Änderung an der Config entsteht `config.json.bak`. Ist die
Config selbst unlesbar, wird sie verschoben und die Konten sind als
leer zu sehen — die Datei lässt sich dann von Hand prüfen.

Zusätzlich legt das Tool vor jedem Update und vor jeder Wiederherstellung
automatisch eine Sicherung an und erstellt eine **tägliche Sicherung**. Ein
**Integritäts-Selbsttest** prüft die Sicherung auf Unversehrtheit. Beim Start
wird die neueste Sicherung geprüft; die Tagesübersicht warnt, wenn sie alt,
fehlend oder defekt ist.

Automatische Sicherungen werden standardmäßig **Windows-gebunden
verschlüsselt** gespeichert (`.zip.wenc`, AES-256-GCM mit `safeStorage`,
Option `backupEncryptAuto`). Das lässt sich in den Einstellungen abschalten;
manuelle Sicherungen mit Passwort (`.zip.enc`) bleiben davon unberührt.

Automatische Sicherungen lassen sich nach Anzahl, Alter und Gesamtgröße
aufbewahren. Die Regeln nach Alter und Gesamtgröße löschen **nur automatische
Sicherungen**, nicht manuell angelegte. Die Liste der Sicherungen lässt sich
exportieren.

Liegt der Sicherungsordner in einem **Cloud-Ordner** (OneDrive, Dropbox, …),
zeigt das Tool einen Hinweis, weil die Synchronisation Dateien sperren kann.
Gesperrte Dateien werden mit einer klaren Fehlermeldung gemeldet. Über
**Tray → Sicherung jetzt** lässt sich eine Sicherung direkt starten.

### Manuell

**Einstellungen → Sicherung, Papierkorb & Protokoll → Sicherung
anlegen.** Das Ergebnis ist eine ZIP-Datei im Ordner `sicherung/`, mit
Zeitstempel im Namen. Jede ZIP enthält ein `manifest.json` mit Größe
und SHA256 je Datei; beim Wiederherstellen wird zuerst geprüft.

> **Wichtig:** Die Sicherung enthält auch die `Local.dat` der Konten.
> Damit kann jeder das Konto übernehmen. **Nicht weitergeben.**

Mit dem Knopf **Ohne Profile** entsteht eine Sicherung nur mit den
Einstellungen. Sie enthält **keine** `Local.dat` und lässt sich deshalb
gefahrlos weitergeben oder in ein Ticket hängen. Zum Wiederherstellen
eigener Konten ist die vollständige Sicherung nötig.

Mit **Mit Passwort schützen** wird die ganze ZIP mit AES-256-GCM
verschlüsselt (Endung `.zip.enc`). Das Passwort wird nirgends
gespeichert — ohne es lässt sich die Sicherung nicht mehr öffnen. Es
muss zur Sicherheit zweimal eingegeben werden. Automatische Sicherungen
werden standardmäßig ohne Passwort Windows-gebunden verschlüsselt
(`.zip.wenc`, Option `backupEncryptAuto`). Wie viele automatische
Sicherungen behalten werden, steht in der Config (`backupAutoKeep`,
Standard 5).

Der **verschlüsselte Komplett-Export** sichert alle Daten (inklusive der
über `safeStorage` geschützten Geheimnisse) mit einem Passwort
(AES-256-GCM, Schlüssel über scrypt) und lässt sich über den Import wieder
einlesen. Dabei wird **kein fremdes Master-Passwort oder Schloss
übernommen**.

Über **Sicherungsordner wählen** lässt sich ein anderer Ordner
einstellen (z. B. OneDrive). Mit **Aus Datei …** lässt sich eine
Sicherung von einem USB-Stick oder aus einem anderen Ordner
zurückspielen. Im Feld **Nur ein Profil wiederherstellen** steht
standardmäßig „Alles"; wählst du dort eine `Local - ….dat`, wird nur
dieses Profil ersetzt und die Konten bleiben unberührt.

> **Wichtig:** Sichern und Wiederherstellen sind nur erlaubt, solange
> GW2 geschlossen ist. Eine laufende Sitzung schreibt `Local.dat`
> währenddessen und würde eine Wiederherstellung beim Beenden
> überschreiben.

### Wiederherstellen

**Sicherung wiederherstellen** — vor dem Wiederherstellen zeigt eine
**Vorschau** die betroffenen Dateien, Konten und geänderten Config-Schlüssel.
Danach werden Config und Konten auf den Stand der Sicherung gesetzt. Die
Spielzeit-Historie geht dabei nicht verloren.

### Papierkorb

Gelöschte Konten landen im Papierkorb und lassen sich wiederherstellen.
Beim endgültigen Löschen fragt das Tool, ob die Profildatei
mitgelöscht werden soll.

---

## Fehlersuche

### Das Tool startet GW2 nicht

1. Läuft GW2 schon? Ein zweiter Start wird abgelehnt.
2. Steht der **Pfad zu GW2** richtig? Er muss auf die `Gw2-64.exe`
   zeigen, mit vollständigem Pfad.
3. Ist die **Anmelde-Verzögerung** zu kurz? Sie muss mindestens
   5000 ms betragen.
4. Gibt es ein **Profil**? Wenn nein: GW2 einmal spielen und beenden.

### Die Anmeldung klappt nicht

Das Tool klickt den Anmelde-Knopf an einer **gemessenen Position** an.
Wenn GW2 sein Fenster woanders öffnet, passt die Position nicht mehr.

→ Einstellungen → Einrichtungsassistent → Schritt 4 → neu einmessen.

### Steam: „Es gibt ein Problem mit Steam" (Fehlercode 9999)

GW2 muss **über Steam** gestartet werden – startet man die EXE direkt,
fehlt die Steam-Anmeldung. Das Tool macht das automatisch, sobald beim
Konto (oder global) der Anbieter **Steam** gewählt ist:

- Steam wird bei Bedarf gestartet und abgewartet.
- GW2 startet über `steam.exe -applaunch <App-ID>`.
- Die App-ID steht in den Einstellungen (Standard `1284210`).

Läuft Steam als Administrator, startet das Tool **Blish HUD ebenfalls
erhöht** – sonst kann Blish nicht auf den GW2-Prozess zugreifen.

Zwei Einschränkungen kommen von Steam selbst:

- **Nur eine Instanz.** Steam startet ein Spiel nur einmal. Ein zweiter
  Start wird deshalb mit einem Hinweis abgelehnt.
- **Offline-Modus.** Ist Steam offline, schlägt die Anmeldung sicher fehl.
  Das Tool weist im Protokoll darauf hin.
- **Steam Cloud.** Sind Cloud-Daten für GW2 vorhanden, kann Steam die
  `Local.dat` überschreiben. Schalte Steam Cloud für GW2 aus, wenn die
  Konten erhalten bleiben sollen – das Tool warnt beim Start.

### „Ein Passwort ist hinterlegt – verschlüsselt mit deinem Windows-Konto"

Das ist der Normalfall, wenn die Windows-Verschlüsselung greift. Das
Passwort ist **nicht** im Klartext auf der Platte — aber jeder mit
Zugriff auf dein Windows-Konto kann es entschlüsseln.

Steht dort „**Auf diesem System ist keine Verschlüsselung verfügbar**“,
hängt das an der Windows-Anmeldung (z. B. ein Netzlaufwerk-Ordner).
Dann hilft nur die `Local.dat`-Anmeldung.

### Das Fenster ist weg

Mit dem Tray bleibt das Tool im Hintergrund laufen. **Tray-Symbol →
Fenster anzeigen.** Oder: das Tool einfach erneut starten — es bringt
das vorhandene Fenster nach vorne.

### Wo finde ich das Protokoll?

- **Tageprotokoll** — `automationsprotokoll-JJJJ-MM-TT.txt` im
  Datenordner. Wird nach 30 Tagen automatisch gelöscht.
- **Fehlerprotokoll** — `rendererfehler.log` im selben Ordner.

Beide lassen sich in den Einstellungen direkt ansehen.

### Ein Fehler ist passiert — wie melde ich ihn?

1. **Einstellungen → Info & Diagnose → Diagnose-Assistent** — prüft
   Konfiguration, Pfade, Blish HUD, API-Schlüssel, Schloss, Sicherungen,
   Login-Muster, Update-Stand und Speicherplatz und zeigt, was zu tun ist.
2. **Problem melden** öffnet ein vorausgefülltes, redigiertes GitHub-Issue
   (ohne Benutzerpfade und Geheimnisse). Die **Diagnose-ZIP** über
   *Sammelbericht (ZIP)* erzeugen und anhängen.
3. Alternativ **Diagnosebericht** kopieren oder speichern — Versionen, Pfade,
   Speichergrößen und die letzten Fehler, aber **keine Kontodaten**.

---

## Häufige Fragen

### Kann ich das Tool auf einen anderen Rechner kopieren?

Ja. Der ganze Ordner ist portabel. Kopierst du den kompletten Ordner,
gehen Config, Profile und Einstellungen mit. Die verschlüsselten
Passwörter sind an das **Windows-Konto** gebunden — auf einem anderen
Rechner lassen sie sich nicht entschlüsseln. Dann das Passwort neu
eintragen.

### Startet das Tool mehrere GW2-Instanzen gleichzeitig?

Nein — bewusst nicht. GW2 liest die `Local.dat` aus einem festen Ordner;
zwei Instanzen würden sich gegenseitig das Profil überschreiben. Das Tool
startet deshalb **ein Konto gleichzeitig**. Für ein anderes Konto gibt es
**Konto wechseln**: die laufende Instanz wird beendet, das Profil gesichert
und das andere Konto gestartet. Das ist in der Regel in wenigen Sekunden
erledigt.

Bei Steam kommt hinzu: Steam startet ein Spiel nur einmal. Ein zweiter
Start über Steam wird deshalb mit einem Hinweis abgelehnt.

### Aktualisiert sich das Tool selbst?

Beide Varianten können eine neue Version optional **automatisch im
Hintergrund herunterladen**. Die Installation startest du über **„Update
installieren“** im Tray oder in den Update-Einstellungen. Die portable EXE
wird beim Beenden ausgetauscht; die Setup-Version startet den Installer.
Ohne aktivierten automatischen Download lädst du Updates weiterhin manuell
aus dem Release.

### Wohin gehen die Daten?

Nirgendwohin. Es gibt keine Telemetrie und keine Server. Alles bleibt
lokal auf deinem Rechner.

### Kann ich GW2 ohne Blish HUD benutzen?

Ja. Blish ist komplett optional.

### Warum wird mein Fenster nach dem Start in den Vordergrund geholt?

Weil GW2 sonst im Hintergrund startet und man denkt, es passiert
nichts. Im Tray-Menü lässt sich das Verhalten anpassen.

---

## Für Entwickler

Der Code ist in Module aufgeteilt — siehe
[`docs/aufteilung.md`](docs/aufteilung.md).

```bash
npm install
npm start           # Start aus dem Quellcode
npm run check       # Typen, Sprachen, Lint, Struktur, Tests, Oberfläche
npm test            # nur Unit-Tests (schnell)
npm run test:coverage # Unit-Tests mit Mindestabdeckung (Lines 55, Branches 65, Functions 55)
npm run test:alles  # Unit- und Oberflächentests
npm run test:ui     # nur Oberflächentests
npm run lint        # eigener Linter
npm run test:built  # gebaute EXE 15 s starten und auf Fehler prüfen
npm run audit       # npm audit (high/critical)
npm run build:ci    # entpacktes Paket bauen (ohne Release)
npm run check:paket # app.asar prüfen
npm run build       # kompletter Build nach dist/
```

`npm run test:built` startet die gebaute EXE (ohne Argument die neueste
aus `release/` bzw. `dist/win-unpacked/`, oder mit Pfad:
`npm run test:built -- "<pfad zur exe>"`), lässt sie 15 Sekunden laufen
und beendet danach den ganzen Prozessbaum. Ein vorzeitiger Exit, ein
Startfehler oder eine Fehlermeldung im Log führen zu einem Exit-Code
ungleich 0; der Lauf ist zeitlich begrenzt und hängt nicht.

> **Wichtig:** `npm test` prüft nur den Quelltext. Die Oberflächentests
> (`pruefe-*.js`) laufen in `npm run test:ui` bzw. `npm run check` — sie
> starten dafür jeweils ein Electron-Fenster. Vor einem Release immer
> `npm run check` laufen lassen; ein datumsabhängiger Test ist sonst
> monatelang unbemerkt rot.

### Abhängigkeiten aktuell halten

`electron` bringt Chromium mit; Sicherheitslücken dort betreffen auch die
eingebetteten Webseiten. Mindestens quartalsweise:

```bash
npm outdated
npm install electron@latest
npm run check
```

### CI und Qualitätsprüfungen

- **CI und Windows-Matrix**: `.github/workflows/check.yml` läuft mit
  Node 22 und Electron 45 auf `windows-latest`. Neben `check` (Typprüfung,
  Sprachdateien, Lint, Unit-Tests, Testabdeckung, Oberflächentests) und
  `build` (Paket, `check:paket`, Smoke-Test, E2E, Screenshot-Vergleich) gibt
  es **`check-2022`** auf `windows-2022` mit denselben Prüfschritten wie
  `check`. Der Branch-Schutz für `main` verlangt `check`, `build` und
  `check-2022`.
- **E2E und Screenshot-Vergleich**: `tools/e2e-built.js` prüft im Build-Job
  Start, Schloss/Vault, Sicherung/Selbsttest, Einstellungen, Web-Navigation
  und Screenshot-Erzeugung der gebauten EXE; `--artefakte <ordner>` legt
  Screenshots, JSON-Ergebnis und Konsolenauszug ab. `tools/vergleiche-screenshots.js`
  erzeugt anschließend neue Screenshots in Temp und vergleicht Farbdifferenz
  und abweichende Pixel mit den Referenzen (`--artefakte` legt PNGs und Log
  ab). Schlägt der Build-Job fehl, lädt die CI `ci-artefakte/` als Artifact
  hoch (7 Tage).
- **Dependabot** (`.github/dependabot.yml`): hält npm-Pakete und
  GitHub Actions wöchentlich montags aktuell, gruppiert nach `electron`,
  `electron-builder`, `typescript` und `actions`, Commit-Präfix
  `chore(deps)`.
- **Audit** (`.github/workflows/audit.yml`): läuft wöchentlich und per
  `workflow_dispatch` auf Ubuntu mit Node 22, führt
  `npm audit --audit-level=high --package-lock-only` aus und schreibt das
  Ergebnis in die Step-Zusammenfassung. Kein Auto-Fix, kein Push.
- **Drittanbieter-Hinweise**: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
  wird über `build.files` in das Paket aufgenommen.

### Herkunft der Release-Dateien

Der Release-Workflow erstellt nach dem Build für `dist/*.exe`, `dist/*.zip`
und `dist/*.blockmap` GitHub-Build-Provenance-Attestations. Nach dem
Veröffentlichen läuft der **Release-Selbsttest** `tools/verify-release.js`:
Er prüft Asset-Namen des Releases, `SHA256SUMS.txt` gegen die GitHub-digests
und lokale Hashes, die Attestierungen (`gh attestation verify`) und die
Update-Logik mit den echten Release-Assets. Damit lässt sich prüfen, ob eine
Datei aus dem Release-Workflow dieses Repositories stammt:

```bash
gh attestation verify "<datei>" --repo FreakItOut/Guild-Wars-2-Tool-by-FreakItOut
```

Dafür wird die aktuelle GitHub CLI mit Anmeldung benötigt. Die Attestation
ersetzt weder den Abgleich mit `SHA256SUMS.txt` noch eine Codesignatur; sie
belegt die Herkunft des Build-Artefakts.

### Signierung

Der Build ist ohne Zertifikat unsigniert — Windows zeigt beim ersten Start
eine SmartScreen-Warnung. Die Prüfsummen stehen nach
`node tools/veroeffentliche.js` in `SHA256SUMS.txt`; zum Signieren
`CSC_LINK` und `CSC_KEY_PASSWORD` setzen und `npm run build:sign` nutzen.

### Nach dem Build

`npm run build` erzeugt die EXE-Dateien **und aktualisiert die
installierte Version** im Installationsordner der bereits installierten
Kopie (siehe `tools/aktualisiere-installiert.js`).

Das ist wichtig: Die installierte Version läuft nach einem Build
weiter. Ohne die Aktualisierung testet man die alte Kopie und wundert
sich, warum eine neue Funktion fehlt. Das ist mehrfach passiert.

Die **Nutzerdaten** (config.json, Profile, Protokolle) werden dabei
**nicht** angefasst.

Läuft das Programm noch, wird die Aktualisierung übersprungen — dann
muss das Fenster erst geschlossen werden.

### Struktur

| Ordner / Datei | Inhalt |
|---|---|
| `electron/` | Der Hauptprozess |
| `electron/main/` | Meldungen, Protokoll, Fenster |
| `electron/ipc/` | Die 85 IPC-Handler |
| `electron/config/` | Config lesen, schreiben, migrieren |
| `electron/launch/` | GW2 starten und beenden |
| `js/` | Der Renderer |
| `js/core/` | Zustand, Protokoll, Modals |
| `js/settings/` | Der Einstellungs-Dialog |
| `js/gemeinsam.js` | Gemeinsame Helfer für Renderer und Hauptprozess |
| `lang/` | `de.json` und `en.json` |
| `tools/` | Prüfungen, Build und Release |
| `tools/archiv/` | einmalige Umbau-Skripte (nicht mehr im Betrieb) |
| `tools/manuell/` | Die manuellen Tests (mit eyes fein) |
| `docs/` | Weiteres |

### Die manuellen Tests

Einige Dinge lassen sich nicht automatisch prüfen — das Aussehen, das
Timing, das Gefühl beim Bedienen. Dafür gibt es `tools/manuell/`:

```bash
npm run test:manuell
```

### Signierung

Der Build ist **nicht signiert**. Ein Zertifikat kommt über die
Umgebung:

- `CSC_LINK` — der Pfad zur `.pfx`-Datei
- `CSC_KEY_PASSWORD` — das Passwort dazu

```bash
npm run build:sign
```

Ohne diese beiden Variablen baut electron-builder eine **nicht
signierte** EXE. Windows fragt dann beim ersten Start nach einer
Bestätigung (SmartScreen). Der Schlüssel gehört **nicht** ins
Repository.

---

## Impressum

Guild Wars 2 Tool by FreakItOut ist ein Werkzeug für Guild Wars 2.
Guild Wars 2 ist ein Produkt von ArenaNet / NCsoft. Dieses Tool steht
in keiner Verbindung zu beiden.

---

## Lizenz

Dieses Projekt steht unter der **MIT-Lizenz**. Der vollständige Text
liegt in [LICENSE](LICENSE). Hinweise zu eingebundenen
Drittanbieter-Komponenten stehen in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

---

*Version 1.4.0*
