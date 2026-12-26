'use strict';

const { INTRO } = require('../../shared/intro.mjs');

/**
 * IntroCinematicSystem — Shinjuku Showdown opening:
 *   1. Gojo chants five words (QTE) -> graded output (PERFECT = 200%)
 *   2. Blue + Red fuse, giant Hollow Purple flies at Sukuna
 *   3. Sukuna defense QTE -> grade decides HP loss (20/23/26/30% of max)
 *   4. Camera settles, FIGHT
 *
 * Server-authoritative: prompts, timing, scoring and damage live here.
 * Clients send `qte:<KEY>` presses and render the synced state; they
 * cannot forge scores. Each stage has per-prompt countdowns plus a hard
 * total cap, so an AFK/disconnected player can never stall the round
 * (a disconnect also ends the battle via BattleManager).
 */

class QTESystem {
  constructor(sequence, windowTicks) {
    this.sequence = sequence;
    this.windowTicks = windowTicks;
    this.index = 0;
    this.ticksLeft = windowTicks;
    this.hits = 0;
    this.misses = 0; // timed-out / failed prompts
    this.wrong = 0; // wrong keys pressed
    this.wrongThisPrompt = 0;
    this.reactionTicks = []; // per successful prompt
    this.promptAge = 0;
  }

  get done() { return this.index >= this.sequence.length; }
  get currentKey() { return this.done ? null : this.sequence[this.index]; }

  /** Returns 'correct' | 'wrong' | 'failed' | null (ignored). */
  press(key) {
    if (this.done) return null;
    if (key === this.currentKey) {
      this.hits += 1;
      this.reactionTicks.push(this.promptAge);
      this.#advance();
      return 'correct';
    }
    this.wrong += 1;
    this.wrongThisPrompt += 1;
    this.ticksLeft = Math.max(1, this.ticksLeft - INTRO.wrongKeyPenaltyTicks);
    if (this.wrongThisPrompt >= INTRO.maxWrongPerPrompt) {
      this.misses += 1;
      this.#advance();
      return 'failed';
    }
    return 'wrong';
  }

  /** One tick; returns 'timeout' when a prompt expires. */
  tick() {
    if (this.done) return null;
    this.promptAge += 1;
    this.ticksLeft -= 1;
    if (this.ticksLeft <= 0) {
      this.misses += 1;
      this.#advance();
      return 'timeout';
    }
    return null;
  }

  #advance() {
    this.index += 1;
    this.ticksLeft = this.windowTicks;
    this.wrongThisPrompt = 0;
    this.promptAge = 0;
  }

  get avgReaction() {
    if (!this.reactionTicks.length) return Infinity;
    return this.reactionTicks.reduce((a, b) => a + b, 0)
      / this.reactionTicks.length;
  }
}

/** QTEScoreCalculator: accuracy + reaction -> grade. */
function gradeQTE(qte, total) {
  const ratio = qte.hits / total;
  if (qte.hits === total && qte.wrong === 0 && qte.avgReaction <= 48) {
    return 'PERFECT';
  }
  if (ratio >= 0.75 && qte.wrong <= 3) return 'GREAT';
  if (ratio >= 0.4) return 'GOOD';
  return 'MISS';
}

/** IntroDamageSystem: % of MAX HP, clamped, never lethal. */
function introDamage(grade, maxHp, currentHp) {
  const pct = INTRO.damagePctByGrade[grade] ?? 30;
  const amount = Math.round((maxHp * pct) / 100);
  const hpAfter = Math.max(1, Math.min(maxHp, currentHp - amount));
  return { pct, amount: currentHp - hpAfter, hpAfter };
}

function makeSequence(count, rand) {
  const pool = INTRO.keyPool;
  const seq = [];
  while (seq.length < count) {
    const key = pool[Math.floor(rand() * pool.length)];
    if (seq[seq.length - 1] !== key) seq.push(key); // no immediate repeats
  }
  return seq;
}

class IntroCinematicSystem {
  /**
   * @param gojo fighter-like {slot}, sukuna fighter-like {slot}
   * @param rand injectable RNG for tests
   */
  constructor(gojo, sukuna, rand = Math.random) {
    this.gojoSlot = gojo.slot;
    this.sukunaSlot = sukuna.slot;
    this.stage = 'chant'; // chant -> fusion -> travel -> defense -> finish -> done
    this.stageTick = 0;
    this.totalTicks = 0;
    this.chant = new QTESystem(
      makeSequence(INTRO.chantWords.length, rand), INTRO.chantWindowTicks);
    this.defense = new QTESystem(
      makeSequence(INTRO.sukunaPromptCount, rand), INTRO.sukunaWindowTicks);
    this.gojoGrade = null;
    this.output = null;
    this.sukunaGrade = null;
    this.damage = null; // {pct, amount, hpAfter} once applied
    this.lastPress = { slot: null, key: null, tick: -99 };
  }

  get done() { return this.stage === 'done'; }

  get activeSlot() {
    if (this.stage === 'chant') return this.gojoSlot;
    if (this.stage === 'defense') return this.sukunaSlot;
    return null;
  }

