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

  function endBattleToLobby(room) {
    battleManager.stop(room.id);
    roomManager.resetToLobby(room);
    emitToRoom(room, 'battle:closed', { roomId: room.id });
    broadcastRoom(room);
  }

  io.on('connection', (socket) => {
    const reply = (ack, payload) => {
      if (typeof ack === 'function') ack(payload);
    };

    socket.on('room:create', (payload = {}, ack) => {
      const room = roomManager.createRoom(socket.id, payload.playerName);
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
      if (roomBefore && battleManager.isActive(roomBefore.id)) {
        battleManager.stop(roomBefore.id);
        roomManager.resetToLobby(roomBefore);
        emitToRoom(roomBefore, 'battle:closed', { roomId: roomBefore.id });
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

    socket.on('player:team', (payload = {}, ack) => {
      const { room, error } = roomManager.selectTeam(socket.id, payload.team);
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

    socket.on('room:swap-sides', (_payload = {}, ack) => {
      const { room, error } = roomManager.swapSides(socket.id);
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
      if (room && battleManager.isActive(room.id)) endBattleToLobby(room);
      reply(ack, { ok: true });
    });

    socket.on('disconnect', () => {
      const roomBefore = roomManager.roomOfSocket(socket.id);
      if (roomBefore && battleManager.isActive(roomBefore.id)) {
        battleManager.stop(roomBefore.id);
        roomManager.resetToLobby(roomBefore);
        // Notify the remaining player their opponent dropped.
        for (const player of roomBefore.players) {
          if (player.socketId !== socket.id) {
            io.to(player.socketId).emit('battle:closed', {
              roomId: roomBefore.id,
              reason: 'opponent-disconnected',
            });
          }
        }
      }
      const result = roomManager.leaveRoom(socket.id);
      if (result) broadcastRoom(result.room);
    });
  });

  return { battleManager };
}

module.exports = { registerSocketHandlers };
