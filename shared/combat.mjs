/**
 * Shared combat data — the single source of truth for frame data.
 * Imported by the browser (ES module) and required by the Node server,
 * so client animation timing and server hit detection can never drift.
 *
 * All durations are in ticks. The simulation runs at a fixed 60 ticks/s,
 * fighting-game style: startup -> active -> recovery, with cancel windows.
 */

export const TICK_RATE = 60;

export const ARENA = {
  width: 2560, // v2.31: +33% wider stage (was 1920); viewport stays 1280
  height: 720,
  groundY: 620, // y of the floor (character origin = feet)
  minX: 40,
  maxX: 2520,
  viewWidth: 1280, // logical viewport; camera pans/zooms over the world
  viewHeight: 720,
};

export const FIGHTER = {
  // All characters (incl. future) share this default max HP.
  // Raised 1000 -> 1500 (1.5x) for longer, tankier fights; damage
  // numbers intentionally NOT scaled up with it.
  maxHp: 3000, // default; per-character maxHp in COMBATANTS
  hurtbox: { w: 56, h: 132 }, // body box, centered on x, feet at bottom
  walkSpeed: 5.4, // px per tick
  airSpeed: 5.7, // freer air movement / cross-ups
  gravity: 1.02, // px per tick^2
  jumpVelocity: -16.6,
  maxFallSpeed: 21,
  dashSpeed: 13.5,
  dashTicks: 14,
  dashCooldownTicks: 20,
  dashInvuln: { from: 2, to: 9 }, // i-frames inside the dash
  landingRecoveryTicks: 16, // after being launched / knocked down
  getupInvulnTicks: 33, // 起身无敌 0.55s (v2.24 +50%)
};

/**
 * Normal-attack frame data.
 * hitbox: x = forward offset from body center (mirrored by facing),
 *         y = offset from feet (negative = up), w/h = size.
 * cancelFrom: earliest tick a buffered attack press chains to the next hit
 *             (on hit/block confirm). whiffCancelFrom applies on whiff.
 */
export const ATTACKS = {
  ground1: {
    id: 'ground1', chainNext: 'ground2', air: false,
    startup: 6, active: 4, recovery: 14,
    damage: 55, hitstun: 25, blockstun: 12,
    knockback: 4.6, launch: 0, stepIn: 2.6,
    hitbox: { x: 62, y: -96, w: 92, h: 76 },
    cancelFrom: 9, whiffCancelFrom: 19,
  },
  ground2: {
    id: 'ground2', chainNext: 'ground3', air: false,
    startup: 7, active: 4, recovery: 16,
    damage: 68, hitstun: 27, blockstun: 13,
    knockback: 5.6, launch: 0, stepIn: 3.0,
    hitbox: { x: 66, y: -100, w: 98, h: 82 },
    cancelFrom: 10, whiffCancelFrom: 21,
  },
  ground3: {
    id: 'ground3', chainNext: 'ground4', air: false,
    startup: 9, active: 5, recovery: 18,
    damage: 82, hitstun: 32, blockstun: 15,
    knockback: 6.2, launch: 0, stepIn: 3.4,
    hitbox: { x: 72, y: -104, w: 112, h: 96 },
    cancelFrom: 11, whiffCancelFrom: 22,
  },
  ground4: {
    id: 'ground4', chainNext: null, air: false,
    startup: 11, active: 5, recovery: 26,
    damage: 112, hitstun: 36, blockstun: 17,
    knockback: 8.4, launch: -13, stepIn: 3.8,
    hitbox: { x: 76, y: -106, w: 118, h: 100 },
    cancelFrom: Infinity, whiffCancelFrom: Infinity, // ender: skill-cancel only
  },
  air1: {
    id: 'air1', chainNext: 'air2', air: true,
    startup: 6, active: 5, recovery: 15,
    damage: 55, hitstun: 26, blockstun: 12,
    knockback: 4.2, launch: -3.2, stepIn: 1.6,
    hitbox: { x: 62, y: -62, w: 96, h: 118 },
    cancelFrom: 12, whiffCancelFrom: 20,
  },
  air2: {
    id: 'air2', chainNext: null, air: true,
    startup: 8, active: 5, recovery: 20,
    damage: 85, hitstun: 34, blockstun: 15,
    knockback: 7.4, launch: 4.5, stepIn: 2.0, // spike / knockdown ender
    hitbox: { x: 64, y: -58, w: 102, h: 122 },
    cancelFrom: Infinity, whiffCancelFrom: Infinity,
  },
  dashAttack: {
    id: 'dashAttack', chainNext: 'ground2', air: false,
    startup: 5, active: 5, recovery: 18,
    damage: 72, hitstun: 26, blockstun: 13,
    knockback: 6.4, launch: 0, stepIn: 5.2,
    hitbox: { x: 70, y: -96, w: 104, h: 80 },
    cancelFrom: 13, whiffCancelFrom: 22,
  },
};

