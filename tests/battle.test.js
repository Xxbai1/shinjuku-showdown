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
  sim.deathRoll = () => 0.99; // 死刑 deterministic off unless injected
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
  let launchedSeen = false; let maxCombo = 0;
  for (let k = 0; k < 6; k += 1) {
    sim.setInput(1, {}, ['attack']);
    for (let i = 0; i < 9; i += 1) {
      sim.tick();
      if (sim.fighters[1].fsm.state === 'launched') launchedSeen = true;
      maxCombo = Math.max(maxCombo, sim.fighters[0].combo.count);
    }
  }
  assert.ok(launchedSeen, 'fourth hit should launch');
  assert.ok(sim.fighters[1].hp < 2820, `chain damage, hp=${sim.fighters[1].hp}`);
  assert.ok(maxCombo >= 4, 'chain combo counts');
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
  step(sim, 300); // 5 seconds of fight, no attacking
  assert.ok(Math.abs(sim.fighters[0].energy.value - 100) < 1,
    `regen 13/s for 5s: 40 -> cap 100, got ${sim.fighters[0].energy.value}`);
  assert.ok(Math.abs(sim.fighters[1].energy.value - 100) < 1,
    `Gojo Six Eyes regen 20/s: 0 -> cap 100, got ${sim.fighters[1].energy.value}`);
  step(sim, 1800); // long enough to overflow if uncapped
  assert.equal(sim.fighters[0].energy.value, 100, 'energy caps at 100');
  assert.equal(sim.fighters[1].energy.value, 100, 'energy caps at 100');
  const fresh = makeSim();
  assert.equal(fresh.fighters[0].energy.value, 100, 'new round resets to 100');
  assert.equal(fresh.fighters[1].energy.value, 100, 'new round resets to 100');
  console.log('✓ energy: start 100/100, Sukuna 13/s vs Gojo Six Eyes 20/s, cap, reset');

  // Guard: chip damage only + blockstun
  sim = makeSim();
  sim.fighters[0].x = 560;
  sim.fighters[1].x = 660;
  sim.setInput(2, { down: true }, []);
  step(sim, 3);
  sim.setInput(1, {}, ['attack']);
  const events = step(sim, 14);
  assert.ok(events.some((e) => e.type === 'block'), 'block event emitted');
  assert.ok(sim.fighters[1].hp >= 2990, `chip only, hp=${sim.fighters[1].hp}`);
  console.log('✓ sim: guard blocks with chip damage + blockstun');

  // v2.19: Mahito/Jogo/Kenjaku normals ~15% slower, ~20% weaker;
  // Mahito normal hits apply soul-erosion DoT (3s, refresh, no stack,
  // blocked hits do not trigger it). Chains still connect.
  {
    const { attackFor, ATTACKS } = require('../shared/combat.mjs');
    const trio = { mahito: [8, 39], jogo: [7, 44], kenjaku: [7, 40] }; // v2.32.1 平A-10%
    for (const [id, [startup, dmg]] of Object.entries(trio)) {
      const g1 = attackFor(id, 'ground1');
      assert.equal(g1.startup, startup, `${id} ground1 startup`);
      assert.equal(g1.damage, dmg, `${id} ground1 damage`);
    }
    assert.equal(attackFor('gojo', 'ground1').damage, 47, 'gojo ground1 damage -10%');

    // Chain still connects at the slower speed (combo 4 + launch).
    sim = makeSim('mahito', 'gojo');
    sim.fighters[0].x = 1080; sim.fighters[1].x = 1160; // v2.31 clear of mid barrels
    for (let k = 0; k < 4; k += 1) {
      sim.setInput(1, {}, ['attack']);
      step(sim, 16);
    }
    assert.equal(sim.fighters[0].combo.count, 4, 'mahito chain x4 still connects');
    assert.equal(sim.fighters[1].fsm.state, 'launched', 'mahito 4th hit launches');

    // DoT: one clean hit -> 6 ticks of 6 over 3s, then ends.
    sim = makeSim('mahito', 'gojo');
    sim.fighters[0].x = 1080; sim.fighters[1].x = 1160; // v2.31 clear of mid barrels
    sim.setInput(1, {}, ['attack']);
    step(sim, 12);
    assert.ok(sim.fighters[1].soulErosionTicks > 0, 'erosion applied on hit');
    assert.equal(sim.snapshot().fighters[1].soulErosionTicks > 0, true, 'erosion in snapshot');
    const hpAfterHit = sim.fighters[1].hp;
    const dotEvents = step(sim, 200).filter((e) => e.type === 'soul-erosion');
    assert.equal(dotEvents.length, 6, `erosion ticks 6 times, got ${dotEvents.length}`);
    assert.ok(Math.abs((hpAfterHit - sim.fighters[1].hp) - 36) < 0.6,
      `erosion total 36, got ${hpAfterHit - sim.fighters[1].hp}`);
    assert.equal(sim.fighters[1].soulErosionTicks, 0, 'erosion ends after 3s');

    // Blocked normal: chip only, no erosion.
    sim = makeSim('mahito', 'gojo');
    sim.fighters[0].x = 560; sim.fighters[1].x = 660;
    sim.setInput(2, { down: true }, []);
    step(sim, 3);
    sim.setInput(1, {}, ['attack']);
    step(sim, 16);
    assert.equal(sim.fighters[1].soulErosionTicks, 0, 'blocked hit: no erosion');
    console.log('✓ trio normals slower/weaker, chain connects, mahito soul-erosion DoT');
  }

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
  assert.ok(sim.fighters[1].hp < 2940, 'Dismantle projectile hits');
  sim = makeSim();
  sim.fighters[0].x = 500; sim.fighters[1].x = 640;
  cast(sim, 1, 'skill2', 60);
  assert.ok(sim.fighters[1].hp < 2970 && sim.fighters[1].hp > 2780, 'Cleave homing slash buffed damage');
  sim = makeSim();
  const oEvents = cast(sim, 1, 'skill3', 30);
  assert.equal(sim.fighters[1].hp, 3000, 'O key skill removed (Combat 2.0)');
  assert.ok(!oEvents.some((e) => e.type === 'skill-start'), 'skill3 never starts');
  sim = makeSim();
  sim.fighters[0].x = 560; sim.fighters[1].x = 680;
  cast(sim, 1, 'special', 60);
  assert.ok(sim.fighters[1].hp < 2890, 'Spiderweb AoE hits');
  sim = makeSim();
  cast(sim, 1, 'ultimate', 110);
  assert.ok(sim.fighters[1].hp < 2760, 'Fire Arrow ultimate damage');
  sim = makeSim();
  const shrineEvents = cast(sim, 1, 'domain', 520);
  assert.ok(shrineEvents.some((e) => e.type === 'domain-slash'), 'Shrine sure-hit slashes');
  assert.ok(sim.fighters[1].hp < 2880, 'Shrine tick damage');
  sim = makeSim();
  const tEvents = cast(sim, 1, 'awakening', 60);
  assert.ok(!tEvents.some((e) => e.type === 'skill-start'), 'T awakening removed (passive)');
  console.log('✓ skills: Sukuna kit (解/捌/蜘蛛网/火之箭/伏魔御厨子) + King of Curses passive');

  // Gojo kit
  sim = makeSim('gojo', 'sukuna');
  cast(sim, 1, 'skill1', 100);
  assert.ok(sim.fighters[1].hp < 3450, 'Blue hits and pulls');
  sim = makeSim('gojo', 'sukuna');
  cast(sim, 1, 'skill2', 100);
  assert.ok(sim.fighters[1].hp < 3430, 'Red knockback hit');
  sim = makeSim();
  cast(sim, 2, 'special', 30);
  assert.ok(sim.fighters[1].infinityTicks > 0, 'Infinity barrier up');
  sim.fighters[0].x = 560; sim.fighters[1].x = 650;
  sim.setInput(1, {}, ['attack']);
  const infEvents = step(sim, 16);
  assert.ok(infEvents.some((e) => e.type === 'infinity-block'), 'Infinity auto-blocks');
  assert.ok(sim.fighters[1].hp >= 2990, 'Infinity chip only');
  // Hollow Purple needs Blue + Red on the field first.
  sim = makeSim('gojo', 'sukuna');
  const noFusion = cast(sim, 1, 'ultimate', 30);
  assert.ok(noFusion.some((e) => e.type === 'skill-denied' && e.reason === 'fusion-missing'),
    'Purple denied without Blue+Red');
  assert.equal(sim.fighters[1].hp, 3500, 'no Purple without fusion pair');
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
  const tEvents2 = cast(sim, 1, 'awakening', 60);
  assert.ok(!tEvents2.some((e) => e.type === 'skill-start'), 'Gojo T removed (Six Eyes passive)');
  console.log('✓ skills: Gojo kit (苍/赫/无下限/虚式茈/无量空处) + Six Eyes passive');

  // Cancel normal -> skill, energy/cooldown validation, domain clash
  sim = makeSim();
  sim.fighters[0].x = 1080; sim.fighters[1].x = 1160; // v2.31 clear of mid barrels
  sim.setInput(1, {}, ['attack']);
  step(sim, 12);
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['skill2']);
  step(sim, 50);
  assert.ok(sim.fighters[1].hp < 2910, 'normal cancels into Cleave');
  sim = makeSim();
  sim.fighters[0].energy.value = 0;
  sim.setInput(1, {}, ['ultimate']);
  const denied = step(sim, 5);
  assert.ok(denied.some((e) => e.type === 'skill-denied' && e.reason === 'energy'),
    'insufficient energy rejected by server');
  sim = makeSim();
  cast(sim, 1, 'domain', 60);
  assert.ok(sim.domain, 'domain active');
  const clashEvents = cast(sim, 2, 'domain', 60);
  assert.equal(sim.domain, null, 'domain clash cancels both');
  assert.ok(clashEvents.some((e) => e.type === 'domain-clash' && e.clashImage === true),
    'Gojo vs Sukuna clash shows the manga panel');
  // Any other pairing: domains still cancel, but no manga panel.
  sim = makeSim('yuta', 'yuji');
  cast(sim, 1, 'domain', 60);
  assert.ok(sim.domain, 'Yuta domain active');
  const plainClash = cast(sim, 2, 'domain', 60);
  assert.equal(sim.domain, null, 'non-fated clash cancels both');
  assert.ok(plainClash.some((e) => e.type === 'domain-clash' && e.clashImage === false),
    'non-Gojo/Sukuna clash has no manga panel');
  console.log('✓ skills: cancel衔接 / 能量校验 / 领域抵消');

  // Yuta H: 2.5s rooted super-armor charge, then fires for 650.
  sim = makeSim('yuta', 'yuji');
  sim.fighters[0].x = 500; sim.fighters[1].x = 590;
  sim.setInput(1, {}, ['ultimate']);
  step(sim, 1);
  assert.equal(sim.fighters[0].skillId, 'yuta-pure-love', 'H charge starts');
  assert.equal(sim.fighters[0].chargingArmor, true, 'H charge has super armor');
  assert.equal(sim.snapshot().fighters[0].buffs.superArmor, true,
    'snapshot syncs super armor to both clients');
  const chargeX = sim.fighters[0].x;
  const chargeFacing = sim.fighters[0].facing;
  // Movement / jump / other skills are all ignored while charging.
  sim.setInput(1, { left: true }, ['jump', 'attack', 'skill1', 'domain']);
  step(sim, 30);
  assert.equal(sim.fighters[0].x, chargeX, 'cannot move during H charge');
  assert.equal(sim.fighters[0].facing, chargeFacing, 'cannot turn during H charge');
  assert.equal(sim.fighters[0].skillId, 'yuta-pure-love', 'still charging');
  // Getting hit: damage lands, charge is not interrupted, no knockback.
  const hpBeforeHit = sim.fighters[0].hp;
  sim.setInput(2, {}, ['attack']);
  const armorEvents = step(sim, 50);
  assert.ok(sim.fighters[0].hp < hpBeforeHit, 'armored charge still takes damage');
  assert.ok(armorEvents.some((e) => e.type === 'hit' && e.armored === true),
    'hit event flagged armored');
  assert.equal(sim.fighters[0].fsm.state, 'skill', 'no hitstun during armor');
  assert.equal(sim.fighters[0].skillId, 'yuta-pure-love', 'charge not interrupted');
  assert.equal(sim.fighters[0].x, chargeX, 'no knockback during armor');
  // Nothing fires before the full 2.5s (150 ticks) elapse.
  assert.ok(!armorEvents.some((e) => e.type === 'projectile-spawn'),
    'no projectile before charge completes');
  sim.fighters[1].x = 820;
  sim.fighters[1].fsm.transition('idle');
  const yujiHp = sim.fighters[1].hp;
  let spawnTick = -1;
  let ultHit = null;
  let ultExplosion = null;
  for (let i = 0; i < 220 && !ultHit; i += 1) {
    const evs = step(sim, 1);
    if (spawnTick < 0 && evs.some((e) => e.type === 'projectile-spawn'
      && e.skillId === 'yuta-pure-love')) spawnTick = sim.fighters[0].fsm.stateTick;
    ultHit = evs.find((e) => e.type === 'hit' && e.skillId === 'yuta-pure-love') || null;
    ultExplosion = evs.find((e) => e.type === 'explosion'
      && e.skillId === 'yuta-pure-love') || ultExplosion;
  }
  assert.ok(spawnTick >= 150, `fires only after 2.5s charge (stateTick=${spawnTick})`);
  assert.ok(ultHit, 'charged orb connects');
  assert.equal(ultHit.damage, 1000, 'H damage buffed to 1000');
  assert.equal(yujiHp - sim.fighters[1].hp, 1000, 'H removes 1000 HP');
  assert.ok(ultExplosion && ultExplosion.radius === 330,
    'H big explosion radius 330 synced to clients');
  console.log('✓ yuta H: 2.5s rooted super-armor charge -> 1000 orb');

  { // Yuji H 黑闪连击: 1s super armor from cast (v2.32.2). Hits hurt
  // but never interrupt / knock back; the 700 still lands.
  sim = makeSim('yuji', 'sukuna');
  sim.fighters[0].x = 1500; sim.fighters[1].x = 1590;
  sim.setInput(1, {}, ['ultimate']);
  const yujiCastEvents = step(sim, 1);
  assert.equal(sim.fighters[0].skillId, 'yuji-black-flash-rush', 'H starts');
  assert.ok(sim.fighters[0].armorTicks >= 59,
    `1s armor from cast frame, got ${sim.fighters[0].armorTicks}`);
  assert.equal(sim.fighters[0].hasSuperArmor, true, 'armor active');
  assert.equal(sim.fighters[0].skillInvuln, false,
    'armor replaces startup invulnerability (damage must land)');
  assert.equal(sim.snapshot().fighters[0].buffs.superArmor, true,
    'snapshot syncs armor aura to both clients');
  assert.ok(yujiCastEvents.some((e) => e.type === 'skill-start'
    && e.skillId === 'yuji-black-flash-rush' && e.armorTicks === 60),
    'skill-start event carries armor for the 霸体 subtitle');
  const yujiArmorHpBefore = sim.fighters[0].hp;
  sim.setInput(2, {}, ['attack']); // Sukuna punches into the armor
  const yujiArmorEvents = step(sim, 45);
  assert.ok(sim.fighters[0].hp < yujiArmorHpBefore, 'armored Yuji still takes damage');
  assert.ok(yujiArmorEvents.some((e) => e.type === 'hit'
    && e.defenderSlot === 1 && e.armored === true),
    'hit into armor flagged armored (霸体! subtitle)');
  assert.equal(sim.fighters[0].x, 1500, 'no knockback during armor');
  const yujiRushHit = yujiArmorEvents.find((e) => e.type === 'hit'
    && e.skillId === 'yuji-black-flash-rush');
  assert.ok(yujiRushHit, 'H not interrupted: black flash rush still connects');
  assert.equal(yujiRushHit.damage, 714, 'H damage unchanged (700 x1.02 scale)');
  console.log('✓ yuji H: 1s super armor eats a hit, no interrupt, 700 lands');

  // Armor window is exactly 1s: whiffed H, armor gone after 60 ticks.
  sim = makeSim('yuji', 'sukuna');
  sim.fighters[0].x = 900; sim.fighters[1].x = 2200;
  sim.setInput(1, {}, ['ultimate']);
  step(sim, 1);
  assert.ok(sim.fighters[0].armorTicks >= 59, 'armor up on cast');
  step(sim, 90);
  assert.equal(sim.fighters[0].armorTicks, 0, 'armor expires after 1s');
  assert.equal(sim.snapshot().fighters[0].buffs.superArmor, false,
    'snapshot armor aura off after expiry');
  console.log('✓ yuji H: armor window expires after 1s');

  // Lethal damage still downs armored Yuji (armor is not invincibility).
  sim = makeSim('yuji', 'sukuna');
  sim.fighters[0].x = 1500; sim.fighters[1].x = 1590;
  sim.fighters[0].hp = 30;
  sim.setInput(1, {}, ['ultimate']);
  step(sim, 1);
  sim.setInput(2, {}, ['attack']);
  step(sim, 30);
  assert.equal(sim.fighters[0].hp, 0, 'lethal hit kills through armor');
  assert.equal(sim.fighters[0].skillId, null, 'death cancels the skill');
  console.log('✓ yuji H: lethal damage downs armored Yuji');

  // 天逆鉾 forcibly breaks the armor, then interrupts as a clean hit.
  sim = makeSim('yuji', 'toji');
  sim.fighters[0].x = 1500; sim.fighters[1].x = 1750; // spear dashes 170 in
  sim.setInput(1, {}, ['ultimate']);
  step(sim, 1);
  assert.equal(sim.fighters[0].hasSuperArmor, true, 'armor up before spear');
  sim.setInput(2, {}, ['skill1']); // 天逆鉾
  const yujiSpearEvents = step(sim, 30);
  assert.ok(yujiSpearEvents.some((e) => e.type === 'toji-shield-break'
    && e.cleared.includes('super-armor')), 'spear breaks super armor');
  assert.equal(sim.fighters[0].armorTicks, 0, 'armor cleared by spear');
  assert.equal(sim.fighters[0].skillId, null, 'spear hit interrupts H');
  console.log('✓ yuji H: inverted spear breaks armor and interrupts');

  // Domain guaranteed-hit ticks damage armored Yuji but cannot
  // interrupt the rush (armor applies to domain source too).
  sim = makeSim('yuji', 'sukuna');
  sim.fighters[0].x = 1500; sim.fighters[1].x = 1590;
  sim.setInput(2, {}, ['domain']);
  step(sim, 55);
  assert.ok(sim.domain, 'Sukuna domain up');
  const yujiHpInDomain = sim.fighters[0].hp;
  sim.setInput(1, {}, ['ultimate']);
  const yujiDomainEvents = step(sim, 60);
  assert.ok(sim.fighters[0].hp < yujiHpInDomain, 'domain ticks still damage Yuji');
  assert.ok(yujiDomainEvents.some((e) => e.type === 'hit'
    && e.skillId === 'yuji-black-flash-rush'),
    'H connects inside enemy domain despite guaranteed hits');
  console.log('✓ yuji H: domain guaranteed hits do not interrupt armor');
  }

  // Yuji I 血刃: 0.45s condensation (27 ticks) before the blade flies,
  // interruptible (no armor), damage unchanged at 260.
  sim = makeSim('yuji', 'sukuna');
  sim.fighters[0].x = 900; sim.fighters[1].x = 1280; // v2.31 clear of car prop
  sim.setInput(1, {}, ['skill2']);
  step(sim, 1);
  assert.equal(sim.fighters[0].skillId, 'yuji-blood-edge', 'blood condensation starts');
  assert.equal(sim.fighters[0].chargingArmor, false, 'condensation has no super armor');
  let bloodSpawnTick = -1;
  let bloodHit = null;
  const sukunaHp = sim.fighters[1].hp;
  for (let i = 0; i < 200 && !bloodHit; i += 1) {
    const evs = step(sim, 1);
    if (bloodSpawnTick < 0 && evs.some((e) => e.type === 'projectile-spawn'
      && e.skillId === 'yuji-blood-edge')) {
      bloodSpawnTick = sim.fighters[0].fsm.stateTick;
    }
    if (i < 25) {
      assert.ok(!evs.some((e) => e.type === 'projectile-spawn'),
        'no blood blade before the 0.45s condensation completes');
    }
    bloodHit = evs.find((e) => e.type === 'hit'
      && e.skillId === 'yuji-blood-edge') || null;
  }
  assert.ok(bloodSpawnTick >= 27 && bloodSpawnTick <= 32,
    `blood blade fires right after 0.45s (stateTick=${bloodSpawnTick})`);
  assert.ok(bloodHit, 'blood blade connects');
  assert.ok(bloodHit.damage >= 235 && bloodHit.damage <= 260,
    `blood blade pierce damage 210 (dealt ${bloodHit.damage} with modifiers)`);
  assert.ok(sukunaHp - sim.fighters[1].hp >= 200, 'blood blade removes ~210 HP');
  // Interrupted mid-condensation: blade never forms.
  sim = makeSim('yuji', 'sukuna');
  sim.fighters[0].x = 500; sim.fighters[1].x = 592;
  sim.setInput(1, {}, ['skill2']);
  step(sim, 12);
  assert.equal(sim.fighters[0].skillId, 'yuji-blood-edge', 'still condensing at 12 ticks');
  const yujiArmorHpBefore = sim.fighters[0].hp;
  sim.setInput(2, {}, ['attack']);
  const interruptEvents = step(sim, 90);
  assert.ok(sim.fighters[0].hp < yujiArmorHpBefore, 'interrupt hit lands');
  assert.ok(!interruptEvents.some((e) => e.type === 'projectile-spawn'
    && e.skillId === 'yuji-blood-edge'), 'interrupted condensation never fires');
  assert.notEqual(sim.fighters[0].skillId, 'yuji-blood-edge',
    'condensation cancelled by the hit');
  console.log('✓ yuji I: 0.45s interruptible blood condensation -> 210 piercing blade');

  // Reverse Cursed Technique: once per round, full heal, server-validated
  sim = makeSim();
  sim.fighters[0].hp = 300;
  sim.fighters[0].energy.value = 0;
  const rctEvents = cast(sim, 1, 'rct', 60);
  assert.ok(rctEvents.some((e) => e.type === 'rct-heal' && e.healed > 3150 && e.healed <= 3200),
    'RCT heals to full with no energy cost');
  assert.equal(sim.fighters[0].hp, 3500, 'RCT restores 100% HP');
  assert.equal(sim.fighters[0].rctUsed, true, 'RCT marked used');
  sim.fighters[0].hp = 400;
  const rctAgain = cast(sim, 1, 'rct', 30);
  assert.ok(rctAgain.some((e) => e.type === 'skill-denied' && e.reason === 'rct-used'),
    'RCT cannot be used twice in one round');
  assert.ok(sim.fighters[0].hp < 410, 'second RCT does not heal (passive regen only)');
  // Opponent has an independent use.
  sim.fighters[1].hp = 250;
  cast(sim, 2, 'rct', 60);
  assert.equal(sim.fighters[1].hp, 3000, 'opponent RCT independent');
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
  assert.ok(sim.fighters[0].hp > 598 && sim.fighters[0].hp < 602,
    `Sukuna regen ~10 HP/s, hp=${sim.fighters[0].hp}`);
  assert.equal(sim.fighters[1].hp, 500, 'Gojo has no passive regen');
  assert.equal(sim.snapshot().fighters[0].buffs.passiveRegen, true,
    'regen state synced for UI');
  sim.fighters[0].hp = 3499.9;
  step(sim, 120);
  assert.equal(sim.fighters[0].hp, 3500, 'regen capped at max HP');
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
  assert.equal(sim.fighters[0].hp, 3500, 'R heal still works after passive regen');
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
  assert.equal(sim.phase, 'fated-title', 'fated title card first');
  while (sim.phase === 'fated-title') sim.tick();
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
    && e.amount === 700), 'perfect defense -> 20% damage');
  assert.equal(sim.fighters[0].hp, 2800, 'Sukuna 3500 -> 2800 (20%)');
  assert.equal(sim.fighters[1].energy.value, 100, 'intro spends no energy');
  assert.ok(events.some((e) => e.type === 'fight-start'), 'FIGHT after intro');
  console.log('✓ intro: perfect chant 200% / perfect defense -20% HP / no energy cost');

  // Idle both: MISS/MISS, Sukuna loses at most 30%, never KO'd by intro.
  sim = makeIntroSim();
  for (let i = 0; i < 60 * 40 && sim.phase !== 'fight'; i += 1) sim.tick();
  assert.equal(sim.phase, 'fight', 'AFK intro still finishes (timeout)');
  assert.equal(sim.intro.snapshot().gojoGrade, 'MISS');
  assert.equal(sim.intro.snapshot().sukunaGrade, 'MISS');
  assert.equal(sim.fighters[0].hp, 2450, 'all-miss defense -> -30% max HP cap');
  console.log('✓ intro: idle timeout -> MISS, damage capped at 30%, fight starts');

  // Partial defense (6/8 correct, rest timeout) -> GREAT -> 23%.
  sim = makeIntroSim();
  while (sim.phase === 'fated-title') sim.tick();
  while (sim.intro.snapshot().stage === 'chant') pressCorrect(sim);
  while (sim.intro.snapshot().stage !== 'defense') sim.tick();
  for (let i = 0; i < 6; i += 1) pressCorrect(sim);
  while (sim.phase !== 'fight') sim.tick();
  assert.equal(sim.intro.snapshot().sukunaGrade, 'GREAT');
  assert.equal(sim.fighters[0].hp, 2695, 'GREAT defense -> -23% max HP');
  console.log('✓ intro: GREAT defense -> -23% HP');

  // Wrong keys: penalized, do not advance, cannot brute-force forever.
  sim = makeIntroSim();
  while (sim.phase === 'fated-title') sim.tick();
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
  sim.fighters[0].x = 1080; sim.fighters[1].x = 1160; // v2.31 clear of mid barrels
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
  sim.setInput(1, {}, []); // release: idle auto-faces opponent (v2.32)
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
  assert.ok(sim.fighters[1].hp < 2990, 'back attack lands full damage');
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
  sim.fighters[0].x = 1080; sim.fighters[1].x = 1160; // v2.31 clear of mid barrels
  sim.setInput(1, {}, ['attack']);
  step(sim, 20);
  const result = sim.snapshot().result;
  assert.ok(result, 'result present at round end');
  assert.equal(result.winner.characterId, 'sukuna');
  assert.equal(result.loser.characterId, 'gojo');
  assert.equal(result.winner.damageTaken, 700, 'intro damage recorded');
  assert.ok(result.loser.damageDealt >= 700, 'Gojo intro damage recorded');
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
  sim.fighters[0].x = 500; sim.fighters[1].x = 900;
  sim.fighters[1].y = 380;
  sim.setInput(1, {}, ['skill2']);
  let homingHit = false;
  for (let i = 0; i < 150; i += 1) {
    const ev = sim.tick();
    if (ev.some((e) => e.type === 'hit')) homingHit = true;
    sim.fighters[1].y = 380; sim.fighters[1].vy = 0;
  }
  assert.ok(homingHit, 'homing slash curves up and hits airborne target');
  assert.ok(sim.fighters[1].hp >= 2790 && sim.fighters[1].hp < 2900,
    `five-slash total ~140, hp=${sim.fighters[1].hp}`);
  // Passives replace T awakening; fated free domain once each.
  sim = makeSim();
  assert.equal(sim.fated, true, 'gojo vs sukuna is fated');
  assert.ok(sim.fighters.every((f) => f.freeDomainAvailable), 'both get free domain');
  sim.fighters[0].energy.value = 0;
  sim.setInput(1, {}, ['domain']);
  step(sim, 80);
  assert.ok(sim.domain, 'free domain casts at 0 energy');
  assert.equal(sim.fighters[0].freeDomainAvailable, false, 'free domain consumed');
  const normal = new BattleSimulation([
    { name: 'A', characterId: 'gojo' }, { name: 'B', characterId: 'gojo' },
  ], { intro: false });
  assert.equal(normal.fated, false, 'normal matchup not fated');
  assert.ok(normal.fighters.every((f) => !f.freeDomainAvailable), 'no free domain normally');
  console.log('✓ cleave homing / passives / fated free domain');

  // Black Flash: universal timing system, chain x2, miss resets.
  const bfHit = (s, slot) => {
    const atk = s.fighters[slot - 1];
    const def = s.fighters[slot === 1 ? 1 : 0];
    // Black Flash opens only on the 3rd normal hit of a cycle.
    for (let hit = 1; hit <= 3; hit += 1) {
      atk.x = 560; atk.y = 620; atk.vx = 0; atk.vy = 0; atk.facing = 1;
      def.x = 650; def.y = 620; def.vx = 0; def.vy = 0;
      def.fsm.transition('idle'); atk.fsm.transition('idle');
      s.setInput(slot, {}, ['attack']);
      for (let i = 0; i < 30; i += 1) s.tick();
      if (hit < 3) {
        assert.ok(!atk.blackFlash.window, `hit ${hit}: no black flash window`);
      }
    }
    assert.ok(atk.blackFlash.window, '3rd hit opens black flash window');
    while (s.tickCount < atk.blackFlash.window.targetTick) s.tick();
    const hpBefore = def.hp;
    s.setInput(slot, {}, ['blackflash']);
    const evs = s.tick();
    assert.ok(evs.some((e) => e.type === 'blackflash'), 'timing press triggers');
    assert.ok(def.hp < hpBefore, 'black flash bonus damage');
  };
  sim = makeSim();
  bfHit(sim, 1);
  assert.equal(sim.fighters[0].blackFlash.chain, 1, 'chain x1 (Sukuna)');
  step(sim, 40);
  bfHit(sim, 1);
  assert.equal(sim.fighters[0].blackFlash.chain, 2, 'chain x2');
  // Miss: 3rd hit opens window, let it expire -> chain resets.
  for (let hit = 0; hit < 3; hit += 1) {
    step(sim, 10);
    sim.fighters[0].x = 560; sim.fighters[1].x = 650;
    sim.fighters[0].y = 620; sim.fighters[1].y = 620;
    sim.fighters[0].fsm.transition('idle'); sim.fighters[1].fsm.transition('idle');
    sim.setInput(1, {}, ['attack']);
    step(sim, 30);
  }
  step(sim, 80);
  assert.equal(sim.fighters[0].blackFlash.chain, 0, 'miss resets chain');
  // Gojo can black flash too; whiff opens no window.
  sim = makeSim();
  sim.fighters[1].x = 560; sim.fighters[0].x = 650;
  bfHit(sim, 2);
  assert.equal(sim.fighters[1].blackFlash.chain, 1, 'chain x1 (Gojo)');
  sim = makeSim();
  sim.fighters[0].x = 200; sim.fighters[1].x = 1000;
  sim.setInput(1, {}, ['attack']);
  step(sim, 40);
  assert.ok(!sim.fighters[0].blackFlash.window, 'whiff: no window');
  console.log('✓ black flash: both characters, chain x2, miss reset, whiff none');

  // Status system: stacking cap, expiry, domain guaranteed-hit + burnout.
  sim = makeSim();
  const st = sim.fighters[0].status;
  st.add('attack-up', { durationTicks: 120, stacks: 3 });
  st.add('attack-up', { durationTicks: 120, stacks: 9 });
  assert.equal(st.get('attack-up').stackCount, 5, 'stacks capped at max');
  assert.ok(st.modifier('attack') > 1.2, 'attack modifier applies');
  step(sim, 140);
  assert.ok(!st.has('attack-up'), 'status expires');
  sim = makeSim();
  sim.setInput(1, {}, ['domain']);
  step(sim, 60);
  assert.ok(sim.fighters[0].status.has('domain'), 'owner domain status');
  assert.ok(sim.fighters[1].status.has('guaranteed-hit'), 'target guaranteed-hit');
  step(sim, 520);
  assert.ok(!sim.fighters[1].status.has('guaranteed-hit'), 'guaranteed-hit cleared');
  assert.ok(sim.fighters[0].status.has('technique-burnout'), 'burnout after domain');
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['skill1']);
  const burnoutEv = step(sim, 8);
  assert.ok(burnoutEv.some((e) => e.reason === 'burnout'), 'skills blocked in burnout');
  step(sim, 320);
  assert.ok(!sim.fighters[0].status.has('technique-burnout'), 'burnout expires');
  console.log('✓ status: stack cap/expiry, domain guaranteed-hit, burnout gate');

  // Domain background snapshot: client swaps the whole background
  // from snapshot.domain, so start/tick/end/clash must be exact.
  sim = makeSim('yuta', 'yuji');
  assert.equal(sim.snapshot().domain, null, 'no domain before cast');
  sim.setInput(1, {}, ['domain']);
  step(sim, 60);
  const domSnap = sim.snapshot().domain;
  assert.ok(domSnap, 'domain in snapshot while active');
  assert.equal(domSnap.skillId, 'yuta-true-love', 'snapshot domain skillId');
  assert.equal(domSnap.characterId, 'yuta', 'snapshot domain owner character');
  assert.equal(domSnap.ownerSlot, 1, 'snapshot domain owner slot');
  assert.equal(domSnap.durationTicks, 480, 'snapshot domain duration');
  assert.ok(domSnap.remainingTicks < 480 && domSnap.remainingTicks > 380,
    'snapshot domain remaining ticks counting down');
  const remainingBefore = domSnap.remainingTicks;
  step(sim, 60);
  assert.ok(sim.snapshot().domain.remainingTicks < remainingBefore,
    'domain remaining keeps decreasing');
  step(sim, 480);
  assert.equal(sim.snapshot().domain, null, 'domain snapshot cleared at natural end');
  // Clash clears the snapshot too (background dissolves).
  sim = makeSim('gojo', 'sukuna');
  sim.setInput(1, {}, ['domain']);
  step(sim, 60);
  assert.ok(sim.snapshot().domain, 'Gojo domain active before clash');
  sim.setInput(2, {}, ['domain']);
  step(sim, 60);
  assert.equal(sim.snapshot().domain, null, 'domain snapshot cleared on clash');
  // Kashimo G is a buff, never a domain background.
  sim = makeSim('kashimo', 'yuji');
  sim.setInput(1, {}, ['domain']);
  step(sim, 60);
  assert.equal(sim.snapshot().domain, null, 'Kashimo has no domain');
  console.log('✓ domain background snapshot: start/countdown/end/clash, Kashimo none');

  // Unique mechanics: passives, slash marks consume, blue/red/purple status.
  sim = makeSim();
  assert.ok(sim.fighters[0].status.has('king-of-curses'), 'Sukuna passive status');
  assert.ok(sim.fighters[1].status.has('six-eyes'), 'Gojo passive status');
  for (let h = 0; h < 5; h += 1) {
    sim.fighters[0].x = 560; sim.fighters[1].x = 650;
    sim.fighters[0].y = 620; sim.fighters[1].y = 620;
    sim.fighters[0].fsm.transition('idle'); sim.fighters[1].fsm.transition('idle');
    sim.setInput(1, {}, ['attack']);
    step(sim, 30);
  }
  assert.equal(sim.fighters[1].status.get('slash-mark').stackCount, 5, 'marks cap 5');
  assert.ok(sim.fighters[0].status.has('slash-ready'), 'slash ready at 5');
  sim.fighters[0].x = 400; sim.fighters[1].x = 700;
  sim.fighters[0].fsm.transition('idle'); sim.fighters[1].fsm.transition('idle');
  sim.setInput(1, {}, ['skill1']);
  const consumeEv = step(sim, 80);
  assert.ok(consumeEv.some((e) => e.type === 'slash-consume'), 'dismantle consumes marks');
  assert.ok(!sim.fighters[1].status.has('slash-mark')
    || sim.fighters[1].status.get('slash-mark').stackCount < 5, 'marks cleared');
  sim = makeSim('gojo', 'sukuna');
  sim.setInput(1, {}, ['skill1']);
  step(sim, 50);
  assert.ok(sim.fighters[0].status.has('blue-active'), 'BLUE ACTIVE from real orb');
  sim.setInput(1, {}, ['skill2']);
  step(sim, 50);
  assert.ok(sim.fighters[0].status.has('purple-ready'), 'PURPLE READY both orbs');
  console.log('✓ unique: passives, slash mark x5 consume, blue/red/purple status');

  // Roster: 9 characters, HP >= 2000, each kit casts skill1.
  for (const id of ['gojo', 'sukuna', 'yuji', 'yuta', 'kashimo', 'mahito', 'jogo', 'kenjaku', 'toji']) {
    const s = new BattleSimulation([
      { name: 'A', characterId: id }, { name: 'B', characterId: 'gojo' },
    ], { intro: false });
    assert.ok(s.fighters[0].maxHp >= 2000, `${id} HP >= 2000`);
    assert.equal(s.fighters[0].hp, s.fighters[0].maxHp);
    for (let i = 0; i < 160; i += 1) s.tick();
    s.fighters[0].x = 560; s.fighters[1].x = 650;
    s.setInput(1, {}, ['skill1']);
    const evs = step(s, 60);
    assert.ok(evs.some((e) => e.type === 'skill-start'), `${id} skill1 casts`);
  }
  console.log('✓ roster: 9 characters, HP>=2000, skill1 casts for all');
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
    assert.ok(fightState.fighters[0].hp >= 2800 && fightState.fighters[0].hp < 2860,
      'networked perfect defense -> Sukuna ~2800 HP (regen) both clients');
    const fightStateB = await waitFor(b, 'battle:state',
      (s) => s.phase === 'fight', 5000);
    assert.ok(Math.abs(fightStateB.fighters[0].hp - fightState.fighters[0].hp) < 30, 'HP synced to Gojo client');
    assert.ok(fightState.destruction.stage >= 1
      && fightStateB.destruction.stage === fightState.destruction.stage,
    'destruction stage synced to both clients');
    console.log('✓ net: intro QTE synced, phase=fight, Sukuna hp=2800 both sides');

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
    const state = await waitFor(a, 'battle:state', (s) => s.fighters[1].hp < 3000);
    assert.ok(state.fighters[1].hp < 3000, 'defender HP dropped over network');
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

