'use strict';

const crypto = require('node:crypto');
const config = require('../config');
const { MODE_IDS, SIDES, SIDE_IDS, teamSizeOf, isTeamMode, capacityOf, validatePick } = require('../../shared/team.mjs');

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

  createRoom(socketId, playerName, mode = '1v1') {
    this.leaveRoom(socketId);
    const room = {
      id: this.generateRoomId(),
      createdAt: Date.now(),
      phase: 'lobby', // lobby -> ready-check -> battle (Phase 2)
      mapId: config.defaultMapId,
      mode: MODE_IDS.includes(mode) ? mode : '1v1',
      players: [this.#makePlayer(socketId, playerName, true, 'school')],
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
    const capacity = capacityOf(room.mode);
    if (room.players.length >= capacity) {
      return { error: `房间已满（${capacity}/${capacity}），无法加入。` };
    }
    this.leaveRoom(socketId);
    // Auto-balance: join the side with fewer humans (school wins ties).
    const counts = { school: 0, curse: 0 };
    for (const p of room.players) counts[p.side] += 1;
    const side = counts.school <= counts.curse ? 'school' : 'curse';
    room.players.push(this.#makePlayer(socketId, playerName, false, side));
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
    // Promote the earliest remaining player to host; clear ready flags,
    // since the matchup they readied up for no longer exists.
    if (!room.players.some((p) => p.isHost)) room.players[0].isHost = true;
    for (const p of room.players) p.ready = false;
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
    const player = room.players.find((p) => p.socketId === socketId);
    if (isTeamMode(room.mode)) {
      // One human, one character. Faction + no-duplicate enforced here.
      const teammatePicks = room.players
        .filter((p) => p.socketId !== socketId && p.side === player.side)
        .map((p) => p.characterId).filter(Boolean);
      const error = validatePick(room.mode, player.side, characterId, teammatePicks);
      if (error) return { error };
      player.characterId = characterId;
      player.team = [characterId];
      player.ready = false;
      this.#refreshPhase(room);
      return { room };
    }
    const taken = room.players.some(
      (p) => p.socketId !== socketId && p.characterId === characterId,
    );
    if (taken) return { error: '该角色已被对方选择。' };
    player.characterId = characterId;
    player.team = [characterId];
    player.ready = false; // changing character un-readies you
    this.#refreshPhase(room);
    return { room };
  }

  /** Click an empty team slot: move to that side (team modes only). */
  selectSide(socketId, side) {
    const room = this.#roomOf(socketId);
    if (!room) return { error: '你不在任何房间中。' };
    if (room.phase === 'battle') return { error: '战斗中不能换边。' };
    if (!isTeamMode(room.mode)) return { error: '1v1 不能换边。' };
    if (!SIDE_IDS.includes(side)) return { error: '未知阵营。' };
    const player = room.players.find((p) => p.socketId === socketId);
    if (player.side === side) return { room };
    const count = room.players.filter((p) => p.side === side).length;
    if (count >= teamSizeOf(room.mode)) {
      return { error: `${SIDES[side].label}已经满员了。` };
    }
    player.side = side;
    player.characterId = null; // factions are disjoint: pick again
    player.team = [];
    player.ready = false;
    this.#refreshPhase(room);
    return { room };
  }

  /** Host picks 1v1 / 2v2 / 3v3 multiplayer; clears picks so factions re-apply. */
  selectMode(socketId, mode) {
    const room = this.#roomOf(socketId);
    if (!room) return { error: '你不在任何房间中。' };
    if (room.phase === 'battle') return { error: '战斗中不能更换模式。' };
    if (!MODE_IDS.includes(mode)) return { error: '未知模式。' };
    const player = room.players.find((p) => p.socketId === socketId);
    if (!player.isHost) return { error: '只有房主可以选择模式。' };
    if (room.players.length > capacityOf(mode)) {
      return { error: `房间里有 ${room.players.length} 人，${mode} 最多 ${capacityOf(mode)} 人，请多余玩家先离开。` };
    }
    room.mode = mode;
    // Rebalance sides to the new team size (move latest joiners over).
    for (const side of SIDE_IDS) {
      const other = side === 'school' ? 'curse' : 'school';
      let members = room.players.filter((p) => p.side === side);
      while (members.length > teamSizeOf(mode)) {
        members[members.length - 1].side = other;
        members = room.players.filter((p) => p.side === side);
      }
    }
    for (const p of room.players) {
      p.team = []; p.characterId = null; p.ready = false;
    }
    this.#refreshPhase(room);
    return { room };
  }

  /** Host picks the map; server snapshot is the single source of truth. */
  selectMap(socketId, mapId) {
    const room = this.#roomOf(socketId);
    if (!room) return { error: '你不在任何房间中。' };
    if (room.phase === 'battle') return { error: '战斗中不能更换地图。' };
    if (!config.mapIds.includes(mapId)) return { error: '未知地图。' };
    const player = room.players.find((p) => p.socketId === socketId);
    if (!player.isHost) return { error: '只有房主可以选择地图。' };
    room.mapId = mapId;
    for (const p of room.players) p.ready = false; // re-confirm on map change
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

  /** Back to lobby after a battle: keep characters/sides, clear ready
   *  flags, purge players who disconnected mid-battle. */
  resetToLobby(room) {
    room.players = room.players.filter((p) => p.connected);
    for (const socketId of [...this.socketToRoom.keys()]) {
      if (this.socketToRoom.get(socketId) === room.id
        && !room.players.some((p) => p.socketId === socketId)) {
        this.socketToRoom.delete(socketId);
      }
    }
    if (room.players.length && !room.players.some((p) => p.isHost)) {
      room.players[0].isHost = true;
    }
    for (const player of room.players) player.ready = false;
    room.phase = 'lobby';
    this.#refreshPhase(room);
  }

  /** Mark a player disconnected but keep their slot (battle continues). */
  markDisconnected(socketId) {
    const room = this.#roomOf(socketId);
    if (!room) return null;
    const player = room.players.find((p) => p.socketId === socketId);
    if (player) { player.connected = false; player.ready = false; }
    return room;
  }

  /** Wire-safe view of a room. Never leak socket ids of other players raw. */
  snapshot(room, forSocketId) {
    if (!room) return null;
    return {
      id: room.id,
      phase: room.phase,
      maxPlayers: capacityOf(room.mode),
      mapId: room.mapId || config.defaultMapId,
      mode: room.mode || '1v1',
      teamSize: teamSizeOf(room.mode),
      players: room.players.map((p, index) => ({
        slot: index + 1, // Player 1 / Player 2
        name: p.name,
        isHost: p.isHost,
        isYou: p.socketId === forSocketId,
        connected: p.connected,
        characterId: p.characterId,
        side: p.side,
        sideLabel: SIDES[p.side]?.label || '',
        team: [...(p.team || [])],
        ready: p.ready,
      })),
    };
  }

  #makePlayer(socketId, name, isHost, side = 'school') {
    return {
      socketId,
      name: RoomManager.sanitizeName(name),
      isHost,
      connected: true,
      characterId: null,
      side,
      team: [],
      ready: false,
      joinedAt: Date.now(),
    };
  }

  #roomOf(socketId) {
    const roomId = this.socketToRoom.get(socketId);
    return roomId ? this.rooms.get(roomId) : null;
  }

  #refreshPhase(room) {
    if (room.phase === 'battle') return;
    const size = teamSizeOf(room.mode);
    const counts = { school: 0, curse: 0 };
    for (const p of room.players) if (p.connected) counts[p.side] += 1;
    const full = counts.school === size && counts.curse === size;
    const allReady = full && room.players.every((p) => p.connected && p.ready && p.characterId);
    room.phase = allReady ? 'ready-check' : 'lobby';
  }
}

module.exports = RoomManager;
