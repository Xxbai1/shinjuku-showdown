/**
 * Intro cinematic tuning: Gojo's 200% Hollow Purple + Sukuna defense QTE.
 * Server-authoritative; clients only render the synced intro state.
 * Independent from the normal H-key Hollow Purple (no energy is spent).
 */
export const INTRO = {
  enabled: true,
  chantWords: ['九纲', '偏光', '乌与声明', '表里之间', '虚式・茈'],
  keyPool: ['Q', 'W', 'E', 'A', 'S', 'D', 'J', 'K'],
  chantWindowTicks: 90, // 1.5s per chant word
  sukunaPromptCount: 8,
  sukunaWindowTicks: 66, // 1.1s per defense prompt
  wrongKeyPenaltyTicks: 15, // wrong key eats into the remaining window
  maxWrongPerPrompt: 3, // then the prompt counts as failed
  fusionTicks: 130, // Blue + Red converge
  travelTicks: 80, // Purple flies to Sukuna (camera follows)
  finishTicks: 170, // impact aftermath -> camera settles -> FIGHT
  maxTotalTicks: 60 * 30, // hard cap: nobody waits forever (disconnect/AFK)
  // Gojo chant grade -> displayed output (visual scale only)
  outputByGrade: { PERFECT: 200, GREAT: 170, GOOD: 140, MISS: 100 },
  // Sukuna defense grade -> % of MAX HP lost (never lethal)
  damagePctByGrade: { PERFECT: 20, GREAT: 23, GOOD: 26, MISS: 30 },
};
