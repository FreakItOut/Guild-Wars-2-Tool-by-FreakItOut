// ============================================================
// Das Profil (Local.dat) sichern
// ============================================================
// Beim Beenden wird das Local.dat von GW2 als Profil des Kontos
// abgelegt. Ohne dieses Profil kann sich das Konto nicht mehr
// anmelden.
const fs = require('fs');
const { copyChecked, profilOhneKonto, speichereKonto } = require('../config');
const { tMain } = require('../i18n');
const { groesseText } = require('../../js/gemeinsam.js');

/**
 * Die Profil-Funktion registrieren.
 *
 * @param {object} zustand der gemeinsame Zustand (siehe zustand.js)
 * @returns {object} die Funktionen fuer die anderen Module
 */
function registriere(zustand) {
  const ctx = zustand.ctx;
  const { logToRenderer } = ctx;

  // Das Profil sichern.
  //
  // Sicherheitsnetz: Legt GW2 eine neue, deutlich kleinere Local.dat
  // an, fehlt darin der gespeicherte Account - eine frische Datei
  // ohne Konto ist rund ein Drittel so gross wie eine mit Konto. In
  // dem Fall wird das vorhandene Profil behalten: ein etwas
  // veraltetes Profil ist harmlos, ein kontofreies nicht.
  //
  // Asynchron: das Kopieren der 65 MB dauert eine Weile. Wahrend
  // dessen darf der Hauptprozess nicht blockiert sein - die
  // Oberflaege, das Tray und die Fensterfuehrung bleiben sonst
  // sekundenlang stehen.
  async function speichereProfil(accountId, ld, pp, cfg, acc, wann) {
    let neu = 0;
    try { neu = fs.statSync(ld).size; } catch (e) { return { ok: false }; }
    let alt = 0;
    try { alt = fs.statSync(pp).size; } catch (e) { /* die alte Datei darf fehlen */ }
    if (profilOhneKonto(neu, alt)) {
      logToRenderer(accountId, tMain('profile.notOverwritten')
        .replace('{neu}', groesseText(neu))
        .replace('{alt}', groesseText(alt)));
      // Wichtig: hier muss abgebrochen werden. Ohne diese Rueckgabe
      // lief der Code weiter und schrieb die kontofreie Datei doch
      // ueber das Profil - genau der Fehler, den die Warnung
      // verhindern soll.
      return { ok: false, kontofrei: true };
    }
    // Die VORHERige Fassung als Sicherung behalten - und zwar BEVOR
    // das neue Profil geschrieben wird.
    //
    // Wichtig: vorher wurde die Sicherung nach dem Kopieren angelegt
    // und zwar aus der NEUEN Datei. Sie war damit ein Duplikat des
    // aktuellen Stands und als Ruecksprungpunkt wertlos. Bei einem
    // Absturz mitten im Kopieren war das Original damit auch weg.
    try {
      if (fs.existsSync(pp) && fs.statSync(pp).size > 0) {
        if (fs.existsSync(pp + '.bak')) fs.unlinkSync(pp + '.bak');
        fs.copyFileSync(pp, pp + '.bak');
      }
    } catch (e) { /* die Sicherung ist nur ein Extra */ }

    const cp = await copyChecked(ld, pp, 8, true);
    if (!cp.ok) {
      logToRenderer(accountId, tMain('err.profileSaveFailed') + ' ' + cp.error);
      return { ok: false, error: cp.error };
    }
    if (cp.unveraendert) {
      logToRenderer(accountId, tMain('profile.unchanged'));
    } else {
      logToRenderer(accountId, tMain('profile.savedAfter').replace('{wann}', wann).replace('{size}', cp.size));
    }
    // Die Groesse merken. Die Konto-Karte zeigt sie an - so sieht man
    // auf einen Blick, welche Konten ueberhaupt ein Profil haben.
    try { speichereKonto(accountId, { profileSize: cp.size, profileSavedAt: new Date().toISOString() }); } catch (e) { /* die Groesse ist nur Kosmetik */ }
    return { ok: true, size: cp.size };
  }

  // In den Zustand legen, damit die anderen Module sie nutzen koennen.
  zustand.speichereProfil = speichereProfil;

  return { speichereProfil };
}

module.exports = { registriere };
