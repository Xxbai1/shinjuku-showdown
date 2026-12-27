/**
 * Character roster. Phase 1 uses this for the select screen only;
 * Phase 2 extends each entry with combat stats (hp, speed, skills…)
 * and sprite/animation keys, so battle code reads from the same source.
 */
export const CHARACTERS = [
  {
    id: 'sukuna',
    name: 'Ryomen Sukuna',
    nameZh: '两面宿傩',
    title: '诅咒之王',
    side: 'left',
    accent: '#ff3355',
    description: '斩击的支配者。打法侵略性极强，近身压制、连段爆发。被动：反转术式持续缓慢回血。',
    tags: ['近战压制', '高爆发', '持续回血'],
    stats: { power: 95, speed: 82, range: 64 }, hp: 3000, faction: '咒灵阵营',
  },
  {
    id: 'gojo',
    name: 'Satoru Gojo',
    nameZh: '五条悟',
    title: '最强咒术师',
    side: 'right',
    accent: '#33aaff',
    description: '无下限术式加身。机动与远程牵制拉满，靠空间感把对手玩弄于股掌。',
    tags: ['高机动', '远程牵制', '无下限'],
    stats: { power: 86, speed: 96, range: 90 }, hp: 2500, faction: '咒术师',
  },
  { id: 'yuji', name: 'Yuji Itadori', nameZh: '虎杖悠仁', title: '超人体质', accent: '#ff7a59', hp: 2800, faction: '咒术师', description: '超人般的身体与逕庭拳，血量仅次于宿傩，近身肉搏。被动：超人体质移速强化。', tags: ['高血量', '近战', '逕庭拳'], stats: { power: 90, speed: 88, range: 55 } },
  { id: 'yuta', name: 'Yuta Okkotsu', nameZh: '乙骨忧太', title: '纯爱战神', accent: '#7fd4ff', hp: 2600, faction: '咒术师', description: '太刀居合与里香同行，咒言、模仿与真赝相爱，咒力回复更快。', tags: ['太刀居合', '里香', '模仿'], stats: { power: 88, speed: 84, range: 78 } },
  { id: 'kashimo', name: 'Hajime Kashimo', nameZh: '鹿紫云一', title: '雷电泳者', accent: '#ffe14d', hp: 2400, faction: '独立术师', description: '雷电咒力，速度极快；无领域，G 为幻兽琥珀强化。', tags: ['雷电', '高速度', '幻兽琥珀'], stats: { power: 87, speed: 97, range: 62 } },
  { id: 'mahito', name: 'Mahito', nameZh: '真人', title: '无为转变', accent: '#b8c7ff', hp: 2500, faction: '咒灵阵营', description: '触碰灵魂的无为转变，形态多变，缓慢恢复。', tags: ['灵魂', '变形', '领域'], stats: { power: 84, speed: 90, range: 72 } },
  { id: 'jogo', name: 'Jogo', nameZh: '漏瑚', title: '大地咒灵', accent: '#ff8a3c', hp: 2300, faction: '咒灵阵营', description: '火焰与火山，爆发最高但血量最低。', tags: ['火焰', '高爆发', '陨石'], stats: { power: 96, speed: 76, range: 80 } },
  { id: 'toji', name: 'Toji Fushiguro', nameZh: '伏黑甚尔', title: '术师杀手', accent: '#8fb8d8', hp: 2700, faction: '天与咒缚', description: '天与咒缚：无咒力，蓝量为体力且恢复快；领域识别不到他（必中/领域攻击/负面全免疫），无领域，G为术师狩猎。天逆鉾破一切术式护盾，释魂刀伤及灵魂。', tags: ['天与咒缚', '领域免疫', '武器大师'], stats: { power: 94, speed: 95, range: 74 } },
  { id: 'kenjaku', name: 'Kenjaku', nameZh: '羂索', title: '千年术师', accent: '#c792ff', hp: 2600, faction: '反派阵营', description: '咒灵操术与重力，千年布局的幕后黑手。', tags: ['咒灵操术', '重力', '漩涡'], stats: { power: 89, speed: 82, range: 84 } },
];

export function characterById(id) {
  return CHARACTERS.find((c) => c.id === id) || null;
}