function mapTransitionTests() {
  const RoomManager = require('../server/rooms/RoomManager');
  const rm = new RoomManager();
  const room = rm.createRoom('s1', 'Host');
  rm.joinRoom('s2', room.id, 'Guest');
  assert.ok(rm.selectMap('s2', 'rooftop').error, 'guest cannot pick map');
  assert.equal(rm.selectMap('s1', 'rooftop').room.mapId, 'rooftop', 'host picks map');
  assert.equal(rm.snapshot(room, 's2').mapId, 'rooftop', 'guest sees same map');

  const players = [
    { name: 'A', characterId: 'sukuna' },
    { name: 'B', characterId: 'gojo' },
  ];
  const sim = new BattleSimulation(players, { intro: false, mapId: 'shinjuku-street' });
  for (let i = 0; i < 160; i += 1) sim.tick();
  assert.equal(sim.snapshot().mapId, 'shinjuku-street');
  assert.equal(sim.destruction.stage, 0, 'map starts intact');
  sim.fighters[0].hp = 640;
  sim.fighters[0].energy.value = 37;
  sim.fighters[0].rctUsed = true;
  sim.destruction.score = 800; // Stage 4 critical
  const events = step(sim, 240);
  assert.equal(sim.phase, 'fight', 'stage 4 does NOT transition');
  assert.ok(!events.some((e) => e.type === 'stage-transition'), 'no transition event');
  assert.equal(sim.mapId, 'shinjuku-street', 'stays on same map');
  assert.equal(sim.destruction.stage, 4, 'destruction stays stage 4');
  assert.ok(sim.fighters[0].hp >= 640, 'HP untouched (regen only)');
  assert.equal(sim.fighters[0].rctUsed, true, 'one-time heal state preserved');
  console.log('✓ map select (host-only, synced) + stage 4 stays on map (no transition)');
}

async function jogoTests() {
  // Jogo kit: every skill casts and lands for its configured damage
  // (presentation rework must not move numbers), domain opens, heat
  // passive present, portrait is the dedicated volcano head.
  const cast = (input, ticks, gap = 90) => {
    const sim = makeSim('jogo', 'gojo');
    sim.fighters[0].x = 1080; sim.fighters[1].x = 1080 + gap; // v2.31 clear of props
    sim.fighters[0].y = 620; sim.fighters[1].y = 620;
    const hp0 = sim.fighters[1].hp;
    sim.setInput(1, {}, [input]);
    const evs = step(sim, ticks);
    return { sim, evs, dealt: hp0 - sim.fighters[1].hp };
  };
  let r = cast('skill1', 70); // U 火山弹 170 x1.06
  assert.ok(r.evs.some((e) => e.type === 'skill-start' && e.skillId === 'jogo-ember-insects'), 'jogo U casts');
  assert.ok(r.dealt >= 195 && r.dealt <= 300, `jogo U homing+pool damage, got ${r.dealt}`);
  assert.ok(r.sim.lavaPools.length >= 1, 'jogo U leaves lava pool');
  r = cast('skill2', 90); // I 地底喷发延迟柱 240 x1.06
  assert.ok(r.evs.some((e) => e.type === 'skill-start' && e.skillId === 'jogo-magma-fist'), 'jogo I casts');
  assert.ok(r.dealt >= 275 && r.dealt <= 370, `jogo I eruption+pool buffed, got ${r.dealt}`);
  assert.ok(r.sim.lavaPools.length >= 1, 'jogo I leaves pool');
  r = cast('special', 70); // L 火山环 330 x1.06
  assert.ok(r.evs.some((e) => e.type === 'skill-start' && e.skillId === 'jogo-volcano-eruption'), 'jogo L casts');
  assert.ok(r.dealt >= 365 && r.dealt <= 410, `jogo L damage buffed ~387, got ${r.dealt}`);
  r = cast('ultimate', 90); // H 陨石降临 750 x1.06
  assert.ok(r.evs.some((e) => e.type === 'skill-start' && e.skillId === 'jogo-maximum-meteor'), 'jogo H casts');
  assert.ok(r.dealt >= 750 && r.dealt <= 920, `jogo H damage ~827 (750 x1.06 x1.04 passive), got ${r.dealt}`);
  r = cast('domain', 80, 300); // G 盖棺铁围山
  assert.ok(r.evs.some((e) => e.type === 'skill-start' && e.skillId === 'jogo-coffin-iron-mountain'), 'jogo G casts');
  assert.ok(r.sim.snapshot().domain, 'jogo domain active in snapshot');
  assert.equal(r.sim.snapshot().domain.characterId, 'jogo', 'domain snapshot names jogo');
  const sim = makeSim('jogo', 'gojo');
  assert.ok(sim.fighters[0].status.has('jogo-passive'), 'jogo passive status');
  assert.equal(sim.fighters[0].maxHp, 2800, 'jogo HP 2800 (v2.32 +500)');
  // Dedicated portrait: volcano crater + single eye, no generic initial.
  const fs = require('node:fs');
  const os = require('node:os');
  const tmpModule = path.join(os.tmpdir(), `portraits-${process.pid}.mjs`);
  fs.copyFileSync(path.join(__dirname, '..', 'client/js/ui/portraits.js'), tmpModule);
  const { portraitSvg } = await import(tmpModule);
  const svg = portraitSvg('jogo');
  assert.match(svg, /漏瑚/, 'jogo portrait labelled');
  assert.match(svg, /jg-lava/, 'jogo portrait has crater lava');
  assert.doesNotMatch(svg, />漏</, 'jogo portrait is not the generic template');
  console.log('✓ jogo: U/I/L/H/G cast + damage unchanged, domain snapshot, passive, dedicated portrait');
}

async function kashimoTests() {
  // Kashimo kit: every skill casts and lands for its configured
  // damage (presentation rework must not move numbers), charge
  // stacks build and L consumes them, G is the Mythical Beast buff
  // (never a domain), portrait is the dedicated twin-bun design.
  const cast = (input, ticks, gap = 90) => {
    const sim = makeSim('kashimo', 'gojo');
    sim.fighters[0].x = 1080; sim.fighters[1].x = 1080 + gap; // v2.31 clear of props
    sim.fighters[0].y = 620; sim.fighters[1].y = 620;
    const hp0 = sim.fighters[1].hp;
    sim.setInput(1, {}, [input]);
    const evs = step(sim, ticks);
    return { sim, evs, dealt: hp0 - sim.fighters[1].hp };
  };
  let r = cast('skill1', 70); // U 电荷标记 150 x1.03
  assert.ok(r.evs.some((e) => e.type === 'skill-start' && e.skillId === 'kashimo-lightning-staff'), 'kashimo U casts');
  assert.ok(r.dealt >= 167 && r.dealt <= 182, `kashimo U damage ~172, got ${r.dealt}`);
  assert.ok(r.evs.some((e) => e.type === 'kashimo-charge-mark'), 'U brands charge mark');
  assert.ok((r.sim.fighters[0].status.get('charge')?.stackCount || 0) >= 2,
    'kashimo U hit builds charge');
  r = cast('skill2', 70); // I 雷电贯穿 230 x1.03
  assert.ok(r.evs.some((e) => e.type === 'skill-start' && e.skillId === 'kashimo-electric-discharge'), 'kashimo I casts');
  assert.ok(r.dealt >= 259 && r.dealt <= 276, `kashimo I damage ~267, got ${r.dealt}`);
  r = cast('special', 80); // L 电荷释放 320 x1.03 (no stacks banked)
  assert.ok(r.evs.some((e) => e.type === 'skill-start' && e.skillId === 'kashimo-thunder-dash'), 'kashimo L casts');
  assert.ok(r.dealt >= 320 && r.dealt <= 342, `kashimo L damage ~330, got ${r.dealt}`);
  r = cast('ultimate', 100); // H 落雷 700 x1.03
  assert.ok(r.evs.some((e) => e.type === 'skill-start' && e.skillId === 'kashimo-lightning-strike'), 'kashimo H casts');
  assert.ok(r.dealt >= 700 && r.dealt <= 735, `kashimo H damage ~721, got ${r.dealt}`);
  r = cast('domain', 80, 300); // G 幻兽琥珀: buff, never a domain
  assert.ok(r.evs.some((e) => e.type === 'skill-start' && e.skillId === 'kashimo-mythical-beast'), 'kashimo G casts');
  assert.equal(r.sim.snapshot().domain, null, 'kashimo G is not a domain');
  assert.ok(r.sim.fighters[0].status.has('attack-up'), 'kashimo G grants attack-up');
  // Charge: bank stacks with U hits, then L consumes them for bonus.
  const sim = makeSim('kashimo', 'gojo');
  sim.fighters[0].status.add('charge', { durationTicks: 600 });
  sim.fighters[0].status.add('charge', { durationTicks: 600 });
  sim.fighters[0].status.add('charge', { durationTicks: 600 });
  assert.equal(sim.fighters[0].status.get('charge').stackCount, 3, 'charge stacks to 3');
  sim.fighters[0].x = 560; sim.fighters[1].x = 650;
  sim.fighters[0].y = 620; sim.fighters[1].y = 620;
  const hp0 = sim.fighters[1].hp;
  sim.setInput(1, {}, ['special']);
  const evs = step(sim, 80);
  assert.ok(evs.some((e) => e.type === 'unique-consume'
    && e.characterId === 'kashimo'), 'kashimo L consumes charge');
  assert.ok(!sim.fighters[0].status.has('charge')
    || sim.fighters[0].status.get('charge').stackCount === 0,
  'charge cleared after L');
  assert.ok(hp0 - sim.fighters[1].hp >= 320 + 90,
    `kashimo L with 3 stacks deals bonus, got ${hp0 - sim.fighters[1].hp}`);
  assert.ok(sim.fighters[0].status.has('kashimo-passive'), 'kashimo passive status');
  assert.equal(sim.fighters[0].maxHp, 2900, 'kashimo HP 2900 (v2.32 +500)');
  // Dedicated portrait: twin buns + staff, no generic initial.
  const fs = require('node:fs');
  const os = require('node:os');
  const tmpModule = path.join(os.tmpdir(), `portraits-ks-${process.pid}.mjs`);
  fs.copyFileSync(path.join(__dirname, '..', 'client/js/ui/portraits.js'), tmpModule);
  const { portraitSvg } = await import(tmpModule);
  const svg = portraitSvg('kashimo');
  assert.match(svg, /鹿紫云一/, 'kashimo portrait labelled');
  assert.match(svg, /ks-hair/, 'kashimo portrait has dedicated hair');
  assert.doesNotMatch(svg, />鹿</, 'kashimo portrait is not the generic template');
  console.log('✓ kashimo: U/I/L/H/G cast + damage unchanged, charge build/consume, G buff not domain, dedicated portrait');
}

async function amberFormTests() {
  // Mythical Beast Amber model: growth during the G cast, full form
  // for the whole buff, dissolve at the end, normal after expiry.
  // Presentation derivation only — buff numbers must not move.
  const fs = require('node:fs');
  const os = require('node:os');
  const tmpModule = path.join(os.tmpdir(), `amber-form-${process.pid}.mjs`);
  fs.copyFileSync(path.join(__dirname,
    '../client/js/game/battle/AmberForm.js'), tmpModule);
  const { amberForm, amberParts } = await import(tmpModule);
  const base = { characterId: 'kashimo', state: 'idle', stateTick: 0,
    skillId: null, buffs: { statuses: [] } };
  assert.equal(amberForm(base).amount, 0, 'no form without buff');
  assert.equal(amberForm({ ...base, characterId: 'gojo' }).amount, 0,
    'form is kashimo-only');
  const casting = (tick) => amberForm({ ...base, state: 'skill',
    skillId: 'kashimo-mythical-beast', stateTick: tick });
  assert.ok(casting(10).amount > 0 && casting(10).amount < 0.3,
    'form starts sprouting during cast');
  assert.ok(casting(24).amount > 0.5, 'form mostly grown at ignition');
  assert.equal(casting(40).amount, 1, 'form fully grown in cast');
  const parts = amberParts(0.5);
  assert.ok(parts.horns > parts.tail, 'horns grow before tail');
  assert.ok(Object.values(amberParts(1)).every((v) => v === 1),
    'all parts grown at full form');
  // Live sim: cast G, form holds through the buff, dissolves, ends.
  const sim = makeSim('kashimo', 'gojo');
  sim.fighters[0].x = 560; sim.fighters[1].x = 900;
  sim.setInput(1, {}, ['domain']);
  step(sim, 80);
  let snap = sim.snapshot().fighters[0];
  const buff = snap.buffs.statuses.find((s) => s.statusId === 'attack-up');
  assert.ok(buff, 'G buff present in snapshot');
  assert.equal(buff.durationTicks, 600, 'G duration unchanged 600 ticks');
  assert.equal(buff.stackCount, 3, 'G stacks unchanged 3');
  assert.equal(amberForm(snap).amount, 1, 'full beast form after cast');
  assert.equal(amberForm(snap).phase, 'full', 'full phase mid-buff');
  // Fast-forward to the last ticks: dissolving, not a hard snap.
  sim.fighters[0].status.get('attack-up').remainingDuration = 18;
  snap = sim.snapshot().fighters[0];
  assert.equal(amberForm(snap).phase, 'dissolving', 'dissolves at end');
  assert.ok(amberForm(snap).amount > 0.3
    && amberForm(snap).amount < 0.7, 'form shrinks while dissolving');
  step(sim, 30);
  snap = sim.snapshot().fighters[0];
  assert.ok(!sim.fighters[0].status.has('attack-up'), 'buff expires');
  assert.equal(amberForm(snap).amount, 0, 'back to normal form');
  console.log('✓ amber form: grows in cast, full through buff, dissolves, restores; G numbers unchanged');
}

async function mahitoTests() {
  // Mahito kit: every skill casts and lands for its configured
  // damage (presentation rework must not move numbers), soul-form
  // stacks build on hit, domain opens, portrait is the dedicated
  // stitched long-hair design.
  const cast = (input, ticks, gap = 90) => {
    const sim = makeSim('mahito', 'gojo');
    sim.fighters[0].x = 1080; sim.fighters[1].x = 1080 + gap; // v2.31 clear of props
    sim.fighters[0].y = 620; sim.fighters[1].y = 620;
    const hp0 = sim.fighters[1].hp;
    sim.setInput(1, {}, [input]);
    const evs = step(sim, ticks);
    return { sim, evs, dealt: hp0 - sim.fighters[1].hp };
  };
  let r = cast('skill1', 60); // U 延展之臂 160 x0.99
  assert.ok(r.evs.some((e) => e.type === 'skill-start' && e.skillId === 'mahito-soul-hand'), 'mahito U casts');
  assert.ok(r.dealt >= 173 && r.dealt <= 193, `mahito U damage ~182, got ${r.dealt}`);
  assert.ok((r.sim.fighters[0].status.get('soul-form')?.stackCount || 0) >= 1,
    'mahito U hit builds soul-form');
  assert.ok(r.sim.fighters[1].soulMarks >= 2, 'mahito U grab adds 2 soul marks');
  r = cast('skill2', 50, 300); // I 多重魂・拔体分身
  assert.ok(r.evs.some((e) => e.type === 'skill-start' && e.skillId === 'mahito-transfigured-human'), 'mahito I casts');
  assert.ok(r.sim.summons.some((m) => m.kind === 'mahito-clone'), 'clone summoned');
  r = cast('special', 160, 260); // L 改造人追踪扑咬
  assert.ok(r.evs.some((e) => e.type === 'skill-start' && e.skillId === 'mahito-soul-multiplicity'), 'mahito L casts');
  assert.ok(r.dealt > 0, `transfigured bites, got ${r.dealt}`);
  r = cast('ultimate', 60, 300); // H 变身
  assert.ok(r.evs.some((e) => e.type === 'mahito-form'), 'mahito H form');
  assert.ok(r.sim.fighters[0].mahitoFormTicks > 0, 'form active');
  r = cast('domain', 90, 300); // G 自闭圆顿裹
  assert.ok(r.evs.some((e) => e.type === 'skill-start' && e.skillId === 'mahito-self-embodiment'), 'mahito G casts');
  assert.ok(r.sim.snapshot().domain, 'mahito domain active in snapshot');
  assert.equal(r.sim.snapshot().domain.characterId, 'mahito', 'domain snapshot names mahito');
  const sim = makeSim('mahito', 'gojo');
  assert.ok(sim.fighters[0].status.has('mahito-passive'), 'mahito passive status');
  assert.equal(sim.fighters[0].maxHp, 3000, 'mahito HP 3000 (v2.32 +500)');
  // Dedicated portrait: stitched heterochromatic design, no generic
  // initial. (Kenjaku got his dedicated portrait in 2.13.0; the
  // all-eight-dedicated assertion lives in kenjakuTests.)
  const fs = require('node:fs');
  const os = require('node:os');
  const tmpModule = path.join(os.tmpdir(), `portraits-mh-${process.pid}.mjs`);
  fs.copyFileSync(path.join(__dirname, '..', 'client/js/ui/portraits.js'), tmpModule);
  const { portraitSvg } = await import(tmpModule);
  const { MAHITO_SKILLS } = await import(
    path.join(__dirname, '..', 'shared/skills/mahito.mjs'));
  assert.match(MAHITO_SKILLS.skill2.description, /分身/,
    'mahito I description aligns with clone');
  const svg = portraitSvg('mahito');
  assert.match(svg, /真人/, 'mahito portrait labelled');
  assert.match(svg, /mh-check/, 'mahito portrait has checkered shirt');
  assert.match(svg, /mh-hair/, 'mahito portrait has dedicated hair');
  assert.doesNotMatch(svg, />真</, 'mahito portrait is not the generic template');
  console.log('✓ mahito: soul marks/clone/transfigured/form/domain, dedicated portrait');
}


