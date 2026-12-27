'use strict';

/**
 * Bot tests (v2.23):
 *  1. RoomManager — add/remove/tune bots in 1v1 + relay, duplicate
 *     rules, humans never kick bots, bot-only rooms die.
 *  2. BotBrain — difficulty ordering, full 1v1 vs dummy, guard /
 *     parry / substitution reflexes, relay teammate swap-in.
 *  3. Substitution invulnerability 48f, attack ends it early.
 *  4. Socket integration — solo host adds a bot and plays; rematch
 *     auto-vote by bots.
 */

const { spawn } = require('node:child_process');
const path = require('node:path');
const assert = require('node:assert');
const { io } = require('socket.io-client');
const RoomManager = require('../server/rooms/RoomManager');
const BattleSimulation = require('../server/battle/BattleSimulation');
const BattleManager = require('../server/battle/BattleManager');
const { BotBrain, BOT_DIFFICULTIES } = require('../server/battle/BotBrain');

function rng(seed) {
  let s = seed | 0;
  return () => {
    s = s + 0x6D2B79F5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function roomTests() {
  const rm = new RoomManager();
  const room = rm.createRoom('host1', 'Le', '1v1');
  rm.selectCharacter('host1', 'gojo');
  // Non-host cannot add; host adds bot into opposite seat.
  assert.ok(rm.addBot('nobody', {}).error, 'non-host cannot add bot');
  let res = rm.addBot('host1', { difficulty: 'hard', characterId: 'sukuna' });
  assert.ok(!res.error, res.error);
  assert.equal(room.players.length, 2);
  const bot = room.players[1];
  assert.equal(bot.isBot, true);
  assert.equal(bot.name, '人机・宿傩');
  assert.equal(bot.botDifficulty, 'hard');
  assert.equal(bot.ready, true, 'bot auto-readies');
  assert.notEqual(bot.side, room.players[0].side);
  // Full room / duplicate character rejected.
  assert.ok(rm.addBot('host1', {}).error, 'full room rejects bot');
  assert.ok(rm.setBot('host1', 2, { characterId: 'gojo' }).error,
    'bot cannot take host character in 1v1');
  res = rm.setBot('host1', 2, { difficulty: 'easy', characterId: 'random' });
  assert.ok(!res.error && bot.botDifficulty === 'easy' && bot.characterId !== 'gojo');
  assert.ok(bot.name.startsWith('人机・'));
  // Human join does not kick the bot: room is full, error mentions bot.
  const join = rm.joinRoom('guest1', room.id, '朋友');
  assert.ok(join.error && join.error.includes('人机'), 'full-with-bot join error');
  // Host ready -> ready-check (solo play possible).
  rm.setReady('host1', true);
  assert.equal(room.phase, 'ready-check', 'host + bot ready-check');
  // Remove bot.
  res = rm.removeBot('host1', 2);
  assert.ok(!res.error && room.players.length === 1);
  assert.ok(rm.removeBot('host1', 1).error, 'cannot remove human as bot');
  console.log('✓ bots: 1v1 add/tune/remove, duplicate rule, solo ready-check');

  // Relay: teammate + opponent bots, same-team duplicate rule.
  const rm2 = new RoomManager();
  const relay = rm2.createRoom('h', 'Le', 'relay2');
  rm2.selectCharacter('h', 'gojo');
  assert.ok(!rm2.addBot('h', { side: 'school', characterId: 'yuji' }).error,
    'teammate bot');
  assert.ok(rm2.addBot('h', { side: 'school', characterId: 'yuta' }).error,
    'school side full');
  assert.ok(!rm2.addBot('h', { side: 'curse', characterId: 'gojo' }).error,
    'opponent bot may mirror host character (free pick)');
  assert.ok(rm2.addBot('h', { side: 'curse', characterId: 'gojo' }).error,
    'same-team duplicate bot rejected');
  assert.ok(!rm2.addBot('h', { side: 'curse' }).error, 'random opponent bot');
  assert.equal(relay.players.length, 4);
  // Human joins only into a truly empty slot: full here.
  assert.ok(rm2.joinRoom('g', relay.id, '朋友').error);
  // Removing one bot frees a seat; human takes it, bots stay.
  const botSlot = relay.players.findIndex((p) => p.isBot && p.side === 'curse') + 1;
  rm2.removeBot('h', botSlot);
  const joined = rm2.joinRoom('g', relay.id, '朋友');
  assert.ok(!joined.error, joined.error);
  assert.equal(relay.players.filter((p) => p.isBot).length, 2, 'bots not kicked');
  // Host leaves lobby: guest promoted, bots remain.
  rm2.leaveRoom('h');
  assert.ok(relay.players.some((p) => !p.isBot && p.isHost), 'human host promoted');
  // Last human leaves: room dies even though bots remain.
  rm2.leaveRoom('g');
  assert.equal(rm2.getRoom(relay.id), null, 'bot-only room deleted');
  console.log('✓ bots: relay teammate/opponent seats, human seat priority, room cleanup');

  // Mode switch re-seats bots with fresh picks + ready.
  const rm3 = new RoomManager();
  const r3 = rm3.createRoom('h3', 'Le', 'relay3');
  rm3.addBot('h3', { side: 'curse' });
  rm3.addBot('h3', { side: 'school' });
  const switched = rm3.selectMode('h3', 'relay2');
  assert.ok(!switched.error, switched.error);
  for (const p of r3.players.filter((x) => x.isBot)) {
    assert.ok(p.characterId && p.ready, 'bot re-picked + ready after mode switch');
  }
  console.log('✓ bots: mode switch re-seats bots');
}

function brainTests() {
  // Difficulty ordering: harder = faster reaction, better defense.
  const { easy, normal, hard } = BOT_DIFFICULTIES;
  assert.ok(easy.thinkEvery > normal.thinkEvery
    && normal.thinkEvery > hard.thinkEvery, 'reaction ordering');
  assert.ok(easy.guardChance < normal.guardChance
    && normal.guardChance < hard.guardChance, 'guard ordering');
  assert.ok(easy.mistakeRate > normal.mistakeRate
    && normal.mistakeRate > hard.mistakeRate, 'mistake ordering');
  assert.ok(easy.comboContinue < hard.comboContinue
    && easy.skillRate < hard.skillRate, 'offense ordering');

  // Full 1v1: bot vs idle dummy must move, skill, and finish.
  for (const diff of ['easy', 'normal', 'hard']) {
    const sim = new BattleSimulation([
      { name: '木桩', characterId: 'yuji', side: 'school' },
      { name: '人机・宿傩', characterId: 'sukuna', side: 'curse', isBot: true, botDifficulty: diff },
    ], { intro: false });
    const brain = new BotBrain(diff, rng(42));
    const startX = sim.fighters[1].x;
    let moved = false;
    for (let i = 0; i < 60 * 60 && sim.phase !== 'end'; i += 1) {
      const input = brain.decide(sim, 2);
      sim.setInput(2, input.keys, input.pressed);
      sim.tick();
      if (Math.abs(sim.fighters[1].x - startX) > 120) moved = true;
    }
    assert.ok(moved, `${diff} bot approaches`);
    assert.ok(sim.fighters[1].record.skillsUsed > 0, `${diff} bot uses skills`);
    assert.ok(sim.fighters[1].record.damageDealt > 1500,
      `${diff} bot deals real damage (${Math.round(sim.fighters[1].record.damageDealt)})`);
    assert.equal(sim.phase, 'end', `${diff} bot finishes the dummy`);
    assert.equal(sim.winnerSlot, 2);
  }
  console.log('✓ bots: all difficulties finish a dummy with skills + combos');

  // Defense reflexes vs a scripted attacker (hard bot).
  const sim = new BattleSimulation([
    { name: 'A', characterId: 'yuji', side: 'school' },
    { name: '人机・乙骨', characterId: 'yuta', side: 'curse', isBot: true, botDifficulty: 'hard' },
  ], { intro: false });
  const brain = new BotBrain('hard', rng(3));
  const ev = {};
  for (let i = 0; i < 60 * 30 && sim.phase !== 'end'; i += 1) {
    const a = sim.fighters[0]; const b = sim.fighters[1];
    sim.setInput(1, b.x > a.x ? { right: true } : { left: true },
      Math.abs(b.x - a.x) < 150 && i % 16 === 0 ? ['attack'] : []);
    const input = brain.decide(sim, 2);
    sim.setInput(2, input.keys, input.pressed);
    for (const e of sim.tick()) ev[e.type] = (ev[e.type] || 0) + 1;
  }
  assert.ok((ev.block || 0) + (ev.parry || 0) + (ev.substitution || 0)
    + (ev['air-tech'] || 0) > 0, 'bot defends/escapes under pressure');
  console.log(`✓ bots: defensive reflexes (block ${ev.block || 0}, parry ${ev.parry || 0}, `
    + `substitution ${ev.substitution || 0}, air-tech ${ev['air-tech'] || 0})`);

  // Relay: bot teammate waits, bot opponent falls, next bot swaps in
  // with announcement data; waiting bot input is inert.
  const relay = new BattleSimulation([
    { name: 'Le', characterId: 'gojo', side: 'school' },
    { name: '人机・虎杖', characterId: 'yuji', side: 'school', isBot: true, botDifficulty: 'normal' },
    { name: '人机・宿傩', characterId: 'sukuna', side: 'curse', isBot: true, botDifficulty: 'normal' },
    { name: '人机・真人', characterId: 'mahito', side: 'curse', isBot: true, botDifficulty: 'easy' },
  ], { intro: false, mode: 'relay2' });
  const brains = { 2: new BotBrain('normal', rng(1)), 4: new BotBrain('easy', rng(4)) };
  const drive = () => {
    for (const [slot, b] of Object.entries(brains)) {
      const input = b.decide(relay, Number(slot));
      relay.setInput(Number(slot), input.keys, input.pressed);
    }
  };
  for (let i = 0; i < 240; i += 1) { drive(); relay.tick(); }
  assert.equal(relay.phase, 'fight');
  assert.equal(relay.fighters[1].active, false, 'bot teammate waits');
  assert.equal(relay.fighters[3].active, false, 'bot opponent waits');
  // KO the active curse bot with scripted human attacks.
  relay.fighters[2].hp = 30;
  relay.fighters[2].energy.value = 0; // no RCT save in this check
  relay.fighters[2].rctUsed = true;
  let swapEvent = null;
  for (let i = 0; i < 60 * 20 && !swapEvent; i += 1) {
    const a = relay.fighters[0]; const b = relay.fighters[2];
    a.x = b.x - 80; a.facing = 1;
    relay.setInput(1, {}, i % 14 === 0 ? ['attack'] : []);
    drive();
    const evs = relay.tick();
    swapEvent = evs.find((e) => e.type === 'team-swap') || swapEvent;
    if (relay.phase === 'fight' && relay.fighters[3].active) break;
  }
  assert.ok(swapEvent, 'team-swap announcement event fires for bot');
  assert.ok(JSON.stringify(swapEvent).includes('mahito')
    || relay.fighters[3].active, 'next bot named/active after swap');
  for (let i = 0; i < 60 * 12 && !relay.fighters[3].active; i += 1) {
    drive(); relay.tick();
  }
  assert.equal(relay.fighters[3].active, true, 'next bot teammate enters');
  assert.equal(relay.fighters[3].hp, relay.fighters[3].maxHp, 'enters at full HP');
  console.log('✓ bots: relay waiting/swap-in with announcement data');
}

function substitutionTests() {
  const sim = new BattleSimulation([
    { name: 'A', characterId: 'yuji', side: 'school' },
    { name: 'B', characterId: 'gojo', side: 'curse' },
  ], { intro: false });
  for (let i = 0; i < 200 && sim.phase !== 'fight'; i += 1) sim.tick();
  assert.equal(sim.phase, 'fight');
  sim.fighters[0].x = 900; sim.fighters[1].x = 975;
  sim.setInput(1, {}, ['attack']);
  for (let i = 0; i < 12; i += 1) sim.tick();
  assert.equal(sim.fighters[1].fsm.state, 'hitstun');
  sim.setInput(2, {}, ['substitution']);
  let ev = [];
  for (let i = 0; i < 3; i += 1) ev.push(...sim.tick());
  assert.ok(ev.some((e) => e.type === 'substitution' && e.invulnTicks === 48),
    'substitution grants 48f invulnerability');
  assert.ok(sim.fighters[1].substitutionInvulnTicks > 40, 'invuln window live');
  assert.ok(sim.snapshot().fighters[1].substitutionInvulnTicks > 40,
    'snapshot syncs invuln for glow');
  // Still invulnerable ~0.5s later while only moving.
  sim.setInput(2, { left: true }, []);
  for (let i = 0; i < 30; i += 1) sim.tick();
  assert.ok(sim.fighters[1].invulnTicks > 0, 'invuln lasts ~0.8s while moving');
  // Attacking ends it early.
  sim.setInput(2, {}, ['attack']);
  for (let i = 0; i < 4; i += 1) sim.tick();
  assert.equal(sim.fighters[1].substitutionInvulnTicks, 0,
    'attack ends substitution invuln');
  assert.equal(sim.fighters[1].invulnTicks, 0, 'no leftover invuln after attack');
  console.log('✓ substitution: 48f invuln, movement ok, attack ends it');
}

function rematchVoteTest() {
  const manager = new BattleManager({ onSnapshot() {}, onEvent() {} });
  const room = {
    id: 'BOTRM', mapId: 'shinjuku-street', mode: '1v1',
    players: [
      { name: 'Le', characterId: 'gojo', side: 'school', connected: true },
      { name: '人机・宿傩', characterId: 'sukuna', side: 'curse', connected: true, isBot: true, botDifficulty: 'normal' },
    ],
  };
  manager.start(room);
  const battle = manager.battles.get(room.id);
  battle.sim.phase = 'end';
  assert.equal(manager.voteRematch(room, 1), true,
    'human vote + bot auto-vote restarts');
  manager.stop(room.id);
  console.log('✓ bots: rematch auto-confirm');
}

async function socketTest() {
  const PORT = 3219;
  const server = spawn(process.execPath, ['server/index.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('server boot timeout')), 15000);
      server.stdout.on('data', (d) => {
        if (String(d).includes('listening') || String(d).includes(String(PORT))) {
          clearTimeout(timer); resolve();
        }
      });
      server.stderr.on('data', (d) => process.stderr.write(d));
      setTimeout(resolve, 2500); // fallback: try connecting anyway
    });
    const socket = io(`http://127.0.0.1:${PORT}`, { transports: ['websocket'] });
    const request = (event, payload) => new Promise((resolve) => {
      socket.emit(event, payload, resolve);
    });
    await new Promise((resolve, reject) => {
      socket.on('connect', resolve);
      socket.on('connect_error', reject);
      setTimeout(() => reject(new Error('connect timeout')), 10000);
    });
    let res = await request('room:create', { playerName: 'Le', mode: '1v1' });
    assert.ok(res.ok, JSON.stringify(res));
    res = await request('player:select', { characterId: 'yuji' });
    assert.ok(res.ok);
    res = await request('room:add-bot', { difficulty: 'normal', characterId: 'sukuna' });
    assert.ok(res.ok, JSON.stringify(res));
    assert.equal(res.room.players[1].isBot, true);
    assert.equal(res.room.players[1].name, '人机・宿傩');
    const started = new Promise((resolve) => socket.on('battle:start', resolve));
    res = await request('player:ready', { ready: true });
    assert.ok(res.ok);
    const start = await Promise.race([
      started,
      new Promise((_, reject) => setTimeout(() => reject(new Error('battle:start timeout')), 10000)),
    ]);
    assert.equal(start.snapshot.fighters[1].isBot, true, 'snapshot marks bot');
    // Bot must move/act on its own over the wire.
    const botStartX = start.snapshot.fighters[1].x;
    const acted = await new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), 20000);
      socket.on('battle:state', (snap) => {
        const bot = snap.fighters[1];
        if (Math.abs(bot.x - botStartX) > 150 || snap.fighters[0].hp < snap.fighters[0].maxHp) {
          clearTimeout(timer); resolve(true);
        }
      });
    });
    assert.ok(acted, 'bot moves/attacks in live battle');
    socket.close();
    console.log('✓ bots: solo socket flow create -> add bot -> battle, bot acts');
  } finally {
    server.kill();
  }
}

(async () => {
  roomTests();
  brainTests();
  substitutionTests();
  rematchVoteTest();
  await socketTest();
  console.log('bots.test.js: all passed');
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
