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
    stats: { power: 95, speed: 82, range: 64 },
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
    stats: { power: 86, speed: 96, range: 90 },
  },
];

export function characterById(id) {
  return CHARACTERS.find((c) => c.id === id) || null;
}
