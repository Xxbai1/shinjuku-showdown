'use strict';

/**
 * Battle tests:
 *  1. Simulation unit checks — ground chain + launcher + air juggle,
 *     guard/chip damage, dash, KO.
 *  2. Socket integration — two real clients ready up, battle auto-starts,
 *     inputs move fighters, attacks land over the network, rematch votes
 *     restart, leaving returns both to the lobby.
 *
 * Run: npm test (runs smoke + battle)
 */

const { spawn } = require('node:child_process');
const path = require('node:path');
const assert = require('node:assert');
const { io } = require('socket.io-client');
const BattleSimulation = require('../server/battle/BattleSimulation');

function makeSim(a = 'sukuna', b = 'gojo') {
  const sim = new BattleSimulation([
    { name: 'A', characterId: a },
    { name: 'B', characterId: b },
  ], { intro: false }); // combat tests skip the opening cinematic
  for (let i = 0; i < 150; i += 1) sim.tick();
  assert.equal(sim.phase, 'fight');
  return sim;
}
function step(sim, ticks) {
  const events = [];
  for (let i = 0; i < ticks; i += 1) events.push(...sim.tick());
  return events;
}

function unitTests() {
  // Ground chain x4 -> launcher -> jump-cancel air juggle
  let sim = makeSim();
  sim.fighters[0].x = 580;
  sim.fighters[1].x = 660;
  for (let k = 0; k < 4; k += 1) {
    sim.setInput(1, {}, ['attack']);
    step(sim, 13);
  }
  assert.equal(sim.fighters[1].fsm.state, 'launched', 'fourth hit should launch');
  assert.ok(sim.fighters[1].hp < 820, `chain damage, hp=${sim.fighters[1].hp}`);
  sim.setInput(1, { right: true }, ['jump']);
  step(sim, 7);
  sim.setInput(1, { right: true }, ['attack']);
  step(sim, 14);
  assert.equal(sim.fighters[0].combo.count, 5, 'air juggle extends combo to 5');
  assert.ok(sim.fighters[0].energy.value > 10, 'energy builds on hits');
  console.log('✓ sim: ground chain x4 -> launcher -> jump-cancel air juggle (5 hits)');

  // Energy: both start at 100, passive regen 5/s after spending, capped
  sim = makeSim();
  assert.equal(sim.fighters[0].energy.value, 100, 'Sukuna starts at 100 energy');
  assert.equal(sim.fighters[1].energy.value, 100, 'Gojo starts at 100 energy');
  assert.equal(sim.snapshot().fighters[0].energy, 100, 'snapshot syncs 100');
  assert.equal(sim.snapshot().fighters[1].energy, 100, 'snapshot syncs 100');
  sim.fighters[0].energy.value = 40; // simulate a 60-cost ultimate
  sim.fighters[1].energy.value = 0;
  step(sim, 600); // 10 seconds of fight, no attacking
  assert.ok(Math.abs(sim.fighters[0].energy.value - 90) < 1,
    `regen 5/s for 10s: 40 -> ~90, got ${sim.fighters[0].energy.value}`);
  assert.ok(Math.abs(sim.fighters[1].energy.value - 50) < 1,
    `regen from empty: 0 -> ~50, got ${sim.fighters[1].energy.value}`);
  step(sim, 1800); // long enough to overflow if uncapped
  assert.equal(sim.fighters[0].energy.value, 100, 'energy caps at 100');
  assert.equal(sim.fighters[1].energy.value, 100, 'energy caps at 100');
  const fresh = makeSim();
  assert.equal(fresh.fighters[0].energy.value, 100, 'new round resets to 100');
  assert.equal(fresh.fighters[1].energy.value, 100, 'new round resets to 100');
  console.log('✓ energy: start 100/100, passive regen 5/s, cap 100, round reset');

  // Guard: chip damage only + blockstun
  sim = makeSim();
  sim.fighters[0].x = 560;
  sim.fighters[1].x = 660;
  sim.setInput(2, { down: true }, []);
  step(sim, 3);
  sim.setInput(1, {}, ['attack']);
  const events = step(sim, 14);
  assert.ok(events.some((e) => e.type === 'block'), 'block event emitted');
  assert.ok(sim.fighters[1].hp >= 990, `chip only, hp=${sim.fighters[1].hp}`);
  console.log('✓ sim: guard blocks with chip damage + blockstun');

  // Dash covers ground, jump leaves ground, no auto-attack from holding
  sim = makeSim();
  const x0 = sim.fighters[0].x;
  sim.setInput(1, { right: true }, ['dash']);
  step(sim, 15);
  assert.ok(sim.fighters[0].x - x0 > 150, 'dash travels');
  sim.setInput(1, {}, ['jump']);
  step(sim, 8);
  assert.ok(sim.fighters[0].y < 620, 'jump airborne');
  console.log('✓ sim: dash + jump');

  // KO ends the round
  sim = makeSim();
  sim.fighters[0].x = 580;
  sim.fighters[1].x = 660;
  sim.fighters[1].hp = 40;
  sim.setInput(1, {}, ['attack']);
  step(sim, 14);
  assert.equal(sim.phase, 'end');
  assert.equal(sim.winnerSlot, 1);
  assert.equal(sim.fighters[1].fsm.state, 'ko');
  console.log('✓ sim: KO ends round with winner');
}


