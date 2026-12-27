'use strict';

/**
 * v2.32.4 antifreeze tests — screen-freeze / soft-lock scenarios:
 *  1. Relay self-kill (prop explosion / own DoT) must not credit
 *     the dead attacker as winner (root cause found by fuzzing:
 *     living opponent was swapped out, corpse stayed on field).
 *  2. Dead-active watchdog recovery.
 *  3. Cinematic phase watchdog (stuck / unknown / null intro).
 *  4. Hitstop/slow-mo clamps, NaN sanitize.
 *  5. BattleManager tick exception isolation + fatal close.
 *  6. Chaos relay fuzz: no dead fighter stays active in fight.
 *  7. Client guards present (update wrapper, stale watchdog).
 */

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const BattleSimulation = require('../server/battle/BattleSimulation');
const BattleManager = require('../server/battle/BattleManager');

function relaySim() {
  const sim = new BattleSimulation([
    { name: 'A1', characterId: 'yuji', side: 'school' },
    { name: 'A2', characterId: 'yuta', side: 'school' },
    { name: 'A3', characterId: 'nanami', side: 'school' },
    { name: 'B1', characterId: 'gojo', side: 'curse' },
    { name: 'B2', characterId: 'sukuna', side: 'curse' },
    { name: 'B3', characterId: 'mahito', side: 'curse' },
  ], { intro: false, mode: 'relay3', mapId: 'shinjuku-street' });
  sim.deathRoll = () => 0.99;
  for (let i = 0; i < 200 && sim.phase !== 'fight'; i += 1) sim.tick();
  assert.equal(sim.phase, 'fight');
  return sim;
}
function step(sim, n) { for (let i = 0; i < n; i += 1) sim.tick(); }

// 1) Self-kill credit: curse active bleeds out from own DoT source.
{
  const sim = relaySim();
  const school = sim.fighters[0];
  const curse = sim.fighters[3];
  school.hp = 2000;
  curse.hp = 5;
  curse.bleedTicks = 31; // next tick: 7 dmg, lethal
  curse.bleedFrom = curse.slot; // self-inflicted (prop explosion shape)
  step(sim, 3);
  assert.equal(sim.phase, 'team-swap', `self-kill enters swap, got ${sim.phase}`);
  assert.deepEqual(sim.teamSwap.fallen.map((f) => f.slot), [curse.slot],
    'fallen is the dead self-killer, not the living opponent');
  assert.equal(sim.teamSwap.winnerSlot, school.slot, 'living opponent is winner');
  step(sim, 400); // swap + entrance + countdown
  assert.ok(sim.fighters.every((f) => f.active === false || f.hp > 0),
    'no corpse left active after swap');
  assert.equal(school.active !== false, true, 'winner stays on field');
  console.log('✓ antifreeze: relay self-kill credits living opponent, corpse swaps out');
}

// 2) Dead-active watchdog: missed death registration recovers.
{
  const sim = relaySim();
  const curse = sim.fighters[3];
  curse.hp = 0;
  curse.fsm.state = 'idle';
  curse.downAnnounced = true;
  step(sim, 40);
  assert.notEqual(sim.phase, 'fight', 'watchdog settles dead-active');
  assert.ok(sim.teamSwap?.fallen.some((f) => f.slot === curse.slot),
    'dead fighter registered as fallen');
  console.log('✓ antifreeze: dead-active watchdog forces settlement');
}

// 3) Phase watchdog: stuck entrance / unknown phase / null intro.
{
  const sim = relaySim();
  sim.phase = 'entrance'; sim.entrance = null; sim.phaseTick = 400;
  sim.tick();
  assert.equal(sim.phase, 'fight', 'stuck entrance force-advances');

  sim.phase = 'bogus-phase'; sim.phaseTick = 0;
  sim.tick();
  assert.equal(sim.phase, 'fight', 'unknown phase force-advances');

  sim.phase = 'intro'; sim.intro = null; sim.phaseTick = 0;
  sim.tick();
  assert.equal(sim.phase, 'fight', 'intro without cinematic force-advances');
  console.log('✓ antifreeze: phase watchdog recovers stuck/unknown/null phases');
}

// 4) Freeze clamps + NaN sanitize.
{
  const sim = relaySim();
  sim.hitstopTicks = 99999;
  sim.slowmoTicks = 99999;
  sim.presentationQueue = Array.from({ length: 500 }, (_, i) => (
    { atTick: sim.tickCount + 99999, hitstop: 8, slowmo: 30, stage: i }));
  sim.fighters[0].x = NaN;
  sim.fighters[0].hp = NaN;
  sim.fighters[3].vx = Infinity;
  sim.tick();
  assert.ok(sim.hitstopTicks <= 24, `hitstop clamped, got ${sim.hitstopTicks}`);
  assert.ok(sim.slowmoTicks <= 90, `slowmo clamped, got ${sim.slowmoTicks}`);
  assert.equal(sim.presentationQueue.length, 0, 'far-future beats dropped');
  assert.ok(Number.isFinite(sim.fighters[0].x), 'NaN x sanitized');
  assert.ok(Number.isFinite(sim.fighters[0].hp), 'NaN hp sanitized');
  assert.ok(Number.isFinite(sim.fighters[3].vx), 'Infinity vx sanitized');
  const snap = JSON.stringify(sim.snapshot());
  assert.ok(!snap.includes('null,\"y\"'), 'snapshot has no NaN-null positions');
  console.log('✓ antifreeze: hitstop/slow-mo clamped, NaN sanitized');
}

