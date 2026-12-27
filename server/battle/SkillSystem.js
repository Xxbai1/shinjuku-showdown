'use strict';

const { skillsFor, SKILL_KINDS } = require('../../shared/CharacterSkills.mjs');

/**
 * SkillSystem — server-side runtime for one fighter's kit.
 * Validates energy / cooldown / air-ground / once-per-round rules and
 * consumes resources. The simulation executes the actual effect
 * (projectile spawn, melee hitbox, buff, domain, awakening)
 * at the skill's startup frame, so clients can never fake a cast.
 */
class SkillSystem {
  constructor(characterId) {
    this.kit = skillsFor(characterId);
    this.cooldownUntil = {};
    this.usedOnce = new Set();
    for (const kind of SKILL_KINDS) this.cooldownUntil[kind] = 0;
  }

  definition(kind) {
    return this.kit[kind] || null;
  }

  canUse(kind, fighter, tick) {
    const def = this.definition(kind);
    if (!def) return { ok: false, reason: 'unknown-skill' };
    if (def.oncePerRound && this.usedOnce.has(kind)) {
      return { ok: false, reason: 'already-used' };
    }
    if (tick < this.cooldownUntil[kind]) return { ok: false, reason: 'cooldown' };
    if (!fighter.grounded && !def.airAllowed) return { ok: false, reason: 'ground-only' };
    const freeDomain = kind === 'domain' && fighter.freeDomainAvailable;
    const cost = freeDomain ? 0 : Math.round(def.cost * (fighter.awakeningActive
      && fighter.awakeningDef ? (fighter.awakeningDef.costScale || 1) : 1)
      * (1 + (fighter.soulMarks || 0) * 0.08)); // 灵魂刻印耗蓝增加
    if (!fighter.energy.canSpend(cost)) return { ok: false, reason: 'energy' };
    return { ok: true, skill: def };
  }

  /** Validate + consume. Returns { ok, skill } or { ok:false, reason }. */
  tryUse(kind, fighter, tick) {
    const check = this.canUse(kind, fighter, tick);
    if (!check.ok) return check;
    const def = check.skill;
    if (kind === 'domain' && fighter.freeDomainAvailable) {
      fighter.freeDomainAvailable = false; // fated free domain consumed once
      fighter.freeDomainUsed = true;
    } else {
      fighter.energy.spend(Math.round(def.cost * (fighter.awakeningActive
        && fighter.awakeningDef ? (fighter.awakeningDef.costScale || 1) : 1)
        * (1 + (fighter.soulMarks || 0) * 0.08)));
    }
    const cooldownScale = fighter.awakeningActive && fighter.awakeningDef
      ? (fighter.awakeningDef.cooldownScale || 1)
      : 1;
    this.cooldownUntil[kind] = tick + Math.round(def.cooldownTicks * cooldownScale);
    if (def.oncePerRound) this.usedOnce.add(kind);
    return { ok: true, skill: def };
  }

  cooldownRemaining(kind, tick) {
    return Math.max(0, this.cooldownUntil[kind] - tick);
  }

  cooldownSnapshot(tick) {
    const out = {};
    for (const kind of SKILL_KINDS) out[kind] = this.cooldownRemaining(kind, tick);
    return out;
  }
}

module.exports = SkillSystem;
