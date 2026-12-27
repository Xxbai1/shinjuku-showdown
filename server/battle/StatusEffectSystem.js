'use strict';

const { STATUS_EFFECTS } = require('../../shared/status.mjs');

/**
 * StatusEffectSystem (BuffManager + DebuffManager + StackSystem) —
 * server-authoritative per-fighter status list with stacking, expiry
 * and attribute modifiers. Clients only render the snapshot.
 */
class StatusEffectSystem {
  constructor(ownerId) {
    this.ownerId = ownerId;
    this.effects = new Map(); // statusId -> effect record
  }

  add(statusId, { sourceId = null, durationTicks = 300, stacks = 1 } = {}) {
    const def = STATUS_EFFECTS[statusId];
    if (!def) return null;
    const existing = this.effects.get(statusId);
    if (existing) {
      if (def.canStack) {
        existing.stackCount = Math.min(def.maxStacks,
          existing.stackCount + stacks);
      }
      existing.remainingDuration = Math.max(
        existing.remainingDuration, durationTicks);
      existing.duration = Math.max(existing.duration, durationTicks);
      return existing;
    }
    const effect = {
      statusId, ownerId: this.ownerId, sourceId,
      type: def.type, icon: def.icon, name: def.name,
      description: def.description,
      duration: durationTicks, remainingDuration: durationTicks,
      stackCount: Math.min(def.maxStacks, stacks),
      maxStacks: def.maxStacks, canStack: def.canStack,
      isActive: true,
    };
    this.effects.set(statusId, effect);
    return effect;
  }

  setStacks(statusId, stacks, durationTicks = 480) {
    const effect = this.add(statusId, { durationTicks, stacks: 0 });
    if (effect) {
      effect.stackCount = Math.min(effect.maxStacks, Math.max(0, stacks));
      effect.remainingDuration = durationTicks;
      if (effect.stackCount <= 0) this.remove(statusId);
    }
    return effect;
  }

  remove(statusId) { return this.effects.delete(statusId); }
  clear() { this.effects.clear(); }
  has(statusId) { return this.effects.has(statusId); }
  get(statusId) { return this.effects.get(statusId) || null; }

  /** Advance timers; returns expired statusIds. */
  tick() {
    const expired = [];
    for (const [id, effect] of this.effects) {
      effect.remainingDuration -= 1;
      if (effect.remainingDuration <= 0) {
        this.effects.delete(id);
        expired.push(id);
      }
    }
    return expired;
  }

  /** Combined attribute multipliers, capped to sane bounds. */
  modifier(key) {
    let total = 0;
    for (const effect of this.effects.values()) {
      const per = STATUS_EFFECTS[effect.statusId]?.modifier?.[key] || 0;
      total += per * effect.stackCount;
    }
    return Math.max(0.4, Math.min(1.8, 1 + total));
  }

  snapshot() {
    return [...this.effects.values()].map((e) => ({
      statusId: e.statusId, type: e.type, icon: e.icon, name: e.name,
      stackCount: e.stackCount,
      remainingTicks: Math.max(0, e.remainingDuration),
      durationTicks: e.duration,
    }));
  }
}

module.exports = StatusEffectSystem;
