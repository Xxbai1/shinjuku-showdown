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
const { SKILL_KINDS, CHARACTER_SKILLS } = require('../../shared/CharacterSkills.mjs');
const { INTRO } = require('../../shared/intro.mjs');
const { IntroCinematicSystem, introDamage } = require('./IntroCinematicSystem');
const StageDestructionSystem = require('./StageDestructionSystem');
const StageInteractionSystem = require('./StageInteractionSystem');
const { MAP_ORDER, DEFAULT_MAP_ID, TRANSITION } = require('../../shared/maps.mjs');
const { matchupFor } = require('../../shared/matchups.mjs');
const BlackFlashSystem = require('./BlackFlashSystem');
const StatusEffectSystem = require('./StatusEffectSystem');
const { DOMAIN_RULES, CHARACTER_MECHANICS } = require('../../shared/status.mjs');
const { copyableKind } = require('../../shared/copyable.mjs');

const INPUT_BUFFER_TICKS = 10; // ~167ms press buffer, generous for online play

function emptyInput() {
  return { left: false, right: false, up: false, down: false };
}

class Fighter {
  constructor(slot, player) {
    this.slot = slot;
    this.name = player.name;
    this.characterId = player.characterId;
    this.side = player.side || (slot === 1 ? 'school' : 'curse');
    // Enemy test: team modes fight by side; 1v1 everyone is their own team.
    this.teamKey = player.teamKey || this.side;
    this.disconnected = false;
    this.active = true; // 真人车轮: false = 等待登场观战
    this.queueState = 'active'; // active | waiting | down
    this.stats = COMBATANTS[this.characterId] || COMBATANTS.sukuna;
    this.spawnX = player.spawnX ?? (slot === 1 ? ARENA.width * 0.32 : ARENA.width * 0.68);
    this.spawnFacing = player.spawnFacing ?? (slot === 1 ? 1 : -1);
    this.x = this.spawnX;
    this.y = ARENA.groundY;
    this.vx = 0;
    this.vy = 0;
    this.facing = this.spawnFacing;
    this.maxHp = this.stats.maxHp || FIGHTER.maxHp;
    this.hp = this.maxHp;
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
    this.superArmor = false; // charging with armor (Yuta H): hurt, never interrupted
    this.infinityTicks = 0;
    this.awakeningTicks = 0;
    this.awakeningDef = null;
    this.rctUsed = false;
    this.rikaTicks = 0; this.rikaX = 0; this.rikaY = 0; this.rikaCd = 0;
    BlackFlashSystem.initFighter(this);
    this.status = new StatusEffectSystem(this.slot);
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

  /** Super-armor charge window (Yuta H): rooted, takes damage, but
   *  hitstun/launch/knockback/interrupt do not apply until it fires. */
  get chargingArmor() {
    return Boolean(this.fsm.state === 'skill' && this.skillDef
      && this.skillDef.superArmorDuringStartup
      && this.fsm.stateTick < this.skillDef.startup);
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
    this.mode = options.mode || '1v1';
    this.teamSize = ['relay3', 'team3'].includes(this.mode) ? 3
      : ['relay2', 'team2'].includes(this.mode) ? 2 : 1;
    this.teamMode = this.mode === 'team2' || this.mode === 'team3'; // 团战
    this.relayMode = this.mode === 'relay2' || this.mode === 'relay3'; // 车轮战
    // 真人车轮队列 per side: human slots in lobby order + cursor.
    // Only queue[index] per side is on the field; the rest spectate.
    this.teams = this.relayMode ? ['school', 'curse'].map((side) => ({
      side,
      queue: players.map((player, i) => ({ player, slot: i + 1 }))
        .filter(({ player }) => (player.side || 'school') === side)
        .map(({ slot }) => slot),
      index: 0,
    })) : null;
    this.teamSwap = null; // { fallen:[{slot,characterId,nextId,side}], reason, winnerSlot }
    this.winnerSide = null;
    this.slowmoTicks = 0; // brief slow-mo when a teammate falls (team modes)
    // Spawn: teams line up on opposite sides, staggered by side order.
    const SPAWN_X = {
      school: { 1: [0.32], 2: [0.20, 0.34], 3: [0.14, 0.26, 0.38] },
      curse: { 1: [0.68], 2: [0.80, 0.66], 3: [0.86, 0.74, 0.62] },
    };
    const sideCursor = { school: 0, curse: 0 };
    this.fighters = players.map((player, i) => {
      const side = player.side || (i === 0 ? 'school' : 'curse');
      const order = sideCursor[side]++;
      const frac = this.teamMode
        ? SPAWN_X[side][this.teamSize][Math.min(order, this.teamSize - 1)]
        : this.relayMode ? (side === 'school' ? 0.32 : 0.68)
        : (i === 0 ? 0.32 : 0.68);
      const fighter = new Fighter(i + 1, {
        ...player,
        characterId: player.characterId,
        side,
        teamKey: (this.teamMode || this.relayMode) ? side : `slot-${i + 1}`,
        spawnX: ARENA.width * frac,
        spawnFacing: side === 'school' ? 1 : -1,
      });
      if (this.relayMode && order > 0) {
        fighter.active = false;
        fighter.queueState = 'waiting';
      }
      return fighter;
    });
    // Opening cinematic: Gojo 200% Hollow Purple + Sukuna defense QTE.
    this.intro = null;
    this.destruction = new StageDestructionSystem();
    this.interactions = new StageInteractionSystem();
    // Map + stage transition (server-authoritative): start on the
    // host-selected map intact; at destruction Stage 4 move to the
    // next map in MAP_ORDER, each map at most once per round.
    this.mapId = MAP_ORDER.includes(options.mapId) ? options.mapId : DEFAULT_MAP_ID;
    this.usedMaps = new Set([this.mapId]);
    this.transition = null; // { fromMapId, toMapId, tick }
    const gojo = this.fighters.find((f) => f.characterId === 'gojo');
    const sukuna = this.fighters.find((f) => f.characterId === 'sukuna');
    // MatchupIntroSystem: only a registered special matchup (Gojo vs
    // Sukuna) gets the fated intro/QTE/free domains; normal matches go
    // straight to countdown. Server decides, order-insensitive.
    this.matchup = (this.teamMode || this.relayMode) ? null : matchupFor(this.fighters.map((f) => f.characterId)); // 车轮/团战: no fated QTE/free domains
    this.fated = Boolean(this.matchup);
    // Hidden easter egg: Yuji vs Sukuna — 「宿命的黑闪」.
    const ids = this.fighters.map((f) => f.characterId);
    this.yujiFated = !this.teamMode && !this.relayMode && ids.includes('yuji') && ids.includes('sukuna');
    for (const f of this.fighters) {
      if (this.yujiFated && f.characterId === 'yuji') {
        f.bfWindowBonus = 3; // GREAT window +3 ticks, PERFECT +1
        f.bfChainLapseTicks = 600; // chain cycle lapse 5s -> 10s
        f.status.add('fated-black-flash', { durationTicks: 999999 });
      }
      const mech = CHARACTER_MECHANICS[f.characterId];
      if (mech) f.status.add(mech.passiveMechanic, { durationTicks: 999999 });
      f.freeDomainAvailable = this.fated
        && Boolean(this.matchup.specialDomainRules?.freeDomainPerPlayer);
      f.freeDomainUsed = false;
    }
    if (INTRO.enabled && options.intro !== false && this.fated && gojo && sukuna) {
      this.intro = new IntroCinematicSystem(gojo, sukuna, options.rand);
      this.introPlayed = true;
      this.phase = 'fated-title'; // slow-mo title card, then QTE
      // Cinematic staging: Gojo left, Sukuna right, facing each other.
      gojo.x = ARENA.width * 0.28; gojo.facing = 1;
      sukuna.x = ARENA.width * 0.74; sukuna.facing = -1;
      for (const f of this.fighters) { f.y = ARENA.groundY; f.vx = 0; f.vy = 0; }
    }
  }

  // ---- team helpers -------------------------------------------------------
  enemiesOf(fighter) {
    return this.fighters.filter((f) => f.teamKey !== fighter.teamKey && f.active !== false);
  }
  alliesOf(fighter) {
    return this.fighters.filter((f) => f !== fighter && f.teamKey === fighter.teamKey && f.active !== false);
  }
  /** 真人车轮: next human slot for a side, skipping disconnected
   *  waiting players (they count as down). Null if nobody left. */
  relayNext(side) {
    const team = this.teams?.find((t) => t.side === side);
    if (!team) return null;
    for (let i = team.index + 1; i < team.queue.length; i += 1) {
      const f = this.fighters[team.queue[i] - 1];
      if (f && !f.disconnected && f.hp > 0) return { index: i, fighter: f };
    }
    return null;
  }
  relayActive(side) {
    const team = this.teams?.find((t) => t.side === side);
    return team ? this.fighters[team.queue[team.index] - 1] : null;
  }
  /** Nearest living enemy (optionally measured from a point, e.g. Rika). */
  nearestEnemy(fighter, fromX = fighter.x, fromY = fighter.y) {
    let best = null; let bestDist = Infinity;
    for (const foe of this.enemiesOf(fighter)) {
      if (foe.hp <= 0) continue;
      const d = Math.hypot(foe.x - fromX, foe.y - fromY);
      if (d < bestDist) { bestDist = d; best = foe; }
    }
    return best;
  }
  sideAlive(side) {
    return this.fighters.filter((f) => f.side === side && f.hp > 0);
  }
  /** Disconnected: input cleared, body stands and can still be hit/KO'd. */
  setDisconnected(slot) {
    const fighter = this.fighters[slot - 1];
    if (!fighter) return;
    fighter.disconnected = true;
    fighter.input = emptyInput();
    fighter.buffer = [];
  }

  /** Test/AI helper: play both QTEs perfectly and start the fight. */
  autoCompleteIntro() {
    const events = [];
    let guard = 0;
    while (['fated-title', 'intro', 'fated-line'].includes(this.phase)
      && guard < INTRO.maxTotalTicks + 1200) {
      guard += 1;
      if (this.phase !== 'intro') { events.push(...this.tick()); continue; }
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
    if (!fighter || fighter.disconnected) return;
    if (fighter.active === false) return; // 等待登场: 输入无效
    if (fighter.hp <= 0 && this.phase === 'fight') return; // spectating
    fighter.input = {
      left: Boolean(input.left),
      right: Boolean(input.right),
      up: Boolean(input.up),
      down: Boolean(input.down),
    };
    for (const action of pressed) {
      if (typeof action === 'string' && action.startsWith('qte:')) {
        // QTE presses only count during the intro, for the active player.
        if (this.phase === 'fated-title') {
      if (this.phaseTick >= (this.matchup?.titleTicks || 170)) {
        this.phase = 'intro';
        this.phaseTick = 0;
        this.events.push({ type: 'fated-qte-start' });
      }
      return this.events;
    }
    if (this.phase === 'fated-line') {
      if (this.phaseTick >= (this.matchup?.lineTicks || 170)) {
        for (const f of this.fighters) {
          f.x = f.spawnX;
          f.y = ARENA.groundY; f.vx = 0; f.vy = 0;
          f.facing = f.spawnFacing;
          f.buffer = []; f.input = emptyInput();
          f.fsm.transition('idle');
        }
        this.phase = 'fight';
        this.phaseTick = 0;
        this.events.push({ type: 'fight-start' });
      }
      return this.events;
    }
    if (this.phase === 'intro' && this.intro) {
          this.intro.press(slot, action.slice(4), this.tickCount, this.pendingIntroEvents, (grade) => this.#applyIntroDamage(grade));
        }
        continue;
      }
      if (['intro', 'transition', 'fated-title', 'fated-line', 'team-swap'].includes(this.phase)) continue; // locked
      if (action === 'blackflash' && this.phase === 'fight') {
        const defender = this.fighters[(fighter.blackFlash.window?.defenderSlot || 0) - 1]
          || this.nearestEnemy(fighter);
        if (!defender || defender.hp <= 0) continue;
        const ev = BlackFlashSystem.press(fighter, defender, this.tickCount);
        if (ev) {
          if (ev.type === 'blackflash') {
            fighter.status.setStacks('black-flash-stack', ev.chain, 480);
            if (fighter.characterId === 'gojo') {
              fighter.status.add('precision', { durationTicks: 360, stacks: 2 });
            }
            if (this.yujiFated && fighter.characterId === 'yuji' && ev.chain >= 3) {
              this.events.push({
                type: 'fated-black-flash', slot: fighter.slot,
                chain: ev.chain, x: ev.x, y: ev.y,
              });
            }
          } else {
            fighter.status.remove('black-flash-stack');
          }
          this.pendingIntroEvents.push(ev);
          if (defender.hp <= 0 && this.phase === 'fight') {
            this.#onFighterDown(fighter, defender);
          }
        }
        continue;
      }
      if (['attack', 'dash', 'jump', ...SKILL_KINDS].includes(action)) {
        fighter.bufferPress(action, this.tickCount);
      }
    }
  }

  tick() {
    // Watchdog: cinematic phases must never soft-lock the match.
    const caps = { 'fated-title': 400, intro: 2400, 'fated-line': 400, transition: 400, countdown: 400, 'team-swap': 600 };
    if (caps[this.phase] && this.phaseTick > caps[this.phase]) {
      console.error(`[shinjuku] watchdog force-advance from ${this.phase} tick ${this.phaseTick}`);
      this.transition = null;
      this.intro = null;
      if (this.phase === 'team-swap') this.#finishTeamSwap();
      for (const f of this.fighters) { f.buffer = []; f.input = emptyInput(); }
      this.phase = 'fight';
      this.phaseTick = 0;
      this.events.push({ type: 'fight-start' });
    }
    const events = this.#step();
    for (const event of [...events]) {
      this.interactions.addFromEvent(event, this.destruction.stage);
      const newStage = this.destruction.addFromEvent(event, this.tickCount);
      if (newStage !== null) {
        events.push({ type: 'destruction-stage', stage: newStage });
      }
    }
    if (this.phase === 'fight' && this.destruction.stage >= 4 && !this.transition) {
      const next = MAP_ORDER.find((id) => !this.usedMaps.has(id)
        && MAP_ORDER.indexOf(id) > MAP_ORDER.indexOf(this.mapId))
        || MAP_ORDER.find((id) => !this.usedMaps.has(id));
      if (next) {
        this.transition = { fromMapId: this.mapId, toMapId: next, tick: 0, switched: false };
        this.phase = 'transition';
        this.phaseTick = 0;
        for (const f of this.fighters) { f.buffer = []; f.input = emptyInput(); }
        events.push({ type: 'stage-transition', fromMapId: this.mapId, toMapId: next });
      }
      // No next map: keep fighting here, never soft-lock.
    }
    return events;
  }

  #step() {
    this.tickCount += 1;
    this.phaseTick += 1;
    this.events = [];
    if (this.phase === 'fight' && this.pendingIntroEvents.length) {
      this.events.push(...this.pendingIntroEvents);
      this.pendingIntroEvents = [];
    }

    if (this.phase === 'fated-title') {
      if (this.phaseTick >= (this.matchup?.titleTicks || 170)) {
        this.phase = 'intro';
        this.phaseTick = 0;
        this.events.push({ type: 'fated-qte-start' });
      }
      return this.events;
    }
    if (this.phase === 'fated-line') {
      if (this.phaseTick >= (this.matchup?.lineTicks || 170)) {
        for (const f of this.fighters) {
          f.x = f.spawnX;
          f.y = ARENA.groundY; f.vx = 0; f.vy = 0;
          f.facing = f.spawnFacing;
          f.buffer = []; f.input = emptyInput();
          f.fsm.transition('idle');
        }
        this.phase = 'fight';
        this.phaseTick = 0;
        this.events.push({ type: 'fight-start' });
      }
      return this.events;
    }
    if (this.phase === 'intro' && this.intro) {
      this.events.push(...this.pendingIntroEvents);
      this.pendingIntroEvents = [];
      this.intro.tick(this.events, (grade) => this.#applyIntroDamage(grade));
      if (this.intro.done) {
        // Gojo close-up + line, then FIGHT (fated matchup only).
        this.phase = 'fated-line';
        this.phaseTick = 0;
        this.events.push({ type: 'fated-line', line: this.matchup?.line?.text || '' });
      }
      return this.events;
    }
    if (this.phase === 'transition' && this.transition) {
      const tr = this.transition;
      tr.tick += 1;
      if (!tr.switched && tr.tick >= TRANSITION.switchAtTick) {
        tr.switched = true;
        this.mapId = tr.toMapId;
        this.usedMaps.add(tr.toMapId);
        // Fresh intact stage; HP/energy/cooldowns/records preserved.
        this.destruction = new StageDestructionSystem();
        this.interactions = new StageInteractionSystem();
        this.projectiles = [];
        this.domain = null;
        for (const f of this.fighters) {
          f.x = f.spawnX;
          f.y = ARENA.groundY; f.vx = 0; f.vy = 0;
          f.facing = f.spawnFacing;
          f.buffer = []; f.input = emptyInput();
          if (f.hp > 0) f.fsm.transition('idle');
        }
        this.events.push({ type: 'stage-transition-switch', mapId: this.mapId });
      }
      if (tr.tick >= TRANSITION.ticks) {
        this.transition = null;
        this.phase = 'fight';
        this.phaseTick = 0;
        this.events.push({ type: 'fight-start' });
      }
      return this.events;
    }
    if (this.phase === 'team-swap') {
      // 车轮换人演出: 5s slow-mo mourning + announcement + entrance
      // close-up. Nobody can act or take damage; fallen body settles.
      for (const fighter of this.fighters) {
        if (fighter.active === false) continue;
        if (this.phaseTick % 3 === 0) this.#integrate(fighter, true);
      }
      if (this.phaseTick >= 300) this.#finishTeamSwap();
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
      for (const fighter of this.fighters) if (fighter.active !== false) this.#integrate(fighter, true);
      this.#separateBodies();
      return this.events;
    }

    // Brief slow-mo when a fighter falls in team modes: sim advances
    // every 3rd tick for ~0.75s of wall time (inputs still buffer).
    if (this.slowmoTicks > 0) {
      this.slowmoTicks -= 1;
      if (this.tickCount % 3 !== 0) return this.events;
    }
    this.timeLeftTicks -= 1;
    this.fightTicks += 1;
    for (const fighter of this.fighters) {
      if (fighter.active === false) continue;
      const ev = BlackFlashSystem.tick(fighter, this.tickCount);
      if (ev) {
        fighter.status.remove('black-flash-stack');
        this.events.push(ev);
      }
      fighter.status.tick();
      const mech = CHARACTER_MECHANICS[fighter.characterId];
      if (mech && !fighter.status.has(mech.passiveMechanic)) {
        fighter.status.add(mech.passiveMechanic, { durationTicks: 999999 });
      }
      if (fighter.characterId === 'gojo') {
        const blue = this.projectiles.some((pr) => pr.ownerSlot === fighter.slot
          && pr.skillId === 'gojo-blue' && pr.state !== 'fusion');
        const red = this.projectiles.some((pr) => pr.ownerSlot === fighter.slot
          && pr.skillId === 'gojo-red' && pr.state !== 'fusion');
        if (blue) fighter.status.add('blue-active', { durationTicks: 30 });
        else fighter.status.remove('blue-active');
        if (red) fighter.status.add('red-active', { durationTicks: 30 });
        else fighter.status.remove('red-active');
        if (blue && red) fighter.status.add('purple-ready', { durationTicks: 30 });
        else fighter.status.remove('purple-ready');
      }
    }
    for (const fighter of this.fighters) this.#stepFighter(fighter);
    this.#separateBodies();
    this.#updateProjectiles();
    this.#updateDomain();
    this.#resolveHits();
    this.#updateCombos();

    if (this.timeLeftTicks <= 0 && this.phase === 'fight') {
      if (this.teamMode) {
        const pct = (side) => {
          const members = this.fighters.filter((f) => f.side === side);
          const hp = members.reduce((sum, f) => sum + Math.max(0, f.hp), 0);
          const max = members.reduce((sum, f) => sum + f.maxHp, 0);
          return max ? hp / max : 0;
        };
        const school = pct('school'); const curse = pct('curse');
        const winnerSide = Math.abs(school - curse) < 1e-9 ? null
          : school > curse ? 'school' : 'curse';
        this.#endRound(null, 'timeout', winnerSide);
      } else if (this.relayMode) {
        const a = this.relayActive('school'); const b = this.relayActive('curse');
        this.#endRound(a.hp === b.hp ? null : (a.hp > b.hp ? a.slot : b.slot), 'timeout');
      } else {
        const [a, b] = this.fighters;
        this.#endRound(a.hp === b.hp ? null : (a.hp > b.hp ? 1 : 2), 'timeout');
      }
    }
    return this.events;
  }

  // ---- per-fighter update -------------------------------------------------

  #stepFighter(fighter) {
    if (fighter.active === false) return; // 等待登场观战
    if (fighter.hp <= 0) {
      // Down: body settles on the ground, spectating. No regen/actions.
      fighter.fsm.tick();
      fighter.rikaTicks = 0;
      this.#integrate(fighter, true);
      return;
    }
    const opponent = this.nearestEnemy(fighter);
    fighter.fsm.tick();
    fighter.buffer = fighter.buffer.filter((e) => e.expiresAt >= this.tickCount);
    if (fighter.dashCooldown > 0) fighter.dashCooldown -= 1;
    if (fighter.invulnTicks > 0) fighter.invulnTicks -= 1;
    if (fighter.infinityTicks > 0) fighter.infinityTicks -= 1;
    if (fighter.rctFxTicks > 0) fighter.rctFxTicks -= 1;
    // Rika entity: follows Yuta, auto-attacks nearby enemy.
    if (fighter.rikaTicks > 0 && fighter.hp > 0 && this.phase === 'fight') {
      fighter.rikaTicks -= 1;
      const tx = fighter.x - fighter.facing * 76;
      fighter.rikaX += (tx - fighter.rikaX) * 0.08;
      fighter.rikaY += (fighter.y - fighter.rikaY) * 0.12;
      if (fighter.rikaCd > 0) fighter.rikaCd -= 1;
      const rikaTarget = this.nearestEnemy(fighter, fighter.rikaX, fighter.rikaY);
      if (fighter.rikaCd <= 0 && rikaTarget
        && Math.abs(rikaTarget.x - fighter.rikaX) < 270
        && Math.abs(rikaTarget.y - fighter.rikaY) < 170) {
        fighter.rikaCd = 55;
        this.#applyDamage(fighter, rikaTarget,
          { damage: 48, hitstun: 18, blockstun: 10, knockback: 4, launch: -3 },
          rikaTarget.fsm.state === 'guard',
          { source: 'melee-skill', skillId: 'rika-claw' });
        this.events.push({ type: 'rika-attack', slot: fighter.slot,
          x: rikaTarget.x, y: rikaTarget.y - 90 });
      }
      if (fighter.rikaTicks === 0) fighter.status.remove('rika-summoned');
    }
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
      fighter.energy.regenTick(TICK_RATE, fighter.stats.energyRegenPerSecond * fighter.status.modifier('energyRegen'));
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
    fighter.superArmor = fighter.chargingArmor;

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
    if (!opponent || !fighter.fsm.isNeutral) return;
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
      if (!fighter.chargingArmor && fighter.hitConfirmed
        && fighter.fsm.stateTick >= def.startup) {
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
    const walk = FIGHTER.walkSpeed * fighter.stats.walkScale * speedScale * fighter.status.modifier('speed');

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
        if (fighter.chargingArmor) {
          // Rooted charge (Yuta H): no drift, no fall, inputs ignored.
          fighter.vx = 0;
          fighter.vy = 0;
        } else if (def.id === 'sukuna-spiderweb' && !fighter.grounded) {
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

    // Gravity (air attacks float a little, anime-style). An armored
    // charge hangs perfectly still even if started mid-air.
    if (!fighter.chargingArmor && (!fighter.grounded || fighter.vy < 0)) {
      const floaty = (state === 'attack' || state === 'skill') && !fighter.grounded;
      fighter.vy = Math.min(
        fighter.vy + FIGHTER.gravity * (floaty ? 0.65 : 1),
        FIGHTER.maxFallSpeed,
      );
    }

    if (state === 'ko' && fighter.grounded) fighter.vx *= 0.8; // body settles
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
    // Pairwise body separation (allies included, so teammates cannot
    // stack inside each other). Cross-ups: airborne or dashing fighters
    // pass through, so players can jump/dash behind and swap sides.
    const passThrough = (f) => f.fsm.state === 'dash'
      || f.y < ARENA.groundY - 34;
    for (let i = 0; i < this.fighters.length; i += 1) {
      for (let j = i + 1; j < this.fighters.length; j += 1) {
        const a = this.fighters[i]; const b = this.fighters[j];
        if (a.active === false || b.active === false) continue;
        if (a.fsm.state === 'ko' || b.fsm.state === 'ko') continue;
        if (passThrough(a) || passThrough(b)) continue;
        const minGap = FIGHTER.hurtbox.w;
        const dx = b.x - a.x;
        const dy = Math.abs(b.y - a.y);
        if (Math.abs(dx) >= minGap || dy > FIGHTER.hurtbox.h * 0.8) continue;
        const push = (minGap - Math.abs(dx)) / 2;
        const dir = dx >= 0 ? 1 : -1;
        // An armored charge is rooted: the other body takes the full push.
        const aPush = a.chargingArmor ? 0 : b.chargingArmor ? push * 2 : push;
        const bPush = b.chargingArmor ? 0 : a.chargingArmor ? push * 2 : push;
        a.x = Math.max(ARENA.minX, Math.min(ARENA.maxX, a.x - dir * aPush));
        b.x = Math.max(ARENA.minX, Math.min(ARENA.maxX, b.x + dir * bPush));
      }
    }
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
      if (defender.characterId === 'gojo') {
        defender.status.add('precision', { durationTicks: 360 });
      }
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
      * attacker.combo.scalingForNextHit()
      * attacker.status.modifier('attack')
      * defender.status.modifier('defense'),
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
    // Super armor (Yuta H charge): damage lands, but the charge is not
    // interrupted — no hitstun, launch, knockback or skill cancel.
    const armored = defender.chargingArmor && defender.hp > 0;
    if (!armored) {
      defender.attackId = null;
      defender.skillId = null;
      defender.skillDef = null;
      defender.buffer = [];
    }

    const airborne = !defender.grounded;
    const shouldLaunch = !armored && (airborne || attack.launch <= -8);
    if (armored) {
      defender.vx = 0;
      defender.vy = 0;
    } else if (shouldLaunch) {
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
    if (!armored) {
      BlackFlashSystem.interrupt(defender); // getting hit breaks your chain
      defender.status.remove('black-flash-stack');
    }
    if (defender.characterId === 'gojo') defender.status.remove('precision');
    // Yuji cursed-fist enchant: extra impact on normals.
    if (attacker.characterId === 'yuji' && source === 'normal'
      && attacker.status.has('cursed-fist')) {
      const bonus = 26;
      defender.hp = Math.max(0, defender.hp - bonus);
      attacker.record.damageDealt += bonus;
      defender.record.damageTaken += bonus;
      this.events.push({
        type: 'cursed-fist-hit', slot: attacker.slot,
        defenderSlot: defender.slot, bonus, x: impactX, y: impactY,
      });
    }
    // Unique mechanics for the six new characters.
    const UNIQUE_STACK = {
      kashimo: 'charge', yuji: 'bf-potential', yuta: 'rika-bond',
      mahito: 'soul-form', jogo: 'heat', kenjaku: 'spirit-stock',
    };
    const stackId = UNIQUE_STACK[attacker.characterId];
    if (stackId) {
      // Kashimo L / Jogo full heat consume stacks for bonus damage.
      const stacks = attacker.status.get(stackId)?.stackCount || 0;
      const consumes = (attacker.characterId === 'kashimo' && attack.kind === 'special')
        || (attacker.characterId === 'jogo' && stacks >= 5 && attack.kind !== 'ultimate');
      if (consumes && stacks > 0) {
        const bonus = stacks * 24;
        defender.hp = Math.max(0, defender.hp - bonus);
        attacker.record.damageDealt += bonus;
        defender.record.damageTaken += bonus;
        attacker.status.remove(stackId);
        this.events.push({
          type: 'unique-consume', slot: attacker.slot, characterId: attacker.characterId,
          bonus, x: impactX, y: impactY,
        });
      } else {
        attacker.status.add(stackId, { durationTicks: 600 });
      }
    }
    if (defender.characterId === 'yuta') {
      defender.status.add('rika-bond', { durationTicks: 600 });
    }
    // Gojo Precision: consecutive normal hits build stacks.
    if (attacker.characterId === 'gojo' && source === 'normal') {
      attacker.status.add('precision', { durationTicks: 360 });
    }
    // Sukuna Slash Mark: normals + slash skills mark the target.
    if (attacker.characterId === 'sukuna'
      && ['normal', 'skill', 'melee-skill', 'domain', 'projectile'].includes(source)) {
      const consumeIds = CHARACTER_MECHANICS.sukuna.skillInteractions.consumeOn;
      const marks = defender.status.get('slash-mark')?.stackCount || 0;
      if (marks >= 5 && consumeIds.includes(attack.id)) {
        const bonus = CHARACTER_MECHANICS.sukuna.stackMechanics.slashMark.consumeBonus;
        defender.hp = Math.max(0, defender.hp - bonus);
        attacker.record.damageDealt += bonus;
        defender.record.damageTaken += bonus;
        defender.status.remove('slash-mark');
        attacker.status.remove('slash-ready');
        this.events.push({
          type: 'slash-consume', slot: attacker.slot,
          defenderSlot: defender.slot, bonus, x: impactX, y: impactY,
        });
      } else if (source !== 'domain' || marks < 5) {
        defender.status.add('slash-mark', { durationTicks: 480 });
        if ((defender.status.get('slash-mark')?.stackCount || 0) >= 5) {
          attacker.status.add('slash-ready', { durationTicks: 480 });
        }
      }
    }
    if (source === 'normal' && defender.hp > 0 && this.phase === 'fight') {
      const bfEvent = BlackFlashSystem.registerNormalHit(
        attacker, defender, this.tickCount, impactX, impactY);
      if (bfEvent) this.events.push(bfEvent);
    }
    this.events.push({
      type: 'hit', attackerSlot: attacker.slot, defenderSlot: defender.slot,
      attackId: attack.id, skillId: source === 'normal' ? null : attack.id,
      x: impactX, y: impactY, damage: scaled, backAttack,
      comboCount: combo.count, comboDamage: combo.totalDamage,
      launched: defender.fsm.state === 'launched', armored,
    });

    if (defender.hp <= 0) {
      defender.vx = dir * 7;
      defender.vy = -8;
      defender.y = Math.min(defender.y, ARENA.groundY - 2);
      this.#onFighterDown(attacker, defender);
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
    const rules = DOMAIN_RULES[fighter.characterId] || DOMAIN_RULES.default;
    if (fighter.status.has('technique-burnout')
      && rules.burnoutSkills.includes(kind)) {
      this.events.push({
        type: 'skill-denied', slot: fighter.slot, kind, reason: 'burnout',
      });
      return false;
    }
    if (kind === 'rct') {
      // Server-validated: alive, grounded, free to act, not yet used.
      let reason = null;
      if (fighter.hp <= 0 || fighter.fsm.state === 'ko') reason = 'rct-dead';
      else if (fighter.rctUsed && !(wanted && wanted.healAmount)) reason = 'rct-used';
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
        if (fighter.hp <= 0) break;
        if (!def.healAmount && fighter.rctUsed) break;
        if (!def.healAmount) fighter.rctUsed = true;
        const healed = def.healAmount
          ? Math.min(def.healAmount, fighter.maxHp - fighter.hp)
          : fighter.maxHp - fighter.hp;
        fighter.hp = Math.min(fighter.maxHp, fighter.hp + healed);
        fighter.rctFxTicks = 90;
        this.events.push({
          type: 'rct-heal', slot: fighter.slot, skillId: def.id,
          healed: Math.round(healed), hp: fighter.hp, maxHp: fighter.maxHp,
          x: fighter.x, y: fighter.y,
        });
        break;
      }
      case 'buff': // Infinity / special abilities (e.g. Mythical Beast)
        if (def.id === 'gojo-infinity') {
          fighter.infinityTicks = def.durationTicks;
          fighter.status.add('infinity', { durationTicks: def.durationTicks });
        } else if (def.statusId) {
          if (def.id === 'yuta-rika-summon') {
            fighter.rikaTicks = def.durationTicks;
            fighter.rikaX = fighter.x - fighter.facing * 70;
            fighter.rikaY = fighter.y;
            fighter.rikaCd = 30;
            this.events.push({ type: 'rika-summon', slot: fighter.slot,
              x: fighter.rikaX, y: fighter.y });
          }
          fighter.status.add(def.statusId, {
            durationTicks: def.durationTicks, stacks: def.statusStacks || 1,
          });
          fighter.status.add('speed-up', { durationTicks: def.durationTicks });
        }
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
        const existing = this.domain;
        const existingOwner = existing ? this.fighters[existing.ownerSlot - 1] : null;
        if (existing && existingOwner && existingOwner.teamKey !== fighter.teamKey) {
          // Enemy domains clash: both cancel, both casters burn out.
          this.domain = null;
          this.#clearDomainStatuses();
          this.#applyBurnout(existingOwner);
          this.#applyBurnout(fighter);
          const pair = [existingOwner.characterId, fighter.characterId];
          this.events.push({
            type: 'domain-clash', slot: fighter.slot,
            otherSlot: existing.ownerSlot, x: ARENA.width / 2, y: 320,
            // Le's manga panel only when the two domain casters are
            // Gojo and Sukuna (either order, any mode).
            clashImage: pair.includes('gojo') && pair.includes('sukuna'),
          });
        } else {
          // No domain, own domain recast, or an ally's domain: the new
          // domain takes over the field (ally is not burned out).
          if (existing) this.#clearDomainStatuses();
          this.domain = {
            ownerSlot: fighter.slot,
            def,
            remainingTicks: def.durationTicks,
            nextTickIn: Math.floor(def.tickInterval / 2),
          };
          fighter.status.add('domain', {
            sourceId: def.id, durationTicks: def.durationTicks,
          });
          for (const foe of this.enemiesOf(fighter)) {
            if (foe.hp > 0) {
              foe.status.add('guaranteed-hit', {
                sourceId: def.id, durationTicks: def.durationTicks,
              });
            }
          }
          this.events.push({
            type: 'domain-start', slot: fighter.slot, skillId: def.id,
            name: def.name, x: fighter.x, y: fighter.y,
          });
        }
        break;
      }
      case 'copy': {
        const foe = this.nearestEnemy(fighter) || this.enemiesOf(fighter)[0];
        if (!foe) break;
        const foeKit = CHARACTER_SKILLS[foe.characterId];
        let copied = foeKit[copyableKind(foe.characterId)];
        if (!copied || !['projectile', 'melee', 'aoe'].includes(copied.type)) {
          copied = [foeKit.skill1, foeKit.skill2]
            .find((s) => s && ['projectile', 'melee', 'aoe'].includes(s.type));
        }
        const boost = this.domain && this.domain.ownerSlot === fighter.slot ? 1.3 : 1;
        this.events.push({ type: 'copy-skill', slot: fighter.slot,
          copiedName: copied ? copied.name : '无', x: fighter.x, y: fighter.y });
        if (copied && copied.type === 'projectile') {
          this.projectileSeq += 1;
          const proj = copied.projectile;
          this.projectiles.push({
            id: this.projectileSeq, ownerSlot: fighter.slot,
            skillId: copied.id, effect: copied.effect, kind: 'special', def: copied,
            x: fighter.x + fighter.facing * 46, y: fighter.y - (proj.spawnHeight || 100),
            vx: fighter.facing * proj.speed, vy: 0, speed: proj.speed,
            radius: proj.radius, gravity: proj.gravity || 0,
            lifeTicks: proj.lifeTicks, damage: Math.round(copied.damage * boost),
            hitstun: copied.hitstun, blockstun: copied.blockstun,
            knockback: copied.knockback, launch: copied.launch,
            piercing: !!proj.piercing, homing: !!proj.homing,
            homingTurn: proj.homingTurn || 0, hasHit: false, ageTicks: 0,
            state: 'projectile', lingerTicks: 0, reserved: false,
            pullRadius: 0, pullStrength: 0, pushRadius: 0, pushStrength: 0,
          });
        } else if (copied && Math.abs(foe.x - fighter.x) < 240 && foe.hp > 0) {
          this.#applyDamage(fighter, foe,
            { ...copied, damage: Math.round((copied.damage || 150) * boost) },
            false, { source: 'melee-skill', skillId: copied.id });
        }
        break;
      }
      default:
        break; // melee / aoe resolve through #resolveSkillHits
    }
  }

  #resolveSkillHits() {
    for (const attacker of this.fighters) {
      if (attacker.hp <= 0 || attacker.active === false) continue;
      if (attacker.fsm.state !== 'skill' || !attacker.skillDef) continue;
      const def = attacker.skillDef;
      if (def.type !== 'melee' && def.type !== 'aoe') continue;
      const t = attacker.fsm.stateTick;
      if (t < def.startup || t >= def.startup + def.active) continue;
      const maxHits = def.maxHits || 1;
      if (attacker.skillHits >= maxHits) continue;
      const interval = def.multiHitInterval || def.active;
      if (t < def.startup + attacker.skillHits * interval) continue;
      const box = HitboxSystem.hitbox(attacker, def);
      const inBox = this.enemiesOf(attacker).filter((foe) => foe.hp > 0
        && !CombatSystem.isInvulnerable(foe) && !foe.dashInvuln
        && !foe.skillInvuln
        && HitboxSystem.overlaps(box, HitboxSystem.hurtbox(foe)));
      if (!inBox.length) continue;
      // AoE hits every enemy in range; melee hits the closest one.
      const targets = def.type === 'aoe'
        ? inBox
        : [inBox.reduce((a, b) => (Math.abs(a.x - attacker.x) <= Math.abs(b.x - attacker.x) ? a : b))];
      attacker.skillHits += 1;
      for (const defender of targets) {
        const blocked = CombatSystem.isBlocking(defender, attacker);
        this.#applyDamage(attacker, defender, def, blocked, {
          source: 'melee-skill',
          x: defender.x - attacker.facing * 24,
          y: defender.y - 92,
        });
      }
    }
  }

  #updateProjectiles() {
    const survivors = [];
    const fusionDone = [];
    for (const proj of this.projectiles) {
      const owner = this.fighters[proj.ownerSlot - 1];
      if (!owner) continue;
      const enemies = this.enemiesOf(owner).filter((f) => f.hp > 0);
      proj.hitSlots = proj.hitSlots || [];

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
        if (proj.homing) {
          // Steer toward the nearest living enemy with capped turn rate.
          const target = this.nearestEnemy(owner, proj.x, proj.y);
          if (target) {
            const desired = Math.atan2((target.y - 78) - proj.y, target.x - proj.x);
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
        }
        proj.vy += proj.gravity;
        proj.x += proj.vx;
        proj.y += proj.vy;
      }

      // Blue pulls / Red pushes every enemy in radius (never allies);
      // control fields tick damage on all enemies inside.
      for (const defender of enemies) {
        if (defender.dashInvuln) continue;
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
        const fieldRadius = proj.pullRadius || proj.pushRadius;
        if (fieldRadius && dist < fieldRadius && defender.hp > 1
          && this.tickCount % 30 === 0) {
          const tickDamage = proj.pullRadius ? 9 : 12;
          defender.hp = Math.max(1, defender.hp - tickDamage);
          owner.record.damageDealt += tickDamage;
          defender.record.damageTaken += tickDamage;
          this.events.push({
            type: 'field-damage', slot: defender.slot,
            x: defender.x, y: defender.y - 110, damage: tickDamage,
            color: proj.pullRadius ? '#57c8ff' : '#ff5a7a',
          });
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

      // Direct hit: first (closest) enemy overlapped; piercing keeps
      // going and hits each enemy once. Allies are never hit.
      if (proj.state !== 'linger' && !dead) {
        let target = null; let bestDist = Infinity;
        for (const defender of enemies) {
          if (proj.hitSlots.includes(defender.slot)) continue;
          if (CombatSystem.isInvulnerable(defender)
            || defender.dashInvuln || defender.skillInvuln) continue;
          const hurt = HitboxSystem.hurtbox(defender);
          const closestX = Math.max(hurt.x, Math.min(proj.x, hurt.x + hurt.w));
          const closestY = Math.max(hurt.y, Math.min(proj.y, hurt.y + hurt.h));
          const dist = Math.hypot(proj.x - closestX, proj.y - closestY);
          if (dist <= proj.radius && dist < bestDist) {
            bestDist = dist; target = defender;
          }
        }
        if (target) {
          proj.hasHit = true;
          proj.hitSlots.push(target.slot);
          const blocked = CombatSystem.isBlocking(target, owner);
          this.#applyDamage(owner, target, proj.def, blocked, {
            source: proj.def.kind === 'ultimate' ? 'ultimate' : 'projectile',
            dir: Math.sign(proj.vx) || owner.facing,
            x: proj.x, y: proj.y,
          });
          if (proj.explosionRadius) this.#explode(proj, owner, target.slot);
          if (isField) {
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
          this.#explode(proj, owner, null);
        } else {
          this.events.push({ type: 'projectile-end', skillId: proj.skillId, x: proj.x, y: proj.y });
        }
        dead = true;
      }
      if (!dead) survivors.push(proj);
    }
    this.projectiles = survivors;

    // Both orbs arrived: consume them and launch Hollow Purple toward
    // the nearest living enemy.
    if (fusionDone.length) {
      const first = fusionDone[0];
      const owner = this.fighters[first.ownerSlot - 1];
      const target = this.nearestEnemy(owner, first.fusionTarget.x, first.fusionTarget.y);
      const def = first.fusionDef;
      const dir = target
        ? (Math.sign(target.x - first.fusionTarget.x) || owner.facing)
        : owner.facing;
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
        hitSlots: [],
        state: 'projectile',
        ageTicks: 0, travelTicks: 0, lingerTicks: 0, reserved: false,
      });
      this.events.push({
        type: 'fusion-complete', slot: first.ownerSlot, skillId: def.id,
        x: first.fusionTarget.x, y: first.fusionTarget.y, dir,
      });
    }
  }

  /** Explosion splash: every enemy in radius except the direct-hit one. */
  #explode(proj, owner, alreadyHitSlot) {
    this.events.push({
      type: 'explosion', skillId: proj.skillId, x: proj.x, y: proj.y,
      radius: proj.explosionRadius,
    });
    for (const defender of this.enemiesOf(owner)) {
      if (defender.hp <= 0 || defender.slot === alreadyHitSlot) continue;
      if (CombatSystem.isInvulnerable(defender) || defender.dashInvuln
          || defender.skillInvuln) continue;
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
  }

  #clearDomainStatuses() {
    for (const f of this.fighters) {
      f.status.remove('domain');
      f.status.remove('guaranteed-hit');
    }
  }

  #applyBurnout(fighter) {
    if (!fighter || fighter.hp <= 0) return;
    const rules = DOMAIN_RULES[fighter.characterId] || DOMAIN_RULES.default;
    fighter.status.add('technique-burnout', {
      sourceId: 'domain-end', durationTicks: rules.burnoutTicks,
    });
    this.events.push({ type: 'technique-burnout', slot: fighter.slot });
  }

  #updateDomain() {
    if (!this.domain || this.phase !== 'fight') return;
    const domain = this.domain;
    domain.remainingTicks -= 1;
    domain.nextTickIn -= 1;
    if (domain.remainingTicks <= 0) {
      this.events.push({ type: 'domain-end', slot: domain.ownerSlot });
      this.#clearDomainStatuses();
      this.#applyBurnout(this.fighters[domain.ownerSlot - 1]);
      this.domain = null;
      return;
    }
    if (domain.nextTickIn > 0) return;
    domain.nextTickIn = domain.def.tickInterval;

    const owner = this.fighters[domain.ownerSlot - 1];
    if (!owner || owner.hp <= 0) { // owner fell: domain collapses
      this.#clearDomainStatuses();
      this.domain = null;
      return;
    }
    const style = domain.def.domainStyle
      || (domain.def.id === 'sukuna-malevolent-shrine' ? 'slash' : 'void');
    // Guaranteed hit: every living enemy, allies untouched.
    for (const defender of this.enemiesOf(owner)) {
      if (defender.hp <= 0 || defender.fsm.state === 'down') continue;
      if (defender.skillInvuln || defender.invulnTicks > 0) continue;
      if (style === 'slash') {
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
      } else {
        if (['launched', 'down', 'ko'].includes(defender.fsm.state)) continue;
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
      if (this.phase !== 'fight') return; // wipe ended the round mid-tick
    }
  }

  #updateCombos() {
    for (const fighter of this.fighters) {
      if (fighter.combo.count === 0) continue;
      const anyStunned = this.enemiesOf(fighter)
        .some((f) => ['hitstun', 'launched'].includes(f.fsm.state));
      if (!anyStunned) fighter.combo.reset();
    }
  }

  /**
   * A fighter's HP hit zero. 1v1: round ends. Team modes: they stay
   * down spectating, brief slow-mo + mourning announcement event, and
   * the round ends only when a whole team is down.
   */
  #onFighterDown(attacker, defender) {
    if (defender.fsm.state === 'ko' && defender.downAnnounced) return;
    defender.downAnnounced = true;
    defender.skillId = null;
    defender.skillDef = null;
    defender.attackId = null;
    defender.buffer = [];
    defender.input = emptyInput();
    defender.rikaTicks = 0;
    defender.fsm.transition('ko');
    if (this.domain && this.domain.ownerSlot === defender.slot) {
      this.#clearDomainStatuses();
      this.domain = null;
      this.events.push({ type: 'domain-end', slot: defender.slot });
    }
    if (!this.teamMode) {
      this.#endRound(attacker ? attacker.slot : null, 'ko');
      return;
    }
    this.slowmoTicks = Math.max(this.slowmoTicks, 45);
    this.events.push({
      type: 'fighter-down',
      slot: defender.slot,
      characterId: defender.characterId,
      name: defender.name,
      side: defender.side,
      killerSlot: attacker ? attacker.slot : null,
      x: defender.x, y: defender.y,
      remaining: {
        school: this.sideAlive('school').length,
        curse: this.sideAlive('curse').length,
      },
    });
    const schoolAlive = this.sideAlive('school').length;
    const curseAlive = this.sideAlive('curse').length;
    if (schoolAlive === 0 && curseAlive === 0) {
      this.#endRound(null, 'ko', null);
    } else if (schoolAlive === 0) {
      this.#endRound(null, 'ko', 'curse');
    } else if (curseAlive === 0) {
      this.#endRound(null, 'ko', 'school');
    }
  }

  #endRound(winnerSlot, reason, winnerSide = null) {
    if (this.phase === 'end' || this.phase === 'team-swap') return;
    if (this.relayMode) {
      const winner = winnerSlot ? this.fighters[winnerSlot - 1] : null;
      const loserSides = winner
        ? [winner.side === 'school' ? 'curse' : 'school']
        : ['school', 'curse'];
      const nextOf = (side) => this.relayNext(side);
      if (winner && !nextOf(loserSides[0])) {
        // whole queue down -> match end below
      } else if (!winner && !nextOf('school') && !nextOf('curse')) {
        // both queues exhausted on a draw -> match end below
      } else if (!winner && Boolean(nextOf('school')) !== Boolean(nextOf('curse'))) {
        const side = nextOf('school') ? 'school' : 'curse';
        winnerSlot = this.relayActive(side).slot; // draw, only one side has a next human
      } else {
        // 真人车轮换人: loser side's next human enters, winner keeps HP.
        const fallen = loserSides.map((side) => {
          const down = this.relayActive(side);
          const next = nextOf(side);
          return {
            slot: down.slot,
            name: down.name,
            characterId: down.characterId,
            nextSlot: next.fighter.slot,
            nextName: next.fighter.name,
            nextId: next.fighter.characterId,
            nextIndex: next.index,
            side,
          };
        });
        this.teamSwap = { fallen, reason, winnerSlot };
        this.phase = 'team-swap';
        this.phaseTick = 0;
        this.projectiles = [];
        this.domain = null;
        for (const f of this.fighters) {
          f.buffer = []; f.input = emptyInput(); f.combo.reset();
          f.rikaTicks = 0; f.infinityTicks = 0; f.awakeningTicks = 0;
          if (fallen.some((x) => x.slot === f.slot)) {
            f.hp = Math.min(f.hp, 0); // timeout loser counts as down
            f.fsm.state = 'ko'; f.fsm.stateTick = 0;
            f.queueState = 'down';
          }
        }
        this.events.push({ type: 'team-swap', fallen, reason, winnerSlot,
          text: fallen.map((x) => x.characterId).join('+') });
        return;
      }
    }
    this.phase = 'end';
    this.phaseTick = 0;
    this.slowmoTicks = 0;
    this.endReason = reason;
    if (this.teamMode) {
      this.winnerSide = winnerSide;
      const survivors = winnerSide ? this.sideAlive(winnerSide) : [];
      const rep = survivors.reduce((a, b) => (!a || b.hp > a.hp ? b : a), null);
      this.winnerSlot = rep ? rep.slot : null;
    } else {
      this.winnerSlot = winnerSlot;
      const winner = this.fighters.find((f) => f.slot === winnerSlot);
      this.winnerSide = winner ? winner.side : null;
      if (this.relayMode && winner) {
        for (const f of this.fighters) {
          if (f.side !== winner.side && f.active && f.hp <= 0) f.queueState = 'down';
          if (f.disconnected && f.queueState === 'waiting') f.queueState = 'down';
        }
      }
    }
    this.events.push({
      type: 'round-end', winnerSlot: this.winnerSlot,
      winnerSide: this.winnerSide, reason,
    });
  }

  #initMeta(fighter) {
    const mech = CHARACTER_MECHANICS[fighter.characterId];
    if (mech && !fighter.status.has(mech.passiveMechanic)) {
      fighter.status.add(mech.passiveMechanic, { durationTicks: 999999 });
    }
    fighter.freeDomainAvailable = false; // 车轮战无免费领域
    fighter.freeDomainUsed = false;
  }

  #finishTeamSwap() {
    if (!this.teamSwap) return;
    const { fallen } = this.teamSwap;
    for (const entry of fallen) {
      const team = this.teams.find((t) => t.side === entry.side);
      const old = this.fighters[entry.slot - 1];
      // Skipped disconnected waiting humans count as down.
      for (let i = team.index + 1; i < entry.nextIndex; i += 1) {
        const skipped = this.fighters[team.queue[i] - 1];
        if (skipped) { skipped.queueState = 'down'; skipped.hp = 0; }
      }
      team.index = entry.nextIndex;
      old.active = false;
      old.queueState = 'down';
      const fresh = this.fighters[entry.nextSlot - 1];
      fresh.active = true;
      fresh.queueState = 'active';
      fresh.hp = fresh.maxHp; // next human enters at full HP
      fresh.energy.value = 100;
      this.#initMeta(fresh);
      fresh.invulnTicks = 45;
    }
    // Winner keeps HP/energy/cooldowns/stacks; clear continuous
    // effects and reset the two active fighters to opening positions.
    // Map destruction stage is preserved.
    this.projectiles = [];
    this.domain = null;
    for (const f of this.fighters) {
      f.buffer = []; f.input = emptyInput(); f.combo.reset();
      if (f.active === false) continue;
      f.x = f.spawnX;
      f.y = ARENA.groundY; f.vx = 0; f.vy = 0;
      f.facing = f.spawnFacing;
      f.rikaTicks = 0; f.infinityTicks = 0; f.awakeningTicks = 0;
      f.skillId = null; f.skillDef = null; f.attackId = null;
      f.stunTicks = 0;
      f.status.remove('technique-burnout');
      f.status.remove('guaranteed-hit');
      f.status.remove('domain');
      f.fsm.state = 'idle'; f.fsm.stateTick = 0;
      this.#initMeta(f);
    }
    this.teamSwap = null;
    this.timeLeftTicks = ROUND.timeLimitTicks; // fresh 99s per sub-round
    this.phase = 'countdown';
    this.phaseTick = Math.max(0, ROUND.countdownTicks - 60); // short 1s count-in
    this.events.push({ type: 'team-swap-done',
      fighters: this.fighters.filter((f) => f.active !== false)
        .map((f) => ({ slot: f.slot, characterId: f.characterId })) });
  }

  #teamSnapshot() {
    if (this.relayMode) {
      return {
        mode: this.mode,
        kind: 'relay',
        teamSize: this.teamSize,
        winnerSide: this.winnerSide,
        swap: this.teamSwap ? { ...this.teamSwap, tick: this.phaseTick, totalTicks: 300 } : null,
        sides: this.teams.map((team) => {
          const members = team.queue.map((slot, i) => {
            const f = this.fighters[slot - 1];
            const state = f.queueState === 'down' || (i === team.index && f.hp <= 0)
              ? 'down' : i === team.index ? 'active' : 'waiting';
            return {
              slot: f.slot,
              name: f.name,
              characterId: f.characterId,
              order: i + 1,
              state,
              hp: Math.max(0, Math.round(f.hp)),
              maxHp: f.maxHp,
              disconnected: f.disconnected,
            };
          });
          return {
            side: team.side,
            index: team.index,
            activeSlot: team.queue[team.index],
            remaining: members.filter((m) => m.state !== 'down').length,
            roster: members,
            members,
          };
        }),
      };
    }
    if (!this.teamMode) return null;
    return {
      mode: this.mode,
      kind: 'team',
      teamSize: this.teamSize,
      winnerSide: this.winnerSide,
      sides: ['school', 'curse'].map((side) => {
        const members = this.fighters.filter((f) => f.side === side)
          .map((f) => ({
            slot: f.slot,
            name: f.name,
            characterId: f.characterId,
            state: f.hp > 0 ? 'alive' : 'down',
            hp: Math.max(0, Math.round(f.hp)),
            maxHp: f.maxHp,
            disconnected: f.disconnected,
          }));
        return {
          side,
          remaining: members.filter((m) => m.state === 'alive').length,
          members,
          // Back-compat alias for older client code paths.
          roster: members,
        };
      }),
    };
  }

  forceEnd(winnerSlot, reason) {
    this.#endRound(winnerSlot, reason);
  }

  get roundOver() {
    return this.phase === 'end' && this.phaseTick >= ROUND.endTicks;
  }

  #result() {
    const winner = this.fighters.find((f) => f.slot === this.winnerSlot) || null;
    const loser = !this.teamMode && !this.relayMode && winner
      ? this.fighters.find((f) => f !== winner) : null;
    const brief = (f) => (f ? {
      slot: f.slot, name: f.name, characterId: f.characterId,
      side: f.side, state: f.queueState === 'waiting' ? 'waiting' : f.hp > 0 ? 'alive' : 'down',
      disconnected: f.disconnected,
      hp: Math.round(f.hp), maxHp: f.maxHp,
      damageDealt: Math.round(f.record.damageDealt),
      damageTaken: Math.round(f.record.damageTaken),
      maxCombo: f.record.maxCombo,
      skillsUsed: f.record.skillsUsed,
      domainUsed: f.record.domainUsed,
      awakeningUsed: f.record.awakeningUsed,
    } : null);
    return {
      winnerSlot: this.winnerSlot,
      winnerSide: this.winnerSide,
      survivors: this.winnerSide
        ? this.sideAlive(this.winnerSide).map((f) => f.slot) : [],
      reason: this.endReason,
      winner: brief(winner),
      loser: brief(loser),
      fighters: this.fighters.map(brief),
      battleSeconds: Math.round(this.fightTicks / 60),
      introPlayed: this.introPlayed,
      mode: this.mode,
      team: this.#teamSnapshot(),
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
      winnerSide: this.winnerSide,
      endReason: this.endReason,
      mode: this.mode,
      team: this.#teamSnapshot(),
      result: this.phase === 'end' ? this.#result() : null,
      fighters: this.fighters.map((f) => ({
        slot: f.slot,
        name: f.name,
        characterId: f.characterId,
        side: f.side,
        active: f.active !== false,
        queueState: f.queueState || 'active',
        disconnected: f.disconnected,
        x: Math.round(f.x * 10) / 10,
        y: Math.round(f.y * 10) / 10,
        vx: Math.round(f.vx * 100) / 100,
        vy: Math.round(f.vy * 100) / 100,
        facing: f.facing,
        hp: Math.round(f.hp * 10) / 10,
        maxHp: f.maxHp,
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
          superArmor: f.chargingArmor,
          infinity: f.infinityTicks > 0,
          awakening: f.awakeningTicks > 0,
          awakeningTicks: f.awakeningTicks,
          rctUsed: f.rctUsed,
        rika: f.rikaTicks > 0 ? { x: Math.round(f.rikaX), y: Math.round(f.rikaY), ticks: f.rikaTicks } : null,
          rctFx: f.rctFxTicks > 0,
          passiveRegen: f.passiveRegenActive,
          freeDomain: Boolean(f.freeDomainAvailable),
          blackFlashChain: f.blackFlash.chain,
          statuses: f.status.snapshot(),
          blackFlashInTicks: f.blackFlash.window
            ? f.blackFlash.window.targetTick - this.tickCount : null,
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
      fated: this.fated ? {
        id: this.matchup.id, title: this.matchup.title,
        subtitle: this.matchup.subtitle, line: this.matchup.line,
      } : null,
      mapId: this.mapId,
      transition: this.transition ? {
        fromMapId: this.transition.fromMapId,
        toMapId: this.transition.toMapId,
        tick: this.transition.tick,
        totalTicks: TRANSITION.ticks,
      } : null,
      destruction: this.destruction.snapshot(),
      interactions: this.interactions.snapshot(),
      domain: this.domain ? {
        ownerSlot: this.domain.ownerSlot,
        characterId: this.fighters[this.domain.ownerSlot - 1].characterId,
        skillId: this.domain.def.id,
        remainingTicks: this.domain.remainingTicks,
        durationTicks: this.domain.def.durationTicks,
      } : null,
    };
  }
}

module.exports = BattleSimulation;