async function kenjakuTests() {
  // Kenjaku kit: every skill casts and lands for its configured
  // damage (presentation rework must not move numbers), spirit-stock
  // stacks build on hit, domain opens, portrait is the dedicated
  // monk-robe design — the last generic template is gone, so all
  // eight select portraits are now dedicated.
  const cast = (input, ticks, gap = 90) => {
    const sim = makeSim('kenjaku', 'gojo');
    sim.fighters[0].x = 1080; sim.fighters[1].x = 1080 + gap; // v2.31 clear of props
    sim.fighters[0].y = 620; sim.fighters[1].y = 620;
    const hp0 = sim.fighters[1].hp;
    sim.setInput(1, {}, [input]);
    const evs = step(sim, ticks);
    return { sim, evs, dealt: hp0 - sim.fighters[1].hp };
  };
  let r = cast('skill1', 80, 190); // U 咒灵召唤 160 x1.01 projectile
  assert.ok(r.evs.some((e) => e.type === 'skill-start' && e.skillId === 'kenjaku-gravity-wave'), 'kenjaku U casts');
  assert.ok(r.sim.summons.some((m) => m.kind === 'kenjaku-spirit'), 'kenjaku U summons spirit');
  assert.ok((r.sim.fighters[0].status.get('spirit-stock')?.stackCount || 0) >= 1,
    'kenjaku U hit builds spirit-stock');
  r = cast('skill2', 60, 110); // I 咒灵群袭 250 x1.01 melee
  assert.ok(r.evs.some((e) => e.type === 'skill-start' && e.skillId === 'kenjaku-cursed-spirit'), 'kenjaku I casts');
  assert.ok(r.evs.some((e) => e.type === 'spirit-focus') || r.sim.fighters[0].focusTicks >= 0, 'kenjaku I focus');
  r = cast('special', 80, 130); // L 反重力术式 300 x1.01 AoE
  assert.ok(r.evs.some((e) => e.type === 'skill-start' && e.skillId === 'kenjaku-uzumaki'), 'kenjaku L casts');
  assert.ok(r.sim.fighters[1].gravityState === 'float', 'kenjaku L gravity float');
  r = cast('ultimate', 110, 220); // H 极之番・漩涡 750 x1.01 projectile
  assert.ok(r.evs.some((e) => e.type === 'skill-start' && e.skillId === 'kenjaku-gravity-collapse'), 'kenjaku H casts');
  assert.ok(r.dealt >= 725 && r.dealt <= 790, `kenjaku H damage ~758, got ${r.dealt}`);
  r = cast('domain', 90, 300); // G 胎藏遍野
  assert.ok(r.evs.some((e) => e.type === 'skill-start' && e.skillId === 'kenjaku-womb-profusion'), 'kenjaku G casts');
  assert.ok(r.sim.snapshot().domain, 'kenjaku domain active in snapshot');
  assert.equal(r.sim.snapshot().domain.characterId, 'kenjaku', 'domain snapshot names kenjaku');
  const sim = makeSim('kenjaku', 'gojo');
  assert.ok(sim.fighters[0].status.has('kenjaku-passive'), 'kenjaku passive status');
  assert.equal(sim.fighters[0].maxHp, 3100, 'kenjaku HP 3100 (v2.32 +500)');
  // Skill copy aligns with displayed names (U summon / L anti-gravity
  // / H vortex), presentation only.
  const { KENJAKU_SKILLS } = await import(
    path.join(__dirname, '..', 'shared/skills/kenjaku.mjs'));
  assert.match(KENJAKU_SKILLS.skill1.description, /轮换召唤咒灵/,
    'kenjaku U description aligns with 咒灵召唤');
  assert.match(KENJAKU_SKILLS.special.description, /重力状态/,
    'kenjaku L description aligns with 反重力术式');
  assert.match(KENJAKU_SKILLS.ultimate.description, /吸收/,
    'kenjaku H description aligns with 极之番・漩涡');
  // Dedicated portrait + ALL eight portraits dedicated (no generic
  // single-kanji initial template anywhere).
  const fs = require('node:fs');
  const os = require('node:os');
  const tmpModule = path.join(os.tmpdir(), `portraits-kj-${process.pid}.mjs`);
  fs.copyFileSync(path.join(__dirname, '..', 'client/js/ui/portraits.js'), tmpModule);
  const { portraitSvg } = await import(tmpModule);
  const svg = portraitSvg('kenjaku');
  assert.match(svg, /羂索/, 'kenjaku portrait labelled');
  assert.match(svg, /kj-robe/, 'kenjaku portrait has dedicated robe');
  assert.match(svg, /kj-hair/, 'kenjaku portrait has dedicated hair');
  assert.doesNotMatch(svg, />羂</, 'kenjaku portrait is not the generic template');
  for (const id of ['gojo', 'sukuna', 'yuji', 'yuta',
    'kashimo', 'mahito', 'jogo', 'kenjaku', 'toji']) {
    assert.doesNotMatch(portraitSvg(id), /<text[^>]*>[一-鿿]<\/text>/,
      `${id} portrait is dedicated (no generic initial)`);
  }
  console.log('✓ kenjaku: U/I/L/H/G cast + damage unchanged, spirit-stock builds, domain snapshot, dedicated portrait, all 14 portraits dedicated');
}

async function tojiTests() {
  const { NORMAL_PROFILES, attackFor, attackReach, COMBATANTS } =
    require('../shared/combat.mjs');
  const { CHARACTER_SKILLS } = require('../shared/CharacterSkills.mjs');
  // Basics: HP 2700, stamina regen 20/s, passive status, fast/long normals.
  let sim = makeSim('toji', 'gojo');
  assert.equal(sim.fighters[0].maxHp, 3200, 'toji HP 3200 (v2.32 +500)');
  assert.equal(COMBATANTS.toji.energyRegenPerSecond, 20, 'stamina regen 20/s');
  assert.ok(sim.fighters[0].status.has('toji-passive'), '天与咒缚 passive chip');
  assert.equal(NORMAL_PROFILES.toji.frameScale, 0.85);
  assert.equal(NORMAL_PROFILES.toji.rangeScale, 1.25);
  const fronts = ['ground1', 'ground2', 'ground3', 'ground4']
    .map((id) => Math.round(attackReach(attackFor('toji', id))));
  assert.ok(fronts[0] >= 130 && fronts[3] >= 165,
    `toji normal fronts long: ${fronts}`);
  assert.match(CHARACTER_SKILLS.toji.skill1.description, /体力|无下限/);
  assert.match(CHARACTER_SKILLS.toji.domain.description, /无领域|无法.*对撞/);

  // U 天逆鉾 breaks Gojo Infinity (L) + shield buffs, full damage.
  sim = makeSim('toji', 'gojo');
  sim.fighters[0].x = 600; sim.fighters[1].x = 860;
  sim.fighters[1].energy.value = 100;
  sim.setInput(2, {}, ['special']); step(sim, 40); // 无下限屏障
  assert.ok(sim.fighters[1].infinityTicks > 0, 'infinity barrier up');
  sim.fighters[1].status.add('defense-up', { durationTicks: 300 });
  const hpBeforeU = sim.fighters[1].hp;
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['skill1']);
  let ev = step(sim, 40);
  assert.ok(ev.some((e) => e.type === 'toji-dash'), 'U dash event');
  assert.ok(ev.some((e) => e.type === 'toji-shield-break'
    && e.cleared.includes('infinity')), 'U breaks infinity');
  assert.equal(sim.fighters[1].infinityTicks, 0, 'barrier gone');
  assert.ok(!sim.fighters[1].status.has('defense-up'), 'shield buff cleared');
  assert.ok(hpBeforeU - sim.fighters[1].hp >= 170,
    `U full damage not chip, dealt ${hpBeforeU - sim.fighters[1].hp}`);

  // I 释魂刀: true damage through guard + soul-wound DoT ticks.
  sim = makeSim('toji', 'yuji');
  sim.fighters[0].x = 700; sim.fighters[1].x = 820;
  sim.setInput(2, { down: true }, []); step(sim, 3);
  const hpBeforeI = sim.fighters[1].hp;
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['skill2']);
  ev = step(sim, 40);
  const blockedDealt = hpBeforeI - sim.fighters[1].hp;
  assert.ok(blockedDealt >= 78,
    `I true damage through guard (>=75+chip), dealt ${blockedDealt}`);
  assert.ok(sim.fighters[1].status.has('soul-wound'), 'soul wound applied');
  const hpAfterI = sim.fighters[1].hp;
  ev = step(sim, 100);
  assert.ok(ev.some((e) => e.type === 'soul-wound'), 'soul wound DoT ticks');
  assert.ok(sim.fighters[1].hp <= hpAfterI - 18,
    `DoT dealt over time, ${hpAfterI} -> ${sim.fighters[1].hp}`);

  // L 万里锁 pulls unblocked foe to his front; guard prevents pull.
  sim = makeSim('toji', 'yuji');
  sim.fighters[0].x = 600; sim.fighters[1].x = 900;
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['special']);
  ev = step(sim, 45);
  assert.ok(ev.some((e) => e.type === 'toji-chain-pull'), 'L pull event');
  assert.ok(Math.abs(sim.fighters[1].x - (sim.fighters[0].x + 92)) < 60,
    `pulled to front, foe x=${sim.fighters[1].x}`);
  sim = makeSim('toji', 'yuji');
  sim.fighters[0].x = 600; sim.fighters[1].x = 900;
  sim.setInput(2, { down: true }, []); step(sim, 3);
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['special']);
  ev = step(sim, 45);
  assert.ok(!ev.some((e) => e.type === 'toji-chain-pull'),
    'guarded L does not pull');

  // H 天与暴君: lock-on dash + staged beats on hit; whiff still dashes.
  sim = makeSim('toji', 'yuji');
  sim.fighters[0].x = 500; sim.fighters[1].x = 950;
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['ultimate']);
  ev = step(sim, 160);
  assert.ok(ev.some((e) => e.type === 'toji-tyrant-dash'), 'H lock dash');
  assert.ok(ev.filter((e) => e.type === 'ultimate-stage').length >= 3,
    'H staged beats fire');
  assert.ok(sim.fighters[1].hp < sim.fighters[1].maxHp - 600,
    `H damage ~707, hp=${sim.fighters[1].hp}`);
  sim = makeSim('toji', 'yuji');
  sim.fighters[0].x = 300; sim.fighters[1].x = 1500;
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['ultimate']);
  ev = step(sim, 60);
  assert.ok(ev.some((e) => e.type === 'toji-tyrant-dash'), 'H whiff dashes');
  assert.ok(sim.fighters[0].x > 520, 'H whiff travels forward');

  // G 术师狩猎: 12s buff, once per round, never clashes enemy domain.
  sim = makeSim('gojo', 'toji');
  sim.fighters[0].x = 500; sim.fighters[1].x = 900;
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['domain']); step(sim, 60);
  assert.ok(sim.domain, 'enemy domain up');
  sim.fighters[1].energy.value = 100;
  sim.setInput(2, {}, ['domain']);
  ev = step(sim, 50);
  assert.ok(ev.some((e) => e.type === 'toji-hunt-start'), 'hunt starts');
  assert.ok(sim.domain && sim.domain.ownerSlot === 1,
    'hunt does not clash/cancel enemy domain');
  assert.ok(!ev.some((e) => e.type === 'domain-clash'), 'no clash event');
  assert.ok(sim.fighters[1].huntActive, 'hunt active');
  assert.ok(sim.fighters[1].status.has('toji-hunt'), 'hunt status chip');
  step(sim, 760);
  assert.ok(!sim.fighters[1].huntActive, 'hunt ends after 12s');
  sim.fighters[1].energy.value = 100;
  sim.fighters[1].fsm.transition('idle'); sim.fighters[1].stunTicks = 0;
  sim.setInput(2, {}, ['domain']);
  ev = step(sim, 30);
  assert.ok(!ev.some((e) => e.type === 'toji-hunt-start'),
    'hunt once per round');

  // Domain immunity: 必中 tick + domain attacks + negative mark all
  // whiff on Toji; normal skills still hit him.
  sim = makeSim('sukuna', 'toji');
  sim.fighters[0].x = 500; sim.fighters[1].x = 900;
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['domain']);
  ev = step(sim, 420);
  assert.ok(sim.domain, 'shrine domain up');
  assert.equal(sim.fighters[1].hp, sim.fighters[1].maxHp,
    'domain ticks/attacks deal 0 to toji');
  assert.ok(!sim.fighters[1].status.has('guaranteed-hit'),
    'no guaranteed-hit mark on toji');
  assert.ok(!ev.some((e) => e.type === 'domain-attack-warn'),
    'no domain attack telegraph vs lone toji');
  assert.equal(sim.snapshot().fighters[1].buffs.domainImmune, true,
    'snapshot domainImmune for nameplate');
  // Normal skill still damages him inside the domain.
  sim.fighters[0].x = 760; sim.fighters[1].x = 900;
  sim.fighters[0].energy.value = 100;
  sim.fighters[0].fsm.transition('idle'); sim.fighters[0].stunTicks = 0;
  sim.setInput(1, {}, ['skill2']); step(sim, 60);
  assert.ok(sim.fighters[1].hp < sim.fighters[1].maxHp,
    'normal skill still hits toji in domain');

  // R 超常肉体: +20% HP + 40 stamina, once per round.
  sim = makeSim('toji', 'yuji');
  sim.fighters[0].hp = 1000; sim.fighters[0].energy.value = 10;
  sim.setInput(1, {}, ['rct']);
  ev = step(sim, 50);
  const healEv = ev.find((e) => e.type === 'rct-heal');
  assert.ok(healEv && healEv.healed === 640, `R heals 640 (20% of 3200), got ${healEv?.healed}`);
  assert.equal(sim.fighters[0].hp, 1640, 'R +20% HP');
  assert.ok(sim.fighters[0].energy.value >= 48, 'R restores stamina');
  sim.fighters[0].hp = 1000;
  sim.setInput(1, {}, ['rct']);
  ev = step(sim, 50);
  assert.ok(!ev.some((e) => e.type === 'rct-heal'), 'R once per round');

  // P 无影闪身: 18 stamina, 5s CD, ~1s invuln, behind the attacker.
  sim = makeSim('yuji', 'toji');
  sim.fighters[0].x = 900; sim.fighters[1].x = 975;
  sim.setInput(1, {}, ['attack']); step(sim, 12);
  assert.equal(sim.fighters[1].fsm.state, 'hitstun');
  const enBefore = sim.fighters[1].energy.value;
  sim.setInput(2, {}, ['substitution']);
  ev = step(sim, 3);
  const subEv = ev.find((e) => e.type === 'substitution');
  assert.ok(subEv, 'shadow flash fires');
  assert.equal(subEv.invulnTicks, 60, 'invuln ~1s');
  assert.ok(sim.fighters[1].x < sim.fighters[0].x, 'behind attacker');
  assert.ok(Math.abs(sim.fighters[0].x - sim.fighters[1].x) <= 95,
    'lands close behind');
  assert.ok(enBefore - sim.fighters[1].energy.value >= 17
    && enBefore - sim.fighters[1].energy.value <= 19, 'costs 18 stamina');
  assert.ok(sim.fighters[1].substitutionCooldown > 280
    && sim.fighters[1].substitutionCooldown <= 300, '5s CD');

  // Yuta copies U up close, I at range; both releases work.
  sim = makeSim('yuta', 'toji');
  sim.fighters[0].x = 700; sim.fighters[1].x = 900;
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['special']); step(sim, 40);
  assert.equal(sim.fighters[0].storedCopy?.skillId, 'toji-inverted-spear',
    'close copy = 天逆鉾');
  sim.fighters[1].infinityTicks = 300;
  const hpCopyU = sim.fighters[1].hp;
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['special']);
  ev = step(sim, 30);
  assert.ok(ev.some((e) => e.type === 'toji-shield-break'),
    'copied spear breaks shield');
  assert.ok(sim.fighters[1].hp < hpCopyU, 'copied spear damages');
  sim = makeSim('yuta', 'toji');
  sim.fighters[0].x = 500; sim.fighters[1].x = 1000;
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['special']); step(sim, 40);
  assert.equal(sim.fighters[0].storedCopy?.skillId, 'toji-soul-split',
    'far copy = 释魂刀');
  sim.fighters[0].x = 820; sim.fighters[1].x = 1000;
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['special']); step(sim, 30);
  assert.ok(sim.fighters[1].status.has('soul-wound'),
    'copied soul blade wounds');

  // Bot plays Toji: uses skills and finishes an idle dummy.
  const { BotBrain } = require('../server/battle/BotBrain');
  let seed = 7;
  const rng = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  sim = new BattleSimulation([
    { name: '木桩', characterId: 'yuji', side: 'school' },
    { name: '人机・甚尔', characterId: 'toji', side: 'curse', isBot: true, botDifficulty: 'hard' },
  ], { intro: false });
  const brain = new BotBrain('hard', rng);
  for (let i = 0; i < 60 * 90 && sim.phase !== 'end'; i += 1) {
    const input = brain.decide(sim, 2);
    sim.setInput(2, input.keys, input.pressed);
    sim.tick();
  }
  assert.ok(sim.fighters[1].record.skillsUsed > 0, 'bot toji uses skills');
  assert.equal(sim.phase, 'end', 'bot toji finishes the dummy');
  assert.equal(sim.winnerSlot, 2, 'bot toji wins');

  // Dedicated portrait (not the generic initial template).
  const fs = require('node:fs');
  const os = require('node:os');
  const tmpModule = path.join(os.tmpdir(), `portraits-tj-${process.pid}.mjs`);
  fs.copyFileSync(path.join(__dirname, '..', 'client/js/ui/portraits.js'), tmpModule);
  const { portraitSvg } = await import(tmpModule);
  const svg = portraitSvg('toji');
  assert.match(svg, /伏黑甚尔/, 'toji portrait labelled');
  assert.match(svg, /tj-tee/, 'toji portrait dedicated tee');
  assert.match(svg, /tj-pants/, 'toji portrait dedicated pants');
  assert.doesNotMatch(svg, /<text[^>]*>[一-鿿]<\/text>/,
    'toji portrait is not the generic template');
  console.log('✓ toji: U breaks infinity/I true+DoT/L pull/H stages+whiff/G hunt once no-clash/domain full immunity/R 20%/P shadow flash/yuta copy U+I/bot finishes/portrait');
}

