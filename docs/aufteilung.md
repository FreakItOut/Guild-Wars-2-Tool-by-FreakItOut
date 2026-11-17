# ============================================================
# Wie der Code aufgeteilt ist
# ============================================================

Die drei groessten Dateien des Hauptprozesses sind aufgeteilt. Vorher
stand alles in einer Datei - das war schwer zu lesen und Fehler waren
kaum zu finden.

| Datei | vorher | jetzt |
|-------|--------|-------|
| `electron/main.js` | 1422 | 707 (plus 3 Module) |
| `electron/ipc.js` | 1588 | 73 (plus 6 Module) |
| `electron/config.js` | 1257 | 188 (plus 7 Module) |

## Die Ordner

| Ordner | Inhalt |
|--------|--------|
| `electron/main/` | Meldungen, Protokoll, Fenster, Downloads |
| `electron/ipc/` | die IPC-Handler (85 Stueck) |
| `electron/config/` | die Config lesen, schreiben, migrieren |
| `electron/launch/` | GW2 starten und beenden |
| `electron/main/mini.js` | der Event-Timer als kleines Fenster |
| `electron/backup-krypto.js` | Sicherungen verschlüsseln (Stream) |
| `electron/update-logik.js` | Versionsvergleich und Asset-Auswahl |
| `electron/zip.js` | ZIP schreiben/lesen, auch streamend für Sicherungen |
| `js/core/` | der Zustand des Renderers |
| `js/settings/` | die Einstellungen des Renderers |

## Wie die Module miteinander reden

Die Module importieren sich **nicht** untereinander. Sonst entsteht ein
Knoten, in dem niemand mehr weiss, was wann geladen wird.

Stattdessen gibt es **einen gemeinsamen Zustand**:

- `electron/config.js` haelt `_g` - die Config-Module bekommen ihn
  ueber `registriere(g)`.
- `electron/launch.js` haelt `zustand` - die Launch-Module bekommen
  ihn ueber `registriere(zustand)`.
- `electron/ipc.js` haelt die Handler - die IPC-Module bekommen den
  Kontext ueber `registriere(ctx)`.
- `electron/main.js` haelt `mainWindow` und `launches` - die
  Main-Module bekommen sie ueber `registriere(ctx)`.

Die Fassade (`main.js`, `ipc.js`, `config.js`, `launch.js`) gibt alles
weiter. `require('./config')` funktioniert deshalb fuer den Rest des
Programms unveraendert.

## Ein Fang, der immer wieder zuschlaegt

Bei den Web-Reitern und in der Befehlspalette hat sich ein Knopf
lange nicht auf den Klick verlassen. Der Grund war nicht der Knopf,
sondern ein Aufruf daneben:

```js
knopf.addEventListener('pointerdown', (e) => {
  e.preventDefault();      // <- loescht alle weiteren Mausereignisse
  e.stopPropagation();     // <- unterdrueckt die Ereignisse fuer alle anderen
});
```

**Chromium loescht bei `preventDefault()` auf dem `pointerdown` die
weiteren Mausereignisse** — `mousedown`, `mouseup` und `click`
kommen dann nicht mehr. Der `click`-Handler lief also **nie**.

Auf manchen Rechnern kam noch ein `pointerdown` an (dort funktionierte
es), auf anderen nicht (dort passierte gar nichts).

**Die Regel:**

- `preventDefault()` auf `pointerdown`/`mousedown` **nicht** verwenden.
- `stopPropagation()` **nicht** auf dem Knopf — damit sieht der
  Notnagel (das Overlay) den Klick nicht.
- Stattdessen: auf `click` reagieren. Das Ereignis kommt garantiert.
- Und **immer** eine zweite Absicherung einbauen: das Overlay fängt
  jeden Klick ab, der nicht auf das Eingabefeld oder einen Eintrag
  geht.

## Die Befehlspalette ist ein eigenes Fenster

Die Palette war zuerst ein Overlay im Hauptfenster. Trotz der
Absicherung kam der Klick des Nutzers nicht an.

**Der Grund:** Ein Overlay liegt im selben Layer wie der Rest. Ein
`<webview>` darunter (oder ein anderes Element) kann den Klick
abfangen — auch wenn es sichtbar ist. Und sichtbar heisst nicht
anklickbar.

Deshalb ist die Palette jetzt ein **eigenes Fenster**:

| Datei | Inhalt |
|---|---|
| `electron/main/palette.js` | das Fenster (Hauptprozess) |
| `electron/main/palette.html` | die Oberfläche |
| `electron/main/palette-fenster.js` | die Anzeige |
| `js/befehlspalette.js` | die Liste im Hauptfenster |

Das Fenster liegt immer oben (`alwaysOnTop`) und bekommt den Fokus
(`setFocusable`). Die Liste rechnet weiterhin das **Hauptfenster** —
es kennt den Zustand (`config`, `WEB_TABS`). Die beiden Fenster
kommunizieren über den Hauptprozess.

**Wichtig:** Das Skript im Fenster (`palette-fenster.js`) darf **kein
`require`** benutzen. Das Fenster läuft mit `nodeIntegration: false`.
Ein `require('electron')` dort bringt die ganze Datei zum Absturz —
und der Knopf bekommt nie seinen Handler.

## Wie man die Module neu aufteilt

Die Skripte fuer den Umbau liegen heute in `tools/archiv/` - die
Aufteilung ist abgeschlossen. Wer sie wieder braucht, findet den
Stand in der Git-Historie (Ausgangsstand 1.1.2).

| Datei | Aufgabe |
|---|---|
| `tools/check-module.js` | prueft die heutige Struktur (Requires, IPC, Fassade) |
| `tools/check-paket.js` | prueft die gebaute `app.asar` |
| `tools/veroeffentliche.js` | kopiert die portable EXE nach `release/` |
| `tools/veroeffentliche-github.js` | sammelt alle Artefakte und laedt sie hoch |

## Die Pruefungen

```
npm run check:module
```

prueft alles, was beim Aufteilen schiefgehen kann:

- die Pfade der Requires
- die Importe der Config-Module
- doppelt registrierte IPC-Handler
- alle 85 IPC-Handler vorhanden
- die Namen in den Modulen des Hauptprozesses
- die Verdrahtung in `main.js`

Ein fehlender Import faellt sonst erst zur Laufzeit auf - dann ist
"x is not defined" die Fehlermeldung und der Stack zeigt in die
falsche Datei.

## Bauen

```
npm run build        # komplett: pruefen, bauen, nach release/ kopieren
npm run build:ci     # nur das entpackte Paket (fuer die CI)
npm run check:paket  # prueft dist/win-unpacked/resources/app.asar
```

Wichtig: `electron-builder --win` beendet sich in manchen
Umgebungen ohne Meldung - der Build passiert dann nicht. Der Weg, der
funktioniert, ist der Aufruf der Bibliothek direkt (siehe
`tools/baue.js`).

## Veroeffentlichen

```
node tools/veroeffentliche-github.js --trocken    # nur zeigen, was kommt
node tools/veroeffentliche-github.js              # nach publish/ sammeln
node tools/veroeffentliche-github.js --hochladen  # gh release create/upload
```

Der Ordner `publish/v<version>/` ist reines Staging: Portable EXE,
Installer, ZIP, `latest.yml`, `.blockmap` und `SHA256SUMS.txt`. Er
wird nicht ins Repository aufgenommen. `release/` bleibt der
Arbeitsordner der portablen Installation - dort liegen auch die
Nutzerdaten, die niemals hochgeladen werden.

## Updates

`electron/update.js` liest die GitHub-Releases-API. Es gibt keine
Laufzeit-Abhaengigkeit (kein `electron-updater`) - die App wird
weiterhin ohne `node_modules` ausgeliefert.

- Die Pruefung laeuft nach einer Minute und dann alle sechs Stunden.
- Die portable EXE landet neben der laufenden EXE; ein kleines
  `cmd`-Skript wartet auf das Prozessende, tauscht die Datei und
  startet das Tool neu.
- Der Setup-Installer wird gestartet.
- Die Pruefsumme kommt aus dem `digest`-Feld der API oder aus
  `SHA256SUMS.txt`; stimmt sie nicht, wird die Datei geloescht.

## Sicherungen

`electron/backup.js` schreibt ein `manifest.json` mit Groesse und
SHA256 je Datei in jede ZIP. Beim Wiederherstellen wird zuerst das
Manifest geprueft - erst danach wird geschrieben.

`electron/backup-krypto.js` verschluesselt die ganze ZIP optional mit
AES-256-GCM (Schluessel ueber scrypt). Das Passwort wird nirgends
gespeichert.

