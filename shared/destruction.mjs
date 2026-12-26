/**
 * StageDestruction tuning: Shinjuku gradually breaks down as the fight
 * escalates. Server-authoritative score/stage, synced in snapshots;
 * clients only render the stage (no per-particle sync).
 */
export const DESTRUCTION = {
  // Score thresholds for stages 1..4 (stage 0 = intact street).
  thresholds: [60, 170, 330, 560],
  maxScore: 800,
  // Points per event (rate-limited inside the system).
  points: {
    introPurple: 70, // 200% Hollow Purple opening -> stage 1 immediately
    hitPerDamage: 0.06, // normal/skill hits scale with damage dealt
    heavyHitBonus: 4, // launched / >=80 damage
    skill: 5,
    special: 9,
    ultimate: 26,
    domain: 22,
    awakening: 12,
    domainClash: 34,
    explosion: 14,
  },
  // Anti-spam: at most this many points per second from hits alone.
  hitPointsPerSecondCap: 26,
};
