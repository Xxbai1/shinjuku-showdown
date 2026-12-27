/**
 * MatchupIntroSystem config — extensible character/matchup registry.
 * Add a future character by adding its passive + specialMatchups here;
 * the simulation reads this table, nothing is hard-coded to Gojo/Sukuna
 * except their own config entries.
 */
export const CHARACTER_PASSIVES = {
  gojo: {
    characterId: 'gojo',
    passiveAbility: 'six-eyes', // faster cursed-energy regen (see COMBATANTS)
    passiveVisual: 'blue-eye-glow',
    introId: 'gojo-chant-qte',
    victoryAnimation: 'gojo-relaxed',
  },
  sukuna: {
    characterId: 'sukuna',
    passiveAbility: 'king-of-curses', // passive RCT regen + curse-mark aura
    passiveVisual: 'red-black-marks',
    introId: 'sukuna-defense-qte',
    victoryAnimation: 'sukuna-pressure',
  },
};

export const SPECIAL_MATCHUPS = [
  {
    id: 'gojo-vs-sukuna-fated',
    characters: ['gojo', 'sukuna'], // order-insensitive
    title: 'GOJO VS SUKUNA',
    subtitle: 'THE STRONGEST OF TODAY VS THE STRONGEST IN HISTORY',
    introQteConfig: 'intro-200-purple', // shared/intro.mjs
    titleTicks: 170, // slow-mo title card before QTE
    lineTicks: 170, // Gojo line close-up after QTE
    line: { characterId: 'gojo', text: '事先声明，你才是挑战者。', voice: null },
    specialDomainRules: { freeDomainPerPlayer: 1 },
  },
];

/** Returns the special matchup config for a pair, or null (normal match). */
export function matchupFor(characterIds) {
  const set = new Set(characterIds);
  return SPECIAL_MATCHUPS.find(
    (m) => m.characters.length === set.size
      && m.characters.every((id) => set.has(id)),
  ) || null;
}
