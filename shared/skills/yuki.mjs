/** Tsukumo Yuki — Star Rage kit.
 * T 星之怒: virtual mass on every physical attack (+12% attack)
 * with no speed penalty. G is a 15s limit-output form, not a domain.
 * H creates a real black hole: it pulls and damages EVERY fighter
 * (allies and Yuki herself included) and Yuki dies when it collapses
 * — mutual destruction is settled as a draw / double relay swap. */
export const YUKI_SKILLS = {
  skill1: {
    id: 'yuki-star-punch', kind: 'skill1', key: 'U',
    name: '星怒重拳', nameEn: 'Star Rage Punch', icon: '星',
    description: '虚拟质量灌注的突进重拳（210伤，耗18咒力）：强制破防——防御挡下也直接破防，命中强力击飞。',
    type: 'melee', cost: 18, cooldownTicks: 190,
    startup: 10, active: 5, recovery: 18, airAllowed: true,
    damage: 210, hitstun: 38, blockstun: 18, knockback: 13, launch: -11,
    hitbox: { x: 90, y: -100, w: 200, h: 120 },
    dashDistance: 220, guardBreak: true, botRange: 400,
    animation: 'skill', effect: 'yuki-star-punch', sound: 'skill',
  },
  skill2: {
    id: 'yuki-garuda-cannon', kind: 'skill2', key: 'I',
    name: '凰轮重炮', nameEn: 'Garuda Cannon', icon: '凰',
    description: '一脚踢出式神凰轮（240伤，耗25咒力）：球形凰轮带虚拟质量贯穿飞行，撞谁谁飞。',
    type: 'projectile', cost: 25, cooldownTicks: 270,
    startup: 13, active: 2, recovery: 18, airAllowed: true,
    damage: 240, hitstun: 36, blockstun: 18, knockback: 12, launch: -8,
    projectile: { speed: 15, radius: 44, lifeTicks: 95, gravity: 0, spawnHeight: 92, piercing: true },
    botRange: 860,
    animation: 'skill', effect: 'yuki-garuda-cannon', sound: 'skill',
  },
  special: {
    id: 'yuki-garuda-bind', kind: 'special', key: 'L',
    name: '凰轮重缚', nameEn: 'Garuda Bind', icon: '缚',
    description: '凰轮缠绕束缚对手（90伤，耗30咒力，650内）：定身1.2秒，接星怒重拳。防御挡下只吃削血不束缚。',
    type: 'mechanic', cost: 30, cooldownTicks: 420,
    startup: 14, active: 2, recovery: 20, airAllowed: true,
    damage: 90, botRange: 650,
    animation: 'skill', effect: 'yuki-garuda-bind', sound: 'skill',
  },
  ultimate: {
    id: 'yuki-black-hole', kind: 'ultimate', key: 'H',
    name: '终极奥义・黑洞', nameEn: 'Black Hole', icon: '洞',
    description: '同归于尽（耗70咒力）：在身前生成黑洞5秒，吸引全场角色并持续毁灭伤害（敌我都吃，防御减半），崩塌时大爆炸且由基自身死亡。双方同死按平局/车轮双换人结算。',
    type: 'mechanic', cost: 70, cooldownTicks: 1500,
    startup: 30, active: 2, recovery: 24, airAllowed: false,
    damage: 55, botRange: 900,
    animation: 'skill', effect: 'yuki-black-hole', sound: 'ultimate',
  },
  domain: {
    id: 'yuki-star-limit', kind: 'domain', key: 'G',
    name: '星之怒・极限输出', nameEn: 'Star Rage: Limit Output', icon: '怒',
    description: '无领域，无法领域对撞，必吃敌领域。15秒极限输出（耗55咒力，CD20秒）：攻击+50%，普攻命中防御直接破防，移速不降。',
    type: 'buff', cost: 55, cooldownTicks: 1200,
    startup: 16, active: 2, recovery: 16, airAllowed: true,
    statusId: 'yuki-limit', statusStacks: 1, durationTicks: 900,
    animation: 'skill', effect: 'yuki-star-limit', sound: 'skill',
  },
  rct: {
    id: 'yuki-rct', kind: 'rct', key: 'R',
    name: '反转术式', nameEn: 'Reverse Cursed Technique', icon: '反',
    description: '每局一次：恢复35%生命并解除全部异常状态。地面自由行动时使用。',
    type: 'rct', cost: 0, cooldownTicks: 0,
    healFraction: 0.35, clearAbnormal: true,
    startup: 20, active: 2, recovery: 16, airAllowed: false,
    animation: 'rct', effect: 'yuki-rct', sound: 'rct',
  },
};
