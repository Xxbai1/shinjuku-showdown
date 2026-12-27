/**
 * StatusEffectConfig — universal Buff/Debuff registry for all characters.
 * Add a status here; server StatusEffectSystem applies/stacks/expires it.
 * modifier keys: attack, defense (damage taken), speed, energyRegen.
 */
export const STATUS_EFFECTS = {
  'attack-up': { type: 'buff', icon: '攻', name: '攻击强化', maxStacks: 5, canStack: true, modifier: { attack: 0.06 }, description: '攻击力提高' },
  'defense-up': { type: 'buff', icon: '守', name: '防御强化', maxStacks: 5, canStack: true, modifier: { defense: -0.06 }, description: '受到伤害降低' },
  'speed-up': { type: 'buff', icon: '疾', name: '速度强化', maxStacks: 3, canStack: true, modifier: { speed: 0.1 }, description: '移动速度提高' },
  'energy-up': { type: 'buff', icon: '咒', name: '咒力涌动', maxStacks: 3, canStack: true, modifier: { energyRegen: 0.25 }, description: '咒力恢复提高' },
  'super-armor': { type: 'buff', icon: '霸', name: '霸体', maxStacks: 1, canStack: false, modifier: {}, description: '减少受击打断' },
  'domain': { type: 'special', icon: '领', name: '领域展开', maxStacks: 1, canStack: false, modifier: {}, description: '领域持续中' },
  'guaranteed-hit': { type: 'debuff', icon: '必', name: '必中', maxStacks: 1, canStack: false, modifier: {}, description: '领域必中效果' },
  'defense-down': { type: 'debuff', icon: '破', name: '防御降低', maxStacks: 5, canStack: true, modifier: { defense: 0.06 }, description: '受到伤害提高' },
  'speed-down': { type: 'debuff', icon: '缓', name: '速度降低', maxStacks: 3, canStack: true, modifier: { speed: -0.12 }, description: '移动速度降低' },
  'energy-down': { type: 'debuff', icon: '滞', name: '咒力滞涩', maxStacks: 3, canStack: true, modifier: { energyRegen: -0.25 }, description: '咒力恢复降低' },
  'technique-burnout': { type: 'debuff', icon: '熔', name: '术式熔断', maxStacks: 1, canStack: false, modifier: {}, description: '领域后术式暂时无法使用' },
  'mark': { type: 'debuff', icon: '印', name: '标记', maxStacks: 5, canStack: true, modifier: {}, description: '被标记' },
  'six-eyes': { type: 'special', icon: '眼', name: 'SIX EYES', maxStacks: 1, canStack: false, modifier: {}, description: '咒力回复 1.5 倍' },
  'infinity': { type: 'buff', icon: '∞', name: 'INFINITY', maxStacks: 1, canStack: false, modifier: {}, description: '无下限防御' },
  'precision': { type: 'buff', icon: '准', name: 'PRECISION', maxStacks: 5, canStack: true, modifier: { energyRegen: 0.08 }, description: '精准层数提高咒力回复' },
  'blue-active': { type: 'special', icon: '苍', name: 'BLUE ACTIVE', maxStacks: 1, canStack: false, modifier: {}, description: '苍在场' },
  'red-active': { type: 'special', icon: '赫', name: 'RED ACTIVE', maxStacks: 1, canStack: false, modifier: {}, description: '赫在场' },
  'purple-ready': { type: 'special', icon: '茈', name: 'PURPLE READY', maxStacks: 1, canStack: false, modifier: {}, description: '可融合虚式茈' },
  'king-of-curses': { type: 'special', icon: '王', name: 'KING OF CURSES', maxStacks: 1, canStack: false, modifier: {}, description: '诅咒之王被动' },
  'slash-mark': { type: 'debuff', icon: '斩', name: 'SLASH MARK', maxStacks: 5, canStack: true, modifier: {}, description: '斩击印记，满层可被消耗' },
  'slash-ready': { type: 'special', icon: '裂', name: 'SLASH READY', maxStacks: 1, canStack: false, modifier: {}, description: '印记满层，下次斩击消耗' },
  'yuji-passive': { type: 'special', icon: '虎', name: '超人体质', maxStacks: 1, canStack: false, modifier: { speed: 0.05 }, description: '超人般的身体能力' },
  'yuta-passive': { type: 'special', icon: '乙', name: '里香同行', maxStacks: 1, canStack: false, modifier: {}, description: '咒力总量庞大，回复更快' },
  'kashimo-passive': { type: 'special', icon: '鹿', name: '雷电咒力', maxStacks: 1, canStack: false, modifier: { speed: 0.06 }, description: '咒力带电' },
  'mahito-passive': { type: 'special', icon: '真', name: '无为转变', maxStacks: 1, canStack: false, modifier: {}, description: '灵魂形态缓慢恢复' },
  'jogo-passive': { type: 'special', icon: '漏', name: '大地咒灵', maxStacks: 1, canStack: false, modifier: { attack: 0.04 }, description: '火焰咒力' },
  'kenjaku-passive': { type: 'special', icon: '羂', name: '千年术师', maxStacks: 1, canStack: false, modifier: {}, description: '千年经验' },
  'toji-passive': { type: 'special', icon: '缚', name: '天与咒缚・免疫', maxStacks: 1, canStack: false, modifier: { speed: 0.07 }, description: '无咒力，蓝量为体力（恢复快）；移速/攻速/跳跃提升；领域必中/领域攻击/领域负面全部无效——领域识别不到他' },
  'toji-hunt': { type: 'buff', icon: '狩', name: '术师狩猎', maxStacks: 1, canStack: false, modifier: { speed: 0.18, attack: 0.12 }, description: '12秒：移速/攻击/普攻攻速提升，闪避冷却减半' },
  'soul-wound': { type: 'debuff', icon: '裂', name: '灵魂创伤', maxStacks: 1, canStack: false, modifier: {}, description: '释魂刀：4秒灵魂创伤，每0.5秒9伤（刷新不叠加）' },
  'charge': { type: 'special', icon: '荷', name: '电荷', maxStacks: 5, canStack: true, modifier: {}, description: '鹿紫云电荷，L消耗强化' },
  'bf-potential': { type: 'special', icon: '潜', name: '黑闪潜能', maxStacks: 5, canStack: true, modifier: {}, description: '虎杖精准度' },
  'rika-summoned': { type: 'special', icon: '里', name: '里香降临', maxStacks: 1, canStack: false, modifier: {}, description: '里香实体化协助战斗' },
  'rika-bond': { type: 'special', icon: '里', name: '里香连接', maxStacks: 5, canStack: true, modifier: { defense: -0.04 }, description: '乙骨与里香连接' },
  'soul-erosion': { type: 'debuff', icon: '蚀', name: '灵魂侵蚀', maxStacks: 1, canStack: false, modifier: {}, description: '真人平A命中：3秒持续扣血（刷新不叠加）' },
  'soul-form': { type: 'special', icon: '魂', name: '灵魂形态', maxStacks: 5, canStack: true, modifier: { attack: 0.05 }, description: '真人形态能量' },
  'slow': { type: 'debuff', icon: '缠', name: '缠绕减速', maxStacks: 1, canStack: false, modifier: { speed: 0.55 }, description: '鳗鱼咒灵缠绕，移速降低' },
  'heat': { type: 'special', icon: '热', name: '火山热量', maxStacks: 5, canStack: true, modifier: {}, description: '漏瑚热量，满层强化下次技能' },
  'spirit-stock': { type: 'special', icon: '储备', name: '咒灵储备', maxStacks: 5, canStack: true, modifier: {}, description: '羂索咒灵储备' },
  'cursed-fist': { type: 'buff', icon: '拳', name: '咒力附魔拳头', maxStacks: 1, canStack: false, modifier: { attack: 0.18 }, description: '虎杖附魔：普攻强化+黑红电弧' },
  'fated-black-flash': { type: 'special', icon: '宿', name: '宿命的黑闪', maxStacks: 1, canStack: false, modifier: {}, description: '虎杖VS宿傩：黑闪窗口变宽' },
  'black-flash-stack': { type: 'special', icon: '黑', name: '黑闪连锁', maxStacks: 9, canStack: true, modifier: { attack: 0.03 }, description: '黑闪连锁叠层' },
};

