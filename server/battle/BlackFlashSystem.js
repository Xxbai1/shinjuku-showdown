'use strict';

const { BLACK_FLASH } = require('../../shared/blackflash.mjs');

/**
 * BlackFlashSystem — server-authoritative timing judgement.
 * A confirmed normal-attack hit opens a window; the attacker's timing
 * press is judged against the server tick (latency-tolerant windows),
 * bonus damage and chain count are decided here, never by clients.
 */
class BlackFlashSystem {
  static initFighter(fighter) {
    fighter.blackFlash = { chain: 0, window: null, hits: 0, lastHitTick: -9999 };
  }

  /** Called on a confirmed unblocked normal hit. */
  static openWindow(attacker, defender, tick, x, y) {
    attacker.blackFlash.window = {
      targetTick: tick + BLACK_FLASH.targetDelayTicks,
      defenderSlot: defender.slot, x, y,
    };
    return {
      type: 'blackflash-window', slot: attacker.slot,
      targetInTicks: BLACK_FLASH.targetDelayTicks, x, y,
      chain: attacker.blackFlash.chain,
    };
  }

  /** Judge a timing press. Returns event or null (no window). */
  static press(attacker, defender, tick) {
    const bf = attacker.blackFlash;
    if (!bf.window) return null;
    const diff = Math.abs(tick - bf.window.targetTick);
    const { x, y } = bf.window;
    bf.window = null;
    if (diff > BLACK_FLASH.greatTicks + (attacker.bfWindowBonus || 0)) {
      bf.chain = 0;
      return { type: 'blackflash-miss', slot: attacker.slot, x, y };
    }
    const grade = diff <= BLACK_FLASH.perfectTicks + Math.floor((attacker.bfWindowBonus || 0) / 2) ? 'PERFECT' : 'GREAT';
    bf.chain += 1;
    const base = grade === 'PERFECT'
      ? BLACK_FLASH.perfectBonus : BLACK_FLASH.greatBonus;
    const bonus = Math.min(BLACK_FLASH.bonusCap,
      base + (bf.chain - 1) * BLACK_FLASH.chainBonusPerStep);
    defender.hp = Math.max(0, defender.hp - bonus);
    attacker.record.damageDealt += bonus;
    defender.record.damageTaken += bonus;
    attacker.energy.gainOnDeal(bonus);
    return {
      type: 'blackflash', slot: attacker.slot,
      defenderSlot: defender.slot, grade, chain: bf.chain,
      bonus, x, y, characterId: attacker.characterId,
    };
  }

  /** Expire windows / break chain when interrupted. */
  static tick(fighter, tick) {
    const bf = fighter.blackFlash;
    if (bf.window && tick > bf.window.targetTick + BLACK_FLASH.greatTicks + (fighter.bfWindowBonus || 0)) {
      bf.window = null;
      bf.chain = 0;
      return { type: 'blackflash-miss', slot: fighter.slot };
    }
    return null;
  }

  static interrupt(fighter) {
    fighter.blackFlash.chain = 0;
    fighter.blackFlash.window = null;
    fighter.blackFlash.hits = 0;
  }

  /** Count a confirmed normal hit; window opens only on the 3rd. */
  static registerNormalHit(attacker, defender, tick, x, y) {
    const bf = attacker.blackFlash;
    if (tick - bf.lastHitTick > (attacker.bfChainLapseTicks || 300)) bf.hits = 0;
    bf.lastHitTick = tick;
    bf.hits += 1;
    if (bf.hits < 3) return null;
    bf.hits = 0; // next cycle needs two more normals + third
    return BlackFlashSystem.openWindow(attacker, defender, tick, x, y);
  }
}

module.exports = BlackFlashSystem;
