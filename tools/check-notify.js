// ============================================================
// Prueft die Desktop-Benachrichtigung in der echten Anwendung
// ============================================================
// Laedt das Hauptmodul der Anwendung (wie electron . es tut) und
// ruft danach die Benachrichtigung ueber die IPC-Schnittstelle auf.
const { app, BrowserWindow } = require('electron');

app.commandLine.appendSwitch('enable-logging');

require('../electron/main.js');

app.whenReady().then(() => {
  setTimeout(async () => {
    const fenster = BrowserWindow.getAllWindows()[0];
    if (!fenster) {
      console.log('NOTIFY: kein Fenster gefunden');
      app.exit(1);
      return;
    }
    try {
      const roh = await fenster.webContents.executeJavaScript(
        `window.api.notify('Test', 'Pruefung der Benachrichtigung').then(x => JSON.stringify(x)).catch(e => 'FEHLER: ' + e.message)`);
      console.log('NOTIFY-ERGEBNIS: ' + roh);
    } catch (e) {
      console.log('NOTIFY-FEHLER: ' + e.message);
    }
    // Zustand der Anmeldung pruefen (Zwischenstatus "login")
    try {
      const zustand = await fenster.webContents.executeJavaScript(
        `JSON.stringify({ zeigeMeldung: typeof zeigeMeldung, notificationsAktiv: typeof benachrichtigungenAktiv === 'function' ? benachrichtigungenAktiv() : null, planTimer: typeof startePlanAktualisierung, spawnTimer: typeof starteSpawnPruefung, tabs: document.querySelectorAll('#webTabs > section').length })`);
      console.log('ZUSTAND: ' + zustand);
    } catch (e) {
      console.log('ZUSTAND-FEHLER: ' + e.message);
    }
    setTimeout(() => app.exit(0), 500);
  }, 4000);
});
