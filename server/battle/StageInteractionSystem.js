'use strict';

/**
 * StageInteractionSystem — destructible street props (server state).
 * Props take visual damage from nearby combat events and from the
 * overall destruction stage. Purely environmental: props never block
 * movement or attacks. State syncs in snapshots; reset each round.
 */
const PROPS = [
  { id: 'sign-left', x: 150, kind: 'sign' },
  { id: 'car-left', x: 118, kind: 'car' },
  { id: 'streetlight', x: 262, kind: 'streetlight' },
  { id: 'billboard', x: 635, kind: 'billboard' },
  { id: 'traffic-light', x: 950, kind: 'traffic' },
  { id: 'car-right', x: 1168, kind: 'car' },
  { id: 'sign-right', x: 1128, kind: 'sign' },
];

class StageInteractionSystem {
  constructor() {
    this.props = PROPS.map((p) => ({ ...p, damage: 0 }));
  }

  static stateFor(damage) {
    return damage >= 70 ? 2 : damage >= 30 ? 1 : 0; // broken/damaged/intact
  }

  /** Combat events damage nearby props; destruction stage wears all. */
  addFromEvent(event, destructionStage = 0) {
    let amount = 0;
    let x = null;
    if (event.type === 'hit') { amount = 6 + (event.damage || 0) * 0.08; x = event.x; }
    else if (event.type === 'explosion') { amount = 34; x = event.x; }
    else if (event.type === 'skill-start') {
      amount = event.kind === 'ultimate' ? 26 : event.kind === 'domain' ? 18 : 7;
      x = event.x;
    } else if (event.type === 'intro-damage') { amount = 52; x = 920; }
    else if (event.type === 'destruction-stage') {
      for (const prop of this.props) {
        prop.damage = Math.min(100, prop.damage + destructionStage * 7);
      }
      return;
    } else return;
    if (x === null || x === undefined) return;
    for (const prop of this.props) {
      const dist = Math.abs(prop.x - x);
      if (dist < 260) {
        prop.damage = Math.min(100,
          prop.damage + amount * (1 - dist / 320));
      }
    }
  }

  snapshot() {
    return this.props.map((p) => ({
      id: p.id, kind: p.kind, x: p.x,
      state: StageInteractionSystem.stateFor(p.damage),
    }));
  }
}

module.exports = StageInteractionSystem;
