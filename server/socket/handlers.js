'use strict';

const BattleManager = require('../battle/BattleManager');

/**
 * Socket.IO event contract
 * ------------------------
 * Lobby (ack callbacks: { ok, room?, error? })
 *   room:create { playerName }        room:join { roomId, playerName }
 *   room:leave {}                     player:select { characterId }
 *   player:ready { ready }            -> both ready starts the battle
 *   server -> room:state (personalized snapshot)
 *
 * Battle (server-authoritative, 60Hz)
 *   server -> battle:start { roomId, youSlot, snapshot }
 *   client -> battle:input { seq, keys:{left,right,up,down}, pressed:[...] }
 *   server -> battle:state snapshot (positions, hp, energy, states, combos)
 *   server -> battle:event { type:'hit'|'block'|'dash'|'round-end'|..., ... }
 *   client -> battle:rematch {}  (both players must vote)
 *   client -> battle:leave {}    (either player returns both to lobby)
 *   server -> battle:rematch-votes { votes:[slot,...] }
 */
function registerSocketHandlers(io, roomManager) {
  function broadcastRoom(room) {
    if (!room) return;
    for (const player of room.players) {
      io.to(player.socketId).emit(
        'room:state',
        roomManager.snapshot(room, player.socketId),
      );
    }
  }

  function emitToRoom(room, event, payload) {
    for (const player of room.players) {
      io.to(player.socketId).emit(event, payload);
    }
  }

  const battleManager = new BattleManager({
    onSnapshot: (room, snapshot) => emitToRoom(room, 'battle:state', snapshot),
    onEvent: (room, event) => emitToRoom(room, 'battle:event', event),
    // v2.32.4: unrecoverable sim error closes that one battle back
    // to the lobby instead of freezing every screen / crashing.
    onFatal: (room) => endBattleToLobby(room, 'server-error'),
  });

  function startBattle(room) {
    roomManager.setPhase(room, 'battle');
    const snapshot = battleManager.start(room);
    room.players.forEach((player, index) => {
      io.to(player.socketId).emit('battle:start', {
        roomId: room.id,
        youSlot: index + 1,
        snapshot,
      });
    });
    broadcastRoom(room);
  }

  function endBattleToLobby(room, reason) {
    battleManager.stop(room.id);
    roomManager.resetToLobby(room); // purges disconnected placeholders
    emitToRoom(room, 'battle:closed', { roomId: room.id, reason });
    broadcastRoom(room);
  }

  /**
   * A player dropped/left mid-battle. Their fighter stands still and
   * can be hit; the match continues. Only when a whole side is gone
   * (1v1: the opponent) does the battle close back to the lobby.
   * Returns true if the battle was closed.
   */
  function handleBattleDrop(room, socketId, reason) {
    if (!room || !battleManager.isActive(room.id)) return false;
    const slot = roomManager.slotOf(socketId);
    roomManager.markDisconnected(socketId);
    if (slot) battleManager.markDisconnected(room.id, slot);
    // 真人车轮/团战: match continues while a teammate remains;
    // only a whole side gone closes the battle. 1v1 drop closes it.
    const teamMode = ['team2', 'team3', 'relay2', 'relay3'].includes(room.mode);
    const sideGone = (side) => room.players
      .filter((p) => p.side === side)
      .every((p) => !p.connected);
    const humansLeft = room.players.some((p) => !p.isBot && p.connected);
    if (!humansLeft || !teamMode || sideGone('school') || sideGone('curse')) {
      endBattleToLobby(room, reason || 'opponent-disconnected');
      return true;
    }
    broadcastRoom(room);
    return false;
  }

  io.on('connection', (socket) => {
    const reply = (ack, payload) => {
      if (typeof ack === 'function') ack(payload);
    };

    socket.on('room:create', (payload = {}, ack) => {
      const room = roomManager.createRoom(socket.id, payload.playerName, payload.mode);
      socket.join(room.id);
      broadcastRoom(room);
      reply(ack, { ok: true, room: roomManager.snapshot(room, socket.id) });
    });

    socket.on('room:join', (payload = {}, ack) => {
      const { room, error } = roomManager.joinRoom(
        socket.id,
        payload.roomId,
        payload.playerName,
      );
      if (error) return reply(ack, { ok: false, error });
      socket.join(room.id);
      broadcastRoom(room);
      reply(ack, { ok: true, room: roomManager.snapshot(room, socket.id) });
    });

    socket.on('room:leave', (_payload = {}, ack) => {
      const roomBefore = roomManager.roomOfSocket(socket.id);
      if (roomBefore && battleManager.isActive(roomBefore.id)
        && !battleManager.isEnded(roomBefore.id)) {
        // Mid-battle leave = drop: fighter stands, match continues
        // unless the whole side is gone. Placeholder purged at lobby.
        const closed = handleBattleDrop(roomBefore, socket.id, 'opponent-disconnected');
        socket.leave(roomBefore.id);
        if (!closed) {
          io.to(socket.id).emit('battle:closed', { roomId: roomBefore.id });
          broadcastRoom(roomBefore);
        }
        return reply(ack, { ok: true, room: null });
      }
      if (roomBefore && battleManager.isActive(roomBefore.id)) {
        endBattleToLobby(roomBefore);
      }
      const result = roomManager.leaveRoom(socket.id);
      if (result) {
        socket.leave(result.roomId);
        broadcastRoom(result.room);
      }
      reply(ack, { ok: true, room: null });
    });

    socket.on('player:select', (payload = {}, ack) => {
      const { room, error } = roomManager.selectCharacter(
        socket.id,
        payload.characterId,
      );
      if (error) return reply(ack, { ok: false, error });
      broadcastRoom(room);
      reply(ack, { ok: true, room: roomManager.snapshot(room, socket.id) });
    });

    socket.on('player:select-side', (payload = {}, ack) => {
      const { room, error } = roomManager.selectSide(socket.id, payload.side);
      if (error) return reply(ack, { ok: false, error });
      broadcastRoom(room);
      reply(ack, { ok: true, room: roomManager.snapshot(room, socket.id) });
    });

    socket.on('player:team', (payload = {}, ack) => {
      const { room, error } = roomManager.selectTeam(socket.id, payload.team);
      if (error) return reply(ack, { ok: false, error });
      broadcastRoom(room);
      reply(ack, { ok: true, room: roomManager.snapshot(room, socket.id) });
    });

    socket.on('room:swap-sides', (_payload = {}, ack) => {
      const { room, error } = roomManager.swapSides(socket.id);
      if (error) return reply(ack, { ok: false, error });
      broadcastRoom(room);
      reply(ack, { ok: true, room: roomManager.snapshot(room, socket.id) });
    });

    socket.on('room:select-mode', (payload = {}, ack) => {
      const { room, error } = roomManager.selectMode(socket.id, payload.mode);
      if (error) return reply(ack, { ok: false, error });
      broadcastRoom(room);
      reply(ack, { ok: true, room: roomManager.snapshot(room, socket.id) });
    });

    socket.on('room:select-map', (payload = {}, ack) => {
      const { room, error } = roomManager.selectMap(socket.id, payload.mapId);
      if (error) return reply(ack, { ok: false, error });
      broadcastRoom(room);
      reply(ack, { ok: true, room: roomManager.snapshot(room, socket.id) });
    });

    socket.on('player:ready', (payload = {}, ack) => {
      const { room, error } = roomManager.setReady(socket.id, payload.ready);
      if (error) return reply(ack, { ok: false, error });
      reply(ack, { ok: true, room: roomManager.snapshot(room, socket.id) });
      if (room.phase === 'ready-check') {
        startBattle(room);
      } else {
        broadcastRoom(room);
      }
    });

    // 人机管理 (host only, lobby only): add into an empty slot,
    // remove, or tune difficulty/character. Adding the last seat
    // while every human is ready starts the battle immediately.
    const botOp = (fn) => (payload = {}, ack) => {
      const { room, error } = fn(payload);
      if (error) return reply(ack, { ok: false, error });
      reply(ack, { ok: true, room: roomManager.snapshot(room, socket.id) });
      if (room.phase === 'ready-check') startBattle(room);
      else broadcastRoom(room);
    };
    // 车轮换顺序 (队内成员/房主, 大厅): 上移/下移登场顺序。
    socket.on('room:move-queue', botOp(
      (payload) => roomManager.moveInQueue(socket.id, payload.slot, payload.dir)));
    socket.on('room:add-bot', botOp((payload) => roomManager.addBot(socket.id, payload)));
    socket.on('room:remove-bot', botOp((payload) => roomManager.removeBot(socket.id, payload.slot)));
    socket.on('room:set-bot', botOp((payload) => roomManager.setBot(socket.id, payload.slot, payload)));

    socket.on('battle:input', (payload = {}) => {
      const room = roomManager.roomOfSocket(socket.id);
      const slot = roomManager.slotOf(socket.id);
      if (!room || !slot) return;
      battleManager.input(room.id, slot, payload);
    });

    socket.on('battle:rematch', (_payload = {}, ack) => {
      const room = roomManager.roomOfSocket(socket.id);
      const slot = roomManager.slotOf(socket.id);
      if (!room || !slot) return reply(ack, { ok: false, error: '不在战斗中。' });
      const restarted = battleManager.voteRematch(room, slot);
      if (restarted) {
        // Everyone connected agreed: purge dropped placeholders,
        // keep sides + characters, fresh battle with new slots.
        battleManager.stop(room.id);
        roomManager.resetToLobby(room);
        startBattle(room);
      } else {
        emitToRoom(room, 'battle:rematch-votes', {
          votes: battleManager.rematchVotes(room.id),
        });
      }
      reply(ack, { ok: true, restarted });
    });

    socket.on('battle:leave', (_payload = {}, ack) => {
      const room = roomManager.roomOfSocket(socket.id);
      if (room && battleManager.isActive(room.id)) {
        if (['team2', 'team3', 'relay2', 'relay3'].includes(room.mode) && !battleManager.isEnded(room.id)) {
          // 真人车轮/团战: leaving mid-battle drops your fighter (stands,
          // can be KO'd); teammates keep fighting.
          const closed = handleBattleDrop(room, socket.id, 'opponent-disconnected');
          if (!closed) {
            io.to(socket.id).emit('battle:closed', { roomId: room.id });
            broadcastRoom(room);
          }
        } else {
          endBattleToLobby(room);
        }
      }
      reply(ack, { ok: true });
    });

    socket.on('disconnect', () => {
      const roomBefore = roomManager.roomOfSocket(socket.id);
      if (roomBefore && battleManager.isActive(roomBefore.id)
        && !battleManager.isEnded(roomBefore.id)) {
        handleBattleDrop(roomBefore, socket.id, 'opponent-disconnected');
        return; // placeholder keeps the slot until battle end/lobby
      }
      if (roomBefore && battleManager.isActive(roomBefore.id)) {
        // Battle already ended (settlement): mark dropped so rematch
        // only needs the connected players' votes.
        roomManager.markDisconnected(socket.id);
        broadcastRoom(roomBefore);
        return;
      }
      const result = roomManager.leaveRoom(socket.id);
      if (result) broadcastRoom(result.room);
    });
  });

  return { battleManager };
}

module.exports = { registerSocketHandlers };
