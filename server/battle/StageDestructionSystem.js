'use strict';

const { DESTRUCTION } = require('../../shared/destruction.mjs');

/**
 * StageDestructionSystem — server-authoritative environment damage.
 * Combat events add DestructionScore (rate-limited for hits so combos
 * cannot instantly max the stage); stage 0..4 derives from thresholds
 * and is synced in every snapshot, so both clients — and reconnects —
 * see the same Shinjuku. A new round constructs a fresh system (reset).
 * Presentation only: never affects collision or combat判定.
 */
class StageDestructionSystem {
  constructor() {
    this.score = 0;
    this.hitWindowTick = -60;
    this.hitWindowPoints = 0;
  }

  get stage() {
    let stage = 0;
    for (const threshold of DESTRUCTION.thresholds) {
      if (this.score >= threshold) stage += 1;
    }
    return stage;
  }

  #add(points) {
    const before = this.stage;
    this.score = Math.min(DESTRUCTION.maxScore, this.score + points);
    return this.stage > before ? this.stage : null;
  }

  /** Returns new stage when it increases (for a stage-up event), else null. */
  addFromEvent(event, tickCount) {
    const p = DESTRUCTION.points;
    switch (event.type) {
      case 'intro-damage':
        return this.#add(p.introPurple);
      case 'hit': {
        if (tickCount - this.hitWindowTick >= 60) {
          this.hitWindowTick = tickCount;
          this.hitWindowPoints = 0;
        }
        let points = (event.damage || 0) * p.hitPerDamage
          + (event.launched || event.damage >= 80 ? p.heavyHitBonus : 0);
        points = Math.min(points,
          Math.max(0, DESTRUCTION.hitPointsPerSecondCap - this.hitWindowPoints));
        this.hitWindowPoints += points;
        return points > 0 ? this.#add(points) : null;
      }
      case 'skill-start': {
        const points = event.kind === 'ultimate' ? p.ultimate
          : event.kind === 'domain' ? p.domain
            : event.kind === 'special' ? p.special
              : event.kind === 'awakening' ? p.awakening : p.skill;
        return this.#add(points);
      }
      case 'domain-clash':
        return this.#add(p.domainClash);
      case 'explosion':
        return this.#add(p.explosion);
      default:
        return null;
    }
  }

  snapshot() {
    return { score: Math.round(this.score * 10) / 10, stage: this.stage };
  }
}

module.exports = StageDestructionSystem;
