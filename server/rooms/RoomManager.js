'use strict';

const crypto = require('node:crypto');
const config = require('../config');

/**
 * In-memory room registry.
 *
 * Phase 1 keeps rooms in a Map (single Node process). The public surface
 * (create / join / leave / select / ready / snapshot) is deliberately the
 * seam where a Redis adapter would slot in for multi-instance deployment —
 * callers never touch the Map directly.
 *
 * The server is authoritative for lobby state: clients send intents
 * ("select gojo", "toggle ready") and render whatever snapshot comes back.
 */
class RoomManager {
  constructor() {
    /** @type {Map<string, object>} roomId -> room */
    this.rooms = new Map();
    /** @type {Map<string, string>} socketId -> roomId */
    this.socketToRoom = new Map();
  }

  generateRoomId() {
    // Unambiguous alphabet (no 0/O, 1/I) so codes survive being read aloud.
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let id;
    do {
      id = Array.from(
        crypto.randomBytes(config.roomCodeLength),
        (byte) => alphabet[byte % alphabet.length],
      ).join('');
    } while (this.rooms.has(id));
    return id;
  }

  static sanitizeName(name) {
    const clean = String(name || '').trim().slice(0, 16);
    return clean || '无名术师';
  }

  createRoom(socketId, playerName) {
    this.leaveRoom(socketId);
    const room = {
      id: this.generateRoomId(),
      createdAt: Date.now(),
      phase: 'lobby', // lobby -> ready-check -> battle (Phase 2)
      players: [this.#makePlayer(socketId, playerName, true)],
    };
    this.rooms.set(room.id, room);
    this.socketToRoom.set(socketId, room.id);
    return room;
  }

  joinRoom(socketId, roomId, playerName) {
    const id = String(roomId || '').trim().toUpperCase();
    const room = this.rooms.get(id);
    if (!room) return { error: '房间不存在，请检查房间码。' };
    if (room.players.some((p) => p.socketId === socketId)) {
      return { room };
    }
    if (room.players.length >= config.maxPlayersPerRoom) {
      return { error: '房间已满（2/2），无法加入。' };
    }
    this.leaveRoom(socketId);
    room.players.push(this.#makePlayer(socketId, playerName, false));
    this.socketToRoom.set(socketId, room.id);
    this.#refreshPhase(room);
    return { room };
  }

  leaveRoom(socketId) {
    const roomId = this.socketToRoom.get(socketId);
    if (!roomId) return null;
    this.socketToRoom.delete(socketId);

    const room = this.rooms.get(roomId);
    if (!room) return null;

    room.players = room.players.filter((p) => p.socketId !== socketId);
    if (room.players.length === 0) {
      this.rooms.delete(roomId);
      return { roomId, room: null };
    }
    // Promote the remaining player to host and reset their ready flag,
    // since the matchup they readied up for no longer exists.
    room.players[0].isHost = true;
    room.players[0].ready = false;
    this.#refreshPhase(room);
    return { roomId, room };
  }

  selectCharacter(socketId, characterId) {
    const room = this.#roomOf(socketId);
    if (!room) return { error: '你不在任何房间中。' };
    if (room.phase === 'battle') return { error: '战斗中不能更换角色。' };
    if (!config.characterIds.includes(characterId)) {
      return { error: '未知角色。' };
    }
    const taken = room.players.some(
      (p) => p.socketId !== socketId && p.characterId === characterId,
    );
    if (taken) return { error: '该角色已被对方选择。' };

    const player = room.players.find((p) => p.socketId === socketId);
    player.characterId = characterId;
    player.ready = false; // changing character un-readies you
    this.#refreshPhase(room);
    return { room };
  }

  setReady(socketId, ready) {
    const room = this.#roomOf(socketId);
    if (!room) return { error: '你不在任何房间中。' };
    if (room.phase === 'battle') return { error: '战斗进行中。' };
    const player = room.players.find((p) => p.socketId === socketId);
    if (ready && !player.characterId) {
      return { error: '请先选择角色再准备。' };
    }
    player.ready = Boolean(ready);
    this.#refreshPhase(room);
    return { room };
  }

  getRoom(roomId) {
    return this.rooms.get(roomId) || null;
  }

  roomOfSocket(socketId) {
    return this.#roomOf(socketId);
  }

  /** 1-based player slot for a socket, or null. */
  slotOf(socketId) {
    const room = this.#roomOf(socketId);
    if (!room) return null;
    const index = room.players.findIndex((p) => p.socketId === socketId);
    return index === -1 ? null : index + 1;
  }

  setPhase(room, phase) {
    room.phase = phase;
  }

  /** Back to lobby after a battle: keep characters, clear ready flags. */
  resetToLobby(room) {
    for (const player of room.players) player.ready = false;
    room.phase = 'lobby';
  }

  /** Wire-safe view of a room. Never leak socket ids of other players raw. */
  snapshot(room, forSocketId) {
    if (!room) return null;
    return {
      id: room.id,
      phase: room.phase,
      maxPlayers: config.maxPlayersPerRoom,
      players: room.players.map((p, index) => ({
        slot: index + 1, // Player 1 / Player 2
        name: p.name,
        isHost: p.isHost,
        isYou: p.socketId === forSocketId,
        connected: p.connected,
        characterId: p.characterId,
        ready: p.ready,
      })),
    };
  }

  #makePlayer(socketId, name, isHost) {
    return {
      socketId,
      name: RoomManager.sanitizeName(name),
      isHost,
      connected: true,
      characterId: null,
      ready: false,
      joinedAt: Date.now(),
    };
  }

  #roomOf(socketId) {
    const roomId = this.socketToRoom.get(socketId);
    return roomId ? this.rooms.get(roomId) : null;
  }

  #refreshPhase(room) {
    const full = room.players.length === config.maxPlayersPerRoom;
    const allReady = full && room.players.every((p) => p.ready && p.characterId);
    room.phase = allReady ? 'ready-check' : 'lobby';
  }
}

module.exports = RoomManager;
