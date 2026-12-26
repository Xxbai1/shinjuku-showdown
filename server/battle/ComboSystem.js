'use strict';

/**
 * Combo tracking with damage scaling, Bleach-vs-Naruto style:
 * the counter lives as long as the defender stays in hitstun/launched;
 * each additional hit scales down (100% -> 90% -> 80% ... floor 50%),
 * which keeps long strings rewarding without deleting a health bar.
 */
class ComboSystem {
  constructor() {
    this.count = 0;
    this.totalDamage = 0;
  }

  scalingForNextHit() {
    return Math.max(0.5, 1 - this.count * 0.1);
  }

  registerHit(damage) {
    this.count += 1;
    this.totalDamage += damage;
    return { count: this.count, totalDamage: this.totalDamage };
  }

  reset() {
    this.count = 0;
    this.totalDamage = 0;
  }
}

module.exports = ComboSystem;
