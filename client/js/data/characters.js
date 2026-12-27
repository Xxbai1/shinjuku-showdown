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
    stats: { power: 95, speed: 82, range: 64 }, hp: 3500, faction: '咒灵阵营',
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
    stats: { power: 86, speed: 96, range: 90 }, hp: 3000, faction: '咒术师',
  },
  { id: 'yuji', name: 'Yuji Itadori', nameZh: '虎杖悠仁', title: '超人体质', accent: '#ff7a59', hp: 3300, faction: '咒术师', description: '超人般的身体与逕庭拳，血量仅次于宿傩，近身肉搏。被动：超人体质移速强化。', tags: ['高血量', '近战', '逕庭拳'], stats: { power: 90, speed: 88, range: 55 } },
  { id: 'yuta', name: 'Yuta Okkotsu', nameZh: '乙骨忧太', title: '纯爱战神', accent: '#7fd4ff', hp: 3100, faction: '咒术师', description: '太刀居合与里香同行，咒言、模仿与真赝相爱，咒力回复更快。', tags: ['太刀居合', '里香', '模仿'], stats: { power: 88, speed: 84, range: 78 } },
  { id: 'kashimo', name: 'Hajime Kashimo', nameZh: '鹿紫云一', title: '雷电泳者', accent: '#ffe14d', hp: 2900, faction: '独立术师', description: '雷电咒力，速度极快；无领域，G 为幻兽琥珀强化。', tags: ['雷电', '高速度', '幻兽琥珀'], stats: { power: 87, speed: 97, range: 62 } },
  { id: 'mahito', name: 'Mahito', nameZh: '真人', title: '无为转变', accent: '#b8c7ff', hp: 3000, faction: '咒灵阵营', description: '触碰灵魂的无为转变，形态多变，缓慢恢复。', tags: ['灵魂', '变形', '领域'], stats: { power: 84, speed: 90, range: 72 } },
  { id: 'jogo', name: 'Jogo', nameZh: '漏瑚', title: '大地咒灵', accent: '#ff8a3c', hp: 2800, faction: '咒灵阵营', description: '火焰与火山，爆发最高但血量最低。', tags: ['火焰', '高爆发', '陨石'], stats: { power: 96, speed: 76, range: 80 } },
  { id: 'toji', name: 'Toji Fushiguro', nameZh: '伏黑甚尔', title: '术师杀手', accent: '#8fb8d8', hp: 3200, faction: '天与咒缚', description: '天与咒缚：无咒力，蓝量为体力且恢复快；领域识别不到他（必中/领域攻击/负面全免疫），无领域，G为术师狩猎。天逆鉾破一切术式护盾，释魂刀伤及灵魂。', tags: ['天与咒缚', '领域免疫', '武器大师'], stats: { power: 94, speed: 95, range: 74 } },
  { id: 'nanami', name: 'Kento Nanami', nameZh: '七海建人', title: '一级咒术师', accent: '#35d0c0', hp: 3100, faction: '咒术师', description: '十划咒法：7:3分割线暴击，普攻第三下必出分割点，黑闪时机命中暴击翻倍。G加班模式12秒脱外套松领带，暴击率/攻速提升，无领域必吃领域。', tags: ['十划咒法', '暴击', '加班模式'], stats: { power: 90, speed: 80, range: 76 } },
  { id: 'maki', name: 'Maki Zenin', nameZh: '禅院真希・完全觉醒', title: '完全天与咒缚', accent: '#3fae6a', hp: 3150, faction: '天与咒缚', description: '完全天与咒缚：无咒力，蓝量为体力；领域识别不到她（必中/领域攻击/负面全免疫），强化感知。双刀+游云，G修罗之境闪避后反击强化。', tags: ['天与咒缚', '领域免疫', '双刀'], stats: { power: 93, speed: 96, range: 78 } },
  { id: 'megumi', name: 'Megumi Fushiguro', nameZh: '伏黑惠', title: '十种影法术', accent: '#4a6fd8', hp: 2950, faction: '咒术师', description: '十种影法术：玉犬/鵺独立攻击本体同时行动，满象水流击退，H调伏仪式召唤不可控魔虚罗敌我都打，G嵌合暗翳庭不完整领域影子沼泽+影分身。', tags: ['式神', '魔虚罗', '影子领域'], stats: { power: 85, speed: 84, range: 88 } },
  { id: 'nobara', name: 'Nobara Kugisaki', nameZh: '钉崎野蔷薇', title: '刍灵咒法', accent: '#ff8a4a', hp: 2900, faction: '咒术师', description: '刍灵咒法：命中积咒钉印记（上限5），簪引爆、共鸣无视距离与格挡，奥义全部印记转连续灵魂伤害。G百钉咒阵上限8，R不屈意志致命伤保留1HP。', tags: ['咒钉印记', '共鸣', '不屈意志'], stats: { power: 86, speed: 88, range: 82 } },
  { id: 'yuki', name: 'Yuki Tsukumo', nameZh: '九十九由基', title: '特级咒术师', accent: '#ffd94d', hp: 3100, faction: '咒术师', description: '星之怒：虚拟质量强化物理攻击不降移速，星怒重拳强制破防，凰轮重炮贯穿。H黑洞吸引全场持续毁灭、自身也死亡同归于尽，G极限输出15秒攻击+50%普攻破防。', tags: ['星之怒', '破防', '黑洞'], stats: { power: 97, speed: 85, range: 72 } },
  { id: 'higuruma', name: 'Hiromi Higuruma', nameZh: '日车宽见', title: '诛伏赐死', accent: '#e8c85e', hp: 3000, faction: '咒术师', description: '审判记录：敌人用技能/打中日车积罪状（上限5），法槌架势伤害高。H处刑人一剑罪状≥3才解锁；G诛伏赐死长动画后法庭降临15秒没收敌人技能，每3秒审判——有罪获处刑人之剑，无罪领域提前结束。', tags: ['罪状审判', '没收术式', '处刑人一剑'], stats: { power: 89, speed: 80, range: 84 } },
  { id: 'kenjaku', name: 'Kenjaku', nameZh: '羂索', title: '千年术师', accent: '#c792ff', hp: 3100, faction: '反派阵营', description: '咒灵操术与重力，千年布局的幕后黑手。', tags: ['咒灵操术', '重力', '漩涡'], stats: { power: 89, speed: 82, range: 84 } },
];

export function characterById(id) {
  return CHARACTERS.find((c) => c.id === id) || null;
}