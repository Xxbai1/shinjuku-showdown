'use strict';

const {
  ARENA, FIGHTER, ATTACKS, ROUND, COMBATANTS, TICK_RATE, attackTotalTicks,
} = require('../../shared/combat.mjs');
const CharacterStateMachine = require('./CharacterStateMachine');
const ComboSystem = require('./ComboSystem');
const EnergySystem = require('./EnergySystem');
const SkillSystem = require('./SkillSystem');
const CombatSystem = require('./CombatSystem');
const HitboxSystem = require('./HitboxSystem');
const { SKILL_KINDS } = require('../../shared/CharacterSkills.mjs');
const { INTRO } = require('../../shared/intro.mjs');
const { IntroCinematicSystem, introDamage } = require('./IntroCinematicSystem');
const StageDestructionSystem = require('./StageDestructionSystem');
const StageInteractionSystem = require('./StageInteractionSystem');

const INPUT_BUFFER_TICKS = 10; // ~167ms press buffer, generous for online play

function emptyInput() {
  return { left: false, right: false, up: false, down: false };
}

class Fighter {
  constructor(slot, player) {
    this.slot = slot;
    this.name = player.name;
    this.characterId = player.characterId;
    this.stats = COMBATANTS[this.characterId] || COMBATANTS.sukuna;
    this.x = slot === 1 ? ARENA.width * 0.32 : ARENA.width * 0.68;
    this.y = ARENA.groundY;
    this.vx = 0;
    this.vy = 0;
    this.facing = slot === 1 ? 1 : -1;
    this.maxHp = FIGHTER.maxHp;
    this.hp = FIGHTER.maxHp;
    this.fsm = new CharacterStateMachine();
    this.energy = new EnergySystem();
    this.combo = new ComboSystem();
    this.skills = new SkillSystem(this.characterId);
    this.input = emptyInput();
    this.buffer = []; // [{ action, expiresAt }]
    this.attackId = null;
    this.hasHit = false;
    this.hitConfirmed = false;
    this.stunTicks = 0;
    this.dashDir = this.facing;
    this.dashCooldown = 0;
    this.airDashUsed = false;
    this.airAttacksUsed = 0;
    this.invulnTicks = 0;
    this.bounced = false;
    // Skill / buff state
    this.skillId = null;
    this.skillDef = null;
    this.skillExecuted = false;
    this.skillHits = 0;
    this.skillInvuln = false;
    this.infinityTicks = 0;
    this.awakeningTicks = 0;
    this.awakeningDef = null;
    this.rctUsed = false;
    this.record = {
      damageDealt: 0, damageTaken: 0, maxCombo: 0,
      skillsUsed: 0, domainUsed: false, awakeningUsed: false,
    }; // Reverse Cursed Technique: once per round
    this.rctFxTicks = 0;
    this.passiveRegenActive = false;
  }

  get awakeningActive() {
    return this.awakeningTicks > 0;
  }

  get grounded() {
    return this.y >= ARENA.groundY - 0.001;
  }

  bufferPress(action, tick) {
    this.buffer.push({ action, expiresAt: tick + INPUT_BUFFER_TICKS });
    if (this.buffer.length > 12) this.buffer.shift();
  }

  consumePress(action, tick) {
    const index = this.buffer.findIndex(
      (entry) => entry.action === action && entry.expiresAt >= tick,
    );
    if (index === -1) return false;
    this.buffer.splice(index, 1);
    return true;
  }

  hasPress(action, tick) {
    return this.buffer.some((e) => e.action === action && e.expiresAt >= tick);
  }
}

/**
 * Server-authoritative 60Hz battle simulation.
 * Clients send held keys + discrete presses; this class is the only
 * place positions, HP, stun and combos are decided.
 */
class BattleSimulation {
  constructor(players, options = {}) {
    this.tickCount = 0;
    this.phase = 'countdown'; // intro -> fight -> end (countdown if intro off)
    this.phaseTick = 0;
    this.timeLeftTicks = ROUND.timeLimitTicks;
    this.winnerSlot = null;
    this.endReason = null;
    this.fightTicks = 0;
    this.introPlayed = false;
    this.events = [];
    this.pendingIntroEvents = [];
    this.projectiles = [];
    this.projectileSeq = 0;
    this.domain = null; // { ownerSlot, def, remainingTicks, nextTickIn }
    this.fighters = players.map((player, i) => new Fighter(i + 1, player));
    // Opening cinematic: Gojo 200% Hollow Purple + Sukuna defense QTE.
    this.intro = null;
    this.destruction = new StageDestructionSystem();
    this.interactions = new StageInteractionSystem();
    const gojo = this.fighters.find((f) => f.characterId === 'gojo');
    const sukuna = this.fighters.find((f) => f.characterId === 'sukuna');
    if (INTRO.enabled && options.intro !== false && gojo && sukuna) {
      this.intro = new IntroCinematicSystem(gojo, sukuna, options.rand);
      this.introPlayed = true;
      this.phase = 'intro';
      // Cinematic staging: Gojo left, Sukuna right, facing each other.
      gojo.x = ARENA.width * 0.28; gojo.facing = 1;
      sukuna.x = ARENA.width * 0.74; sukuna.facing = -1;
      for (const f of this.fighters) { f.y = ARENA.groundY; f.vx = 0; f.vy = 0; }
    }
  }

  /** Test/AI helper: play both QTEs perfectly and start the fight. */
  autoCompleteIntro() {
    const events = [];
    let guard = 0;
    while (this.phase === 'intro' && guard < INTRO.maxTotalTicks + 600) {
      guard += 1;
      const snap = this.intro.snapshot();
      if (snap.promptKey && snap.activeSlot) {
        this.setInput(snap.activeSlot, {}, [`qte:${snap.promptKey}`]);
      }
      events.push(...this.tick());
    }
    return events;
  }