export function attackTotalTicks(attack) {
  return attack.startup + attack.active + attack.recovery;
}

/** Energy economy. Skills themselves land in Phase 3; costs are locked now. */
export const ENERGY = {
  // Cursed energy (咒力) tuning — server-authoritative, see EnergySystem.
  initialEnergy: 100, // both fighters start every round at 100%
  maxEnergy: 100,
  regenPerSecond: 13, // passive regen during the fight, no attacking needed
  gainOnDealPerDamage: 0.12,
  gainOnTakePerDamage: 0.08,
  gainOnBlock: 2.2,
  skillCost: 30,
  ultimateCost: 100,
};

export const ROUND = {
  countdownTicks: 150, // 2.5s "ROUND 1 ... FIGHT"
  timeLimitTicks: 99 * TICK_RATE,
  endTicks: 210, // KO slow-mo / banner before rematch prompt
};

/** Character combat identity. Same normals in the prototype; stats diverge in Phase 3. */
export const COMBATANTS = {
  sukuna: {
    id: 'sukuna', accent: '#ff3355', walkScale: 1.0, damageScale: 1.05,
    maxHp: 3500, faction: '咒灵阵营', // highest HP in the roster
    // Passive: Reverse Cursed Technique regeneration (very slow, always on).
    // Tune here: HP restored per second while alive and below max HP.
    passiveRegenHpPerSecond: 10, // cursed-spirit regen, Sukuna fastest
    energyRegenPerSecond: 15,
  },
  gojo: {
    id: 'gojo', accent: '#33aaff', walkScale: 1.08, damageScale: 0.97,
    maxHp: 3000, faction: '咒术师',
    passiveRegenHpPerSecond: 0,
    // Six Eyes passive: fastest cursed-energy regen in the roster (23/s).
    energyRegenPerSecond: 23,
  },
  yuji: { id: 'yuji', accent: '#ff7a59', walkScale: 1.05, damageScale: 1.02, maxHp: 3300, faction: '咒术师', passiveRegenHpPerSecond: 0, energyRegenPerSecond: 15 },
  yuta: { id: 'yuta', accent: '#7fd4ff', walkScale: 1.03, damageScale: 1.0, maxHp: 3100, faction: '咒术师', passiveRegenHpPerSecond: 0, energyRegenPerSecond: 18.4 },
  kashimo: { id: 'kashimo', accent: '#ffe14d', walkScale: 1.1, damageScale: 1.03, maxHp: 2900, faction: '独立术师', passiveRegenHpPerSecond: 0, energyRegenPerSecond: 15 },
  mahito: { id: 'mahito', accent: '#b8c7ff', walkScale: 1.04, damageScale: 0.99, maxHp: 3000, faction: '咒灵阵营', passiveRegenHpPerSecond: 5, energyRegenPerSecond: 15 },
  jogo: { id: 'jogo', accent: '#ff8a3c', walkScale: 0.98, damageScale: 1.06, maxHp: 2800, faction: '咒灵阵营', passiveRegenHpPerSecond: 5, energyRegenPerSecond: 15 },
  kenjaku: { id: 'kenjaku', accent: '#c792ff', walkScale: 1.0, damageScale: 1.01, maxHp: 3100, faction: '反派阵营', passiveRegenHpPerSecond: 0, energyRegenPerSecond: 16.1 },
  // Toji: no cursed energy — the gauge is 体力 (stamina), regen 20/s.
  // 天与咒缚 passive speed is in status.mjs (toji-passive +7%).
  toji: { id: 'toji', accent: '#8fb8d8', walkScale: 1.06, damageScale: 1.04, maxHp: 3200, faction: '天与咒缚', passiveRegenHpPerSecond: 0, energyRegenPerSecond: 20 },
  nanami: { id: 'nanami', accent: '#35d0c0', walkScale: 1.0, damageScale: 1.03, maxHp: 3100, faction: '咒术师', passiveRegenHpPerSecond: 0, energyRegenPerSecond: 15 },
  // Maki: fully awakened Heavenly Restriction — stamina gauge like Toji.
  maki: { id: 'maki', accent: '#3fae6a', walkScale: 1.08, damageScale: 1.04, maxHp: 3150, faction: '天与咒缚', passiveRegenHpPerSecond: 0, energyRegenPerSecond: 20 },
  megumi: { id: 'megumi', accent: '#4a6fd8', walkScale: 1.02, damageScale: 0.98, maxHp: 2950, faction: '咒术师', passiveRegenHpPerSecond: 0, energyRegenPerSecond: 16.5 },
  nobara: { id: 'nobara', accent: '#ff8a4a', walkScale: 1.04, damageScale: 1.0, maxHp: 2900, faction: '咒术师', passiveRegenHpPerSecond: 0, energyRegenPerSecond: 15.5 },
  yuki: { id: 'yuki', accent: '#ffd94d', walkScale: 1.03, damageScale: 1.06, maxHp: 3100, faction: '咒术师', passiveRegenHpPerSecond: 0, energyRegenPerSecond: 16 },
  // Higuruma: tired lawyer, HP3000 (v2.32 all +500), gavel mid-range heavy posture.
  higuruma: { id: 'higuruma', accent: '#e8c85e', walkScale: 1.0, damageScale: 1.02, maxHp: 3000, faction: '咒术师', passiveRegenHpPerSecond: 0, energyRegenPerSecond: 15.5 },

};

