// ============================================================
// Einstellungen: Modal, Startargumente, Einmessen, Theme
// ============================================================
// Teildatei von renderer.js. Die Dateien teilen sich den globalen
// Scope, deshalb keine Modul-Imports noetig - die Ladereihenfolge
// steht in index.html.

// Die Auswahllisten fuer Sicherung und Papierkorb fuellen.
//
// Wichtig: Electron hat KEIN prompt() - es wirft "prompt() is not
// supported". Vorher stand die Auswahl in einem Textfenster, das
// nie erscheinte: der Papierkorb war tot (ein geloeschtes Konto
// war nicht wiederherstellbar) und die Sicherung konnte nicht
// zurueckgespielt werden. Jetzt steht die Auswahl im Listenfeld.
// Den Namen einer Sicherung kuerzen.
//
// Wichtig: der volle Name ("2026-10-22T13-05-00") war so lang, dass
// das Auswahlfeld die Spalte sprengte und die Knoepfe daneben ueber
// den Rahmen des Abschnitts geschoben wurden.
