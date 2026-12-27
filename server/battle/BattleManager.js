'use strict';

const BattleSimulation = require('./BattleSimulation');
const { BotBrain } = require('./BotBrain');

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
  constructor({ onSnapshot, onEvent, onFatal }) {
    this.onSnapshot = onSnapshot;
    this.onEvent = onEvent;
    this.onFatal = onFatal; // (room) => close battle back to lobby
    this.battles = new Map(); // roomId -> { sim, timer, rematchVotes:Set<slot> }
  }

  start(room) {
    this.stop(room.id);
    const sim = new BattleSimulation(room.players, { mapId: room.mapId, mode: room.mode || '1v1' });
    // Bots drive their fighters through the same input path as
    // humans (sim.setInput); brains only read public battle state.
    const brains = room.players
      .map((player, i) => (player.isBot
        ? { slot: i + 1, brain: new BotBrain(player.botDifficulty || 'normal') }
        : null))
      .filter(Boolean);
    const battle = { sim, rematchVotes: new Set(), timer: null, brains, errors: 0 };
    battle.timer = setInterval(() => {
      // v2.32.4 antifreeze: one room throwing must never crash the
      // whole server process (every screen froze + Render restart).
      // Isolate bot brains, tick, events and snapshot separately;
      // recover in place, and only close the battle to the lobby
      // after repeated consecutive failures.
      try {
        for (const { slot, brain } of brains) {
          try {
            const input = brain.decide(sim, slot);
            sim.setInput(slot, input.keys, input.pressed);
          } catch (err) {
            console.error(`[shinjuku] bot brain error room ${room.id}:`, err);
          }
        }
        const events = sim.tick();
        for (const event of events) {
          try { this.onEvent(room, event); } catch (err) {
            console.error(`[shinjuku] event emit error room ${room.id}:`, err);
          }
        }
        this.onSnapshot(room, sim.snapshot());
        battle.errors = 0;
      } catch (err) {
        battle.errors += 1;
        console.error(`[shinjuku] battle tick error room ${room.id} `
          + `(${battle.errors} consecutive):`, err);
        // In-place recovery: drop freeze effects / stuck cinematics
        // so the next tick can advance the match again.
        try {
          sim.hitstopTicks = 0;
          sim.slowmoTicks = 0;
          sim.presentationQueue = [];
          if (!['fight', 'end'].includes(sim.phase)) sim.phaseTick = 99999;
        } catch { /* sim itself broken; fatal path below */ }
        if (battle.errors >= 30) {
          console.error(`[shinjuku] battle room ${room.id} unrecoverable, closing to lobby`);
          this.stop(room.id);
          if (this.onFatal) {
            try { this.onFatal(room); } catch (e) {
              console.error('[shinjuku] onFatal error:', e);
            }
          }
        }
      }
    }, 1000 / 60);
    if (battle.timer.unref) battle.timer.unref();
    this.battles.set(room.id, battle);
    return sim.snapshot();
  }

  input(roomId, slot, payload = {}) {
    const battle = this.battles.get(roomId);
    if (!battle) return;
    try {
      battle.sim.setInput(slot, payload.keys || {}, payload.pressed || []);
    } catch (err) {
      console.error(`[shinjuku] battle input error room ${roomId}:`, err);
    }
  }

  /** Returns true when every connected player voted and a fresh
   *  battle started (disconnected players are purged by the caller
   *  before start; their slot does not block the rematch). */
  voteRematch(room, slot) {
    const battle = this.battles.get(room.id);
    if (!battle || battle.sim.phase !== 'end') return false;
    battle.rematchVotes.add(slot);
    // Bots always accept a rematch.
    room.players.forEach((player, i) => {
      if (player.isBot) battle.rematchVotes.add(i + 1);
    });
    const needed = room.players.filter((p) => p.connected).length;
    if (battle.rematchVotes.size >= Math.max(1, needed)) {
      return true; // caller purges disconnected, then calls start()
    }
    return false;
  }

  /** Fighter of a disconnected player stands still and can be hit. */
  markDisconnected(roomId, slot) {
    const battle = this.battles.get(roomId);
    if (battle) battle.sim.setDisconnected(slot);
  }

  isEnded(roomId) {
    const battle = this.battles.get(roomId);
    return Boolean(battle && battle.sim.phase === 'end');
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
