/** Toji Fushiguro — Heavenly Restriction kit (independent file).
 * No cursed energy: the blue gauge is 体力 (stamina) for Toji and
 * regenerates fast (see COMBATANTS.toji). No domain: G is a once-per-
 * round hunting buff and can never clash; enemy domains cannot detect
 * him at all (guaranteed-hit ticks / domain attacks / domain negative
 * effects are all null against him — server-enforced). */
export const TOJI_SKILLS = {
  skill1: {
    id: 'toji-inverted-spear', kind: 'skill1', key: 'U',
    name: '天逆鉾', nameEn: 'Inverted Spear of Heaven', icon: '鉾',
    description: '瞬间突进斩击（175伤，耗15体力）：命中强制解除可接触的术式护盾——含五条悟L无下限屏障（破障+照常伤害），也清除防御强化/霸体状态。防御挡下也会破障（只吃防御削血）。',
    type: 'melee', cost: 15, cooldownTicks: 150,
    startup: 7, active: 4, recovery: 14, airAllowed: true,
    damage: 175, hitstun: 32, blockstun: 16, knockback: 7, launch: -5,
    hitbox: { x: 95, y: -100, w: 190, h: 110 },
    dashDistance: 170, botRange: 360,
    animation: 'skill', effect: 'toji-inverted-spear', sound: 'skill',
  },
  skill2: {
    id: 'toji-soul-split', kind: 'skill2', key: 'I',
    name: '释魂刀', nameEn: 'Split Soul Katana', icon: '释',
    description: '高速拔刀横斩（215伤，耗20体力）：其中75伤无视防御（防御也吃75真伤+其余削血），命中附加灵魂创伤4秒（每0.5秒9伤，刷新不叠加，可致死）。',
    type: 'melee', cost: 20, cooldownTicks: 210,
    startup: 10, active: 4, recovery: 16, airAllowed: true,
    damage: 215, trueDamage: 75, hitstun: 34, blockstun: 17,
    knockback: 8, launch: -6,
    hitbox: { x: 80, y: -100, w: 170, h: 110 },
    botRange: 210,
    animation: 'skill', effect: 'toji-soul-split', sound: 'skill',
  },
  special: {
    id: 'toji-chain', kind: 'special', key: 'L',
    name: '万里锁', nameEn: 'Chain of a Thousand Miles', icon: '锁',
    description: '天逆鉾连万里锁链大范围横扫（240伤，耗35体力，判定距离约340）：未被防御的命中把对手锁链拉至身前。防御挡下不拉人。',
    type: 'aoe', cost: 35, cooldownTicks: 360,
    startup: 13, active: 6, recovery: 20, airAllowed: true,
    damage: 240, hitstun: 36, blockstun: 18, knockback: 0, launch: 0,
    hitbox: { x: 150, y: -95, w: 380, h: 130 },
    pullToFront: true, botRange: 340,
    animation: 'skill', effect: 'toji-chain', sound: 'skill',
  },
  ultimate: {
    id: 'toji-tyrant', kind: 'ultimate', key: 'H',
    name: '奥义・天与暴君', nameEn: 'Heavenly Tyrant', icon: '暴',
    description: '高速突进锁定（560内自动贴身，耗60体力）：游云/释魂刀/天逆鉾致命连击680伤，五段顿帧演出。空放也有完整突进动作。',
    type: 'melee', cost: 60, cooldownTicks: 720,
    startup: 16, active: 6, recovery: 30, airAllowed: true,
    damage: 680, hitstun: 44, blockstun: 22, knockback: 12, launch: -10,
    hitbox: { x: 110, y: -100, w: 260, h: 140 },
    lockRange: 560, botRange: 520,
    invulnDuringStartup: true,
    animation: 'skill', effect: 'toji-tyrant', sound: 'ultimate',
  },
  domain: {
    id: 'toji-hunt', kind: 'domain', key: 'G',
    name: '术师狩猎', nameEn: 'Sorcerer Hunt', icon: '狩',
    description: '无领域，无法领域对撞（敌领域本就识别不到甚尔）。每局一次12秒强化（耗50体力）：移速+18%、攻击+12%、普攻攻速大幅提升、冲刺/瞬步冷却减半且冲刺无敌延长，肌肉绷紧+残影。',
    type: 'buff', cost: 50, cooldownTicks: 0, oncePerRound: true,
    startup: 18, active: 2, recovery: 16, airAllowed: true,
    statusId: 'toji-hunt', statusStacks: 1, durationTicks: 720,
    animation: 'skill', effect: 'toji-hunt', sound: 'skill',
  },
  rct: {
    id: 'toji-body', kind: 'rct', key: 'R',
    name: '超常肉体', nameEn: 'Superhuman Body', icon: '肉',
    description: '每局一次：恢复20%生命（540）+40体力。不是反转术式——只是这具肉体太不讲理。地面自由行动时使用，施放中可被打断（打断不消耗次数）。',
    type: 'rct', cost: 0, cooldownTicks: 0,
    healFraction: 0.2, energyRestore: 40,
    startup: 20, active: 2, recovery: 16, airAllowed: false,
    animation: 'rct', effect: 'toji-body', sound: 'rct',
  },
};
