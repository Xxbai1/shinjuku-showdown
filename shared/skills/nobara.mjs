/** Kugisaki Nobara — Straw Doll Technique kit.
 * T: hits plant cursed-nail marks on the enemy (max 5; 8 in G form).
 * I detonates every nail, L Resonance ignores distance and normal
 * guard, H converts all marks into continuous soul damage.
 * G 百钉咒阵 is a 12s form, not a domain: normals plant an extra nail
 * and the mark cap rises to 8. R is a passive trigger (lethal hit
 * leaves 1 HP + 30 energy, once per round), never manually cast. */
export const NOBARA_SKILLS = {
  skill1: {
    id: 'nobara-nails', kind: 'skill1', key: 'U',
    name: '飞钉', nameEn: 'Flying Nails', icon: '钉',
    description: '挥锤射出三枚咒钉（每枚55伤，耗15咒力，可空中）：每枚命中附加1层咒钉印记。',
    type: 'mechanic', cost: 15, cooldownTicks: 204,
    startup: 11, active: 2, recovery: 16, airAllowed: true,
    damage: 55, botRange: 820,
    animation: 'skill', effect: 'nobara-nails', sound: 'skill',
  },
  skill2: {
    id: 'nobara-hairpin', kind: 'skill2', key: 'I',
    name: '簪', nameEn: 'Hairpin', icon: '簪',
    description: '引爆场上全部咒钉印记（耗25咒力）：每枚独立65伤并击飞，消耗全部印记。无印记时空放。',
    type: 'mechanic', cost: 25, cooldownTicks: 324,
    startup: 13, active: 2, recovery: 18, airAllowed: true,
    damage: 65, botRange: 9999,
    animation: 'skill', effect: 'nobara-hairpin', sound: 'skill',
  },
  special: {
    id: 'nobara-resonance', kind: 'special', key: 'L',
    name: '共鸣', nameEn: 'Resonance', icon: '共',
    description: '锤击稻草人共鸣带印记的敌人（耗30咒力）：无视距离与普通格挡，120伤+每层印记35伤，不消耗印记。无印记时空放。',
    type: 'mechanic', cost: 30, cooldownTicks: 468,
    startup: 15, active: 2, recovery: 20, airAllowed: true,
    damage: 120, botRange: 9999,
    animation: 'skill', effect: 'nobara-resonance', sound: 'skill',
  },
  ultimate: {
    id: 'nobara-ult-resonance', kind: 'ultimate', key: 'H',
    name: '奥义・刍灵共鸣', nameEn: 'Straw Doll Resonance', icon: '刍',
    description: '全部印记转为连续灵魂伤害（耗60咒力）：150伤+每层105伤分段打入，层数越高越痛，消耗全部印记。无印记时只有基础段。',
    type: 'mechanic', cost: 60, cooldownTicks: 912,
    startup: 18, active: 2, recovery: 24, airAllowed: true,
    damage: 150, botRange: 9999,
    animation: 'skill', effect: 'nobara-ult-resonance', sound: 'ultimate',
  },
  domain: {
    id: 'nobara-nail-array', kind: 'domain', key: 'G',
    name: '百钉咒阵', nameEn: 'Hundred Nail Array', icon: '阵',
    description: '无领域，无法领域对撞，必吃敌领域。12秒强化（耗50咒力，CD21.6秒）：普攻额外生成1枚咒钉，印记上限5→8，移速/攻击提升。',
    type: 'buff', cost: 50, cooldownTicks: 1296,
    startup: 16, active: 2, recovery: 16, airAllowed: true,
    statusId: 'nobara-array', statusStacks: 1, durationTicks: 720,
    animation: 'skill', effect: 'nobara-nail-array', sound: 'skill',
  },
  rct: {
    id: 'nobara-undying', kind: 'rct', key: 'R',
    name: '不屈意志', nameEn: 'Undying Will', icon: '屈',
    description: '被动触发，每局一次：受到致命伤时保留1HP并恢复30咒力，短暂无敌。不能手动释放。',
    type: 'rct', cost: 0, cooldownTicks: 0, passiveTrigger: true,
    startup: 1, active: 1, recovery: 1, airAllowed: true,
    animation: 'rct', effect: 'nobara-undying', sound: 'rct',
  },
};
