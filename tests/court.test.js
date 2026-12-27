'use strict';
/**
 * v2.30 court + turning tests:
 *  - 诛伏赐死 never clashes: cast into an enemy domain, and an enemy
 *    domain cast into the court, both coexist (double guaranteed-hit,
 *    court confiscation/trial/background priority).
 *  - Death sentence: deterministic roll injection (满5罪15%/有罪10%),
 *    execution, Nobara undying counterplay, Toji/Maki immune
 *    (ordinary guilty only).
 *  - Turning: neutral 1-tick facing, attack-startup micro-adjust
 *    (locked after active), air steering, run reversal blend.
 */
const assert = require('node:assert');
const BattleSimulation = require('../server/battle/BattleSimulation');

function makeSim(a, b) {
  const sim = new BattleSimulation([
    { name: 'A', characterId: a }, { name: 'B', characterId: b },
  ], { intro: false });
  sim.deathRoll = () => 0.99; // no death unless a test injects it
  for (let i = 0; i < 150; i += 1) sim.tick();
  assert.equal(sim.phase, 'fight');
  return sim;
}
function step(sim, ticks) {
  const events = [];
  for (let i = 0; i < ticks; i += 1) events.push(...sim.tick());
  return events;
}
function cast(sim, slot, kind, ticks = 80) {
  sim.setInput(slot, {}, [kind]);
  return step(sim, ticks);
}
function openCourt(sim, slot = 1, charges = 4) {
  const foe = sim.fighters[slot === 1 ? 1 : 0];
  foe.crimeCharges = charges; foe.crimeOwner = slot;
  sim.fighters[slot - 1].energy.value = 100;
  cast(sim, slot, 'domain', 40);
  assert.equal(sim.phase, 'domain-cinematic', 'court cinematic');
  // v2.32.3: unskippable + timer frozen during the cinematic.
  const timeFrozen = sim.timeLeftTicks;
  sim.setInput(slot === 1 ? 2 : 1, {}, ['attack', 'skill1']);
  step(sim, 60);
  assert.equal(sim.phase, 'domain-cinematic', 'court cinematic unskippable');
  assert.equal(sim.timeLeftTicks, timeFrozen, 'timer frozen in cinematic');
  for (let i = 0; i < 300 && sim.phase === 'domain-cinematic'; i += 1) {
    step(sim, 1);
  }
  assert.equal(sim.phase, 'fight', 'court active after full cinematic');
}

// 1) Enemy domain cast INTO the court: coexist, court not cancelled.
{
  const sim = makeSim('higuruma', 'gojo');
  openCourt(sim, 1, 4);
  assert.ok(sim.domain?.def.id === 'higuruma-deadly-sentencing');
  assert.ok(sim.fighters[1].status.has('confiscation'), 'gojo confiscated');
  sim.fighters[1].energy.value = 100;
  sim.fighters[1].fsm.transition('idle'); sim.fighters[1].stunTicks = 0;
  const ev = cast(sim, 2, 'domain', 70);
  assert.ok(!ev.some((e) => e.type === 'domain-clash'), 'no clash into court');
  assert.ok(ev.some((e) => e.type === 'domain-coexist'), 'coexist event');
  assert.ok(sim.domain && sim.courtDomain, 'both domains up');
  assert.ok(sim.fighters[1].status.has('confiscation'),
    'confiscation survives enemy domain');
  const snap = sim.snapshot();
  assert.equal(snap.domain.skillId, 'higuruma-deadly-sentencing',
    'court background priority');
  assert.ok(snap.domain.coexisting && snap.domain.enemyDomain,
    'enemy domain reported in snapshot');
  // Double guaranteed-hit: both fighters take domain ticks.
  const hpH = sim.fighters[0].hp; const hpG = sim.fighters[1].hp;
  step(sim, 160);
  assert.ok(sim.fighters[0].hp < hpH, 'higuruma eats gojo domain ticks');
  assert.ok(sim.fighters[1].hp < hpG, 'gojo eats court ticks');
  console.log('✓ court: enemy domain coexists, double guaranteed-hit');
}

// 2) Court cast into enemy domain (covered in battle.test too) +
//    innocent verdict ends ONLY the court, enemy domain remains.
{
  const sim = makeSim('gojo', 'higuruma');
  sim.fighters[0].energy.value = 100;
  cast(sim, 1, 'domain', 60);
  assert.ok(sim.domain, 'gojo domain up');
  openCourt(sim, 2, 1); // charges 1 -> innocent at first trial
  assert.ok(sim.domain && sim.courtDomain, 'coexist after court cast');
  const ev = step(sim, 230);
  assert.ok(ev.some((e) => e.type === 'trial-verdict' && !e.guilty),
    'innocent verdict');
  assert.equal(sim.courtDomain, null, 'court ended on innocent');
  assert.ok(sim.domain, 'enemy domain survives innocent verdict');
  assert.ok(!sim.fighters[0].status.has('confiscation'),
    'confiscation lifted, enemy domain remains');
  console.log('✓ court: innocent ends court only');
}

