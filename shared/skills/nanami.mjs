/** Nanami Kento — Ratio Technique / overtime kit.
 * T 十划咒法 is deterministic (no RNG): eligible hits build ratio
 * charge, the 3rd normal of a Black Flash cycle always crits, and a
 * successful Black Flash timing press doubles that crit bonus.
 * G is a 12s overtime form, not a domain: it can never clash and
 * Nanami still eats enemy domains (guaranteed-hit ticks halved). */
export const NANAMI_SKILLS = {
  skill1: {
    id: 'nanami-blunt-sweep', kind: 'skill1', key: 'U',
    name: '钝刀横斩', nameEn: 'Blunt Blade Sweep', icon: '钝',
    description: '裹斑点布钝刀大范围横扫（201伤，耗15咒力）：命中积1层「加班标记」（上限5，防御命中也积），暴击时消耗标记每层额外+12伤。',
    type: 'aoe', cost: 15, cooldownTicks: 150,
    startup: 11, active: 5, recovery: 17, airAllowed: true,
    damage: 201, hitstun: 34, blockstun: 17, knockback: 7, launch: -4,
    hitbox: { x: 95, y: -100, w: 230, h: 125 },
    botRange: 320,
    animation: 'skill', effect: 'nanami-blunt-sweep', sound: 'skill',
  },
  skill2: {
    id: 'nanami-rubble', kind: 'skill2', key: 'I',
    name: '瓦落瓦落', nameEn: 'Collapse', icon: '瓦',
    description: '咒力灌入地面，敌人脚下碎石爆起成墙尖刺（288伤，耗25咒力）：0.5秒预警后范围击飞，可瞬步/走位躲开。',
    type: 'mechanic', cost: 25, cooldownTicks: 240,
    startup: 14, active: 2, recovery: 20, airAllowed: true,
    damage: 288, hitstun: 38, blockstun: 18, knockback: 8, launch: -14,
    botRange: 640,
    animation: 'skill', effect: 'nanami-rubble', sound: 'skill',
  },
  special: {
    id: 'nanami-tie-bind', kind: 'special', key: 'L',
    name: '领带束缚', nameEn: 'Tie Bind', icon: '带',
    description: '甩出斑点领带缠住对手（130伤，耗30咒力，判定约320）：未被防御的命中把对手拉至身前并定身0.8秒，接暴击。防御挡下不拉人。',
    type: 'melee', cost: 30, cooldownTicks: 360,
    startup: 13, active: 5, recovery: 20, airAllowed: true,
    damage: 130, hitstun: 48, blockstun: 18, knockback: 0, launch: 0,
    hitbox: { x: 150, y: -95, w: 340, h: 125 },
    pullToFront: true, rootTicks: 48, botRange: 340,
    animation: 'skill', effect: 'nanami-tie-bind', sound: 'skill',
  },
  ultimate: {
    id: 'nanami-overtime-ult', kind: 'ultimate', key: 'H',
    name: '奥义・我讨厌加班', nameEn: 'I Hate Overtime', icon: '班',
    description: '突进锁定（540内贴身，耗60咒力）：钝刀连斩700伤，终结7:3一刀两断全屏分割线，五段顿帧演出。空放也有完整突进。',
    type: 'melee', cost: 60, cooldownTicks: 720,
    startup: 16, active: 6, recovery: 30, airAllowed: true,
    damage: 700, hitstun: 44, blockstun: 22, knockback: 12, launch: -10,
    hitbox: { x: 110, y: -100, w: 270, h: 145 },
    lockRange: 540, botRange: 520,
    invulnDuringStartup: true,
    animation: 'skill', effect: 'nanami-overtime-ult', sound: 'ultimate',
  },
  domain: {
    id: 'nanami-overtime-form', kind: 'domain', key: 'G',
    name: '加班模式', nameEn: 'Overtime Mode', icon: '加',
    description: '无领域，无法领域对撞，必吃敌领域（但加班中领域必中tick减半）。12秒强化（耗55咒力，CD18秒）：脱外套松领带卷袖，移速+12%、攻击+10%、普攻攻速提升、暴击充能大幅加快。',
    type: 'buff', cost: 55, cooldownTicks: 1080,
    startup: 16, active: 2, recovery: 16, airAllowed: true,
    statusId: 'nanami-overtime', statusStacks: 1, durationTicks: 720,
    animation: 'skill', effect: 'nanami-overtime-form', sound: 'skill',
  },
  rct: {
    id: 'nanami-rct', kind: 'rct', key: 'R',
    name: '反转术式', nameEn: 'Reverse Cursed Technique', icon: '反',
    description: '每局一次：生命回满。地面自由行动时使用，施放中可被打断（打断不消耗次数）。',
    type: 'rct', cost: 0, cooldownTicks: 0,
    startup: 20, active: 2, recovery: 16, airAllowed: false,
    animation: 'rct', effect: 'nanami-rct', sound: 'rct',
  },
};