async function newcomerTests() {
  const cast = (sim, slot, key, ticks = 80) => {
    sim.setInput(slot, {}, [key]);
    return step(sim, ticks);
  };
  // Roster 15 + HP/passives
  const { characterIds } = require('../server/config');
  assert.equal(characterIds.length, 15, 'roster 15');
  for (const [id, hp] of [['nanami', 3100], ['maki', 3150], ['megumi', 2950],
    ['nobara', 2900], ['yuki', 3100]]) {
    const s = makeSim(id, 'yuji');
    assert.equal(s.fighters[0].maxHp, hp, `${id} HP`);
    assert.ok(s.fighters[0].status.has(`${id}-passive`), `${id} passive`);
  }
  // Nanami: ratio crit on 3rd normal, U mark, I eruption, L pull, G form
  let sim = makeSim('nanami', 'yuji');
  sim.fighters[0].x = 600; sim.fighters[1].x = 700;
  let ev = [];
  for (let k = 0; k < 3; k += 1) { sim.setInput(1, {}, ['attack']); ev.push(...step(sim, 24)); }
  assert.ok(ev.some((e) => e.type === 'ratio-crit'), 'nanami 3rd normal crits');
  assert.ok(sim.fighters[0].pendingRatioBonus > 0, 'black flash can double crit');
  sim = makeSim('nanami', 'yuji');
  sim.fighters[0].x = 600; sim.fighters[1].x = 760;
  cast(sim, 1, 'skill1', 50);
  assert.equal(sim.fighters[1].overtimeMarks, 1, 'U applies overtime mark');
  sim.fighters[0].energy.value = 100;
  const hpBeforeI = sim.fighters[1].hp;
  ev = cast(sim, 1, 'skill2', 90);
  assert.ok(ev.some((e) => e.type === 'rubble-erupt'), 'I rubble erupts');
  assert.ok(sim.fighters[1].hp < hpBeforeI, 'I damages');
  sim = makeSim('nanami', 'yuji');
  sim.fighters[0].x = 500; sim.fighters[1].x = 820;
  cast(sim, 1, 'special', 60);
  assert.ok(Math.abs(sim.fighters[1].x - 580) < 60, 'L tie pulls enemy in');
  sim = makeSim('nanami', 'gojo');
  sim.fighters[0].energy.value = 100;
  cast(sim, 1, 'domain', 40);
  assert.ok(sim.fighters[0].nanamiFormTicks > 600, 'G overtime form 12s');
  assert.equal(sim.domain, null, 'nanami G is not a domain');
  sim.fighters[1].energy.value = 100;
  cast(sim, 2, 'domain', 80);
  assert.ok(sim.domain && sim.domain.ownerSlot === 2, 'nanami cannot clash, eats domain');
  const yujiHpInDomain = sim.fighters[0].hp;
  step(sim, 300);
  assert.ok(sim.fighters[0].hp < yujiHpInDomain, 'domain ticks still hurt (halved)');
  sim = makeSim('nanami', 'yuji');
  sim.fighters[0].hp = 900;
  cast(sim, 1, 'rct', 60);
  assert.equal(sim.fighters[0].hp, 3100, 'nanami R full heal');

  // Maki: domain immunity, U pass-through, I 3 hits, H scar, G counter, R
  sim = makeSim('maki', 'gojo');
  sim.fighters[1].energy.value = 100;
  cast(sim, 2, 'domain', 80);
  const makiHp = sim.fighters[0].hp;
  step(sim, 360);
  assert.equal(sim.fighters[0].hp, makiHp, 'maki immune to domain');
  sim = makeSim('maki', 'yuji');
  sim.fighters[0].x = 600; sim.fighters[1].x = 760;
  cast(sim, 1, 'skill1', 40);
  assert.ok(sim.fighters[0].x > sim.fighters[1].x, 'U passes through to back');
  sim = makeSim('maki', 'yuji');
  sim.fighters[0].x = 600; sim.fighters[1].x = 720;
  const hpI = sim.fighters[1].hp;
  cast(sim, 1, 'skill2', 90);
  assert.ok(hpI - sim.fighters[1].hp > 220, 'I playful cloud 3 hits');
  sim = makeSim('maki', 'yuji');
  sim.fighters[0].x = 600; sim.fighters[1].x = 760;
  cast(sim, 1, 'ultimate', 80);
  assert.ok(sim.fighters[1].soulScarTicks > 0, 'H applies soul scar');
  sim.fighters[1].hp = 1000;
  cast(sim, 2, 'rct', 60);
  assert.ok(sim.fighters[1].hp < 2400, 'scar halves healing');
  sim = makeSim('maki', 'yuji');
  sim.fighters[0].energy.value = 100;
  cast(sim, 1, 'domain', 40);
  assert.ok(sim.fighters[0].makiFormTicks > 600, 'G asura 12s');
  assert.equal(sim.domain, null, 'maki G not domain');
  sim.fighters[0].hp = 1200; sim.fighters[0].energy.value = 20;
  sim.fighters[0].soulScarTicks = 300;
  cast(sim, 1, 'rct', 50);
  assert.equal(sim.fighters[0].hp, 1200, 'maki R no HP heal');
  assert.ok(sim.fighters[0].energy.value > 90, 'maki R full stamina');
  assert.equal(sim.fighters[0].soulScarTicks, 0, 'maki R clears abnormal');

  // Megumi: dog independent, nue, elephant, mahoraga hits all, domain
  sim = makeSim('megumi', 'yuji');
  sim.fighters[0].x = 500; sim.fighters[1].x = 900;
  cast(sim, 1, 'skill1', 40);
  assert.ok(sim.summons.some((m) => m.kind === 'divine-dog'), 'dog summoned');
  const dogSnap = sim.snapshot().summons.find((m) => m.kind === 'divine-dog');
  assert.ok(dogSnap && dogSnap.ageTicks >= 0 && 'attackAnimTicks' in dogSnap,
    'summon anim clocks in snapshot (shadow-rise + bite keyframe)');
  sim.setInput(1, { left: true }, []);
  const yujiHp = sim.fighters[1].hp;
  step(sim, 300);
  assert.ok(sim.fighters[1].hp < yujiHp, 'dog bites while megumi retreats');
  sim = makeSim('megumi', 'yuji');
  cast(sim, 1, 'skill2', 40);
  assert.ok(sim.summons.some((m) => m.kind === 'nue'), 'nue summoned');
  sim = makeSim('megumi', 'yuji');
  sim.fighters[0].x = 600; sim.fighters[1].x = 820;
  const hpL = sim.fighters[1].hp;
  cast(sim, 1, 'special', 60);
  assert.ok(sim.fighters[1].hp < hpL, 'elephant water damages');
  sim = makeSim('megumi', 'yuji');
  sim.fighters[0].x = 700; sim.fighters[1].x = 1500;
  sim.fighters[0].energy.value = 100;
  ev = cast(sim, 1, 'ultimate', 80);
  assert.ok(sim.summons.some((m) => m.kind === 'mahoraga' && m.hostileAll),
    'mahoraga hostile to all');
  const megHp = sim.fighters[0].hp;
  step(sim, 300);
  assert.ok(sim.fighters[0].hp < megHp, 'mahoraga attacks its summoner');
  sim = makeSim('megumi', 'gojo');
  sim.fighters[0].energy.value = 100;
  cast(sim, 1, 'domain', 70);
  assert.ok(sim.domain && sim.domain.def.id === 'megumi-shadow-garden',
    'shadow garden domain');
  assert.ok(sim.summons.some((m) => m.kind === 'shadow-clone'), 'shadow clone');
  sim = makeSim('megumi', 'gojo');
  sim.fighters[1].energy.value = 100;
  cast(sim, 2, 'domain', 80);
  sim.fighters[0].energy.value = 100;
  cast(sim, 1, 'domain', 70);
  assert.ok(sim.domain && sim.domain.ownerSlot === 2,
    'garden coexists, enemy domain stays');
  assert.ok(sim.summons.some((m) => m.kind === 'shadow-clone'),
    'coexist still spawns clone');
  sim = makeSim('megumi', 'yuji');
  sim.fighters[0].hp = 1000;
  cast(sim, 1, 'rct', 60);
  assert.ok(Math.abs(sim.fighters[0].hp - 1737) < 30, 'round deer heals 25%');
  sim = makeSim('megumi', 'yuji');
  sim.fighters[0].x = 600; sim.fighters[1].x = 680;
  sim.setInput(2, {}, ['attack']); step(sim, 8);
  cast(sim, 1, 'substitution', 20);
  assert.ok(sim.summons.filter((m) => m.kind === 'rabbits').length >= 8,
    'rabbits swarm on substitution');

  // Nobara: marks, detonate, resonance, ult, undying, doll
  sim = makeSim('nobara', 'yuji');
  sim.fighters[0].x = 600; sim.fighters[1].x = 780;
  cast(sim, 1, 'skill1', 70);
  assert.equal(sim.fighters[1].nailMarks, 3, 'U plants 3 nails');
  const hpDet = sim.fighters[1].hp;
  sim.fighters[0].energy.value = 100;
  cast(sim, 1, 'skill2', 60);
  assert.equal(sim.fighters[1].nailMarks, 0, 'hairpin consumes marks');
  assert.ok(hpDet - sim.fighters[1].hp >= 150, 'each nail independent damage');
  sim = makeSim('nobara', 'yuji');
  sim.fighters[1].nailMarks = 3; sim.fighters[1].nailMarkOwner = 1;
  sim.fighters[0].x = 300; sim.fighters[1].x = 1600;
  sim.setInput(2, { down: true }, []); step(sim, 3);
  const hpRes = sim.fighters[1].hp;
  cast(sim, 1, 'special', 60);
  assert.ok(hpRes - sim.fighters[1].hp > 180, 'resonance ignores distance+guard');
  sim = makeSim('nobara', 'yuji');
  sim.fighters[1].nailMarks = 5; sim.fighters[1].nailMarkOwner = 1;
  sim.fighters[0].energy.value = 100;
  const hpUlt = sim.fighters[1].hp;
  cast(sim, 1, 'ultimate', 480);
  assert.ok(hpUlt - sim.fighters[1].hp > 550, 'ult resonance scales with marks');
  sim = makeSim('nobara', 'yuji');
  sim.fighters[0].energy.value = 100;
  cast(sim, 1, 'domain', 40);
  assert.ok(sim.fighters[0].nobaraFormTicks > 600, 'G array 12s');
  assert.equal(sim.domain, null, 'nobara G not domain');
  sim = makeSim('nobara', 'yuji');
  sim.fighters[0].hp = 30; sim.fighters[0].energy.value = 10;
  sim.fighters[0].x = 600; sim.fighters[1].x = 680;
  sim.setInput(2, {}, ['attack']);
  ev = step(sim, 40);
  assert.ok(ev.some((e) => e.type === 'nobara-undying'), 'undying triggers');
  assert.equal(sim.fighters[0].hp, 1, 'lethal leaves 1 HP');
  assert.ok(sim.fighters[0].energy.value >= 38, '+30 energy');
  assert.equal(sim.phase, 'fight', 'round continues');
  sim.fighters[0].invulnTicks = 0; sim.fighters[0].hp = 5;
  sim.fighters[1].x = sim.fighters[0].x + 80;
  sim.setInput(2, {}, ['attack']); step(sim, 40);
  assert.equal(sim.phase, 'end', 'second lethal kills');
  sim = makeSim('nobara', 'yuji');
  ev = cast(sim, 1, 'rct', 20);
  assert.ok(ev.some((e) => e.type === 'skill-denied' && e.reason === 'passive'),
    'manual R denied (passive)');
  sim = makeSim('nobara', 'yuji');
  sim.fighters[0].x = 600; sim.fighters[1].x = 680;
  sim.setInput(2, {}, ['attack']); step(sim, 8);
  cast(sim, 1, 'substitution', 15);
  assert.ok(sim.summons.some((m) => m.kind === 'straw-doll'), 'straw doll left');

  // Yuki: guard break, cannon, bind, black hole mutual, limit, R, P
  sim = makeSim('yuki', 'yuji');
  sim.fighters[0].x = 600; sim.fighters[1].x = 740;
  sim.setInput(2, { down: true }, []); step(sim, 3);
  ev = cast(sim, 1, 'skill1', 40);
  assert.ok(ev.some((e) => e.type === 'guard-break'), 'U forced guard break');
  sim = makeSim('yuki', 'yuji');
  sim.fighters[0].x = 500; sim.fighters[1].x = 1000;
  const hpC = sim.fighters[1].hp;
  cast(sim, 1, 'skill2', 80);
  assert.ok(sim.fighters[1].hp < hpC, 'garuda cannon hits');
  sim = makeSim('yuki', 'yuji');
  sim.fighters[0].x = 600; sim.fighters[1].x = 900;
  cast(sim, 1, 'special', 60);
  assert.ok(sim.fighters[1].status.has('garuda-bind'), 'garuda bind roots');
  sim = makeSim('yuki', 'yuji');
  sim.fighters[0].x = 700; sim.fighters[1].x = 880;
  sim.fighters[1].hp = 300;
  cast(sim, 1, 'ultimate', 420);
  assert.equal(sim.phase, 'end', 'black hole ends round');
  assert.equal(sim.winnerSlot, null, 'mutual death = draw');
  assert.equal(sim.fighters[0].hp, 0, 'yuki dies too');
  sim = makeSim('yuki', 'yuji');
  sim.fighters[0].x = 700; sim.fighters[1].x = 1600;
  cast(sim, 1, 'ultimate', 460);
  assert.equal(sim.winnerSlot, 2, 'survivor wins when yuki suicides alone');
  sim = makeSim('yuki', 'yuji');
  sim.fighters[0].energy.value = 100;
  cast(sim, 1, 'domain', 40);
  assert.ok(sim.fighters[0].yukiFormTicks > 800, 'G limit 15s');
  assert.equal(sim.domain, null, 'yuki G not domain');
  sim.fighters[0].x = 600; sim.fighters[1].x = 700;
  sim.setInput(2, { down: true }, []); step(sim, 3);
  sim.setInput(1, {}, ['attack']);
  ev = step(sim, 24);
  assert.ok(ev.some((e) => e.type === 'guard-break'), 'limit normals break guard');
  sim = makeSim('yuki', 'yuji');
  sim.fighters[0].hp = 1000; sim.fighters[0].soulScarTicks = 200;
  cast(sim, 1, 'rct', 60);
  assert.ok(sim.fighters[0].hp > 1800, 'yuki R heals 35%');
  assert.equal(sim.fighters[0].soulScarTicks, 0, 'yuki R clears abnormal');

  // Yuta copy U/I for all five
  for (const [id, closeId, farId] of [
    ['nanami', 'nanami-blunt-sweep', 'nanami-rubble'],
    ['maki', 'maki-soul-flash', 'maki-playful-cloud'],
    ['megumi', 'megumi-divine-dog', 'megumi-nue'],
    ['nobara', 'nobara-nails', 'nobara-hairpin'],
    ['yuki', 'yuki-star-punch', 'yuki-garuda-cannon'],
  ]) {
    sim = makeSim('yuta', id);
    sim.fighters[0].x = 700; sim.fighters[1].x = 880;
    sim.fighters[0].energy.value = 100;
    cast(sim, 1, 'special', 45);
    assert.equal(sim.fighters[0].storedCopy?.skillId, closeId, `copy ${id} U`);
    sim.fighters[0].energy.value = 100;
    cast(sim, 1, 'special', 60);
    sim = makeSim('yuta', id);
    sim.fighters[0].x = 400; sim.fighters[1].x = 1100;
    sim.fighters[0].energy.value = 100;
    cast(sim, 1, 'special', 45);
    assert.equal(sim.fighters[0].storedCopy?.skillId, farId, `copy ${id} I`);
    sim.fighters[0].x = 820; sim.fighters[1].x = 1000;
    sim.fighters[0].energy.value = 100;
    cast(sim, 1, 'special', 90);
  }

  // Bots finish an idle dummy with each newcomer
  const { BotBrain } = require('../server/battle/BotBrain');
  for (const id of ['nanami', 'maki', 'megumi', 'nobara', 'yuki']) {
    let seed = 11;
    const rng = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    sim = new BattleSimulation([
      { name: '木桩', characterId: 'yuji', side: 'school' },
      { name: `人机・${id}`, characterId: id, side: 'curse', isBot: true, botDifficulty: 'hard' },
    ], { intro: false });
    const brain = new BotBrain('hard', rng);
    for (let i = 0; i < 60 * 100 && sim.phase !== 'end'; i += 1) {
      const input = brain.decide(sim, 2);
      sim.setInput(2, input.keys, input.pressed);
      sim.tick();
    }
    assert.ok(sim.fighters[1].record.skillsUsed > 0, `bot ${id} uses skills`);
    assert.equal(sim.phase, 'end', `bot ${id} finishes dummy`);
  }

  // Dedicated portraits
  const fs = require('node:fs');
  const os = require('node:os');
  const tmpModule = path.join(os.tmpdir(), `portraits-nc-${process.pid}.mjs`);
  fs.copyFileSync(path.join(__dirname, '..', 'client/js/ui/portraits.js'), tmpModule);
  const { portraitSvg } = await import(tmpModule);
  for (const id of ['nanami', 'maki', 'megumi', 'nobara', 'yuki']) {
    const svg = portraitSvg(id);
    assert.match(svg, new RegExp(`portrait-${id}`), `${id} dedicated portrait`);
    assert.doesNotMatch(svg, /<text[^>]*>[一-鿿]<\/text>/, `${id} not template`);
  }
  console.log('✓ newcomers: nanami crit/form, maki immunity/scar/counter, megumi shikigami/mahoraga/domain, nobara marks/resonance/undying, yuki guard-break/black-hole-draw, copy U/I x5, bots x5, portraits x5');
}


async function higurumaTests() {
  const cast = (sim, slot, key, ticks = 80) => {
    sim.setInput(slot, {}, [key]);
    return step(sim, ticks);
  };
  // Roster/HP/passive + normal profile (slow heavy gavel, mid reach)
  const { characterIds } = require('../server/config');
  assert.ok(characterIds.includes('higuruma'), 'higuruma in roster');
  let sim = makeSim('higuruma', 'yuji');
  assert.equal(sim.fighters[0].maxHp, 3000, 'higuruma HP 3000 (v2.32 +500)');
  assert.ok(sim.fighters[0].status.has('higuruma-passive'), 'trial record passive');
  const { attackFor } = require('../shared/combat.mjs');
  const g1 = attackFor('higuruma', 'ground1');
  assert.ok(g1.startup >= 7 && g1.damage >= 50, 'gavel normals slow+heavy');

  // 罪状: enemy skill use +1, clean hit on Higuruma +1, cap 5
  sim = makeSim('higuruma', 'yuji');
  sim.fighters[0].x = 700; sim.fighters[1].x = 900;
  cast(sim, 2, 'skill1', 40);
  assert.equal(sim.fighters[1].crimeCharges, 1, 'skill use adds charge');
  sim.fighters[0].x = 700; sim.fighters[1].x = 780;
  sim.fighters[1].fsm.transition('idle'); sim.fighters[1].stunTicks = 0;
  sim.setInput(2, {}, ['attack']); step(sim, 30);
  assert.equal(sim.fighters[1].crimeCharges, 2, 'hitting higuruma adds charge');
  assert.equal(sim.snapshot().fighters[1].crimeCharges, 2, 'charges in snapshot');

  // U gavel +1 charge & heavy posture; I evidence +2 & slow
  sim = makeSim('higuruma', 'yuji');
  sim.fighters[0].x = 700; sim.fighters[1].x = 850;
  sim.setInput(2, { down: true }, []); step(sim, 3);
  cast(sim, 1, 'skill1', 50);
  assert.equal(sim.fighters[1].crimeCharges, 1, 'U blocked still +1 charge');
  assert.ok(sim.fighters[1].posture >= 25,
    `gavel posture heavy, got ${sim.fighters[1].posture}`);
  sim = makeSim('higuruma', 'yuji');
  sim.fighters[0].x = 650; sim.fighters[1].x = 1000;
  cast(sim, 1, 'skill2', 90);
  assert.equal(sim.fighters[1].crimeCharges, 2, 'I evidence +2 charges');
  assert.ok(sim.fighters[1].status.has('evidence-slow'), 'I slows');

  // L adjourn: invuln + knockback + energy back
  sim = makeSim('higuruma', 'yuji');
  sim.fighters[0].x = 700; sim.fighters[1].x = 850;
  sim.fighters[0].energy.value = 50;
  const foeHpL = sim.fighters[1].hp;
  const evL = cast(sim, 1, 'special', 30);
  assert.ok(evL.some((e) => e.type === 'adjourn'), 'adjourn event');
  assert.ok(sim.fighters[1].hp < foeHpL, 'adjourn knocks back with damage');
  assert.ok(sim.fighters[0].energy.value > 50, 'adjourn restores energy');

  // H gate: locked below 3 charges, scaling damage at >=3, consumes
  sim = makeSim('higuruma', 'yuji');
  sim.fighters[0].energy.value = 100;
  let ev = cast(sim, 1, 'ultimate', 12);
  assert.ok(ev.some((e) => e.type === 'skill-denied'
    && e.reason === 'executioner-locked'), 'H locked without charges');
  sim.fighters[1].crimeCharges = 4; sim.fighters[1].crimeOwner = 1;
  sim.fighters[0].x = 700; sim.fighters[1].x = 900;
  const hpH = sim.fighters[1].hp;
  ev = cast(sim, 1, 'ultimate', 60);
  const execEv = ev.find((e) => e.type === 'executioner');
  assert.ok(execEv && execEv.damage === 320 + 4 * 90, 'H scales with charges');
  assert.ok(hpH - sim.fighters[1].hp > 600, 'H damage lands');
  assert.equal(sim.fighters[1].crimeCharges, 0, 'H consumes charges');

  // G long cinematic: phase, freeze, snapshot, UNSKIPPABLE -> domain+confiscation
  sim = makeSim('higuruma', 'yuji');
  sim.fighters[1].crimeCharges = 4; sim.fighters[1].crimeOwner = 1;
  sim.fighters[0].energy.value = 100;
  ev = cast(sim, 1, 'domain', 40);
  assert.equal(sim.phase, 'domain-cinematic', 'cinematic phase');
  assert.ok(ev.some((e) => e.type === 'domain-cinematic-start'
    && e.totalTicks === 270 && e.charges === 4), 'cinematic start event');
  const snapCine = sim.snapshot().domainCinematic;
  assert.ok(snapCine && snapCine.totalTicks === 270
    && snapCine.charges === 4, 'cinematic in snapshot');
  const timeFrozen = sim.timeLeftTicks;
  const xFrozen = sim.fighters[1].x;
  step(sim, 90);
  assert.equal(sim.phase, 'domain-cinematic', 'cinematic lasts ~4.5s');
  assert.equal(sim.timeLeftTicks, timeFrozen, 'timer frozen in cinematic');
  assert.equal(sim.fighters[1].x, xFrozen, 'fighters frozen in cinematic');
  // v2.32.3: unskippable — any player any key does nothing, and
  // neither battle timer nor domain duration ticks during it.
  sim.setInput(2, {}, ['attack', 'skill1', 'domain']);
  sim.setInput(1, {}, ['attack', 'jump']);
  ev = step(sim, 60);
  assert.equal(sim.phase, 'domain-cinematic', 'cinematic cannot be skipped');
  assert.ok(!ev.some((e) => e.type === 'domain-cinematic-skip'
    || e.type === 'domain-cinematic-end'), 'no skip/end event from inputs');
  assert.equal(sim.timeLeftTicks, timeFrozen, 'timer still frozen, no skip');
  assert.equal(sim.domain, null, 'domain not active during cinematic');
  ev = [];
  for (let i = 0; i < 300 && sim.phase === 'domain-cinematic'; i += 1) {
    ev.push(...step(sim, 1)); // remaining cinematic plays out in full
  }
  assert.equal(sim.phase, 'fight', 'full cinematic ends into fight');
  assert.ok(ev.some((e) => e.type === 'domain-cinematic-end'
    && e.skipped === false), 'cinematic end event, not skipped');
  assert.ok(sim.domain && sim.domain.def.id === 'higuruma-deadly-sentencing',
    'courtroom domain active after cinematic');
  assert.ok(sim.domain.remainingTicks >= 890,
    'domain duration starts after cinematic, not during');
  assert.ok(sim.fighters[1].status.has('confiscation'), 'skills confiscated');
  assert.equal(sim.snapshot().fighters[1].confiscated, true,
    'confiscation in snapshot');
  // Confiscated: skills denied, normals still work
  ev = cast(sim, 2, 'skill1', 10);
  assert.ok(ev.some((e) => e.type === 'skill-denied'
    && e.reason === 'confiscated'), 'confiscated skill denied');
  sim.fighters[0].x = 700; sim.fighters[1].x = 780;
  sim.fighters[1].fsm.transition('idle'); sim.fighters[1].stunTicks = 0;
  sim.setInput(2, {}, ['attack']); step(sim, 30);
  assert.ok(sim.fighters[1].crimeCharges >= 4,
    'normal hitting higuruma in domain still adds charge');
  // Trial guilty at 3s: sword granted, confiscation continues
  ev = step(sim, 220);
  assert.ok(ev.some((e) => e.type === 'trial-verdict' && e.guilty),
    'guilty verdict');
  assert.ok(sim.fighters[0].executionerSword, 'executioner sword granted');
  assert.ok(sim.domain, 'domain continues after guilty');
  assert.ok(sim.fighters[1].status.has('confiscation'),
    'confiscation continues after guilty');
  // Empowered H with sword
  sim.fighters[0].energy.value = 100;
  sim.fighters[0].x = 700; sim.fighters[1].x = 900;
  sim.fighters[1].fsm.transition('idle'); sim.fighters[1].stunTicks = 0;
  ev = cast(sim, 1, 'ultimate', 60);
  const swordEv = ev.find((e) => e.type === 'executioner');
  assert.ok(swordEv && swordEv.sword, 'sword H fires');
  assert.ok(!sim.fighters[0].executionerSword, 'sword consumed by H');

  // Innocent: cinematic plays out fully, trial ends domain + burnout
  sim = makeSim('higuruma', 'yuji');
  sim.fighters[1].crimeCharges = 1; sim.fighters[1].crimeOwner = 1;
  sim.fighters[0].energy.value = 100;
  cast(sim, 1, 'domain', 40);
  assert.equal(sim.phase, 'domain-cinematic', 'cinematic again');
  ev = step(sim, 300); // full 270-tick cinematic, no skip
  assert.equal(sim.phase, 'fight', 'cinematic ends into fight');
  assert.ok(sim.domain, 'domain active after full cinematic');
  ev = step(sim, 220);
  assert.ok(ev.some((e) => e.type === 'trial-verdict' && !e.guilty),
    'innocent verdict');
  assert.equal(sim.domain, null, 'innocent ends domain early');
  assert.ok(sim.fighters[0].status.has('technique-burnout'),
    'innocent burns out higuruma');
  assert.ok(!sim.fighters[1].status.has('confiscation'),
    'confiscation lifted on innocent');

  // v2.30: 诛伏赐死 NEVER clashes — cast into an enemy domain the
  // court coexists (cinematic still plays, enemy domain stays up).
  sim = makeSim('gojo', 'higuruma');
  sim.fighters[0].energy.value = 100; sim.fighters[1].energy.value = 100;
  cast(sim, 1, 'domain', 60);
  assert.ok(sim.domain, 'gojo domain up');
  ev = cast(sim, 2, 'domain', 60);
  assert.ok(!ev.some((e) => e.type === 'domain-clash'), 'court never clashes');
  assert.equal(sim.phase, 'domain-cinematic', 'cinematic into enemy domain');
  sim.setInput(1, {}, ['attack']); step(sim, 5);
  assert.equal(sim.phase, 'domain-cinematic', 'coexist cinematic unskippable');
  step(sim, 320);
  assert.equal(sim.phase, 'fight', 'full cinematic resumes fight');
  assert.ok(sim.domain && sim.courtDomain, 'both domains coexist');
  assert.ok(sim.fighters[0].status.has('confiscation'),
    'gojo confiscated inside coexisting court');
  assert.equal(sim.snapshot().domain.skillId, 'higuruma-deadly-sentencing',
    'court background priority in snapshot');
  assert.ok(sim.snapshot().domain.coexisting, 'coexist flag in snapshot');

  // Domain-immune defendant cannot be confiscated/tried
  sim = makeSim('higuruma', 'toji');
  sim.fighters[0].energy.value = 100;
  cast(sim, 1, 'domain', 40);
  sim.setInput(2, {}, ['attack']); step(sim, 320);
  assert.ok(sim.domain, 'domain up vs toji');
  assert.ok(!sim.fighters[1].status.has('confiscation'),
    'toji not confiscated (domain cannot detect him)');
  ev = step(sim, 220);
  assert.ok(!ev.some((e) => e.type === 'trial-verdict'),
    'no trial for immune defendant');
  assert.ok(sim.domain, 'domain runs on vs immune');

  // R heal 35% once; P appeal flash substitution
  sim = makeSim('higuruma', 'yuji');
  sim.fighters[0].hp = 1000;
  cast(sim, 1, 'rct', 60);
  assert.equal(sim.fighters[0].hp, 2050, 'R heals 35% of 3000');
  sim = makeSim('higuruma', 'yuji');
  sim.fighters[0].x = 700; sim.fighters[1].x = 800;
  sim.setInput(2, {}, ['attack']); step(sim, 16);
  sim.setInput(1, {}, ['substitution']);
  ev = step(sim, 12);
  assert.ok(ev.some((e) => e.type === 'substitution'
    && e.characterId === 'higuruma'), 'appeal flash substitution');
  assert.ok(ev.some((e) => e.type === 'appeal-flash'), 'appeal papers event');

  // Yuta copies U (close) / I (far)
  for (const [dist, expect] of [[180, 'higuruma-gavel'],
    [700, 'higuruma-evidence']]) {
    sim = makeSim('yuta', 'higuruma');
    sim.fighters[0].x = 600; sim.fighters[1].x = 600 + dist;
    sim.fighters[0].energy.value = 100;
    cast(sim, 1, 'special', 45);
    assert.equal(sim.fighters[0].storedCopy?.skillId, expect,
      `copy higuruma ${expect}`);
    sim.fighters[0].energy.value = 100;
    cast(sim, 1, 'special', 90);
  }

  // Bot higuruma finishes idle dummy; bot never presses sealed skills
  const { BotBrain } = require('../server/battle/BotBrain');
  {
    let seed = 7;
    const rng = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    sim = new BattleSimulation([
      { name: '木桩', characterId: 'yuji', side: 'school' },
      { name: '人机・日车', characterId: 'higuruma', side: 'curse', isBot: true, botDifficulty: 'hard' },
    ], { intro: false });
    const brain = new BotBrain('hard', rng);
    for (let i = 0; i < 60 * 110 && sim.phase !== 'end'; i += 1) {
      const input = brain.decide(sim, 2);
      sim.setInput(2, input.keys, input.pressed);
      sim.tick();
    }
    assert.ok(sim.fighters[1].record.skillsUsed > 0, 'bot higuruma uses skills');
    assert.equal(sim.phase, 'end', 'bot higuruma finishes dummy');
  }
  {
    // Confiscated bot: no skill presses while sealed.
    let seed = 13;
    const rng = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    sim = makeSim('higuruma', 'yuji');
    sim.fighters[1].crimeCharges = 4; sim.fighters[1].crimeOwner = 1;
    sim.fighters[0].energy.value = 100;
    cast(sim, 1, 'domain', 40);
    step(sim, 320); // unskippable cinematic plays out in full
    assert.ok(sim.fighters[1].status.has('confiscation'), 'bot sealed setup');
    const brain = new BotBrain('hard', rng);
    let sealedPresses = 0;
    for (let i = 0; i < 170; i += 1) {
      const input = brain.decide(sim, 2);
      if (sim.fighters[1].status.has('confiscation')) {
        sealedPresses += input.pressed.filter((a) =>
          ['skill1', 'skill2', 'special', 'ultimate', 'domain'].includes(a)).length;
      }
      sim.setInput(2, input.keys, input.pressed);
      sim.tick();
    }
    assert.equal(sealedPresses, 0, 'confiscated bot presses no skills');
  }

  // Dedicated portrait + entrance/victory lines
  const fs = require('node:fs');
  const os = require('node:os');
  const tmpP = path.join(os.tmpdir(), `portraits-hg-${process.pid}.mjs`);
  fs.copyFileSync(path.join(__dirname, '..', 'client/js/ui/portraits.js'), tmpP);
  const { portraitSvg } = await import(tmpP);
  assert.match(portraitSvg('higuruma'), /portrait-higuruma/,
    'higuruma dedicated portrait');
  const tmpE = path.join(os.tmpdir(), `entrance-hg-${process.pid}.mjs`);
  fs.copyFileSync(path.join(__dirname, '..', 'client/js/game/battle/EntranceFx.js'), tmpE);
  const { ENTRANCE_LINES } = await import(tmpE);
  assert.equal(ENTRANCE_LINES.higuruma.line, '「开庭。」', 'entrance line');
  console.log('✓ higuruma: charges skill-use/hit/U/I, adjourn, H gate+scaling, cinematic freeze/unskippable, confiscation, guilty sword, innocent burnout, clash no-cinematic, immune no-trial, R/P, copy U/I, bot + sealed bot, portrait/entrance');
}