  #applyIntroDamage(grade) {
    const sukuna = this.fighters.find((f) => f.characterId === 'sukuna');
    const damage = introDamage(grade, sukuna.maxHp, sukuna.hp);
    sukuna.hp = damage.hpAfter;
    const gojo = this.fighters.find((f) => f.characterId === 'gojo');
    if (gojo) gojo.record.damageDealt += damage.amount;
    sukuna.record.damageTaken += damage.amount;
    return damage;
  }

  setInput(slot, input = {}, pressed = []) {
    const fighter = this.fighters[slot - 1];
    if (!fighter) return;
    fighter.input = {
      left: Boolean(input.left),
      right: Boolean(input.right),
      up: Boolean(input.up),
      down: Boolean(input.down),
    };
    for (const action of pressed) {
      if (typeof action === 'string' && action.startsWith('qte:')) {
        // QTE presses only count during the intro, for the active player.
        if (this.phase === 'intro' && this.intro) {
          this.intro.press(slot, action.slice(4), this.tickCount, this.pendingIntroEvents, (grade) => this.#applyIntroDamage(grade));
        }
        continue;
      }
      if (this.phase === 'intro') continue; // no fighting during the cinematic
      if (['attack', 'dash', 'jump', ...SKILL_KINDS].includes(action)) {
        fighter.bufferPress(action, this.tickCount);
      }
    }
  }

  tick() {
    const events = this.#step();
    for (const event of [...events]) {
      this.interactions.addFromEvent(event, this.destruction.stage);
      const newStage = this.destruction.addFromEvent(event, this.tickCount);
      if (newStage !== null) {
        events.push({ type: 'destruction-stage', stage: newStage });
      }
    }
    return events;
  }

  #step() {
    this.tickCount += 1;
    this.phaseTick += 1;
    this.events = [];

    if (this.phase === 'intro' && this.intro) {
      this.events.push(...this.pendingIntroEvents);
      this.pendingIntroEvents = [];
      this.intro.tick(this.events, (grade) => this.#applyIntroDamage(grade));
      if (this.intro.done) {
        // Restore normal staging/control, then FIGHT.
        for (const f of this.fighters) {
          f.x = f.slot === 1 ? ARENA.width * 0.32 : ARENA.width * 0.68;
          f.y = ARENA.groundY; f.vx = 0; f.vy = 0;
          f.facing = f.slot === 1 ? 1 : -1;
          f.buffer = []; f.input = emptyInput();
          f.fsm.transition('idle');
        }
        this.phase = 'fight';
        this.phaseTick = 0;
        this.events.push({ type: 'fight-start' });
      }
      return this.events;
    }
    if (this.phase === 'countdown') {
      if (this.phaseTick >= ROUND.countdownTicks) {
        this.phase = 'fight';
        this.phaseTick = 0;
        this.events.push({ type: 'fight-start' });
      }
      return this.events;
    }
    if (this.phase === 'end') {
      for (const fighter of this.fighters) this.#integrate(fighter, true);
      this.#separateBodies();
      return this.events;
    }

    this.timeLeftTicks -= 1;
    this.fightTicks += 1;
    for (const fighter of this.fighters) this.#stepFighter(fighter);
    this.#separateBodies();
    this.#updateProjectiles();
    this.#updateDomain();
    this.#resolveHits();
    this.#updateCombos();

    if (this.timeLeftTicks <= 0 && this.phase === 'fight') {
      const [a, b] = this.fighters;
      this.#endRound(a.hp === b.hp ? null : (a.hp > b.hp ? 1 : 2), 'timeout');
    }
    return this.events;
  }

  // ---- per-fighter update -------------------------------------------------

  #stepFighter(fighter) {
    const opponent = this.fighters.find((f) => f !== fighter);
    fighter.fsm.tick();
    fighter.buffer = fighter.buffer.filter((e) => e.expiresAt >= this.tickCount);
    if (fighter.dashCooldown > 0) fighter.dashCooldown -= 1;
    if (fighter.invulnTicks > 0) fighter.invulnTicks -= 1;
    if (fighter.infinityTicks > 0) fighter.infinityTicks -= 1;
    if (fighter.rctFxTicks > 0) fighter.rctFxTicks -= 1;
    // Sukuna passive: Reverse Cursed Technique regeneration.
    // Server-only, very slow, capped at max HP, stops on death.
    const regenPerSecond = (fighter.stats.passiveRegenHpPerSecond || 0)
      * (fighter.awakeningActive && fighter.awakeningDef
        ? (fighter.awakeningDef.passiveRegenScale || 1) : 1);
    fighter.passiveRegenActive = regenPerSecond > 0
      && this.phase === 'fight'
      && fighter.hp > 0 && fighter.fsm.state !== 'ko'
      && fighter.hp < fighter.maxHp;
    if (fighter.passiveRegenActive) {
      fighter.hp = Math.min(fighter.maxHp,
        fighter.hp + regenPerSecond / TICK_RATE);
    }
    // Passive cursed-energy regen (both fighters, server-only).
    if (this.phase === 'fight' && fighter.hp > 0
      && fighter.fsm.state !== 'ko') {
      fighter.energy.regenTick(TICK_RATE);
    }
    if (fighter.awakeningTicks > 0) {
      fighter.awakeningTicks -= 1;
      if (fighter.awakeningDef) {
        fighter.energy.gain(fighter.awakeningDef.energyRegenPerTick || 0);
      }
    }
    fighter.skillInvuln = fighter.fsm.state === 'skill' && fighter.skillDef
      && fighter.skillDef.invulnDuringStartup
      && fighter.fsm.stateTick < fighter.skillDef.startup;

    this.#expireStates(fighter);
    this.#faceOpponent(fighter, opponent);
    this.#handleActions(fighter, opponent);
    this.#integrate(fighter, false);
  }

  #expireStates(fighter) {
    const { state, stateTick } = fighter.fsm;
    if (state === 'attack' && fighter.attackId) {
      if (stateTick >= attackTotalTicks(ATTACKS[fighter.attackId])) {
        fighter.attackId = null;
        fighter.fsm.transition(fighter.grounded ? 'idle' : 'jump');
      }
    } else if (state === 'skill' && fighter.skillDef) {
      const def = fighter.skillDef;
      if (stateTick >= def.startup + def.active + def.recovery) {
        fighter.skillId = null;
        fighter.skillDef = null;
        fighter.fsm.transition(fighter.grounded ? 'idle' : 'jump');
      }
    } else if (state === 'dash' && stateTick >= FIGHTER.dashTicks) {
      fighter.dashCooldown = FIGHTER.dashCooldownTicks;
      fighter.fsm.transition(fighter.grounded ? 'idle' : 'jump');
    } else if ((state === 'hitstun' || state === 'blockstun')
        && stateTick >= fighter.stunTicks) {
      fighter.fsm.transition(fighter.grounded ? 'idle' : 'jump');
    } else if (state === 'down' && stateTick >= FIGHTER.landingRecoveryTicks) {
      fighter.invulnTicks = Math.max(fighter.invulnTicks, FIGHTER.getupInvulnTicks);
      fighter.fsm.transition('idle');
    }
  }

  #faceOpponent(fighter, opponent) {
    // Auto-facing in neutral states only — never mid-attack or mid-stun,
    // so cross-ups and whiff punishes keep their meaning.
    if (!fighter.fsm.isNeutral) return;
    if (opponent.x !== fighter.x) {
      fighter.facing = opponent.x > fighter.x ? 1 : -1;
    }
  }

  #handleActions(fighter, opponent) {
    const tick = this.tickCount;
    const { state } = fighter.fsm;

    // --- Skill state: execute at startup frame, allow big cancels on hit ---
    if (state === 'skill' && fighter.skillDef) {
      const def = fighter.skillDef;
      if (!fighter.skillExecuted && fighter.fsm.stateTick >= def.startup) {
        fighter.skillExecuted = true;
        this.#executeSkill(fighter, opponent);
      }
      if (fighter.hitConfirmed && fighter.fsm.stateTick >= def.startup) {
        for (const kind of ['ultimate', 'domain', 'special']) {
          if (fighter.hasPress(kind, tick)) {
            fighter.consumePress(kind, tick);
            if (this.#startSkill(fighter, kind)) return;
          }
        }
      }
      return; // committed to the skill otherwise
    }

    // --- Cancels out of an attack ---
    if (state === 'attack' && fighter.attackId) {
      const attack = ATTACKS[fighter.attackId];
      const t = fighter.fsm.stateTick;
      const cancelOpen = fighter.hitConfirmed
        ? t >= attack.cancelFrom
        : t >= attack.whiffCancelFrom;
      const enderCancelOpen = fighter.hitConfirmed && t >= attack.startup + attack.active + 4;
      if (cancelOpen || enderCancelOpen) {
        // Chain to next normal.
        if (cancelOpen && attack.chainNext && fighter.consumePress('attack', tick)) {
          this.#startAttack(fighter, attack.chainNext);
          return;
        }
        // Skill-cancel: normals chain into skills (hit confirm = any skill,
        // whiff = basic skills only, later window).
        for (const kind of SKILL_KINDS) {
          if (!fighter.hasPress(kind, tick)) continue;
          if (!fighter.hitConfirmed && !['skill1', 'skill2'].includes(kind)) continue;
          fighter.consumePress(kind, tick);
          if (this.#startSkill(fighter, kind)) return;
          break;
        }
        // Dash-cancel / jump-cancel on hit confirm (anime-fighter pressure).
        if (fighter.hitConfirmed && fighter.consumePress('dash', tick)) {
          this.#startDash(fighter);
          return;
        }
        if (fighter.hitConfirmed && fighter.grounded
            && fighter.consumePress('jump', tick)) {
          this.#startJump(fighter);
          return;
        }
      }
      return; // committed to the attack otherwise
    }

    if (!fighter.fsm.isNeutral && state !== 'dash') return;

    // --- Dash attack ---
    if (state === 'dash' && fighter.grounded
        && fighter.consumePress('attack', tick)) {
      this.#startAttack(fighter, 'dashAttack');
      return;
    }
    // Skills can also cancel a dash.
    for (const kind of SKILL_KINDS) {
      if (fighter.hasPress(kind, tick)) {
        fighter.consumePress(kind, tick);
        if (this.#startSkill(fighter, kind)) return;
        break;
      }
    }
    if (state === 'dash') return;

    // --- Neutral actions ---
    if (fighter.consumePress('dash', tick) && this.#canDash(fighter)) {
      this.#startDash(fighter);
      return;
    }
    if (fighter.grounded && fighter.consumePress('jump', tick)) {
      this.#startJump(fighter);
      return;
    }
    if (fighter.consumePress('attack', tick)) {
      if (fighter.grounded) {
        this.#startAttack(fighter, 'ground1');
      } else if (fighter.airAttacksUsed < 2) {
        this.#startAttack(fighter, 'air1');
      }
      return;
    }

    // --- Locomotion states ---
    if (fighter.grounded) {
      if (fighter.input.down) {
        fighter.fsm.transition('guard');
      } else if (fighter.input.left || fighter.input.right) {
        fighter.fsm.transition('run');
      } else {
        fighter.fsm.transition('idle');
      }
    }
    void opponent;
  }

  #canDash(fighter) {
    if (fighter.dashCooldown > 0) return false;
    if (!fighter.grounded && fighter.airDashUsed) return false;
    return true;
  }

  #startDash(fighter) {
    const dir = fighter.input.left ? -1 : fighter.input.right ? 1 : fighter.facing;
    fighter.dashDir = dir;
    fighter.facing = dir;
    if (!fighter.grounded) fighter.airDashUsed = true;
    fighter.attackId = null;
    fighter.fsm.transition('dash');
    this.events.push({ type: 'dash', slot: fighter.slot, x: fighter.x, y: fighter.y });
  }

  #startJump(fighter) {
    fighter.attackId = null;
    fighter.vy = FIGHTER.jumpVelocity;
    const dir = fighter.input.left ? -1 : fighter.input.right ? 1 : 0;
    fighter.vx = dir * FIGHTER.airSpeed;
    fighter.fsm.transition('jump');
    this.events.push({ type: 'jump', slot: fighter.slot, x: fighter.x, y: fighter.y });
  }

  #startAttack(fighter, attackId) {
    const attack = ATTACKS[attackId];
    fighter.attackId = attackId;
    fighter.hasHit = false;
    fighter.hitConfirmed = false;
    if (attack.air) fighter.airAttacksUsed += 1;
    fighter.fsm.transition('attack');
    this.events.push({
      type: 'attack', slot: fighter.slot, attackId, x: fighter.x, y: fighter.y,
      facing: fighter.facing, characterId: fighter.characterId,
    });
  }

  // ---- physics --------------------------------------------------------------

  #integrate(fighter, passive) {
    const { state } = fighter.fsm;
    const speedScale = fighter.awakeningActive && fighter.awakeningDef
      ? (fighter.awakeningDef.speedScale || 1) : 1;
    const walk = FIGHTER.walkSpeed * fighter.stats.walkScale * speedScale;

    if (!passive) {
      if (state === 'run') {
        fighter.vx = (fighter.input.left ? -1 : 1) * walk;
      } else if (state === 'idle' || state === 'guard') {
        fighter.vx = 0;
      } else if (state === 'jump') {
        const dir = fighter.input.left ? -1 : fighter.input.right ? 1 : 0;
        const target = dir * FIGHTER.airSpeed;
        fighter.vx += Math.sign(target - fighter.vx)
          * Math.min(Math.abs(target - fighter.vx), 0.55);
      } else if (state === 'dash') {
        fighter.vx = fighter.dashDir * FIGHTER.dashSpeed;
        if (!fighter.grounded) fighter.vy = Math.min(fighter.vy, 0.6);
      } else if (state === 'attack') {
        const attack = ATTACKS[fighter.attackId];
        const t = fighter.fsm.stateTick;
        if (fighter.grounded) {
          fighter.vx = t < attack.startup + attack.active
            ? fighter.facing * attack.stepIn
            : fighter.vx * 0.7;
        } else {
          fighter.vx *= 0.97;
        }
      } else if (state === 'skill' && fighter.skillDef) {
        const def = fighter.skillDef;
        if (def.id === 'sukuna-spiderweb' && !fighter.grounded) {
          fighter.vx = fighter.facing * 5.5;
          fighter.vy = Math.max(fighter.vy, 12); // diving slash
        } else if (fighter.grounded) {
          fighter.vx = def.stepIn && fighter.fsm.stateTick < def.startup + def.active
            ? fighter.facing * def.stepIn
            : fighter.vx * 0.72;
        } else {
          fighter.vx *= 0.96;
        }
      } else if (state === 'hitstun' || state === 'blockstun') {
        if (fighter.grounded) fighter.vx *= 0.82;
      }
    }

    // Gravity (air attacks float a little, anime-style).
    if (!fighter.grounded || fighter.vy < 0) {
      const floaty = (state === 'attack' || state === 'skill') && !fighter.grounded;
      fighter.vy = Math.min(
        fighter.vy + FIGHTER.gravity * (floaty ? 0.65 : 1),
        FIGHTER.maxFallSpeed,
      );
    }

    fighter.x += fighter.vx;
    fighter.y += fighter.vy;
    fighter.x = Math.max(ARENA.minX, Math.min(ARENA.maxX, fighter.x));

    if (fighter.y >= ARENA.groundY) {
      const wasAirborne = fighter.vy > 0;
      fighter.y = ARENA.groundY;
      if (wasAirborne) this.#onLand(fighter);
      fighter.vy = 0;
    }
  }

  #onLand(fighter) {
    fighter.airDashUsed = false;
    fighter.airAttacksUsed = 0;
    const { state } = fighter.fsm;
    if (state === 'launched') {
      if (!fighter.bounced && fighter.vy > 13) {
        fighter.bounced = true;
        fighter.vy = -6.5;
        fighter.y = ARENA.groundY - 1;
        this.events.push({ type: 'bounce', slot: fighter.slot, x: fighter.x, y: fighter.y });
        return;
      }
      fighter.vx = 0;
      fighter.fsm.transition('down');
      this.events.push({ type: 'knockdown', slot: fighter.slot, x: fighter.x, y: fighter.y });
    } else if (state === 'jump' || state === 'dash') {
      fighter.fsm.transition('idle');
    } else if (state === 'attack' && fighter.attackId && ATTACKS[fighter.attackId].air) {
      fighter.attackId = null;
      fighter.fsm.transition('idle');
    } else if (state === 'skill') {
      fighter.skillId = null;
      fighter.skillDef = null;
      fighter.fsm.transition('idle');
    } else if (state === 'hitstun') {
      fighter.fsm.transition('idle');
    }
  }

  #separateBodies() {
    const [a, b] = this.fighters;
    if (a.fsm.state === 'ko' || b.fsm.state === 'ko') return;
    // Cross-ups: airborne or dashing fighters pass through each other,
    // so players can jump/dash behind the opponent and swap sides.
    const passThrough = (f) => f.fsm.state === 'dash'
      || f.y < ARENA.groundY - 34;
    if (passThrough(a) || passThrough(b)) return;
    const minGap = FIGHTER.hurtbox.w;
    const dx = b.x - a.x;
    const dy = Math.abs(b.y - a.y);
    if (Math.abs(dx) >= minGap || dy > FIGHTER.hurtbox.h * 0.8) return;
    const push = (minGap - Math.abs(dx)) / 2;
    const dir = dx >= 0 ? 1 : -1;
    a.x = Math.max(ARENA.minX, Math.min(ARENA.maxX, a.x - dir * push));
    b.x = Math.max(ARENA.minX, Math.min(ARENA.maxX, b.x + dir * push));
  }

  // ---- hits -----------------------------------------------------------------

  #resolveHits() {
    // Dash i-frames are checked here so CombatSystem stays purely geometric.
    for (const fighter of this.fighters) {
      if (fighter.fsm.state === 'dash') {
        const t = fighter.fsm.stateTick;
        const { from, to } = FIGHTER.dashInvuln;
        fighter.dashInvuln = t >= from && t <= to;
      } else {
        fighter.dashInvuln = false;
      }
    }
    const hits = CombatSystem.detectHits(this.fighters)
      .filter((hit) => !hit.defender.dashInvuln && !hit.defender.skillInvuln);
    for (const hit of hits) this.#applyHit(hit);
    this.#resolveSkillHits();
  }

  #applyHit({ attacker, defender, attack, blocked }) {
    attacker.hasHit = true;
    this.#applyDamage(attacker, defender, attack, blocked, { source: 'normal' });
  }

  /**
   * Single damage pipeline for normals, skills, projectiles and domains.
   * Handles guard/chip, Infinity auto-block, combo scaling, awakening
   * damage buff, energy gain, stun/launch states and KO.
   */
  #applyDamage(attacker, defender, attack, blocked, opts = {}) {
    const source = opts.source || 'skill';
    const dir = opts.dir !== undefined ? opts.dir : attacker.facing;
    const impactX = opts.x !== undefined ? opts.x : defender.x - dir * 24;
    const impactY = opts.y !== undefined ? opts.y : defender.y - 92;
    attacker.hitConfirmed = true;

    // Infinity: auto-blocks everything except ultimates and domain ticks.
    if (defender.infinityTicks > 0 && source !== 'ultimate' && source !== 'domain') {
      const chip = Math.max(1, Math.round((attack.damage || 0) * 0.05));
      defender.hp = Math.max(1, defender.hp - chip);
      attacker.record.damageDealt += chip;
      defender.record.damageTaken += chip;
      defender.energy.gainOnBlock();
      this.events.push({
        type: 'infinity-block', attackerSlot: attacker.slot,
        defenderSlot: defender.slot, x: impactX, y: impactY, damage: chip,
      });
      return { blocked: true, infinity: true };
    }

    if (blocked) {
      const chip = Math.max(1, Math.round(attack.damage * 0.08));
      defender.hp = Math.max(1, defender.hp - chip); // chip never kills
      attacker.record.damageDealt += chip;
      defender.record.damageTaken += chip;
      defender.stunTicks = attack.blockstun;
      defender.vx = dir * attack.knockback * 0.75;
      if (source === 'normal' || source === 'melee-skill') attacker.vx = -dir * 1.6;
      defender.energy.gainOnBlock();
      attacker.energy.gainOnDeal(chip);
      if (defender.grounded) defender.fsm.transition('blockstun');
      this.events.push({
        type: 'block', attackerSlot: attacker.slot, defenderSlot: defender.slot,
        x: impactX, y: impactY, damage: chip, skillId: attack.id,
      });
      return { blocked: true };
    }

    const awakeningScale = attacker.awakeningActive && attacker.awakeningDef
      ? (attacker.awakeningDef.damageScale || 1) : 1;
    const scaled = Math.round(
      attack.damage * attacker.stats.damageScale * awakeningScale
      * attacker.combo.scalingForNextHit(),
    );
    defender.hp = Math.max(0, defender.hp - scaled);
    attacker.record.damageDealt += scaled;
    defender.record.damageTaken += scaled;
    if (attacker.awakeningActive && attacker.awakeningDef?.lifestealPerHit
        && attacker.hp > 0) {
      attacker.hp = Math.min(attacker.maxHp,
        attacker.hp + attacker.awakeningDef.lifestealPerHit);
    }
    const combo = attacker.combo.registerHit(scaled);
    attacker.record.maxCombo = Math.max(attacker.record.maxCombo, combo.count);
    attacker.energy.gainOnDeal(scaled);
    defender.energy.gainOnTake(scaled);
    defender.attackId = null;
    defender.skillId = null;
    defender.skillDef = null;
    defender.buffer = [];

    const airborne = !defender.grounded;
    const shouldLaunch = airborne || attack.launch <= -8;
    if (shouldLaunch) {
      defender.vy = attack.launch !== 0 ? attack.launch : -4.6;
      defender.vx = dir * attack.knockback;
      defender.bounced = false;
      defender.y = Math.min(defender.y, ARENA.groundY - 2);
      defender.fsm.transition('launched');
    } else {
      defender.stunTicks = Math.round(attack.hitstun
        * (defender.awakeningActive && defender.awakeningDef
          ? (defender.awakeningDef.hitstunScale || 1) : 1));
      defender.vx = dir * attack.knockback;
      defender.fsm.transition('hitstun');
    }

    const backAttack = Math.sign(attacker.x - defender.x) !== defender.facing
      && attacker.x !== defender.x;
    if (backAttack && defender.fsm.state === 'hitstun') {
      defender.stunTicks += 5; // behind hit: longer stun, same damage
    }
    this.events.push({
      type: 'hit', attackerSlot: attacker.slot, defenderSlot: defender.slot,
      attackId: attack.id, skillId: source === 'normal' ? null : attack.id,
      x: impactX, y: impactY, damage: scaled, backAttack,
      comboCount: combo.count, comboDamage: combo.totalDamage,
      launched: defender.fsm.state === 'launched',
    });

    if (defender.hp <= 0) {
      defender.fsm.transition('ko');
      defender.vx = dir * 7;
      defender.vy = -8;
      defender.y = Math.min(defender.y, ARENA.groundY - 2);
      this.#endRound(attacker.slot, 'ko');
    }
    return { blocked: false, damage: scaled };
  }

  // ---- skills ---------------------------------------------------------------

  #fusionPair(slot) {
    const blue = this.projectiles.find((proj) => proj.ownerSlot === slot
      && proj.skillId === 'gojo-blue' && proj.state !== 'fusion');
    const red = this.projectiles.find((proj) => proj.ownerSlot === slot
      && proj.skillId === 'gojo-red' && proj.state !== 'fusion');
    return blue && red ? { blue, red } : null;
  }

  #startSkill(fighter, kind) {
    const wanted = fighter.skills.definition(kind);
    if (kind === 'rct') {
      // Server-validated: alive, grounded, free to act, not yet used.
      let reason = null;
      if (fighter.hp <= 0 || fighter.fsm.state === 'ko') reason = 'rct-dead';
      else if (fighter.rctUsed) reason = 'rct-used';
      else if (!fighter.grounded || !fighter.fsm.isNeutral) reason = 'rct-state';
      else if (fighter.hp >= fighter.maxHp) reason = 'rct-full';
      if (reason) {
        this.events.push({ type: 'skill-denied', slot: fighter.slot, kind, reason });
        return false;
      }
    }
    if (wanted && wanted.requiresFusion) {
      const pair = this.#fusionPair(fighter.slot);
      if (!pair) {
        this.events.push({
          type: 'skill-denied', slot: fighter.slot, kind, reason: 'fusion-missing',
        });
        return false;
      }
      // Freeze both entities' remaining time while the fusion cast runs.
      pair.blue.reserved = true;
      pair.red.reserved = true;
    }
    const result = fighter.skills.tryUse(kind, fighter, this.tickCount);
    if (!result.ok) {
      this.events.push({
        type: 'skill-denied', slot: fighter.slot, kind, reason: result.reason,
      });
      return false;
    }
    const def = result.skill;
    fighter.attackId = null;
    fighter.skillId = def.id;
    fighter.skillDef = def;
    fighter.skillExecuted = false;
    fighter.skillHits = 0;
    fighter.hitConfirmed = false;
    if (fighter.grounded) fighter.vx = 0;
    else { fighter.vx *= 0.45; fighter.vy = Math.min(fighter.vy, 1.2); }
    fighter.fsm.transition('skill');
    if (kind !== 'rct') fighter.record.skillsUsed += 1;
    if (kind === 'domain') fighter.record.domainUsed = true;
    if (kind === 'awakening') fighter.record.awakeningUsed = true;
    this.events.push({
      type: 'skill-start', slot: fighter.slot, kind, skillId: def.id,
      name: def.name, nameEn: def.nameEn, effect: def.effect, sound: def.sound,
      x: fighter.x, y: fighter.y, facing: fighter.facing,
    });
    return true;
  }

  #executeSkill(fighter, opponent) {
    const def = fighter.skillDef;
    if (!def) return;
    switch (def.type) {
      case 'projectile': {
        const proj = def.projectile;
        if (def.requiresFusion) {
          const pair = this.#fusionPair(fighter.slot);
          if (pair) {
            const cx = (pair.blue.x + pair.red.x) / 2;
            const cy = (pair.blue.y + pair.red.y) / 2;
            for (const orb of [pair.blue, pair.red]) {
              orb.state = 'fusion';
              orb.fusionTicks = 36;
              orb.fusionTarget = { x: cx, y: cy };
              orb.fusionDef = def;
              orb.reserved = false;
            }
            this.events.push({
              type: 'fusion-start', slot: fighter.slot, skillId: def.id,
              x: cx, y: cy,
              blueX: pair.blue.x, blueY: pair.blue.y,
              redX: pair.red.x, redY: pair.red.y,
            });
            break;
          }
          // Pair vanished mid-cast: fall through and fire Purple directly.
        }
        if (proj.fieldEntity) {
          // Recasting replaces the owner's existing orb of the same kind.
          this.projectiles = this.projectiles.filter(
            (old) => !(old.ownerSlot === fighter.slot && old.skillId === def.id));
        }
        this.projectileSeq += 1;
        this.projectiles.push({
          id: this.projectileSeq,
          ownerSlot: fighter.slot,
          skillId: def.id,
          effect: def.effect,
          x: fighter.x + fighter.facing * 46,
          y: fighter.y - proj.spawnHeight,
          vx: fighter.facing * proj.speed,
          vy: 0,
          radius: proj.radius,
          lifeTicks: proj.lifeTicks,
          gravity: proj.gravity || 0,
          explosionRadius: proj.explosionRadius || 0,
          pullRadius: proj.pullRadius || 0,
          pullStrength: proj.pullStrength || 0,
          pushRadius: proj.pushRadius || 0,
          pushStrength: proj.pushStrength || 0,
          piercing: Boolean(proj.piercing),
          homing: Boolean(proj.homing),
          homingTurn: proj.homingTurn || 0,
          speed: proj.speed,
          def,
          hasHit: false,
          state: proj.fieldEntity ? 'travel' : 'projectile',
          ageTicks: 0,
          travelTicks: proj.fieldEntity ? proj.fieldEntity.travelTicks : 0,
          lingerTicks: proj.fieldEntity
            ? Math.round(proj.fieldEntity.lingerTicks
              * (fighter.awakeningActive && fighter.awakeningDef
                ? (fighter.awakeningDef.fieldDurationScale || 1) : 1))
            : 0,
          reserved: false,
        });
        this.events.push({
          type: 'projectile-spawn', slot: fighter.slot, skillId: def.id,
          x: fighter.x + fighter.facing * 46, y: fighter.y - proj.spawnHeight,
        });
        // Sukuna True Form: Dismantle/Cleave fire a second slash.
        if (fighter.awakeningActive && fighter.awakeningDef?.doubleSlash
            && ['skill1', 'skill2'].includes(def.kind)) {
          const first = this.projectiles[this.projectiles.length - 1];
          this.projectileSeq += 1;
          this.projectiles.push({
            ...first, id: this.projectileSeq,
            y: first.y - 52, vy: -3.2, hasHit: false, ageTicks: 0,
          });
        }
        break;
      }
      case 'rct': {
        // Consume the once-per-round use only when the heal lands,
        // so being interrupted during startup does not waste it.
        if (fighter.rctUsed || fighter.hp <= 0) break;
        fighter.rctUsed = true;
        const healed = fighter.maxHp - fighter.hp;
        fighter.hp = fighter.maxHp;
        fighter.rctFxTicks = 90;
        this.events.push({
          type: 'rct-heal', slot: fighter.slot, skillId: def.id,
          healed: Math.round(healed), hp: fighter.hp, maxHp: fighter.maxHp,
          x: fighter.x, y: fighter.y,
        });
        break;
      }
      case 'buff': // Infinity
        fighter.infinityTicks = def.durationTicks;
        this.events.push({
          type: 'infinity-start', slot: fighter.slot, x: fighter.x, y: fighter.y,
        });
        break;
      case 'awakening':
        fighter.awakeningTicks = def.durationTicks;
        fighter.awakeningDef = def;
        this.events.push({
          type: 'awakening-start', slot: fighter.slot, skillId: def.id,
          name: def.name, x: fighter.x, y: fighter.y,
        });
        break;
      case 'domain': {
        if (this.domain && this.domain.ownerSlot !== fighter.slot) {
          // Domain clash: both domains cancel out.
          const other = this.domain;
          this.domain = null;
          this.events.push({
            type: 'domain-clash', slot: fighter.slot,
            otherSlot: other.ownerSlot, x: ARENA.width / 2, y: 320,
          });
        } else {
          this.domain = {
            ownerSlot: fighter.slot,
            def,
            remainingTicks: def.durationTicks,
            nextTickIn: Math.floor(def.tickInterval / 2),
          };
          this.events.push({
            type: 'domain-start', slot: fighter.slot, skillId: def.id,
            name: def.name, x: fighter.x, y: fighter.y,
          });
        }
        break;
      }
      default:
        break; // melee / aoe resolve through #resolveSkillHits
    }
  }

  #resolveSkillHits() {
    for (const attacker of this.fighters) {
      if (attacker.fsm.state !== 'skill' || !attacker.skillDef) continue;
      const def = attacker.skillDef;
      if (def.type !== 'melee' && def.type !== 'aoe') continue;
      const t = attacker.fsm.stateTick;
      if (t < def.startup || t >= def.startup + def.active) continue;
      const maxHits = def.maxHits || 1;
      if (attacker.skillHits >= maxHits) continue;
      const interval = def.multiHitInterval || def.active;
      if (t < def.startup + attacker.skillHits * interval) continue;
      const defender = this.fighters.find((f) => f !== attacker);
      if (CombatSystem.isInvulnerable(defender) || defender.dashInvuln
          || defender.skillInvuln) continue;
      const box = HitboxSystem.hitbox(attacker, def);
      if (!HitboxSystem.overlaps(box, HitboxSystem.hurtbox(defender))) continue;
      attacker.skillHits += 1;
      const blocked = CombatSystem.isBlocking(defender, attacker);
      this.#applyDamage(attacker, defender, def, blocked, {
        source: 'melee-skill',
        x: defender.x - attacker.facing * 24,
        y: defender.y - 92,
      });
    }
  }

  #updateProjectiles() {
    const survivors = [];
    const fusionDone = [];
    for (const proj of this.projectiles) {
      const owner = this.fighters[proj.ownerSlot - 1];
      const defender = this.fighters.find((f) => f.slot !== proj.ownerSlot);

      // --- Fusion: Blue + Red converge, then become Hollow Purple. ---
      if (proj.state === 'fusion') {
        proj.fusionTicks -= 1;
        const k = 1 - Math.max(0, proj.fusionTicks) / 36;
        proj.x += (proj.fusionTarget.x - proj.x) * (0.08 + k * 0.22);
        proj.y += (proj.fusionTarget.y - proj.y) * (0.08 + k * 0.22);
        proj.vx = 0;
        if (proj.fusionTicks <= 0) fusionDone.push(proj);
        else survivors.push(proj);
        continue;
      }

      const isField = proj.state === 'travel' || proj.state === 'linger';
      proj.ageTicks += 1;
      if (proj.state === 'linger') {
        if (!proj.reserved) proj.lingerTicks -= 1;
        if (proj.lingerTicks <= 0) {
          this.events.push({
            type: 'field-expire', skillId: proj.skillId, x: proj.x, y: proj.y,
          });
          continue;
        }
      } else {
        proj.lifeTicks -= 1;
        if (proj.homing && defender.fsm.state !== 'ko') {
          // Steer toward defender center with capped turn rate:
          // tracks jumps/cross-ups but can be outrun or dashed through.
          const tx = defender.x;
          const ty = defender.y - 78;
          const desired = Math.atan2(ty - proj.y, tx - proj.x);
          const current = Math.atan2(proj.vy, proj.vx);
          let diff = desired - current;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const turn = Math.max(-proj.homingTurn,
            Math.min(proj.homingTurn, diff));
          const angle = current + turn;
          proj.vx = Math.cos(angle) * proj.speed;
          proj.vy = Math.sin(angle) * proj.speed;
        }
        proj.vy += proj.gravity;
        proj.x += proj.vx;
        proj.y += proj.vy;
      }

      // Blue pulls / Red pushes the opponent (travel and linger alike).
      if (defender.fsm.state !== 'ko' && !defender.dashInvuln) {
        const dx = proj.x - defender.x;
        const dy = proj.y - (defender.y - 70);
        const dist = Math.hypot(dx, dy);
        if (proj.pullRadius && dist > 30 && dist < proj.pullRadius) {
          defender.x += (dx / dist) * proj.pullStrength;
          if (!defender.grounded) defender.y += (dy / dist) * proj.pullStrength * 0.6;
        }
        if (proj.pushRadius && dist > 30 && dist < proj.pushRadius) {
          defender.x -= (dx / dist) * proj.pushStrength;
          defender.x = Math.max(ARENA.minX, Math.min(ARENA.maxX, defender.x));
        }
      }

      let dead = false;
      if (!isField) {
        dead = proj.lifeTicks <= 0 || proj.x < -80 || proj.x > ARENA.width + 80;
      }

      // Travel phase ends: the orb stops and stays on the field.
      if (proj.state === 'travel'
          && (proj.ageTicks >= proj.travelTicks
            || proj.x <= ARENA.minX + 30 || proj.x >= ARENA.maxX - 30)) {
        proj.state = 'linger';
        proj.x = Math.max(ARENA.minX + 30, Math.min(ARENA.maxX - 30, proj.x));
        proj.vx = 0;
        proj.vy = 0;
        this.events.push({
          type: 'field-settle', skillId: proj.skillId, x: proj.x, y: proj.y,
        });
      }

      if (!proj.hasHit && proj.state !== 'linger'
          && defender.fsm.state !== 'ko'
          && !CombatSystem.isInvulnerable(defender)
          && !defender.dashInvuln && !defender.skillInvuln) {
        const hurt = HitboxSystem.hurtbox(defender);
        const closestX = Math.max(hurt.x, Math.min(proj.x, hurt.x + hurt.w));
        const closestY = Math.max(hurt.y, Math.min(proj.y, hurt.y + hurt.h));
        const dist = Math.hypot(proj.x - closestX, proj.y - closestY);
        if (dist <= proj.radius) {
          proj.hasHit = true;
          const blocked = CombatSystem.isBlocking(defender, owner);
          this.#applyDamage(owner, defender, proj.def, blocked, {
            source: proj.def.kind === 'ultimate' ? 'ultimate' : 'projectile',
            dir: Math.sign(proj.vx) || owner.facing,
            x: proj.x, y: proj.y,
          });
          if (proj.explosionRadius) this.#explode(proj, owner, defender, true);
          if (isField) {
            // Field orbs stay on the battlefield after connecting.
            proj.state = 'linger';
            proj.vx = 0;
            proj.vy = 0;
          } else if (!proj.piercing) {
            dead = true;
          }
        }
      }

      const hitGround = !isField && proj.y >= ARENA.groundY - 6 && proj.vy > 0;
      if (!dead && hitGround) {
        if (proj.explosionRadius) {
          this.#explode(proj, owner, defender, false);
        } else {
          this.events.push({ type: 'projectile-end', skillId: proj.skillId, x: proj.x, y: proj.y });
        }
        dead = true;
      }
      if (!dead) survivors.push(proj);
    }
    this.projectiles = survivors;

    // Both orbs arrived: consume them and launch Hollow Purple.
    if (fusionDone.length) {
      const first = fusionDone[0];
      const owner = this.fighters[first.ownerSlot - 1];
      const defender = this.fighters.find((f) => f.slot !== first.ownerSlot);
      const def = first.fusionDef;
      const dir = Math.sign(defender.x - first.fusionTarget.x) || owner.facing;
      this.projectileSeq += 1;
      this.projectiles.push({
        id: this.projectileSeq,
        ownerSlot: first.ownerSlot,
        skillId: def.id,
        effect: def.effect,
        x: first.fusionTarget.x,
        y: first.fusionTarget.y,
        vx: dir * def.projectile.speed,
        vy: 0,
        radius: def.projectile.radius,
        lifeTicks: def.projectile.lifeTicks,
        gravity: 0,
        explosionRadius: 0,
        pullRadius: 0, pullStrength: 0, pushRadius: 0, pushStrength: 0,
        piercing: Boolean(def.projectile.piercing),
        def,
        hasHit: false,
        state: 'projectile',
        ageTicks: 0, travelTicks: 0, lingerTicks: 0, reserved: false,
      });
      this.events.push({
        type: 'fusion-complete', slot: first.ownerSlot, skillId: def.id,
        x: first.fusionTarget.x, y: first.fusionTarget.y, dir,
      });
    }
  }

  #explode(proj, owner, defender, alreadyHit) {
    this.events.push({
      type: 'explosion', skillId: proj.skillId, x: proj.x, y: proj.y,
      radius: proj.explosionRadius,
    });
    if (alreadyHit || defender.fsm.state === 'ko') return;
    if (CombatSystem.isInvulnerable(defender) || defender.dashInvuln
        || defender.skillInvuln) return;
    const dist = Math.hypot(defender.x - proj.x, (defender.y - 70) - proj.y);
    if (dist <= proj.explosionRadius + 30) {
      const blocked = CombatSystem.isBlocking(defender, owner);
      this.#applyDamage(owner, defender, proj.def, blocked, {
        source: proj.def.kind === 'ultimate' ? 'ultimate' : 'projectile',
        dir: Math.sign(defender.x - proj.x) || owner.facing,
        x: proj.x, y: proj.y,
      });
    }
  }

  #updateDomain() {
    if (!this.domain || this.phase !== 'fight') return;
    const domain = this.domain;
    domain.remainingTicks -= 1;
    domain.nextTickIn -= 1;
    if (domain.remainingTicks <= 0) {
      this.events.push({ type: 'domain-end', slot: domain.ownerSlot });
      this.domain = null;
      return;
    }
    if (domain.nextTickIn > 0) return;
    domain.nextTickIn = domain.def.tickInterval;

    const owner = this.fighters[domain.ownerSlot - 1];
    const defender = this.fighters.find((f) => f.slot !== domain.ownerSlot);
    if (defender.fsm.state === 'ko' || defender.fsm.state === 'down') return;
    if (defender.skillInvuln || defender.invulnTicks > 0) return; // domain cast armor

    if (domain.def.id === 'sukuna-malevolent-shrine') {
      // Sure-hit slashes: guarding reduces to chip, Infinity does not help.
      const blocked = defender.grounded && defender.input.down
        && ['guard', 'blockstun', 'idle', 'run'].includes(defender.fsm.state);
      this.#applyDamage(owner, defender, {
        id: domain.def.id, damage: domain.def.tickDamage,
        hitstun: 16, blockstun: 10, knockback: 1.5, launch: 0,
      }, blocked, {
        source: 'domain',
        dir: defender.x > owner.x ? 1 : -1,
        x: defender.x, y: defender.y - 92,
      });
      this.events.push({
        type: 'domain-slash', slot: owner.slot, x: defender.x, y: defender.y,
      });
    } else if (domain.def.id === 'gojo-unlimited-void') {
      // Information overload: periodic stun (skipped if already launched/down).
      if (['launched', 'down', 'ko'].includes(defender.fsm.state)) return;
      this.#applyDamage(owner, defender, {
        id: domain.def.id, damage: domain.def.tickDamage,
        hitstun: domain.def.tickStun, blockstun: domain.def.tickStun,
        knockback: 0, launch: 0,
      }, false, {
        source: 'domain',
        dir: defender.x > owner.x ? 1 : -1,
        x: defender.x, y: defender.y - 110,
      });
      this.events.push({
        type: 'domain-void', slot: owner.slot, x: defender.x, y: defender.y,
      });
    }
  }

  #updateCombos() {
    for (const fighter of this.fighters) {
      const opponent = this.fighters.find((f) => f !== fighter);
      const opponentStunned = ['hitstun', 'launched'].includes(opponent.fsm.state);
      if (!opponentStunned && fighter.combo.count > 0) {
        fighter.combo.reset();
      }
    }
  }

  #endRound(winnerSlot, reason) {
    if (this.phase === 'end') return;
    this.phase = 'end';
    this.phaseTick = 0;
    this.winnerSlot = winnerSlot;
    this.endReason = reason;
    this.events.push({ type: 'round-end', winnerSlot, reason });
  }

  forceEnd(winnerSlot, reason) {
    this.#endRound(winnerSlot, reason);
  }

  get roundOver() {
    return this.phase === 'end' && this.phaseTick >= ROUND.endTicks;
  }

  #result() {
    const winner = this.fighters.find((f) => f.slot === this.winnerSlot) || null;
    const loser = winner
      ? this.fighters.find((f) => f !== winner) : null;
    const brief = (f) => (f ? {
      slot: f.slot, name: f.name, characterId: f.characterId,
      hp: Math.round(f.hp), maxHp: FIGHTER.maxHp,
      damageDealt: Math.round(f.record.damageDealt),
      damageTaken: Math.round(f.record.damageTaken),
      maxCombo: f.record.maxCombo,
      skillsUsed: f.record.skillsUsed,
      domainUsed: f.record.domainUsed,
      awakeningUsed: f.record.awakeningUsed,
    } : null);
    return {
      winnerSlot: this.winnerSlot,
      reason: this.endReason,
      winner: brief(winner),
      loser: brief(loser),
      fighters: this.fighters.map(brief),
      battleSeconds: Math.round(this.fightTicks / 60),
      introPlayed: this.introPlayed,
      destructionStage: this.destruction.stage,
    };
  }

  snapshot() {
    return {
      tick: this.tickCount,
      phase: this.phase,
      phaseTick: this.phaseTick,
      countdownTicks: ROUND.countdownTicks,
      timeLeft: Math.max(0, Math.ceil(this.timeLeftTicks / 60)),
      winnerSlot: this.winnerSlot,
      endReason: this.endReason,
      result: this.phase === 'end' ? this.#result() : null,
      fighters: this.fighters.map((f) => ({
        slot: f.slot,
        name: f.name,
        characterId: f.characterId,
        x: Math.round(f.x * 10) / 10,
        y: Math.round(f.y * 10) / 10,
        vx: Math.round(f.vx * 100) / 100,
        vy: Math.round(f.vy * 100) / 100,
        facing: f.facing,
        hp: Math.round(f.hp * 10) / 10,
        maxHp: FIGHTER.maxHp,
        energy: Math.round(f.energy.value * 10) / 10,
        state: f.fsm.state,
        stateTick: f.fsm.stateTick,
        attackId: f.attackId,
        grounded: f.grounded,
        invulnerable: f.invulnTicks > 0 || Boolean(f.dashInvuln),
        comboCount: f.combo.count,
        comboDamage: f.combo.totalDamage,
        skillId: f.skillId,
        cooldowns: f.skills.cooldownSnapshot(this.tickCount),
        buffs: {
          infinity: f.infinityTicks > 0,
          awakening: f.awakeningTicks > 0,
          awakeningTicks: f.awakeningTicks,
          rctUsed: f.rctUsed,
          rctFx: f.rctFxTicks > 0,
          passiveRegen: f.passiveRegenActive,
        },
      })),
      projectiles: this.projectiles.map((proj) => ({
        id: proj.id,
        ownerSlot: proj.ownerSlot,
        skillId: proj.skillId,
        effect: proj.effect,
        x: Math.round(proj.x * 10) / 10,
        y: Math.round(proj.y * 10) / 10,
        vx: Math.round(proj.vx * 10) / 10,
        vy: Math.round((proj.vy || 0) * 10) / 10,
        radius: proj.radius,
        state: proj.state,
        lingerTicks: proj.lingerTicks || 0,
      })),
      intro: this.intro ? this.intro.snapshot() : null,
      destruction: this.destruction.snapshot(),
      interactions: this.interactions.snapshot(),
      domain: this.domain ? {
        ownerSlot: this.domain.ownerSlot,
        skillId: this.domain.def.id,
        remainingTicks: this.domain.remainingTicks,
      } : null,
    };
  }
}

module.exports = BattleSimulation;