  /**
   * QTEInputManager: only the active player's presses count; duplicate
   * presses (key repeat / latency resend) within 6 ticks are dropped.
   */
  press(slot, key, tickCount, events, applyDamage) {
    if (slot !== this.activeSlot) return;
    if (this.lastPress.slot === slot && this.lastPress.key === key
      && tickCount - this.lastPress.tick < 6) return;
    this.lastPress = { slot, key, tick: tickCount };
    const qte = this.stage === 'chant' ? this.chant : this.defense;
    const result = qte.press(key);
    if (!result) return;
    events.push({
      type: 'qte-result', stage: this.stage, slot, key, result,
      index: qte.index, hits: qte.hits,
      word: this.stage === 'chant'
        ? INTRO.chantWords[Math.min(qte.index, INTRO.chantWords.length - 1)]
        : null,
    });
    this.#checkStageEnd(events, applyDamage);
  }

  /** Advance one tick. `applyDamage(damage)` is called once, at finish. */
  tick(events, applyDamage) {
    if (this.done) return;
    this.stageTick += 1;
    this.totalTicks += 1;
    if (this.totalTicks >= INTRO.maxTotalTicks && this.stage !== 'finish') {
      // Hard cap (AFK): fail remaining prompts and wrap up.
      for (const qte of [this.chant, this.defense]) {
        while (!qte.done) { qte.misses += 1; qte.index += 1; }
      }
      if (!this.gojoGrade) this.#gradeChant(events);
      this.#gradeDefense(events, applyDamage);
      return;
    }
    if (this.stage === 'chant' || this.stage === 'defense') {
      const qte = this.stage === 'chant' ? this.chant : this.defense;
      const result = qte.tick();
      if (result) {
        events.push({
          type: 'qte-result', stage: this.stage,
          slot: this.activeSlot, result, index: qte.index, hits: qte.hits,
        });
      }
      this.#checkStageEnd(events, applyDamage);
    } else if (this.stage === 'fusion' && this.stageTick >= INTRO.fusionTicks) {
      this.#setStage('travel', events, { type: 'intro-fire', output: this.output });
    } else if (this.stage === 'travel' && this.stageTick >= INTRO.travelTicks) {
      this.#setStage('defense', events, { type: 'intro-impact', output: this.output });
    } else if (this.stage === 'finish' && this.stageTick >= INTRO.finishTicks) {
      this.stage = 'done';
    }
  }

  #checkStageEnd(events, applyDamage) {
    if (this.stage === 'chant' && this.chant.done) {
      this.#gradeChant(events);
      this.#setStage('fusion', events, {
        type: 'intro-fusion', grade: this.gojoGrade, output: this.output,
      });
    } else if (this.stage === 'defense' && this.defense.done) {
      this.#gradeDefense(events, applyDamage);
    }
  }

  #gradeChant(events) {
    this.gojoGrade = gradeQTE(this.chant, INTRO.chantWords.length);
    this.output = INTRO.outputByGrade[this.gojoGrade];
    events.push({
      type: 'intro-grade', who: 'gojo', grade: this.gojoGrade,
      output: this.output, hits: this.chant.hits,
    });
  }

  #gradeDefense(events, applyDamage) {
    if (this.sukunaGrade) return; // damage applies exactly once
    this.sukunaGrade = gradeQTE(this.defense, INTRO.sukunaPromptCount);
    events.push({
      type: 'intro-grade', who: 'sukuna', grade: this.sukunaGrade,
      hits: this.defense.hits,
    });
    if (applyDamage) this.damage = applyDamage(this.sukunaGrade);
    events.push({
      type: 'intro-damage', grade: this.sukunaGrade,
      pct: this.damage ? this.damage.pct : null,
      amount: this.damage ? this.damage.amount : null,
    });
    this.#setStage('finish', events, null);
  }

  #setStage(stage, events, event) {
    this.stage = stage;
    this.stageTick = 0;
    if (event) events.push(event);
  }

  snapshot() {
    const qte = this.stage === 'chant' ? this.chant
      : this.stage === 'defense' ? this.defense : null;
    return {
      stage: this.stage,
      stageTick: this.stageTick,
      activeSlot: this.activeSlot,
      gojoSlot: this.gojoSlot,
      sukunaSlot: this.sukunaSlot,
      word: this.stage === 'chant'
        ? INTRO.chantWords[Math.min(this.chant.index, INTRO.chantWords.length - 1)]
        : null,
      chantIndex: this.chant.index,
      chantTotal: INTRO.chantWords.length,
      promptKey: qte ? qte.currentKey : null,
      promptTicksLeft: qte ? Math.max(0, qte.ticksLeft) : 0,
      promptWindow: qte ? qte.windowTicks : 0,
      sequence: this.stage === 'defense' ? this.defense.sequence : null,
      seqIndex: this.defense.index,
      hits: qte ? qte.hits : 0,
      gojoGrade: this.gojoGrade,
      output: this.output,
      sukunaGrade: this.sukunaGrade,
      damagePct: this.damage ? this.damage.pct : null,
      fusionTicks: INTRO.fusionTicks,
      travelTicks: INTRO.travelTicks,
      finishTicks: INTRO.finishTicks,
    };
  }
}

module.exports = {
  IntroCinematicSystem, QTESystem, gradeQTE, introDamage,
};
