/**
 * Satoru Gojo — skill configuration.
 * Pure data: the server validates/executes it, the client animates it.
 * Durations in ticks (60/s). Types: projectile | melee | aoe |
 * buff | ultimate | domain | awakening.
 */
export const GOJO_SKILLS = {
  skill1: {
    id: 'gojo-blue', kind: 'skill1', key: 'U',
    name: '术式顺转・苍', nameEn: 'Blue', icon: '苍',
    description: '吸引之力：苍球留场6秒，大范围持续吸附并造成持续伤害。与赫同时在场时可按奥义键融合虚式・茈。',
    type: 'projectile', cost: 15, cooldownTicks: 113,
    startup: 11, active: 2, recovery: 14, airAllowed: true,
    damage: 62, hitstun: 26, blockstun: 13, knockback: -3.5, launch: -3,
    projectile: {
      speed: 11.5, radius: 36, lifeTicks: 76, gravity: 0,
      spawnHeight: 100, pullRadius: 322, pullStrength: 1.3,
      fieldEntity: { travelTicks: 34, lingerTicks: 360 },
    },
    animation: 'point', effect: 'blue-orb', sound: 'blue',
  },
  skill2: {
    id: 'gojo-red', kind: 'skill2', key: 'I',
    name: '术式反转・赫', nameEn: 'Red', icon: '赫',
    description: '排斥之力：赫球留场6秒，大范围持续排斥并造成高于苍的持续伤害。与苍同时在场时可按奥义键融合虚式・茈。',
    type: 'projectile', cost: 20, cooldownTicks: 183,
    startup: 13, active: 2, recovery: 18, airAllowed: true,
    damage: 88, hitstun: 30, blockstun: 16, knockback: 13.5, launch: -6.5,
    projectile: {
      speed: 14, radius: 34, lifeTicks: 66, gravity: 0, spawnHeight: 100,
      pushRadius: 280, pushStrength: 1.1,
      fieldEntity: { travelTicks: 30, lingerTicks: 360 },
    },
    animation: 'palm', effect: 'red-orb', sound: 'red',
  },
  special: {
    id: 'gojo-infinity', kind: 'special', key: 'L',
    name: '无下限术式', nameEn: 'Infinity', icon: '∞',
    description: '展开无下限屏障3秒：自动挡下攻击与投射物（奥义与领域除外）。',
    type: 'buff', cost: 35, cooldownTicks: 416,
    startup: 9, active: 2, recovery: 10, airAllowed: true,
    durationTicks: 180,
    animation: 'infinity', effect: 'infinity', sound: 'infinity',
  },
  ultimate: {
    id: 'gojo-hollow-purple', kind: 'ultimate', key: 'H',
    name: '虚式・茈', nameEn: 'Hollow Purple', icon: '茈',
    description: '苍与赫同时在场时才能释放：两球融合为虚式・茈，两段伤害（贯穿+虚无爆裂），命中处残留虚无区域持续伤害2秒。',
    type: 'projectile', cost: 60, cooldownTicks: 680, requiresFusion: true,
    startup: 32, active: 2, recovery: 29, airAllowed: true,
    damage: 420, hitstun: 44, blockstun: 22, knockback: 12, launch: -9,
    projectile: {
      speed: 13.5, radius: 60, lifeTicks: 90, gravity: 0,
      spawnHeight: 104, piercing: true,
    },
    invulnDuringStartup: true,
    animation: 'purple', effect: 'hollow-purple', sound: 'ultimate-purple',
  },
  domain: {
    id: 'gojo-unlimited-void', kind: 'domain', key: 'G',
    name: '领域展开・无量空处', nameEn: 'Unlimited Void', icon: '空',
    description: '展开领域，无限信息涌入：周期性使对手僵直；对方展开领域时会抵消。',
    type: 'domain', cost: 80, cooldownTicks: 1058,
    startup: 38, active: 2, recovery: 21, airAllowed: false,
    invulnDuringStartup: true,
    durationTicks: 480, tickInterval: 96, tickDamage: 9, tickStun: 34,
    animation: 'domain-sign', effect: 'unlimited-void', sound: 'domain',
  },
  awakening: {
    id: 'gojo-six-eyes', kind: 'awakening', key: 'T',
    name: '觉醒・六眼全开', nameEn: 'Six Eyes', icon: '眼',
    description: '六眼全开：移速+20%、伤害+15%、冷却-40%、技能咒力消耗-30%、受击硬直-40%、苍赫停留+50%，持续12秒。每局一次。',
    type: 'awakening', cost: 50, cooldownTicks: 0, oncePerRound: true,
    startup: 26, active: 2, recovery: 13, airAllowed: true,
    durationTicks: 720, damageScale: 1.15, speedScale: 1.2,
    cooldownScale: 0.6, energyRegenPerTick: 0.05,
    costScale: 0.7, hitstunScale: 0.6, fieldDurationScale: 1.5,
    invulnDuringStartup: true,
    animation: 'awaken', effect: 'six-eyes', sound: 'awakening',
  },
  rct: {
    id: 'gojo-rct', kind: 'rct', key: 'R',
    name: '反转术式', nameEn: 'Reverse Cursed Technique', icon: '反',
    description: '每局一次：恢复至100% HP，不消耗咒力。只能在地面自由行动时使用，施放中可被打断（打断不消耗次数）。',
    type: 'rct', cost: 0, cooldownTicks: 0, // once-per-round enforced via fighter.rctUsed at heal time
    startup: 24, active: 2, recovery: 17, airAllowed: false,
    animation: 'rct', effect: 'rct', sound: 'rct',
  },
};
