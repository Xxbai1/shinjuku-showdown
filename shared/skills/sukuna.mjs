/**
 * Ryomen Sukuna — skill configuration.
 * Pure data: the server validates/executes it, the client animates it.
 * Durations in ticks (60/s). Types: projectile | melee | aoe | buff |
 * ultimate | domain | awakening.
 */
export const SUKUNA_SKILLS = {
  skill1: {
    id: 'sukuna-dismantle', kind: 'skill1', key: 'U',
    name: '解', nameEn: 'Dismantle', icon: '解',
    description: '四道斩击依次从上/下/左/右斩向锁定位置，十字围杀：每道32伤，四道全中128伤，命中流血3秒（每0.5秒7伤）。可空中释放，瞬步可躲、防御可挡（挡住不流血）。',
    type: 'projectile', cost: 15, cooldownTicks: 94,
    startup: 9, active: 2, recovery: 30, airAllowed: true,
    // damage = per-slash (4 slashes, see projectile.crossSlash)
    damage: 32, hitstun: 16, blockstun: 9, knockback: 2.2, launch: 0,
    projectile: {
      speed: 17, radius: 34, lifeTicks: 30, gravity: 0, spawnHeight: 96,
      crossSlash: { offset: 300, staggerTicks: 9 },
    },
    animation: 'dismantle-cross', effect: 'cross-slash', sound: 'slash',
  },
  skill2: {
    id: 'sukuna-cleave', kind: 'skill2', key: 'I',
    name: '捌', nameEn: 'Cleave', icon: '捌',
    description: '五斩螺旋锁定：追踪斩击弧命中后五道斩击依次斩入（每道39伤），最后一斩引爆全部斩印（每层+28伤），命中流血3秒（每0.5秒7伤）。替身可断锁定，空中也能释放。',
    type: 'projectile', cost: 20, cooldownTicks: 189,
    startup: 10, active: 2, recovery: 16, airAllowed: true,
    damage: 195, hitstun: 26, blockstun: 12, knockback: 4.5, launch: 0,
    projectile: {
      speed: 11.5, radius: 48, lifeTicks: 140, gravity: 0,
      spawnHeight: 96, homing: true, homingTurn: 0.062,
      cleaveSequence: { slashes: 5, perSlash: 39, intervalTicks: 8, markDetonatePer: 28 },
    },
    animation: 'cleave', effect: 'homing-slash', sound: 'cleave',
  },
  special: {
    id: 'sukuna-spiderweb', kind: 'special', key: 'L',
    name: '蜘蛛之网', nameEn: 'Spiderweb', icon: '网',
    description: '斩网裂地：地面斩线裂纹蔓延交织成网，三段判定逐段扩张收拢（54/62伤），终段巨型斩击柱冲天（94伤高击飞），残留斩网区域（半径320）减速3秒；空中释放为俯冲斩网，落地斩网冲击波（155伤）。',
    type: 'aoe', cost: 35, cooldownTicks: 360,
    startup: 13, active: 26, recovery: 22, airAllowed: true,
    damage: 54, hitstun: 30, blockstun: 15, knockback: 4.5, launch: -4,
    maxHits: 3, multiHitInterval: 8,
    webZone: { radius: 320, durationTicks: 180 },
    webStages: [
      { w: 400, h: 120, y: -52, damage: 54 },
      { w: 580, h: 180, y: -78, damage: 62 },
      { w: 780, h: 340, y: -138, damage: 94, launch: -17,
        knockback: 9.5, hitstun: 38, blockstun: 18 },
    ],
    hitbox: { x: 0, y: -138, w: 780, h: 340 },
    animation: 'slam', effect: 'spiderweb', sound: 'web',
  },
  ultimate: {
    id: 'sukuna-fire-arrow', kind: 'ultimate', key: 'H',
    name: '竈・火之箭', nameEn: 'Fire Arrow', icon: '竈',
    description: '将火焰压缩成箭矢射出，贯穿并大爆裂。',
    type: 'projectile', cost: 60, cooldownTicks: 680,
    startup: 30, active: 2, recovery: 27, airAllowed: true,
    damage: 260, hitstun: 44, blockstun: 22, knockback: 11, launch: -9,
    projectile: {
      speed: 18, radius: 46, lifeTicks: 80, gravity: 0,
      spawnHeight: 100, explosionRadius: 170, piercing: true,
    },
    invulnDuringStartup: true,
    animation: 'bow', effect: 'fire-arrow', sound: 'ultimate-fire',
  },
  domain: {
    id: 'sukuna-malevolent-shrine', kind: 'domain', key: 'G',
    name: '领域展开・伏魔御厨子', nameEn: 'Malevolent Shrine', icon: '厨',
    description: '展开领域，必中斩击持续切割对手；对方展开领域时会抵消。',
    type: 'domain', cost: 80, cooldownTicks: 1058,
    startup: 38, active: 2, recovery: 21, airAllowed: false,
    invulnDuringStartup: true,
    durationTicks: 480, tickInterval: 48, tickDamage: 11,
    animation: 'domain-sign', effect: 'malevolent-shrine', sound: 'domain',
  },
  awakening: {
    id: 'sukuna-true-form', kind: 'awakening', key: 'T',
    name: '觉醒・真身显现', nameEn: 'True Form', icon: '醒',
    description: '四臂真身：伤害+25%、移速+15%，捌变为双发斩击、解四斩同步强化，命中吸血，被动回血x3，持续12秒。每局一次。',
    type: 'awakening', cost: 50, cooldownTicks: 0, oncePerRound: true,
    startup: 26, active: 2, recovery: 13, airAllowed: true,
    durationTicks: 720, damageScale: 1.25, speedScale: 1.15, energyRegenPerTick: 0.045,
    doubleSlash: true, lifestealPerHit: 4, passiveRegenScale: 3,
    invulnDuringStartup: true,
    animation: 'awaken', effect: 'true-form', sound: 'awakening',
  },
  rct: {
    id: 'sukuna-rct', kind: 'rct', key: 'R',
    name: '反转术式', nameEn: 'Reverse Cursed Technique', icon: '反',
    description: '每局一次：恢复至100% HP，不消耗咒力。只能在地面自由行动时使用，施放中可被打断（打断不消耗次数）。',
    type: 'rct', cost: 0, cooldownTicks: 0, // once-per-round enforced via fighter.rctUsed at heal time
    startup: 24, active: 2, recovery: 17, airAllowed: false,
    animation: 'rct', effect: 'rct', sound: 'rct',
  },
};
