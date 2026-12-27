'use strict';

/**
 * Explicit fighter state machine. Every combat state is named here;
 * transitions only happen through `transition()` so illegal jumps
 * (e.g. attacking out of hitstun) are impossible by construction.
 *
 *   idle <-> run <-> guard
 *     |       |
 *     +-> jump (airborne neutral) -> land -> idle
 *     +-> dash -> idle/jump        (dash-attack cancels out of dash)
 *     +-> attack -> attack (chain/cancel) -> idle/jump
 *   any hittable state -> hitstun / blockstun / launched -> down -> idle
 *   any state -> ko
 */
const TRANSITIONS = {
  idle: ['run', 'guard', 'jump', 'dash', 'attack', 'skill', 'hitstun', 'blockstun', 'launched', 'ko'],
  run: ['idle', 'guard', 'jump', 'dash', 'attack', 'skill', 'hitstun', 'blockstun', 'launched', 'ko'],
  guard: ['idle', 'run', 'jump', 'dash', 'attack', 'skill', 'hitstun', 'blockstun', 'launched', 'ko'],
  jump: ['idle', 'dash', 'attack', 'skill', 'hitstun', 'blockstun', 'launched', 'down', 'ko'],
  dash: ['idle', 'jump', 'attack', 'skill', 'hitstun', 'blockstun', 'launched', 'ko'],
  attack: ['idle', 'jump', 'dash', 'attack', 'skill', 'hitstun', 'blockstun', 'launched', 'down', 'ko'],
  skill: ['idle', 'jump', 'dash', 'attack', 'skill', 'hitstun', 'blockstun', 'launched', 'down', 'ko'],
  hitstun: ['idle', 'jump', 'hitstun', 'launched', 'ko'],
  blockstun: ['idle', 'guard', 'blockstun', 'hitstun', 'launched', 'ko'],
  launched: ['launched', 'down', 'hitstun', 'dash', 'jump', 'ko'], // jump = 空中受身
  down: ['idle', 'ko'],
  ko: [],
};

class CharacterStateMachine {
  constructor() {
    this.state = 'idle';
    this.stateTick = 0; // ticks spent in current state
  }

  transition(next) {
    if (next === this.state && next !== 'attack' && next !== 'hitstun'
        && next !== 'blockstun' && next !== 'launched') {
      return true; // staying put
    }
    const allowed = TRANSITIONS[this.state] || [];
    if (!allowed.includes(next)) return false;
    this.state = next;
    this.stateTick = 0;
    return true;
  }

  tick() {
    this.stateTick += 1;
  }

  get isNeutral() {
    return ['idle', 'run', 'guard', 'jump'].includes(this.state);
  }

  get isStunned() {
    return ['hitstun', 'blockstun', 'launched', 'down', 'ko'].includes(this.state);
  }
}

module.exports = CharacterStateMachine;
