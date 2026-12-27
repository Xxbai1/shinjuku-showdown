/**
 * Black Flash （黑闪） timing config — universal, all characters.
 * Normal attack hit opens a timing window; press the timing key when
 * the shrinking ring reaches the target moment.
 */
export const BLACK_FLASH = {
  key: 'Space', // timing key (configurable, avoids existing bindings)
  targetDelayTicks: 18, // ring shrinks for 300ms after the hit
  perfectTicks: 3, // ±50ms
  greatTicks: 7, // ±120ms
  perfectBonus: 62,
  greatBonus: 36,
  chainBonusPerStep: 10, // extra per chain step...
  bonusCap: 130, // ...capped, no infinite damage
  // Per-character VFX identity; unknown/future characters use default.
  vfx: {
    gojo: { accent: '#57c8ff' },
    sukuna: { accent: '#ff3355' },
    default: { accent: '#ffffff' },
  },
};
