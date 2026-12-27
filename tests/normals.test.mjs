/**
 * v2.30 normals tests:
 *  - all 15 fighters own a distinct 4-hit normal module (+air/dash),
 *    no two characters share a strike keyframe set or FX language;
 *  - strike keyframes put the striking limb at the real hitbox front
 *    (判定 unchanged in shared/combat.mjs);
 *  - Nobara cooldowns are v2.28 base x1.2 (not x1.4);
 *  - every character's 4-hit ground chain connects unbroken and the
 *    Black Flash window opens on the 3rd normal hit.
 */
import assert from 'node:assert';
import { readFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { attackFor, COMBATANTS } from '../shared/combat.mjs';
import { NOBARA_SKILLS } from '../shared/skills/nobara.mjs';

const require = createRequire(import.meta.url);
const BattleSimulation = require('../server/battle/BattleSimulation');

// NormalMoves.js is a browser ES module under a CommonJS package;
// load it via a .mjs copy so Node parses it as ESM.
const tmp = join(tmpdir(), 'shinjuku-NormalMoves.mjs');
copyFileSync(new URL('../client/js/game/battle/NormalMoves.js', import.meta.url), tmp);
const { NORMAL_MOVES, normalPose, drawNormalFx } = await import(pathToFileURL(tmp));

const IDS = Object.keys(COMBATANTS);
assert.equal(IDS.length, 15, 'roster is 15');
const fxSeen = new Set();
const strikeSeen = new Set();
for (const id of IDS) {
  const set = NORMAL_MOVES[id];
  assert.ok(set, `${id} has a normal module`);
  assert.ok(!fxSeen.has(set.fx), `${id} FX language ${set.fx} is unique`);
  fxSeen.add(set.fx);
  for (const moveId of ['ground1', 'ground2', 'ground3', 'ground4',
    'air1', 'air2', 'dashAttack']) {
    const move = set.moves[moveId];
    assert.ok(move, `${id} ${moveId} exists`);
    assert.ok(move.name, `${id} ${moveId} named`);
    for (const key of ['wind', 'strike', 'rec']) {
      for (const limb of ['frontHand', 'backHand', 'frontFoot', 'backFoot']) {
        assert.ok(Array.isArray(move[key][limb])
          && move[key][limb].every(Number.isFinite),
        `${id} ${moveId} ${key} ${limb} finite`);
      }
    }
    // Strike extension: the furthest limb reaches well past windup.
    const ext = (p) => Math.max(p.frontHand[0], p.backHand[0],
      p.frontFoot[0], p.frontElbow?.[0] ?? -999);
    assert.ok(ext(move.strike) > ext(move.wind) + 18,
      `${id} ${moveId} strike extends (${ext(move.wind)} -> ${ext(move.strike)})`);
    // Strike point vs判定: lean + limb (+weapon length for armed
    // fighters) lands near the hitbox front, never far short.
    const atk = attackFor(id, moveId);
    const reach = atk.hitbox.x + atk.hitbox.w / 2;
    const weaponLen = { yuta: 82, kashimo: 70, nanami: 86, maki: 84,
      nobara: 52, higuruma: 50, toji: 84, sukuna: 100, kenjaku: 70, megumi: 60, mahito: 60 }[id] || 0;
    const strikePoint = move.lean[1] + ext(move.strike) + weaponLen * 0.55;
    assert.ok(strikePoint > reach - 72,
      `${id} ${moveId} strike point ${Math.round(strikePoint)} vs reach ${reach}`);
    assert.ok(strikePoint < reach + 78,
      `${id} ${moveId} strike point ${Math.round(strikePoint)} not overshooting reach ${reach}`);
  }
  // No shared strike choreography between characters.
  const sig = ['ground1', 'ground2', 'ground3', 'ground4']
    .map((m) => JSON.stringify(set.moves[m].strike)).join('|');
  assert.ok(!strikeSeen.has(sig), `${id} strike keyframes unique`);
  strikeSeen.add(sig);
  // Pose interpolation runs and FX draws against a stub graphics.
  const atk = attackFor(id, 'ground1');
  const fighter = { characterId: id, state: 'attack', attackId: 'ground1',
    stateTick: atk.startup + 1, facing: 1, grounded: true, slot: 0,
    buffs: { statuses: [] } };
  const pose = normalPose(fighter, atk);
  assert.ok(pose && Number.isFinite(pose.frontHand[0]), `${id} pose interpolates`);
  const calls = [];
  const g = new Proxy({}, { get: (_t, k) => (...a) => calls.push([k, ...a]) });
  assert.equal(drawNormalFx(g, fighter, 400, 620, 1, 1.5, 0.4, atk), true,
    `${id} normal FX draws`);
  assert.ok(calls.length > 4, `${id} FX emitted draw calls`);
}

// Nobara cooldowns: v2.28 base (170/270/390/760/1080) x1.2.
assert.deepEqual(
  ['skill1', 'skill2', 'special', 'ultimate', 'domain']
    .map((k) => NOBARA_SKILLS[k].cooldownTicks),
  [204, 324, 468, 912, 1296], 'nobara CDs are base x1.2');

// Every character: 4-hit chain unbroken + Black Flash window on hit 3.
for (const id of IDS) {
  const sim = new BattleSimulation([
    { name: 'A', characterId: id }, { name: 'B', characterId: 'gojo' },
  ], { intro: false });
  for (let i = 0; i < 150; i += 1) sim.tick();
  sim.fighters[0].x = 900; sim.fighters[1].x = 975;
  sim.fighters[1].hp = 99999; sim.fighters[1].maxHp = 99999;
  let maxCombo = 0; let windowOnThird = false; let launched = false;
  for (let k = 0; k < 8; k += 1) {
    sim.setInput(1, {}, ['attack']);
    for (let i = 0; i < 9; i += 1) {
      sim.tick();
      maxCombo = Math.max(maxCombo, sim.fighters[0].combo.count);
      if (sim.fighters[0].combo.count >= 3
        && sim.fighters[0].blackFlash.window) windowOnThird = true;
      if (sim.fighters[1].fsm.state === 'launched') launched = true;
    }
  }
  assert.ok(maxCombo >= 4, `${id} 4-hit chain connects (combo ${maxCombo})`);
  assert.ok(launched, `${id} 4th hit launches`);
  assert.ok(windowOnThird, `${id} black flash window opens on 3rd hit`);
}

console.log('normals tests passed: 15 distinct modules, strike points '
  + 'aligned, nobara CD x1.2, chains + black flash for all 15');