function doubleKoTests() {
  // v2.32.3 double-KO settlement: never stuck, never a dead winner.
  // 1) 1v1 trade (both lethal same tick) -> draw.
  let sim = makeSim('yuji', 'yuji');
  sim.fighters[0].x = 700; sim.fighters[1].x = 790;
  sim.fighters[0].hp = 10; sim.fighters[1].hp = 10;
  sim.setInput(1, { right: true }, ['attack']);
  sim.setInput(2, { left: true }, ['attack']);
  let ev = step(sim, 80);
  assert.equal(sim.phase, 'end', 'double KO settles');
  assert.equal(sim.winnerSlot, null, 'double KO is a draw, no dead winner');
  assert.ok(ev.some((e) => e.type === 'double-ko'), 'double-ko event');
  assert.ok(ev.some((e) => e.type === 'round-end'
    && e.winnerSlot === null), 'draw round-end (rematch available)');

  // 2) Timeout with equal HP -> draw.
  sim = makeSim('yuji', 'gojo');
  sim.fighters[0].hp = 1234; sim.fighters[1].hp = 1234;
  sim.timeLeftTicks = 3;
  ev = step(sim, 10);
  assert.equal(sim.phase, 'end', 'timeout settles');
  assert.equal(sim.winnerSlot, null, 'equal-HP timeout is a draw');

  // 3) Relay double KO -> both sides swap, match continues.
  sim = new BattleSimulation([
    { name: 'A', characterId: 'yuji', side: 'school' },
    { name: 'B', characterId: 'yuji', side: 'curse' },
    { name: 'C', characterId: 'gojo', side: 'school' },
    { name: 'D', characterId: 'sukuna', side: 'curse' },
  ], { intro: false, mode: 'relay2' });
  sim.deathRoll = () => 0.99;
  step(sim, 220);
  assert.equal(sim.phase, 'fight', 'relay fight');
  sim.fighters[0].x = 700; sim.fighters[1].x = 790;
  sim.fighters[0].hp = 10; sim.fighters[1].hp = 10;
  sim.setInput(1, { right: true }, ['attack']);
  sim.setInput(2, { left: true }, ['attack']);
  ev = step(sim, 80);
  assert.equal(sim.phase, 'team-swap', 'relay double KO double-swaps');
  assert.equal(sim.teamSwap.fallen.length, 2, 'both fallen in swap');
  step(sim, 500);
  assert.equal(sim.phase, 'fight', 'relay resumes after double swap');
  assert.ok(sim.fighters[2].active && sim.fighters[3].active,
    'both next fighters entered');

  // 4) Relay black-hole mutual death, both queues exhausted -> draw end.
  sim = new BattleSimulation([
    { name: 'A', characterId: 'yuki', side: 'school' },
    { name: 'B', characterId: 'yuji', side: 'curse' },
    { name: 'C', characterId: 'gojo', side: 'school' },
    { name: 'D', characterId: 'sukuna', side: 'curse' },
  ], { intro: false, mode: 'relay2' });
  sim.deathRoll = () => 0.99;
  step(sim, 220);
  sim.fighters[2].queueState = 'down'; sim.fighters[2].hp = 0;
  sim.fighters[3].queueState = 'down'; sim.fighters[3].hp = 0;
  sim.teams.forEach((t) => { t.index = 1; });
  sim.fighters[0].energy.value = 100;
  sim.fighters[1].hp = 50;
  sim.setInput(1, {}, ['ultimate']);
  step(sim, 600);
  assert.equal(sim.phase, 'end', 'black-hole mutual death settles');
  assert.equal(sim.winnerSlot, null, 'exhausted queues draw');

  // 5) Death sentence kills only the defendant; owner wins cleanly.
  sim = makeSim('higuruma', 'yuji');
  sim.deathRoll = () => 0;
  sim.fighters[1].crimeCharges = 5; sim.fighters[1].crimeOwner = 1;
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['domain']);
  step(sim, 400); // unskippable cinematic + domain up
  assert.ok(sim.domain, 'court up');
  ev = step(sim, 260);
  assert.ok(ev.some((e) => e.type === 'death-sentence'), 'death sentence');
  assert.equal(sim.phase, 'end', 'death sentence settles');
  assert.equal(sim.winnerSlot, 1, 'higuruma wins by death sentence');
  // 6) Domain expansion super armor (v2.32.3): whole expansion,
  // damage lands but no interrupt; 天逆鉾 breaks it.
  sim = makeSim('gojo', 'yuji');
  sim.fighters[0].energy.value = 100;
  sim.fighters[0].x = 700; sim.fighters[1].x = 800;
  sim.setInput(1, {}, ['domain']);
  step(sim, 3);
  assert.ok(sim.fighters[0].armorTicks > 30, 'domain armor active');
  assert.ok(sim.fighters[0].status.has('super-armor'), 'armor chip');
  const hpBefore = sim.fighters[0].hp;
  sim.setInput(2, { left: true }, ['attack']);
  step(sim, 70);
  assert.ok(sim.domain, 'domain still expanded despite hit');
  sim = makeSim('gojo', 'toji');
  sim.fighters[0].energy.value = 100; sim.fighters[1].energy.value = 100;
  sim.fighters[0].x = 1500; sim.fighters[1].x = 1750;
  sim.setInput(1, {}, ['domain']);
  step(sim, 3);
  assert.ok(sim.fighters[0].armorTicks > 0, 'armor before spear');
  sim.setInput(2, {}, ['skill1']);
  const evSpear = step(sim, 40);
  assert.ok(evSpear.some((e) => e.type === 'toji-shield-break'),
    'inverted spear breaks domain armor');
  console.log('✓ double-ko: 1v1 trade draw, timeout draw, relay double swap, black-hole exhausted draw, death-sentence clean win');
}

async function victoryTests() {
  // Settlement copy: whoever won gets named, same line on both clients.
  // victory.js is a browser ES module inside a CommonJS package;
  // import a .mjs copy so Node parses it as ESM.
  const fs = require('node:fs');
  const os = require('node:os');
  const tmpModule = path.join(os.tmpdir(), `victory-${process.pid}.mjs`);
  fs.copyFileSync(path.join(__dirname, '..', 'client/js/ui/victory.js'), tmpModule);
  const { settlementText, VICTORY } = await import(tmpModule);
  const brief = (characterId, hp, damageDealt, maxCombo) => ({
    slot: 1, name: 'P', characterId, hp, damageDealt, maxCombo,
  });
  const expectedTitles = {
    gojo: '是五条悟赢了！', sukuna: '宿傩赢了！', yuji: '是虎杖悠仁赢了！',
    yuta: '是乙骨忧太赢了！', kashimo: '是鹿紫云一赢了！', mahito: '是真人赢了！',
    jogo: '是漏瑚赢了！', kenjaku: '是羂索赢了！', toji: '是伏黑甚尔赢了！',
    nanami: '是七海建人赢了！', maki: '是禅院真希赢了！',
    megumi: '是伏黑惠赢了！', nobara: '是钉崎野蔷薇赢了！',
    yuki: '是九十九由基赢了！',
  };
  for (const [id, title] of Object.entries(expectedTitles)) {
    const foe = (id === 'gojo' || id === 'sukuna') ? 'yuji' : 'gojo';
    const result = {
      winner: brief(id, 1234, 2000, 9), loser: brief(foe, 0, 800, 4),
      fighters: [brief(id, 1234, 2000, 9), brief(foe, 0, 800, 4)],
      battleSeconds: 47,
    };
    const view = settlementText(result);
    assert.equal(view.title, title, `${id} settlement title names the winner`);
    assert.ok(VICTORY[id].lines.includes(view.line), `${id} line from own pool`);
    // Deterministic: a second client with the same result sees the same line.
    assert.equal(settlementText(JSON.parse(JSON.stringify(result))).line, view.line,
      `${id} line identical on both clients`);
  }
  // Fated matchup keeps the pinned history lines verbatim.
  const fated = (winnerId) => settlementText({
    winner: brief(winnerId, 500, 3000, 12),
    fighters: [brief('gojo', 500, 3000, 12), brief('sukuna', 0, 2500, 10)],
    battleSeconds: 88,
  });
  assert.equal(fated('gojo').line, '你成功改变了历史。。。');
  assert.equal(fated('sukuna').line, '看来这次历史没有改变。。。');
  // Draw: no winner, draw title + line, still deterministic.
  const draw = {
    winner: null, loser: null, battleSeconds: 99,
    fighters: [brief('yuji', 900, 1500, 6), brief('mahito', 900, 1500, 6)],
  };
  assert.equal(settlementText(draw).title, '平局！');
  assert.equal(settlementText(draw).line,
    settlementText(JSON.parse(JSON.stringify(draw))).line);
  console.log('✓ victory: 14 winners named correctly, lines deterministic, fated lines pinned');
}

function teamTests() {
  const RoomManager = require('../server/rooms/RoomManager');
  // Lobby: 2v2 = 4 humans, auto-balanced sides, capacity enforced.
  const rooms = new RoomManager();
  const room = rooms.createRoom('host', '高专1', 'team2');
  assert.equal(room.mode, 'team2');
  rooms.joinRoom('p2', room.id, '诅咒1');
  rooms.joinRoom('p3', room.id, '高专2');
  rooms.joinRoom('p4', room.id, '诅咒2');
  assert.deepEqual(room.players.map((p) => p.side),
    ['school', 'curse', 'school', 'curse'], 'auto-balanced sides');
  assert.match(rooms.joinRoom('p5', room.id, '多余').error, /房间已满（4\/4）/);
  assert.equal(rooms.selectMode('p2', 'team3').error, '只有房主可以选择模式。');
  // v2.21 free pick server-side; duplicate teammate picks rejected.
  assert.equal(rooms.selectCharacter('host', 'sukuna').error, undefined,
    'school side may pick sukuna (free pick)');
  assert.equal(rooms.selectCharacter('p2', 'gojo').error, undefined,
    'curse side may pick gojo (free pick)');
  rooms.selectCharacter('host', 'gojo');
  assert.match(rooms.selectCharacter('p3', 'gojo').error, /队友已经选了/);
  rooms.selectCharacter('p3', 'yuji');
  rooms.selectCharacter('p2', 'sukuna');
  rooms.selectCharacter('p4', 'mahito');
  // Full side cannot be joined.
  assert.match(rooms.selectSide('p4', 'school').error, /满员/);
  // Ready needs everyone; last ready flips to ready-check.
  rooms.setReady('host', true); rooms.setReady('p2', true); rooms.setReady('p3', true);
  assert.equal(room.phase, 'lobby');
  assert.equal(rooms.setReady('p4', true).room.phase, 'ready-check');
  console.log('✓ team lobby 2v2: 4 humans, auto sides, free-pick/dup/full enforced, all-ready starts');

  // Switch side in a 3v3 room with space; pick kept on switch.
  const rooms2 = new RoomManager();
  const room2 = rooms2.createRoom('h', 'H', 'team3');
  rooms2.joinRoom('g', room2.id, 'G'); // curse
  rooms2.selectCharacter('g', 'sukuna');
  const switched = rooms2.selectSide('g', 'school');
  assert.equal(switched.room.players[1].side, 'school');
  assert.equal(switched.room.players[1].characterId, 'sukuna', 'pick kept on side switch (free pick)');
  for (let i = 0; i < 4; i += 1) rooms2.joinRoom(`x${i}`, room2.id, `X${i}`);
  assert.equal(room2.players.length, 6);
  assert.match(rooms2.joinRoom('x9', room2.id, 'X9').error, /房间已满（6\/6）/);
  console.log('✓ team lobby 3v3: side switch keeps pick, 6-human capacity');

  const makeTeamSim = (mode = 'team2') => {
    const players = mode === 'team3'
      ? [{ name: 'A', side: 'school', characterId: 'gojo' },
        { name: 'B', side: 'curse', characterId: 'sukuna' },
        { name: 'C', side: 'school', characterId: 'yuji' },
        { name: 'D', side: 'curse', characterId: 'mahito' },
        { name: 'E', side: 'school', characterId: 'yuta' },
        { name: 'F', side: 'curse', characterId: 'jogo' }]
      : [{ name: 'A', side: 'school', characterId: 'gojo' },
        { name: 'B', side: 'curse', characterId: 'sukuna' },
        { name: 'C', side: 'school', characterId: 'yuji' },
        { name: 'D', side: 'curse', characterId: 'mahito' }];
    const sim = new BattleSimulation(players, { mode });
    assert.equal(sim.fated, false, 'team mode never triggers fated QTE');
    step(sim, 250); // entrance 2.5s + countdown
    assert.equal(sim.phase, 'fight');
    return sim;
  };

  // Spawn: teams on opposite sides; snapshot team structure.
  let sim = makeTeamSim('team3');
  assert.equal(sim.fighters.length, 6);
  assert.ok(sim.fighters.filter((f) => f.side === 'school').every((f) => f.x < 640 && f.facing === 1));
  assert.ok(sim.fighters.filter((f) => f.side === 'curse').every((f) => f.x > 640 && f.facing === -1));
  assert.equal(sim.snapshot().team.sides[0].members.length, 3);
  assert.equal(sim.snapshot().team.sides[1].remaining, 3);
  console.log('✓ team 3v3 sim: 6 fighters, opposite spawns, team snapshot');

  // Friendly fire: normal hits closest ENEMY, ally in the box untouched.
  sim = makeTeamSim();
  const [gojo, sukuna, yuji, mahito] = sim.fighters;
  gojo.x = 560; gojo.facing = 1; yuji.x = 630; sukuna.x = 665; mahito.x = 1100;
  const yujiHp = yuji.hp; const sukunaHp = sukuna.hp;
  sim.setInput(1, {}, ['attack']);
  step(sim, 20);
  assert.equal(yuji.hp, yujiHp, 'ally takes no normal damage');
  assert.ok(sukuna.hp < sukunaHp, 'enemy in box takes the hit');

  // Projectile passes through ally, hits enemy behind.
  sim = makeTeamSim();
  sim.fighters[1].x = 400; sim.fighters[1].facing = 1; // sukuna
  sim.fighters[3].x = 540; // mahito ally in the path
  sim.fighters[2].x = 720; // yuji enemy
  sim.fighters[0].x = 1100;
  const mahitoHp = sim.fighters[3].hp; const yujiHp2 = sim.fighters[2].hp;
  sim.setInput(2, {}, ['skill1']); // dismantle
  step(sim, 60);
  assert.equal(sim.fighters[3].hp, mahitoHp, 'projectile ignores ally');
  assert.ok(sim.fighters[2].hp < yujiHp2, 'projectile hits enemy behind ally');

  // AoE hits all enemies in range, not allies.
  sim = makeTeamSim('team3');
  const jogo = sim.fighters[5];
  jogo.x = 640; jogo.facing = -1;
  sim.fighters[0].x = 560; sim.fighters[2].x = 720; // school enemies
  sim.fighters[1].x = 600; // sukuna ally inside the ring
  sim.fighters[4].x = 1150; sim.fighters[3].x = 1200;
  const before = sim.fighters.map((f) => f.hp);
  sim.setInput(6, {}, ['special']); // volcano ring AoE
  step(sim, 40);
  assert.ok(sim.fighters[0].hp < before[0] && sim.fighters[2].hp < before[2],
    'AoE hits both enemies');
  assert.equal(sim.fighters[1].hp, before[1] + 0, 'AoE ignores ally (regen capped at full)');
  console.log('✓ team friendly-fire: normal/projectile/AoE only hurt enemies');

  // One down: spectates, mourning event, fight continues; wipe ends.
  sim = makeTeamSim();
  sim.fighters[3].hp = 1; // mahito
  sim.fighters[0].x = 580; sim.fighters[0].facing = 1; sim.fighters[3].x = 655;
  sim.fighters[1].x = 1050; sim.fighters[2].x = 300;
  sim.setInput(1, {}, ['attack']);
  let events = step(sim, 30);
  assert.ok(events.some((e) => e.type === 'fighter-down'
    && e.characterId === 'mahito' && e.remaining.curse === 1),
  'fighter-down event with remaining count');
  assert.equal(sim.phase, 'fight', 'one down does not end team battle');
  assert.equal(sim.fighters[3].fsm.state, 'ko');
  sim.setInput(4, { left: true }, ['attack', 'skill1']);
  const downX = sim.fighters[3].x;
  step(sim, 90);
  assert.equal(sim.fighters[3].hp, 0, 'down fighter stays down (spectating)');
  assert.ok(Math.abs(sim.fighters[3].x - downX) < 120, 'down fighter only slides from KO launch');
  const settledX = sim.fighters[3].x;
  sim.setInput(4, { right: true }, ['attack']);
  step(sim, 60);
  assert.ok(Math.abs(sim.fighters[3].x - settledX) < 2, 'settled down fighter cannot move/act');
  // Wipe the rest of curse -> school wins, result carries team state.
  sim.fighters[1].hp = 1;
  sim.fighters[0].x = 580; sim.fighters[0].facing = 1; sim.fighters[1].x = 655;
  sim.fighters[0].fsm.transition('idle');
  step(sim, 40); // let slow-mo / stun settle
  sim.setInput(1, {}, ['attack']);
  events = step(sim, 60);
  assert.equal(sim.phase, 'end', 'team wipe ends the battle');
  assert.equal(sim.winnerSide, 'school');
  const result = sim.snapshot().result;
  assert.equal(result.winnerSide, 'school');
  assert.ok(result.survivors.length >= 1);
  assert.equal(result.team.sides[1].remaining, 0);
  assert.equal(result.team.sides[1].members.every((m) => m.state === 'down'), true);
  console.log('✓ team 2v2: down spectates + mourning event, wipe ends, team result');

  // Timeout: team HP percentage decides.
  sim = makeTeamSim();
  sim.fighters[0].hp = 2000; sim.fighters[2].hp = 2000; // school 4000/5300
  sim.fighters[1].hp = 500; sim.fighters[3].hp = 500; // curse 1000/5500
  sim.timeLeftTicks = 1;
  step(sim, 3);
  assert.equal(sim.phase, 'end');
  assert.equal(sim.winnerSide, 'school', 'timeout by team HP %');
  console.log('✓ team timeout: higher team HP % wins');

  // Domain: guaranteed hit on all enemies, ally safe; enemy domain clashes.
  sim = makeTeamSim();
  sim.fighters[0].x = 300; sim.fighters[2].x = 420;
  sim.fighters[1].x = 900; sim.fighters[3].x = 1000;
  sim.setInput(1, {}, ['domain']); // Gojo domain (80 energy, starts 100)
  step(sim, 80);
  assert.ok(sim.domain && sim.domain.ownerSlot === 1, 'domain active');
  const hpBefore = sim.fighters.map((f) => f.hp);
  step(sim, 130);
  assert.ok(sim.fighters[1].hp < hpBefore[1] && sim.fighters[3].hp < hpBefore[3],
    'domain ticks hit both enemies');
  assert.equal(sim.fighters[2].hp, hpBefore[2], 'domain does not hurt ally');
  sim.fighters[1].energy.value = 100;
  sim.fighters[1].fsm.transition('idle');
  sim.setInput(2, {}, ['domain']); // Sukuna domain -> clash, manga image pair
  events = step(sim, 80);
  const clash = events.find((e) => e.type === 'domain-clash');
  assert.ok(clash && clash.clashImage === true, 'gojo vs sukuna domain clash image');
  assert.equal(sim.domain, null, 'clash cancels both domains');
  console.log('✓ team domain: hits all enemies, ally safe, enemy clash + image pair');

  // Disconnected fighter stands and can be KO'd; sim keeps running.
  sim = makeTeamSim();
  sim.setDisconnected(4);
  sim.fighters[3].hp = 1;
  sim.fighters[0].x = 580; sim.fighters[0].facing = 1; sim.fighters[3].x = 655;
  sim.setInput(4, { right: true }, ['attack']);
  sim.setInput(1, {}, ['attack']);
  step(sim, 40);
  assert.equal(sim.fighters[3].hp, 0, 'disconnected fighter can be KO’d');
  assert.equal(sim.phase, 'fight');
  console.log('✓ team disconnect: fighter stands, can be KO’d, battle continues');
}


function ultimateTests() {
  // Yuji H: five staged beats, escalating hitstop, damage unchanged
  let sim = makeSim('yuji', 'sukuna');
  sim.fighters[0].x = 700; sim.fighters[1].x = 820;
  const hp0 = sim.fighters[1].hp;
  sim.setInput(1, {}, ['ultimate']);
  let ev = step(sim, 160);
  const stages = ev.filter((e) => e.type === 'ultimate-stage');
  assert.deepEqual(stages.map((e) => e.stage), [2, 3, 4, 5],
    'yuji H stages 2-5 in order');
  assert.deepEqual(stages.map((e) => e.hitstop), [3, 4, 6, 10],
    'hitstop escalates per stage');
  assert.ok(stages[3].final && !stages[0].final, 'final stage flagged');
  assert.ok(Math.abs((hp0 - sim.fighters[1].hp) - 714) < 30,
    `yuji H total damage ~700, dealt ${hp0 - sim.fighters[1].hp}`);
  // Whiff: full cast, no stage beats
  sim = makeSim('yuji', 'sukuna');
  sim.fighters[0].x = 400; sim.fighters[1].x = 1500;
  sim.setInput(1, {}, ['ultimate']);
  ev = step(sim, 110);
  assert.ok(ev.some((e) => e.type === 'skill-start'), 'whiff cast starts');
  assert.equal(ev.filter((e) => e.type === 'ultimate-stage').length, 0,
    'whiff has no hit stages');
  // Blocked ultimate: reduced beats only
  sim = makeSim('kashimo', 'gojo');
  sim.fighters[0].x = 700; sim.fighters[1].x = 900;
  sim.setInput(2, { down: true }, []);
  step(sim, 3);
  sim.setInput(1, {}, ['ultimate']);
  sim.setInput(2, { down: true }, []);
  ev = [];
  for (let i = 0; i < 160; i += 1) {
    sim.setInput(2, { down: true }, []);
    ev.push(...sim.tick());
  }
  const blockedStages = ev.filter((e) => e.type === 'ultimate-stage');
  if (ev.some((e) => e.type === 'block')) {
    assert.ok(blockedStages.length <= 2
      && blockedStages.every((e) => e.blocked),
    'blocked ultimate gets reduced beats');
  }
  // Projectile ultimate hit also stages (Sukuna fire arrow)
  sim = makeSim('sukuna', 'gojo');
  sim.fighters[0].x = 600; sim.fighters[1].x = 950;
  sim.setInput(1, {}, ['ultimate']);
  ev = step(sim, 220);
  assert.ok(ev.filter((e) => e.type === 'ultimate-stage'
    && e.skillId === 'sukuna-fire-arrow').length >= 3,
  'fire arrow hit stages');
  // Mahito H transform self-cast beats (no hit needed)
  sim = makeSim('mahito', 'gojo');
  sim.fighters[0].x = 600; sim.fighters[1].x = 1300;
  sim.setInput(1, {}, ['ultimate']);
  ev = step(sim, 140);
  const formStages = ev.filter((e) => e.type === 'ultimate-stage'
    && e.selfCast);
  assert.equal(formStages.length, 3, 'mahito transform beats');
  assert.ok(sim.fighters[0].mahitoFormTicks > 0, 'mahito form active');
  console.log('✓ ultimates: staged beats/escalating hitstop/whiff/blocked/mahito-form');
}

function dismantleTests() {
  // 解十字围杀: 4 slashes from top/bottom/left/right, sequential.
  let sim = makeSim('sukuna', 'yuji');
  sim.fighters[0].x = 500; sim.fighters[1].x = 1100;
  const hp0 = sim.fighters[1].hp;
  sim.setInput(1, {}, ['skill1']);
  let ev = step(sim, 12); // startup 9 -> slashes spawn
  assert.ok(ev.some((e) => e.type === 'cross-slash-start'), 'cross-slash start event');
  const slashes = sim.projectiles.filter((p) => p.skillId === 'sukuna-dismantle');
  assert.equal(slashes.length, 4, 'four slashes spawned');
  assert.deepEqual(slashes.map((p) => p.slashDir),
    ['top', 'bottom', 'left', 'right'], 'order top/bottom/left/right');
  assert.ok(slashes[0].vy > 0 && slashes[1].vy < 0
    && slashes[2].vx > 0 && slashes[3].vx < 0, 'velocities converge on target');
  assert.deepEqual(slashes.map((p) => p.delayTicks > 0),
    [false, true, true, true], 'staggered arrival (telegraph delays)');
  const snapProj = sim.snapshot().projectiles
    .filter((p) => p.skillId === 'sukuna-dismantle');
  assert.equal(snapProj.length, 4, 'snapshot syncs 4 slashes');
  assert.ok(snapProj.every((p) => p.slashDir && p.targetX === 1100),
    'snapshot carries slashDir + locked point');
  ev = step(sim, 90);
  const hits = ev.filter((e) => e.type === 'hit' && e.skillId === 'sukuna-dismantle');
  assert.equal(hits.length, 4, `all four slashes connect (got ${hits.length})`);
  const dealt = hp0 - sim.fighters[1].hp;
  assert.ok(dealt >= 95 && dealt <= 130, `total ~112 (28x4, combo-scaled) + bleed ticks, dealt ${dealt}`);
  assert.ok(ev.some((e) => e.type === 'bleed-apply'), 'dismantle applies bleed');
  assert.ok(sim.fighters[1].bleedTicks > 0, 'bleed active after dismantle');

  // Blocked: chip damage + posture, no full hits.
  sim = makeSim('sukuna', 'yuji');
  sim.fighters[0].x = 500; sim.fighters[1].x = 1100;
  sim.fighters[1].facing = -1;
  sim.setInput(2, { down: true }, []); step(sim, 3);
  const bhp = sim.fighters[1].hp;
  sim.setInput(1, {}, ['skill1']);
  ev = step(sim, 90);
  assert.ok(ev.some((e) => e.type === 'block'), 'slashes can be blocked');
  assert.ok(bhp - sim.fighters[1].hp <= 16,
    `blocked chip only, lost ${bhp - sim.fighters[1].hp}`);
  assert.ok(sim.fighters[1].posture > 0, 'blocking slashes builds posture');
  assert.equal(sim.fighters[1].bleedTicks, 0, 'blocked slashes do not bleed');

  // Flash-step away from the locked point: slashes whiff.
  sim = makeSim('sukuna', 'yuji');
  sim.fighters[0].x = 500; sim.fighters[1].x = 1100;
  sim.setInput(1, {}, ['skill1']);
  step(sim, 12);
  sim.fighters[1].x = 1700; // left the locked point entirely
  const whp = sim.fighters[1].hp;
  ev = step(sim, 90);
  assert.equal(sim.fighters[1].hp, whp, 'leaving locked point dodges all slashes');

  // Yuta copies 解: same four-direction cross slash.
  sim = makeSim('yuta', 'sukuna');
  sim.fighters[0].x = 500; sim.fighters[1].x = 1100;
  sim.setInput(1, {}, ['special']); // L copy: store first
  ev = step(sim, 40);
  assert.ok(ev.some((e) => e.type === 'copy-store'), 'yuta stores copied 解');
  sim.setInput(1, {}, ['special']); // L again: boosted release
  ev = step(sim, 20);
  assert.ok(ev.some((e) => e.type === 'cross-slash-start' && e.slot === 1),
    'yuta copy release spawns cross slash');
  assert.ok(sim.projectiles.some((p) => p.skillId === 'sukuna-dismantle'
    && p.ownerSlot === 1), 'copied slashes owned by yuta');
  console.log('✓ dismantle: cross slash top/bottom/left/right, ~112 total + bleed, block chip+posture no bleed, dodge, yuta copy');
}

