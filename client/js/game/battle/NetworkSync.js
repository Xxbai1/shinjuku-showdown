import { PlayerController } from './PlayerController.js';

/**
 * Client side of the battle protocol.
 * - Sends held keys + discrete presses at ~60Hz (seq-numbered).
 * - Buffers authoritative snapshots and interpolates rendering ~70ms
 *   behind the newest snapshot, smoothing network jitter.
 * - Discrete events (hit/block/KO) are forwarded immediately for FX.
 */
export class NetworkSync {
  constructor(socketClient, { onStart, onState, onEvent, onClosed, onRematchVotes, onStale }) {
    this.socket = socketClient.socket;
    this.controller = new PlayerController();
    this.active = false;
    this.youSlot = null;
    this.seq = 0;
    this.snapshots = []; // [{ receivedAt, snapshot }]
    this.latest = null;
    this.inputTimer = null;
    this.callbacks = { onStart, onState, onEvent, onClosed, onRematchVotes, onStale };
    this.lastStateAt = 0;
    this.stale = false;

    // v2.32.4 antifreeze: a throwing UI/FX callback must not break
    // snapshot processing (frozen HUD/screen while sim runs on).
    this.safe = (label, fn, arg) => {
      try { if (fn) fn(arg); } catch (err) {
        console.error(`[shinjuku] ${label} callback error (recovered):`, err);
      }
    };

    this.socket.on('battle:start', (payload) => {
      this.youSlot = payload.youSlot;
      this.snapshots = [{ receivedAt: performance.now(), snapshot: payload.snapshot }];
      this.latest = payload.snapshot;
      this.active = true;
      this.controller.enabled = true;
      this.controller.attach();
      this.#startInputLoop();
      this.lastStateAt = performance.now();
      this.safe('onStart', this.callbacks.onStart, payload);
    });

    this.socket.on('battle:state', (snapshot) => {
      if (!this.active) return;
      this.lastStateAt = performance.now();
      if (this.stale) {
        this.stale = false;
        this.safe('onStale', this.callbacks.onStale, false);
      }
      this.latest = snapshot;
      this.snapshots.push({ receivedAt: performance.now(), snapshot });
      const cutoff = performance.now() - 600;
      while (this.snapshots.length > 2 && this.snapshots[0].receivedAt < cutoff) {
        this.snapshots.shift();
      }
      this.safe('onState', this.callbacks.onState, snapshot);
    });

    this.socket.on('battle:event', (event) => {
      if (this.active) this.safe('onEvent', this.callbacks.onEvent, event);
    });

    this.socket.on('battle:rematch-votes', ({ votes }) => {
      try { this.callbacks.onRematchVotes(votes, this.latest); } catch (err) {
        console.error('[shinjuku] onRematchVotes error (recovered):', err);
      }
    });

    this.socket.on('battle:closed', (payload) => {
      this.stop();
      this.safe('onClosed', this.callbacks.onClosed, payload);
    });
  }

  #startInputLoop() {
    this.#stopInputLoop();
    this.inputTimer = setInterval(() => {
      if (!this.active) return;
      // Snapshot stale watchdog: server stall / dropped connection
      // used to look like a frozen screen with no explanation.
      if (!this.stale && this.lastStateAt
        && performance.now() - this.lastStateAt > 2500) {
        this.stale = true;
        this.safe('onStale', this.callbacks.onStale, true);
      }
      this.seq += 1;
      this.socket.emit('battle:input', {
        seq: this.seq,
        keys: { ...this.controller.keys },
        pressed: this.controller.drainPressed(),
      });
    }, 1000 / 60);
  }

  #stopInputLoop() {
    if (this.inputTimer) clearInterval(this.inputTimer);
    this.inputTimer = null;
  }

  stop() {
    this.active = false;
    this.stale = false;
    this.lastStateAt = 0;
    this.controller.enabled = false;
    this.controller.detach();
    this.#stopInputLoop();
    this.snapshots = [];
    this.latest = null;
  }

  /**
   * Interpolated render state: positions lerped between the two snapshots
   * bracketing (now - 70ms); discrete fields come from the newer snapshot.
   */
  getRenderState() {
    if (!this.latest) return null;
    const renderAt = performance.now() - 70;
    const snaps = this.snapshots;
    if (snaps.length < 2 || renderAt <= snaps[0].receivedAt) return this.latest;
    let older = snaps[0];
    let newer = snaps[snaps.length - 1];
    for (let i = 1; i < snaps.length; i += 1) {
      if (snaps[i].receivedAt >= renderAt) {
        newer = snaps[i];
        older = snaps[i - 1];
        break;
      }
    }
    const span = newer.receivedAt - older.receivedAt;
    const t = span > 0 ? Math.min(1, Math.max(0, (renderAt - older.receivedAt) / span)) : 1;
    const fighters = newer.snapshot.fighters.map((fighter, i) => {
      const prev = older.snapshot.fighters[i];
      if (!prev) return fighter;
      return {
        ...fighter,
        x: prev.x + (fighter.x - prev.x) * t,
        y: prev.y + (fighter.y - prev.y) * t,
      };
    });
    return { ...newer.snapshot, fighters };
  }
}