/**
 * Per-character normal-attack profiles (v2.20): every fighter has
 * distinct normal speed / reach / damage identity.
 *  frameScale  <1 faster, >1 slower (startup+recovery+cancel windows)
 *  rangeScale  hitbox forward offset + width (reach)
 *  damageScale per-hit damage (on top of COMBATANTS damageScale)
 *  stepInScale forward step during the swing
 * Identities: Kashimo fastest mid-short staff; Yuji fast + heaviest
 * short fists; Yuta katana longest reach; Gojo mid palm strikes with
 * extra step-in; Sukuna slow long slash arcs, high damage; Mahito
 * slowest morphing arm mid-long + soul-erosion DoT; Jogo long-reach
 * heavy flame claws (v2.24.2 +35% reach); Kenjaku mid spirit bites. Trio stays in the v2.19
 * nerfed band. Hitstun/blockstun unscaled: stun >> cancel+next
 * startup for everyone, so chains never drop.
 */
export const NORMAL_PROFILES = {
  kashimo: { frameScale: 0.80, rangeScale: 0.92, damageScale: 0.88, stepInScale: 1.1 },
  yuji:    { frameScale: 0.87, rangeScale: 0.88, damageScale: 1.18, stepInScale: 1.15 },
  yuta:    { frameScale: 1.00, rangeScale: 1.45, damageScale: 0.95, stepInScale: 0.9 },
  gojo:    { frameScale: 1.00, rangeScale: 1.05, damageScale: 0.95, stepInScale: 1.5 },
  sukuna:  { frameScale: 1.12, rangeScale: 1.30, damageScale: 1.08, stepInScale: 0.85 },
  mahito:  { frameScale: 1.25, rangeScale: 1.18, damageScale: 0.78, stepInScale: 0.8 },
  jogo:    { frameScale: 1.22, rangeScale: 1.08, damageScale: 0.88, stepInScale: 0.9 },
  kenjaku: { frameScale: 1.18, rangeScale: 1.08, damageScale: 0.80, stepInScale: 0.7 },
  // Toji: weapon-mix normals — fast AND heavy AND long (天逆鉾/释魂刀/
  // 游云/万里锁轮换). Reach ~135/144/160/169px. Hunt (G) multiplies
  // frameScale by a further 0.82 via attackFor(..., hunt).
  toji:    { frameScale: 0.85, rangeScale: 1.25, damageScale: 1.15, stepInScale: 1.2 },
  // Nanami: slow heavy blunt-blade normals, medium-long reach
  // (fronts ~132/140/156/165px); overtime form frameScale x0.82.
  nanami:  { frameScale: 1.15, rangeScale: 1.22, damageScale: 1.12, stepInScale: 0.9 },
  // Maki: fast heavy dual-blade normals, long reach (~139/148/164/173).
  maki:    { frameScale: 0.82, rangeScale: 1.28, damageScale: 1.08, stepInScale: 1.15 },
  // Megumi: plain body normals — the shikigami do the heavy work.
  megumi:  { frameScale: 1.02, rangeScale: 0.95, damageScale: 0.90, stepInScale: 1.0 },
  // Nobara: hammer normals, mid speed/reach; every hit plants a nail.
  nobara:  { frameScale: 0.95, rangeScale: 1.05, damageScale: 0.95, stepInScale: 1.05 },
  // Yuki: virtual-mass heavy normals, mid speed, huge per-hit.
  yuki:    { frameScale: 1.08, rangeScale: 1.02, damageScale: 1.22, stepInScale: 1.1 },
  // Higuruma: slow heavy gavel, medium reach (~121/129/142/150px),
  // extra posture damage applied server-side on clean/blocked hits.
  higuruma:{ frameScale: 1.14, rangeScale: 1.12, damageScale: 1.08, stepInScale: 0.9 },
};

