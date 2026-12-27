/** Zenin Maki — fully awakened Heavenly Restriction kit.
 * No cursed energy: the blue gauge is 体力 (stamina, regen 20/s).
 * Like Toji, domains cannot detect her at all (guaranteed-hit ticks /
 * domain attacks / domain negative effects are null — server-enforced).
 * G 修罗之境 is a 12s perception form: a successful dodge (flash step /
 * substitution / dash i-frames through an attack) arms an empowered
 * counter strike. No domain, can never clash. */
export const MAKI_SKILLS = {
  skill1: {
    id: 'maki-soul-flash', kind: 'skill1', key: 'U',
    name: '释魂一闪', nameEn: 'Soul Flash', icon: '释',
    description: '释魂刀穿身斩（190伤，耗15体力）：瞬间穿到对手身后，其中60伤无视防御。防御挡下也吃60真伤+其余削血。',
    type: 'melee', cost: 15, cooldownTicks: 150,
    startup: 7, active: 4, recovery: 14, airAllowed: true,
    damage: 190, trueDamage: 60, hitstun: 32, blockstun: 16,
    knockback: 7, launch: -5,
    hitbox: { x: 80, y: -100, w: 190, h: 115 },
    dashDistance: 230, passThrough: true, botRange: 380,
    animation: 'skill', effect: 'maki-soul-flash', sound: 'skill',
  },
  skill2: {
    id: 'maki-playful-cloud', kind: 'skill2', key: 'I',
    name: '游云连击', nameEn: 'Playful Cloud Combo', icon: '游',
    description: '游云三节棍三段重击（每段100伤，耗25体力）：末击强力击飞。近身压制核心。',
    type: 'melee', cost: 25, cooldownTicks: 270,
    startup: 11, active: 30, recovery: 18, airAllowed: true,
    damage: 100, maxHits: 3, multiHitInterval: 12,
    hitstun: 30, blockstun: 15, knockback: 6, launch: -5,
    hitbox: { x: 90, y: -100, w: 210, h: 125 },
    botRange: 240,
    animation: 'skill', effect: 'maki-playful-cloud', sound: 'skill',
  },
  special: {
    id: 'maki-sky-step', kind: 'special', key: 'L',
    name: '空域踏行', nameEn: 'Sky Step', icon: '空',
    description: '踏空气高速移动后俯冲斩（210伤，耗30体力）：地面起跳踏行，空中直接俯冲，落地范围斩击飞。',
    type: 'melee', cost: 30, cooldownTicks: 360,
    startup: 10, active: 14, recovery: 18, airAllowed: true,
    damage: 210, hitstun: 36, blockstun: 18, knockback: 9, launch: -9,
    hitbox: { x: 95, y: -95, w: 220, h: 135 },
    botRange: 460,
    animation: 'skill', effect: 'maki-sky-step', sound: 'skill',
  },
  ultimate: {
    id: 'maki-soul-annihilation', kind: 'ultimate', key: 'H',
    name: '奥义・斩魂绝灭', nameEn: 'Soul Annihilation', icon: '灭',
    description: '突进锁定（560内贴身，耗60体力）：多方向残影斩660伤，附加灵魂创伤8秒（每0.5秒7伤且治疗效果减半，难恢复）。',
    type: 'melee', cost: 60, cooldownTicks: 720,
    startup: 16, active: 6, recovery: 30, airAllowed: true,
    damage: 660, hitstun: 44, blockstun: 22, knockback: 12, launch: -10,
    hitbox: { x: 110, y: -100, w: 260, h: 145 },
    lockRange: 560, botRange: 540,
    invulnDuringStartup: true,
    animation: 'skill', effect: 'maki-soul-annihilation', sound: 'ultimate',
  },
  domain: {
    id: 'maki-asura', kind: 'domain', key: 'G',
    name: '修罗之境', nameEn: 'Asura Realm', icon: '修',
    description: '无领域，无法领域对撞（敌领域本就识别不到真希）。12秒强化感知（耗50体力，CD18秒）：移速+14%、攻击+10%、普攻攻速提升；成功闪避攻击后3秒内下一次命中反击强化（攻击+18%并额外破架势）。',
    type: 'buff', cost: 50, cooldownTicks: 1080,
    startup: 16, active: 2, recovery: 16, airAllowed: true,
    statusId: 'maki-asura', statusStacks: 1, durationTicks: 720,
    animation: 'skill', effect: 'maki-asura', sound: 'skill',
  },
  rct: {
    id: 'maki-limit', kind: 'rct', key: 'R',
    name: '肉体极限', nameEn: 'Body Limit', icon: '极',
    description: '每局一次：解除全部异常状态（减速/麻痹/灵魂创伤/重力等）并回满体力。不回血——她的肉体不需要。',
    type: 'rct', cost: 0, cooldownTicks: 0,
    healFraction: 0, energyRestore: 100, clearAbnormal: true,
    startup: 18, active: 2, recovery: 16, airAllowed: false,
    animation: 'rct', effect: 'maki-limit', sound: 'rct',
  },
};
