# Archiv: einmalige Umbau-Skripte

Diese Skripte gehoerten zu den Umbauten der grossen Dateien
(`main.js`, `ipc.js`, `config.js`, `launch.js`, `settings.js`,
`core.js`). Sie lesen aus einem Originalstand und schreiben die
aufgeteilten Module neu.

Sie sind **nicht** Teil des Builds und werden nicht mehr gebraucht:

- Die Aufteilung ist abgeschlossen.
- `tools/check-module.js` prueft den heutigen Stand.
- Die Originale lagen nur im Temp-Ordner (`%TEMP%\main-original.js` …)
  und sind dort laengst weg.

Aufbewahrt werden sie nur, damit man nachvollziehen kann, wie die
Aufteilung entstanden ist. Wer sie wieder braucht, findet den Stand in
der Git-Historie (Ausgangsstand 1.1.2).
