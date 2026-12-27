'use strict';

const crypto = require('node:crypto');
const config = require('../config');
const { MODES, MODE_IDS, SIDES, SIDE_IDS, teamSizeOf, isTeamMode, isRelayMode, capacityOf, validatePick, validateTeam, teamComplete } = require('../../shared/team.mjs');
const { BOT_DIFFICULTY_IDS } = require('../battle/BotBrain');

const BOT_CHARACTER_NAMES = {
  sukuna: '宿傩', gojo: '五条悟', yuji: '虎杖', yuta: '乙骨',
  kashimo: '鹿紫云', mahito: '真人', jogo: '漏瑚', kenjaku: '羂索', toji: '甚尔',
  nanami: '七海', maki: '真希', megumi: '伏黑惠', nobara: '钉崎', yuki: '九十九', higuruma: '日车',
};
let botSeq = 0;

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
      return { error: `房间已满（${capacity}/${capacity}），无法加入。${room.players.some((p) => p.isBot) ? '房主可先移除一个人机腾位。' : ''}` };
    }
    this.leaveRoom(socketId);
    let side;
    if (isTeamMode(room.mode) || isRelayMode(room.mode)) {
      // 真人车轮/团战 auto-balance: join the side with fewer humans.
      const counts = { school: 0, curse: 0 };
      for (const p of room.players) counts[p.side] += 1;
      side = counts.school <= counts.curse ? 'school' : 'curse';
    } else {
      // 1v1: joiner takes the opposite faction of the host.
      side = room.players[0].side === 'school' ? 'curse' : 'school';
    }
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
    if (!room.players.some((p) => !p.isBot)) {
      // No humans left: bots alone never keep a room alive.
      this.rooms.delete(roomId);
      return { roomId, room: null };
    }
    // Promote the earliest remaining human to host; clear ready flags,
    // since the matchup they readied up for no longer exists.
    if (!room.players.some((p) => p.isHost && !p.isBot)) {
      room.players.find((p) => !p.isBot).isHost = true;
    }
    for (const p of room.players) p.ready = Boolean(p.isBot);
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
    if (isTeamMode(room.mode) || isRelayMode(room.mode)) {
      // 真人车轮/团战: one human, one character.
      // v2.21: free pick on either side; only same-team duplicates
      // are rejected (validatePick).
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
    if (!isTeamMode(room.mode) && !isRelayMode(room.mode)) return { error: '只有车轮/团战模式能点空位换边。' };
    if (!SIDE_IDS.includes(side)) return { error: '未知阵营。' };
    const player = room.players.find((p) => p.socketId === socketId);
    if (player.side === side) return { room };
    const count = room.players.filter((p) => p.side === side).length;
    if (count >= teamSizeOf(room.mode)) {
      return { error: `${SIDES[side].label}已经满员了。` };
    }
    player.side = side;
    // v2.21 free pick: keep the character across sides, unless a new
    // teammate already has it (same-team duplicate rule).
    if (player.characterId && room.players.some((p) => p !== player
      && p.side === side && p.characterId === player.characterId)) {
      player.characterId = null;
      player.team = [];
    }
    player.ready = false;
    this.#refreshPhase(room);
    return { room };
  }

  /** 车轮战: set the full ordered roster (reorder buttons). */
  selectTeam(socketId, team) {
    const room = this.#roomOf(socketId);
    if (!room) return { error: '你不在任何房间中。' };
    if (room.phase === 'battle') return { error: '战斗中不能更换队伍。' };
    const player = room.players.find((p) => p.socketId === socketId);
    if (!isRelayMode(room.mode)) return { error: '当前不是车轮战模式。' };
    return { error: '真人车轮战每人只选一个角色，出场顺序按大厅槽位。' };
    const error = validateTeam(room.mode, player.side, team);
    if (error) return { error };
    player.team = [...team];
    player.characterId = team[0] || null;
    player.ready = false;
    this.#refreshPhase(room);
    return { room };
  }

  /**
   * 车轮换顺序: move a member up/down within their own side's
   * entrance queue (players-array order within the side IS the
   * queue). Permission: any member of that side may reorder their
   * own team; the host may also reorder the other side (bots).
   * Swapped humans must re-ready; bots stay ready.
   */
  moveInQueue(socketId, slot, dir) {
    const room = this.#roomOf(socketId);
    if (!room) return { error: '你不在任何房间中。' };
    if (room.phase === 'battle') return { error: '战斗中不能调整出场顺序。' };
    if (!isRelayMode(room.mode)) return { error: '只有车轮战可以调整出场顺序。' };
    const me = room.players.find((p) => p.socketId === socketId);
    const target = room.players[Number(slot) - 1];
    if (!me || !target) return { error: '目标不在房间中。' };
    if (me.side !== target.side && !me.isHost) {
      return { error: '只能调整自己队伍的出场顺序（房主可调人机）。' };
    }
    const step = dir === 'up' ? -1 : dir === 'down' ? 1 : 0;
    if (!step) return { error: '方向无效。' };
    const mates = room.players.filter((p) => p.side === target.side);
    const idx = mates.indexOf(target);
    const swapWith = mates[idx + step];
    if (!swapWith) {
      return { error: step < 0 ? '已经是首发了。' : '已经是最后登场了。' };
    }
    const i = room.players.indexOf(target);
    const j = room.players.indexOf(swapWith);
    [room.players[i], room.players[j]] = [room.players[j], room.players[i]];
    for (const p of [target, swapWith]) p.ready = Boolean(p.isBot);
    this.#refreshPhase(room);
    return { room };
  }

  /** 车轮战: host swaps which side is 咒术高专 / 诅咒方; picks kept
   *  (free pick), ready flags cleared. */
  swapSides(socketId) {
    const room = this.#roomOf(socketId);
    if (!room) return { error: '你不在任何房间中。' };
    if (room.phase === 'battle') return { error: '战斗中不能交换阵营。' };
    if (!isRelayMode(room.mode)) return { error: '只有车轮战可以交换阵营。' };
    const player = room.players.find((p) => p.socketId === socketId);
    if (!player.isHost) return { error: '只有房主可以交换阵营。' };
    for (const p of room.players) {
      p.side = p.side === 'school' ? 'curse' : 'school';
      p.ready = Boolean(p.isBot);
    }
    this.#refreshPhase(room);
    return { room };
  }

  /** Host picks mode (1v1 / 车轮 / 团战); clears picks (team sizes
   *  and duplicate rules change with the mode). */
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
    if (isTeamMode(mode) || isRelayMode(mode)) {
      // Rebalance sides to the new team size (move latest joiners over).
      for (const side of SIDE_IDS) {
        const other = side === 'school' ? 'curse' : 'school';
        let members = room.players.filter((p) => p.side === side);
        while (members.length > teamSizeOf(mode)) {
          members[members.length - 1].side = other;
          members = room.players.filter((p) => p.side === side);
        }
      }
    } else if (room.players.length === 2
      && room.players[0].side === room.players[1].side) {
      // 1v1: the two humans must be opposite factions.
      room.players[1].side = room.players[0].side === 'school' ? 'curse' : 'school';
    }
    for (const p of room.players) {
      p.team = []; p.characterId = null; p.ready = false;
    }
    this.#reseatBots(room);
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
    for (const p of room.players) p.ready = Boolean(p.isBot); // humans re-confirm; bots stay ready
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

  /**
   * Host adds a bot into an empty slot (1v1 opposite seat, or any
   * relay side with room — teammate seats included). The bot picks
   * a character (given or random, duplicate rules respected) and
   * readies immediately, so a solo host can start right away.
   */
  addBot(socketId, { side, difficulty = 'normal', characterId = null } = {}) {
    const room = this.#roomOf(socketId);
    if (!room) return { error: '你不在任何房间中。' };
    if (room.phase === 'battle') return { error: '战斗中不能添加人机。' };
    const host = room.players.find((p) => p.socketId === socketId);
    if (!host?.isHost) return { error: '只有房主可以添加人机。' };
    if (!BOT_DIFFICULTY_IDS.includes(difficulty)) return { error: '未知难度。' };
    if (room.players.length >= capacityOf(room.mode)) {
      return { error: '房间已满，没有空位放人机。' };
    }
    let botSide;
    if (isTeamMode(room.mode) || isRelayMode(room.mode)) {
      botSide = SIDE_IDS.includes(side) ? side : null;
      if (!botSide) return { error: '请选择人机加入哪一队。' };
      if (room.players.filter((p) => p.side === botSide).length >= teamSizeOf(room.mode)) {
        return { error: `${SIDES[botSide].label}已经满员了。` };
      }
    } else {
      botSide = host.side === 'school' ? 'curse' : 'school';
    }
    const pickError = characterId
      ? this.#botPickError(room, botSide, characterId, null) : null;
    if (pickError) return { error: pickError };
    botSeq += 1;
    const bot = {
      socketId: `bot:${botSeq}`,
      name: '人机',
      isHost: false,
      isBot: true,
      botDifficulty: difficulty,
      connected: true,
      characterId: null,
      side: botSide,
      team: [],
      ready: true,
      joinedAt: Date.now(),
    };
    room.players.push(bot);
    this.#assignBotCharacter(room, bot, characterId);
    this.#refreshPhase(room);
    return { room };
  }

  /** Host removes a bot by lobby slot (1-based). */
  removeBot(socketId, slot) {
    const room = this.#roomOf(socketId);
    if (!room) return { error: '你不在任何房间中。' };
    if (room.phase === 'battle') return { error: '战斗中不能移除人机。' };
    const host = room.players.find((p) => p.socketId === socketId);
    if (!host?.isHost) return { error: '只有房主可以移除人机。' };
    const bot = room.players[Number(slot) - 1];
    if (!bot?.isBot) return { error: '该位置不是人机。' };
    room.players = room.players.filter((p) => p !== bot);
    this.#refreshPhase(room);
    return { room };
  }

  /** Host tunes a bot: difficulty and/or character ('random' rerolls). */
  setBot(socketId, slot, { difficulty, characterId } = {}) {
    const room = this.#roomOf(socketId);
    if (!room) return { error: '你不在任何房间中。' };
    if (room.phase === 'battle') return { error: '战斗中不能调整人机。' };
    const host = room.players.find((p) => p.socketId === socketId);
    if (!host?.isHost) return { error: '只有房主可以调整人机。' };
    const bot = room.players[Number(slot) - 1];
    if (!bot?.isBot) return { error: '该位置不是人机。' };
    if (difficulty !== undefined) {
      if (!BOT_DIFFICULTY_IDS.includes(difficulty)) return { error: '未知难度。' };
      bot.botDifficulty = difficulty;
    }
    if (characterId !== undefined) {
      if (characterId !== 'random') {
        const pickError = this.#botPickError(room, bot.side, characterId, bot);
        if (pickError) return { error: pickError };
      }
      this.#assignBotCharacter(room, bot,
        characterId === 'random' ? null : characterId);
    }
    bot.ready = true;
    this.#refreshPhase(room);
    return { room };
  }

  #botPickError(room, side, characterId, selfBot) {
    if (!config.characterIds.includes(characterId)) return '未知角色。';
    if (isTeamMode(room.mode) || isRelayMode(room.mode)) {
      const teammatePicks = room.players
        .filter((p) => p !== selfBot && p.side === side)
        .map((p) => p.characterId).filter(Boolean);
      return validatePick(room.mode, side, characterId, teammatePicks);
    }
    const taken = room.players.some(
      (p) => p !== selfBot && p.characterId === characterId);
    return taken ? '该角色已被对方选择。' : null;
  }

  #assignBotCharacter(room, bot, characterId) {
    let pick = characterId;
    if (!pick) {
      const free = config.characterIds.filter(
        (id) => !this.#botPickError(room, bot.side, id, bot));
      pick = free[Math.floor(Math.random() * free.length)]
        || config.characterIds[0];
    }
    bot.characterId = pick;
    bot.team = [pick];
    const base = `人机・${BOT_CHARACTER_NAMES[pick] || pick}`;
    const clash = room.players.some((p) => p !== bot && p.name === base);
    bot.name = clash ? `${base}${room.players.indexOf(bot) + 1}` : base;
    bot.ready = true;
  }

  /** After a mode switch cleared picks: bots re-pick + re-ready. */
  #reseatBots(room) {
    for (const bot of room.players.filter((p) => p.isBot)) {
      this.#assignBotCharacter(room, bot, null);
    }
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
    if (!room.players.some((p) => !p.isBot)) {
      this.rooms.delete(room.id);
      for (const socketId of [...this.socketToRoom.keys()]) {
        if (this.socketToRoom.get(socketId) === room.id) {
          this.socketToRoom.delete(socketId);
        }
      }
      room.players = [];
      room.phase = 'lobby';
      return room;
    }
    for (const socketId of [...this.socketToRoom.keys()]) {
      if (this.socketToRoom.get(socketId) === room.id
        && !room.players.some((p) => p.socketId === socketId)) {
        this.socketToRoom.delete(socketId);
      }
    }
    if (!room.players.some((p) => p.isHost && !p.isBot)) {
      room.players.find((p) => !p.isBot).isHost = true;
    }
    // Bots auto-ready for the next round; humans confirm again.
    for (const player of room.players) player.ready = Boolean(player.isBot);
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
      modeLabel: MODES[room.mode]?.label || '1v1 单挑',
      modeKind: MODES[room.mode]?.kind || 'solo',
      teamSize: teamSizeOf(room.mode),
      players: room.players.map((p, index) => ({
        slot: index + 1, // Player 1 / Player 2
        queueOrder: room.players.filter((q, qi) => q.side === p.side && qi <= index).length,
        name: p.name,
        isHost: p.isHost,
        isYou: p.socketId === forSocketId,
        connected: p.connected,
        characterId: p.characterId,
        side: p.side,
        sideLabel: SIDES[p.side]?.label || '',
        team: [...(p.team || [])],
        ready: p.ready,
        isBot: Boolean(p.isBot),
        botDifficulty: p.botDifficulty || null,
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
    let full; let allReady;
    if (isTeamMode(room.mode) || isRelayMode(room.mode)) {
      const size = teamSizeOf(room.mode);
      const counts = { school: 0, curse: 0 };
      for (const p of room.players) if (p.connected) counts[p.side] += 1;
      full = counts.school === size && counts.curse === size;
      allReady = full && room.players.every((p) => p.connected && p.ready && p.characterId);
    } else {
      full = room.players.length === 2;
      allReady = full && room.players.every((p) => p.connected && p.ready && p.characterId);
    }
    room.phase = allReady ? 'ready-check' : 'lobby';
  }
}

module.exports = RoomManager;
