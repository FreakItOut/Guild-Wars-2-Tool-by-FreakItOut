// ============================================================
// Rundgang: reine Schrittfolge (ohne DOM)
// ============================================================
const TOUR_SCHRITTE = [
  { titelKey: 'tour.step1Title', textKey: 'tour.step1Text' },
  { titelKey: 'tour.step2Title', textKey: 'tour.step2Text' },
  { titelKey: 'tour.step3Title', textKey: 'tour.step3Text' },
  { titelKey: 'tour.step4Title', textKey: 'tour.step4Text' },
];

function tourSchrittNormalisieren(index) {
  const n = Number(index);
  if (!Number.isInteger(n)) return 0;
  return Math.min(TOUR_SCHRITTE.length - 1, Math.max(0, n));
}

function tourSollStarten(cfg, offeneDialoge, gesperrt) {
  if (gesperrt === true) return false;
  if (!cfg || typeof cfg !== 'object') return false;
  if (cfg.setupDone !== true || cfg.tourDone === true) return false;
  if (Number(offeneDialoge) > 0) return false;
  return true;
}

if (typeof window !== 'undefined') {
  /* __exportiert */
  window.TOUR_SCHRITTE = TOUR_SCHRITTE;
  window.tourSchrittNormalisieren = tourSchrittNormalisieren;
  window.tourSollStarten = tourSollStarten;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { TOUR_SCHRITTE, tourSchrittNormalisieren, tourSollStarten };
}