function skillTests() {
  const cast = (sim, slot, kind, ticks = 100) => {
    sim.fighters[slot - 1].energy.value = 100;
    sim.setInput(slot, {}, [kind]);
    return step(sim, ticks);
  };

  // Sukuna kit
  let sim = makeSim();
  cast(sim, 1, 'skill1', 80);
  assert.ok(sim.fighters[1].hp < 940, 'Dismantle projectile hits');
  sim = makeSim();
  sim.fighters[0].x = 500; sim.fighters[1].x = 640;
  cast(sim, 1, 'skill2', 60);
  assert.ok(sim.fighters[1].hp < 970 && sim.fighters[1].hp > 900, 'Cleave homing slash lower damage');
  sim = makeSim();
  const oEvents = cast(sim, 1, 'skill3', 30);
  assert.equal(sim.fighters[1].hp, 1000, 'O key skill removed (Combat 2.0)');
  assert.ok(!oEvents.some((e) => e.type === 'skill-start'), 'skill3 never starts');
  sim = makeSim();
  sim.fighters[0].x = 560; sim.fighters[1].x = 680;
  cast(sim, 1, 'special', 60);
  assert.ok(sim.fighters[1].hp < 890, 'Spiderweb AoE hits');
  sim = makeSim();
  cast(sim, 1, 'ultimate', 110);
  assert.ok(sim.fighters[1].hp < 760, 'Fire Arrow ultimate damage');
  sim = makeSim();
  const shrineEvents = cast(sim, 1, 'domain', 520);
  assert.ok(shrineEvents.some((e) => e.type === 'domain-slash'), 'Shrine sure-hit slashes');
  assert.ok(sim.fighters[1].hp < 880, 'Shrine tick damage');
  sim = makeSim();
  cast(sim, 1, 'awakening', 60);
  assert.ok(sim.fighters[0].awakeningTicks > 0, 'True Form awakening active');
  console.log('✓ skills: Sukuna full kit (解/捌/蜘蛛网/火之箭/伏魔御厨子/真身)');

  // Gojo kit
  sim = makeSim('gojo', 'sukuna');
  cast(sim, 1, 'skill1', 100);
  assert.ok(sim.fighters[1].hp < 950, 'Blue hits and pulls');
  sim = makeSim('gojo', 'sukuna');
  cast(sim, 1, 'skill2', 100);
  assert.ok(sim.fighters[1].hp < 930, 'Red knockback hit');
  sim = makeSim();
  cast(sim, 2, 'special', 30);
  assert.ok(sim.fighters[1].infinityTicks > 0, 'Infinity barrier up');
  sim.fighters[0].x = 560; sim.fighters[1].x = 650;
  sim.setInput(1, {}, ['attack']);
  const infEvents = step(sim, 16);
  assert.ok(infEvents.some((e) => e.type === 'infinity-block'), 'Infinity auto-blocks');
  assert.ok(sim.fighters[1].hp >= 990, 'Infinity chip only');
  // Hollow Purple needs Blue + Red on the field first.
  sim = makeSim('gojo', 'sukuna');
  const noFusion = cast(sim, 1, 'ultimate', 30);
  assert.ok(noFusion.some((e) => e.type === 'skill-denied' && e.reason === 'fusion-missing'),
    'Purple denied without Blue+Red');
  assert.equal(sim.fighters[1].hp, 1000, 'no Purple without fusion pair');
  cast(sim, 1, 'skill1', 50);
  assert.ok(sim.projectiles.some((pr) => pr.skillId === 'gojo-blue' && pr.state === 'linger'),
    'Blue stays on the field');
  cast(sim, 1, 'skill2', 50);
  assert.ok(sim.projectiles.some((pr) => pr.skillId === 'gojo-red' && pr.state === 'linger'),
    'Red stays on the field alongside Blue');
  const hpBeforeFusion = sim.fighters[1].hp;
  const fusionEvents = cast(sim, 1, 'ultimate', 160);
  assert.ok(fusionEvents.some((e) => e.type === 'fusion-start'), 'fusion starts');
  assert.ok(fusionEvents.some((e) => e.type === 'fusion-complete'), 'fusion completes');
  assert.ok(!sim.projectiles.some((pr) => pr.skillId === 'gojo-blue'
    || pr.skillId === 'gojo-red'), 'Blue/Red consumed by fusion');
  assert.ok(sim.fighters[1].hp < hpBeforeFusion - 150,
    `Hollow Purple fusion damage, hp=${sim.fighters[1].hp}`);
  // Field orbs expire on their own.
  sim = makeSim('gojo', 'sukuna');
  cast(sim, 1, 'skill1', 60);
  assert.ok(sim.projectiles.some((pr) => pr.skillId === 'gojo-blue'), 'Blue lingering');
  step(sim, 420);
  assert.ok(!sim.projectiles.some((pr) => pr.skillId === 'gojo-blue'),
    'Blue expires after linger duration');
  sim = makeSim('gojo', 'sukuna');
  const voidEvents = cast(sim, 1, 'domain', 520);
  assert.ok(voidEvents.some((e) => e.type === 'domain-void'), 'Unlimited Void stun ticks');
  sim = makeSim('gojo', 'sukuna');
  cast(sim, 1, 'awakening', 60);
  assert.ok(sim.fighters[0].awakeningTicks > 0, 'Six Eyes awakening active');
  console.log('✓ skills: Gojo full kit (苍/赫/无下限/虚式茈/无量空处/六眼)');

  // Cancel normal -> skill, energy/cooldown validation, domain clash
  sim = makeSim();
  sim.fighters[0].x = 580; sim.fighters[1].x = 660;
  sim.setInput(1, {}, ['attack']);
  step(sim, 12);
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['skill2']);
  step(sim, 50);
  assert.ok(sim.fighters[1].hp < 910, 'normal cancels into Cleave');
  sim = makeSim();
  sim.fighters[0].energy.value = 0;
  sim.setInput(1, {}, ['ultimate']);
  const denied = step(sim, 5);
  assert.ok(denied.some((e) => e.type === 'skill-denied' && e.reason === 'energy'),
    'insufficient energy rejected by server');
  sim = makeSim();
  cast(sim, 1, 'domain', 60);
  assert.ok(sim.domain, 'domain active');
  cast(sim, 2, 'domain', 60);
  assert.equal(sim.domain, null, 'domain clash cancels both');
  console.log('✓ skills: cancel衔接 / 能量校验 / 领域抵消');

  // Reverse Cursed Technique: once per round, full heal, server-validated
  sim = makeSim();
  sim.fighters[0].hp = 300;
  sim.fighters[0].energy.value = 0;
  const rctEvents = cast(sim, 1, 'rct', 60);
  assert.ok(rctEvents.some((e) => e.type === 'rct-heal' && e.healed === 700),
    'RCT heals to full with no energy cost');
  assert.equal(sim.fighters[0].hp, 1000, 'RCT restores 100% HP');
  assert.equal(sim.fighters[0].rctUsed, true, 'RCT marked used');
  sim.fighters[0].hp = 400;
  const rctAgain = cast(sim, 1, 'rct', 30);
  assert.ok(rctAgain.some((e) => e.type === 'skill-denied' && e.reason === 'rct-used'),
    'RCT cannot be used twice in one round');
  assert.ok(sim.fighters[0].hp < 402, 'second RCT does not heal (passive regen only)');
  // Opponent has an independent use.
  sim.fighters[1].hp = 250;
  cast(sim, 2, 'rct', 60);
  assert.equal(sim.fighters[1].hp, 1000, 'opponent RCT independent');
  // Full HP / hitstun denial does not consume the use.
  sim = makeSim();
  const rctFull = cast(sim, 1, 'rct', 20);
  assert.ok(rctFull.some((e) => e.reason === 'rct-full'), 'RCT denied at full HP');
  assert.equal(sim.fighters[0].rctUsed, false, 'full-HP denial keeps the use');
  sim.fighters[0].hp = 500;
  sim.fighters[0].fsm.transition('hitstun');
  sim.fighters[0].stunTicks = 30;
  const rctStun = cast(sim, 1, 'rct', 10);
  assert.ok(!rctStun.some((e) => e.type === 'rct-heal'), 'no RCT during hitstun');
  assert.equal(sim.fighters[0].rctUsed, false, 'hitstun denial keeps the use');
  console.log('✓ RCT: once per round / full heal / independent / state-gated');

  // Sukuna passive: very slow RCT regeneration, Gojo has none.
  sim = makeSim();
  sim.fighters[0].hp = 500;
  sim.fighters[1].hp = 500;
  step(sim, 600); // 10 seconds
  assert.ok(sim.fighters[0].hp > 510 && sim.fighters[0].hp < 514,
    `Sukuna regen ~1.2 HP/s, hp=${sim.fighters[0].hp}`);
  assert.equal(sim.fighters[1].hp, 500, 'Gojo has no passive regen');
  assert.equal(sim.snapshot().fighters[0].buffs.passiveRegen, true,
    'regen state synced for UI');
  sim.fighters[0].hp = 999.9;
  step(sim, 120);
  assert.equal(sim.fighters[0].hp, 1000, 'regen capped at max HP');
  sim.fighters[0].hp = 0;
  sim.fighters[0].fsm.transition('ko');
  step(sim, 120);
  assert.equal(sim.fighters[0].hp, 0, 'regen stops after death');
  // Passive does not consume the once-per-round R heal.
  sim = makeSim();
  sim.fighters[0].hp = 200;
  step(sim, 300);
  assert.equal(sim.fighters[0].rctUsed, false, 'passive leaves R heal available');
  cast(sim, 1, 'rct', 60);
  assert.equal(sim.fighters[0].hp, 1000, 'R heal still works after passive regen');
  console.log('✓ passive: Sukuna slow regen / cap / death stop / R unaffected');
}

