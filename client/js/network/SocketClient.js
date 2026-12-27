/**
 * Thin promise wrapper around Socket.IO.
 * Every request resolves with the server ack: { ok, room?, error? }.
 * Server pushes arrive via onRoomState. Phase 2 adds battle channels here.
 */
export class SocketClient {
  constructor({ onConnectionChange, onRoomState }) {
    // Same-origin by default: works locally and behind any reverse proxy.
    this.socket = window.io();
    this.socket.on('connect', () => onConnectionChange(true));
    this.socket.on('disconnect', () => onConnectionChange(false));
    this.socket.on('room:state', (room) => onRoomState(room));
  }

  #request(event, payload) {
    return new Promise((resolve) => {
      if (!this.socket.connected) {
        resolve({ ok: false, error: '尚未连接到服务器，请稍候再试。' });
        return;
      }
      const timer = setTimeout(
        () => resolve({ ok: false, error: '服务器无响应，请重试。' }),
        8000,
      );
      this.socket.emit(event, payload, (ack) => {
        clearTimeout(timer);
        resolve(ack || { ok: false, error: '服务器返回异常。' });
      });
    });
  }

  createRoom(playerName, mode) {
    return this.#request('room:create', { playerName, mode });
  }

  joinRoom(roomId, playerName) {
    return this.#request('room:join', { roomId, playerName });
  }

  leaveRoom() {
    return this.#request('room:leave', {});
  }

  selectCharacter(characterId) {
    return this.#request('player:select', { characterId });
  }

  selectSide(side) {
    return this.#request('player:select-side', { side });
  }

  selectTeam(team) {
    return this.#request('player:team', { team });
  }

  swapSides() {
    return this.#request('room:swap-sides', {});
  }

  selectMode(mode) {
    return this.#request('room:select-mode', { mode });
  }

  selectMap(mapId) {
    return this.#request('room:select-map', { mapId });
  }

  moveQueue(slot, dir) {
    return this.#request('room:move-queue', { slot, dir });
  }

  addBot(side, difficulty = 'normal') {
    return this.#request('room:add-bot', { side, difficulty });
  }

  removeBot(slot) {
    return this.#request('room:remove-bot', { slot });
  }

  setBot(slot, patch) {
    return this.#request('room:set-bot', { slot, ...patch });
  }

  setReady(ready) {
    return this.#request('player:ready', { ready });
  }

  rematch() {
    return this.#request('battle:rematch', {});
  }

  leaveBattle() {
    return this.#request('battle:leave', {});
  }
}
