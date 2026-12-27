/** Fushiguro Megumi — Ten Shadows Technique kit.
 * T: shikigami are independent server entities; Megumi keeps moving
 * and attacking while they fight. H summons Mahoraga — uncontrolled,
 * it attacks EVERY fighter on the field, Megumi included.
 * G 嵌合暗翳庭 is an incomplete domain (15s shadow swamp): cast into
 * an enemy domain it does NOT clash/cancel — the swamp coexists
 * (clone + shikigami buff, no guaranteed-hit ticks of its own) and
 * Megumi still eats the enemy domain. Cast first, it becomes the
 * field domain and a later enemy domain clashes with it normally. */
export const MEGUMI_SKILLS = {
  skill1: {
    id: 'megumi-divine-dog', kind: 'skill1', key: 'U',
    name: '玉犬・浑', nameEn: 'Divine Dog: Totality', icon: '犬',
    description: '召唤玉犬・浑（耗20咒力）：独立追踪撕咬（58伤/口），持续12秒，可被击杀（520HP）。本体可同时移动普攻。',
    type: 'mechanic', cost: 20, cooldownTicks: 420,
    startup: 14, active: 2, recovery: 16, airAllowed: true,
    damage: 58, botRange: 760,
    animation: 'skill', effect: 'megumi-divine-dog', sound: 'skill',
  },
  skill2: {
    id: 'megumi-nue', kind: 'skill2', key: 'I',
    name: '鵺', nameEn: 'Nue', icon: '鵺',
    description: '召唤鵺（耗25咒力）：空中盘旋放雷电（62伤+麻痹减速），持续11秒，可被击杀（460HP）。',
    type: 'mechanic', cost: 25, cooldownTicks: 480,
    startup: 14, active: 2, recovery: 16, airAllowed: true,
    damage: 62, botRange: 760,
    animation: 'skill', effect: 'megumi-nue', sound: 'skill',
  },
  special: {
    id: 'megumi-max-elephant', kind: 'special', key: 'L',
    name: '满象', nameEn: 'Max Elephant', icon: '象',
    description: '满象现身喷出高压水流（230伤，耗35咒力）：大范围强力击退，把对手冲到版边。',
    type: 'aoe', cost: 35, cooldownTicks: 420,
    startup: 15, active: 8, recovery: 22, airAllowed: true,
    damage: 230, hitstun: 38, blockstun: 19, knockback: 17, launch: -6,
    hitbox: { x: 175, y: -105, w: 430, h: 155 },
    botRange: 460,
    animation: 'skill', effect: 'megumi-max-elephant', sound: 'skill',
  },
  ultimate: {
    id: 'megumi-mahoraga', kind: 'ultimate', key: 'H',
    name: '八握剑・魔虚罗', nameEn: 'Mahoraga', icon: '魔',
    description: '调伏仪式（耗70咒力）：召唤不可控的魔虚罗12秒（1800HP，伤害减免35%）——它攻击场内所有角色，敌我都打，包括惠自己。',
    type: 'mechanic', cost: 70, cooldownTicks: 1200,
    startup: 42, active: 2, recovery: 24, airAllowed: false,
    damage: 95, botRange: 900,
    animation: 'skill', effect: 'megumi-mahoraga', sound: 'ultimate',
  },
  domain: {
    id: 'megumi-shadow-garden', kind: 'domain', key: 'G',
    name: '嵌合暗翳庭', nameEn: 'Chimera Shadow Garden', icon: '庭',
    description: '不完整领域15秒（耗80咒力）：影子沼泽背景，式神强化（伤害/速度+30%）并生成影子分身助战。撞上敌领域不抵消——沼泽共存但无必中，照样吃敌领域；先开则为场上领域，可被后开领域对撞抵消。',
    type: 'domain', cost: 80, cooldownTicks: 1500,
    startup: 24, active: 2, recovery: 18, airAllowed: true,
    invulnDuringStartup: true, domainStyle: 'void',
    durationTicks: 900, tickInterval: 75, tickDamage: 8, tickStun: 24,
    animation: 'skill', effect: 'megumi-shadow-garden', sound: 'skill',
  },
  rct: {
    id: 'megumi-round-deer', kind: 'rct', key: 'R',
    name: '圆鹿', nameEn: 'Round Deer', icon: '鹿',
    description: '每局一次：圆鹿现身，恢复25%生命。地面自由行动时使用，施放中可被打断（打断不消耗次数）。',
    type: 'rct', cost: 0, cooldownTicks: 0,
    healFraction: 0.25,
    startup: 20, active: 2, recovery: 16, airAllowed: false,
    animation: 'rct', effect: 'megumi-round-deer', sound: 'rct',
  },
};