// 6) Chaos relay fuzz: dead fighter never stays active in fight.
{
  const chars = ['gojo', 'sukuna', 'yuji', 'yuta', 'kashimo', 'mahito',
    'jogo', 'kenjaku', 'toji', 'nanami', 'maki', 'megumi', 'nobara',
    'yuki', 'higuruma'];
  const actions = ['attack', 'dash', 'jump', 'shunpo', 'substitution',
    'platformDrop', 'skillU', 'skillI', 'skillL', 'skillH', 'skillG',
    'skillR', 'blackflash'];
  let seed = 987654321;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let m = 0; m < 8; m += 1) {
    const pick = () => chars[Math.floor(rand() * chars.length)];
    const players = [0, 1, 2, 3, 4, 5].map((i) => ({
      name: `P${i}`, characterId: pick(), side: i < 3 ? 'school' : 'curse',
    }));
    const sim = new BattleSimulation(players,
      { intro: false, mode: 'relay3', mapId: 'shinjuku-street' });
    const deadSince = new Map();
    for (let t = 0; t < 60 * 200 && sim.phase !== 'end'; t += 1) {
      players.forEach((p, i) => {
        sim.setInput(i + 1,
          { left: rand() < .3, right: rand() < .3, up: rand() < .1, down: rand() < .2 },
          actions.filter(() => rand() < .06));
      });
      sim.tick();
      for (const f of sim.fighters) {
        assert.ok([f.x, f.y, f.hp].every(Number.isFinite), 'no NaN in fuzz');
        if (f.active !== false && f.hp <= 0 && sim.phase === 'fight') {
          if (!deadSince.has(f.slot)) deadSince.set(f.slot, t);
          assert.ok(t - deadSince.get(f.slot) <= 120,
            `dead slot ${f.slot} stuck active in match ${m}`);
        } else deadSince.delete(f.slot);
      }
    }
  }
  console.log('✓ antifreeze: chaos relay fuzz, no stuck corpse (8 matches)');
}

// 7) Client guards present.
{
  const scene = fs.readFileSync(path.join(__dirname,
    '../client/js/game/battle/BattleScene.js'), 'utf8');
  assert.ok(scene.includes('#updateFrame'), 'BattleScene update wrapped');
  assert.ok(scene.includes('performance.now() + 260'), 'freezeUntil clamped');
  const sync = fs.readFileSync(path.join(__dirname,
    '../client/js/game/battle/NetworkSync.js'), 'utf8');
  assert.ok(sync.includes('onStale'), 'snapshot stale watchdog present');
  assert.ok(sync.includes('callback error (recovered)'),
    'callback isolation present');
  console.log('✓ antifreeze: client update/stale/callback guards present');
}

// 5) BattleManager isolation (async, last).
(async () => {
  let snapshots = 0;
  let fatal = 0;
  const manager = new BattleManager({
    onSnapshot: () => { snapshots += 1; },
    onEvent: () => {},
    onFatal: () => { fatal += 1; },
  });
  const room = {
    id: 'antifreeze-room', mapId: 'shinjuku-street', mode: '1v1',
    players: [
      { name: 'A', characterId: 'gojo', connected: true },
      { name: 'B', characterId: 'sukuna', connected: true, isBot: true },
    ],
  };
  manager.start(room);
  const battle = manager.battles.get(room.id);
  const realTick = battle.sim.tick.bind(battle.sim);
  let throwsLeft = 3;
  battle.sim.tick = () => {
    if (throwsLeft > 0) { throwsLeft -= 1; throw new Error('boom'); }
    return realTick();
  };
  await new Promise((r) => setTimeout(r, 250));
  assert.ok(snapshots > 3, `snapshots resume after tick errors, got ${snapshots}`);
  assert.equal(fatal, 0, 'transient errors do not close battle');

  battle.sim.tick = () => { throw new Error('always boom'); };
  await new Promise((r) => setTimeout(r, 900));
  assert.equal(fatal, 1, 'unrecoverable battle closes via onFatal');
  assert.equal(manager.isActive(room.id), false, 'battle timer stopped');
  console.log('✓ antifreeze: BattleManager isolates tick errors, fatal closes to lobby');
  console.log('antifreeze tests passed');
})().catch((err) => { console.error(err); process.exit(1); });
