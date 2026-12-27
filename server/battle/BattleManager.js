'use strict';

const BattleSimulation = require('./BattleSimulation');

/**
 * Owns live battles: one 60Hz interval per room, snapshot + event
 * broadcast through callbacks supplied by the socket layer.
 * NetworkSync protocol:
 *   server -> client  battle:start { roomId, youSlot, snapshot }
 *   client -> server  battle:input { seq, keys:{left,right,up,down}, pressed:[] }
 *   server -> client  battle:state snapshot          (every tick, 60Hz)
 *   server -> client  battle:event { type, ... }    (hits, KO, dash...)
 *   client -> server  battle:rematch {}              (both must vote)
 *   client -> server  battle:leave {}                (back to lobby)
 */
class BattleManager {
  constructor({ onSnapshot, onEvent }) {
    this.onSnapshot = onSnapshot;
    this.onEvent = onEvent;
    this.battles = new Map(); // roomId -> { sim, timer, rematchVotes:Set<slot> }
  }

  start(room) {
    this.stop(room.id);
    const sim = new BattleSimulation(room.players, { mapId: room.mapId, mode: room.mode || '1v1' });
    const battle = { sim, rematchVotes: new Set(), timer: null };
    battle.timer = setInterval(() => {
      const events = sim.tick();
      for (const event of events) this.onEvent(room, event);
      this.onSnapshot(room, sim.snapshot());
    }, 1000 / 60);
    if (battle.timer.unref) battle.timer.unref();
    this.battles.set(room.id, battle);
    return sim.snapshot();
  }

  input(roomId, slot, payload = {}) {
    const battle = this.battles.get(roomId);
    if (!battle) return;
    battle.sim.setInput(slot, payload.keys || {}, payload.pressed || []);
  }

  /** Returns true when both players voted and a fresh battle started. */
  voteRematch(room, slot) {
    const battle = this.battles.get(room.id);
    if (!battle || battle.sim.phase !== 'end') return false;
    battle.rematchVotes.add(slot);
    if (battle.rematchVotes.size >= 2) {
      this.start(room);
      return true;
    }
    return false;
  }

  rematchVotes(roomId) {
    const battle = this.battles.get(roomId);
    return battle ? [...battle.rematchVotes] : [];
  }

  isActive(roomId) {
    return this.battles.has(roomId);
  }

  stop(roomId) {
    const battle = this.battles.get(roomId);
    if (!battle) return;
    clearInterval(battle.timer);
    this.battles.delete(roomId);
  }
}

module.exports = BattleManager;