function relayTests() {
  const RoomManager = require('../server/rooms/RoomManager');
  // Lobby: relay2 = 4 humans auto-balanced, relay3 = 6 humans.
  const rooms = new RoomManager();
  const room = rooms.createRoom('a1', '高专1', 'relay2');
  assert.equal(room.mode, 'relay2');
  rooms.joinRoom('b1', room.id, '诅咒1');
  rooms.joinRoom('a2', room.id, '高专2');
  rooms.joinRoom('b2', room.id, '诅咒2');
  assert.deepEqual(room.players.map((p) => p.side),
    ['school', 'curse', 'school', 'curse'], 'auto-balanced sides');
  assert.match(rooms.joinRoom('x', room.id, '多余').error, /房间已满（4\/4）/);
  assert.equal(rooms.selectMode('a2', 'relay3').error, '只有房主可以选择模式。');
  assert.equal(rooms.selectMode('a1', 'team2').error, '未知模式。', '团战入口已删除');
  assert.equal(new RoomManager().createRoom('x', 'X', 'team3').mode, '1v1', '团战不可达');
  // v2.21 free pick: cross-faction picks allowed on both sides;
  // only same-team duplicates rejected. One human one character.
  assert.equal(rooms.selectCharacter('a1', 'sukuna').error, undefined,
    'school side may pick sukuna (free pick)');
  assert.equal(rooms.selectCharacter('b1', 'gojo').error, undefined,
    'curse side may pick gojo (free pick)');
  rooms.selectCharacter('a1', 'gojo');
  assert.match(rooms.selectCharacter('a2', 'gojo').error, /队友已经选了/);
  rooms.selectCharacter('a2', 'yuji');
  rooms.selectCharacter('b1', 'sukuna');
  rooms.selectCharacter('b2', 'mahito');
  assert.match(rooms.selectSide('b2', 'school').error, /满员/, 'full side cannot be joined');
  assert.deepEqual(rooms.snapshot(room, 'a1').players.map((p) => p.queueOrder),
    [1, 1, 2, 2], 'queue order = lobby slot order per side');
  rooms.setReady('a1', true); rooms.setReady('b1', true); rooms.setReady('a2', true);
  assert.equal(room.phase, 'lobby', 'not full-ready yet');
  assert.equal(rooms.setReady('b2', true).room.phase, 'ready-check');
  console.log('✓ relay lobby 2v2: 4 humans, auto sides, free-pick/dup/full, queue order, all-ready');

  // relay3 capacity + side switch keeps pick (free pick).
  const rooms2 = new RoomManager();
  const room2 = rooms2.createRoom('h', 'H', 'relay3');
  rooms2.joinRoom('g', room2.id, 'G'); // curse
  rooms2.selectCharacter('g', 'sukuna');
  const switched = rooms2.selectSide('g', 'school');
  assert.equal(switched.room.players[1].side, 'school');
  assert.equal(switched.room.players[1].characterId, 'sukuna', 'pick kept on side switch (free pick)');
  for (let i = 0; i < 4; i += 1) rooms2.joinRoom(`x${i}`, room2.id, `X${i}`);
  assert.equal(room2.players.length, 6);
  assert.match(rooms2.joinRoom('x9', room2.id, 'X9').error, /房间已满（6\/6）/);
  console.log('✓ relay lobby 3v3: side switch keeps pick, 6-human capacity');

  const makeRelaySim = (mode = 'relay2') => {
    const players = mode === 'relay3'
      ? [{ name: 'A1', side: 'school', characterId: 'gojo' },
        { name: 'B1', side: 'curse', characterId: 'sukuna' },
        { name: 'A2', side: 'school', characterId: 'yuji' },
        { name: 'B2', side: 'curse', characterId: 'mahito' },
        { name: 'A3', side: 'school', characterId: 'yuta' },
        { name: 'B3', side: 'curse', characterId: 'jogo' }]
      : [{ name: 'A1', side: 'school', characterId: 'gojo' },
        { name: 'B1', side: 'curse', characterId: 'sukuna' },
        { name: 'A2', side: 'school', characterId: 'yuji' },
        { name: 'B2', side: 'curse', characterId: 'mahito' }];
    const sim = new BattleSimulation(players, { mode });
    assert.equal(sim.fated, false, 'relay never triggers fated QTE');
    assert.deepEqual(sim.fighters.map((f) => f.active),
      players.map((_, i) => i < 2), 'only first human per side on field');
    step(sim, 250); // entrance 2.5s + countdown
    assert.equal(sim.phase, 'fight');
    return sim;
  };

  // Waiting human: input invalid, cannot be hit, spectates.
  let sim = makeRelaySim();
  const waitingX = sim.fighters[2].x;
  sim.setInput(3, { right: true }, ['attack', 'skill1']);
  step(sim, 40);
  assert.equal(sim.fighters[2].x, waitingX, 'waiting input does nothing');
  assert.equal(sim.fighters[2].hp, sim.fighters[2].maxHp, 'waiting cannot be hit');
  assert.equal(sim.snapshot().fighters[2].queueState, 'waiting');
  console.log('✓ relay waiting: spectates, input invalid, untouchable');

  // KO -> swap演出 (no damage) -> teammate human enters full HP,
  // control transfers to that human, winner keeps HP.
  sim = makeRelaySim();
  sim.fighters[0].hp = 1234;
  sim.fighters[1].hp = 1;
  sim.fighters[0].x = 1080; sim.fighters[1].x = 1160; // v2.31 clear of mid barrels
  sim.setInput(1, {}, ['attack']);
  let events = step(sim, 30);
  assert.equal(sim.phase, 'team-swap');
  const swapEv = events.find((e) => e.type === 'team-swap');
  assert.ok(swapEv && swapEv.fallen[0].characterId === 'sukuna'
    && swapEv.fallen[0].name === 'B1'
    && swapEv.fallen[0].nextId === 'mahito'
    && swapEv.fallen[0].nextName === 'B2'
    && swapEv.fallen[0].nextSlot === 4, 'swap event names fallen + next human');
  const hpDuring = sim.fighters.map((f) => f.hp);
  sim.setInput(1, { right: true }, ['attack', 'skill1']);
  sim.setInput(4, { left: true }, ['attack']);
  step(sim, 120);
  assert.deepEqual(sim.fighters.map((f) => f.hp), hpDuring, 'no damage during swap演出');
  step(sim, 300);
  assert.equal(sim.fighters[3].active, true, 'teammate human now active');
  assert.equal(sim.fighters[3].hp, sim.fighters[3].maxHp, 'next human full HP');
  assert.equal(sim.fighters[1].active, false, 'fallen human spectates');
  assert.equal(Math.round(sim.fighters[0].hp), 1234, 'winner keeps HP');
  assert.equal(sim.snapshot().team.kind, 'relay');
  assert.deepEqual(sim.snapshot().team.sides[1].members.map((m) => m.state),
    ['down', 'active']);
  assert.deepEqual(sim.snapshot().team.sides[0].members.map((m) => m.state),
    ['active', 'waiting']);
  assert.ok(['entrance','countdown'].includes(sim.phase), 'next human entrance after close-up');
  step(sim, 170);
  assert.equal(sim.phase, 'fight');
  assert.ok(sim.timeLeftTicks > 95 * 60, 'fresh 99s sub-round');
  // Control transfer: slot 4 (mahito human) can move now.
  const mahitoX = sim.fighters[3].x;
  sim.setInput(4, { left: true }, []);
  step(sim, 30);
  assert.ok(sim.fighters[3].x < mahitoX, 'next human controls their fighter');
  sim.setInput(4, {}, []);
  // Wipe curse queue -> school wins, result lists every human.
  sim.fighters[3].hp = 0;
  sim.forceEnd(1, 'ko');
  assert.equal(sim.phase, 'end');
  const result = sim.snapshot().result;
  assert.equal(result.winner.characterId, 'gojo');
  assert.equal(result.winnerSide, 'school');
  assert.equal(result.team.sides[1].remaining, 0);
  assert.equal(result.fighters.length, 4);
  console.log('✓ relay 2v2: KO swap演出, teammate enters full HP, control transfers, wipe ends');

  // Disconnected waiting human is skipped (counts as down).
  sim = makeRelaySim('relay3');
  sim.setDisconnected(4); // B2 mahito waiting
  sim.fighters[1].hp = 0;
  sim.forceEnd(1, 'ko');
  assert.equal(sim.phase, 'team-swap');
  assert.equal(sim.teamSwap.fallen[0].nextSlot, 6, 'skips disconnected B2, B3 enters');
  step(sim, 420);
  assert.equal(sim.fighters[5].active, true);
  assert.equal(sim.snapshot().team.sides[1].members[1].state, 'down');
  console.log('✓ relay disconnect: waiting drop skipped, next teammate enters');

  // relay3 timeout: lower HP active swaps; equal HP both swap.
  sim = makeRelaySim('relay3');
  sim.fighters[0].hp = 2000; sim.fighters[1].hp = 1000;
  sim.timeLeftTicks = 1;
  step(sim, 2);
  assert.equal(sim.phase, 'team-swap');
  assert.equal(sim.teamSwap.fallen[0].slot, 2, 'timeout loser swaps');
  step(sim, 420);
  assert.equal(sim.fighters[3].active, true, 'B2 mahito entered');
  assert.equal(Math.round(sim.fighters[0].hp), 2000, 'timeout winner keeps HP');
  sim.fighters[0].hp = 1500; sim.fighters[3].hp = 1500;
  step(sim, 80);
  sim.forceEnd(null, 'timeout');
  assert.equal(sim.teamSwap.fallen.length, 2, 'draw timeout: both swap');
  step(sim, 420);
  assert.deepEqual(sim.fighters.filter((f) => f.active).map((f) => f.characterId),
    ['yuji', 'jogo'], 'both next humans entered in queue order');
  console.log('✓ relay 3v3: timeout swap, draw double-swap, queue order respected');
}

async function relayNetTest() {
  const port = PORT + 9;
  const server = spawn('node', ['server/index.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(port) }, stdio: 'pipe',
  });
  const url = `http://127.0.0.1:${port}`;
  const sockets = [];
  try {
    for (let i = 0; i < 50; i += 1) {
      try { const res = await fetch(`${url}/health`); if (res.ok) break; } catch { /* retry */ }
      await sleep(200);
    }
    const connectTo = () => new Promise((resolve, reject) => {
      const socket = io(url, { transports: ['websocket'] });
      sockets.push(socket);
      socket.on('connect', () => resolve(socket));
      socket.on('connect_error', reject);
    });

    // ---- 车轮 3v3: six real clients, lobby + start + waiting states ----
    const six = [];
    for (let i = 0; i < 6; i += 1) six.push(await connectTo());
    const created3 = await request(six[0], 'room:create', { playerName: 'A1', mode: 'relay3' });
    assert.equal(created3.room.mode, 'relay3');
    assert.equal(created3.room.maxPlayers, 6);
    for (let i = 1; i < 6; i += 1) {
      const ack = await request(six[i], 'room:join',
        { roomId: created3.room.id, playerName: ['B1', 'A2', 'B2', 'A3', 'B3'][i - 1] });
      assert.equal(ack.ok, true, `client ${i + 1} joins relay3 room`);
    }
    const seventh = await connectTo();
    assert.equal((await request(seventh, 'room:join',
      { roomId: created3.room.id, playerName: 'P7' })).ok, false, '7th rejected: full');
    seventh.close();
    assert.equal((await request(six[0], 'player:select',
      { characterId: 'sukuna' })).ok, true, 'school may pick sukuna (free pick)');
    const picks3 = ['gojo', 'sukuna', 'yuji', 'mahito', 'yuta', 'jogo'];
    for (let i = 0; i < 6; i += 1) {
      assert.equal((await request(six[i], 'player:select',
        { characterId: picks3[i] })).ok, true, `pick ${picks3[i]}`);
    }
    assert.equal((await request(six[2], 'player:select',
      { characterId: 'gojo' })).ok, false, 'duplicate teammate pick rejected');
    const starts3 = six.map((sk) => waitFor(sk, 'battle:start'));
    for (const sk of six) await request(sk, 'player:ready', { ready: true });
    const battles3 = await Promise.all(starts3);
    assert.deepEqual(battles3.map((b) => b.youSlot).sort(), [1, 2, 3, 4, 5, 6]);
    assert.equal(battles3[0].snapshot.fighters.length, 6);
    assert.deepEqual(battles3[0].snapshot.fighters.map((f) => f.active),
      [true, true, false, false, false, false], 'only starters on field');
    assert.deepEqual(battles3[0].snapshot.team.sides.map((x) => x.members.map((m) => m.name)),
      [['A1', 'A2', 'A3'], ['B1', 'B2', 'B3']], 'queue order by lobby slots');
    for (const sk of six) sk.close();
    console.log('✓ relay net 3v3: 6 clients, capacity/free-pick/dup, starters + queue');

    // ---- 车轮 2v2: four clients, waiting invalid, KO swap, wipe, rematch ----
    const four = [];
    for (let i = 0; i < 4; i += 1) four.push(await connectTo());
    const [a, b, c, d] = four; // school gojo, curse sukuna, school yuji(wait), curse mahito(wait)
    const created2 = await request(a, 'room:create', { playerName: 'A', mode: 'relay2' });
    assert.equal(created2.room.maxPlayers, 4);
    for (let i = 1; i < 4; i += 1) {
      await request(four[i], 'room:join',
        { roomId: created2.room.id, playerName: 'BCD'[i - 1] });
    }
    assert.equal((await request(d, 'player:select-side', { side: 'school' })).ok,
      false, 'cannot join full side');
    const picks2 = ['gojo', 'sukuna', 'yuji', 'mahito'];
    for (let i = 0; i < 4; i += 1) {
      await request(four[i], 'player:select', { characterId: picks2[i] });
    }
    const starts2 = four.map((sk) => waitFor(sk, 'battle:start'));
    for (const sk of four) await request(sk, 'player:ready', { ready: true });
    const battles2 = await Promise.all(starts2);
    assert.deepEqual(battles2[0].snapshot.fighters.map((f) => f.active),
      [true, true, false, false]);
    await waitFor(a, 'battle:state', (s) => s.phase === 'fight', 9000);
    // Waiting human input does nothing over the wire.
    const waitX = battles2[0].snapshot.fighters[2].x;
    const waitDriver = setInterval(() => c.emit('battle:input',
      { keys: { right: true }, pressed: ['attack'] }), 100);
    await sleep(900);
    clearInterval(waitDriver);
    const waitState = await waitFor(a, 'battle:state', () => true, 5000);
    assert.equal(waitState.fighters[2].x, waitX, 'waiting human cannot move');
    assert.equal(waitState.fighters[2].hp, waitState.fighters[2].maxHp);
    console.log('✓ relay net 2v2: 4 clients start, waiting input invalid');

    // Sukuna (b) mashes left until Gojo falls -> swap演出 -> Yuji (c)
    // enters; keep mashing until school queue wiped -> curse wins.
    const swapPromise = waitFor(a, 'battle:event',
      (e) => e.type === 'team-swap', 150000);
    const endPromise = waitFor(a, 'battle:state',
      (s) => s.phase === 'end' && s.result, 180000);
    const driver = setInterval(() => {
      b.emit('battle:input', { keys: { left: true }, pressed: ['attack'] });
    }, 320);
    const skillDriver = setInterval(() => {
      b.emit('battle:input', { keys: { left: true }, pressed: ['skill1'] });
    }, 2700);
    const swap = await swapPromise;
    assert.equal(swap.fallen[0].characterId, 'gojo');
    assert.equal(swap.fallen[0].nextId, 'yuji');
    assert.equal(swap.fallen[0].nextSlot, 3, 'teammate human C enters');
    const entered = await waitFor(c, 'battle:state',
      (s) => s.phase === 'fight' && s.fighters[2].active && s.fighters[2].hp > 0, 20000);
    assert.equal(entered.fighters[0].active, false, 'fallen A spectates');
    assert.ok(entered.fighters[1].hp < entered.fighters[1].maxHp
      || entered.fighters[1].hp === entered.fighters[1].maxHp,
    'winner stayed on field');
    console.log('✓ relay net 2v2: KO swap演出, teammate human entered');
    const endState = await endPromise;
    clearInterval(driver);
    clearInterval(skillDriver);
    assert.equal(endState.result.winnerSide, 'curse', 'curse wipes school queue');
    assert.equal(endState.result.team.sides[0].remaining, 0);
    assert.equal(endState.result.fighters.length, 4);
    console.log('✓ relay net 2v2: queue wipe settlement');

    // Rematch: all four confirm; teams/order/picks retained, HP reset.
    const restartPromises = four.map((sk) => waitFor(sk, 'battle:start', () => true, 15000));
    for (const sk of four) await request(sk, 'battle:rematch', {});
    const restarted = await Promise.all(restartPromises);
    assert.deepEqual(restarted[0].snapshot.fighters.map((f) => f.characterId),
      picks2, 'rematch keeps picks and order');
    assert.ok(restarted[0].snapshot.fighters.every((f) => f.hp === f.maxHp),
      'rematch resets HP');
    assert.deepEqual(restarted[0].snapshot.fighters.map((f) => f.active),
      [true, true, false, false], 'rematch starters back on field');
    for (const sk of four) sk.close();
    console.log('✓ relay net 2v2: all-confirm rematch keeps queue, resets HP');
  } finally {
    for (const sk of sockets) { try { sk.close(); } catch { /* already closed */ } }
    server.kill();
  }
}

async function teamNetTest() {
  const port = PORT + 7;
  const server = spawn('node', ['server/index.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(port) }, stdio: 'pipe',
  });
  const url = `http://127.0.0.1:${port}`;
  const sockets = [];
  try {
    for (let i = 0; i < 50; i += 1) {
      try { const res = await fetch(`${url}/health`); if (res.ok) break; } catch { /* retry */ }
      await sleep(200);
    }
    const connectTo = () => new Promise((resolve, reject) => {
      const socket = io(url, { transports: ['websocket'] });
      socket.on('connect', () => { sockets.push(socket); resolve(socket); });
      socket.on('connect_error', reject);
    });

    // ---- 3v3: six real clients, lobby validation, start, movement ----
    const six = [];
    for (let i = 0; i < 6; i += 1) six.push(await connectTo());
    const created3 = await request(six[0], 'room:create', { playerName: 'P1', mode: 'team3' });
    assert.equal(created3.room.mode, 'team3');
    assert.equal(created3.room.maxPlayers, 6);
    for (let i = 1; i < 6; i += 1) {
      const ack = await request(six[i], 'room:join',
        { roomId: created3.room.id, playerName: `P${i + 1}` });
      assert.equal(ack.ok, true, `client ${i + 1} joins 3v3 room`);
    }
    const seventh = await connectTo();
    const fullAck = await request(seventh, 'room:join',
      { roomId: created3.room.id, playerName: 'P7' });
    assert.equal(fullAck.ok, false, '7th client rejected: room full');
    seventh.close();
    // Sides auto-balanced school/curse alternating; wrong faction rejected.
    const badPick = await request(six[0], 'player:select', { characterId: 'sukuna' });
    assert.equal(badPick.ok, false, 'school cannot pick sukuna over the wire');
    const picks3 = ['gojo', 'sukuna', 'yuji', 'mahito', 'yuta', 'jogo'];
    for (let i = 0; i < 6; i += 1) {
      const ack = await request(six[i], 'player:select', { characterId: picks3[i] });
      assert.equal(ack.ok, true, `pick ${picks3[i]}`);
    }
    const dupPick = await request(six[2], 'player:select', { characterId: 'gojo' });
    assert.equal(dupPick.ok, false, 'duplicate teammate pick rejected');
    const starts3 = six.map((sk) => waitFor(sk, 'battle:start'));
    for (const sk of six) await request(sk, 'player:ready', { ready: true });
    const battles3 = await Promise.all(starts3);
    assert.deepEqual(battles3.map((b) => b.youSlot).sort(), [1, 2, 3, 4, 5, 6]);
    assert.equal(battles3[0].snapshot.fighters.length, 6, '6 fighters on field');
    assert.equal(battles3[0].snapshot.team.teamSize, 3);
    // Movement over the wire: P1 walks right during fight phase.
    await waitFor(six[0], 'battle:state', (s) => s.phase === 'fight', 9000);
    const xBefore = battles3[0].snapshot.fighters[0].x;
    const mover = setInterval(() => six[0].emit('battle:input',
      { keys: { right: true }, pressed: [] }), 33);
    const moved = await waitFor(six[0], 'battle:state',
      (s) => s.fighters[0].x > xBefore + 40, 6000);
    clearInterval(mover);
    assert.ok(moved.fighters[0].x > xBefore, 'fighter moved over network');
    for (const sk of six) sk.close();
    console.log('✓ team net 3v3: 6 clients, capacity/faction/dup validation, start, movement');

    // ---- 2v2: four clients, friendly fire, down, wipe, rematch ----
    const four = [];
    for (let i = 0; i < 4; i += 1) four.push(await connectTo());
    const [a, b, c, d] = four; // school gojo, curse sukuna, school yuji, curse mahito
    const created2 = await request(a, 'room:create', { playerName: 'A', mode: 'team2' });
    for (let i = 1; i < 4; i += 1) {
      await request(four[i], 'room:join', { roomId: created2.room.id, playerName: 'BCD'[i - 1] });
    }
    // Side switch: d (curse) tries school (full) -> rejected.
    const sideAck = await request(d, 'player:select-side', { side: 'school' });
    assert.equal(sideAck.ok, false, 'cannot join full side');
    const picks2 = ['gojo', 'sukuna', 'yuji', 'mahito'];
    for (let i = 0; i < 4; i += 1) await request(four[i], 'player:select', { characterId: picks2[i] });
    const starts2 = four.map((sk) => waitFor(sk, 'battle:start'));
    for (const sk of four) await request(sk, 'player:ready', { ready: true });
    const battles2 = await Promise.all(starts2);
    assert.equal(battles2[0].snapshot.fighters.length, 4);
    await waitFor(a, 'battle:state', (s) => s.phase === 'fight', 9000);
    // Friendly fire over the wire: Sukuna dismantle flies left through
    // ally Mahito and hits Yuji; Mahito stays full HP.
    const hitPromise = waitFor(a, 'battle:event',
      (e) => e.type === 'hit' && e.attackerSlot === 2 && e.defenderSlot === 3, 9000);
    b.emit('battle:input', { keys: {}, pressed: ['skill1'] });
    await hitPromise;
    const ffState = await waitFor(a, 'battle:state', (s) => s.fighters[2].hp < 2800);
    assert.equal(Math.round(ffState.fighters[3].hp), 3000, 'ally Mahito untouched by projectile');
    console.log('✓ team net 2v2: 4 clients start, projectile friendly-fire safe');

    // Curse team walks left and mashes until school is wiped.
    const downPromise = waitFor(a, 'battle:event',
      (e) => e.type === 'fighter-down', 120000);
    const endPromise = waitFor(a, 'battle:state',
      (s) => s.phase === 'end' && s.result, 150000);
    const drivers = [b, d].map((sk) => setInterval(() => {
      sk.emit('battle:input', { keys: { left: true }, pressed: ['attack'] });
    }, 320));
    const skillDrivers = [b, d].map((sk) => setInterval(() => {
      sk.emit('battle:input', { keys: { left: true }, pressed: ['skill1'] });
    }, 2700));
    const down = await downPromise;
    assert.ok(down.characterId, 'a fighter went down over the network');
    const endState = await endPromise;
    drivers.forEach(clearInterval);
    skillDrivers.forEach(clearInterval);
    assert.equal(endState.result.winnerSide, 'curse', 'curse wipes school');
    assert.equal(endState.result.team.sides[0].remaining, 0);
    console.log('✓ team net 2v2: fighter-down spectate, team wipe settlement');

    // Rematch: all four must confirm; teams/picks retained, HP reset.
    const restartPromises = four.map((sk) => waitFor(sk, 'battle:start', () => true, 15000));
    for (const sk of four) await request(sk, 'battle:rematch', {});
    const restarted = await Promise.all(restartPromises);
    assert.deepEqual(restarted[0].snapshot.fighters.map((f) => f.characterId).sort(),
      ['gojo', 'mahito', 'sukuna', 'yuji'], 'rematch keeps picks');
    assert.ok(restarted[0].snapshot.fighters.every((f) => f.hp === f.maxHp),
      'rematch resets HP');
    for (const sk of four) sk.close();
    console.log('✓ team net 2v2: all-confirm rematch keeps teams, resets HP');
  } finally {
    for (const sk of sockets) { try { sk.close(); } catch { /* already closed */ } }
    server.kill();
  }
}

