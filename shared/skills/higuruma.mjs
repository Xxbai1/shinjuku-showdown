/** Hiromi Higuruma — Deadly Sentencing kit.
 * T 审判记录: the enemy accumulates 罪状 (crime charges, max 5) —
 * using a skill or landing a clean hit on Higuruma adds charges;
 * charges decay if the enemy behaves. U/I feed charges directly.
 * H 处刑人一剑 only unlocks at 罪状≥3 or after a guilty verdict,
 * damage scales with charges. G 诛伏赐死 is a true 15s courtroom
 * domain with a long cinematic opening: inside, the enemy's skills
 * are confiscated/sealed and every 3s a trial is held — 罪状≥3 is
 * guilty (confiscation continues, Higuruma gains the Executioner's
 * Sword, H empowered); below that is innocent and the domain ends
 * early with technique burnout. R heals 35% once per round. */
export const HIGURUMA_SKILLS = {
  skill1: {
    id: 'higuruma-gavel', kind: 'skill1', key: 'U',
    name: '法槌重击', nameEn: 'Gavel Strike', icon: '槌',
    description: '法槌变大砸地（180伤，耗18咒力）：地面震荡波击退，架势伤害高；命中附加1条罪状。',
    type: 'aoe', cost: 18, cooldownTicks: 150,
    startup: 13, active: 4, recovery: 20, airAllowed: true,
    damage: 180, hitstun: 34, blockstun: 19, knockback: 13, launch: -8,
    hitbox: { x: 108, y: -72, w: 236, h: 156 },
    botRange: 300,
    animation: 'skill', effect: 'higuruma-gavel', sound: 'skill',
  },
  skill2: {
    id: 'higuruma-evidence', kind: 'skill2', key: 'I',
    name: '证据提交', nameEn: 'Evidence Submission', icon: '证',
    description: '扔出一叠证据文件（140伤，耗20咒力）：命中附加2条罪状并减速2.5秒。',
    type: 'projectile', cost: 20, cooldownTicks: 210,
    startup: 12, active: 2, recovery: 18, airAllowed: true,
    damage: 140, hitstun: 30, blockstun: 16,
    projectile: { speed: 13.5, radius: 30, lifeTicks: 70, gravity: 0.12, spawnHeight: 104, piercing: false },
    knockback: 7, launch: -4,
    botRange: 860,
    animation: 'skill', effect: 'higuruma-evidence', sound: 'skill',
  },
  special: {
    id: 'higuruma-adjourn', kind: 'special', key: 'L',
    name: '休庭', nameEn: 'Adjournment', icon: '休',
    description: '举槌宣布休庭（耗25咒力）：短暂无敌并击退身边敌人（90伤），恢复30咒力。',
    type: 'mechanic', cost: 25, cooldownTicks: 420,
    startup: 8, active: 2, recovery: 20, airAllowed: true,
    damage: 90, botRange: 240,
    animation: 'skill', effect: 'higuruma-adjourn', sound: 'skill',
  },
  ultimate: {
    id: 'higuruma-executioner', kind: 'ultimate', key: 'H',
    name: '处刑人一剑', nameEn: "Executioner's Sword", icon: '剑',
    description: '仅敌人罪状≥3或有罪判决后可用（耗60咒力）：「有罪——处刑。」伤害随罪状提升（每条+90），消耗全部罪状；有罪后持剑强化版伤害更高。',
    type: 'mechanic', cost: 60, cooldownTicks: 720,
    startup: 16, active: 2, recovery: 24, airAllowed: true,
    damage: 320, botRange: 460,
    animation: 'skill', effect: 'higuruma-executioner', sound: 'ultimate',
  },
  domain: {
    id: 'higuruma-deadly-sentencing', kind: 'domain', key: 'G',
    name: '诛伏赐死', nameEn: 'Deadly Sentencing', icon: '判',
    description: '领域展开・诛伏赐死（耗80咒力）：长动画后法庭降临15秒，永不被领域对撞抵消——与敌领域共存（法庭背景/没收/审判优先，敌必中照常），敌人技能被没收封印（领域可开但只能共存）；每3秒审判——罪状≥3有罪（没收延续+处刑人之剑），有罪时小概率判死刑直接处决（满5罪15%/有罪10%，甚尔真希免疫），罪不足无罪领域提前结束并熔断。',
    type: 'domain', cost: 80, cooldownTicks: 1500,
    startup: 24, active: 2, recovery: 18, airAllowed: true,
    invulnDuringStartup: true, domainStyle: 'court',
    durationTicks: 900, tickInterval: 75, tickDamage: 9, tickStun: 22,
    animation: 'skill', effect: 'higuruma-deadly-sentencing', sound: 'skill',
  },
  rct: {
    id: 'higuruma-rct', kind: 'rct', key: 'R',
    name: '反转术式', nameEn: 'Reverse Cursed Technique', icon: '反',
    description: '每局一次：恢复35%生命。地面自由行动时使用，施放中可被打断（打断不消耗次数）。',
    type: 'rct', cost: 0, cooldownTicks: 0,
    healFraction: 0.35,
    startup: 20, active: 2, recovery: 16, airAllowed: false,
    animation: 'rct', effect: 'higuruma-rct', sound: 'rct',
  },
};
