'use strict';

const { ATTACKS } = require('../../shared/combat.mjs');
const HitboxSystem = require('./HitboxSystem');

/**
 * Hit detection & resolution. Pure decision logic: given both fighters,
 * decide which attacks connect this tick (trades included — both can hit),
 * whether each is blocked, and the resulting damage/stun/knockback.
 * BattleSimulation applies the outcomes to state.
 */
function isAttackActive(fighter) {
  if (fighter.fsm.state !== 'attack' || !fighter.attackId || fighter.hasHit) return false;
  const attack = ATTACKS[fighter.attackId];
  const t = fighter.fsm.stateTick;
  return t >= attack.startup && t < attack.startup + attack.active;
}

function isInvulnerable(fighter) {
  if (fighter.invulnTicks > 0) return true;
  if (fighter.fsm.state === 'down' || fighter.fsm.state === 'ko') return true;
  return false;
}

function isBlocking(defender, attacker) {
  if (!defender.grounded) return false;
  if (!defender.input.down) return false; // holding guard
  if (!['guard', 'blockstun', 'idle', 'run'].includes(defender.fsm.state)) return false;
  // Must be facing the attacker (auto-facing normally guarantees this).
  return Math.sign(attacker.x - defender.x) === defender.facing
    || attacker.x === defender.x;
}

function detectHits(fighters) {
  const hits = [];
  for (const attacker of fighters) {
    if (!isAttackActive(attacker)) continue;
    const defender = fighters.find((f) => f !== attacker);
    if (isInvulnerable(defender)) continue;
    const attack = ATTACKS[attacker.attackId];
    const box = HitboxSystem.hitbox(attacker, attack);
    if (!HitboxSystem.overlaps(box, HitboxSystem.hurtbox(defender))) continue;
    hits.push({ attacker, defender, attack, blocked: isBlocking(defender, attacker) });
  }
  return hits;
}

module.exports = { detectHits, isAttackActive, isInvulnerable, isBlocking };