/** Per-character domain/burnout rules (future characters add entries). */
export const DOMAIN_RULES = {
  gojo: { burnoutTicks: 300, burnoutSkills: ['skill1', 'skill2', 'special', 'ultimate', 'domain'] },
  sukuna: { burnoutTicks: 300, burnoutSkills: ['skill1', 'skill2', 'special', 'ultimate', 'domain'] },
  default: { burnoutTicks: 300, burnoutSkills: ['skill1', 'skill2', 'special', 'ultimate', 'domain'] },
};

/** CharacterMechanicConfig — per-character unique mechanics. */
export const CHARACTER_MECHANICS = {
  gojo: {
    passiveMechanic: 'six-eyes', uniqueResources: ['precision'],
    stackMechanics: { precision: { maxStacks: 5, decayTicks: 360 } },
    skillInteractions: { blue: 'blue-active', red: 'red-active', infinity: 'infinity' },
  },
  yuji: { passiveMechanic: 'yuji-passive', uniqueResources: [] },
  yuta: { passiveMechanic: 'yuta-passive', uniqueResources: [] },
  kashimo: { passiveMechanic: 'kashimo-passive', uniqueResources: [] },
  mahito: { passiveMechanic: 'mahito-passive', uniqueResources: [] },
  jogo: { passiveMechanic: 'jogo-passive', uniqueResources: [] },
  kenjaku: { passiveMechanic: 'kenjaku-passive', uniqueResources: [] },
  toji: { passiveMechanic: 'toji-passive', uniqueResources: [] },
  sukuna: {
    passiveMechanic: 'king-of-curses', uniqueResources: ['slash-mark'],
    stackMechanics: { slashMark: { maxStacks: 5, decayTicks: 480, consumeBonus: 70 } },
    skillInteractions: { consumeOn: ['sukuna-dismantle', 'sukuna-cleave', 'sukuna-spiderweb'] },
  },
};