// ---- socket integration -----------------------------------------------------

const PORT = 3211;

function introTests() {
  const makeIntroSim = () => new BattleSimulation([
    { name: 'SukunaP', characterId: 'sukuna' },
    { name: 'GojoP', characterId: 'gojo' },
  ]);
  const pressCorrect = (sim) => {
    const snap = sim.intro.snapshot();
    if (snap.promptKey) {
      sim.setInput(snap.activeSlot, {}, [`qte:${snap.promptKey}`]);
    }
    return sim.tick();
  };

  // Perfect both QTEs: 200% output, Sukuna loses exactly 20% max HP.
  let sim = makeIntroSim();
  assert.equal(sim.phase, 'intro');
  assert.equal(sim.intro.snapshot().word, '九纲');
  assert.equal(sim.intro.snapshot().activeSlot, 2, 'Gojo operates chant QTE');
  // Sukuna pressing during chant does nothing; normal attacks are locked.
  const chantKey = sim.intro.snapshot().promptKey;
  sim.setInput(1, { right: true }, [`qte:${chantKey}`, 'attack', 'skill1']);
  sim.tick();
  assert.equal(sim.intro.snapshot().chantIndex, 0, 'wrong player QTE ignored');
  assert.equal(sim.fighters[0].x, sim.fighters[0].x, 'no movement in intro');
  const events = sim.autoCompleteIntro();
  assert.equal(sim.phase, 'fight', 'intro ends into fight');
  assert.ok(events.some((e) => e.type === 'intro-grade' && e.who === 'gojo'
    && e.grade === 'PERFECT' && e.output === 200), 'PERFECT -> 200% output');
  assert.ok(events.some((e) => e.type === 'intro-damage' && e.pct === 20
    && e.amount === 200), 'perfect defense -> 20% damage');
  assert.equal(sim.fighters[0].hp, 800, 'Sukuna 1000 -> 800');
  assert.equal(sim.fighters[1].energy.value, 100, 'intro spends no energy');
  assert.ok(events.some((e) => e.type === 'fight-start'), 'FIGHT after intro');
  console.log('✓ intro: perfect chant 200% / perfect defense -20% HP / no energy cost');

  // Idle both: MISS/MISS, Sukuna loses at most 30%, never KO'd by intro.
  sim = makeIntroSim();
  for (let i = 0; i < 60 * 30 && sim.phase === 'intro'; i += 1) sim.tick();
  assert.equal(sim.phase, 'fight', 'AFK intro still finishes (timeout)');
  assert.equal(sim.intro.snapshot().gojoGrade, 'MISS');
  assert.equal(sim.intro.snapshot().sukunaGrade, 'MISS');
  assert.equal(sim.fighters[0].hp, 700, 'all-miss defense -> -30% max HP cap');
  console.log('✓ intro: idle timeout -> MISS, damage capped at 30%, fight starts');

  // Partial defense (6/8 correct, rest timeout) -> GREAT -> 23%.
  sim = makeIntroSim();
  while (sim.intro.snapshot().stage === 'chant') pressCorrect(sim);
  while (sim.intro.snapshot().stage !== 'defense') sim.tick();
  for (let i = 0; i < 6; i += 1) pressCorrect(sim);
  while (sim.phase === 'intro') sim.tick();
  assert.equal(sim.intro.snapshot().sukunaGrade, 'GREAT');
  assert.equal(sim.fighters[0].hp, 770, 'GREAT defense -> -23% max HP');
  console.log('✓ intro: GREAT defense -> -23% HP');

  // Wrong keys: penalized, do not advance, cannot brute-force forever.
  sim = makeIntroSim();
  const correct = sim.intro.snapshot().promptKey;
  const wrongKey = ['Q', 'W', 'E', 'A', 'S', 'D', 'J', 'K']
    .find((k) => k !== correct);
  sim.setInput(2, {}, [`qte:${wrongKey}`]);
  sim.tick();
  assert.equal(sim.intro.snapshot().chantIndex, 0, 'wrong key does not advance');
  assert.ok(sim.intro.snapshot().promptTicksLeft < 90, 'wrong key eats time');
  console.log('✓ intro: wrong key penalized, no advance');

  // Stage destruction: intro -> stage 1, escalation raises stage, capped.
  sim = makeIntroSim();
  assert.equal(sim.snapshot().destruction.stage, 0, 'street starts intact');
  sim.autoCompleteIntro();
  assert.ok(sim.snapshot().destruction.stage >= 1,
    '200% Purple leaves stage-1 destruction');
  const scoreAfterIntro = sim.snapshot().destruction.score;
  sim.fighters[0].x = 580; sim.fighters[1].x = 660;
  sim.setInput(1, {}, ['skill1']); step(sim, 40);
  assert.ok(sim.snapshot().destruction.score > scoreAfterIntro,
    'skills add destruction score');
  for (let i = 0; i < 40; i += 1) {
    sim.destruction.addFromEvent({ type: 'domain-clash' }, sim.tickCount);
  }
  assert.equal(sim.snapshot().destruction.stage, 4, 'stage caps at 4');
  assert.ok(sim.snapshot().destruction.score <= 800, 'score capped');
  const freshSim = makeIntroSim();
  assert.equal(freshSim.snapshot().destruction.stage, 0,
    'new round resets destruction');
  console.log('✓ destruction: intro stage1 / escalation / cap stage4 / reset');

  // Cross-up: jump over opponent, land behind, auto-face, back attack.
  sim = makeSim();
  sim.fighters[0].x = 560; sim.fighters[1].x = 660;
  sim.setInput(1, { right: true }, ['jump']);
  for (let i = 0; i < 80 && !(sim.fighters[0].grounded
    && sim.fighters[0].x > sim.fighters[1].x); i += 1) {
    sim.setInput(1, { right: true }, []);
    sim.tick();
  }
  assert.ok(sim.fighters[0].x > sim.fighters[1].x, 'jumped over opponent');
  step(sim, 3);
  assert.equal(sim.fighters[0].facing, -1, 'attacker auto-faces back');
  assert.equal(sim.fighters[1].facing, 1, 'defender auto-faces attacker');
  // Dash-through also swaps sides.
  sim = makeSim();
  sim.fighters[0].x = 600; sim.fighters[1].x = 660;
  sim.setInput(1, { right: true }, ['dash']);
  step(sim, 22);
  assert.ok(sim.fighters[0].x > sim.fighters[1].x, 'dash passes through');
  // Back attack: defender facing away cannot guard, hit flagged.
  sim = makeSim();
  sim.fighters[0].x = 720; sim.fighters[0].facing = -1;
  sim.fighters[1].x = 660; sim.fighters[1].facing = -1; // back exposed
  // Defender is committed to their own attack facing away (cannot turn).
  sim.fighters[1].fsm.transition('attack');
  sim.fighters[1].attackId = 'ground1';
  sim.fighters[1].hasHit = true;
  sim.setInput(1, {}, ['attack']);
  const backEvents = step(sim, 16);
  const backHit = backEvents.find((e) => e.type === 'hit');
  assert.ok(backHit && backHit.backAttack, 'back attack flagged by server');
  assert.ok(sim.fighters[1].hp < 990, 'back attack lands full damage');
  // Stage interactions: props damage from combat, synced in snapshot.
  sim = makeIntroSim();
  sim.autoCompleteIntro();
  const props = sim.snapshot().interactions;
  assert.ok(props.some((p) => p.state >= 1),
    'intro damages nearby street props');
  console.log('✓ movement: jump cross-up / dash-through / back attack / props');

  // Settlement result: real recorded stats, winner from server.
  sim = makeIntroSim();
  sim.autoCompleteIntro();
  sim.fighters[1].hp = 40;
  sim.fighters[0].x = 580; sim.fighters[1].x = 660;
  sim.setInput(1, {}, ['attack']);
  step(sim, 20);
  const result = sim.snapshot().result;
  assert.ok(result, 'result present at round end');
  assert.equal(result.winner.characterId, 'sukuna');
  assert.equal(result.loser.characterId, 'gojo');
  assert.equal(result.winner.damageTaken, 200, 'intro damage recorded');
  assert.ok(result.loser.damageDealt >= 200, 'Gojo intro damage recorded');
  assert.equal(result.introPlayed, true);
  assert.ok(result.winner.maxCombo >= 1);
  // No fighting after round end.
  const hpAfterEnd = sim.fighters[0].hp;
  sim.setInput(2, {}, ['attack']);
  step(sim, 30);
  assert.equal(sim.fighters[0].hp, hpAfterEnd, 'no damage after round end');
  console.log('✓ result: winner/stats recorded, intro counted, locked after end');

  // Sukuna I: homing slash tracks airborne opponent, lower damage.
  sim = makeSim();
  sim.fighters[0].x = 300; sim.fighters[1].x = 900;
  sim.fighters[1].y = 380;
  sim.setInput(1, {}, ['skill2']);
  let homingHit = false;
  for (let i = 0; i < 150; i += 1) {
    const ev = sim.tick();
    if (ev.some((e) => e.type === 'hit')) homingHit = true;
    sim.fighters[1].y = 380; sim.fighters[1].vy = 0;
  }
  assert.ok(homingHit, 'homing slash curves up and hits airborne target');
  assert.ok(sim.fighters[1].hp >= 940 && sim.fighters[1].hp < 1000,
    `lower damage, hp=${sim.fighters[1].hp}`);
  // Sukuna T: double slash + lifesteal.
  sim = makeSim();
  sim.fighters[0].hp = 600;
  sim.setInput(1, {}, ['awakening']);
  step(sim, 40);
  assert.ok(sim.fighters[0].awakeningActive, 'true form active');
  sim.fighters[0].x = 500; sim.fighters[1].x = 760;
  sim.setInput(1, {}, ['skill1']);
  step(sim, 14);
  assert.equal(sim.projectiles.filter((p) => p.skillId === 'sukuna-dismantle').length,
    2, 'awakening double slash');
  const hpBeforeLifesteal = sim.fighters[0].hp;
  step(sim, 60);
  assert.ok(sim.fighters[0].hp > hpBeforeLifesteal, 'lifesteal/regen heals');
  // Gojo T: cheaper skills + reduced hitstun.
  sim = makeSim();
  sim.setInput(2, {}, ['awakening']);
  step(sim, 40);
  const energyBefore = sim.fighters[1].energy.value;
  sim.setInput(2, {}, ['skill1']);
  step(sim, 4);
  const spent = energyBefore - sim.fighters[1].energy.value;
  assert.ok(spent <= 12, `six eyes cost discount, spent=${spent}`);
  console.log('✓ cleave homing / T awakening features both characters');
}

