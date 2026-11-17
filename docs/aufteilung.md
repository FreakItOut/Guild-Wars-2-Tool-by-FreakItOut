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

Jeder Schnitt liest immer aus dem **Original** - nicht aus der
aktuellen Datei. Sonst entsteht Muell (die Fassade wird zerschnitten).

```
node tools/config-neu-bauen.js   # die Config aufteilen
node tools/ipc-neu-bauen.js      # die IPC-Handler aufteilen
node tools/main-neu-bauen.js     # den Hauptprozess aufteilen
```

Die Originale liegen im Temp-Ordner:

- `%TEMP%\config.js.bak`
- `%TEMP%\ipc-original.js`
- `%TEMP%\main-original.js`

Fehlt eines, wird es aus dem letzten Build geholt
(`tools/*-original-sichern.js`).

### Die Feinheiten

Manche Korrekturen kann der Schnitt nicht liefern - sie liegen mitten
in einer Funktion. Deshalb steht jede davon in `tools/feinheiten.js`.
Dieses Skript laeuft nach **jedem** Neuaufbau mit.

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
node tools/baue.js
```

Wichtig: Der Befehl `electron-builder --win` beendet sich in manchen
Umgebungen ohne Meldung - der Build passiert dann nicht. Der Weg, der
funktioniert, ist der Aufruf der Bibliothek direkt (siehe
`tools/baue.js`).

Danach `node tools/veroeffentliche.js` - das kopiert die Dateien nach
`release/` und schreibt die Pruefsummen.