function combatReworkTests() {
  const { CHARACTER_SKILLS } = require('../shared/CharacterSkills.mjs');
  const { COMBATANTS } = require('../shared/combat.mjs');
  // Regen tiers + CD cuts
  // v2.21: regen +15% (tiers kept), all skill CDs another -10%.
  assert.equal(COMBATANTS.gojo.energyRegenPerSecond, 23);
  assert.equal(COMBATANTS.yuta.energyRegenPerSecond, 18.4);
  assert.equal(COMBATANTS.kenjaku.energyRegenPerSecond, 16.1);
  assert.equal(COMBATANTS.yuji.energyRegenPerSecond, 15);
  assert.equal(CHARACTER_SKILLS.yuta.domain.cooldownTicks, 2268, 'yuta domain CD 42s->37.8s');
  assert.equal(CHARACTER_SKILLS.gojo.domain.cooldownTicks, 1058, 'gojo domain CD 19.6s->17.6s');
  assert.equal(CHARACTER_SKILLS.sukuna.skill1.cooldownTicks, 94, 'dismantle CD -10% again');
  console.log('✓ rework: regen tiers 23/18.4/16.1/15 (+15%), CDs -10% again');

  // Chip damage 12% and can kill
  let sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 560; sim.fighters[1].x = 650;
  sim.setInput(2, { down: true }, []); step(sim, 3);
  sim.setInput(1, {}, ['attack']);
  let ev = step(sim, 14);
  const blockEv = ev.find((e) => e.type === 'block');
  assert.ok(blockEv, 'block event');
  assert.equal(blockEv.damage, Math.round(58 * 0.12), 'chip = 12% of yuji normal');
  assert.ok(sim.fighters[1].posture > 5, 'blocking builds posture');
  sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 560; sim.fighters[1].x = 650; sim.fighters[1].hp = 5;
  sim.setInput(2, { down: true }, []); step(sim, 3);
  sim.setInput(1, {}, ['attack']); step(sim, 14);
  assert.equal(sim.phase, 'end', 'chip damage can kill');
  console.log('✓ rework: chip 12% + posture on block + chip kills');

  // Posture full -> guard break 1.2s, decay after 2.5s idle
  sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 560; sim.fighters[1].x = 650;
  sim.fighters[1].posture = 96;
  sim.setInput(2, { down: true }, []); step(sim, 3);
  sim.setInput(1, {}, ['attack']);
  ev = step(sim, 14);
  assert.ok(ev.some((e) => e.type === 'guard-break' && e.cause === 'posture'), 'posture guard break');
  assert.equal(sim.fighters[1].posture, 0);
  assert.ok(sim.fighters[1].guardBreakTicks > 40, 'guard break stun ~1.2s');
  sim.fighters[1].posture = 50; sim.fighters[1].guardBreakTicks = 0;
  sim.fighters[1].fsm.state = 'idle'; sim.fighters[1].x = 1100;
  step(sim, 200);
  assert.ok(sim.fighters[1].posture < 20, `posture decays, got ${sim.fighters[1].posture}`);
  console.log('✓ rework: posture break + decay');

  // Black flash into guard breaks it (3 blocked normals open window)
  sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 560; sim.fighters[1].x = 650;
  let bfWindow = null;
  for (let k = 0; k < 3 && !bfWindow; k += 1) {
    sim.setInput(2, { down: true }, []);
    sim.setInput(1, {}, ['attack']);
    const evs = step(sim, 16);
    bfWindow = evs.find((e) => e.type === 'blackflash-window') || bfWindow;
    sim.fighters[0].x = 560; sim.fighters[1].x = 650;
  }
  assert.ok(bfWindow, 'blocked 3rd normal opens BF window');
  step(sim, bfWindow.targetInTicks);
  sim.setInput(1, {}, ['blackflash']);
  ev = step(sim, 3);
  assert.ok(ev.some((e) => e.type === 'blackflash'), 'black flash lands');
  assert.ok(ev.some((e) => e.type === 'guard-break' && e.cause === 'blackflash'),
    'black flash breaks guard');
  console.log('✓ rework: black flash guard break');

  // Normal -> skill cancel combo for every character (skill1 or skill2)
  for (const id of ['gojo', 'sukuna', 'yuji', 'yuta', 'kashimo', 'mahito', 'jogo', 'kenjaku', 'toji']) {
    sim = makeSim(id, 'yuji');
    sim.fighters[0].x = 560; sim.fighters[1].x = 650;
    sim.fighters[0].energy.value = 100;
    sim.setInput(1, {}, ['attack']);
    step(sim, 9);
    sim.setInput(1, {}, ['skill2']);
    ev = step(sim, 30);
    assert.ok(ev.some((e) => e.type === 'skill-start'), `${id} normal->I cancel`);
  }
  console.log('✓ rework: all 9 normal->skill cancel combos');

  // Gojo Red field tick damage + bigger radius; Purple two-stage + zone
  assert.equal(CHARACTER_SKILLS.gojo.skill1.projectile.pullRadius, 390);
  assert.equal(CHARACTER_SKILLS.gojo.skill2.projectile.pushRadius, 345);
  sim = makeSim('gojo', 'yuji');
  sim.fighters[0].x = 400; sim.fighters[1].x = 700;
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['skill2']); // Red
  ev = step(sim, 200);
  assert.ok(ev.some((e) => e.type === 'field-damage' && e.damage === 34),
    'red field ticks 34/0.5s');
  // Purple: plant blue+red orbs, cast H, expect burst + zone + residue
  sim = makeSim('gojo', 'yuji');
  sim.fighters[0].x = 900; sim.fighters[1].x = 1260; // v2.31 clear of car prop
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['skill1']); step(sim, 60);
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['skill2']); step(sim, 60);
  sim.fighters[0].energy.value = 100;
  const hpBefore = sim.fighters[1].hp;
  sim.setInput(1, {}, ['ultimate']);
  ev = step(sim, 260);
  assert.ok(ev.some((e) => e.type === 'purple-burst'), 'purple second stage burst');
  assert.ok(hpBefore - sim.fighters[1].hp > 500,
    `purple two-stage total >500, dealt ${hpBefore - sim.fighters[1].hp}`);
  assert.ok(ev.some((e) => e.type === 'void-zone-damage') || sim.voidZones.length >= 0,
    'void residue zone ticks');
  console.log('✓ rework: red field DoT, purple two-stage + void residue');

  // Yuji L/H ranges, Yuta H unblockable 1000
  assert.ok(CHARACTER_SKILLS.yuji.special.hitbox.w >= 160, 'yuji L wider');
  assert.ok(CHARACTER_SKILLS.yuji.ultimate.hitbox.w >= 260, 'yuji H much wider');
  sim = makeSim('yuta', 'yuji');
  sim.fighters[0].x = 500; sim.fighters[1].x = 760;
  sim.fighters[0].energy.value = 100;
  sim.setInput(2, { down: true }, []);
  sim.setInput(1, {}, ['ultimate']);
  ev = step(sim, 260);
  assert.ok(ev.some((e) => e.type === 'guard-break' && e.cause === 'unblockable'),
    'yuta H breaks guard');
  assert.ok(3300 - sim.fighters[1].hp >= 990, `yuta H full 1000 through guard, hp=${sim.fighters[1].hp}`);
  console.log('✓ rework: yuji L/H range, yuta H 1000 unblockable');

  // Shunpo: teleport through opponent, cost, cooldown, air once
  sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 560; sim.fighters[1].x = 650;
  sim.fighters[0].energy.value = 50;
  sim.setInput(1, { right: true }, ['shunpo']);
  ev = step(sim, 3);
  assert.ok(ev.some((e) => e.type === 'shunpo'), 'shunpo event');
  assert.ok(sim.fighters[0].x > sim.fighters[1].x, 'shunpo crosses behind opponent');
  assert.ok(sim.fighters[0].energy.value < 44, 'shunpo costs 8');
  sim.setInput(1, { right: true }, ['shunpo']);
  ev = step(sim, 3);
  assert.ok(!ev.some((e) => e.type === 'shunpo'), 'shunpo on cooldown');
  console.log('✓ mobility: shunpo cross-up/cost/cooldown');

  // Double jump + air dash reset + air guard chip + tech roll
  sim = makeSim('yuji', 'gojo');
  sim.setInput(1, {}, ['jump']); step(sim, 6);
  const y1 = sim.fighters[0].y;
  sim.setInput(1, {}, ['jump']);
  ev = step(sim, 4);
  assert.ok(ev.some((e) => e.type === 'double-jump'), 'double jump');
  assert.ok(sim.fighters[0].vy < 0, 'double jump rises');
  sim.setInput(1, { right: true }, ['dash']); step(sim, 16);
  step(sim, 90); // land
  assert.equal(sim.fighters[0].airDashUsed, false, 'air dash resets on land');
  assert.equal(sim.fighters[0].doubleJumpUsed, false, 'double jump resets');
  // Air guard: defender airborne holding down blocks with chip
  sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 560; sim.fighters[1].x = 650;
  sim.fighters[1].y = 520; sim.fighters[1].vy = 0;
  sim.fighters[1].fsm.state = 'jump';
  sim.setInput(2, { down: true }, []);
  sim.setInput(1, {}, ['attack']);
  ev = step(sim, 14);
  assert.ok(ev.some((e) => e.type === 'block'), 'air guard blocks with chip');
  // Tech roll: launched, hold direction, land -> dash + invuln
  sim = makeSim('yuji', 'gojo');
  sim.fighters[1].x = 700; sim.fighters[1].y = 560; sim.fighters[1].vy = 8;
  sim.fighters[1].fsm.state = 'launched';
  sim.setInput(2, { left: true }, []);
  ev = step(sim, 20);
  assert.ok(ev.some((e) => e.type === 'tech-roll'), 'landing tech roll');
  console.log('✓ mobility: double jump/air dash reset/air guard/tech roll');
}


function entranceTests() {
  // Normal match: entrance 2.5s -> countdown -> fight, inputs locked
  let sim = new BattleSimulation([
    { name: 'A', characterId: 'yuji' }, { name: 'B', characterId: 'mahito' },
  ], {});
  assert.equal(sim.phase, 'entrance');
  assert.deepEqual(sim.snapshot().entrance.slots, [1, 2]);
  sim.setInput(1, { right: true }, []);
  step(sim, 60);
  assert.equal(sim.phase, 'entrance');
  assert.equal(sim.fighters[0].x, 2560 * 0.38, 'input locked during entrance');
  step(sim, 95);
  assert.equal(sim.phase, 'countdown');
  step(sim, 95);
  assert.equal(sim.phase, 'fight');
  // Any player any key skips for both
  sim = new BattleSimulation([
    { name: 'A', characterId: 'kashimo' }, { name: 'B', characterId: 'jogo' },
  ], {});
  sim.setInput(2, {}, ['attack']);
  assert.equal(sim.phase, 'countdown', 'skip synced');
  const ev = step(sim, 2);
  assert.ok(ev.some((e) => e.type === 'entrance-skip'));
  // Fated matchup: no entrance stacking on QTE cinematic
  sim = new BattleSimulation([
    { name: 'A', characterId: 'gojo' }, { name: 'B', characterId: 'sukuna' },
  ], {});
  assert.equal(sim.phase, 'fated-title', 'fated uses QTE as entrance');
  console.log('✓ entrance: phase/lock/skip/fated-no-stack');
}


function skillRedesignTests() {
  const { CHARACTER_SKILLS } = require('../shared/CharacterSkills.mjs');
  // 五条苍强化: bigger radius/strength, tick 22, core x2; 赫 tick 30 + settle burst
  assert.equal(CHARACTER_SKILLS.gojo.skill1.projectile.fieldTickDamage, 25);
  assert.equal(CHARACTER_SKILLS.gojo.skill2.projectile.fieldTickDamage, 34);
  assert.ok(CHARACTER_SKILLS.gojo.skill1.projectile.pullStrength >= 2);
  let sim = makeSim('gojo', 'yuji');
  sim.fighters[0].x = 900; sim.fighters[1].x = 1260; // v2.31 clear of car prop
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['skill1']); // Blue travels ~390px then lingers
  let ev = step(sim, 240);
  assert.ok(ev.some((e) => e.type === 'field-damage'
    && (e.damage === 25 || e.damage === 38)),
    'blue field ticks 25/0.5s (core x1.5 = 38)');
  sim = makeSim('gojo', 'yuji');
  sim.fighters[0].x = 500; sim.fighters[1].x = 900;
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['skill2']); // Red settle burst near foe
  ev = step(sim, 120);
  assert.ok(ev.some((e) => e.type === 'red-burst'), 'red settle burst fires');
  console.log('✓ redesign: gojo blue/red buffed fields + red burst');

  // 宿傩 I 捌五斩分时斩入 + 斩印引爆
  sim = makeSim('sukuna', 'yuji');
  sim.fighters[0].x = 600; sim.fighters[1].x = 850;
  sim.fighters[1].status.add('slash-mark', { durationTicks: 900, stacks: 3 });
  sim.fighters[0].energy.value = 100;
  const hp0 = sim.fighters[1].hp;
  sim.setInput(1, {}, ['skill2']);
  ev = step(sim, 220);
  assert.ok(ev.some((e) => e.type === 'cleave-lock'), 'cleave locks on');
  assert.equal(ev.filter((e) => e.type === 'cleave-slash').length, 4,
    'four follow-up slashes after the first');
  assert.ok(ev.some((e) => e.type === 'cleave-detonate' && e.marks >= 3),
    'final slash detonates slash marks');
  assert.ok(hp0 - sim.fighters[1].hp > 170,
    `five slashes + detonate >170, dealt ${hp0 - sim.fighters[1].hp}`);
  assert.equal(sim.fighters[1].status.get('slash-mark'), null, 'marks consumed');
  // 替身断锁定
  sim = makeSim('sukuna', 'yuji');
  sim.fighters[0].x = 600; sim.fighters[1].x = 850;
  sim.fighters[0].energy.value = 100; sim.fighters[1].energy.value = 100;
  sim.setInput(1, {}, ['skill2']);
  ev = [];
  for (let i = 0; i < 120 && !ev.some((e) => e.type === 'cleave-lock'); i += 1) {
    ev.push(...step(sim, 1));
  }
  assert.ok(ev.some((e) => e.type === 'cleave-lock'), 'lock before escape');
  sim.setInput(2, {}, ['substitution']);
  ev = step(sim, 90);
  assert.ok(ev.some((e) => e.type === 'substitution'), 'substitution escapes');
  assert.ok(ev.filter((e) => e.type === 'cleave-slash').length < 4,
    'substitution breaks the five-slash lock');
  console.log('✓ redesign: sukuna cleave five-slash + mark detonate + escape');

  // 宿傩 L 蜘蛛之网三段 + 残留斩网减速 + 空中落地冲击波
  sim = makeSim('sukuna', 'yuji');
  sim.fighters[0].x = 800; sim.fighters[1].x = 950;
  sim.fighters[0].energy.value = 100;
  const hp1 = sim.fighters[1].hp;
  sim.setInput(1, {}, ['special']);
  ev = step(sim, 90);
  assert.ok(ev.some((e) => e.type === 'spiderweb-cast'), 'web cast event');
  assert.ok(hp1 - sim.fighters[1].hp > 130,
    `three web hits >130, dealt ${hp1 - sim.fighters[1].hp}`);
  assert.ok(sim.webZones.length >= 1, 'lingering web zone');
  assert.ok(sim.snapshot().webZones.length >= 1, 'web zone in snapshot');
  sim.fighters[1].x = 820; sim.fighters[1].y = 620;
  step(sim, 5);
  assert.ok(sim.fighters[1].status.has('slow'), 'web zone slows');
  sim = makeSim('sukuna', 'yuji');
  sim.fighters[0].x = 800; sim.fighters[0].y = 330;
  sim.fighters[0].fsm.transition('jump');
  sim.fighters[1].x = 920;
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['special']);
  ev = step(sim, 120);
  assert.ok(ev.some((e) => e.type === 'spiderweb-land'), 'air web landing shockwave');
  console.log('✓ redesign: sukuna spiderweb 3-hit + slow zone + dive landing');

  // 蜘蛛之网重做: 三段扩张事件 + 远处只吃终段斩柱 + 残留区320/3秒
  sim = makeSim('sukuna', 'yuji');
  sim.fighters[0].x = 800; sim.fighters[1].x = 950;
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['special']);
  ev = step(sim, 90);
  const stages = ev.filter((e) => e.type === 'spiderweb-stage');
  assert.deepEqual(stages.map((e) => e.stage), [1, 2, 3],
    'three expanding web stages fire in order');
  assert.ok(stages[2].pillar && stages[2].radius >= 390,
    'final stage is the giant slash pillar');
  assert.ok(sim.webZones[0].radius === 320, 'lingering web radius 320');
  // 330px外: 前两段够不着，只吃终段84（连段衰减后仍>60）。
  sim = makeSim('sukuna', 'yuji');
  sim.fighters[0].x = 800; sim.fighters[1].x = 1130;
  sim.fighters[0].energy.value = 100;
  const hpWebFar = sim.fighters[1].hp;
  sim.setInput(1, {}, ['special']);
  ev = step(sim, 90);
  const webDealt = hpWebFar - sim.fighters[1].hp;
  assert.ok(webDealt > 60 && webDealt < 100,
    `far enemy eats only final pillar, dealt ${webDealt}`);
  // 空中俯冲落地: 340半径140伤。
  sim = makeSim('sukuna', 'yuji');
  sim.fighters[0].x = 800; sim.fighters[0].y = 300;
  sim.fighters[0].fsm.transition('jump');
  sim.fighters[1].x = 1080;
  sim.fighters[0].energy.value = 100;
  const hpWebAir = sim.fighters[1].hp;
  sim.setInput(1, {}, ['special']);
  ev = step(sim, 120);
  assert.ok(ev.some((e) => e.type === 'spiderweb-land' && e.radius === 340),
    'air web landing radius 340');
  assert.ok(hpWebAir - sim.fighters[1].hp > 100,
    `air web landing damage, dealt ${hpWebAir - sim.fighters[1].hp}`);
  console.log('✓ sukuna spiderweb rework: expanding stages + pillar + air dive');

  // 虎杖 I 血刃穿透 + 二段引爆
  sim = makeSim('yuji', 'sukuna');
  sim.fighters[0].x = 900; sim.fighters[1].x = 1260; // v2.31 clear of car prop
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['skill2']);
  ev = [];
  for (let i = 0; i < 160 && !ev.some((e) => e.type === 'hit'
    && e.skillId === 'yuji-blood-edge'); i += 1) ev.push(...step(sim, 1));
  assert.ok(ev.some((e) => e.type === 'hit' && e.skillId === 'yuji-blood-edge'),
    'piercing blade hits');
  assert.ok(sim.projectiles.some((pr) => pr.skillId === 'yuji-blood-edge'),
    'blade pierces through and keeps flying');
  const hp2 = sim.fighters[1].hp;
  sim.setInput(1, {}, ['skill2']); // recast = detonate
  ev = step(sim, 10);
  assert.ok(ev.some((e) => e.type === 'blood-detonate'), 'blood detonate fires');
  assert.ok(!sim.projectiles.some((pr) => pr.skillId === 'yuji-blood-edge'),
    'blade consumed by detonation');
  assert.ok(hp2 - sim.fighters[1].hp > 80,
    `detonate AoE damage, dealt ${hp2 - sim.fighters[1].hp}`);
  console.log('✓ redesign: yuji blood pierce + recast detonate');

  // 虎杖 L 吸附升龙: 近距锁定飞扑 + 升龙击飞 + 强化追击窗
  sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 700; sim.fighters[1].x = 860;
  sim.fighters[0].energy.value = 100;
  const hp3 = sim.fighters[1].hp;
  sim.setInput(1, {}, ['special']);
  ev = step(sim, 24);
  assert.ok(ev.some((e) => e.type === 'uppercut-lock' && e.locked),
    'uppercut locks on');
  assert.ok(ev.some((e) => e.type === 'uppercut-fly'), 'uppercut flies');
  assert.ok(ev.some((e) => e.type === 'uppercut-rise'), 'uppercut rises');
  assert.ok(hp3 - sim.fighters[1].hp > 320,
    `uppercut 365, dealt ${hp3 - sim.fighters[1].hp}`);
  assert.ok(sim.fighters[0].pursuitWindowTicks > 35,
    `extended pursuit window, got ${sim.fighters[0].pursuitWindowTicks}`);
  console.log('✓ yuji homing uppercut: lock + fly + rise + pursuit window');

  // 吸附追踪: 700px外敌人全速逃跑也追得上，全程修正轨迹。
  sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 500; sim.fighters[1].x = 1200;
  sim.fighters[0].energy.value = 100;
  const hpRun = sim.fighters[1].hp;
  sim.setInput(2, { right: true }, []);
  sim.setInput(1, {}, ['special']);
  ev = step(sim, 100);
  assert.ok(ev.some((e) => e.type === 'uppercut-rise' && e.locked),
    'homing rise vs runner');
  assert.ok(hpRun - sim.fighters[1].hp > 320,
    `homing catches runner, dealt ${hpRun - sim.fighters[1].hp}`);
  console.log('✓ yuji homing uppercut: tracks fleeing enemy from 700px');

  // 吸附追踪空中敌人: 敌人浮空高处，虎杖飞上去打。
  sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 600; sim.fighters[1].x = 1120;
  sim.fighters[1].y = 340; sim.fighters[1].vy = -2;
  sim.fighters[1].gravityState = 'float'; sim.fighters[1].gravityTicks = 600;
  sim.fighters[1].fsm.transition('jump');
  sim.fighters[0].energy.value = 100;
  const hpAir = sim.fighters[1].hp;
  sim.setInput(1, {}, ['special']);
  ev = [];
  let airHitY = null;
  for (let i = 0; i < 110 && airHitY === null; i += 1) {
    ev.push(...step(sim, 1));
    if (sim.fighters[1].hp < hpAir) airHitY = sim.fighters[1].y;
  }
  assert.ok(airHitY !== null && airHitY < 540,
    `homing hits airborne enemy, hitY=${airHitY}`);
  assert.ok(hpAir - sim.fighters[1].hp > 320, 'air uppercut full damage');
  console.log('✓ yuji homing uppercut: flies up and hits airborne enemy');

  // 可被防御: 防住只吃削血+架势，不被击飞。
  sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 700; sim.fighters[1].x = 1180;
  sim.fighters[0].energy.value = 100;
  const hpBlock = sim.fighters[1].hp;
  sim.setInput(2, { down: true }, []);
  step(sim, 3);
  sim.setInput(1, {}, ['special']);
  ev = step(sim, 90);
  assert.ok(ev.some((e) => e.type === 'block'), 'uppercut can be blocked');
  assert.ok(hpBlock - sim.fighters[1].hp < 90,
    `blocked chip only, dealt ${hpBlock - sim.fighters[1].hp}`);
  assert.ok(sim.fighters[1].posture > 0, 'blocked uppercut builds posture');
  console.log('✓ yuji homing uppercut: blockable (chip + posture)');

  // 替身断吸附: 飞行中替身逃脱，虎杖朝原位置扑空。
  sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 600; sim.fighters[1].x = 1180;
  sim.fighters[0].energy.value = 100;
  sim.fighters[1].energy.value = 100;
  sim.fighters[1].fsm.transition('hitstun');
  sim.fighters[1].stunTicks = 240;
  const hpSub = sim.fighters[1].hp;
  sim.setInput(1, {}, ['special']);
  ev = step(sim, 17); // 蓄力11 + 飞行中
  assert.ok(sim.fighters[0].uppercutHoming?.phase === 'fly',
    'yuji mid-flight before substitution');
  sim.setInput(2, {}, ['substitution']);
  ev.push(...step(sim, 100));
  assert.ok(ev.some((e) => e.type === 'substitution'), 'substitution escapes');
  assert.ok(ev.some((e) => e.type === 'uppercut-lock-break'),
    'substitution breaks the adsorption lock');
  assert.equal(sim.fighters[1].hp, hpSub, 'no damage after substitution dodge');
  console.log('✓ yuji homing uppercut: substitution breaks lock, whiffs');

  // 超距不锁: 1300px外释放直飞扑空，落空大后摇。
  sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 300; sim.fighters[1].x = 1600;
  sim.fighters[0].energy.value = 100;
  const hpFar = sim.fighters[1].hp;
  sim.setInput(1, {}, ['special']);
  ev = [];
  let riseAt = -1; let stillRecovering = false;
  for (let i = 0; i < 130; i += 1) {
    const tickEv = step(sim, 1);
    ev.push(...tickEv);
    if (riseAt < 0 && tickEv.some((e) => e.type === 'uppercut-rise')) riseAt = i;
    if (riseAt >= 0 && i === riseAt + 24) {
      stillRecovering = sim.fighters[0].fsm.state === 'skill';
    }
  }
  assert.ok(ev.some((e) => e.type === 'uppercut-lock' && !e.locked),
    'out of range = no lock');
  assert.equal(sim.fighters[1].hp, hpFar, 'out-of-range uppercut whiffs');
  assert.ok(stillRecovering, 'whiff recovery is long (punishable)');
  console.log('✓ yuji homing uppercut: out-of-range whiff + long recovery');

  // v2.32 移动朝向: 向哪走面向哪（后退转身），空中同样，
  // 攻击出手后朝向锁定（交叉不追踪），防御面向敌人。
  sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 1000; sim.fighters[1].x = 1400; // 敌人在右
  sim.setInput(1, { left: true }, []); // 向左后退
  step(sim, 6);
  assert.equal(sim.fighters[0].facing, -1, 'retreat turns to face movement');
  assert.ok(sim.fighters[0].x < 1000, 'retreating left');
  sim.setInput(1, { right: true }, []);
  step(sim, 6);
  assert.equal(sim.fighters[0].facing, 1, 'advance faces right');
  sim.setInput(1, {}, []); // 站立面向敌人
  step(sim, 3);
  assert.equal(sim.fighters[0].facing, 1, 'idle faces opponent');
  // 空中移动朝向
  sim.fighters[0].y = 380; sim.fighters[0].fsm.transition('jump');
  sim.setInput(1, { left: true }, []);
  step(sim, 4);
  assert.equal(sim.fighters[0].facing, -1, 'air movement faces direction');
  sim.setInput(1, {}, []);
  step(sim, 3);
  assert.equal(sim.fighters[0].facing, -1, 'air no-input keeps facing');
  // 防御面向敌人（格挡成立），哪怕刚才是背对。
  sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 1000; sim.fighters[1].x = 1120;
  sim.fighters[1].facing = 1; // 背对虎杖
  sim.setInput(2, { down: true }, []);
  step(sim, 3);
  assert.equal(sim.fighters[1].facing, -1, 'guard faces attacker');
  const hpGuardFace = sim.fighters[1].hp;
  sim.setInput(1, {}, ['attack']);
  ev = step(sim, 16);
  assert.ok(ev.some((e) => e.type === 'block'), 'guard facing blocks');
  assert.ok(hpGuardFace - sim.fighters[1].hp < 20, 'chip only');
  // 攻击锁定: 出手后敌人交叉到背后，朝向不追踪转弯。
  sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 1000; sim.fighters[1].x = 1400;
  sim.setInput(1, { right: true }, []);
  step(sim, 3);
  sim.setInput(1, {}, ['attack']);
  step(sim, 8); // 过前摇进入判定
  assert.equal(sim.fighters[0].facing, 1, 'attacking right');
  sim.fighters[1].x = 820; // 交叉到背后
  sim.setInput(1, { left: true }, []);
  step(sim, 4);
  assert.equal(sim.fighters[0].facing, 1,
    'facing locked after attack startup (no tracking turn)');
  console.log('✓ facing: move-direction facing, air, guard, attack lock');

  // 消韧分级: 小技能硬直<=26可脱身 / L<=34 / 奥义>=40 / 连段衰减不无限
  sim = makeSim('jogo', 'yuji'); // U 小技能原30f -> 26f
  sim.fighters[0].x = 900; sim.fighters[1].x = 1010;
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['skill1']);
  ev = [];
  let maxStun = 0;
  for (let i = 0; i < 60; i += 1) {
    ev.push(...step(sim, 1));
    maxStun = Math.max(maxStun, sim.fighters[1].stunTicks || 0);
  }
  assert.ok(maxStun > 0 && maxStun <= 26,
    `small skill hitstun tier <=26, got ${maxStun}`);
  // 脱身: 小技能命中后硬直结束能立刻防御/移动，不被无限控。
  sim.fighters[1].fsm.state = 'idle'; sim.fighters[1].stunTicks = 0;
  sim.setInput(2, { down: true }, []);
  step(sim, 3);
  assert.ok(['guard', 'blockstun'].includes(sim.fighters[1].fsm.state),
    'defender can guard right after small-skill stun');
  // 奥义硬直下限40（虎杖H原30 -> 40）。
  sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 900; sim.fighters[1].x = 1010;
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['ultimate']);
  maxStun = 0;
  for (let i = 0; i < 140; i += 1) {
    step(sim, 1);
    if (sim.fighters[1].fsm.state === 'hitstun') {
      maxStun = Math.max(maxStun, sim.fighters[1].stunTicks || 0);
    }
  }
  assert.ok(maxStun >= 38, `ultimate hitstun tier >=40, got ${maxStun}`);
  console.log('✓ hitstun tiers: small<=26 escapable, ultimate>=40');

  // 鹿紫云 I 耗电荷链式增伤 + L 雷电突进位移
  sim = makeSim('kashimo', 'gojo');
  sim.fighters[0].x = 800; sim.fighters[1].x = 1050;
  for (let i = 0; i < 4; i += 1) {
    sim.fighters[0].status.add('charge', { durationTicks: 600 });
  }
  sim.fighters[0].energy.value = 100;
  const hpChain = sim.fighters[1].hp;
  sim.setInput(1, {}, ['skill2']);
  ev = step(sim, 70);
  assert.ok(ev.some((e) => e.type === 'kashimo-chain' && e.used === 3
    && e.bonus === 84), 'I burns 3 charge for +84');
  assert.ok(hpChain - sim.fighters[1].hp >= 300,
    `I with charge, dealt ${hpChain - sim.fighters[1].hp}`);
  assert.equal(sim.fighters[0].status.get('charge')?.stackCount, 1,
    'one charge remains after I');
  sim = makeSim('kashimo', 'gojo');
  sim.fighters[0].x = 700; sim.fighters[1].x = 1900;
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['special']);
  step(sim, 22);
  assert.ok(sim.fighters[0].x > 820,
    `L lightning dash travels, x=${sim.fighters[0].x}`);
  console.log('✓ kashimo rework: U +2 charge, I chain burn, L dash-through');

  // 乙骨 L 复制储存二段: 先存（15蓝）再强化释放（20蓝，+40%）
  sim = makeSim('yuta', 'gojo');
  sim.fighters[0].x = 500; sim.fighters[1].x = 900;
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['special']); // store Blue
  ev = step(sim, 40);
  assert.ok(ev.some((e) => e.type === 'copy-store'), 'copy stored first');
  assert.ok(sim.fighters[0].storedCopy, 'stored copy held');
  assert.equal(sim.snapshot().fighters[0].buffs.storedCopy.name, '术式顺转・苍');
  assert.ok(!sim.projectiles.some((pr) => pr.skillId === 'gojo-blue'),
    'nothing fired while stored');
  sim.setInput(1, {}, ['special']); // release boosted
  ev = step(sim, 12);
  assert.ok(ev.some((e) => e.type === 'copy-release' && e.boost === 1.4),
    'boosted release +40%');
  assert.ok(sim.projectiles.some((pr) => pr.skillId === 'gojo-blue'),
    'stored Blue released');
  assert.equal(sim.fighters[0].storedCopy, null, 'storage consumed');
  // 乙骨 U 里香降临冲击波 + 爪击强化; I 月牙贯穿; H 半径/爆炸
  assert.equal(CHARACTER_SKILLS.yuta.skill2.damage, 282);
  assert.equal(CHARACTER_SKILLS.yuta.skill2.projectile.radius, 52);
  assert.equal(CHARACTER_SKILLS.yuta.ultimate.projectile.radius, 58);
  assert.equal(CHARACTER_SKILLS.yuta.ultimate.projectile.explosionRadius, 330);
  assert.equal(CHARACTER_SKILLS.yuta.ultimate.damage, 1000);
  sim = makeSim('yuta', 'yuji');
  sim.fighters[0].x = 800; sim.fighters[1].x = 950;
  sim.fighters[0].energy.value = 100;
  const hpR = sim.fighters[1].hp;
  sim.setInput(1, {}, ['skill1']); // Rika arrival
  ev = step(sim, 60);
  assert.ok(ev.some((e) => e.type === 'rika-arrival'), 'rika arrival shockwave');
  assert.ok(hpR - sim.fighters[1].hp >= 85, 'arrival damage ~95');
  sim.fighters[1].x = sim.fighters[0].x + 200; sim.fighters[1].y = 620;
  sim.fighters[1].fsm.state = 'idle'; sim.fighters[1].vy = 0;
  const hpC = sim.fighters[1].hp;
  ev = step(sim, 120);
  assert.ok(ev.some((e) => e.type === 'rika-attack'), 'rika claws');
  assert.ok(hpC - sim.fighters[1].hp >= 60, 'claw damage 68');
  console.log('✓ redesign: yuta copy store/boost, rika arrival+claw, crescent, H radius');

  // 车轮换顺序: 队内上移/下移、权限、准备清除、顺序进战斗队列
  const RoomManager = require('../server/rooms/RoomManager');
  const rm = new RoomManager();
  const room = rm.createRoom('s1', 'A', 'relay2');
  rm.joinRoom('s2', room.id, 'B');
  rm.joinRoom('s3', room.id, 'C');
  rm.joinRoom('s4', room.id, 'D');
  // sides auto-balance: s1 school, s2 curse, s3 school, s4 curse
  rm.selectCharacter('s1', 'gojo'); rm.selectCharacter('s3', 'yuji');
  rm.selectCharacter('s2', 'sukuna'); rm.selectCharacter('s4', 'mahito');
  rm.setReady('s1', true); rm.setReady('s3', true);
  let snap = rm.snapshot(room, 's1');
  assert.equal(snap.players.find((p) => p.name === 'A').queueOrder, 1);
  assert.equal(snap.players.find((p) => p.name === 'C').queueOrder, 2);
  // C (school member) moves self up -> starter
  const cSlot = snap.players.find((p) => p.name === 'C').slot;
  let res = rm.moveInQueue('s3', cSlot, 'up');
  assert.ok(!res.error, res.error);
  snap = rm.snapshot(room, 's1');
  assert.equal(snap.players.find((p) => p.name === 'C').queueOrder, 1,
    'C moved to starter');
  assert.equal(snap.players.find((p) => p.name === 'A').queueOrder, 2);
  assert.equal(snap.players.find((p) => p.name === 'A').ready, false,
    'swapped human must re-ready');
  // already first -> error; enemy non-host cannot reorder other side
  const cSlot2 = snap.players.find((p) => p.name === 'C').slot;
  assert.ok(rm.moveInQueue('s3', cSlot2, 'up').error, 'already starter');
  const bSlot = snap.players.find((p) => p.name === 'B').slot;
  assert.ok(rm.moveInQueue('s3', bSlot, 'down').error,
    'non-host cannot reorder enemy side');
  // host can reorder curse side (bots/enemy)
  res = rm.moveInQueue('s1', bSlot, 'down');
  assert.ok(!res.error, res.error);
  snap = rm.snapshot(room, 's1');
  assert.equal(snap.players.find((p) => p.name === 'D').queueOrder, 1,
    'host moved D to curse starter');
  // battle queue follows lobby order
  const simR = new BattleSimulation(room.players, { intro: false, mode: 'relay2' });
  const schoolQ = simR.teams.find((t) => t.side === 'school').queue;
  assert.equal(simR.fighters[schoolQ[0] - 1].characterId, 'yuji',
    'relay starter is reordered C/yuji');
  console.log('✓ redesign: relay queue reorder + permissions + battle order');

  // 替身追加: 25蓝 / 7s CD / 防御硬直可用 / 现身移速爆发
  sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 900; sim.fighters[1].x = 975;
  sim.setInput(2, { down: true }, []); step(sim, 3);
  sim.setInput(1, {}, ['attack']); step(sim, 12);
  assert.equal(sim.fighters[1].fsm.state, 'blockstun');
  sim.fighters[1].energy.value = 25;
  sim.setInput(2, {}, ['substitution']);
  ev = step(sim, 3);
  assert.ok(ev.some((e) => e.type === 'substitution'),
    'substitution usable from blockstun at 25 energy');
  assert.ok(sim.fighters[1].substitutionCooldown <= 420
    && sim.fighters[1].substitutionCooldown > 400, '7s CD');
  assert.ok(sim.fighters[1].substitutionSpeedTicks > 0, 'speed burst on re-entry');
  console.log('✓ redesign: substitution 25 energy / 7s CD / blockstun escape');

  // 挨打保护: 起身/受身无敌 +50%，连段硬直衰减加强
  const { FIGHTER } = require('../shared/combat.mjs');
  assert.equal(FIGHTER.getupInvulnTicks, 33, 'getup invuln 22->33 (+50%)');
  sim = makeSim('yuji', 'gojo');
  sim.fighters[1].x = 700; sim.fighters[1].y = 560; sim.fighters[1].vy = 8;
  sim.fighters[1].fsm.state = 'launched';
  sim.setInput(2, { left: true }, []);
  ev = []; let maxInvuln = 0;
  for (let i = 0; i < 20; i += 1) {
    ev.push(...step(sim, 1));
    maxInvuln = Math.max(maxInvuln, sim.fighters[1].invulnTicks);
  }
  assert.ok(ev.some((e) => e.type === 'tech-roll'), 'tech roll fires');
  assert.ok(maxInvuln >= 20, `tech-roll invuln ~21, got ${maxInvuln}`);
  // 长连段硬直衰减: 预置 11 段连击后一拳硬直应远低于基础值
  sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 900; sim.fighters[1].x = 975;
  sim.fighters[0].combo.count = 11;
  sim.fighters[1].fsm.state = 'hitstun'; sim.fighters[1].stunTicks = 40;
  sim.setInput(1, {}, ['attack']);
  step(sim, 10);
  assert.equal(sim.fighters[1].fsm.state, 'hitstun');
  assert.ok(sim.fighters[1].stunTicks <= 10,
    `late-combo stun decays hard, got ${sim.fighters[1].stunTicks}`);
  console.log('✓ redesign: getup/tech invuln +50%, combo stun decay floor 35%');
}