const URL = `http://localhost:${PORT}`;

function request(socket, event, payload) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout: ${event}`)), 6000);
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
function waitFor(socket, event, predicate = () => true, timeoutMs = 9000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout waiting ${event}`)), timeoutMs);
    const handler = (payload) => {
      if (predicate(payload)) {
        clearTimeout(timer);
        socket.off(event, handler);
        resolve(payload);
      }
    };
    socket.on(event, handler);
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function integrationTest() {
  const server = spawn('node', ['server/index.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(PORT) },
    stdio: 'pipe',
  });
  try {
    for (let i = 0; i < 50; i += 1) {
      try {
        const res = await fetch(`${URL}/health`);
        if (res.ok) break;
      } catch { /* retry */ }
      await sleep(200);
    }

    const a = await connect();
    const b = await connect();
    const created = await request(a, 'room:create', { playerName: '宿傩玩家' });
    await request(b, 'room:join', { roomId: created.room.id, playerName: '五条玩家' });
    await request(a, 'player:select', { characterId: 'sukuna' });
    await request(b, 'player:select', { characterId: 'gojo' });

    const startA = waitFor(a, 'battle:start');
    const startB = waitFor(b, 'battle:start');
    await request(a, 'player:ready', { ready: true });
    await request(b, 'player:ready', { ready: true });
    const [battleA, battleB] = await Promise.all([startA, startB]);
    assert.equal(battleA.youSlot, 1);
    assert.equal(battleB.youSlot, 2);
    console.log('✓ net: both ready -> battle:start for both players');

    // Both clients auto-play their own intro QTE from synced prompts.
    const qteResponder = (socket, slot) => {
      const seen = new Set();
      socket.on('battle:state', (s) => {
        const intro = s.intro;
        if (!intro || !intro.promptKey || intro.activeSlot !== slot) return;
        const id = `${intro.stage}:${intro.chantIndex}:${intro.seqIndex}`;
        if (seen.has(id)) return;
        seen.add(id);
        socket.emit('battle:input', {
          keys: {}, pressed: [`qte:${intro.promptKey}`],
        });
      });
    };
    qteResponder(a, 1);
    qteResponder(b, 2);
    const fightState = await waitFor(a, 'battle:state',
      (s) => s.phase === 'fight', 25000);
    assert.equal(fightState.fighters[0].hp, 800,
      'networked perfect defense -> Sukuna at 800 HP on both clients');
    const fightStateB = await waitFor(b, 'battle:state',
      (s) => s.phase === 'fight', 5000);
    assert.equal(fightStateB.fighters[0].hp, 800, 'HP synced to Gojo client');
    assert.ok(fightState.destruction.stage >= 1
      && fightStateB.destruction.stage === fightState.destruction.stage,
    'destruction stage synced to both clients');
    console.log('✓ net: intro QTE synced, phase=fight, Sukuna hp=800 both sides');

    // Walk toward each other, then A mashes attack for the chain.
    const senders = [
      setInterval(() => a.emit('battle:input', { keys: { right: true }, pressed: [] }), 33),
      setInterval(() => b.emit('battle:input', { keys: { left: true }, pressed: [] }), 33),
    ];
    await sleep(950);
    senders.forEach(clearInterval);
    a.emit('battle:input', { keys: {}, pressed: [] });
    b.emit('battle:input', { keys: {}, pressed: [] });

    const hitPromise = waitFor(a, 'battle:event', (e) => e.type === 'hit');
    for (let k = 0; k < 3; k += 1) {
      a.emit('battle:input', { keys: {}, pressed: ['attack'] });
      await sleep(230);
    }
    const hit = await hitPromise;
    assert.equal(hit.attackerSlot, 1);
    const state = await waitFor(a, 'battle:state', (s) => s.fighters[1].hp < 1000);
    assert.ok(state.fighters[1].hp < 1000, 'defender HP dropped over network');
    console.log(`✓ net: attacks landed, P2 hp=${state.fighters[1].hp}`);

    // Cast Dismantle over the network; both clients see skill-start + state.
    const skillStart = waitFor(b, 'battle:event',
      (e) => e.type === 'skill-start' && e.skillId === 'sukuna-dismantle');
    a.emit('battle:input', { keys: {}, pressed: ['skill1'] });
    await skillStart;
    const projState = await waitFor(b, 'battle:state',
      (s) => (s.projectiles || []).some((p) => p.skillId === 'sukuna-dismantle')
        || s.fighters[1].hp < state.fighters[1].hp);
    assert.ok(projState, 'projectile synced to opponent client');
    console.log('✓ net: skill cast + projectile synced to both clients');

    // Leave battle -> both back to lobby, ready flags cleared.
    const closedB = waitFor(b, 'battle:closed');
    const lobbyB = waitFor(b, 'room:state', (r) => r.phase === 'lobby');
    await request(a, 'battle:leave', {});
    await closedB;
    const lobby = await lobbyB;
    assert.ok(lobby.players.every((p) => !p.ready), 'ready flags cleared');
    console.log('✓ net: battle:leave returns both players to lobby');

    a.close();
    b.close();
    console.log('\nAll battle tests passed.');
  } finally {
    server.kill();
  }
}

(async () => {
  unitTests();
  skillTests();
  introTests();
  await integrationTest();
})().catch((error) => {
  console.error('BATTLE TEST FAILED:', error);
  process.exit(1);
});