// 3) Death sentence: injected roll executes (满5罪 -> 15% bracket).
{
  const sim = makeSim('higuruma', 'yuji');
  sim.deathRoll = () => 0; // force death sentence
  openCourt(sim, 1, 5);
  const ev = step(sim, 230);
  const death = ev.find((e) => e.type === 'death-sentence');
  assert.ok(death, 'death sentence event');
  assert.equal(death.chance, 0.15, 'full charges -> 15%');
  assert.equal(death.charges, 5);
  assert.ok(sim.fighters[1].hp <= 0, 'defendant executed');
  assert.equal(sim.phase, 'end', 'execution ends round');
  console.log('✓ court: death sentence executes (injected roll)');
}

// 4) Death sentence bracket at 3-4 charges is 10%; high roll = guilty.
{
  const sim = makeSim('higuruma', 'yuji');
  sim.deathRoll = () => 0.5; // above 10% -> ordinary guilty
  openCourt(sim, 1, 3);
  const ev = step(sim, 230);
  assert.ok(!ev.some((e) => e.type === 'death-sentence'), 'no death on high roll');
  assert.ok(ev.some((e) => e.type === 'trial-verdict' && e.guilty), 'guilty');
  assert.ok(sim.fighters[1].hp > 0, 'defendant alive');
  assert.ok(sim.fighters[0].executionerSword, 'sword granted');
  console.log('✓ court: guilty bracket 10%, high roll survives');
}

// 5) Nobara undying will counterplays the death sentence.
{
  const sim = makeSim('higuruma', 'nobara');
  sim.deathRoll = () => 0;
  openCourt(sim, 1, 5);
  const ev = step(sim, 230);
  assert.ok(ev.some((e) => e.type === 'death-sentence'), 'death rolled');
  assert.equal(sim.fighters[1].hp, 1, 'undying leaves 1HP');
  assert.equal(sim.phase, 'fight', 'round continues');
  console.log('✓ court: nobara undying counterplays death sentence');
}

// 6) Toji/Maki immune: no death, no confiscation, ordinary guilty.
for (const id of ['toji', 'maki']) {
  const sim = makeSim('higuruma', id);
  sim.deathRoll = () => 0; // would execute anyone else
  openCourt(sim, 1, 5);
  assert.ok(!sim.fighters[1].status.has('confiscation'),
    `${id} not confiscated`);
  const ev = step(sim, 230);
  assert.ok(!ev.some((e) => e.type === 'death-sentence'),
    `${id} immune to death sentence`);
  assert.ok(ev.some((e) => e.type === 'trial-verdict' && e.guilty),
    `${id} ordinary guilty verdict`);
  assert.ok(sim.fighters[1].hp > 0, `${id} alive`);
  assert.ok(sim.fighters[0].executionerSword, `${id}: sword still granted`);
}
console.log('✓ court: toji/maki immune, ordinary guilty only');

// 7) Turning: neutral facing flips in 1 tick.
{
  const sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 800; sim.fighters[1].x = 700; // foe on the left
  sim.fighters[0].facing = 1;
  step(sim, 1);
  assert.equal(sim.fighters[0].facing, -1, 'neutral turn in 1 tick');
}
// 8) Attack startup micro-adjust; locked once active.
{
  const sim = makeSim('yuji', 'gojo');
  sim.fighters[0].x = 800; sim.fighters[1].x = 900;
  sim.fighters[0].facing = 1;
  sim.setInput(1, { right: true }, ['attack']);
  sim.tick(); // attack starts facing right, in startup
  sim.fighters[1].x = 700; // foe crosses up during startup
  sim.setInput(1, { left: true }, []);
  const ev = step(sim, 3);
  assert.equal(sim.fighters[0].facing, -1, 'startup micro-adjust turns');
  assert.ok(ev.some((e) => e.type === 'turn-adjust')
    || sim.fighters[0].turnAdjusted, 'turn-adjust recorded');
  // After active frames facing is locked even if foe crosses again.
  sim.fighters[1].x = 950;
  sim.setInput(1, { right: true }, []);
  step(sim, 6);
  assert.equal(sim.fighters[0].facing, -1, 'facing locked after active');
}
// 9) Air steering: reversal reaches opposite air speed fast.
{
  const sim = makeSim('yuji', 'gojo');
  const f = sim.fighters[0];
  f.x = 900; f.y = 400; f.floorY = 620; f.vy = 0; f.vx = 5.7;
  f.fsm.transition('jump');
  sim.setInput(1, { left: true }, []);
  step(sim, 6);
  assert.ok(f.vx < -3, `air reversal responsive, vx=${f.vx.toFixed(2)}`);
}
// 10) Run reversal blends instead of snapping (no顿挫).
{
  const sim = makeSim('yuji', 'gojo');
  const f = sim.fighters[0];
  f.x = 900; sim.fighters[1].x = 1500;
  sim.setInput(1, { right: true }, []);
  step(sim, 12);
  const full = f.vx;
  assert.ok(full > 4, `run at speed vx=${full.toFixed(2)}`);
  sim.setInput(1, { left: true }, []);
  step(sim, 1);
  assert.ok(f.vx < full && f.vx > -full,
    `reversal blends over ticks, vx=${f.vx.toFixed(2)}`);
  step(sim, 3);
  assert.ok(f.vx < -4, `full reverse speed soon, vx=${f.vx.toFixed(2)}`);
}
console.log('✓ turning: 1-tick neutral, startup adjust, air + run blend');

console.log('court.test.js: all passed');
