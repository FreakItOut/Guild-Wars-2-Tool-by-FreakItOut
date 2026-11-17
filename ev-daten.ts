// ============================================================
// Typen fuer die Eventdaten
// ============================================================

/** Art eines Ereignisses. */
export type EvTyp =
  | 'Welt-Boss'
  | 'Meta-Event'
  | 'Öffentliche Instanz'
  | 'Invasion'
  | 'Fraktalüberfall'
  | 'Konvergenz'
  | 'Abenteuer';

/** Ein Ereignis mit festem Zeitplan. */
export interface EvEintrag {
  /** Anzeigename auf Deutsch (aus dem deutschen GW2-Wiki). */
  de: string;
  /** Anzeigename auf Englisch (aus dem englischen GW2-Wiki). */
  en: string;
  /** Zone auf Deutsch (GW2-Karten-API, deutsche Sprachfassung). */
  zone: string;
  /** Zone auf Englisch (GW2-Karten-API, englische Sprachfassung). */
  zoneEn: string;
  /** Wegpunkt-Code zum Kopieren, oder null. */
  wp: string | null;
  /** Art des Ereignisses. */
  typ: EvTyp;
  /** Erweiterung, in der das Ereignis eingefuehrt wurde. */
  exp: string;
  /** Zyklus in Minuten, oder null bei Ereignissen ohne festen Plan. */
  cycle: number | null;
  /** Versatz zum Zyklusbeginn in Minuten. */
  offset: number | null;
  /**
   * Sonderfall: feste Spawn-Minuten seit Mitternacht UTC.
   *
   * Wichtig: nicht alle Ereignisse laufen im Gleit-Fenster
   * (offset + n * cycle). Der GuildJen-Endpunkt liefert fuer die
   * Ereignisse ohne festen Zyklus (Tequatl, Karka Queen, Triple
   * Trouble, Jade Maw) stattdessen eine Liste fester Minuten.
   *
   * Ohne diese Liste bekamen sie "cycle: null" - sie standen dauerhaft
   * auf "kein fester Zeitplan" und wurden nie gemeldet.
   */
  custom?: number[] | null;
  /** Dauer in Minuten. */
  dauer: number | null;
  /** Schluessel fuer den Abgleich mit dem Zeitplan des GuildJen-Endpunkts. */
  key: string;
}