// Back-compat alias (v2.19 name).
export const NORMAL_MODIFIERS = NORMAL_PROFILES;

const attackCache = new Map();

/** Frame data for a character's normal attack (scaled clone, cached). */
export function attackFor(characterId, attackId, hunt = false) {
  const base = ATTACKS[attackId];
  if (!base) return base;
  const mod = NORMAL_PROFILES[characterId];
  if (!mod) return base;
  const key = `${characterId}:${attackId}${hunt ? ':hunt' : ''}`;
  if (!attackCache.has(key)) {
    const f = mod.frameScale * (hunt ? 0.82 : 1); // 术师狩猎攻速
    attackCache.set(key, {
      ...base,
      startup: Math.max(3, Math.round(base.startup * f)),
      recovery: Math.max(6, Math.round(base.recovery * f)),
      damage: Math.round(base.damage * mod.damageScale * 0.9), // v2.32.1 全员平A -10%
      stepIn: base.stepIn * (mod.stepInScale || 1),
      hitbox: {
        ...base.hitbox,
        x: Math.round(base.hitbox.x * mod.rangeScale),
        w: Math.round(base.hitbox.w * mod.rangeScale),
      },
      cancelFrom: Number.isFinite(base.cancelFrom)
        ? Math.round(base.cancelFrom * f) : base.cancelFrom,
      whiffCancelFrom: Number.isFinite(base.whiffCancelFrom)
        ? Math.round(base.whiffCancelFrom * f) : base.whiffCancelFrom,
    });
  }
  return attackCache.get(key);
}

/** Reach of a normal: hitbox front edge distance from body center. */
export function attackReach(attack) {
  return attack.hitbox.x + attack.hitbox.w / 2;
}
