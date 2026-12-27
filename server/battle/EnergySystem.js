'use strict';

const { ENERGY } = require('../../shared/combat.mjs');

/**
 * Energy (咒力) gauge — server-authoritative.
 * Starts full (ENERGY.initialEnergy), passively regenerates during the
 * fight (ENERGY.regenPerSecond), builds faster by dealing/taking damage,
 * spent on skills/ultimates. Clients only render the synced value, so
 * they cannot modify it; a reconnect re-reads the same server state and
 * a new round constructs a fresh gauge at the initial value.
 */
class EnergySystem {
  constructor() {
    this.reset();
  }

  /** Round start: back to the configured initial value (100%). */
  reset() {
    this.value = Math.min(ENERGY.maxEnergy, Math.max(0, ENERGY.initialEnergy));
  }

  gain(amount) {
    this.value = Math.min(ENERGY.maxEnergy, Math.max(0, this.value + amount));
  }

  /** Passive regeneration, one simulation tick at a time. Caps at max. */
  regenTick(tickRate, perSecond = ENERGY.regenPerSecond) {
    if (this.value >= ENERGY.maxEnergy) return;
    this.gain(perSecond / tickRate);
  }

  gainOnDeal(damage) { this.gain(damage * ENERGY.gainOnDealPerDamage); }
  gainOnTake(damage) { this.gain(damage * ENERGY.gainOnTakePerDamage); }
  gainOnBlock() { this.gain(ENERGY.gainOnBlock); }

  canSpend(cost) { return this.value >= cost; }

  spend(cost) {
    if (!this.canSpend(cost)) return false;
    this.value -= cost;
    return true;
  }
}

module.exports = EnergySystem;