/** Alle Ereignisse mit Zeitplan. */
export const EV_DATEN: EvEintrag[] = [
{ de: 'Schatten-Behemoth', en: 'Shadow Behemoth', zone: 'Königintal', zoneEn: 'Queensdale', wp: '[&BPcAAA=]', typ: 'Welt-Boss', exp: 'Core', cycle: 120, offset: 105, dauer: 15, key: 'Shadow Behemoth|Queensdale' },
{ de: 'Feuer-Elementar', en: 'Fire Elemental', zone: 'Provinz Metrica', zoneEn: 'Metrica Province', wp: '[&BEcAAA=]', typ: 'Welt-Boss', exp: 'Core', cycle: 120, offset: 45, dauer: 15, key: 'Fire Elemental|Metrica Province' },
{ de: 'Svanir-Schamane', en: 'Svanir Shaman Chief', zone: 'Wanderer-Hügel', zoneEn: 'Wayfarer Foothills', wp: '[&BMIDAAA=]', typ: 'Welt-Boss', exp: 'Core', cycle: 120, offset: 15, dauer: 15, key: 'Svanir Shaman Chief|Wayfarer Foothills' },
{ de: 'Großer Dschungelwurm', en: 'Great Jungle Wurm', zone: 'Caledon-Wald', zoneEn: 'Caledon Forest', wp: '[&BEEFAAA=]', typ: 'Welt-Boss', exp: 'Core', cycle: 120, offset: 75, dauer: 15, key: 'Great Jungle Wurm|Caledon Forest' },
{ de: 'Modniir Ulgoth', en: 'Modniir Ulgoth', zone: 'Harathi-Hinterland', zoneEn: 'Harathi Hinterlands', wp: '[&BLAAAAA=]', typ: 'Welt-Boss', exp: 'Core', cycle: 180, offset: 90, dauer: 15, key: 'Modniir Ulgoth|Harathi Hinterlands' },
{ de: 'Inquestur-Golem Typ II', en: 'Golem Mark II', zone: 'Mahlstromgipfel', zoneEn: 'Mount Maelstrom', wp: '[&BNQCAAA=]', typ: 'Welt-Boss', exp: 'Core', cycle: 180, offset: 120, dauer: 15, key: 'Inquest Golem Mark II|Mount Maelstrom' },
{ de: 'Der Zerschmetterer', en: 'The Shatterer', zone: 'Flammenkamm-Steppe', zoneEn: 'Blazeridge Steppes', wp: '[&BE4DAAA=]', typ: 'Welt-Boss', exp: 'Core', cycle: 180, offset: 60, dauer: 15, key: 'The Shatterer|Blazeridge Steppes' },
{ de: 'Admiral Taidha Covington', en: 'Admiral Taidha Covington', zone: 'Blutstrom-Küste', zoneEn: 'Bloodtide Coast', wp: '[&BKgBAAA=]', typ: 'Welt-Boss', exp: 'Core', cycle: 180, offset: 0, dauer: 10, key: 'Admiral Taidha Covington|Bloodtide Coast' },
{ de: 'Klaue von Jormag', en: 'Claw of Jormag', zone: 'Eisklamm-Sund', zoneEn: 'Frostgorge Sound', wp: '[&BHoCAAA=]', typ: 'Welt-Boss', exp: 'Core', cycle: 180, offset: 150, dauer: 30, key: 'Claw of Jormag|Frostgorge Sound' },
{ de: 'Tequatl der Sonnenlose', en: 'Tequatl the Sunless', zone: 'Funkenschwärmersumpf', zoneEn: 'Sparkfly Fen', wp: '[&BNABAAA=]', typ: 'Welt-Boss', exp: 'Core', cycle: null, offset: null, custom: [0, 180, 420, 690, 960, 1140], dauer: 30, key: 'Tequatl the Sunless|Sparkfly Fen' },
{ de: 'Karka-Königin', en: 'Karka Queen', zone: 'Südlicht-Bucht', zoneEn: 'Southsun Cove', wp: '[&BNUGAAA=]', typ: 'Welt-Boss', exp: 'Core', cycle: null, offset: null, custom: [120, 360, 630, 900, 1080, 1380], dauer: 30, key: 'Karka Queen|Southsun Cove' },
{ de: 'Dreifacher Wurm', en: 'Triple Trouble Wurm', zone: 'Blutstrom-Küste', zoneEn: 'Bloodtide Coast', wp: '[&BKoBAAA=]', typ: 'Welt-Boss', exp: 'Core', cycle: null, offset: null, custom: [60, 240, 480, 750, 1020, 1200], dauer: 60, key: 'Triple Trouble Wurm|Bloodtide Coast' },
{ de: 'Megadestroyer', en: 'Megadestroyer', zone: 'Mahlstromgipfel', zoneEn: 'Mount Maelstrom', wp: '[&BM0CAAA=]', typ: 'Welt-Boss', exp: 'Core', cycle: 180, offset: 30, dauer: 15, key: 'Megadestroyer|Mount Maelstrom' },
{ de: 'Ley-Linien-Anomalie', en: 'Timberline Falls', zone: 'Baumgrenzen-Fälle', zoneEn: 'Timberline Falls', wp: '[&BEwCAAA=]', typ: 'Meta-Event', exp: 'Core', cycle: 360, offset: 20, dauer: 20, key: 'Ley-Line Anomaly|Timberline Falls' },
{ de: 'Ley-Linien-Anomalie', en: 'Iron Marches', zone: 'Eisenmark', zoneEn: 'Iron Marches', wp: '[&BOcBAAA=]', typ: 'Meta-Event', exp: 'Core', cycle: 360, offset: 140, dauer: 20, key: 'Ley-Line Anomaly|Iron Marches' },
{ de: 'Ley-Linien-Anomalie', en: 'Gendarran Fields', zone: 'Gendarran-Felder', zoneEn: 'Gendarran Fields', wp: '[&BO0AAAA=]', typ: 'Meta-Event', exp: 'Core', cycle: 360, offset: 260, dauer: 20, key: 'Ley-Line Anomaly|Gendarran Fields' },
{ de: 'Fraktalüberfall', en: 'Snowden Drifts', zone: 'Schneekuhlenhöhen', zoneEn: 'Snowden Drifts', wp: '[&BLQAAAA=]', typ: 'Fraktalüberfall', exp: 'Core', cycle: 240, offset: 180, dauer: 15, key: 'Fractal Incursion|Snowden Drifts' },
{ de: 'Fraktalüberfall', en: 'Diessa Plateau', zone: 'Diessa-Plateau', zoneEn: 'Diessa Plateau', wp: '[&BN0AAAA=]', typ: 'Fraktalüberfall', exp: 'Core', cycle: 240, offset: 60, dauer: 15, key: 'Fractal Incursion|Diessa Plateau' },
{ de: 'Fraktalüberfall', en: 'Kessex Hills', zone: 'Kessex-Hügel', zoneEn: 'Kessex Hills', wp: '[&BBIAAAA=]', typ: 'Fraktalüberfall', exp: 'Core', cycle: 240, offset: 0, dauer: 15, key: 'Fractal Incursion|Kessex Hills' },
{ de: 'Fraktalüberfall', en: 'Brisban Wildlands', zone: 'Brisban-Wildnis', zoneEn: 'Brisban Wildlands', wp: '[&BHUAAAA=]', typ: 'Fraktalüberfall', exp: 'Core', cycle: 240, offset: 120, dauer: 15, key: 'Fractal Incursion|Brisban Wildlands' },
{ de: 'Die Verdrehte Marionette (Öffentlich)', en: 'Twisted Marionette', zone: 'Auge des Nordens', zoneEn: 'Eye of the North', wp: '[&BAkMAAA=]', typ: 'Öffentliche Instanz', exp: 'Living Stream 1', cycle: 120, offset: 0, dauer: 20, key: 'Twisted Marionette|Eye of the North' },
{ de: 'Die Schlacht um Löwenstein (Öffentlich)', en: 'Battle For Lion\'s Arch', zone: 'Auge des Nordens', zoneEn: 'Eye of the North', wp: '[&BAkMAAA=]', typ: 'Öffentliche Instanz', exp: 'Living Stream 1', cycle: 120, offset: 30, dauer: 15, key: 'Battle for Lion\'s Arch|Eye of the North' },
{ de: 'Turm der Albträume (Öffentlich)', en: 'Tower of Nightmares', zone: 'Auge des Nordens', zoneEn: 'Eye of the North', wp: '[&BAkMAAA=]', typ: 'Öffentliche Instanz', exp: 'Living Stream 1', cycle: 120, offset: 90, dauer: 15, key: 'Tower of Nightmares|Eye of the North' },
{ de: 'Besiegt Scarlets Diener', en: 'Defeat Scarlet\'s minions', zone: 'Gendarran-Felder', zoneEn: 'Gendarran Fields', wp: '[&BOQAAAA=]', typ: 'Invasion', exp: 'Living Stream 1', cycle: 120, offset: 60, dauer: 15, key: 'Scarlet\'s Invasion|Gendarran Fields' },
{ de: 'Sandsturm!', en: 'Sandstorm', zone: 'Trockenkuppe', zoneEn: 'Dry Top', wp: '[&BIAHAAA=]', typ: 'Meta-Event', exp: 'Living Stream 2', cycle: 60, offset: 40, dauer: 20, key: 'Sandstorm!|Dry Top' },
{ de: 'Nachtbosse', en: 'Night Bosses', zone: 'Grasgrüne Schwelle', zoneEn: 'Verdant Brink', wp: '[&BAgIAAA=]', typ: 'Meta-Event', exp: 'Heart of Thorns', cycle: 120, offset: 10, dauer: 20, key: 'Night Bosses|Verdant Brink' },
{ de: 'Rankenkrake', en: 'Battle in Tarir (Octovine)', zone: 'Güldener Talkessel', zoneEn: 'Auric Basin', wp: '[&BAIIAAA=]', typ: 'Meta-Event', exp: 'Heart of Thorns', cycle: 120, offset: 60, dauer: 20, key: 'Octovine (Battle in Tarir)|Auric Basin' },
{ de: 'Chak-Potentat', en: 'King of the Jungle (Chak Gerent)', zone: 'Verschlungene Tiefen', zoneEn: 'Tangled Depths', wp: '[&BPUHAAA=]', typ: 'Meta-Event', exp: 'Heart of Thorns', cycle: 120, offset: 30, dauer: 20, key: 'Chak Gerent|Tangled Depths' },
{ de: 'Start des Angriffs', en: 'Start advancing on the Blighting Towers', zone: 'Widerstand des Drachen', zoneEn: 'Dragon\'s Stand', wp: '[&BBAIAAA=]', typ: 'Meta-Event', exp: 'Heart of Thorns', cycle: 120, offset: 90, dauer: 60, key: 'Dragon\'s Stand|Dragon\'s Stand' },
{ de: 'Norans Heimstatt', en: 'Noran\'s Homestead', zone: 'Doric-See', zoneEn: 'Lake Doric', wp: '[&BK8JAAA=]', typ: 'Meta-Event', exp: 'Living Stream 3', cycle: 120, offset: 30, dauer: 30, key: 'Noran\'s Homestead|Lake Doric' },
{ de: 'Neulehmwald', en: 'New Loamhurst', zone: 'Doric-See', zoneEn: 'Lake Doric', wp: '[&BLQJAAA=]', typ: 'Meta-Event', exp: 'Living Stream 3', cycle: 120, offset: 105, dauer: 45, key: 'New Loamhurst|Lake Doric' },
{ de: 'Saidras Hafen', en: 'Saidra\'s Haven', zone: 'Doric-See', zoneEn: 'Lake Doric', wp: '[&BK0JAAA=]', typ: 'Meta-Event', exp: 'Living Stream 3', cycle: 120, offset: 60, dauer: 45, key: 'Saidra\'s Haven|Lake Doric' },
{ de: 'Runde 1 bis 3', en: 'Rounds 1 to 3', zone: 'Kristalloase', zoneEn: 'Crystal Oasis', wp: '[&BLsKAAA=]', typ: 'Meta-Event', exp: 'Path of Fire', cycle: 120, offset: 5, dauer: 15, key: 'Casino Blitz|Crystal Oasis' },
{ de: 'Vergrabene Schätze', en: 'Buried Treasure', zone: 'Wüsten-Hochland', zoneEn: 'Desert Highlands', wp: '[&BGsKAAA=]', typ: 'Meta-Event', exp: 'Path of Fire', cycle: 120, offset: 60, dauer: 20, key: 'Buried Treasure|Desert Highlands' },
{ de: 'Fels der Weissagung', en: 'The Path to Ascension: Augury Rock', zone: 'Elon-Flusslande', zoneEn: 'Elon Riverlands', wp: '[&BFMKAAA=]', typ: 'Meta-Event', exp: 'Path of Fire', cycle: 120, offset: 90, dauer: 25, key: 'Path to Ascension|Elon Riverlands' },
{ de: 'Aufstand der Junundu', en: 'Junundu Rising', zone: 'Das Ödland', zoneEn: 'The Desolation', wp: '[&BMEKAAA=]', typ: 'Meta-Event', exp: 'Path of Fire', cycle: 60, offset: 30, dauer: 20, key: 'Junundu Rising|The Desolation' },
{ de: 'Schlünde der Qual', en: 'Maws of Torment', zone: 'Das Ödland', zoneEn: 'The Desolation', wp: '[&BKMKAAA=]', typ: 'Meta-Event', exp: 'Path of Fire', cycle: 120, offset: 60, dauer: 20, key: 'Maws of Torment|The Desolation' },
{ de: 'Im Feuer geschmiedet', en: 'Forged with Fire', zone: 'Domäne Vaabi', zoneEn: 'Domain of Vabbi', wp: '[&BO0KAAA=]', typ: 'Meta-Event', exp: 'Path of Fire', cycle: 60, offset: 0, dauer: 30, key: 'Forged with Fire|Domain of Vabbi' },
{ de: 'Zorn der Schlangen', en: 'Serpents\' Ire', zone: 'Domäne Vaabi', zoneEn: 'Domain of Vabbi', wp: '[&BHQKAAA=]', typ: 'Meta-Event', exp: 'Path of Fire', cycle: 120, offset: 30, dauer: 30, key: 'Serpents\' Ire|Domain of Vabbi' },
{ de: 'Palawadan', en: 'Palawadan', zone: 'Domäne Istan', zoneEn: 'Domain of Istan', wp: '[&BAkLAAA=]', typ: 'Meta-Event', exp: 'Living Stream 4', cycle: 120, offset: 105, dauer: 30, key: 'Palawadan|Domain of Istan' },
{ de: 'Feste Donnerkopf', en: 'Thunderhead Keep', zone: 'Donnerkopf-Gipfel', zoneEn: 'Thunderhead Peaks', wp: '[&BLsLAAA=]', typ: 'Meta-Event', exp: 'Living Stream 4', cycle: 120, offset: 105, dauer: 20, key: 'Thunderhead Keep|Thunderhead Peaks' },
{ de: 'Öl auf dem Eis', en: 'The Oil Floes', zone: 'Donnerkopf-Gipfel', zoneEn: 'Thunderhead Peaks', wp: '[&BKYLAAA=]', typ: 'Meta-Event', exp: 'Living Stream 4', cycle: 120, offset: 45, dauer: 20, key: 'The Oil Floes|Thunderhead Peaks' },
{ de: 'Eskorte', en: 'Escorts', zone: 'Jahai-Klippen', zoneEn: 'Jahai Bluffs', wp: '[&BIMLAAA=]', typ: 'Meta-Event', exp: 'Living Stream 4', cycle: 120, offset: 60, dauer: 15, key: 'Dangerous Prey|Jahai Bluffs' },
{ de: 'Zerschmetterer', en: 'Death-Branded Shatterer', zone: 'Jahai-Klippen', zoneEn: 'Jahai Bluffs', wp: '[&BJMLAAA=]', typ: 'Meta-Event', exp: 'Living Stream 4', cycle: 120, offset: 75, dauer: 15, key: 'Death-Branded Shatterer|Jahai Bluffs' },
{ de: 'Flammenabbild', en: 'Effigy', zone: 'Grothmar-Tal', zoneEn: 'Grothmar Valley', wp: '[&BA4MAAA=]', typ: 'Meta-Event', exp: 'Icebrood Saga', cycle: 120, offset: 10, dauer: 15, key: 'Sacred Flame|Grothmar Valley' },
{ de: 'Schrein', en: 'Doomlore Shrine', zone: 'Grothmar-Tal', zoneEn: 'Grothmar Valley', wp: '[&BA4MAAA=]', typ: 'Meta-Event', exp: 'Icebrood Saga', cycle: 120, offset: 38, dauer: 22, key: 'Doomlore Shrine|Grothmar Valley' },
{ de: 'Schleimgrube', en: 'Ooze Pits', zone: 'Grothmar-Tal', zoneEn: 'Grothmar Valley', wp: '[&BPgLAAA=]', typ: 'Meta-Event', exp: 'Icebrood Saga', cycle: 120, offset: 65, dauer: 20, key: 'Ooze Pit|Grothmar Valley' },
{ de: 'Konzert', en: 'Metal Concert', zone: 'Grothmar-Tal', zoneEn: 'Grothmar Valley', wp: '[&BPgLAAA=]', typ: 'Meta-Event', exp: 'Icebrood Saga', cycle: 120, offset: 100, dauer: 25, key: 'Metal Concert|Grothmar Valley' },
{ de: 'Scherben und Konstrukt', en: 'Shards and Construct', zone: 'Bjora-Sümpfe', zoneEn: 'Bjora Marches', wp: '[&BCcMAAA=]', typ: 'Meta-Event', exp: 'Icebrood Saga', cycle: 120, offset: 105, dauer: 30, key: 'Storms of Winter|Bjora Marches' },
{ de: 'Eisbrut Champions', en: 'Icebrood Champions', zone: 'Bjora-Sümpfe', zoneEn: 'Bjora Marches', wp: '[&BCcMAAA=]', typ: 'Meta-Event', exp: 'Icebrood Saga', cycle: 120, offset: 5, dauer: 15, key: 'Icebrood Champions|Bjora Marches' },
{ de: 'Drakkar und die Geister der Wildnis', en: 'Drakkar and Spirits of the Wild', zone: 'Bjora-Sümpfe', zoneEn: 'Bjora Marches', wp: '[&BDkMAAA=]', typ: 'Meta-Event', exp: 'Icebrood Saga', cycle: 120, offset: 65, dauer: 35, key: 'Drakkar|Bjora Marches' },
{ de: 'Drachensturm', en: 'Dragonstorm', zone: 'Auge des Nordens', zoneEn: 'Eye of the North', wp: '[&BAkMAAA=]', typ: 'Öffentliche Instanz', exp: 'Icebrood Saga', cycle: 120, offset: 60, dauer: 20, key: 'Dragonstorm|Eye of the North' },
{ de: 'Ätherklingen-Angriff', en: 'Aetherblade Assault', zone: 'Provinz Seitung', zoneEn: 'Seitung Province', wp: '[&BGUNAAA=]', typ: 'Meta-Event', exp: 'End of Dragons', cycle: 120, offset: 90, dauer: 30, key: 'Aetherblade Assault|Seitung Province' },
{ de: 'Kaineng-Energieausfall', en: 'Kaineng Blackout', zone: 'Stadt Neu-Kaineng', zoneEn: 'New Kaineng City', wp: '[&BBkNAAA=]', typ: 'Meta-Event', exp: 'End of Dragons', cycle: 120, offset: 0, dauer: 40, key: 'Kaineng Blackout|New Kaineng City' },
{ de: 'Bandenkrieg', en: 'Gang War', zone: 'Die Echowald-Wildnis', zoneEn: 'The Echovald Wilds', wp: '[&BMwMAAA=]', typ: 'Meta-Event', exp: 'End of Dragons', cycle: 120, offset: 30, dauer: 35, key: 'Gang War|The Echovald Wilds' },
{ de: 'Espenwald', en: 'Aspenwood', zone: 'Die Echowald-Wildnis', zoneEn: 'The Echovald Wilds', wp: '[&BPkMAAA=]', typ: 'Meta-Event', exp: 'End of Dragons', cycle: 120, offset: 100, dauer: 20, key: 'Aspenwood|The Echovald Wilds' },
{ de: 'Jade-Maul', en: 'Jade Maw', zone: 'Drachen-Ende', zoneEn: 'Dragon\'s End', wp: '[&BKIMAAA=]', typ: 'Meta-Event', exp: 'End of Dragons', cycle: null, offset: null, custom: [5, 45, 125, 165, 245, 285, 365, 405, 485, 525, 605, 645, 725, 765, 845, 885, 965, 1005, 1085, 1125, 1205, 1245, 1325, 1365], dauer: 8, key: 'Jade Maw|Dragon\'s End' },
{ de: 'Die Schlacht ums Jademeer', en: 'The Battle for the Jade Sea', zone: 'Drachen-Ende', zoneEn: 'Dragon\'s End', wp: '[&BKIMAAA=]', typ: 'Meta-Event', exp: 'End of Dragons', cycle: 120, offset: 60, dauer: 45, key: 'Dragon\'s End (Soo-Won)|Dragon\'s End' },
{ de: 'Den Turm des Zauberers entriegeln', en: 'Unlocking the Wizard\'s Tower', zone: 'Himmelswacht-Archipel', zoneEn: 'Skywatch Archipelago', wp: '[&BL4NAAA=]', typ: 'Meta-Event', exp: 'Secrets of the Obscure', cycle: 120, offset: 60, dauer: 25, key: 'Unlock the Wizard\'s Tower|Skywatch Archipelago' },
{ de: 'Himmelsschuppen-Zielübungen', en: 'Target Practice', zone: 'Der Turm des Zauberers', zoneEn: 'Wizard\'s Tower', wp: '[&BB8OAAA=]', typ: 'Abenteuer', exp: 'Secrets of the Obscure', cycle: 120, offset: 60, dauer: 40, key: 'Target Practice|Wizard\'s Tower' },
{ de: 'Nachtflug', en: 'Fly by Night', zone: 'Der Turm des Zauberers', zoneEn: 'Wizard\'s Tower', wp: '[&BB8OAAA=]', typ: 'Abenteuer', exp: 'Secrets of the Obscure', cycle: 120, offset: 100, dauer: 40, key: 'Fly by Night|Wizard\'s Tower' },
{ de: 'Verteidigung von Amnytas', en: 'Defense of Amnytas', zone: 'Amnytas', zoneEn: 'Amnytas', wp: '[&BDQOAAA=]', typ: 'Meta-Event', exp: 'Secrets of the Obscure', cycle: 120, offset: 0, dauer: 25, key: 'Defense of Amnytas|Amnytas' },
{ de: 'Konvergenz: Äußeres Nayos', en: 'Outer Nayos', zone: 'Der Turm des Zauberers', zoneEn: 'Wizard\'s Tower', wp: '[&BB8OAAA=]', typ: 'Konvergenz', exp: 'Secrets of the Obscure', cycle: 180, offset: 90, dauer: 10, key: 'Convergence: Outer Nayos|Wizard\'s Tower' },
{ de: 'Monster im Nebel', en: 'Of Mists and Monsters', zone: 'Janthir Syntri', zoneEn: 'Janthir Syntri', wp: '[&BCoPAAA=]', typ: 'Meta-Event', exp: 'Janthir Wilds', cycle: 120, offset: 30, dauer: 25, key: 'Of Mists and Monsters|Janthir Syntri' },
{ de: 'Eine titanische Reise', en: 'A Titanic Voyage', zone: 'Bava Nisos', zoneEn: 'Bava Nisos', wp: '[&BGEPAAA=]', typ: 'Meta-Event', exp: 'Janthir Wilds', cycle: 120, offset: 80, dauer: 25, key: 'A Titanic Voyage|Bava Nisos' },
{ de: 'Konvergenz: Berg Balrior', en: 'Mount Balrior', zone: 'Berg Balrior', zoneEn: 'Mount Balrior', wp: '[&BK4OAAA=]', typ: 'Konvergenz', exp: 'Janthir Wilds', cycle: 180, offset: 0, dauer: 10, key: 'Convergence: Mt. Balrior|Mount Balrior' },
{ de: 'Hammerhart-Krawall!', en: 'Hammerhart Rumble!', zone: 'Strand der Wracks', zoneEn: 'Shipwreck Strand', wp: '[&BJEPAAA=]', typ: 'Welt-Boss', exp: 'Visions of Eternity', cycle: 120, offset: 40, dauer: 20, key: 'Hammerhart Rumble!|Shipwreck Strand' },
{ de: 'Geheimnisse des Gehölzes', en: 'Secrets of the Weald', zone: 'Sternenlicht-Gehölz', zoneEn: 'Starlit Weald', wp: '[&BJ4PAAA=]', typ: 'Meta-Event', exp: 'Visions of Eternity', cycle: 120, offset: 100, dauer: 35, key: 'Secrets of the Weald|Starlit Weald' },
{ de: 'Fesseln der Uralten', en: 'Shackles of the Ancients', zone: 'Ewigkeitsgarten', zoneEn: 'Eternity\'s Garden', wp: '[&BPwPAAA=]', typ: 'Meta-Event', exp: 'Visions of Eternity', cycle: 120, offset: 70, dauer: 25, key: 'Shackles of the Ancients|Eternity\'s Garden' },
{ de: 'Doppelgänger', en: 'Doppelganger', zone: 'Elon-Flusslande', zoneEn: 'Elon Riverlands', wp: '[&BCgKAAA=]', typ: 'Meta-Event', exp: 'Path of Fire', cycle: 120, offset: 115, dauer: 20, key: 'Doppelganger|Elon Riverlands' },
{ de: 'Abgründe der Grausamkeit', en: 'Depths of Cruelty', zone: 'Leyquellen-Senke', zoneEn: 'Leyspring Hollows', wp: '[&BDYQAAA=]', typ: 'Meta-Event', exp: 'Visions of Eternity', cycle: 180, offset: 120, dauer: 15, key: 'Depths of Cruelty|Leyspring Hollows' },
{ de: 'Choya Piñata', en: 'Choya Piñata', zone: 'Kristall-Oase', zoneEn: 'Crystal Oasis', wp: '[&BLsKAAA=]', typ: 'Meta-Event', exp: 'Path of Fire', cycle: 120, offset: 21, dauer: 10, key: 'Choya Piñata|Crystal Oasis' },
{ de: 'Konvergenz: Nexus der Ewigkeit', en: 'Nexus of Eternity', zone: 'Leyquellen-Senke', zoneEn: 'Leyspring Hollows', wp: '[&BDYQAAA=]', typ: 'Konvergenz', exp: 'Visions of Eternity', cycle: 180, offset: 60, dauer: 10, key: 'Nexus of Eternity|Leyspring Hollows' }
];
