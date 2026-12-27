'use strict';

const { attackFor } = require('../../shared/combat.mjs');
const HitboxSystem = require('./HitboxSystem');

/**
 * Hit detection & resolution. Pure decision logic: given both fighters,
 * decide which attacks connect this tick (trades included — both can hit),
 * whether each is blocked, and the resulting damage/stun/knockback.
 * BattleSimulation applies the outcomes to state.
 */
function isAttackActive(fighter) {
  if (fighter.active === false) return false; // 真人车轮等待者不参战
  if (fighter.fsm.state !== 'attack' || !fighter.attackId || fighter.hasHit) return false;
  const attack = attackFor(fighter.characterId, fighter.attackId, fighter.attackSpeedActive);
  const t = fighter.fsm.stateTick;
  return t >= attack.startup && t < attack.startup + attack.active;
}

function isInvulnerable(fighter) {
  if (fighter.invulnTicks > 0) return true;
  if (fighter.fsm.state === 'down' || fighter.fsm.state === 'ko') return true;
  return false;
}

function isBlocking(defender, attacker) {
  if (!defender.input.down) return false; // holding guard (air guard too)
  if (!['guard', 'blockstun', 'idle', 'run', 'jump'].includes(defender.fsm.state)) return false;
  // Must be facing the attacker (auto-facing normally guarantees this).
  return Math.sign(attacker.x - defender.x) === defender.facing
    || attacker.x === defender.x;
}

function detectHits(fighters) {
  const hits = [];
  for (const attacker of fighters) {
    if (!isAttackActive(attacker)) continue;
    const attack = attackFor(attacker.characterId, attacker.attackId, attacker.attackSpeedActive);
    const box = HitboxSystem.hitbox(attacker, attack);
    // Enemies only (never teammates); a normal connects with the
    // closest enemy in the box. 1v1: teamKey is per-slot, same result.
    let defender = null; let bestDist = Infinity;
    for (const foe of fighters) {
      if (foe.teamKey === attacker.teamKey || foe.hp <= 0 || foe.active === false) continue;
      if (isInvulnerable(foe)) continue;
      if (!HitboxSystem.overlaps(box, HitboxSystem.hurtbox(foe))) continue;
      const d = Math.abs(foe.x - attacker.x);
      if (d < bestDist) { bestDist = d; defender = foe; }
    }
    if (!defender) continue;
    hits.push({ attacker, defender, attack, blocked: isBlocking(defender, attacker) });
  }
  return hits;
}

module.exports = { detectHits, isAttackActive, isInvulnerable, isBlocking };
