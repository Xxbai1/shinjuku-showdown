/**
 * Contextual battle hints (client-only).
 *
 * Hints appear only at the relevant moment, fade out, and each hint id
 * has a cooldown so the same tip never spams. The whole system can be
 * switched off in settings; settlement/system messages are unaffected
 * (they don't go through here).
 *
 * Pure logic: feed a context object + clock, get at most one hint.
 * Text is built by the caller with current key labels via `key(name)`.
 */

export const HINT_DEFS = [
  // id, cooldown ms, priority (higher wins when several trigger at once)
  { id: 'pursuit-window', cooldownMs: 20000, priority: 95 },
  { id: 'substitution-escape', cooldownMs: 25000, priority: 85 },
  { id: 'parry-window', cooldownMs: 25000, priority: 75 },
  { id: 'blackflash-window', cooldownMs: 9000, priority: 90 },
  { id: 'domain-warning', cooldownMs: 12000, priority: 80 },
  { id: 'posture-danger', cooldownMs: 15000, priority: 70 },
  { id: 'your-turn', cooldownMs: 20000, priority: 60 },
  { id: 'ultimate-ready', cooldownMs: 30000, priority: 40 },
  { id: 'skill-ready', cooldownMs: 30000, priority: 30 },
  { id: 'opening', cooldownMs: 60000, priority: 20 },
];

const DEF_BY_ID = Object.fromEntries(HINT_DEFS.map((d) => [d.id, d]));

/**
 * Decide which hint (if any) triggers for this context.
 * ctx: {
 *   phase, active (I'm fighting), waiting (relay queue),
 *   fightAgeMs (ms since FIGHT), energy, skillCost, ultimateCost,
 *   blackFlashWindow (bool), posture, guardBroken,
 *   domainWarning (enemy domain attack about to land near me),
 *   justBecameActive (bool, edge),
 * }
 */
export function triggeredHints(ctx) {
  const out = [];
  if (!ctx || ctx.phase !== 'fight') return out;
  if (ctx.active && ctx.pursuitWindow) out.push('pursuit-window');
  if (ctx.active && ctx.canSubstitute) out.push('substitution-escape');
  if (ctx.active && ctx.parryWindow) out.push('parry-window');
  if (ctx.active && ctx.blackFlashWindow) out.push('blackflash-window');
  if (ctx.active && ctx.domainWarning) out.push('domain-warning');
  if (ctx.active && ctx.posture >= 70 && !ctx.guardBroken) out.push('posture-danger');
  if (ctx.justBecameActive) out.push('your-turn');
  if (ctx.active && ctx.ultimateCost != null && ctx.energy >= ctx.ultimateCost) {
    out.push('ultimate-ready');
  }
  if (ctx.active && ctx.skillCost != null && ctx.energy >= ctx.skillCost
      && (ctx.ultimateCost == null || ctx.energy < ctx.ultimateCost)) {
    out.push('skill-ready');
  }
  if (ctx.active && ctx.fightAgeMs != null && ctx.fightAgeMs < 4000) out.push('opening');
  return out;
}

export class HintEngine {
  constructor() {
    this.lastShownAt = new Map(); // hint id -> ms timestamp
    this.enabled = true;
  }

  reset() {
    this.lastShownAt.clear();
  }

  /**
   * Returns the hint id to show now, or null. Records the show time so
   * the same hint respects its cooldown. Disabled engine shows nothing.
   */
  evaluate(ctx, nowMs) {
    if (!this.enabled) return null;
    const candidates = triggeredHints(ctx)
      .filter((id) => {
        const last = this.lastShownAt.get(id);
        return last === undefined || nowMs - last >= DEF_BY_ID[id].cooldownMs;
      })
      .sort((a, b) => DEF_BY_ID[b].priority - DEF_BY_ID[a].priority);
    if (!candidates.length) return null;
    const id = candidates[0];
    this.lastShownAt.set(id, nowMs);
    return id;
  }
}

/** Hint text with current key labels. `key(actionId)` -> label string. */
export function hintText(id, key, extra = {}) {
  switch (id) {
    case 'opening':
      return `${key('left')}/${key('right')} 移动 · ${key('jump')} 跳跃 · ${key('attack')} 普攻连招 · ${key('guard')} 防御`;
    case 'skill-ready':
      return ['toji', 'maki'].includes(extra.characterId)
        ? `体力够了：${key('skill1')}/${key('skill2')} 放技能，${key('special')} 特殊技`
        : `咒力够了：${key('skill1')}/${key('skill2')} 放技能，${key('special')} 特殊技`;
    case 'ultimate-ready':
      return ['toji', 'maki'].includes(extra.characterId)
        ? `奥义就绪：按 ${key('ultimate')} 释放${extra.ultimateName ? `「${extra.ultimateName}」` : ''}，${key('domain')} 强化形态`
        : `奥义就绪：按 ${key('ultimate')} 释放${extra.ultimateName ? `「${extra.ultimateName}」` : ''}，${key('domain')} 领域`;
    case 'pursuit-window':
      return `追击窗口！朝敌人方向+${key('attack')} 瞬步续连（10蓝）`;
    case 'substitution-escape':
      return ['toji', 'maki'].includes(extra.characterId)
        ? `被连招了：按 ${key('substitution')} 无影闪身到对手身后（18体力/CD5秒，现身无敌约1秒+移速爆发，攻击会提前结束无敌）`
        : `被连招了：按 ${key('substitution')} 替身术脱身到对手身后（25蓝/CD7秒，现身无敌0.8秒+移速爆发，攻击会提前结束无敌）`;
    case 'parry-window':
      return `防住了！立刻按 ${key('attack')} 弹反，或防御中按 ${key('dash')} 格挡推开`;
    case 'blackflash-window':
      return `黑闪窗口！圆环重合瞬间按 ${key('blackflash')}`;
    case 'posture-danger':
      return `架势快满了！别一直防御，按 ${key('shunpo')} 瞬步拉开距离`;
    case 'domain-warning':
      return ['toji', 'maki'].includes(extra.characterId)
        ? '领域识别不到你：天与咒缚免疫必中与领域攻击，贴身打他'
        : `领域攻击预警：按 ${key('shunpo')} 瞬步或走位躲开地面标记`;
    case 'your-turn':
      return `轮到你登场了！${key('attack')} 普攻，${key('skill1')}/${key('skill2')} 技能`;
    default:
      return '';
  }
}
