'use strict';

/**
 * End-to-end smoke test: boots the real server on a scratch port and
 * drives two Socket.IO clients through the full Phase 1 flow —
 * create room, join by code, reject a third player, pick characters
 * (including the duplicate-pick rejection), ready up, reach ready-check.
 *
 * Run: npm test
 */

const { spawn } = require('node:child_process');
const path = require('node:path');
const assert = require('node:assert');
const { io } = require('socket.io-client');

const PORT = 3210;
const URL = `http://localhost:${PORT}`;

function request(socket, event, payload) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout: ${event}`)), 5000);
    socket.emit(event, payload, (ack) => {
      clearTimeout(timer);
      resolve(ack);
    });
  });
}

function connect() {
  return new Promise((resolve, reject) => {
    const socket = io(URL, { transports: ['websocket'] });
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', reject);
  });
}

async function waitForServer() {
  for (let i = 0; i < 50; i += 1) {
    try {
      const res = await fetch(`${URL}/health`);
      if (res.ok) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('server did not start');
}

async function main() {
  const server = spawn('node', ['server/index.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(PORT) },
    stdio: 'pipe',
  });
  try {
    await waitForServer();

    const home = await (await fetch(URL)).text();
    assert.match(home, /新宿决战/, 'home page should render');
    // Quickfix: /health reports the real package version, controls
    // text says T passive + Space Black Flash (not the old T awakening).
    const health = await (await fetch(`${URL}/health`)).json();
    const pkg = require('../package.json');
    assert.equal(health.version, pkg.version, '/health version matches package.json');
    // v2.19: controls bar is rendered dynamically from key bindings,
    // so the page ships the containers + settings entry points.
    assert.match(home, /id="battle-controls"/, 'dynamic controls bar container');
    assert.match(home, /id="settings-overlay"/, 'settings panel overlay');
    assert.match(home, /id="btn-settings-home"/, 'home settings entry');
    assert.match(home, /id="battle-hint"/, 'battle hint overlay');
    assert.doesNotMatch(home, /T<\/b> 觉醒/, 'controls: no stale T awakening');
    const keybindsJs = await (await fetch(`${URL}/js/settings/keybinds.js`)).text();
    assert.match(keybindsJs, /黑闪时机/, 'keybinds module served with Black Flash action');
    console.log(`✓ home page served, /health version ${health.version}, controls text current`);

    const a = await connect();
    const b = await connect();
    const c = await connect();

    const created = await request(a, 'room:create', { playerName: '宿傩玩家' });
    assert.equal(created.ok, true);
    assert.match(created.room.id, /^[A-Z2-9]{6}$/);
    assert.equal(created.room.players.length, 1);
    assert.equal(created.room.players[0].isHost, true);
    assert.equal(created.room.players[0].isYou, true);
    const roomId = created.room.id;
    console.log(`✓ room created: ${roomId}`);

    const badJoin = await request(c, 'room:join', { roomId: 'ZZZZZZ', playerName: '路人' });
    assert.equal(badJoin.ok, false, 'joining a missing room must fail');
    console.log('✓ missing room rejected');

    // B should observe A's view updating via room:state push.
    const aSeesJoin = new Promise((resolve) => {
      a.on('room:state', (room) => {
        if (room.players.length === 2) resolve(room);
      });
    });
    const joined = await request(b, 'room:join', { roomId, playerName: '五条玩家' });
    assert.equal(joined.ok, true);
    assert.equal(joined.room.players.length, 2);
    assert.equal(joined.room.players[1].isYou, true);
    const aView = await aSeesJoin;
    assert.equal(aView.players[1].connected, true);
    console.log('✓ second player joined, both sides see 2 connected players');

    const thirdJoin = await request(c, 'room:join', { roomId, playerName: '路人' });
    assert.equal(thirdJoin.ok, false, 'third player must be rejected');
    console.log('✓ full room rejected third player');

    const earlyReady = await request(a, 'player:ready', { ready: true });
    assert.equal(earlyReady.ok, false, 'ready before selecting must fail');
    console.log('✓ ready-before-select rejected');

    assert.equal((await request(a, 'player:select', { characterId: 'sukuna' })).ok, true);
    const duplicate = await request(b, 'player:select', { characterId: 'sukuna' });
    assert.equal(duplicate.ok, false, 'duplicate character must be rejected');
    assert.equal((await request(b, 'player:select', { characterId: 'gojo' })).ok, true);
    console.log('✓ Sukuna vs Gojo selected, duplicate pick rejected');

    await request(a, 'player:ready', { ready: true });
    const bothReady = await request(b, 'player:ready', { ready: true });
    assert.equal(bothReady.room.phase, 'ready-check');
    console.log('✓ both ready -> phase ready-check');

    // Host leaves: B is promoted and un-readied.
    const bSeesLeave = new Promise((resolve) => {
      b.on('room:state', (room) => {
        if (room.players.length === 1) resolve(room);
      });
    });
    await request(a, 'room:leave', {});
    const bView = await bSeesLeave;
    assert.equal(bView.players[0].isHost, true);
    assert.equal(bView.players[0].ready, false);
    assert.equal(bView.phase, 'lobby');
    console.log('✓ host leave promotes remaining player and resets ready');

    a.close(); b.close(); c.close();
    console.log('\nAll smoke tests passed.');
  } finally {
    server.kill();
  }
}

main().catch((error) => {
  console.error('SMOKE TEST FAILED:', error);
  process.exit(1);
});