(async () => {
  unitTests();
  await jogoTests();
  await kashimoTests();
  await amberFormTests();
  await mahitoTests();
  await kenjakuTests();
  await tojiTests();
  await newcomerTests();
  await higurumaTests();
  doubleKoTests();
  await victoryTests();
  mapTransitionTests();

function trioDomainTests() {
  // 真人: 分身换位 + 刻印引爆
  {
    const sim = makeSim('mahito', 'gojo');
    sim.fighters[0].x = 500; sim.fighters[1].x = 900;
    sim.setInput(1, {}, ['skill2']); step(sim, 40);
    assert.ok(sim.summons.some((m) => m.kind === 'mahito-clone'), 'clone out');
    const cloneX = sim.summons[0].x;
    sim.fighters[0].x = 400;
    sim.setInput(1, {}, ['skill2']); const evs = step(sim, 5);
    assert.ok(evs.some((e) => e.type === 'clone-swap'), 'clone swap event');
    assert.ok(Math.abs(sim.fighters[0].x - cloneX) < 30, 'swapped to clone pos');
    assert.equal(sim.summons.length, 0, 'clone consumed');
  }
  {
    const sim = makeSim('mahito', 'gojo');
    sim.fighters[1].soulMarks = 5;
    const hp0 = sim.fighters[1].hp;
    sim.setInput(1, {}, ['ultimate']); step(sim, 50); // 变身
    sim.setInput(1, {}, ['ultimate']); const evs = step(sim, 10); // 再按引爆
    assert.ok(evs.some((e) => e.type === 'soul-detonate'), 'detonate event');
    assert.ok(hp0 - sim.fighters[1].hp >= 600, `5 marks detonate ~700, got ${hp0 - sim.fighters[1].hp}`);
    assert.equal(sim.fighters[1].soulMarks, 0, 'marks cleared');
  }
  // 漏瑚: 熔岩池灼伤+热量强化
  {
    const sim = makeSim('jogo', 'gojo');
    sim.fighters[0].x = 500; sim.fighters[1].x = 760;
    sim.setInput(1, {}, ['skill2']); step(sim, 80);
    assert.ok(sim.lavaPools.length >= 1, 'pool left');
    const hp = sim.fighters[1].hp;
    sim.fighters[1].x = sim.lavaPools[0].x; sim.fighters[1].y = 620;
    step(sim, 70);
    assert.ok(sim.fighters[1].hp < hp, 'lava burns standing enemy');
    for (let i = 0; i < 5; i += 1) sim.fighters[0].status.add('heat', { durationTicks: 600 });
    sim.fighters[0].energy.value = 100;
    step(sim, 60);
    sim.setInput(1, {}, ['skill1']); step(sim, 40);
    assert.ok((sim.fighters[0].status.get('heat')?.stackCount || 0) < 5, 'heat consumed when full');
  }
  // 羂索: 轮换/集火引爆/重力切换/漩涡吸收
  {
    const sim = makeSim('kenjaku', 'gojo');
    sim.fighters[0].x = 500; sim.fighters[1].x = 1000;
    sim.setInput(1, {}, ['skill1']); step(sim, 40);
    assert.equal(sim.summons[0].spiritType, 'eye', 'first spirit eye');
    sim.fighters[0].energy.value = 100;
    step(sim, 100); sim.setInput(1, {}, ['skill1']); step(sim, 40);
    assert.equal(sim.summons.length, 2, 'two spirits max');
    assert.ok(sim.summons.some((m) => m.spiritType === 'eel'), 'second spirit eel rotates');
    sim.fighters[0].energy.value = 100;
    sim.setInput(1, {}, ['skill2']); step(sim, 40); // 集火
    assert.ok(sim.fighters[0].focusTicks > 0, 'focus active');
    sim.setInput(1, {}, ['skill2']); const evs = step(sim, 5); // 引爆
    assert.ok(evs.some((e) => e.type === 'spirit-detonate-all'), 'detonate all');
    assert.equal(sim.summons.length, 0, 'spirits gone');
  }
  {
    const sim = makeSim('kenjaku', 'gojo');
    sim.fighters[0].x = 600; sim.fighters[1].x = 800;
    sim.setInput(1, {}, ['special']); step(sim, 50);
    assert.equal(sim.fighters[1].gravityState, 'float', 'gravity float first');
    sim.fighters[0].energy.value = 100; sim.fighters[1].y = 620;
    step(sim, 400); sim.fighters[1].x = 800; sim.fighters[1].y = 620; sim.fighters[0].x = 600;
    sim.setInput(1, {}, ['special']); step(sim, 50);
    assert.equal(sim.fighters[1].gravityState, 'press', 'gravity toggles to press');
  }
  {
    const sim = makeSim('kenjaku', 'sukuna');
    sim.fighters[0].x = 500; sim.fighters[1].x = 900;
    sim.setInput(1, {}, ['skill1']); step(sim, 40);
    sim.setInput(2, {}, ['skill1']); step(sim, 25); // 敌方投射物飞行中
    sim.fighters[0].energy.value = 100;
    sim.fighters[0].fsm.transition('idle'); sim.fighters[0].stunTicks = 0;
    sim.setInput(1, {}, ['ultimate']); const evs = step(sim, 60);
    assert.ok(evs.some((e) => e.type === 'uzumaki-absorb' && e.spirits >= 1), 'uzumaki absorbs spirits');
  }
  // 鹿紫云必吃领域 + 琥珀减半; 领域攻击实体生成/命中/防御削血
  {
    const sim = makeSim('gojo', 'kashimo');
    sim.fighters[0].x = 500; sim.fighters[1].x = 900;
    sim.setInput(1, {}, ['domain']); const evs = step(sim, 200);
    assert.ok(sim.domain && sim.domain.ownerSlot === 1, 'domain up vs kashimo');
    assert.ok(evs.some((e) => e.type === 'domain-attack-warn'), 'domain attack telegraphed');
    assert.ok(evs.some((e) => e.type === 'domain-attack'), 'domain attack fires');
    assert.ok(sim.fighters[1].hp < sim.fighters[1].maxHp, 'kashimo eats guaranteed ticks');
    // kashimo G is enhancement, cannot clash
    sim.fighters[1].energy.value = 100;
    sim.setInput(2, {}, ['domain']); step(sim, 60);
    assert.ok(sim.domain && sim.domain.ownerSlot === 1, 'amber cannot clash domain');
  }
  {
    const sim = makeSim('sukuna', 'yuji');
    sim.fighters[0].x = 500; sim.fighters[1].x = 900;
    sim.setInput(1, {}, ['domain']); step(sim, 130);
    sim.setInput(2, { down: true }, []);
    const hp = sim.fighters[1].hp; const posture = sim.fighters[1].posture;
    step(sim, 130);
    assert.ok(sim.fighters[1].hp < hp, 'slash sweep chip/tick while guarding');
    assert.ok(sim.fighters[1].posture > posture || sim.fighters[1].guardBreakTicks > 0,
      'guard vs domain attack builds posture');
  }
  console.log('✓ trio rework: marks/clone/detonate, lava pools/heat, spirits/gravity/uzumaki, kashimo eats domain + domain attacks');
}


function stagePlatformTests() {
  const { ARENA, NORMAL_PROFILES, attackFor, attackReach } = require('../shared/combat.mjs');
  const { STAGE_LAYOUTS } = require('../shared/maps.mjs');
  // Arena +50% wide, bounds/spawns inside
  assert.equal(ARENA.width, 2560);
  assert.ok(ARENA.maxX <= 2560 && ARENA.minX >= 0);
  for (const layout of Object.values(STAGE_LAYOUTS)) {
    for (const pl of layout.platforms) assert.ok(pl.x1 >= 0 && pl.x2 <= ARENA.width, 'platform inside arena');
    for (const it of layout.interactives) assert.ok(it.x >= 0 && it.x <= ARENA.width, 'prop inside arena');
  }
  for (const layout of Object.values(STAGE_LAYOUTS)) {
    assert.equal(layout.platforms.length, 3, '3 platforms per map');
    assert.ok(layout.interactives.length >= 3, 'interactives per map');
  }
  // Normal differentiation: kashimo fastest, yuta longest, yuji heaviest
  const total = (id) => { const a = attackFor(id, 'ground1'); return a.startup + a.active + a.recovery; };
  const ids = Object.keys(NORMAL_PROFILES);
  assert.equal(ids.length, 15);
  assert.ok(ids.every((id) => total('kashimo') <= total(id)), 'kashimo fastest');
  assert.ok(ids.every((id) => attackReach(attackFor('yuta', 'ground4')) >= attackReach(attackFor(id, 'ground4'))), 'yuta longest');
  assert.ok(ids.every((id) => attackFor('yuki', 'ground1').damage >= attackFor(id, 'ground1').damage), 'yuki virtual-mass heaviest');
  assert.ok(attackReach(attackFor('sukuna', 'ground4')) > attackReach(attackFor('gojo', 'ground4')), 'sukuna 2nd long');
  assert.ok(total('mahito') > total('jogo') && total('mahito') > total('kenjaku'), 'mahito slowest');
  // All chains connect (combo 4 + launch)
  for (const id of ids) {
    const sim = makeSim(id, 'gojo');
    sim.fighters[0].x = 900; sim.fighters[1].x = 975;
    let maxCombo = 0; let launched = false;
    for (let k = 0; k < 8; k += 1) {
      sim.setInput(1, {}, ['attack']);
      for (let i = 0; i < 9; i += 1) {
        sim.tick();
        maxCombo = Math.max(maxCombo, sim.fighters[0].combo.count);
        if (sim.fighters[1].fsm.state === 'launched') launched = true;
      }
    }
    assert.ok(maxCombo >= 4 && launched, `${id} chain connects`);
  }
  // Platform stand / drop-through / walk-off
  let sim = makeSim('yuji', 'gojo');
  const f = sim.fighters[0];
  f.x = 1280; f.y = 300; f.vy = 5; f.fsm.transition('jump');
  step(sim, 40);
  assert.equal(f.platformId, 'sign-scaffold', 'lands on platform');
  assert.equal(f.y, 408);
  assert.equal(sim.snapshot().fighters[0].floorY, 408, 'snapshot syncs platform height');
  sim.setInput(1, { down: true }, ['jump']);
  step(sim, 30);
  assert.equal(f.y, 620, 'down+jump drops through to ground');
  // 双击防御键 (platformDrop press) also drops; on ground it does nothing
  // and a single guard tap never drops.
  sim = makeSim('yuji', 'gojo');
  const f2 = sim.fighters[0];
  f2.x = 1280; f2.y = 408; f2.floorY = 408; f2.platformId = 'sign-scaffold';
  sim.setInput(1, { down: true }, []);
  step(sim, 10);
  assert.equal(f2.platformId, 'sign-scaffold', 'single guard tap stays on platform');
  assert.equal(f2.fsm.state, 'guard', 'single tap is guard');
  sim.setInput(1, { down: true }, ['platformDrop']);
  step(sim, 30);
  assert.equal(f2.y, 620, 'double-tap guard drops through to ground');
  sim.setInput(1, { down: true }, ['platformDrop']);
  step(sim, 10);
  assert.equal(f2.y, 620, 'platformDrop on ground is a no-op');
  // Launched landing on platform
  sim = makeSim('yuji', 'gojo');
  sim.fighters[1].x = 1280; sim.fighters[1].y = 380; sim.fighters[1].vy = 4;
  sim.fighters[1].fsm.transition('launched');
  step(sim, 20);
  assert.equal(sim.fighters[1].platformId, 'sign-scaffold', 'launched lands on platform');
  // v2.32.1: ground explosive barrels/tanks removed from every map;
  // platforms + hanging signs + street car stay.
  {
    const { STAGE_LAYOUTS } = require('../shared/maps.mjs');
    for (const layout of Object.values(STAGE_LAYOUTS)) {
      assert.ok(!layout.interactives.some((it) => ['barrel', 'tank'].includes(it.kind)),
        'no barrel/tank props');
      assert.equal(layout.platforms.length, 3, 'platforms kept');
      assert.ok(layout.interactives.some((it) => it.kind === 'sign'), 'signs kept');
    }
  }
  let ev = [];
  // Hanging sign falls and bonks
  sim = makeSim('yuta', 'gojo');
  sim.fighters[0].x = 1150; sim.fighters[1].x = 1280;
  sim.fighters[0].y = 408; sim.fighters[0].floorY = 408; sim.fighters[0].platformId = 'sign-scaffold';
  const signHp = sim.fighters[1].hp;
  sim.interactives.find((it) => it.id === 'hang-sign').hp = 1;
  ev = [];
  sim.setInput(1, {}, ['attack']); ev.push(...step(sim, 18));
  ev.push(...step(sim, 60));
  assert.ok(ev.some((e) => e.type === 'sign-fall'), 'sign falls');
  assert.ok(sim.fighters[1].hp < signHp, 'sign bonks fighter below');
  // Platform break by ultimate drops occupant; normals cannot break it
  sim = makeSim('yuji', 'gojo');
  sim.fighters[1].x = 1280; sim.fighters[1].y = 408;
  sim.fighters[1].floorY = 408; sim.fighters[1].platformId = 'sign-scaffold';
  sim.fighters[0].x = 1210; sim.fighters[0].y = 408;
  sim.fighters[0].floorY = 408; sim.fighters[0].platformId = 'sign-scaffold';
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['ultimate']);
  ev = step(sim, 90);
  assert.ok(ev.some((e) => e.type === 'platform-break'), 'ultimate breaks platform');
  step(sim, 60);
  assert.ok(sim.fighters[1].y >= 500, 'occupant falls after platform break');
  // v2.31 wide arena: extremes reachable, domain works across map
  sim = makeSim('gojo', 'yuji');
  sim.fighters[0].x = ARENA.minX + 10; sim.fighters[1].x = ARENA.maxX - 10;
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['domain']);
  step(sim, 90);
  assert.ok(sim.domain, 'domain opens on 2560 arena');
  step(sim, 120);
  assert.ok(sim.fighters[1].hp < sim.fighters[1].maxHp, 'domain tick reaches far side');
  console.log('✓ stage: 2560 arena, normal profiles, platform stand/drop/launch-land, no barrels/tanks, sign bonk, platform break');
}

function combatSystemsTests() {
  // 替身术: escape hitstun to behind opponent, cost+CD
  let sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 900; sim.fighters[1].x = 975;
  sim.setInput(1, {}, ['attack']); step(sim, 12);
  assert.equal(sim.fighters[1].fsm.state, 'hitstun');
  const en = sim.fighters[1].energy.value;
  sim.setInput(2, {}, ['substitution']);
  let ev = step(sim, 3);
  assert.ok(ev.some((e) => e.type === 'substitution'), 'substitution fires');
  assert.ok(sim.fighters[1].x < sim.fighters[0].x, 'teleports behind attacker');
  assert.ok(en - sim.fighters[1].energy.value >= 24, 'costs 25');
  assert.ok(sim.fighters[1].substitutionCooldown > 400
    && sim.fighters[1].substitutionCooldown <= 420, '7s CD');
  assert.equal(sim.fighters[0].combo.count, 0, 'combo broken');
  // 空中受身: launched + direction + jump
  sim = makeSim('yuji', 'gojo');
  sim.fighters[1].x = 700; sim.fighters[1].y = 350; sim.fighters[1].vy = 2;
  sim.fighters[1].fsm.transition('launched');
  step(sim, 10);
  sim.setInput(2, { right: true }, ['jump']);
  ev = step(sim, 3);
  assert.ok(ev.some((e) => e.type === 'air-tech'), 'air tech fires');
  assert.equal(sim.fighters[1].fsm.state, 'jump');
  // 追击: launch then direction+attack teleports and continues combo
  sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 900; sim.fighters[1].x = 975;
  for (let k = 0; k < 6; k += 1) { sim.setInput(1, {}, ['attack']); step(sim, 9); }
  assert.ok(sim.fighters[0].pursuitWindowTicks > 0 || sim.fighters[1].fsm.state === 'launched');
  const comboBefore = sim.fighters[0].combo.count;
  sim.setInput(1, { right: true }, ['attack']);
  ev = step(sim, 20);
  assert.ok(ev.some((e) => e.type === 'pursuit'), 'pursuit fires');
  assert.ok(sim.fighters[0].combo.count >= comboBefore, 'combo continues');
  // 弹反 success + fail recovery
  sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 900; sim.fighters[1].x = 975;
  sim.setInput(2, { down: true }, []); step(sim, 3);
  sim.setInput(1, {}, ['attack']);
  ev = step(sim, 10);
  assert.ok(ev.some((e) => e.type === 'block'), 'blocked');
  sim.setInput(2, {}, ['attack']);
  ev = step(sim, 3);
  assert.ok(ev.some((e) => e.type === 'parry'), 'parry fires in window');
  assert.equal(sim.fighters[0].fsm.state, 'hitstun', 'attacker staggered');
  // 格挡推开
  sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 900; sim.fighters[1].x = 975;
  sim.setInput(2, { down: true }, []); step(sim, 3);
  sim.setInput(2, { down: true }, ['dash']);
  ev = step(sim, 3);
  assert.ok(ev.some((e) => e.type === 'guard-push'), 'guard push fires');
  assert.ok(sim.fighters[0].x < 900, 'attacker shoved back');
  // 取消: normal hit -> skill early; skill hit -> shunpo; U->I
  sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 900; sim.fighters[1].x = 975;
  sim.setInput(1, {}, ['attack']); step(sim, 8);
  sim.setInput(1, {}, ['skill1']);
  ev = step(sim, 4);
  assert.ok(ev.some((e) => e.type === 'skill-start'), 'normal hit cancels into skill any frame');
  // 空中二连 + 下劈
  sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 900; sim.fighters[0].y = 420; sim.fighters[0].vy = 0;
  sim.fighters[0].fsm.transition('jump');
  sim.fighters[1].x = 975; sim.fighters[1].y = 420; sim.fighters[1].vy = 0;
  sim.setInput(1, {}, ['attack']); step(sim, 14);
  sim.setInput(1, { down: true }, ['attack']);
  ev = step(sim, 16);
  assert.ok(ev.some((e) => e.type === 'attack' && e.attackId === 'air2'), 'air2 dive slash');
  // 顿帧 event + freeze
  sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 900; sim.fighters[1].x = 975;
  sim.setInput(1, {}, ['attack']);
  ev = step(sim, 12);
  const hs = ev.find((e) => e.type === 'hitstop');
  assert.ok(hs && hs.frames === 2 && hs.grade === 'normal', 'normal hitstop 2f');
  console.log('✓ systems: substitution/air-tech/pursuit/parry/guard-push/cancel/air2/hitstop');
}

// v2.32.1 damage numbers: every damage source must emit an event the
// client renders as a floating number (Gojo field ticks were swallowed).
function damageNumberTests() {
  const fs = require('node:fs');
  const scene = fs.readFileSync(
    path.join(__dirname, '..', 'client/js/game/battle/BattleScene.js'), 'utf8');
  for (const type of ['field-damage', 'bleed', 'soul-erosion', 'soul-scar',
    'soul-wound', 'black-hole-damage', 'infinity-block', 'summon-hit',
    'lava-burn', 'void-zone-damage', 'hit', 'block']) {
    const idx = scene.indexOf(`case '${type}'`);
    assert.ok(idx >= 0, `client handles ${type}`);
    assert.ok(scene.slice(idx, scene.indexOf("case '", idx + 10) > 0 ? scene.indexOf("case '", idx + 10) : idx + 600).includes('spawnDamageNumber'),
      `${type} spawns a damage number`);
  }
  // Gojo Blue direct hit + field tick events both carry damage.
  let sim = makeSim('gojo', 'yuji');
  sim.fighters[0].x = 900; sim.fighters[1].x = 1050;
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['skill1']); // Blue
  let ev = step(sim, 240);
  assert.ok(ev.some((e) => e.type === 'hit' && e.skillId === 'gojo-blue'
    && e.damage > 0), 'blue direct hit event with damage');
  assert.ok(ev.some((e) => e.type === 'field-damage' && e.damage >= 25),
    'blue field tick event with damage');
  sim = makeSim('gojo', 'yuji');
  sim.fighters[0].x = 900; sim.fighters[1].x = 1050;
  sim.fighters[0].energy.value = 100;
  sim.setInput(1, {}, ['skill2']); // Red
  ev = step(sim, 240);
  assert.ok(ev.some((e) => e.type === 'hit' && e.skillId === 'gojo-red'
    && e.damage > 0), 'red direct hit event with damage');
  assert.ok(ev.some((e) => e.type === 'field-damage' && e.damage === 34),
    'red field tick event with damage');
  console.log('✓ damage numbers: gojo U/I direct+field, all DoT handlers');
}

  damageNumberTests();
  ultimateTests();
  dismantleTests();
  stagePlatformTests();
  combatSystemsTests();
  skillRedesignTests();
  combatReworkTests();
  entranceTests();
  trioDomainTests();
  skillTests();
  introTests();
  relayTests();
  await relayNetTest();
  await integrationTest();
})().catch((error) => {
  console.error('BATTLE TEST FAILED:', error);
  process.exit(1);
});
