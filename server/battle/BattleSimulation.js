'use strict';

const {
  ARENA, FIGHTER, ATTACKS, ROUND, COMBATANTS, TICK_RATE, attackTotalTicks, attackFor,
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
const { MAP_ORDER, DEFAULT_MAP_ID, TRANSITION, stageLayout } = require('../../shared/maps.mjs');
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
    this.spawnX = player.spawnX ?? (slot === 1 ? ARENA.width * 0.38 : ARENA.width * 0.62);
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
    this.shunpoCooldown = 0;
    this.airShunpoUsed = false;
    this.doubleJumpUsed = false;
    this.invulnTicks = 0;
    this.bounced = false;
    // Skill / buff state
    this.skillId = null;
    this.skillDef = null;
    this.skillExecuted = false;
    this.skillHits = 0;
    this.skillInvuln = false;
    this.superArmor = false; // armor active (Yuta H charge / Yuji H 1s): hurt, never interrupted
    this.armorTicks = 0; // timed super armor remaining (Yuji H: 60 = 1s)
    this.infinityTicks = 0;
    this.awakeningTicks = 0;
    this.awakeningDef = null;
    this.rctUsed = false;
    this.rikaTicks = 0; this.rikaX = 0; this.rikaY = 0; this.rikaCd = 0;
    this.storedCopy = null; // 乙骨复制储存 {characterId,kind,skillId,name,icon,ticks}
    BlackFlashSystem.initFighter(this);
    this.status = new StatusEffectSystem(this.slot);
    this.record = {
      damageDealt: 0, damageTaken: 0, maxCombo: 0,
      skillsUsed: 0, domainUsed: false, awakeningUsed: false,
    }; // Reverse Cursed Technique: once per round
    this.rctFxTicks = 0;
    this.posture = 0; // 架势 0-100, full = guard break
    this.postureIdleTicks = 0; // ticks since last hit taken (decay timer)
    this.guardBreakTicks = 0;
    this.passiveRegenActive = false;
    this.soulMarks = 0; // 真人灵魂刻印 0-5 (on the victim)
    this.soulErosionTicks = 0; // 真人平A灵魂侵蚀 DoT remaining ticks
    this.soulErosionFrom = null; // attacker slot (damage credit)
    this.mahitoFormTicks = 0; // 遍杀即灵体变身
    this.gravityState = null; // 羂索重力: 'float' | 'press'
    this.gravityTicks = 0;
    this.lastGravityState = null; // alternation memory (duration < CD since v2.24.2)
    this.spiritIndex = 0; // 羂索咒灵轮换
    this.focusTicks = 0; // 咒灵集火
    this.floorY = ARENA.groundY; // current support surface (platform top or ground)
    this.platformId = null; // platform being stood on, if any
    this.dropTicks = 0; // drop-through platform ignore timer
    this.propHitDone = false; // one prop hit per normal swing
    this.substitutionCooldown = 0;
    this.substitutionInvulnTicks = 0; // 替身现身无敌剩余 (48f, 攻击提前结束)
    this.substitutionSpeedTicks = 0; // 替身现身移速爆发剩余
    this.isBot = Boolean(player.isBot);
    this.botDifficulty = player.botDifficulty || null;
    this.airTechCooldown = 0;
    this.parryWindowTicks = 0;
    this.parryAttackerSlot = null;
    this.parryAttempted = false;
    this.guardPushCooldown = 0;
    this.pursuitWindowTicks = 0;
    this.pursuitTargetSlot = null;
    this.skillKind = null;
    this.skillVariant = null;
    this.huntTicks = 0; // 甚尔术师狩猎剩余 (G, 每局一次12秒)
    this.soulWoundTicks = 0; // 释魂刀灵魂创伤 DoT 剩余
    this.soulWoundFrom = null;
    this.bleedTicks = 0; this.bleedFrom = null; // 宿傩解/捌流血 DoT
    // v2.28 newcomers
    this.ratioCharge = 0; // 七海暴击充能 0-100+
    this.overtimeMarks = 0; // 身上的加班标记 (victim-side)
    this.pendingRatioBonus = 0; // 第三下暴击待黑闪翻倍的额外伤
    this.pendingRatioSlot = null;
    this.nanamiFormTicks = 0;
    this.makiFormTicks = 0;
    this.makiCounterTicks = 0;
    this.counterSwingKey = '';
    this.soulScarTicks = 0; this.soulScarFrom = null;
    this.megumiShadowTicks = 0;
    this.nailMarks = 0; this.nailMarkOwner = null; // 咒钉印记 (victim-side)
    this.nobaraFormTicks = 0;
    this.yukiFormTicks = 0;
    // v2.29 Higuruma: 罪状 on the victim, 处刑人之剑 on Higuruma.
    this.crimeCharges = 0; this.crimeOwner = null; this.crimeIdleTicks = 0;
    this.uppercutHoming = null; // 虎杖L吸附升龙 {targetSlot,phase,flyTicks,strikeTick,aimX,aimY,locked,broken}
    this.executionerSword = false;
  }

  /** 术师狩猎 active (Toji G): faster normals via attackFor hunt. */
  get huntActive() { return this.huntTicks > 0; }
  /** Form attack-speed (attackFor hunt factor): Toji hunt / Nanami
   *  overtime / Maki asura / Nobara array share the 0.82 frame scale. */
  get attackSpeedActive() {
    return this.huntTicks > 0 || this.nanamiFormTicks > 0
      || this.makiFormTicks > 0 || this.nobaraFormTicks > 0;
  }

  /** 天与咒缚: domains cannot detect Toji at all. */
  get domainImmune() { return this.characterId === 'toji' || this.characterId === 'maki'; }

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

  /** Any super armor: Yuta's rooted charge or a timed armor window
   *  (Yuji H 黑闪连击: 60 ticks from cast). Damage lands; hitstun,
   *  launch, knockback, guard-break stun and skill interrupt do not.
   *  Lethal damage still downs the fighter (armor needs hp > 0). */
  get hasSuperArmor() {
    return this.chargingArmor || this.armorTicks > 0;
  }

  get grounded() {
    return this.y >= this.floorY - 0.001 && this.vy >= -0.001;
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
    // 诛伏赐死共存槽: Higuruma's court NEVER clashes — cast into an
    // enemy domain (or an enemy domain cast into the court) both
    // stay up: court background/confiscation/trial priority, enemy
    // guaranteed-hit ticks and domain attacks still apply.
    this.courtDomain = null;
    this.deathRoll = () => Math.random(); // injectable for tests
    this.voidZones = []; // 茈残留虚无区域 {ownerSlot,x,radius,remainingTicks,nextTickIn}
    this.pendingSlashes = [];
    this.pendingResonance = []; // 钉崎奥义连续灵魂伤害
    this.blackHole = null; // 九十九黑洞 {ownerSlot,x,y,ticks} // 捌五斩分时斩入 {ownerSlot,targetSlot,remaining,interval,perSlash,markPer}
    this.webZones = []; // 蜘蛛之网残留斩网 {ownerSlot,x,radius,remainingTicks}
    this.summons = []; // 分身/改造人/咒灵 {id,ownerSlot,kind,spiritType,x,y,hp,maxHp,lifeTicks,attackCd}
    this.summonSeq = 0;
    this.lavaPools = []; // 漏瑚熔岩池 {ownerSlot,x,radius,remainingTicks,nextTickIn}
    this.pendingEruptions = []; // 延迟喷发 {ownerSlot,x,delayTicks,damage,radius,kind}
    this.pendingDomainAttacks = []; // 领域攻击预警 {ownerSlot,characterId,x,delayTicks,damage,radius}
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
    this.presentationQueue = []; // scheduled ultimate stage events (server-synced FX beats)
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
        : this.relayMode ? (side === 'school' ? 0.38 : 0.62)
        : (i === 0 ? 0.38 : 0.62);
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
    // v2.20 stage props: standable platforms + interactives (server truth).
    const layout = stageLayout(this.mapId);
    this.platforms = layout.platforms.map((pl) => ({ ...pl, maxHp: pl.hp, alive: true }));
    this.interactives = layout.interactives.map((it) => ({
      ...it, maxHp: it.hp, alive: true, respawnTicks: 0, falling: false, vy: 0, hitDone: false,
    }));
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
    this.entrance = null; // { slots:[], totalTicks }
    this.domainCinematic = null; // 日车诛伏赐死长动画 { ownerSlot, def, totalTicks }
    this.countdownTotal = ROUND.countdownTicks;
    if (options.intro !== false && !this.fated) {
      // 入场动画: both starters, 2.5s, any press skips (synced).
      // Fated Gojo vs Sukuna skips this — the QTE cinematic is the
      // entrance, so it never stacks/drags.
      this.phase = 'entrance';
      this.entrance = {
        slots: this.fighters.filter((f) => f.active !== false).map((f) => f.slot),
        totalTicks: 150,
      };
      this.countdownTotal = 90; // shorter count-in after entrances
    }
    if (INTRO.enabled && options.intro !== false && this.fated && gojo && sukuna) {
      this.intro = new IntroCinematicSystem(gojo, sukuna, options.rand);
      this.introPlayed = true;
      this.phase = 'fated-title'; // slow-mo title card, then QTE
      // Cinematic staging: Gojo left, Sukuna right, facing each other.
      gojo.x = ARENA.width * 0.28; gojo.facing = 1;
      sukuna.x = ARENA.width * 0.74; sukuna.facing = -1;
      for (const f of this.fighters) { f.y = ARENA.groundY; f.floorY = ARENA.groundY; f.platformId = null; f.vx = 0; f.vy = 0; }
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
          f.y = ARENA.groundY; f.floorY = ARENA.groundY; f.platformId = null; f.vx = 0; f.vy = 0;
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
      if (this.phase === 'domain-cinematic') {
        // 日车领域长动画 (v2.32.3): UNSKIPPABLE fullscreen cinematic.
        // Inputs swallowed; timer + domain duration frozen until end.
        continue;
      }
      if (this.phase === 'entrance') {
        // Any player, any key: both sides skip together (server phase).
        this.phase = 'countdown';
        this.phaseTick = 0;
        this.entrance = null;
        this.pendingIntroEvents.push({ type: 'entrance-skip', slot });
        continue;
      }
      if (['intro', 'fated-title', 'fated-line', 'team-swap', 'domain-cinematic'].includes(this.phase)) continue; // locked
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
            // 黑闪破防: a Black Flash into a guarding defender breaks
            // guard outright (full bonus damage already applied).
            if (['guard', 'blockstun'].includes(defender.fsm.state)
              && defender.hp > 0) {
              this.#guardBreak(fighter, defender, ev.x, ev.y, 'blackflash');
            }
            // 七海: 黑闪时机打中 -> 第三下暴击额外伤翻倍.
            if (fighter.characterId === 'nanami' && fighter.pendingRatioBonus > 0
              && fighter.pendingRatioSlot === defender.slot && defender.hp > 0) {
              const extra = Math.min(fighter.pendingRatioBonus, defender.hp);
              defender.hp -= extra;
              fighter.record.damageDealt += extra;
              defender.record.damageTaken += extra;
              this.pendingIntroEvents.push({ type: 'ratio-double', slot: fighter.slot,
                defenderSlot: defender.slot, bonus: extra, x: ev.x, y: ev.y });
            }
            fighter.pendingRatioBonus = 0; fighter.pendingRatioSlot = null;
            if (this.yujiFated && fighter.characterId === 'yuji' && ev.chain >= 3) {
              this.events.push({
                type: 'fated-black-flash', slot: fighter.slot,
                chain: ev.chain, x: ev.x, y: ev.y,
              });
            }
          } else {
            fighter.status.remove('black-flash-stack');
            fighter.pendingRatioBonus = 0; fighter.pendingRatioSlot = null;
          }
          this.pendingIntroEvents.push(ev);
          if (defender.hp <= 0 && this.phase === 'fight') {
            this.#onFighterDown(fighter, defender);
          }
        }
        continue;
      }
      if (['attack', 'dash', 'jump', 'shunpo', 'substitution', 'platformDrop', ...SKILL_KINDS].includes(action)) {
        fighter.bufferPress(action, this.tickCount);
      }
    }
  }

  tick() {
    // v2.32.4 antifreeze watchdog: cinematic phases must never
    // soft-lock the match. Caps sit just above each phase's legit
    // length (intro QTE max ~1358 ticks, court cinematic 270,
    // team-swap 300, entrance 150) so a stuck phase recovers in
    // seconds, not the old 40s intro cap.
    const caps = { 'fated-title': 300, intro: 1500, 'fated-line': 300, countdown: 300, 'team-swap': 420, 'domain-cinematic': 360, entrance: 300 };
    const knownPhases = [...Object.keys(caps), 'fight', 'end'];
    if (!knownPhases.includes(this.phase)
      || (this.phase === 'intro' && !this.intro)
      || (caps[this.phase] && this.phaseTick > caps[this.phase])) {
      console.error(`[shinjuku] watchdog force-advance from ${this.phase} tick ${this.phaseTick}`);
      this.transition = null;
      this.intro = null;
      this.entrance = null;
      if (this.phase === 'team-swap') this.#finishTeamSwap();
      if (this.phase === 'domain-cinematic') this.#finishDomainCinematic(true);
      for (const f of this.fighters) { f.buffer = []; f.input = emptyInput(); }
      if (this.phase !== 'end') {
        this.phase = 'fight';
        this.phaseTick = 0;
        this.events.push({ type: 'fight-start' });
      }
    }
    // Freeze-effect clamps: a runaway hitstop/slow-mo value must
    // never hold the whole screen still.
    this.hitstopTicks = Math.max(0, Math.min(24, this.hitstopTicks || 0));
    this.slowmoTicks = Math.max(0, Math.min(90, this.slowmoTicks || 0));
    if (this.presentationQueue.length > 64) {
      this.presentationQueue = this.presentationQueue.slice(-64);
    }
    this.presentationQueue = this.presentationQueue
      .filter((q) => q.atTick <= this.tickCount + 600);
    // Dead-active recovery: a fighter at 0 HP still on the field in
    // fight phase means some death path was missed (e.g. self-kill
    // crediting the dead attacker as winner, v2.32.4 root cause).
    // Legit deaths leave fight phase the same tick, so 30 ticks of
    // grace is plenty; then force the down/swap/end settlement.
    if (this.phase === 'fight') {
      const deadActive = this.fighters.filter(
        (f) => f.active !== false && f.hp <= 0);
      if (deadActive.length) {
        this._deadActiveTicks = (this._deadActiveTicks || 0) + 1;
        if (this._deadActiveTicks > 30) {
          this._deadActiveTicks = 0;
          console.error('[shinjuku] watchdog dead-active recovery',
            deadActive.map((f) => f.slot));
          for (const f of deadActive) {
            f.downAnnounced = false;
            if (f.fsm.state === 'ko') f.fsm.state = 'idle';
            this.#onFighterDown(this.nearestEnemy(f), f);
            if (this.phase !== 'fight') break;
          }
        }
      } else this._deadActiveTicks = 0;
    } else this._deadActiveTicks = 0;
    // NaN/Infinity sanitize: one bad division must not poison the
    // snapshot (JSON turns NaN into null, client math then freezes
    // the fighter/camera). Reset to spawn/zero instead.
    for (const f of this.fighters) {
      if (!Number.isFinite(f.x)) f.x = f.spawnX;
      if (!Number.isFinite(f.y)) { f.y = ARENA.groundY; f.floorY = ARENA.groundY; }
      if (!Number.isFinite(f.vx)) f.vx = 0;
      if (!Number.isFinite(f.vy)) f.vy = 0;
      if (!Number.isFinite(f.hp)) f.hp = 1;
      if (!Number.isFinite(f.posture)) f.posture = 0;
    }
    this.projectiles = this.projectiles.filter(
      (p) => Number.isFinite(p.x) && Number.isFinite(p.y));
    this.summons = this.summons.filter(
      (s) => Number.isFinite(s.x) && Number.isFinite(s.y));
    const events = this.#step();
    this._inStep = false;
    for (const event of [...events]) {
      this.interactions.addFromEvent(event, this.destruction.stage);
      const newStage = this.destruction.addFromEvent(event, this.tickCount);
      if (newStage !== null) {
        events.push({ type: 'destruction-stage', stage: newStage });
      }
    }
    // 战场转移已移除: Stage 4 在原图打到底, 不冻结不换图.
    return events;
  }

  #step() {
    this._inStep = true;
    this.tickCount += 1;
    this.phaseTick += 1;
    this.events = [];
    this.#processPresentationQueue();
    if (['fight', 'countdown', 'entrance', 'domain-cinematic'].includes(this.phase) && this.pendingIntroEvents.length) {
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
          f.y = ARENA.groundY; f.floorY = ARENA.groundY; f.platformId = null; f.vx = 0; f.vy = 0;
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
    if (this.phase === 'entrance') {
      if (this.phaseTick >= (this.entrance?.totalTicks || 150)) {
        this.phase = 'countdown';
        this.phaseTick = 0;
        this.entrance = null;
        this.events.push({ type: 'entrance-done' });
      }
      return this.events;
    }
    if (this.phase === 'domain-cinematic') {
      // 诛伏赐死长动画 (~4.5s): fighters/inputs/timer/projectiles all
      // freeze server-side; courtroom + Judgeman presentation plays
      // from snapshot.domainCinematic on every client identically.
      if (this.phaseTick >= (this.domainCinematic?.totalTicks || 270)) {
        this.#finishDomainCinematic(false);
      }
      return this.events;
    }
    if (this.phase === 'countdown') {
      if (this.phaseTick >= this.countdownTotal) {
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
    if (this.hitstopTicks > 0) { // 顿帧: both sides freeze together
      this.hitstopTicks -= 1;
      for (const f of this.fighters) {
        for (const e of f.buffer) e.expiresAt += 1; // buffer survives freeze
      }
      return this.events;
    }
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
        fighter.pendingRatioBonus = 0; fighter.pendingRatioSlot = null;
        this.events.push(ev);
      }
      fighter.status.tick();
      const mech = CHARACTER_MECHANICS[fighter.characterId];
      if (mech && !fighter.status.has(mech.passiveMechanic)) {
        fighter.status.add(mech.passiveMechanic, { durationTicks: 999999 });
      }
      // 罪状衰减: 8s without a new charge -> -1, then every 4s.
      // Inside 诛伏赐死 the trial handles decay instead (no double).
      if (fighter.crimeCharges > 0 && !fighter.status.has('confiscation')) {
        fighter.crimeIdleTicks += 1;
        if (fighter.crimeIdleTicks >= 720) {
          fighter.crimeIdleTicks = 480;
          fighter.crimeCharges -= 1;
          if (fighter.crimeCharges <= 0) {
            fighter.crimeCharges = 0; fighter.crimeOwner = null;
            fighter.status.remove('crime-charge');
          } else {
            fighter.status.setStacks('crime-charge', fighter.crimeCharges, 999999);
          }
          this.events.push({ type: 'crime-decay', slot: fighter.slot,
            charges: fighter.crimeCharges, x: fighter.x, y: fighter.y - 120 });
        }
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
    // v2.32.3 double-KO guard: once a stage settles the round
    // (end/team-swap), later stages this tick deal no more damage.
    const combatStages = [
      () => this.#updateProjectiles(), () => this.#updateVoidZones(),
      () => this.#updatePendingSlashes(),
      () => this.#updatePendingResonance(),
      () => this.#updateBlackHole(), () => this.#updateWebZones(),
      () => this.#updateSummons(), () => this.#updateLavaPools(),
      () => this.#updatePending(), () => this.#updateDomain(),
      () => this.#updateStageProps(), () => this.#resolveHits(),
      () => this.#updateCombos(),
    ];
    for (const stage of combatStages) {
      if (this.phase !== 'fight') break;
      stage();
    }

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
    if (fighter.shunpoCooldown > 0) fighter.shunpoCooldown -= 1;
    if (fighter.substitutionCooldown > 0) fighter.substitutionCooldown -= 1;
    if (fighter.airTechCooldown > 0) fighter.airTechCooldown -= 1;
    if (fighter.parryWindowTicks > 0) fighter.parryWindowTicks -= 1;
    if (fighter.guardPushCooldown > 0) fighter.guardPushCooldown -= 1;
    if (fighter.pursuitWindowTicks > 0) fighter.pursuitWindowTicks -= 1;
    if (fighter.invulnTicks > 0) fighter.invulnTicks -= 1;
    if (fighter.substitutionInvulnTicks > 0) fighter.substitutionInvulnTicks -= 1;
    if (fighter.substitutionSpeedTicks > 0) fighter.substitutionSpeedTicks -= 1;
    if (fighter.guardBreakTicks > 0) fighter.guardBreakTicks -= 1;
    if (fighter.armorTicks > 0) {
      fighter.armorTicks -= 1;
      if (!fighter.armorTicks) fighter.status.remove('super-armor');
    }
    fighter.postureIdleTicks += 1;
    if (fighter.posture > 0 && fighter.postureIdleTicks > 150
      && !['hitstun', 'blockstun', 'launched'].includes(fighter.fsm.state)) {
      fighter.posture = Math.max(0, fighter.posture - (55 / TICK_RATE) / (1 + fighter.soulMarks * 0.5));
    }
    // 真人灵魂侵蚀: 6 dmg per 0.5s for 3s, refresh-not-stack,
    // non-lethal (floor 1 HP, same rule as lava pools).
    if (fighter.soulErosionTicks > 0 && this.phase === 'fight' && fighter.hp > 0) {
      fighter.soulErosionTicks -= 1;
      if (fighter.soulErosionTicks % 30 === 0 && fighter.hp > 1) {
        const dmg = Math.min(6, fighter.hp - 1);
        fighter.hp -= dmg;
        fighter.record.damageTaken += dmg;
        const from = this.fighters[fighter.soulErosionFrom - 1];
        if (from) from.record.damageDealt += dmg;
        this.events.push({ type: 'soul-erosion', slot: fighter.slot,
          x: fighter.x, y: fighter.y - 96, damage: dmg });
      }
      if (fighter.soulErosionTicks <= 0) fighter.status.remove('soul-erosion');
    }
    // 释魂刀灵魂创伤: 9 dmg per 0.5s for 4s, refresh-not-stack, lethal.
    if (fighter.soulWoundTicks > 0 && this.phase === 'fight' && fighter.hp > 0) {
      fighter.soulWoundTicks -= 1;
      if (fighter.soulWoundTicks % 30 === 0) {
        const dmg = Math.min(9, fighter.hp);
        fighter.hp -= dmg;
        fighter.record.damageTaken += dmg;
        const from = this.fighters[fighter.soulWoundFrom - 1];
        if (from) from.record.damageDealt += dmg;
        this.events.push({ type: 'soul-wound', slot: fighter.slot,
          x: fighter.x, y: fighter.y - 96, damage: dmg });
        if (fighter.hp <= 0) this.#onFighterDown(from || null, fighter);
      }
      if (fighter.soulWoundTicks <= 0) fighter.status.remove('soul-wound');
    }
    // 宿傩流血: 7 dmg per 0.5s for 3s, refresh-not-stack, lethal.
    if (fighter.bleedTicks > 0 && this.phase === 'fight' && fighter.hp > 0) {
      fighter.bleedTicks -= 1;
      if (fighter.bleedTicks % 30 === 0) {
        const dmg = Math.min(7, fighter.hp);
        fighter.hp -= dmg;
        fighter.record.damageTaken += dmg;
        const from = this.fighters[fighter.bleedFrom - 1];
        if (from) from.record.damageDealt += dmg;
        this.events.push({ type: 'bleed', slot: fighter.slot,
          x: fighter.x, y: fighter.y - 96, damage: dmg });
        if (fighter.hp <= 0) this.#onFighterDown(from || null, fighter);
      }
      if (fighter.bleedTicks <= 0) fighter.status.remove('bleed');
    }
    if (fighter.huntTicks > 0) {
      fighter.huntTicks -= 1;
      if (!fighter.huntTicks) fighter.status.remove('toji-hunt');
    }
    if (fighter.nanamiFormTicks > 0) {
      fighter.nanamiFormTicks -= 1;
      if (!fighter.nanamiFormTicks) fighter.status.remove('nanami-overtime');
    }
    if (fighter.makiFormTicks > 0) {
      fighter.makiFormTicks -= 1;
      if (!fighter.makiFormTicks) fighter.status.remove('maki-asura');
    }
    if (fighter.nobaraFormTicks > 0) {
      fighter.nobaraFormTicks -= 1;
      if (!fighter.nobaraFormTicks) fighter.status.remove('nobara-array');
    }
    if (fighter.yukiFormTicks > 0) {
      fighter.yukiFormTicks -= 1;
      if (!fighter.yukiFormTicks) fighter.status.remove('yuki-limit');
    }
    if (fighter.makiCounterTicks > 0) {
      fighter.makiCounterTicks -= 1;
      if (!fighter.makiCounterTicks) fighter.status.remove('maki-counter');
    }
    if (fighter.megumiShadowTicks > 0) {
      fighter.megumiShadowTicks -= 1;
      if (!fighter.megumiShadowTicks) fighter.status.remove('shadow-garden');
    }
    // 斩魂绝灭灵魂创伤: 7 dmg/0.5s for 8s, lethal, heal-cut while active.
    if (fighter.soulScarTicks > 0 && this.phase === 'fight' && fighter.hp > 0) {
      fighter.soulScarTicks -= 1;
      if (fighter.soulScarTicks % 30 === 0) {
        const dmg = Math.min(7, fighter.hp);
        fighter.hp -= dmg;
        fighter.record.damageTaken += dmg;
        const from = this.fighters[fighter.soulScarFrom - 1];
        if (from) from.record.damageDealt += dmg;
        this.events.push({ type: 'soul-scar', slot: fighter.slot,
          x: fighter.x, y: fighter.y - 96, damage: dmg });
        if (fighter.hp <= 0) this.#onFighterDown(from || null, fighter);
      }
      if (fighter.soulScarTicks <= 0) fighter.status.remove('soul-scar');
    }
    if (fighter.infinityTicks > 0) fighter.infinityTicks -= 1;
    if (fighter.focusTicks > 0) fighter.focusTicks -= 1;
    if (fighter.gravityTicks > 0) { fighter.gravityTicks -= 1; if (!fighter.gravityTicks) fighter.gravityState = null; }
    if (fighter.mahitoFormTicks > 0 && this.phase === 'fight') {
      fighter.mahitoFormTicks -= 1;
      if (!fighter.mahitoFormTicks) this.#detonateSoulMarks(fighter, 'expire');
    }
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
        && Math.abs(rikaTarget.x - fighter.rikaX) < 335
        && Math.abs(rikaTarget.y - fighter.rikaY) < 200) {
        fighter.rikaCd = 46;
        this.#applyDamage(fighter, rikaTarget,
          { damage: 78, hitstun: 20, blockstun: 11, knockback: 5.5, launch: -4 }, // v2.32.3 U/I +15%
          rikaTarget.fsm.state === 'guard',
          { source: 'melee-skill', skillId: 'rika-claw' });
        this.events.push({ type: 'rika-attack', slot: fighter.slot,
          x: rikaTarget.x, y: rikaTarget.y - 90 });
      }
      if (fighter.rikaTicks === 0) fighter.status.remove('rika-summoned');
    }
    if (fighter.storedCopy) {
      fighter.storedCopy.ticks -= 1;
      if (fighter.storedCopy.ticks <= 0) {
        this.events.push({ type: 'copy-expire', slot: fighter.slot,
          copiedName: fighter.storedCopy.name, x: fighter.x, y: fighter.y });
        fighter.storedCopy = null;
      }
    }
    // Sukuna passive: Reverse Cursed Technique regeneration.
    // Server-only, very slow, capped at max HP, stops on death.
    const regenPerSecond = (fighter.stats.passiveRegenHpPerSecond || 0) * (fighter.soulScarTicks > 0 ? 0.5 : 1)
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
    fighter.superArmor = fighter.hasSuperArmor;

    this.#expireStates(fighter);
    this.#faceOpponent(fighter, opponent);
    this.#handleActions(fighter, opponent);
    this.#integrate(fighter, false);
  }

  #expireStates(fighter) {
    const { state, stateTick } = fighter.fsm;
    if (state === 'attack' && fighter.attackId) {
      if (stateTick >= attackTotalTicks(attackFor(fighter.characterId, fighter.attackId, fighter.attackSpeedActive))) {
        fighter.attackId = null;
        fighter.fsm.transition(fighter.grounded ? 'idle' : 'jump');
      }
    } else if (state === 'skill' && fighter.skillDef) {
      const def = fighter.skillDef;
      // 虎杖L吸附升龙: 总时长随飞行距离浮动，升龙判定后
      // 命中/防住收招17f、落空收招28f（可被确反）。
      const homing = def.homingUppercut ? fighter.uppercutHoming : null;
      const total = homing && homing.phase === 'rise'
        ? homing.strikeTick + def.homingUppercut.strikeActive
          + (fighter.skillHits > 0
            ? def.homingUppercut.hitRecovery
            : def.homingUppercut.whiffRecovery)
        : def.startup + def.active + def.recovery;
      if (stateTick >= total) {
        fighter.skillId = null;
        fighter.skillDef = null;
        fighter.uppercutHoming = null;
        fighter.fsm.transition(fighter.grounded ? 'idle' : 'jump');
      }
    } else if (state === 'dash' && stateTick >= FIGHTER.dashTicks) {
      fighter.dashCooldown = fighter.huntActive
        ? Math.round(FIGHTER.dashCooldownTicks / 2) : FIGHTER.dashCooldownTicks;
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
    if (!opponent) return;
    // v2.30 turning: neutral facing is instant (1 tick, no turn
    // frames); during a normal's STARTUP only, holding toward a
    // crossed-up opponent micro-adjusts facing once — before the
    // hitbox is active, so whiff punishes/cross-ups after active
    // frames keep their meaning and判定 stays fair.
    if (fighter.fsm.state === 'attack' && fighter.attackId
      && !fighter.turnAdjusted) {
      const atk = attackFor(fighter.characterId, fighter.attackId,
        fighter.attackSpeedActive);
      const side = opponent.x > fighter.x ? 1 : opponent.x < fighter.x ? -1 : 0;
      const holding = fighter.input.left ? -1 : fighter.input.right ? 1 : 0;
      if (side && side !== fighter.facing && holding === side
        && fighter.fsm.stateTick < atk.startup) {
        fighter.facing = side;
        fighter.turnAdjusted = true;
        this.events.push({ type: 'turn-adjust', slot: fighter.slot,
          x: fighter.x, y: fighter.y, facing: side });
      }
      return;
    }
    if (!fighter.fsm.isNeutral) return;
    // v2.32 移动朝向: 向哪走就面向哪（后退转身跑，不再倒退走），
    // 空中移动同样。例外: 按防御（下）时面向敌人保证格挡成立；
    // 无方向输入站立时面向敌人；空中无输入保持当前朝向。
    // 攻击/技能期间朝向锁定（上方前摇微调一次除外，出手后不追踪）。
    const moveDir = fighter.input.left ? -1 : fighter.input.right ? 1 : 0;
    if (fighter.input.down && fighter.grounded) {
      if (opponent.x !== fighter.x) {
        fighter.facing = opponent.x > fighter.x ? 1 : -1;
      }
    } else if (moveDir) {
      fighter.facing = moveDir;
    } else if (fighter.grounded && opponent.x !== fighter.x) {
      fighter.facing = opponent.x > fighter.x ? 1 : -1;
    }
  }

  #handleActions(fighter, opponent) {
    const tick = this.tickCount;
    const { state } = fighter.fsm;
    // 替身术 (P): escape hitstun/launched/blockstun, 25 energy, 7s CD
    if (fighter.hasPress('substitution', tick)
      && ['hitstun', 'launched', 'blockstun'].includes(state)
      && fighter.guardBreakTicks <= 0) {
      fighter.consumePress('substitution', tick);
      if (this.#startSubstitution(fighter, opponent)) return;
    }
    // 空中受身: launched + direction + jump after 8f, free, 5s CD
    if (state === 'launched' && fighter.fsm.stateTick >= 8
      && fighter.airTechCooldown <= 0
      && (fighter.input.left || fighter.input.right)
      && fighter.consumePress('jump', tick)) {
      const dir = fighter.input.left ? -1 : 1;
      fighter.airTechCooldown = 300;
      fighter.vy = -9; fighter.vx = dir * 7; fighter.facing = dir;
      fighter.invulnTicks = Math.max(fighter.invulnTicks, 18); // 空中受身无敌 +50%
      fighter.fsm.transition('jump');
      if (opponent) opponent.combo.reset();
      this.events.push({ type: 'air-tech', slot: fighter.slot, x: fighter.x, y: fighter.y, dir });
      return;
    }
    // 弹反: attack within 8f of blocking; late = recovery penalty
    if (state === 'blockstun' && fighter.hasPress('attack', tick)) {
      fighter.consumePress('attack', tick);
      if (fighter.parryWindowTicks > 0) {
        if (this.#startParry(fighter)) return;
      } else if (!fighter.parryAttempted) {
        fighter.parryAttempted = true;
        fighter.stunTicks += 14;
        this.events.push({ type: 'parry-fail', slot: fighter.slot, x: fighter.x, y: fighter.y - 100 });
      }
      return;
    }
    // 格挡推开: guard/blockstun + dash
    if (['guard', 'blockstun'].includes(state)
      && fighter.hasPress('dash', tick) && fighter.guardPushCooldown <= 0) {
      fighter.consumePress('dash', tick);
      if (this.#startGuardPush(fighter, opponent)) return;
    }
    // 追击: direction toward launched foe + attack within 0.5s
    if (fighter.pursuitWindowTicks > 0 && fighter.hasPress('attack', tick)
      && ['attack', 'idle', 'run', 'jump', 'dash'].includes(state)) {
      const target = this.fighters[fighter.pursuitTargetSlot - 1];
      const toward = target && ((target.x > fighter.x && fighter.input.right)
        || (target.x < fighter.x && fighter.input.left));
      if (toward && target.hp > 0) {
        fighter.consumePress('attack', tick);
        if (this.#startPursuit(fighter, target)) return;
      }
    }

    // --- Skill state: execute at startup frame, allow big cancels on hit ---
    if (state === 'skill' && fighter.skillDef) {
      const def = fighter.skillDef;
      // 血刃二段: 血刃飞行中再按 I 立即引爆（后摇中也可）。
      if (fighter.characterId === 'yuji' && fighter.hasPress('skill2', tick)
        && this.projectiles.some((pr) => pr.ownerSlot === fighter.slot
          && pr.skillId === 'yuji-blood-edge' && pr.state === 'projectile')) {
        fighter.consumePress('skill2', tick);
        if (this.#startSkill(fighter, 'skill2')) return;
      }
      if (!fighter.skillExecuted && fighter.fsm.stateTick >= def.startup) {
        fighter.skillExecuted = true;
        this.#executeSkill(fighter, opponent);
      }
      if (!fighter.chargingArmor && fighter.hitConfirmed
        && fighter.fsm.stateTick >= def.startup) {
        if (fighter.consumePress('shunpo', tick)) { // 技能命中取消瞬步
          fighter.skillId = null; fighter.skillDef = null;
          fighter.fsm.transition(fighter.grounded ? 'idle' : 'jump');
          if (this.#startShunpo(fighter)) return;
        }
        const kinds = ['ultimate', 'domain', 'special',
          ...(fighter.skillKind === 'skill1' ? ['skill2']
            : fighter.skillKind === 'skill2' ? ['skill1'] : [])]; // U/I互接
        for (const kind of kinds) {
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
      const attack = attackFor(fighter.characterId, fighter.attackId, fighter.attackSpeedActive);
      const t = fighter.fsm.stateTick;
      const cancelOpen = fighter.hitConfirmed
        ? t >= attack.cancelFrom
        : t >= attack.whiffCancelFrom;
      const enderCancelOpen = fighter.hitConfirmed && t >= attack.startup + attack.active + 4;
      if (fighter.hitConfirmed) { // 普攻命中任意帧取消技能/瞬步
        for (const kind of SKILL_KINDS) {
          if (!fighter.hasPress(kind, tick)) continue;
          fighter.consumePress(kind, tick);
          if (this.#startSkill(fighter, kind)) return;
          break;
        }
        if (fighter.consumePress('shunpo', tick)) {
          fighter.attackId = null;
          fighter.fsm.transition(fighter.grounded ? 'idle' : 'jump');
          if (this.#startShunpo(fighter)) return;
        }
      }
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

    // --- 瞬步 (Shift): teleport, not usable in stun/guard-break ---
    if (fighter.consumePress('shunpo', tick)) {
      if (this.#startShunpo(fighter)) return;
    }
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
    // 双击防御键 on a platform: drop through it (single tap stays guard;
    // server only honors it grounded on a platform in a neutral state).
    if (fighter.consumePress('platformDrop', tick)
        && fighter.grounded && fighter.platformId) {
      this.#dropThroughPlatform(fighter);
      return;
    }
    if (fighter.consumePress('jump', tick)) {
      // 下+跳 on a platform: drop through it instead of jumping.
      if (fighter.grounded && fighter.platformId && fighter.input.down) {
        this.#dropThroughPlatform(fighter);
        return;
      }
      if (fighter.grounded && fighter.gravityState !== 'press') { this.#startJump(fighter); return; }
      if (!fighter.doubleJumpUsed) {
        fighter.doubleJumpUsed = true;
        fighter.vy = FIGHTER.jumpVelocity * 0.92
          * (['toji', 'maki'].includes(fighter.characterId) ? 1.12 : 1); // 天与咒缚跳跃
        const dir = fighter.input.left ? -1 : fighter.input.right ? 1 : 0;
        if (dir) fighter.vx = dir * FIGHTER.airSpeed;
        this.events.push({ type: 'double-jump', slot: fighter.slot, x: fighter.x, y: fighter.y });
        return;
      }
    }
    if (fighter.consumePress('attack', tick)) {
      if (fighter.grounded) {
        this.#startAttack(fighter, 'ground1');
      } else if (fighter.airAttacksUsed < 2) {
        this.#startAttack(fighter, fighter.input.down ? 'air2' : 'air1');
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

  #dropThroughPlatform(fighter) {
    fighter.dropTicks = 20;
    fighter.platformId = null;
    fighter.floorY = ARENA.groundY;
    fighter.y += 4;
    fighter.vy = 2;
    fighter.fsm.transition('jump');
    this.events.push({ type: 'platform-drop', slot: fighter.slot, x: fighter.x, y: fighter.y });
  }

  #canDash(fighter) {
    if (fighter.dashCooldown > 0) return false;
    if (!fighter.grounded && fighter.airDashUsed) return false;
    return true;
  }

  /** 瞬步: 260px teleport, 8 energy, 1.2s CD, 6f invuln, air once. */
  #startShunpo(fighter) {
    if (fighter.shunpoCooldown > 0) return false;
    if (!fighter.grounded && fighter.airShunpoUsed) return false;
    if (fighter.guardBreakTicks > 0) return false;
    if (!fighter.energy.canSpend(8)) return false;
    fighter.energy.spend(8);
    fighter.shunpoCooldown = fighter.huntActive ? 40 : 72; // 狩猎闪避
    if (!fighter.grounded) fighter.airShunpoUsed = true;
    const dir = fighter.input.left ? -1 : fighter.input.right ? 1 : fighter.facing;
    const fromX = fighter.x;
    fighter.x = Math.max(ARENA.minX, Math.min(ARENA.maxX, fighter.x + dir * 260));
    fighter.vx = 0;
    fighter.invulnTicks = Math.max(fighter.invulnTicks, 6);
    fighter.attackId = null;
    this.events.push({
      type: 'shunpo', slot: fighter.slot, fromX, x: fighter.x, y: fighter.y, dir,
      characterId: fighter.characterId,
    });
    this.#maybeArmCounter(fighter, 'shunpo');
    return true;
  }

  #startSubstitution(fighter, opponent) {
    if (fighter.substitutionCooldown > 0 || !opponent) return false;
    // 甚尔/真希无影闪身·无息残影: cheaper, shorter CD, longer invuln.
    // 惠脱兔 20蓝/6秒; 钉崎稻草替身通用价.
    const toji = ['toji', 'maki'].includes(fighter.characterId);
    const cost = toji ? 18 : fighter.characterId === 'megumi' ? 20 : 25;
    const invuln = toji ? 60 : fighter.characterId === 'megumi' ? 54 : 48;
    if (!fighter.energy.canSpend(cost)) {
      this.events.push({ type: 'skill-denied', slot: fighter.slot, kind: 'substitution', reason: 'energy' });
      return false;
    }
    fighter.energy.spend(cost);
    fighter.substitutionCooldown = toji ? 300 : fighter.characterId === 'megumi' ? 360 : 420;
    const fromX = fighter.x; const fromY = fighter.y;
    fighter.x = Math.max(ARENA.minX, Math.min(ARENA.maxX, opponent.x - opponent.facing * (toji ? 80 : 95)));
    fighter.y = opponent.y;
    fighter.floorY = opponent.floorY;
    fighter.platformId = opponent.platformId;
    fighter.vx = 0; fighter.vy = 0;
    fighter.facing = opponent.x > fighter.x ? 1 : -1;
    // 现身无敌 48f (~0.8s): 可移动拉开, 但主动攻击/技能提前结束
    // (见 #endSubstitutionInvuln), 防替身后无脑反打.
    fighter.invulnTicks = Math.max(fighter.invulnTicks, invuln);
    fighter.substitutionInvulnTicks = invuln;
    fighter.attackId = null; fighter.skillId = null; fighter.skillDef = null;
    fighter.stunTicks = 0; fighter.buffer = [];
    // 现身利落: 0.5s 移速爆发，立刻能拉开/绕背。
    fighter.substitutionSpeedTicks = toji ? 40 : 30;
    fighter.fsm.transition(fighter.grounded ? 'idle' : 'jump');
    opponent.combo.reset();
    this.events.push({ type: 'substitution', slot: fighter.slot, fromX, fromY,
      x: fighter.x, y: fighter.y, characterId: fighter.characterId, invulnTicks: invuln });
    this.#maybeArmCounter(fighter, 'substitution');
    if (fighter.characterId === 'megumi') {
      // 脱兔: a burst of rabbits floods the vacated spot, covering sight.
      for (let i = 0; i < 10; i += 1) {
        const rx = fromX + (i - 4.5) * 34;
        this.#spawnSummon(fighter, 'rabbits', rx, 1, 110, null,
          { y: opponent.y, attackCd: 9999 });
      }
      this.events.push({ type: 'rabbit-swarm', slot: fighter.slot, x: fromX, y: fromY });
    }
    if (fighter.characterId === 'yuki') {
      // 凰轮护身: Garuda bursts out, knocking everyone around away.
      this.events.push({ type: 'garuda-guard', slot: fighter.slot,
        x: fighter.x, y: fighter.y });
      for (const foe of this.enemiesOf(fighter)) {
        if (foe.hp <= 0 || Math.abs(foe.x - fighter.x) > 270
          || Math.abs(foe.y - fighter.y) > 200) continue;
        const blockedG = CombatSystem.isBlocking(foe, fighter);
        this.#applyDamage(fighter, foe, { id: 'yuki-garuda-guard',
          damage: 90, hitstun: 30, blockstun: 15, knockback: 13, launch: -8 },
          blockedG, { source: 'melee-skill',
            dir: foe.x >= fighter.x ? 1 : -1, x: foe.x, y: foe.y - 90 });
      }
    }
    if (fighter.characterId === 'higuruma') {
      // 上诉闪身: appeal papers burst at the vacated spot.
      this.events.push({ type: 'appeal-flash', slot: fighter.slot,
        x: fromX, y: fromY });
    }
    if (fighter.characterId === 'nobara') {
      // 稻草替身: a straw doll stays behind and bursts after 1.5s.
      this.#spawnSummon(fighter, 'straw-doll', fromX, 1, 90, null,
        { y: fromY, attackCd: 9999 });
      this.events.push({ type: 'straw-doll-leave', slot: fighter.slot, x: fromX, y: fromY });
    }
    return true;
  }
  /** 真希修罗之境: a successful dodge arms the counter strike. */
  #maybeArmCounter(fighter, how) {
    if (fighter.characterId !== 'maki' || fighter.makiFormTicks <= 0) return;
    const foe = this.nearestEnemy(fighter);
    const threatened = foe && foe.hp > 0
      && (['attack', 'skill'].includes(foe.fsm.state)
        && Math.abs(foe.x - fighter.x) < 460
        || this.projectiles.some((pr) => pr.ownerSlot !== fighter.slot
          && Math.abs(pr.x - fighter.x) < 300));
    if (!threatened && how !== 'evaded-hit') return;
    fighter.makiCounterTicks = 180;
    fighter.status.add('maki-counter', { durationTicks: 180 });
    this.events.push({ type: 'maki-counter-arm', slot: fighter.slot,
      x: fighter.x, y: fighter.y - 120, how });
  }

  #startParry(fighter) {
    const attacker = this.fighters[fighter.parryAttackerSlot - 1];
    fighter.parryWindowTicks = 0;
    fighter.posture = Math.max(0, fighter.posture - 25);
    fighter.invulnTicks = Math.max(fighter.invulnTicks, 6);
    fighter.fsm.transition(fighter.grounded ? 'idle' : 'jump');
    if (attacker && attacker.hp > 0) {
      const dir = Math.sign(attacker.x - fighter.x) || fighter.facing;
      attacker.vx = dir * 9;
      attacker.attackId = null; attacker.skillId = null; attacker.skillDef = null;
      attacker.stunTicks = 18;
      attacker.fsm.transition(attacker.grounded ? 'hitstun' : 'launched');
      if (!attacker.grounded) attacker.vy = -3;
    }
    this.events.push({ type: 'parry', slot: fighter.slot,
      attackerSlot: fighter.parryAttackerSlot, x: fighter.x, y: fighter.y - 100 });
    return true;
  }
  #startGuardPush(fighter, opponent) {
    if (!opponent || !fighter.energy.canSpend(10)) return false;
    if (Math.abs(opponent.x - fighter.x) > 240) return false;
    fighter.energy.spend(10);
    fighter.guardPushCooldown = 90;
    fighter.posture = Math.min(100, fighter.posture + 15);
    const dir = Math.sign(opponent.x - fighter.x) || fighter.facing;
    opponent.x = Math.max(ARENA.minX, Math.min(ARENA.maxX, opponent.x + dir * 46));
    opponent.vx = dir * 10;
    if (['attack', 'skill'].includes(opponent.fsm.state)) {
      opponent.attackId = null; opponent.skillId = null; opponent.skillDef = null;
      opponent.stunTicks = 12;
      opponent.fsm.transition(opponent.grounded ? 'hitstun' : 'launched');
    }
    fighter.vx = -dir * 3;
    this.events.push({ type: 'guard-push', slot: fighter.slot, x: fighter.x, y: fighter.y - 90, dir });
    return true;
  }
  #startPursuit(fighter, target) {
    if (!fighter.energy.canSpend(10)) return false;
    fighter.energy.spend(10);
    fighter.pursuitWindowTicks = 0;
    const fromX = fighter.x; const fromY = fighter.y;
    const side = Math.sign(target.x - fighter.x) || fighter.facing;
    fighter.x = Math.max(ARENA.minX, Math.min(ARENA.maxX, target.x - side * 85));
    fighter.y = Math.min(target.y, ARENA.groundY);
    fighter.floorY = target.floorY;
    fighter.platformId = null;
    fighter.facing = side;
    fighter.vx = side * 3;
    fighter.vy = fighter.grounded ? 0 : -2;
    fighter.invulnTicks = Math.max(fighter.invulnTicks, 6);
    fighter.airAttacksUsed = Math.min(fighter.airAttacksUsed, 1);
    this.events.push({ type: 'pursuit', slot: fighter.slot, fromX, fromY,
      x: fighter.x, y: fighter.y, targetSlot: target.slot });
    this.#startAttack(fighter, fighter.grounded ? 'ground1' : 'air1');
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
    fighter.vy = FIGHTER.jumpVelocity
      * (['toji', 'maki'].includes(fighter.characterId) ? 1.12 : 1); // 天与咒缚跳跃
    const dir = fighter.input.left ? -1 : fighter.input.right ? 1 : 0;
    fighter.vx = dir * FIGHTER.airSpeed;
    fighter.fsm.transition('jump');
    this.events.push({ type: 'jump', slot: fighter.slot, x: fighter.x, y: fighter.y });
  }

  /** Attacking ends substitution invulnerability early. */
  #endSubstitutionInvuln(fighter) {
    if (fighter.substitutionInvulnTicks > 0) {
      fighter.invulnTicks = Math.max(0,
        fighter.invulnTicks - fighter.substitutionInvulnTicks);
      fighter.substitutionInvulnTicks = 0;
    }
  }

  #startAttack(fighter, attackId) {
    this.#endSubstitutionInvuln(fighter);
    const attack = attackFor(fighter.characterId, attackId, fighter.attackSpeedActive);
    fighter.attackId = attackId;
    fighter.turnAdjusted = false;
    fighter.hasHit = false;
    fighter.hitConfirmed = false;
    fighter.propHitDone = false;
    if (attack.air) fighter.airAttacksUsed += 1;
    if (attackId === 'air2') { fighter.vy = Math.max(fighter.vy, 6); fighter.vx = fighter.facing * 4.5; }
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
    const walk = FIGHTER.walkSpeed * fighter.stats.walkScale * speedScale
      * (fighter.substitutionSpeedTicks > 0 ? 1.4 : 1)
      * fighter.status.modifier('speed')
      * (fighter.gravityState === 'press' ? 0.45 : 1)
      * (fighter.mahitoFormTicks > 0 ? 1.25 : 1)
      * (this.#inEnemyLava(fighter) ? 0.6 : 1);

    if (!passive) {
      if (state === 'run') {
        const target = (fighter.input.left ? -1 : 1) * walk;
        // Turn blend: reversing direction eases over ~2 ticks
        // instead of snapping vx (no顿挫, still full speed fast).
        fighter.vx += Math.sign(target - fighter.vx)
          * Math.min(Math.abs(target - fighter.vx), walk * 0.62);
      } else if (state === 'idle' || state === 'guard') {
        fighter.vx = 0;
      } else if (state === 'jump') {
        const dir = fighter.input.left ? -1 : fighter.input.right ? 1 : 0;
        const target = dir * FIGHTER.airSpeed
          * (['toji', 'maki'].includes(fighter.characterId) ? 1.1 : 1);
        fighter.vx += Math.sign(target - fighter.vx)
          * Math.min(Math.abs(target - fighter.vx), 1.6); // v2.31 air turn (was 1.25; test relied on platform landing)
      } else if (state === 'dash') {
        fighter.vx = fighter.dashDir * FIGHTER.dashSpeed;
        if (!fighter.grounded) fighter.vy = Math.min(fighter.vy, 0.6);
      } else if (state === 'attack') {
        const attack = attackFor(fighter.characterId, fighter.attackId, fighter.attackSpeedActive);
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
        } else if (def.homingUppercut && fighter.uppercutHoming) {
          this.#steerUppercut(fighter, def);
        } else if (def.id === 'maki-sky-step' && !fighter.grounded) {
          fighter.vx = fighter.facing * 12;
          fighter.vy = Math.min(fighter.vy + 0.4, 11); // 踏行俯冲
        } else if (def.id === 'kashimo-thunder-dash'
          && fighter.fsm.stateTick >= def.startup
          && fighter.fsm.stateTick < def.startup + def.active) {
          // 电荷释放: lightning dash-through, ground or air.
          fighter.vx = fighter.facing * 13.5;
          if (!fighter.grounded) fighter.vy = Math.min(fighter.vy, 0.4);
        } else if (def.id === 'sukuna-spiderweb' && !fighter.grounded) {
          fighter.vx = fighter.facing * 7.5;
          fighter.vy = Math.max(fighter.vy, 15); // 俯冲斩网
        } else if (fighter.grounded) {
          // 升龙踏步突进只在前摇推进，起跳后不再滑行。
          const stepWindow = def.id === 'yuji-soul-punch'
            ? def.startup : def.startup + def.active;
          fighter.vx = def.stepIn && fighter.fsm.stateTick < stepWindow
            ? fighter.facing * def.stepIn
            : fighter.vx * 0.72;
        } else {
          fighter.vx *= 0.96;
        }
      } else if (state === 'hitstun' || state === 'blockstun') {
        if (fighter.grounded) fighter.vx *= 0.82;
      }
    }

    const uppercutFlying = state === 'skill' && fighter.skillDef?.homingUppercut
      && fighter.uppercutHoming
      && ['charge', 'fly'].includes(fighter.uppercutHoming.phase);
    if (fighter.gravityState === 'float' && !fighter.grounded && !fighter.chargingArmor
      && !uppercutFlying) {
      fighter.vy = Math.min(fighter.vy, -1.6); // 浮空上飘失控
    }
    // Gravity (air attacks float a little, anime-style). An armored
    // charge hangs perfectly still even if started mid-air.
    if (!fighter.chargingArmor && !uppercutFlying
      && (!fighter.grounded || fighter.vy < 0)) {
      const floaty = (state === 'attack' || state === 'skill') && !fighter.grounded;
      fighter.vy = Math.min(
        fighter.vy + FIGHTER.gravity * (floaty ? 0.65 : 1),
        FIGHTER.maxFallSpeed,
      );
    }

    if (state === 'ko' && fighter.grounded) fighter.vx *= 0.8; // body settles
    if (fighter.dropTicks > 0) fighter.dropTicks -= 1;
    const prevY = fighter.y;
    const wasStanding = fighter.grounded && fighter.platformId;
    fighter.x += fighter.vx;
    fighter.y += fighter.vy;
    if (uppercutFlying && fighter.uppercutHoming.phase === 'fly'
      && fighter.y > ARENA.groundY - 2) {
      fighter.y = ARENA.groundY - 2; // 贴地飞扑不触发落地取消
      fighter.vy = Math.min(fighter.vy, 0);
    }
    fighter.x = Math.max(ARENA.minX, Math.min(ARENA.maxX, fighter.x));

    // Walked / pushed off a platform edge (or it broke): start falling.
    if (wasStanding && fighter.vy >= 0) {
      const pl = this.platforms.find((q) => q.id === fighter.platformId);
      if (!pl || !pl.alive || fighter.x < pl.x1 - 8 || fighter.x > pl.x2 + 8) {
        fighter.platformId = null;
        fighter.floorY = ARENA.groundY;
        if (['idle', 'run', 'guard'].includes(fighter.fsm.state)) {
          fighter.fsm.transition('jump');
        }
      }
    }
    // Landing: one-way platforms first (falling onto the top surface),
    // then the arena floor. Rising through a platform never collides.
    if (fighter.vy > 0 && fighter.dropTicks <= 0 && !uppercutFlying) {
      const surf = this.platforms
        .filter((pl) => pl.alive && fighter.x >= pl.x1 - 8 && fighter.x <= pl.x2 + 8
          && prevY <= pl.y + 1 && fighter.y >= pl.y)
        .sort((a, b) => a.y - b.y)[0];
      if (surf) {
        fighter.y = surf.y;
        fighter.floorY = surf.y;
        fighter.platformId = surf.id;
        this.#onLand(fighter);
        fighter.vy = 0;
        return;
      }
    }
    if (fighter.y >= ARENA.groundY) {
      const wasAirborne = fighter.vy > 0;
      fighter.y = ARENA.groundY;
      fighter.floorY = ARENA.groundY;
      fighter.platformId = null;
      if (wasAirborne) this.#onLand(fighter);
      fighter.vy = 0;
    }
  }

  #onLand(fighter) {
    fighter.airDashUsed = false;
    fighter.airAttacksUsed = 0;
    fighter.airShunpoUsed = false;
    fighter.doubleJumpUsed = false;
    const { state } = fighter.fsm;
    if (state === 'launched') {
      if (!fighter.bounced && fighter.vy > 13) {
        fighter.bounced = true;
        fighter.vy = -6.5;
        fighter.y = fighter.floorY - 1;
        this.events.push({ type: 'bounce', slot: fighter.slot, x: fighter.x, y: fighter.y });
        return;
      }
      // 落地受身: holding a direction on landing = tech roll with
      // brief invuln instead of lying down (anti okizeme loop).
      const techDir = fighter.input.left ? -1 : fighter.input.right ? 1 : 0;
      if (techDir && fighter.hp > 0) {
        fighter.dashDir = techDir;
        fighter.facing = techDir;
        fighter.invulnTicks = Math.max(fighter.invulnTicks, 21); // 落地受身无敌 +50%
        fighter.fsm.transition('dash');
        this.events.push({ type: 'tech-roll', slot: fighter.slot, x: fighter.x, y: fighter.y, dir: techDir });
        return;
      }
      fighter.vx = 0;
      fighter.fsm.transition('down');
      this.events.push({ type: 'knockdown', slot: fighter.slot, x: fighter.x, y: fighter.y });
    } else if (state === 'jump' || state === 'dash') {
      fighter.fsm.transition('idle');
    } else if (state === 'attack' && fighter.attackId && attackFor(fighter.characterId, fighter.attackId, fighter.attackSpeedActive).air) {
      fighter.attackId = null;
      fighter.fsm.transition('idle');
    } else if (state === 'skill' && fighter.skillDef?.homingUppercut
      && fighter.uppercutHoming?.phase === 'rise') {
      // 升龙落空落地不取消收招：后摇打满，可被确反。
      fighter.vx *= 0.5;
    } else if (state === 'skill') {
      // 蜘蛛之网空中下坠斩落地: 斩网冲击波 + 残留斩网。
      if (fighter.skillDef?.id === 'sukuna-spiderweb') {
        this.#spiderwebLanding(fighter);
      }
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
      || f.y < f.floorY - 34;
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
        fighter.dashInvuln = t >= from
          && t <= (fighter.huntActive ? to + 4 : to); // 狩猎冲刺无敌延长
      } else {
        fighter.dashInvuln = false;
      }
    }
    // 真希修罗之境: an attack that would have connected but passes
    // through her i-frames counts as a successful dodge -> counter.
    for (const maki of this.fighters) {
      if (maki.characterId !== 'maki' || maki.makiFormTicks <= 0 || maki.hp <= 0) continue;
      if (!(maki.invulnTicks > 0 || maki.dashInvuln || maki.skillInvuln
        || maki.substitutionInvulnTicks > 0)) continue;
      for (const foe of this.enemiesOf(maki)) {
        if (!['attack', 'skill'].includes(foe.fsm.state)) continue;
        const key = `${foe.slot}:${foe.attackId || foe.skillId}:${this.tickCount - foe.fsm.stateTick}`;
        if (maki.counterSwingKey === key) continue;
        if (Math.abs(foe.x - maki.x) < 230 && Math.abs(foe.y - maki.y) < 170) {
          maki.counterSwingKey = key;
          this.#maybeArmCounter(maki, 'evaded-hit');
        }
      }
    }
    const hits = CombatSystem.detectHits(this.fighters)
      .filter((hit) => !hit.defender.dashInvuln && !hit.defender.skillInvuln);
    for (const hit of hits) this.#applyHit(hit);
    // Normals can beat down summons.
    for (const attacker of this.fighters) {
      if (attacker.fsm.state !== 'attack' || !attacker.attackId) continue;
      const atk = attackFor(attacker.characterId, attacker.attackId, attacker.attackSpeedActive);
      const t = attacker.fsm.stateTick;
      const reach = attacker.characterId === 'mahito' && attacker.mahitoFormTicks > 0 ? 150 : 105;
      if (t < atk.startup || t > atk.startup + atk.active) continue;
      const sm = this.summons.find((m) => (m.hostileAll || (m.ownerSlot !== attacker.slot
        && this.fighters[m.ownerSlot - 1]?.teamKey !== attacker.teamKey))
        && Math.abs(m.x - (attacker.x + attacker.facing * 60)) < reach
        && Math.abs(m.y - attacker.y) < 150);
      if (sm && attacker.summonHitTick !== this.tickCount) {
        attacker.summonHitTick = this.tickCount;
        this.#damageSummon(attacker, sm, atk.damage);
      }
    }
    // Normals beat on interactives (barrels/signs/car), once per swing.
    for (const attacker of this.fighters) {
      if (attacker.fsm.state !== 'attack' || !attacker.attackId || attacker.propHitDone) continue;
      const atk = attackFor(attacker.characterId, attacker.attackId, attacker.attackSpeedActive);
      const t = attacker.fsm.stateTick;
      if (t < atk.startup || t > atk.startup + atk.active) continue;
      const hx = attacker.x + attacker.facing * atk.hitbox.x;
      const hy = attacker.y + atk.hitbox.y;
      if (this.#hitPropsAt(attacker, hx, hy, atk.hitbox.w / 2, atk.damage, 'normal')) {
        attacker.propHitDone = true;
        attacker.hitConfirmed = true;
      }
    }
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
    // 消韧分级 (hitstun tiers): small skills stun about like a
    // normal (short, escapable), L specials mid, ultimates/domains
    // keep their long control. Bind/root skills are exempt.
    //   平A: 25-36f (unchanged) | 小技能U/I: <=26f, 防<=13f
    //   L大技能: <=34f, 防<=16f | 奥义H: >=40f, 防>=20f | 领域: 不变
    const BIND_EXEMPT = ['nanami-tie-bind', 'yuki-garuda-bind',
      'toji-chain', 'higuruma-adjourn'];
    if (source !== 'normal' && source !== 'domain'
      && !BIND_EXEMPT.includes(attack.id)
      && attack.hitstun !== undefined) {
      const isUlt = source === 'ultimate' || attack.kind === 'ultimate';
      const isSpecial = attack.kind === 'special'
        || (attack.cost || 0) >= 30;
      attack = { ...attack };
      if (isUlt) {
        attack.hitstun = Math.max(40, attack.hitstun);
        attack.blockstun = Math.max(20, attack.blockstun || 0);
      } else if (isSpecial) {
        attack.hitstun = Math.min(34, attack.hitstun);
        attack.blockstun = Math.min(16, attack.blockstun || 16);
        attack.knockback = Math.sign(attack.knockback || 0)
          * Math.min(9.5, Math.abs(attack.knockback || 0));
      } else {
        attack.hitstun = Math.min(26, attack.hitstun);
        attack.blockstun = Math.min(13, attack.blockstun || 13);
        attack.knockback = Math.sign(attack.knockback || 0)
          * Math.min(7.5, Math.abs(attack.knockback || 0));
        if ((attack.launch || 0) < -9) attack.launch = -9;
      }
    }
    const dir = opts.dir !== undefined ? opts.dir : attacker.facing;
    const impactX = opts.x !== undefined ? opts.x : defender.x - dir * 24;
    const impactY = opts.y !== undefined ? opts.y : defender.y - 92;
    // 天与咒缚: domain-sourced damage (必中 tick / 领域攻击实体) cannot
    // detect Toji — no damage, no stun, no combo, no posture.
    if (source === 'domain' && defender.domainImmune) {
      this.events.push({
        type: 'domain-immune', attackerSlot: attacker.slot,
        defenderSlot: defender.slot, x: impactX, y: impactY,
      });
      return { blocked: false, immune: true, damage: 0 };
    }
    attacker.hitConfirmed = true;

    // 天逆鉾: contact forcibly cancels technique shields — Gojo's
    // Infinity barrier (L) plus defense-up / super-armor status.
    // Blocked contact still breaks the shield (chip still applies).
    if (attack.id === 'toji-inverted-spear') {
      const cleared = [];
      if (defender.infinityTicks > 0) {
        defender.infinityTicks = 0;
        defender.status.remove('infinity');
        cleared.push('infinity');
      }
      for (const shieldId of ['defense-up', 'super-armor']) {
        if (defender.status.has(shieldId)) {
          defender.status.remove(shieldId);
          cleared.push(shieldId);
        }
      }
      if (defender.armorTicks > 0) {
        // 天逆鉾 forcibly cancels timed super armor (Yuji H) — the
        // spear hit itself then interrupts as a normal clean hit.
        defender.armorTicks = 0;
        if (!cleared.includes('super-armor')) cleared.push('super-armor');
      }
      if (cleared.length) {
        this.events.push({
          type: 'toji-shield-break', attackerSlot: attacker.slot,
          defenderSlot: defender.slot, cleared, x: impactX, y: impactY,
        });
      }
    }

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

    // Unblockable (Yuta H): guard does nothing — full damage + break.
    if (blocked && attack.unblockable) {
      blocked = false;
      opts.unblockableBreak = true;
    }
    if (blocked) {
      // 防御削血: chip = 12% (ultimate/domain 18%), CAN kill.
      // 释魂刀 trueDamage portion ignores guard entirely.
      const chipRatio = (source === 'ultimate' || source === 'domain') ? 0.18 : 0.12;
      const truePart = attack.trueDamage || 0;
      const chip = Math.max(1, Math.round(
        Math.max(0, (attack.damage || 0) - truePart) * chipRatio) + truePart);
      defender.hp = Math.max(0, defender.hp - chip);
      attacker.record.damageDealt += chip;
      defender.record.damageTaken += chip;
      const armoredBlock = defender.hasSuperArmor && defender.hp > 0;
      if (!armoredBlock) {
        defender.stunTicks = attack.blockstun;
        defender.vx = dir * attack.knockback * 0.75;
        defender.fsm.transition('blockstun');
        defender.parryWindowTicks = 8;
        defender.parryAttackerSlot = attacker.slot;
        defender.parryAttempted = false;
      }
      if (source === 'normal' || source === 'melee-skill') attacker.vx = -dir * 1.6;
      defender.energy.gainOnBlock();
      attacker.energy.gainOnDeal(chip);
      this.events.push({
        type: 'block', attackerSlot: attacker.slot, defenderSlot: defender.slot,
        x: impactX, y: impactY, damage: chip, skillId: attack.id,
        posture: Math.round(defender.posture), armored: armoredBlock,
      });
      // Blocking builds posture fast; full posture = guard break.
      // 日车法槌架势伤害高: his hits smash posture far harder.
      this.#addPosture(attacker, defender,
        Math.min(45, 4 + (attack.damage || 0) * 0.085)
          + (attacker.characterId === 'higuruma' ? 10 : 0),
        impactX, impactY);
      // 星怒重拳强制破防 / 极限输出普攻破防.
      if (defender.hp > 0 && (attack.guardBreak
        || (attacker.characterId === 'yuki' && attacker.yukiFormTicks > 0
          && source === 'normal'))) {
        this.#guardBreak(attacker, defender, impactX, impactY, 'star-rage');
      }
      if (attack.kind === 'ultimate') {
        this.#scheduleUltimateStages(attacker, defender, attack, true);
      }
      // 释魂刀灵魂创伤: soul is cut even through guard.
      if (attack.id === 'toji-soul-split' && defender.hp > 0) {
        defender.soulWoundTicks = 240;
        defender.soulWoundFrom = attacker.slot;
        defender.status.add('soul-wound', { durationTicks: 240 });
        this.events.push({ type: 'soul-wound-apply', slot: defender.slot,
          attackerSlot: attacker.slot, x: impactX, y: impactY });
      }
      // 七海U/钉崎命中积标记: blocked contact still plants them.
      if (attack.id === 'nanami-blunt-sweep' && defender.hp > 0) {
        defender.overtimeMarks = Math.min(5, defender.overtimeMarks + 1);
        defender.status.setStacks('overtime-mark', defender.overtimeMarks, 900);
        defender.status.add('ratio-line', { durationTicks: 240 });
      }
      if (attacker.characterId === 'nobara' && defender.hp > 0
        && ['normal', 'melee-skill', 'projectile'].includes(source)
        && !String(attack.id || '').startsWith('nobara-hairpin')
        && !String(attack.id || '').startsWith('nobara-resonance')
        && !String(attack.id || '').startsWith('nobara-ult')) {
        const cap = attacker.nobaraFormTicks > 0 ? 8 : 5;
        defender.nailMarks = Math.min(cap, defender.nailMarks + 1);
        defender.nailMarkOwner = attacker.slot;
        defender.status.setStacks('nail-mark', defender.nailMarks, 1200);
      }
      if (attack.id === 'maki-soul-annihilation' && defender.hp > 0) {
        defender.soulScarTicks = 480; defender.soulScarFrom = attacker.slot;
        defender.status.add('soul-scar', { durationTicks: 480 });
        this.events.push({ type: 'soul-scar-apply', slot: defender.slot,
          attackerSlot: attacker.slot, x: impactX, y: impactY });
      }
      // 日车U/I被格挡也积1条罪状 (证据照样提交上去了).
      if (defender.hp > 0
        && ['higuruma-gavel', 'higuruma-evidence'].includes(attack.id)) {
        this.#addCrimeCharges(defender, attacker.slot, 1,
          impactX, impactY, attack.id === 'higuruma-gavel' ? 'gavel' : 'evidence');
      }
      // Blocked normals still count toward the Black Flash cycle, so
      // the 3rd blocked hit opens the window to break guard.
      if (source === 'normal' && defender.hp > 0 && this.phase === 'fight'
        && defender.guardBreakTicks <= 0) {
        const bfEvent = BlackFlashSystem.registerNormalHit(
          attacker, defender, this.tickCount, impactX, impactY);
        if (bfEvent) this.events.push(bfEvent);
      }
      if (defender.hp <= 0) {
        defender.vx = dir * 7; defender.vy = -8;
        defender.y = Math.min(defender.y, ARENA.groundY - 2);
        this.#onFighterDown(attacker, defender);
      }
      return { blocked: true, damage: chip };
    }

    const awakeningScale = attacker.awakeningActive && attacker.awakeningDef
      ? (attacker.awakeningDef.damageScale || 1) : 1;
    const truePart = attack.trueDamage || 0;
    const comboScale = attack.noComboScale ? 1 : attacker.combo.scalingForNextHit();
    let scaled = Math.round(
      Math.max(0, attack.damage - truePart) * attacker.stats.damageScale
      * awakeningScale * comboScale
      * attacker.status.modifier('attack')
      * defender.status.modifier('defense'),
    ) + Math.round(truePart * attacker.stats.damageScale * awakeningScale
      * comboScale
      * attacker.status.modifier('attack')); // true part ignores defense
    // 七海十划咒法: deterministic ratio crit. Eligible unblocked hits
    // build charge; 3rd normal of the BF cycle always crits; marks
    // are consumed on crit. Ultimates/domains never roll crits.
    let ratioCrit = null;
    if (attacker.characterId === 'nanami' && defender.hp > 0
      && ['normal', 'melee-skill', 'projectile'].includes(source)
      && attack.kind !== 'ultimate') {
      const guaranteed = source === 'normal' && attacker.blackFlash.hits === 2;
      const gain = 22 + defender.overtimeMarks * 6
        + (attacker.nanamiFormTicks > 0 ? 35 : 0);
      attacker.ratioCharge += gain;
      defender.status.add('ratio-line', { durationTicks: 240 });
      if (guaranteed || attacker.ratioCharge >= 100) {
        const marks = defender.overtimeMarks;
        const bonus = Math.round(scaled * 0.45) + marks * 12;
        scaled += bonus;
        attacker.ratioCharge = guaranteed ? 0 : attacker.ratioCharge - 100;
        defender.overtimeMarks = 0;
        defender.status.remove('overtime-mark');
        ratioCrit = { bonus, marks, guaranteed };
        if (guaranteed) {
          attacker.pendingRatioBonus = bonus;
          attacker.pendingRatioSlot = defender.slot;
        }
        this.events.push({ type: 'ratio-crit', slot: attacker.slot,
          defenderSlot: defender.slot, bonus, marks, guaranteed,
          x: impactX, y: impactY });
      }
    }
    // 真希反击: armed counter is consumed by the next clean hit.
    let counterHit = false;
    if (attacker.characterId === 'maki' && attacker.makiCounterTicks > 0
      && ['normal', 'melee-skill', 'projectile'].includes(source)) {
      counterHit = true;
      attacker.makiCounterTicks = 0;
      attacker.status.remove('maki-counter');
      this.events.push({ type: 'maki-counter-hit', slot: attacker.slot,
        defenderSlot: defender.slot, x: impactX, y: impactY });
    }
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
    // Super armor (Yuta H charge / Yuji H 1s window): damage lands,
    // but the skill is not interrupted — no hitstun, launch,
    // knockback or skill cancel. Lethal damage (hp 0) downs normally.
    const armored = defender.hasSuperArmor && defender.hp > 0;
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
      // Rooted charge hangs still; timed armor (Yuji H) keeps its
      // own vertical motion — no knockback, but gravity still applies.
      if (defender.chargingArmor) defender.vy = 0;
    } else if (shouldLaunch) {
      defender.vy = attack.launch !== 0 ? attack.launch : -4.6;
      // 连段保护: 7 段起击飞高度衰减，长连段更快落地脱身。
      if (combo.count >= 7) {
        defender.vy *= Math.max(0.55, 1 - (combo.count - 6) * 0.06);
      }
      defender.vx = dir * attack.knockback;
      defender.bounced = false;
      defender.y = Math.min(defender.y, ARENA.groundY - 2);
      defender.fsm.transition('launched');
    } else {
      // 连段保护硬直衰减: 5 段起每段 -4%，9 段起额外每段 -5%，
      // 下限 35%（旧: 下限 55%）——长连段后段硬直明显缩短可脱身。
      const decay = combo.count >= 5
        ? Math.max(0.35, 1 - combo.count * 0.04
          - Math.max(0, combo.count - 8) * 0.05)
        : 1;
      defender.stunTicks = Math.round(attack.hitstun * decay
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
      if (attacker.characterId === 'kashimo'
        && attack.id === 'kashimo-electric-discharge' && stacks > 0) {
        // 雷电贯穿: burn up to 3 charge, +28 each, chain arcs.
        const used = Math.min(3, stacks);
        const bonus = used * 28;
        defender.hp = Math.max(0, defender.hp - bonus);
        attacker.record.damageDealt += bonus;
        defender.record.damageTaken += bonus;
        attacker.status.remove(stackId);
        for (let i = used; i < stacks; i += 1) {
          attacker.status.add(stackId, { durationTicks: 600 });
        }
        this.events.push({
          type: 'kashimo-chain', slot: attacker.slot,
          defenderSlot: defender.slot, used, bonus,
          x: impactX, y: impactY,
        });
      } else if (consumes && stacks > 0) {
        const bonus = stacks * (attacker.characterId === 'kashimo' ? 30 : 24);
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
        if (attack.id === 'kashimo-lightning-staff') {
          // 电荷标记: the staff hit brands the target, +2 charge.
          attacker.status.add(stackId, { durationTicks: 600 });
          this.events.push({
            type: 'kashimo-charge-mark', slot: attacker.slot,
            defenderSlot: defender.slot,
            stacks: attacker.status.get(stackId)?.stackCount || 0,
            x: impactX, y: impactY,
          });
        }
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
      && !String(attack.id || '').startsWith('sukuna-cleave-slash')
      && attack.id !== 'sukuna-cleave-detonate'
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
    // 真人灵魂刻印: any Mahito hit marks (form/domain double).
    if (attacker.characterId === 'mahito' && defender.hp > 0
      && ['normal', 'skill', 'melee-skill', 'domain', 'projectile'].includes(source)) {
      const gain = attack.id === 'mahito-soul-hand' ? 2
        : (attacker.mahitoFormTicks > 0 || source === 'domain') ? 2 : 1;
      defender.soulMarks = Math.min(5, defender.soulMarks + gain);
      if (attack.id === 'mahito-soul-hand') {
        defender.x += Math.sign(attacker.x - defender.x) * Math.min(120, Math.abs(attacker.x - defender.x) * 0.55);
        this.events.push({ type: 'soul-grab', slot: attacker.slot, x: defender.x, y: defender.y - 90, marks: defender.soulMarks });
      }
    }
    // 真人平A灵魂侵蚀: unblocked normal hits only (blocked = no DoT).
    if (source === 'normal' && attacker.characterId === 'mahito'
      && defender.hp > 0 && this.phase === 'fight') {
      defender.soulErosionTicks = 180; // 3s, refresh, never stacks
      defender.soulErosionFrom = attacker.slot;
      defender.status.add('soul-erosion', { durationTicks: 180 });
    }
    if (source === 'normal' && defender.hp > 0 && this.phase === 'fight') {
      const bfEvent = BlackFlashSystem.registerNormalHit(
        attacker, defender, this.tickCount, impactX, impactY);
      if (bfEvent) this.events.push(bfEvent);
    }
    if (defender.hp > 0 && attacker !== defender
      && (defender.fsm.state === 'launched' || attack.knockback >= 7)) {
      // 升龙命中给强化追击窗 0.83s，其余 0.5s。
      attacker.pursuitWindowTicks = attack.id === 'yuji-soul-punch' ? 50 : 30;
      attacker.pursuitTargetSlot = defender.slot;
    }
    // 释魂刀灵魂创伤 (also on blocked contact, applied below via flag).
    if (attack.id === 'toji-soul-split' && defender.hp > 0) {
      defender.soulWoundTicks = 240; // 4s, refresh-not-stack
      defender.soulWoundFrom = attacker.slot;
      defender.status.add('soul-wound', { durationTicks: 240 });
      this.events.push({ type: 'soul-wound-apply', slot: defender.slot,
        attackerSlot: attacker.slot, x: impactX, y: impactY });
    }
    // 宿傩解/捌流血 (unblocked only; Yuta copy shares skill ids).
    if (['sukuna-dismantle', 'sukuna-cleave'].includes(attack.id)
      && defender.hp > 0) {
      defender.bleedTicks = 180; // 3s, refresh-not-stack
      defender.bleedFrom = attacker.slot;
      defender.status.add('bleed', { durationTicks: 180 });
      this.events.push({ type: 'bleed-apply', slot: defender.slot,
        attackerSlot: attacker.slot, x: impactX, y: impactY });
    }
    // 万里锁: unblocked hit chains the defender to Toji's front.
    if (attack.id === 'toji-chain' && defender.hp > 0 && attacker !== defender) {
      const fromX = defender.x;
      defender.x = Math.max(ARENA.minX, Math.min(ARENA.maxX,
        attacker.x + attacker.facing * 92));
      defender.vx = 0;
      this.events.push({ type: 'toji-chain-pull', slot: attacker.slot,
        defenderSlot: defender.slot, fromX, x: defender.x, y: defender.y - 90 });
    }
    // 七海U积加班标记 (after crit consumption, so U re-plants one).
    if (attack.id === 'nanami-blunt-sweep' && defender.hp > 0) {
      defender.overtimeMarks = Math.min(5, defender.overtimeMarks + 1);
      defender.status.setStacks('overtime-mark', defender.overtimeMarks, 900);
    }
    // 七海L领带束缚: pull to front + root (接暴击).
    if (attack.id === 'nanami-tie-bind' && defender.hp > 0 && attacker !== defender) {
      const fromX = defender.x;
      defender.x = Math.max(ARENA.minX, Math.min(ARENA.maxX,
        attacker.x + attacker.facing * 92));
      defender.vx = 0;
      if (defender.grounded && !armored) {
        defender.stunTicks = Math.max(defender.stunTicks, attack.rootTicks || 48);
        defender.fsm.transition('hitstun');
      }
      this.events.push({ type: 'nanami-tie-pull', slot: attacker.slot,
        defenderSlot: defender.slot, fromX, x: defender.x, y: defender.y - 90 });
    }
    // 真希H灵魂创伤 (unblocked).
    if (attack.id === 'maki-soul-annihilation' && defender.hp > 0) {
      defender.soulScarTicks = 480; defender.soulScarFrom = attacker.slot;
      defender.status.add('soul-scar', { durationTicks: 480 });
      this.events.push({ type: 'soul-scar-apply', slot: defender.slot,
        attackerSlot: attacker.slot, x: impactX, y: impactY });
    }
    // 钉崎咒钉印记: every clean hit plants one (G form normals +1 extra).
    if (attacker.characterId === 'nobara' && defender.hp > 0
      && ['normal', 'melee-skill', 'projectile'].includes(source)
      && !String(attack.id || '').startsWith('nobara-hairpin')
      && !String(attack.id || '').startsWith('nobara-resonance')
      && !String(attack.id || '').startsWith('nobara-ult')) {
      const cap = attacker.nobaraFormTicks > 0 ? 8 : 5;
      const gain = 1 + (source === 'normal' && attacker.nobaraFormTicks > 0 ? 1 : 0);
      defender.nailMarks = Math.min(cap, defender.nailMarks + gain);
      defender.nailMarkOwner = attacker.slot;
      defender.status.setStacks('nail-mark', defender.nailMarks, 1200);
      this.events.push({ type: 'nail-mark', slot: attacker.slot,
        defenderSlot: defender.slot, marks: defender.nailMarks,
        x: impactX, y: impactY });
    }
    // 日车审判记录: U命中+1罪, I命中+2罪+减速; 敌人干净打中日车,
    // 攻击者自己积1条罪状 (领域tick不算, 格挡不算).
    if (defender.hp > 0 && attack.id === 'higuruma-gavel') {
      this.#addCrimeCharges(defender, attacker.slot, 1, impactX, impactY, 'gavel');
    }
    if (defender.hp > 0 && attack.id === 'higuruma-evidence') {
      this.#addCrimeCharges(defender, attacker.slot, 2, impactX, impactY, 'evidence');
      defender.status.add('evidence-slow', { durationTicks: 150 });
      this.events.push({ type: 'evidence-slow', slot: attacker.slot,
        defenderSlot: defender.slot, x: impactX, y: impactY });
    }
    if (defender.characterId === 'higuruma' && defender.hp > 0
      && attacker !== defender
      && ['normal', 'melee-skill', 'projectile', 'ultimate', 'skill'].includes(source)) {
      this.#addCrimeCharges(attacker, defender.slot, 1,
        attacker.x, attacker.y - 120, 'hit-higuruma');
    }
    if (this.phase === 'fight' && defender.hp > 0 && (attack.damage || 0) >= 30) {
      const frames = source === 'ultimate' ? 8
        : (attack.damage >= 150 || attack.kind === 'special') ? 4 : 2;
      this.hitstopTicks = Math.max(this.hitstopTicks || 0, frames);
      this.events.push({ type: 'hitstop', frames, x: impactX, y: impactY, dir,
        grade: frames >= 8 ? 'ultimate' : frames >= 4 ? 'heavy' : 'normal' });
    }
    this.events.push({
      type: 'hit', attackerSlot: attacker.slot, defenderSlot: defender.slot,
      attackId: attack.id, skillId: source === 'normal' ? null : attack.id,
      x: impactX, y: impactY, damage: scaled, backAttack, dir,
      crit: Boolean(ratioCrit) || counterHit,
      comboCount: combo.count, comboDamage: combo.totalDamage,
      launched: defender.fsm.state === 'launched', armored,
    });
    if (attack.kind === 'ultimate') {
      this.#scheduleUltimateStages(attacker, defender, attack, false);
    }

    // Taking hits unguarded builds a little posture too; ratio crits
    // and Maki counters smash posture far harder.
    this.#addPosture(attacker, defender,
      Math.min(14, 1.5 + scaled * 0.022)
        + (ratioCrit ? 18 : 0) + (counterHit ? 16 : 0)
        + (attacker.characterId === 'higuruma' ? 8 : 0),
      impactX, impactY, true);
    if (opts.unblockableBreak && defender.hp > 0 && !armored) {
      this.#guardBreak(attacker, defender, impactX, impactY, 'unblockable');
    }
    if (defender.hp <= 0) {
      defender.vx = dir * 7;
      defender.vy = -8;
      defender.y = Math.min(defender.y, ARENA.groundY - 2);
      this.#onFighterDown(attacker, defender);
    }
    return { blocked: false, damage: scaled };
  }


  /**
   * Ultimate presentation beats, scheduled on the server so every
   * client (players + relay spectators) sees the same staged
   * sequence: stage 1 is the hit itself, stages 2-5 land on a fixed
   * tick schedule with escalating hitstop and a slow-mo finale.
   * Pure presentation — damage/判定 already resolved by the hit.
   */
  #scheduleUltimateStages(attacker, defender, attack, blocked, selfCast = false) {
    const yuji = attack.id === 'yuji-black-flash-rush';
    const delays = yuji ? [7, 14, 22, 32] : [6, 12, 19, 28];
    const stops = yuji ? [3, 4, 6, 10] : [3, 4, 5, 8];
    const count = blocked ? 2 : selfCast ? 3 : 4;
    for (let i = 0; i < count; i += 1) {
      this.presentationQueue.push({
        atTick: this.tickCount + delays[i],
        skillId: attack.id,
        characterId: attacker.characterId,
        attackerSlot: attacker.slot,
        defenderSlot: defender.slot,
        stage: i + 2,
        final: i === count - 1,
        blocked,
        selfCast,
        hitstop: selfCast ? 0 : stops[i],
        slowmo: (!blocked && !selfCast && i === count - 1)
          ? (yuji ? 36 : 30) : 0,
        facing: attacker.facing,
      });
    }
  }

  #processPresentationQueue() {
    if (!this.presentationQueue.length) return;
    const due = this.presentationQueue.filter((q) => q.atTick <= this.tickCount);
    if (!due.length) return;
    this.presentationQueue = this.presentationQueue
      .filter((q) => q.atTick > this.tickCount);
    for (const q of due) {
      const defender = this.fighters[q.defenderSlot - 1];
      const attacker = this.fighters[q.attackerSlot - 1];
      if (q.hitstop) {
        this.hitstopTicks = Math.max(this.hitstopTicks || 0, q.hitstop);
      }
      if (q.slowmo && this.phase === 'fight') {
        this.slowmoTicks = Math.max(this.slowmoTicks, q.slowmo);
      }
      this.events.push({
        type: 'ultimate-stage', skillId: q.skillId,
        characterId: q.characterId, attackerSlot: q.attackerSlot,
        defenderSlot: q.defenderSlot, stage: q.stage, final: q.final,
        blocked: q.blocked, selfCast: q.selfCast, hitstop: q.hitstop,
        facing: q.facing,
        x: defender ? defender.x : (attacker ? attacker.x : ARENA.width / 2),
        y: defender ? defender.y - 92 : 400,
        groundY: defender ? (defender.floorY ?? ARENA.groundY) : ARENA.groundY,
      });
    }
  }

  /** 架势: accumulate; at 100 the guard breaks (unless already broken
   *  or the hit itself launched/KO'd — then it just resets). */
  #addPosture(attacker, defender, amount, x, y, unguarded = false) {
    if (defender.hp <= 0 || defender.active === false) return;
    defender.postureIdleTicks = 0;
    if (defender.guardBreakTicks > 0) return;
    defender.posture = Math.min(100, defender.posture + amount);
    if (defender.posture >= 100 && !unguarded) {
      this.#guardBreak(attacker, defender, x, y, 'posture');
    } else if (defender.posture >= 100) {
      defender.posture = 100; // next blocked hit breaks instantly
    }
  }

  /** 破防: 1.2s vulnerable stun, posture reset, shatter event. */
  #guardBreak(attacker, defender, x, y, cause) {
    if (defender.hp <= 0 || defender.guardBreakTicks > 0) return;
    if (defender.hasSuperArmor) {
      // Armor eats the break: posture resets, no stun, skill continues.
      defender.posture = 0;
      this.events.push({ type: 'armor-resist', slot: defender.slot,
        cause, x, y: y - 40 });
      return;
    }
    defender.posture = 0;
    defender.guardBreakTicks = 72;
    defender.attackId = null;
    defender.skillId = null;
    defender.skillDef = null;
    defender.buffer = [];
    defender.vx = 0;
    if (defender.grounded) {
      defender.stunTicks = 72;
      defender.fsm.transition('hitstun');
    }
    const ev = {
      type: 'guard-break', attackerSlot: attacker ? attacker.slot : null,
      defenderSlot: defender.slot, cause, x, y: y - 40,
    };
    // Presses arrive between ticks; queue so the event is not wiped.
    if (this._inStep) this.events.push(ev);
    else this.pendingIntroEvents.push(ev);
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
    // 诛伏赐死没收: skills sealed inside Higuruma's domain (R heal
    // still allowed as counterplay; normals/guard/movement free).
    // Domain (G) is exempt: an enemy domain may open inside the
    // court, but it COEXISTS — it can never clash the court away.
    if (fighter.status.has('confiscation')
      && ['skill1', 'skill2', 'special', 'ultimate'].includes(kind)) {
      this.events.push({
        type: 'skill-denied', slot: fighter.slot, kind, reason: 'confiscated',
      });
      return false;
    }
    // 处刑人一剑门槛: 罪状≥3 or guilty-verdict sword, else denied.
    if (wanted && wanted.id === 'higuruma-executioner'
      && !fighter.executionerSword) {
      const foe = this.nearestEnemy(fighter);
      const charges = foe && foe.crimeOwner === fighter.slot
        ? foe.crimeCharges : 0;
      if (charges < 3) {
        this.events.push({
          type: 'skill-denied', slot: fighter.slot, kind,
          reason: 'executioner-locked', charges,
        });
        return false;
      }
    }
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
      if (wanted && wanted.passiveTrigger) reason = 'passive'; // 钉崎不屈意志被动触发
      else if (fighter.hp <= 0 || fighter.fsm.state === 'ko') reason = 'rct-dead';
      else if (fighter.rctUsed && !(wanted && wanted.healAmount)) reason = 'rct-used';
      else if (!fighter.grounded || !fighter.fsm.isNeutral) reason = 'rct-state';
      else if (fighter.hp >= fighter.maxHp && !(wanted && wanted.clearAbnormal)) reason = 'rct-full';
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
    // 二段触发: 分身换位/改造人引爆/咒灵集火引爆/遍杀引爆 (免CD免蓝)
    if (wanted && this.#tryMechanicRecast(fighter, wanted)) {
      this.#endSubstitutionInvuln(fighter);
      return true;
    }
    const result = fighter.skills.tryUse(kind, fighter, this.tickCount);
    if (!result.ok) {
      this.events.push({
        type: 'skill-denied', slot: fighter.slot, kind, reason: result.reason,
      });
      return false;
    }
    const def = result.skill;
    this.#endSubstitutionInvuln(fighter);
    fighter.attackId = null;
    fighter.skillId = def.id;
    fighter.skillDef = def;
    fighter.skillExecuted = false;
    fighter.skillHits = 0;
    fighter.webHitStage = 0; fighter.webStageShown = 0;
    fighter.skillKind = kind;
    fighter.skillVariant = (!fighter.grounded && fighter.input.down
      && ['skill1', 'skill2'].includes(kind)) ? 'dive' : null;
    if (fighter.skillVariant === 'dive') { fighter.vx = fighter.facing * 8; fighter.vy = 9; }
    fighter.hitConfirmed = false;
    // v2.32.3: true domains expand with super armor whole expansion
    // (Higuruma incl. cinematic). Damage lands, interrupt does not.
    // 天逆鉾 forcibly breaks it. Buff-type G excluded.
    const armorTicks = def.superArmorTicks
      || (kind === 'domain' && def.type === 'domain'
        ? (def.id === 'higuruma-deadly-sentencing' ? 330
          : (def.startup || 0) + (def.active || 0) + (def.recovery || 0))
        : 0);
    if (armorTicks) {
      fighter.armorTicks = armorTicks;
      fighter.status.add('super-armor', { durationTicks: armorTicks });
    }
    if (fighter.grounded) fighter.vx = 0;
    else { fighter.vx *= 0.45; fighter.vy = Math.min(fighter.vy, 1.2); }
    fighter.fsm.transition('skill');
    if (kind !== 'rct') fighter.record.skillsUsed += 1;
    if (kind === 'domain') fighter.record.domainUsed = true;
    if (kind === 'awakening') fighter.record.awakeningUsed = true;
    if (def.homingUppercut) {
      // 吸附锁定: 860px内最近敌人（空中/平台上也锁）；超距不锁，
      // 朝前方直飞扑空，落空大后摇。
      const foe = this.nearestEnemy(fighter);
      const dist = foe ? Math.hypot(foe.x - fighter.x, foe.y - fighter.y) : Infinity;
      const locked = Boolean(foe && foe.hp > 0 && dist <= def.homingUppercut.range);
      if (locked && foe.x !== fighter.x) {
        fighter.facing = foe.x > fighter.x ? 1 : -1;
      }
      fighter.uppercutHoming = {
        targetSlot: locked ? foe.slot : null,
        phase: 'charge', flyTicks: 0, strikeTick: null,
        aimX: locked ? foe.x : fighter.x + fighter.facing * 520,
        aimY: locked ? foe.y : fighter.y,
        locked, broken: false,
      };
      this.events.push({ type: 'uppercut-lock', slot: fighter.slot,
        targetSlot: fighter.uppercutHoming.targetSlot, locked,
        x: fighter.x, y: fighter.y,
        tx: locked ? foe.x : fighter.uppercutHoming.aimX,
        ty: locked ? foe.y : fighter.uppercutHoming.aimY });
    }
    this.events.push({
      type: 'skill-start', slot: fighter.slot, kind, skillId: def.id,
      name: def.name, nameEn: def.nameEn, effect: def.effect, sound: def.sound,
      x: fighter.x, y: fighter.y, facing: fighter.facing,
      armorTicks: armorTicks || 0,
    });
    // 审判记录: using a skill in front of Higuruma is itself a crime.
    if (['skill1', 'skill2', 'special', 'ultimate', 'domain'].includes(kind)) {
      for (const foe of this.enemiesOf(fighter)) {
        if (foe.characterId === 'higuruma' && foe.hp > 0) {
          this.#addCrimeCharges(fighter, foe.slot, 1,
            fighter.x, fighter.y - 120, 'skill-use');
        }
      }
    }
    return true;
  }

  /** 罪状积累 (victim-side, cap 5, owner = the Higuruma recording). */
  #addCrimeCharges(victim, ownerSlot, amount, x, y, reason) {
    if (!victim || victim.hp <= 0 || victim.active === false
      || victim.slot === ownerSlot || amount <= 0) return;
    const before = victim.crimeOwner === ownerSlot ? victim.crimeCharges : 0;
    const after = Math.min(5, before + amount);
    victim.crimeCharges = after;
    victim.crimeOwner = ownerSlot;
    victim.crimeIdleTicks = 0;
    victim.status.setStacks('crime-charge', after, 999999);
    const court = this.#courtDomain();
    if (court && court.ownerSlot === ownerSlot) {
      court.gainedCharges = court.gainedCharges || [];
      if (!court.gainedCharges.includes(victim.slot)) {
        court.gainedCharges.push(victim.slot);
      }
    }
    if (after > before) {
      this.events.push({ type: 'crime-charge', slot: ownerSlot,
        defenderSlot: victim.slot, charges: after, reason, x, y });
    }
  }

  /**
   * 宿傩 U「解」十字围杀: four slash projectiles converge on the
   * target's position locked at cast time, arriving one after
   * another from top / bottom / left / right. Each slash is a real
   * projectile (blockable chip+posture, flash-step dodgeable);
   * delayed slashes telegraph from their spawn edge. `def.damage`
   * is per-slash. Yuta's copy reuses this with boosted damage.
   */
  #spawnCrossSlash(fighter, def) {
    const cross = def.projectile.crossSlash;
    const target = this.nearestEnemy(fighter);
    const cx = Math.max(ARENA.minX, Math.min(ARENA.maxX,
      target ? target.x : fighter.x + fighter.facing * 420));
    const cy = Math.max(70, Math.min(ARENA.groundY - 40,
      target ? target.y - 78 : fighter.y - 96));
    const speed = def.projectile.speed;
    // [name, spawn offset from center, velocity, hit push direction]
    const dirs = [
      ['top', 0, -cross.offset, 0, speed, 0],
      ['bottom', 0, cross.offset, 0, -speed, 0],
      ['left', -cross.offset, 0, speed, 0, 1],
      ['right', cross.offset, 0, -speed, 0, -1],
    ];
    dirs.forEach(([slashDir, ox, oy, vx, vy, hitDir], i) => {
      this.projectileSeq += 1;
      this.projectiles.push({
        id: this.projectileSeq,
        ownerSlot: fighter.slot,
        skillId: def.id,
        effect: def.effect,
        x: cx + ox, y: cy + oy, vx, vy,
        radius: def.projectile.radius,
        lifeTicks: def.projectile.lifeTicks,
        gravity: 0,
        explosionRadius: 0,
        pullRadius: 0, pullStrength: 0, pushRadius: 0, pushStrength: 0,
        piercing: false, homing: false, homingTurn: 0, speed,
        def, hasHit: false, hitSlots: [],
        state: 'projectile', ageTicks: 0, travelTicks: 0,
        lingerTicks: 0, reserved: false,
        delayTicks: i * cross.staggerTicks,
        slashDir, hitDir, targetX: cx, targetY: cy,
      });
    });
    this.events.push({
      type: 'cross-slash-start', slot: fighter.slot, skillId: def.id,
      x: cx, y: cy,
    });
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
        if (proj.crossSlash) {
          // 解十字围杀: four converging slashes, no single projectile
          // (awakening damage scale still applies per slash).
          this.#spawnCrossSlash(fighter, def);
          break;
        }
        let spawnDef = def;
        if (def.id === 'kenjaku-gravity-collapse') {
          const spirits = this.summons.filter((sm) => sm.ownerSlot === fighter.slot && sm.kind === 'kenjaku-spirit');
          const absorbed = this.projectiles.filter((pr) => pr.ownerSlot !== fighter.slot && pr.state === 'projectile');
          const reserve = fighter.status.get('spirit-stock')?.stackCount || 0;
          const bonus = spirits.length * 90 + absorbed.length * 70 + reserve * 25;
          this.summons = this.summons.filter((sm) => !spirits.includes(sm));
          this.projectiles = this.projectiles.filter((pr) => !absorbed.includes(pr));
          spawnDef = { ...def, damage: def.damage + bonus };
          this.events.push({ type: 'uzumaki-absorb', slot: fighter.slot,
            spirits: spirits.length, projectiles: absorbed.length, bonus,
            x: fighter.x, y: fighter.y - 100 });
        }
        if (def.id === 'jogo-maximum-meteor' || def.id === 'jogo-ember-insects') {
          spawnDef = this.#jogoEmpower(fighter, def);
        }
        if (proj.cleaveSequence) {
          // 捌: 投射物命中只是第一斩，之后四斩分时斩入。
          spawnDef = { ...def, damage: proj.cleaveSequence.perSlash };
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
          def: spawnDef,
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
            // 真身双发: 第二发是单发重斩，不再触发五斩序列。
            noCleaveSeq: true,
            def: first.def?.projectile?.cleaveSequence
              ? { ...first.def, damage: 95 } : first.def,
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
        // healFraction explicit (真希 0 = 不回血只回体力/解异常);
        // 灵魂创伤难愈: healing halved while soul-scarred.
        let healed = def.healFraction !== undefined
          ? Math.min(Math.round(fighter.maxHp * def.healFraction),
            fighter.maxHp - fighter.hp)
          : def.healAmount
            ? Math.min(def.healAmount, fighter.maxHp - fighter.hp)
            : fighter.maxHp - fighter.hp;
        if (fighter.soulScarTicks > 0 && healed > 0 && !def.clearAbnormal) healed = Math.round(healed / 2); // 解异常的R先清创伤再回满额
        fighter.hp = Math.min(fighter.maxHp, fighter.hp + healed);
        if (def.energyRestore) fighter.energy.gain(def.energyRestore);
        if (def.clearAbnormal) {
          fighter.soulScarTicks = 0; fighter.soulWoundTicks = 0; fighter.bleedTicks = 0;
          fighter.soulErosionTicks = 0; fighter.gravityState = null;
          fighter.gravityTicks = 0; fighter.soulMarks = 0;
          for (const id of ['soul-scar', 'soul-wound', 'soul-erosion', 'bleed',
            'slow', 'paralysis', 'speed-down', 'defense-down',
            'energy-down', 'technique-burnout']) fighter.status.remove(id);
          this.events.push({ type: def.id === 'maki-limit' ? 'maki-limit' : 'clear-abnormal', slot: fighter.slot,
            x: fighter.x, y: fighter.y });
        }
        if (def.id === 'megumi-round-deer') {
          this.#spawnSummon(fighter, 'round-deer',
            fighter.x - fighter.facing * 90, 9999, 240, null,
            { attackCd: 9999 });
          this.events.push({ type: 'round-deer', slot: fighter.slot,
            x: fighter.x, y: fighter.y });
        }
        fighter.rctFxTicks = 90;
        this.events.push({
          type: 'rct-heal', slot: fighter.slot, skillId: def.id,
          healed: Math.round(healed), hp: fighter.hp, maxHp: fighter.maxHp,
          energyRestored: def.energyRestore || 0,
          x: fighter.x, y: fighter.y,
        });
        break;
      }
      case 'buff': // Infinity / special abilities (e.g. Mythical Beast)
        if (def.id === 'nanami-overtime-form') {
          fighter.nanamiFormTicks = def.durationTicks;
          fighter.status.add('nanami-overtime', { durationTicks: def.durationTicks });
          this.events.push({ type: 'nanami-overtime-start', slot: fighter.slot,
            x: fighter.x, y: fighter.y, durationTicks: def.durationTicks });
        } else if (def.id === 'maki-asura') {
          fighter.makiFormTicks = def.durationTicks;
          fighter.status.add('maki-asura', { durationTicks: def.durationTicks });
          this.events.push({ type: 'maki-asura-start', slot: fighter.slot,
            x: fighter.x, y: fighter.y, durationTicks: def.durationTicks });
        } else if (def.id === 'yuki-star-limit') {
          fighter.yukiFormTicks = def.durationTicks;
          fighter.status.add('yuki-limit', { durationTicks: def.durationTicks });
          this.events.push({ type: 'yuki-limit-start', slot: fighter.slot,
            x: fighter.x, y: fighter.y, durationTicks: def.durationTicks });
        } else if (def.id === 'nobara-nail-array') {
          fighter.nobaraFormTicks = def.durationTicks;
          fighter.status.add('nobara-array', { durationTicks: def.durationTicks });
          this.events.push({ type: 'nobara-array-start', slot: fighter.slot,
            x: fighter.x, y: fighter.y, durationTicks: def.durationTicks });
        } else if (def.id === 'toji-hunt') {
          // 术师狩猎: NOT a domain — never clashes, enemy domain stays.
          fighter.huntTicks = def.durationTicks;
          fighter.status.add('toji-hunt', { durationTicks: def.durationTicks });
          this.events.push({ type: 'toji-hunt-start', slot: fighter.slot,
            x: fighter.x, y: fighter.y, durationTicks: def.durationTicks });
        } else if (def.id === 'gojo-infinity') {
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
            // 里香降临冲击波: 近身敌人被震飞。
            this.events.push({ type: 'rika-arrival', slot: fighter.slot,
              x: fighter.x, y: fighter.y, radius: 275 });
            for (const foe of this.enemiesOf(fighter)) {
              if (foe.hp <= 0 || foe.dashInvuln || foe.skillInvuln) continue;
              if (Math.hypot(foe.x - fighter.x, (foe.y - 70) - (fighter.y - 70)) > 275) continue;
              const blockedR = CombatSystem.isBlocking(foe, fighter);
              this.#applyDamage(fighter, foe, {
                id: 'rika-arrival', kind: 'skill1', damage: 109,
                hitstun: 28, blockstun: 15, knockback: 11, launch: -9,
              }, blockedR, { source: 'melee-skill',
                dir: foe.x >= fighter.x ? 1 : -1, x: foe.x, y: foe.y - 90 });
            }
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
        // 惠嵌合暗翳庭不完整领域: cast into an enemy domain it does
        // not clash/cancel — shadow swamp coexists (clone + shikigami
        // buff, no guaranteed-hit ticks), Megumi still eats theirs.
        if (def.id === 'megumi-shadow-garden' && this.domain
          && this.fighters[this.domain.ownerSlot - 1]?.teamKey !== fighter.teamKey) {
          fighter.megumiShadowTicks = def.durationTicks;
          fighter.status.add('shadow-garden', { durationTicks: def.durationTicks });
          this.#spawnShadowClone(fighter, def.durationTicks);
          this.events.push({ type: 'megumi-shadow-coexist', slot: fighter.slot,
            x: fighter.x, y: fighter.y, durationTicks: def.durationTicks });
          break;
        }
        const existing = this.domain;
        const existingOwner = existing ? this.fighters[existing.ownerSlot - 1] : null;
        const courtUp = this.#courtDomain();
        if (def.id !== 'higuruma-deadly-sentencing' && courtUp
          && this.fighters[courtUp.ownerSlot - 1]?.teamKey !== fighter.teamKey
          && (!existing || existing.def.id === 'higuruma-deadly-sentencing')) {
          // Enemy domain opens INSIDE the court: coexist, never clash.
          // Court keeps background/confiscation/trial priority; the
          // enemy domain's guaranteed-hit ticks + attacks still apply.
          if (existing) { this.courtDomain = existing; this.domain = null; }
          this.#activateDomain(fighter, def);
          this.#applyCourtConfiscation();
          this.events.push({ type: 'domain-coexist', slot: fighter.slot,
            courtSlot: courtUp.ownerSlot, x: fighter.x, y: fighter.y - 140 });
        } else if (existing && existingOwner && existingOwner.teamKey !== fighter.teamKey
          && def.id !== 'higuruma-deadly-sentencing') {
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
        } else if (def.id === 'higuruma-deadly-sentencing'
          && this.phase === 'fight') {
          // 诛伏赐死长动画: ~4.5s movie opening before the courtroom
          // domain activates. It NEVER clashes: an enemy domain
          // already up stays up and coexists with the court.
          // Everyone freezes server-side; unskippable, timer frozen.
          if (existing && existingOwner
            && existingOwner.teamKey === fighter.teamKey) {
            this.#clearDomainStatuses();
            this.domain = null;
          }
          this.domainCinematic = {
            ownerSlot: fighter.slot, def, totalTicks: 270,
          };
          this.phase = 'domain-cinematic';
          this.phaseTick = 0;
          for (const f of this.fighters) {
            f.buffer = []; f.input = emptyInput();
            f.vx = 0;
          }
          const foe = this.nearestEnemy(fighter);
          this.events.push({
            type: 'domain-cinematic-start', slot: fighter.slot,
            skillId: def.id, name: def.name, totalTicks: 270,
            charges: foe && foe.crimeOwner === fighter.slot
              ? foe.crimeCharges : 0,
            x: fighter.x, y: fighter.y, facing: fighter.facing,
          });
        } else {
          this.#activateDomain(fighter, def);
        }
        break;
      }
      case 'copy': {
        // 复制储存: 先复制存下（15蓝），10 秒内再按 L 强化释放。
        const foe = this.nearestEnemy(fighter) || this.enemiesOf(fighter)[0];
        if (!foe) break;
        const foeKit = CHARACTER_SKILLS[foe.characterId];
        let copied = foeKit[copyableKind(foe.characterId,
          Math.abs(foe.x - fighter.x))]; // 甚尔: 近复制天逆鉾/远复制释魂刀
        const copyableType = (sk) => sk && (['projectile', 'melee', 'aoe'].includes(sk.type)
          || ['nanami-rubble', 'megumi-divine-dog', 'megumi-nue',
            'nobara-nails', 'nobara-hairpin'].includes(sk.id));
        if (!copied || !copyableType(copied)) {
          copied = [foeKit.skill1, foeKit.skill2].find(copyableType);
        }
        if (copied) {
          fighter.storedCopy = {
            characterId: foe.characterId, skillId: copied.id,
            name: copied.name, icon: copied.icon, ticks: 600,
          };
          this.events.push({ type: 'copy-store', slot: fighter.slot,
            copiedName: copied.name, x: fighter.x, y: fighter.y });
        }
        break;
      }
      case 'mechanic':
        this.#executeMechanic(fighter, def);
        break;
      default: {
        // melee / aoe resolve through #resolveSkillHits; execute
        // hooks only add movement / zones / presentation events.
        if (def.homingUppercut && fighter.uppercutHoming) {
          // 蓄力结束 -> 吸附飞扑: 初速朝锁定点，之后每帧修正轨迹。
          const homing = fighter.uppercutHoming;
          homing.phase = 'fly';
          const foe = homing.targetSlot
            ? this.fighters[homing.targetSlot - 1] : null;
          const tx = foe && homing.locked ? foe.x : homing.aimX;
          const ty = foe && homing.locked ? foe.y - 6 : homing.aimY;
          const dx = tx - fighter.x; const dy = ty - fighter.y;
          const len = Math.max(1, Math.hypot(dx, dy));
          const sp = def.homingUppercut.speed * 0.6;
          fighter.vx = (dx / len) * sp;
          fighter.vy = (dy / len) * sp;
          if (fighter.grounded) fighter.y = Math.min(fighter.y, ARENA.groundY - 2);
          fighter.platformId = null;
          fighter.floorY = ARENA.groundY;
          this.events.push({ type: 'uppercut-fly', slot: fighter.slot,
            targetSlot: homing.targetSlot, locked: homing.locked,
            x: fighter.x, y: fighter.y, tx, ty });
        }
        if (def.id === 'yuki-star-punch') {
          const fromX = fighter.x;
          const foe = this.nearestEnemy(fighter);
          if (foe && foe.hp > 0 && Math.abs(foe.x - fighter.x) <= 430
            && Math.abs(foe.y - fighter.y) < 190) {
            fighter.facing = foe.x >= fighter.x ? 1 : -1;
            fighter.x = Math.max(ARENA.minX, Math.min(ARENA.maxX,
              foe.x - fighter.facing * 100));
          } else {
            fighter.x = Math.max(ARENA.minX, Math.min(ARENA.maxX,
              fighter.x + fighter.facing * (def.dashDistance || 220)));
          }
          this.events.push({ type: 'yuki-dash', slot: fighter.slot,
            skillId: def.id, fromX, x: fighter.x, y: fighter.y,
            facing: fighter.facing });
        }
        if (def.id === 'toji-inverted-spear') {
          // 瞬间突进: teleport-dash forward, hitbox resolves at arrival.
          const fromX = fighter.x;
          fighter.x = Math.max(ARENA.minX, Math.min(ARENA.maxX,
            fighter.x + fighter.facing * (def.dashDistance || 170)));
          this.events.push({ type: 'toji-dash', slot: fighter.slot,
            skillId: def.id, fromX, x: fighter.x, y: fighter.y,
            facing: fighter.facing });
        }
        if (['nanami-overtime-ult', 'maki-soul-annihilation'].includes(def.id)) {
          const foe = this.nearestEnemy(fighter);
          const fromX = fighter.x;
          if (foe && foe.hp > 0
            && Math.abs(foe.x - fighter.x) <= (def.lockRange || 560)) {
            fighter.facing = foe.x >= fighter.x ? 1 : -1;
            fighter.x = Math.max(ARENA.minX, Math.min(ARENA.maxX,
              foe.x - fighter.facing * 95));
            fighter.y = foe.y; fighter.floorY = foe.floorY;
            fighter.platformId = foe.platformId;
          } else {
            fighter.x = Math.max(ARENA.minX, Math.min(ARENA.maxX,
              fighter.x + fighter.facing * 300));
          }
          this.events.push({ type: 'newcomer-ult-dash', slot: fighter.slot,
            skillId: def.id, fromX, x: fighter.x, y: fighter.y,
            facing: fighter.facing });
        }
        if (def.id === 'maki-soul-flash') {
          // 穿身斩: pass through the foe to their back when in range.
          const foe = this.nearestEnemy(fighter);
          const fromX = fighter.x;
          if (foe && foe.hp > 0 && Math.abs(foe.x - fighter.x) <= 380
            && Math.abs(foe.y - fighter.y) < 190) {
            fighter.x = Math.max(ARENA.minX, Math.min(ARENA.maxX,
              foe.x + fighter.facing * 82));
            fighter.facing = foe.x >= fighter.x ? 1 : -1;
          } else {
            fighter.x = Math.max(ARENA.minX, Math.min(ARENA.maxX,
              fighter.x + fighter.facing * (def.dashDistance || 230)));
          }
          this.events.push({ type: 'maki-flash', slot: fighter.slot,
            skillId: def.id, fromX, x: fighter.x, y: fighter.y,
            facing: fighter.facing });
        }
        if (def.id === 'maki-sky-step') {
          // 空域踏行: grounded leap-step, airborne dive slash.
          if (fighter.grounded) {
            fighter.vy = -13.5; fighter.vx = fighter.facing * 11;
            fighter.y = Math.min(fighter.y, ARENA.groundY - 2);
          } else {
            fighter.vx = fighter.facing * 13; fighter.vy = 8;
          }
          this.events.push({ type: 'maki-sky-step', slot: fighter.slot,
            x: fighter.x, y: fighter.y, facing: fighter.facing });
        }
        if (def.id === 'megumi-max-elephant') {
          this.#spawnSummon(fighter, 'max-elephant',
            fighter.x - fighter.facing * 120, 9999, 110, null,
            { attackCd: 9999, facing: fighter.facing });
          this.events.push({ type: 'max-elephant', slot: fighter.slot,
            x: fighter.x, y: fighter.y, facing: fighter.facing });
        }
        if (def.id === 'toji-tyrant') {
          // 高速突进锁定: snap to the foe's front within lock range;
          // whiff still dashes forward with the full motion.
          const foe = this.nearestEnemy(fighter);
          const fromX = fighter.x;
          if (foe && foe.hp > 0
            && Math.abs(foe.x - fighter.x) <= (def.lockRange || 560)) {
            fighter.facing = foe.x >= fighter.x ? 1 : -1;
            fighter.x = Math.max(ARENA.minX, Math.min(ARENA.maxX,
              foe.x - fighter.facing * 95));
            fighter.y = foe.y;
            fighter.floorY = foe.floorY;
            fighter.platformId = foe.platformId;
          } else {
            fighter.x = Math.max(ARENA.minX, Math.min(ARENA.maxX,
              fighter.x + fighter.facing * 300));
          }
          this.events.push({ type: 'toji-tyrant-dash', slot: fighter.slot,
            skillId: def.id, fromX, x: fighter.x, y: fighter.y,
            facing: fighter.facing });
        }
        if (def.id === 'sukuna-spiderweb' && fighter.grounded) {
          this.#addWebZone(fighter, fighter.x,
            def.webZone?.radius || 250, def.webZone?.durationTicks || 150);
          this.events.push({ type: 'spiderweb-cast', slot: fighter.slot,
            x: fighter.x, y: ARENA.groundY, radius: def.webZone?.radius || 250 });
        }
        break;
      }
    }
  }

  /**
   * 虎杖L吸附升龙飞行: 每帧朝目标面前修正速度（转向混合0.38），
   * 敌人移动/跳跃/平台上都能追；目标替身/瞬步无敌或死亡则断吸附，
   * 朝原锁定点直飞扑空。到面前（或飞行超时）触发升龙判定。
   */
  #steerUppercut(fighter, def) {
    const homing = fighter.uppercutHoming;
    const cfg = def.homingUppercut;
    if (homing.phase === 'charge') {
      fighter.vx = 0;
      if (!fighter.grounded) fighter.vy *= 0.7; // 空中蓄力悬停下沉
      const foe = homing.targetSlot ? this.fighters[homing.targetSlot - 1] : null;
      if (foe && homing.locked && foe.hp > 0 && foe.x !== fighter.x) {
        fighter.facing = foe.x > fighter.x ? 1 : -1;
      }
      return;
    }
    if (homing.phase === 'rise') {
      fighter.vx *= 0.97;
      return;
    }
    // phase === 'fly'
    homing.flyTicks += 1;
    const foe = homing.targetSlot ? this.fighters[homing.targetSlot - 1] : null;
    if (homing.locked && foe) {
      const escaped = foe.hp <= 0 || foe.active === false
        || foe.substitutionInvulnTicks > 0 || foe.invulnTicks > 0
        || foe.dashInvuln || foe.skillInvuln;
      if (escaped) {
        homing.locked = false;
        homing.broken = true;
        this.events.push({ type: 'uppercut-lock-break', slot: fighter.slot,
          targetSlot: foe.slot, x: fighter.x, y: fighter.y });
      } else {
        const dir = foe.x >= fighter.x ? 1 : -1;
        homing.aimX = foe.x - dir * 76; // 飞到敌人面前
        homing.aimY = Math.min(foe.y - 6, ARENA.groundY - 26);
        fighter.facing = dir;
      }
    }
    const dx = homing.aimX - fighter.x;
    const dy = homing.aimY - fighter.y;
    const distAim = Math.hypot(dx, dy);
    const distFoe = foe && homing.locked
      ? Math.hypot(foe.x - fighter.x, (foe.y - 70) - (fighter.y - 70))
      : Infinity;
    const arrive = distAim <= 36 || distFoe <= cfg.strikeRange
      || homing.flyTicks >= cfg.maxFlyTicks;
    if (arrive) {
      homing.phase = 'rise';
      homing.strikeTick = fighter.fsm.stateTick;
      if (foe && homing.locked && foe.x !== fighter.x) {
        fighter.facing = foe.x > fighter.x ? 1 : -1;
      }
      fighter.vy = -12.5; // 升龙冲天
      fighter.vx = fighter.facing * 3.2;
      fighter.platformId = null;
      fighter.floorY = ARENA.groundY;
      this.events.push({ type: 'uppercut-rise', slot: fighter.slot,
        targetSlot: homing.targetSlot, locked: homing.locked,
        broken: homing.broken, flyTicks: homing.flyTicks,
        x: fighter.x + fighter.facing * 60, y: fighter.y });
      return;
    }
    const len = Math.max(1, distAim);
    const desiredVx = (dx / len) * cfg.speed;
    const desiredVy = (dy / len) * cfg.speed;
    fighter.vx += (desiredVx - fighter.vx) * 0.38;
    fighter.vy += (desiredVy - fighter.vy) * 0.38;
  }

  #resolveSkillHits() {
    for (const attacker of this.fighters) {
      if (attacker.hp <= 0 || attacker.active === false) continue;
      if (attacker.fsm.state !== 'skill' || !attacker.skillDef) continue;
      const def = attacker.skillDef;
      if (def.type !== 'melee' && def.type !== 'aoe') continue;
      const t = attacker.fsm.stateTick;
      if (t < def.startup || t >= def.startup + def.active) continue;
      // 吸附升龙飞行途中无判定，到面前升龙的9f才是打击窗。
      if (def.homingUppercut) {
        const homing = attacker.uppercutHoming;
        if (!homing || homing.phase !== 'rise' || homing.strikeTick === null
          || t < homing.strikeTick
          || t >= homing.strikeTick + def.homingUppercut.strikeActive) continue;
      }
      const maxHits = def.maxHits || 1;
      if (attacker.skillHits >= maxHits) continue;
      const interval = def.multiHitInterval || def.active;
      if (t < def.startup + attacker.skillHits * interval) continue;
      // 蜘蛛之网三段扩张: 判定逐段变宽变高，终段斩柱冲天；
      // 每段最多命中一次（远处敌人只吃得到蔓延到的那一段）。
      let webStage = 0;
      let boxDef = def;
      if (def.webStages) {
        webStage = Math.min(def.webStages.length,
          Math.floor((t - def.startup) / interval) + 1);
        const st = def.webStages[webStage - 1];
        boxDef = { ...def, hitbox: { x: 0, y: st.y, w: st.w, h: st.h } };
        if (attacker.webStageShown < webStage) {
          attacker.webStageShown = webStage;
          this.events.push({ type: 'spiderweb-stage', slot: attacker.slot,
            stage: webStage, x: attacker.x, y: ARENA.groundY,
            radius: st.w / 2, pillar: webStage >= 3 });
        }
        if (attacker.webHitStage >= webStage) continue;
      }
      const box = HitboxSystem.hitbox(attacker, boxDef);
      if (attacker.skillPropTick !== this.tickCount) {
        attacker.skillPropTick = this.tickCount;
        this.#hitPropsAt(attacker, box.x + box.w / 2, box.y + box.h / 2,
          0, def.damage || 100,
          attacker.skillKind === 'ultimate' ? 'ultimate' : 'melee-skill', box);
      }
      const inBox = this.enemiesOf(attacker).filter((foe) => foe.hp > 0
        && !CombatSystem.isInvulnerable(foe) && !foe.dashInvuln
        // 天逆鉾 pierces expansion invuln to break domain armor.
        && (!foe.skillInvuln
          || (def.id === 'toji-inverted-spear' && foe.armorTicks > 0))
        && HitboxSystem.overlaps(box, HitboxSystem.hurtbox(foe)));
      if (!inBox.length) continue;
      // AoE hits every enemy in range; melee hits the closest one.
      const targets = def.type === 'aoe'
        ? inBox
        : [inBox.reduce((a, b) => (Math.abs(a.x - attacker.x) <= Math.abs(b.x - attacker.x) ? a : b))];
      attacker.skillHits += 1;
      if (webStage) attacker.webHitStage = webStage;
      if (def.id === 'jogo-volcano-eruption') {
        const empowered = this.#consumeHeat(attacker);
        this.#addLavaPool(attacker, attacker.x, empowered ? 320 : 255, 420);
      }
      // 蜘蛛之网分段伤害: 48 / 56 / 终段斩柱 84 高击飞。
      const webSt = def.webStages && webStage ? def.webStages[webStage - 1] : null;
      const hitDef = webSt
        ? { ...def, damage: webSt.damage,
          launch: webSt.launch ?? def.launch,
          knockback: webSt.knockback ?? def.knockback,
          hitstun: webSt.hitstun ?? def.hitstun,
          blockstun: webSt.blockstun ?? def.blockstun }
        : def.id === 'maki-playful-cloud' && attacker.skillHits >= 3
          ? { ...def, damage: 132, launch: -14, knockback: 10, hitstun: 38 }
          : def;
      for (const defender of targets) {
        const blocked = CombatSystem.isBlocking(defender, attacker);
        this.#applyDamage(attacker, defender, hitDef, blocked, {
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

      // Delayed slashes (解十字围杀) wait at their spawn edge,
      // telegraphing, before flying in. No movement, no hits.
      if (proj.delayTicks > 0) {
        proj.delayTicks -= 1;
        survivors.push(proj);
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
        // 苍/赫强化: 力场强度随距离变化——越靠近核心越强。
        if (proj.pullRadius && dist > 30 && dist < proj.pullRadius) {
          const pull = proj.pullStrength * (1.7 - dist / proj.pullRadius);
          defender.x += (dx / dist) * pull;
          if (!defender.grounded) defender.y += (dy / dist) * pull * 0.65;
        }
        if (proj.pushRadius && dist > 30 && dist < proj.pushRadius) {
          const push = proj.pushStrength * (1.7 - dist / proj.pushRadius);
          defender.x -= (dx / dist) * push;
          defender.x = Math.max(ARENA.minX, Math.min(ARENA.maxX, defender.x));
          if (!defender.grounded) defender.y -= (dy / dist) * push * 0.5;
        }
        const fieldRadius = proj.pullRadius || proj.pushRadius;
        if (fieldRadius && dist < fieldRadius && defender.hp > 1
          && this.tickCount % 30 === 0) {
          const fp = proj.def?.projectile || {};
          let tickDamage = fp.fieldTickDamage || (proj.pullRadius ? 15 : 20);
          // 苍核心区: 持续伤害翻倍。
          if (fp.fieldCoreRadius && dist < fp.fieldCoreRadius) {
            tickDamage = Math.round(tickDamage * (fp.fieldCoreScale || 1));
          }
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
        this.#redSettleBurst(proj, owner, enemies);
      }

      // Projectiles can shoot down summons (clone/transfigured/spirits).
      if (proj.state === 'projectile' && !dead) {
        const sm = this.summons.find((m) => (m.hostileAll || (m.ownerSlot !== owner.slot
          && this.fighters[m.ownerSlot - 1]?.teamKey !== owner.teamKey))
          && Math.hypot(m.x - proj.x, (m.y - 60) - proj.y) < proj.radius + 46);
        if (sm) {
          this.#damageSummon(owner, sm, proj.def.damage || 100);
          if (!proj.piercing) dead = true;
        }
      }
      // Projectiles smash interactives (and ultimates crack platforms).
      if (proj.state === 'projectile' && !dead && !isField) {
        const src = proj.def.kind === 'ultimate' ? 'ultimate' : 'projectile';
        if (this.#hitPropsAt(owner, proj.x, proj.y, proj.radius,
          proj.def.damage || 100, src) && !proj.piercing) {
          dead = true;
        }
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
            dir: proj.hitDir !== undefined
              ? proj.hitDir : (Math.sign(proj.vx) || owner.facing),
            x: proj.x, y: proj.y,
          });
          // 捌五斩: 首斩命中后锁定目标，其余四斩分时斩入，
          // 末斩引爆斩印。替身/无敌可断锁定（见 #updatePendingSlashes）。
          const cleaveSeq = proj.def?.projectile?.cleaveSequence;
          if (cleaveSeq && !proj.noCleaveSeq && target.hp > 0) {
            this.pendingSlashes.push({
              ownerSlot: owner.slot, targetSlot: target.slot,
              remaining: cleaveSeq.slashes - 1,
              interval: cleaveSeq.intervalTicks, wait: cleaveSeq.intervalTicks,
              perSlash: proj.def.damage,
              markPer: Math.round(cleaveSeq.markDetonatePer
                * (proj.def.damage / cleaveSeq.perSlash)),
              stage: 1, total: cleaveSeq.slashes,
            });
            this.events.push({ type: 'cleave-lock', slot: owner.slot,
              defenderSlot: target.slot, x: target.x, y: target.y - 90 });
          }
          if (proj.explosionRadius) this.#explode(proj, owner, target.slot);
          if (proj.skillId === 'gojo-hollow-purple') {
            this.#purpleSecondStage(owner, target, proj);
          }
          if (proj.skillId === 'jogo-ember-insects') this.#addLavaPool(owner, target.x, proj.def.empowered ? 150 : 110, 300, false, target.y);
          if (proj.skillId === 'jogo-maximum-meteor') this.#addLavaPool(owner, target.x, proj.def.empowered ? 320 : 260, 480, true, target.y);
          if (isField) {
            const wasTravel = proj.state === 'travel';
            proj.state = 'linger';
            proj.vx = 0;
            proj.vy = 0;
            if (wasTravel) this.#redSettleBurst(proj, owner, enemies);
          } else if (!proj.piercing) {
            dead = true;
          }
        }
      }

      const hitGround = !isField && proj.y >= ARENA.groundY - 6 && proj.vy > 0;
      if (!dead && hitGround) {
        if (proj.skillId === 'jogo-ember-insects') this.#addLavaPool(owner, proj.x, proj.def.empowered ? 150 : 110, 300);
        if (proj.skillId === 'jogo-maximum-meteor') this.#addLavaPool(owner, proj.x, proj.def.empowered ? 320 : 260, 480, true);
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

  /** 茈第二段: void burst on the struck enemy + a lingering void
   *  zone on the ground (2s, tick damage to enemies standing in it). */
  #purpleSecondStage(owner, target, proj) {
    const zoneX = Math.max(ARENA.minX, Math.min(ARENA.maxX, target.x));
    this.voidZones.push({
      ownerSlot: owner.slot, x: zoneX, radius: 150,
      remainingTicks: 120, nextTickIn: 30,
    });
    this.events.push({
      type: 'purple-burst', slot: owner.slot, x: target.x, y: target.y - 80,
      zoneX,
    });
    if (target.hp > 0) {
      const blocked = CombatSystem.isBlocking(target, owner);
      this.#applyDamage(owner, target, {
        id: 'gojo-hollow-purple-burst', kind: 'ultimate', damage: 300,
        hitstun: 30, blockstun: 18, knockback: 9, launch: -8,
      }, blocked, {
        source: 'ultimate', dir: Math.sign(proj.vx) || owner.facing,
        x: target.x, y: target.y - 80,
      });
    }
  }


  // ---- v2.20 stage props: platforms + interactives -------------------
  // Domain rule: platforms stay solid inside a domain (drawn in
  // domain style client-side); interactives hide and pause (cannot
  // be hit or explode) until the domain ends.
  #propRect(prop, isPlatform) {
    if (isPlatform) return { x: prop.x1, y: prop.y - 30, w: prop.x2 - prop.x1, h: 126 }; // deck + supports
    if (prop.kind === 'sign') return { x: prop.x - 58, y: prop.y - 34, w: 116, h: 68 };
    if (prop.kind === 'car') return { x: prop.x - 130, y: prop.y - 108, w: 260, h: 108 };
    return { x: prop.x - 28, y: prop.y - 68, w: 56, h: 68 }; // barrel / tank
  }

  #damageProp(attacker, prop, isPlatform, damage, source) {
    if (!prop.alive || damage <= 0) return;
    if (!isPlatform && (this.domain || this.courtDomain)) return; // hidden inside a domain
    // Platforms only break to ultimates / domain attacks / explosions.
    if (isPlatform && !['ultimate', 'domain', 'explosion'].includes(source)) return;
    prop.hp -= damage;
    const cx = isPlatform ? (prop.x1 + prop.x2) / 2 : prop.x;
    const cy = isPlatform ? prop.y : prop.y - 40;
    this.events.push({ type: 'prop-hit', propId: prop.id, platform: isPlatform,
      x: cx, y: cy, hp: Math.max(0, Math.round(prop.hp)), maxHp: prop.maxHp });
    if (prop.hp > 0) return;
    prop.alive = false;
    if (isPlatform) {
      this.events.push({ type: 'platform-break', propId: prop.id, kind: prop.kind,
        x: cx, y: prop.y, x1: prop.x1, x2: prop.x2 });
      for (const f of this.fighters) {
        if (f.platformId === prop.id) {
          f.platformId = null;
          f.floorY = ARENA.groundY;
          if (['idle', 'run', 'guard'].includes(f.fsm.state)) f.fsm.transition('jump');
        }
      }
      // A broken car platform also cooks off its car body.
      const car = this.interactives.find((it) => it.platformId === prop.id && it.alive);
      if (car) this.#explodeProp(attacker, car);
    } else if (prop.kind === 'sign') {
      prop.falling = true; prop.vy = 0; prop.hitDone = false;
      this.events.push({ type: 'sign-fall', propId: prop.id, x: prop.x, y: prop.y });
    } else {
      this.#explodeProp(attacker, prop);
    }
  }

  /** Barrel/car/tank explosion: EVERYONE in radius eats it. */
  #explodeProp(attacker, prop) {
    prop.alive = false;
    prop.respawnTicks = 720; // 12s refresh
    this.events.push({ type: 'prop-explosion', propId: prop.id, kind: prop.kind,
      x: prop.x, y: prop.y - 40, radius: prop.radius });
    // The car body going up takes its roof platform with it.
    if (prop.platformId) {
      const pl = this.platforms.find((q) => q.id === prop.platformId);
      if (pl && pl.alive) this.#damageProp(attacker, pl, true, 9999, 'explosion');
    }
    for (const defender of this.fighters) {
      if (defender.active === false || defender.hp <= 0) continue;
      if (CombatSystem.isInvulnerable(defender) || defender.dashInvuln
          || defender.skillInvuln) continue;
      const dist = Math.hypot(defender.x - prop.x, (defender.y - 70) - (prop.y - 40));
      if (dist > prop.radius + 30) continue;
      const blocked = CombatSystem.isBlocking(defender, attacker);
      this.#applyDamage(attacker, defender, {
        id: `prop-${prop.kind}`, damage: prop.damage, hitstun: 30,
        blockstun: 16, knockback: 9, launch: -11,
      }, blocked, { source: 'explosion', dir: Math.sign(defender.x - prop.x) || 1,
        x: prop.x, y: prop.y - 60 });
    }
    // Chain: neighbouring barrels cook off too.
    for (const other of this.interactives) {
      if (other === prop || !other.alive || other.kind === 'sign') continue;
      if (Math.abs(other.x - prop.x) < prop.radius) {
        this.#damageProp(attacker, other, false, 9999, 'explosion');
      }
    }
  }

  #updateStageProps() {
    if (this.phase !== 'fight') return;
    for (const prop of this.interactives) {
      if (prop.falling) {
        if (this.domain || this.courtDomain) continue; // paused/hidden inside a domain
        prop.vy = Math.min(prop.vy + 1.1, 20);
        prop.y += prop.vy;
        if (!prop.hitDone) {
          for (const defender of this.fighters) {
            if (defender.active === false || defender.hp <= 0) continue;
            if (Math.abs(defender.x - prop.x) < prop.radius
                && Math.abs((defender.y - 90) - prop.y) < 70) {
              prop.hitDone = true;
              const blocked = CombatSystem.isBlocking(defender, defender);
              this.#applyDamage(defender, defender, {
                id: 'prop-sign', damage: prop.damage, hitstun: 26,
                blockstun: 14, knockback: 4, launch: -4,
              }, blocked, { source: 'explosion', dir: 1, x: prop.x, y: prop.y });
              break;
            }
          }
        }
        if (prop.y >= ARENA.groundY - 10) {
          prop.y = ARENA.groundY - 10;
          prop.falling = false;
          prop.respawnTicks = 720;
          this.events.push({ type: 'sign-crash', propId: prop.id, x: prop.x, y: prop.y });
        }
        continue;
      }
      if (!prop.alive && prop.respawnTicks > 0 && !this.domain && !this.courtDomain) {
        prop.respawnTicks -= 1;
        if (prop.respawnTicks <= 0) {
          const layout = stageLayout(this.mapId).interactives
            .find((it) => it.id === prop.id);
          prop.alive = true;
          prop.hp = prop.maxHp;
          if (layout) prop.y = layout.y;
          this.events.push({ type: 'prop-respawn', propId: prop.id, x: prop.x, y: prop.y });
        }
      }
    }
  }

  /** Normals / projectiles / AoE hitting props (rect vs point+radius). */
  #hitPropsAt(attacker, x, y, radius, damage, source, box = null) {
    let hitAny = false;
    const overlaps = (rect) => {
      if (box) {
        return box.x < rect.x + rect.w && box.x + box.w > rect.x
          && box.y < rect.y + rect.h && box.y + box.h > rect.y;
      }
      const cx = Math.max(rect.x, Math.min(x, rect.x + rect.w));
      const cy = Math.max(rect.y, Math.min(y, rect.y + rect.h));
      return Math.hypot(x - cx, y - cy) <= radius;
    };
    for (const prop of this.interactives) {
      if (!prop.alive || prop.falling) continue;
      if (overlaps(this.#propRect(prop, false))) {
        this.#damageProp(attacker, prop, false, damage, source);
        hitAny = true;
      }
    }
    if (box || ['domain', 'explosion'].includes(source)) { // projectiles fly over one-way platforms
      for (const pl of this.platforms) {
        if (!pl.alive) continue;
        if (overlaps(this.#propRect(pl, true))) {
          this.#damageProp(attacker, pl, true, damage, source);
          hitAny = true;
        }
      }
    }
    return hitAny;
  }

  #updateVoidZones() {
    if (!this.voidZones.length || this.phase !== 'fight') return;
    const survivors = [];
    for (const zone of this.voidZones) {
      zone.remainingTicks -= 1;
      zone.nextTickIn -= 1;
      const owner = this.fighters[zone.ownerSlot - 1];
      if (zone.nextTickIn <= 0 && owner) {
        zone.nextTickIn = 30;
        for (const foe of this.enemiesOf(owner)) {
          if (foe.hp <= 1 || !foe.grounded) continue;
          if (Math.abs(foe.x - zone.x) > zone.radius) continue;
          const dmg = 18;
          foe.hp = Math.max(1, foe.hp - dmg); // residue never kills
          owner.record.damageDealt += dmg;
          foe.record.damageTaken += dmg;
          this.events.push({
            type: 'void-zone-damage', slot: foe.slot,
            x: foe.x, y: foe.y - 110, damage: dmg, color: '#c77dff',
          });
        }
      }
      if (zone.remainingTicks > 0) survivors.push(zone);
      else this.events.push({ type: 'void-zone-end', x: zone.x });
    }
    this.voidZones = survivors;
  }

  /** Explosion splash: every enemy in radius except the direct-hit one. */
  #explode(proj, owner, alreadyHitSlot) {
    this.#hitPropsAt(owner, proj.x, proj.y, proj.explosionRadius,
      proj.def.damage || 100, proj.def.kind === 'ultimate' ? 'ultimate' : 'explosion');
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

  /** The active 诛伏赐死 court, wherever it lives (main slot when
   *  alone, coexist slot when an enemy domain shares the field). */
  #courtDomain() {
    if (this.domain?.def.id === 'higuruma-deadly-sentencing') return this.domain;
    return this.courtDomain;
  }

  #applyCourtConfiscation() {
    const court = this.#courtDomain();
    if (!court) return;
    const owner = this.fighters[court.ownerSlot - 1];
    if (!owner) return;
    for (const foe of this.enemiesOf(owner)) {
      if (foe.hp > 0 && !foe.domainImmune) {
        foe.status.add('confiscation', {
          sourceId: court.def.id,
          durationTicks: Math.max(60, court.remainingTicks),
        });
        foe.status.add('guaranteed-hit', {
          sourceId: court.def.id,
          durationTicks: Math.max(60, court.remainingTicks),
        });
      }
    }
  }

  /** End one domain without killing a coexisting court/enemy domain. */
  #endDomain(domain, { burnout = false, reason = null } = {}) {
    const isCourt = domain.def.id === 'higuruma-deadly-sentencing';
    if (this.domain === domain) this.domain = null;
    if (this.courtDomain === domain) this.courtDomain = null;
    this.events.push({ type: 'domain-end', slot: domain.ownerSlot,
      ...(reason ? { reason } : {}) });
    if (isCourt) {
      for (const f of this.fighters) f.status.remove('confiscation');
      // Enemy domain still up: its guaranteed-hit mark remains.
      if (!this.domain) this.#clearDomainStatuses();
    } else if (this.#courtDomain()) {
      this.#applyCourtConfiscation(); // court marks restored
    } else {
      this.#clearDomainStatuses();
    }
    if (burnout) this.#applyBurnout(this.fighters[domain.ownerSlot - 1]);
  }

  #clearDomainStatuses() {
    for (const f of this.fighters) {
      f.status.remove('domain');
      f.status.remove('guaranteed-hit');
      f.status.remove('confiscation'); // 诛伏赐死没收随领域解除
    }
  }

  /** Domain actually takes the field (shared by instant domains and
   *  Higuruma's post-cinematic activation). */
  #activateDomain(fighter, def) {
    const coexist = def.id === 'higuruma-deadly-sentencing'
      && this.domain
      && this.fighters[this.domain.ownerSlot - 1]?.teamKey !== fighter.teamKey;
    if (this.domain && !coexist) this.#clearDomainStatuses();
    const domain = {
      ownerSlot: fighter.slot,
      def,
      remainingTicks: def.durationTicks,
      nextTickIn: Math.floor(def.tickInterval / 2),
      trialIn: def.id === 'higuruma-deadly-sentencing' ? 180 : null,
      gainedCharges: [],
    };
    if (coexist) this.courtDomain = domain;
    else this.domain = domain;
    fighter.status.add('domain', {
      sourceId: def.id, durationTicks: def.durationTicks,
    });
    for (const foe of this.enemiesOf(fighter)) {
      // 天与咒缚: the domain cannot detect Toji — no 必中 mark.
      if (foe.hp > 0 && !foe.domainImmune) {
        foe.status.add('guaranteed-hit', {
          sourceId: def.id, durationTicks: def.durationTicks,
        });
        if (def.id === 'higuruma-deadly-sentencing') {
          foe.status.add('confiscation', {
            sourceId: def.id, durationTicks: def.durationTicks,
          });
        }
      }
    }
    this.events.push({
      type: 'domain-start', slot: fighter.slot, skillId: def.id,
      name: def.name, x: fighter.x, y: fighter.y,
    });
    if (def.id === 'higuruma-deadly-sentencing') {
      this.events.push({
        type: 'confiscation', slot: fighter.slot,
        x: fighter.x, y: fighter.y - 120,
      });
      if (coexist) {
        this.events.push({ type: 'domain-coexist', slot: fighter.slot,
          courtSlot: fighter.slot, x: fighter.x, y: fighter.y - 170 });
      }
    }
    if (def.id === 'megumi-shadow-garden') {
      fighter.megumiShadowTicks = def.durationTicks;
      fighter.status.add('shadow-garden', { durationTicks: def.durationTicks });
      this.#spawnShadowClone(fighter, def.durationTicks);
    }
  }

  /** 长动画播完 (不可跳过): courtroom domain activates, fight resumes.
   *  15s domain duration starts here, not during the cinematic. */
  #finishDomainCinematic(skipped) {
    const cine = this.domainCinematic;
    this.domainCinematic = null;
    if (this.phase === 'domain-cinematic') {
      this.phase = 'fight';
      this.phaseTick = 0;
    }
    if (!cine) return;
    const owner = this.fighters[cine.ownerSlot - 1];
    const ev = { type: 'domain-cinematic-end', slot: cine.ownerSlot,
      skillId: cine.def.id, skipped: Boolean(skipped),
      x: owner ? owner.x : ARENA.width / 2, y: owner ? owner.y : 620 };
    if (this._inStep) this.events.push(ev);
    else this.pendingIntroEvents.push(ev);
    if (!owner || owner.hp <= 0) return;
    owner.skillId = null; owner.skillDef = null;
    if (owner.fsm.state === 'skill') owner.fsm.transition('idle');
    this.#activateDomain(owner, cine.def);
  }

  /** 诛伏赐死审判 (every 3s): 罪状≥3 guilty — confiscation continues
   *  and Higuruma gains the Executioner's Sword; below that innocent
   *  — domain ends early and Higuruma burns out. Behaving (no new
   *  charges gained this interval) decays 1 charge after the verdict,
   *  so the defendant can work toward acquittal. Domain-immune
   *  fighters (Toji/Maki) cannot be tried at all. */
  #runTrial(domain, owner) {
    let defendants = this.enemiesOf(owner)
      .filter((f) => f.hp > 0 && !f.domainImmune);
    // 天与咒缚 (Toji/Maki) are immune to confiscation AND the death
    // sentence — but a guilty record still earns Higuruma the sword
    // (ordinary guilty verdict, no seal, no execution).
    const immuneOnly = !defendants.length;
    if (immuneOnly) {
      defendants = this.enemiesOf(owner).filter((f) => f.hp > 0);
      if (!defendants.length) return;
    }
    const defendant = defendants.sort((a, b) =>
      (b.crimeOwner === owner.slot ? b.crimeCharges : 0)
      - (a.crimeOwner === owner.slot ? a.crimeCharges : 0))[0];
    const charges = defendant.crimeOwner === owner.slot
      ? defendant.crimeCharges : 0;
    const guilty = charges >= 3;
    if (immuneOnly && !guilty) return; // cannot try the immune
    this.events.push({
      type: 'trial-verdict', slot: owner.slot,
      defenderSlot: defendant.slot, charges, guilty,
      x: defendant.x, y: defendant.y - 130,
    });
    if (!guilty) {
      this.#endDomain(domain, { burnout: true, reason: 'innocent' });
      return;
    }
    // 死刑: small chance on a guilty verdict — 罪状满5时15%, 有罪时
    // 10%. Direct execution (guard/infinity do not apply; Nobara's
    // undying will still saves her at 1HP, invulnerability downgrades
    // to an ordinary guilty verdict). Immune fighters never roll.
    const deathChance = charges >= 5 ? 0.15 : 0.10;
    if (!immuneOnly && !defendant.domainImmune
      && defendant.invulnTicks <= 0 && !defendant.skillInvuln
      && this.deathRoll() < deathChance) {
      owner.executionerSword = true;
      owner.status.add('executioner-sword', { durationTicks: 999999 });
      this.slowmoTicks = Math.max(this.slowmoTicks, 55);
      this.events.push({
        type: 'death-sentence', slot: owner.slot,
        defenderSlot: defendant.slot, charges, chance: deathChance,
        x: defendant.x, y: defendant.y - 150,
        ownerX: owner.x, ownerY: owner.y,
      });
      this.#applyDamage(owner, defendant, {
        id: 'death-sentence', damage: 99999,
        hitstun: 60, blockstun: 60, knockback: 0, launch: 0,
      }, false, {
        source: 'domain', dir: defendant.x > owner.x ? 1 : -1,
        x: defendant.x, y: defendant.y - 110,
      });
      domain.gainedCharges = [];
      return;
    }
    owner.executionerSword = true;
    owner.status.add('executioner-sword', { durationTicks: 999999 });
    for (const foe of defendants) {
      if (foe.domainImmune) continue;
      foe.status.add('confiscation', {
        sourceId: domain.def.id,
        durationTicks: Math.max(60, domain.remainingTicks),
      });
    }
    this.events.push({ type: 'executioner-sword', slot: owner.slot,
      charges, x: owner.x, y: owner.y - 130 });
    // Counterplay decay for the next trial.
    const gained = domain.gainedCharges || [];
    for (const foe of defendants) {
      if (!gained.includes(foe.slot) && foe.crimeOwner === owner.slot
        && foe.crimeCharges > 0) {
        foe.crimeCharges -= 1;
        if (foe.crimeCharges <= 0) {
          foe.crimeCharges = 0; foe.crimeOwner = null;
          foe.status.remove('crime-charge');
        } else {
          foe.status.setStacks('crime-charge', foe.crimeCharges, 999999);
        }
        this.events.push({ type: 'crime-decay', slot: foe.slot,
          charges: foe.crimeCharges, x: foe.x, y: foe.y - 120 });
      }
    }
    domain.gainedCharges = [];
  }

  #applyBurnout(fighter) {
    if (!fighter || fighter.hp <= 0) return;
    const rules = DOMAIN_RULES[fighter.characterId] || DOMAIN_RULES.default;
    fighter.status.add('technique-burnout', {
      sourceId: 'domain-end', durationTicks: rules.burnoutTicks,
    });
    this.events.push({ type: 'technique-burnout', slot: fighter.slot });
  }


  // ---- 三人机制: 真人刻印/分身 漏瑚熔岩 羂索咒灵 + 领域攻击 ----
  #domainTickDamage(domain, defender) {
    // 鹿紫云无领域无法对撞必吃必中; 幻兽琥珀肉身硬抗 tick 减半.
    let dmg = domain.def.tickDamage;
    if (defender.characterId === 'kashimo' && defender.awakeningTicks > 0) dmg = Math.ceil(dmg / 2);
    // 七海加班模式硬抗领域必中: tick减半 (无领域必吃, 但不白吃).
    if (defender.characterId === 'nanami' && defender.nanamiFormTicks > 0) dmg = Math.ceil(dmg / 2);
    return dmg;
  }
  #inEnemyLava(fighter) {
    // Domain-born lava is a domain negative effect: Toji ignores it.
    // Normal-skill lava pools still burn/slow him (physical terrain).
    return fighter.grounded && this.lavaPools.some((pl) => !(pl.fromDomain && fighter.domainImmune) && Math.abs(fighter.y - (pl.y ?? ARENA.groundY)) < 12 && pl.ownerSlot !== fighter.slot
      && this.fighters[pl.ownerSlot - 1]?.teamKey !== fighter.teamKey
      && Math.abs(fighter.x - pl.x) < pl.radius);
  }
  #consumeHeat(fighter) {
    const heat = fighter.status.get('heat')?.stackCount || 0;
    if (heat >= 5) { fighter.status.remove('heat'); return true; }
    return false;
  }
  #jogoEmpower(fighter, def) {
    return this.#consumeHeat(fighter)
      ? { ...def, damage: Math.round(def.damage * 1.3), empowered: true } : def;
  }
  #addLavaPool(owner, x, radius, lifeTicks, lake = false, y = null, fromDomain = false) {
    const cx = Math.max(ARENA.minX, Math.min(ARENA.maxX, x));
    const existing = this.lavaPools.find((pl) => pl.ownerSlot === owner.slot && Math.abs(pl.x - cx) < 90);
    if (existing) { // 叠加扩大
      existing.radius = Math.min(340, existing.radius + radius * 0.35);
      existing.remainingTicks = Math.max(existing.remainingTicks, lifeTicks);
      existing.lake = existing.lake || lake;
    } else {
      this.lavaPools.push({ ownerSlot: owner.slot, x: cx, radius,
        y: y ?? (owner.grounded ? owner.y : ARENA.groundY),
        remainingTicks: lifeTicks, nextTickIn: 20, lake, eruptIn: 130,
        fromDomain });
    }
    this.events.push({ type: 'lava-pool', slot: owner.slot, x: cx, radius });
  }
  #updateLavaPools() {
    if (this.phase !== 'fight') return;
    this.lavaPools = this.lavaPools.filter((pl) => (pl.remainingTicks -= 1) > 0);
    for (const pl of this.lavaPools) {
      const owner = this.fighters[pl.ownerSlot - 1];
      if (!owner) continue;
      pl.nextTickIn -= 1;
      if (pl.lake) { pl.eruptIn -= 1;
        if (pl.eruptIn <= 0) { pl.eruptIn = 140;
          this.pendingEruptions.push({ ownerSlot: pl.ownerSlot,
            x: pl.x + (Math.random() * 2 - 1) * pl.radius * 0.6,
            delayTicks: 24, damage: 80, radius: 95, kind: 'magma-pillar' });
        } }
      if (pl.nextTickIn > 0) continue;
      pl.nextTickIn = 30;
      for (const foe of this.enemiesOf(owner)) {
        if (pl.fromDomain && foe.domainImmune) continue;
        if (foe.hp > 0 && foe.grounded && Math.abs(foe.y - (pl.y ?? ARENA.groundY)) < 12 && Math.abs(foe.x - pl.x) < pl.radius
          && foe.invulnTicks <= 0) {
          foe.hp = Math.max(1, foe.hp - 17); // 灼伤不致死 (v2.32 14->17)
          foe.postureIdleTicks = 0;
          this.events.push({ type: 'lava-burn', slot: owner.slot, x: foe.x, y: foe.y - 20, damage: 17 });
        }
      }
      if (owner.hp > 0 && owner.grounded && Math.abs(owner.y - (pl.y ?? ARENA.groundY)) < 12 && Math.abs(owner.x - pl.x) < pl.radius) {
        owner.status.add('heat', { durationTicks: 600 }); // 站池回热量
      }
    }
  }
  #spawnSummon(owner, kind, x, hp, lifeTicks, spiritType = null, opts = {}) {
    this.summonSeq += 1;
    const sm = { id: this.summonSeq, ownerSlot: owner.slot, kind, spiritType,
      x: Math.max(ARENA.minX, Math.min(ARENA.maxX, x)),
      y: opts.y ?? ARENA.groundY,
      hp, maxHp: hp, lifeTicks, attackCd: opts.attackCd ?? 40,
      focus: false, hostileAll: Boolean(opts.hostileAll),
      facing: opts.facing || owner.facing, targetSlot: opts.targetSlot || null,
      vx: 0, vy: 0, hopPhase: Math.random() * 6.28,
      // Presentation-only animation clocks (shadow-rise entrance +
      // attack keyframes); no gameplay effect.
      ageTicks: 0, attackAnimTicks: 0 };
    this.summons.push(sm);
    this.events.push({ type: 'summon-spawn', slot: owner.slot, kind, spiritType, x: sm.x, y: sm.y });
    return sm;
  }
  #damageSummon(attacker, sm, damage) {
    if (['rabbits', 'round-deer', 'max-elephant', 'garuda-bind', 'straw-doll']
      .includes(sm.kind)) return; // presentation entities, not targets
    // 魔虚罗适应: 35% damage reduction, wheel keeps turning.
    if (sm.kind === 'mahoraga') damage = Math.round(damage * 0.65);
    sm.hp -= damage;
    this.events.push({ type: 'summon-hit', slot: sm.ownerSlot, kind: sm.kind, x: sm.x, y: sm.y - 70, damage: Math.round(damage) });
    if (sm.hp <= 0) this.#killSummon(sm, true);
  }
  #killSummon(sm, exploded) {
    this.summons = this.summons.filter((m) => m !== sm);
    const owner = this.fighters[sm.ownerSlot - 1];
    this.events.push({ type: 'summon-down', slot: sm.ownerSlot, kind: sm.kind, spiritType: sm.spiritType, x: sm.x, y: sm.y - 60 });
    if (!exploded || !owner) return;
    // Shikigami dissolve into shadow — no explosion (except straw doll).
    if (['divine-dog', 'nue', 'shadow-clone', 'mahoraga', 'rabbits',
      'round-deer', 'max-elephant', 'garuda-bind'].includes(sm.kind)) {
      this.events.push({ type: 'shikigami-down', slot: sm.ownerSlot,
        kind: sm.kind, x: sm.x, y: sm.y - 70 });
      return;
    }
    const radius = sm.kind === 'kenjaku-spirit' && sm.spiritType === 'multi-eye' ? 190
      : sm.kind === 'transfigured' ? 175 : sm.kind === 'straw-doll' ? 160 : 150;
    const damage = sm.kind === 'transfigured' ? 260
      : sm.kind === 'mahito-clone' ? 180 : sm.kind === 'straw-doll' ? 125 : 150;
    for (const foe of this.enemiesOf(owner)) {
      if (foe.hp > 0 && Math.abs(foe.x - sm.x) < radius && Math.abs(foe.y - sm.y) < 190) {
        const blocked = CombatSystem.isBlocking(foe, owner);
        this.#applyDamage(owner, foe, { id: `${sm.kind}-burst`, damage,
          hitstun: 28, blockstun: 14, knockback: 7, launch: -7 }, blocked,
          { source: 'melee-skill', x: foe.x, y: foe.y - 80 });
      }
    }
  }
  #updateSummons() {
    if (this.phase !== 'fight') return;
    for (const sm of [...this.summons]) {
      const owner = this.fighters[sm.ownerSlot - 1];
      if (!owner || owner.hp <= 0) { this.summons = this.summons.filter((m) => m !== sm); continue; }
      sm.ageTicks = (sm.ageTicks || 0) + 1;
      if (sm.attackAnimTicks > 0) sm.attackAnimTicks -= 1;
      sm.lifeTicks -= 1;
      if (sm.lifeTicks <= 0) { this.#killSummon(sm, sm.kind === 'transfigured'); continue; }
      if (sm.kind === 'mahito-clone') continue; // 假身停留
      if (sm.kind === 'rabbits') {
        sm.hopPhase += 0.35;
        sm.x += Math.sin(sm.hopPhase * 0.7) * 2.2;
        sm.y = ARENA.groundY - Math.abs(Math.sin(sm.hopPhase)) * 26;
        continue;
      }
      if (sm.kind === 'round-deer') {
        const tx = owner.x - owner.facing * 95;
        sm.x += (tx - sm.x) * 0.06; sm.y = owner.y;
        continue;
      }
      if (sm.kind === 'max-elephant') { sm.y = owner.y; continue; }
      if (sm.kind === 'garuda-bind') {
        const target = this.fighters[sm.targetSlot - 1];
        if (target) { sm.x = target.x; sm.y = target.y; }
        continue;
      }
      if (sm.kind === 'straw-doll') {
        if (sm.lifeTicks <= 1) this.#killSummon(sm, true);
        continue;
      }
      if (['divine-dog', 'nue', 'shadow-clone', 'mahoraga'].includes(sm.kind)) {
        this.#updateShikigami(sm, owner);
        continue;
      }
      const foe = this.nearestEnemy(owner, sm.x, sm.y);
      if (!foe || foe.hp <= 0) continue;
      if (sm.attackCd > 0) sm.attackCd -= 1;
      const dist = foe.x - sm.x;
      const focusBoost = owner.focusTicks > 0 ? 1.7 : 1;
      const speed = (sm.kind === 'transfigured' ? 3.4
        : sm.spiritType === 'mask' ? 4.4 : sm.spiritType === 'multi-eye' ? 3.8 : 2.6) * focusBoost;
      const range = sm.spiritType === 'eye' ? 340 : sm.spiritType === 'eel' ? 210 : 78;
      if (Math.abs(dist) > range) sm.x += Math.sign(dist) * speed;
      sm.x = Math.max(ARENA.minX, Math.min(ARENA.maxX, sm.x));
      sm.y += ((sm.spiritType === 'eye' ? ARENA.groundY - 130 : ARENA.groundY) - sm.y) * 0.1;
      if (sm.attackCd <= 0 && Math.abs(dist) <= range + 30 && Math.abs(foe.y - sm.y) < 200) {
        sm.attackCd = sm.spiritType === 'eye' ? 95 : 62;
        const dmg = sm.kind === 'transfigured' ? 55
          : sm.spiritType === 'eye' ? 70 : sm.spiritType === 'eel' ? 45
          : sm.spiritType === 'mask' ? 85 : 40;
        const blocked = CombatSystem.isBlocking(foe, owner);
        this.#applyDamage(owner, foe, { id: `${sm.kind}-${sm.spiritType || 'bite'}`, damage: dmg,
          hitstun: 20, blockstun: 10, knockback: 3, launch: 0 }, blocked,
          { source: 'melee-skill', x: foe.x, y: foe.y - 90 });
        if (sm.spiritType === 'eel' && foe.hp > 0) foe.status.add('slow', { durationTicks: 150 });
        if (sm.kind === 'kenjaku-spirit') owner.status.add('spirit-stock', { durationTicks: 900 });
        this.events.push({ type: 'summon-attack', slot: owner.slot, kind: sm.kind,
          spiritType: sm.spiritType, x: sm.x, y: sm.y - 80, targetX: foe.x, targetY: foe.y - 90 });
        if (sm.spiritType === 'multi-eye' && Math.abs(dist) < 95) this.#killSummon(sm, true);
      }
    }
  }
  /** 式神独立AI: 玉犬撕咬 / 鵺雷电麻痹 / 影分身拳击 / 魔虚罗打全场.
   *  Megumi keeps moving/attacking meanwhile (server entities). */
  #updateShikigami(sm, owner) {
    const inGarden = owner.megumiShadowTicks > 0
      || (this.domain && this.domain.ownerSlot === owner.slot);
    const buff = inGarden && sm.kind !== 'mahoraga' ? 1.3 : 1;
    let target = null;
    if (sm.kind === 'mahoraga') {
      // 不可控: nearest living fighter on the field, owner included.
      target = this.fighters
        .filter((f) => f.active !== false && f.hp > 0)
        .sort((a, b) => Math.abs(a.x - sm.x) - Math.abs(b.x - sm.x))[0];
    } else {
      target = this.nearestEnemy(owner, sm.x, sm.y);
    }
    if (!target || target.hp <= 0) return;
    if (sm.attackCd > 0) sm.attackCd -= 1;
    const dist = target.x - sm.x;
    sm.facing = dist >= 0 ? 1 : -1;
    const spec = {
      'divine-dog': { speed: 4.6, range: 84, dmg: 58, cd: 58, y: ARENA.groundY },
      nue: { speed: 3.6, range: 300, dmg: 62, cd: 92, y: ARENA.groundY - 200 },
      'shadow-clone': { speed: 4.2, range: 80, dmg: 44, cd: 68, y: ARENA.groundY },
      mahoraga: { speed: 3.3, range: 108, dmg: 95, cd: 72, y: ARENA.groundY },
    }[sm.kind];
    if (Math.abs(dist) > spec.range) sm.x += Math.sign(dist) * spec.speed * buff;
    sm.x = Math.max(ARENA.minX, Math.min(ARENA.maxX, sm.x));
    sm.y += ((sm.kind === 'nue' ? target.y - 200 : spec.y) - sm.y) * 0.08;
    if (sm.attackCd > 0 || Math.abs(dist) > spec.range + 34) return;
    if (Math.abs(target.y - sm.y) > 260 && sm.kind !== 'nue') return;
    sm.attackCd = Math.round(spec.cd / buff);
    sm.attackAnimTicks = 22; // bite/bolt/slash keyframe window
    const dmg = Math.round(spec.dmg * buff);
    this.events.push({ type: 'shikigami-attack', slot: owner.slot,
      kind: sm.kind, x: sm.x, y: sm.y - 80,
      targetX: target.x, targetY: target.y - 90, targetSlot: target.slot });
    if (sm.kind === 'mahoraga' && target === owner) {
      // 魔虚罗打主人: direct damage (guard halves), no combo credit.
      if (target.invulnTicks > 0 || target.substitutionInvulnTicks > 0) return;
      const guarding = target.input.down
        && ['guard', 'blockstun'].includes(target.fsm.state);
      const dealt = guarding ? Math.round(dmg * 0.18) : dmg;
      target.hp = Math.max(0, target.hp - dealt);
      target.record.damageTaken += dealt;
      this.events.push({ type: 'hit', attackerSlot: owner.slot,
        defenderSlot: target.slot, attackId: 'shikigami-mahoraga',
        skillId: 'shikigami-mahoraga', x: target.x, y: target.y - 90,
        damage: dealt, backAttack: false, comboCount: 0,
        comboDamage: dealt, launched: false, armored: false });
      target.postureIdleTicks = 0;
      if (!guarding && target.hp > 0) {
        target.stunTicks = 30; target.vx = sm.facing * 8;
        target.fsm.transition(target.grounded ? 'hitstun' : 'launched');
      }
      if (target.hp <= 0 && !this.#tryUndying(target)) {
        this.#onFighterDown(this.nearestEnemy(target) || target, target);
      }
      return;
    }
    const blocked = CombatSystem.isBlocking(target, owner);
    this.#applyDamage(owner, target, {
      id: `shikigami-${sm.kind}`, kind: 'skill1', damage: dmg,
      hitstun: sm.kind === 'nue' ? 34 : 24, blockstun: 12,
      knockback: sm.kind === 'mahoraga' ? 10 : 5,
      launch: sm.kind === 'mahoraga' ? -8 : sm.kind === 'divine-dog' ? -4 : 0,
    }, blocked, { source: 'melee-skill', dir: sm.facing,
      x: target.x, y: target.y - 90 });
    if (sm.kind === 'nue' && !blocked && target.hp > 0) {
      target.status.add('paralysis', { durationTicks: 100 });
      this.events.push({ type: 'nue-paralysis', slot: owner.slot,
        defenderSlot: target.slot, x: target.x, y: target.y - 110 });
    }
  }

  #detonateSoulMarks(fighter, why) {
    for (const foe of this.enemiesOf(fighter)) {
      if (foe.hp <= 0 || !foe.soulMarks) continue;
      const marks = foe.soulMarks; foe.soulMarks = 0;
      this.events.push({ type: 'soul-detonate', slot: fighter.slot, marks, why, x: foe.x, y: foe.y - 100 });
      const blocked = CombatSystem.isBlocking(foe, fighter);
      this.#applyDamage(fighter, foe, { id: 'mahito-soul-detonate', kind: 'ultimate',
        damage: marks * 140, hitstun: 34, blockstun: 18, knockback: 9, launch: -9 },
        blocked, { source: 'ultimate', x: foe.x, y: foe.y - 100 });
    }
  }
  /** 乙骨复制二段释放: 储存技能以强化版打出（+40%，领域内 +70%）。 */
  #releaseCopy(fighter) {
    const stored = fighter.storedCopy;
    if (!stored) return false;
    if (!fighter.energy.canSpend(20)) {
      this.events.push({ type: 'skill-denied', slot: fighter.slot,
        kind: 'special', reason: 'energy' });
      return true; // 储存保留，蓝够再放
    }
    fighter.energy.spend(20);
    fighter.storedCopy = null;
    const foeKit = CHARACTER_SKILLS[stored.characterId];
    const copied = Object.values(foeKit).find((sk) => sk.id === stored.skillId);
    if (!copied) return true;
    const boost = this.domain && this.domain.ownerSlot === fighter.slot ? 1.7 : 1.4;
    this.events.push({ type: 'copy-release', slot: fighter.slot,
      copiedName: copied.name, boost, x: fighter.x, y: fighter.y });
    this.events.push({ type: 'copy-skill', slot: fighter.slot,
      copiedName: copied.name, x: fighter.x, y: fighter.y });
    if (copied.id === 'nanami-rubble') {
      const foe = this.nearestEnemy(fighter);
      this.pendingEruptions.push({ ownerSlot: fighter.slot,
        characterId: 'nanami', kind: 'rubble-wall',
        x: foe ? foe.x : fighter.x + fighter.facing * 260,
        delayTicks: 30, damage: Math.round(copied.damage * boost),
        radius: 155, hitstun: copied.hitstun, blockstun: copied.blockstun,
        knockback: copied.knockback, launch: copied.launch });
      this.events.push({ type: 'rubble-warn', slot: fighter.slot,
        x: foe ? foe.x : fighter.x, y: ARENA.groundY });
    } else if (copied.id === 'megumi-divine-dog') {
      this.#spawnSummon(fighter, 'divine-dog',
        fighter.x + fighter.facing * 80, 520, 720);
    } else if (copied.id === 'megumi-nue') {
      this.#spawnSummon(fighter, 'nue', fighter.x + fighter.facing * 60,
        460, 660, null, { y: ARENA.groundY - 200 });
    } else if (copied.id === 'nobara-nails') {
      this.#spawnNails(fighter, copied.damage, boost);
    } else if (copied.id === 'nobara-hairpin') {
      this.#detonateNails(fighter, copied.damage, boost);
    } else if (copied.type === 'projectile' && copied.projectile.crossSlash) {
      this.#spawnCrossSlash(fighter, {
        ...copied, damage: Math.round(copied.damage * boost),
      });
    } else if (copied.type === 'projectile') {
      this.projectileSeq += 1;
      const proj = copied.projectile;
      this.projectiles.push({
        id: this.projectileSeq, ownerSlot: fighter.slot,
        skillId: copied.id, effect: copied.effect, kind: 'special',
        def: proj.cleaveSequence
          ? { ...copied, damage: Math.round(proj.cleaveSequence.perSlash * boost) }
          : { ...copied, damage: Math.round(copied.damage * boost) },
        x: fighter.x + fighter.facing * 46, y: fighter.y - (proj.spawnHeight || 100),
        vx: fighter.facing * proj.speed, vy: 0, speed: proj.speed,
        radius: proj.radius, gravity: proj.gravity || 0,
        lifeTicks: proj.lifeTicks, damage: Math.round(copied.damage * boost),
        hitstun: copied.hitstun, blockstun: copied.blockstun,
        knockback: copied.knockback, launch: copied.launch,
        piercing: !!proj.piercing, homing: !!proj.homing,
        homingTurn: proj.homingTurn || 0, hasHit: false, ageTicks: 0,
        state: 'projectile', lingerTicks: 0, reserved: false,
        pullRadius: proj.pullRadius || 0, pullStrength: proj.pullStrength || 0,
        pushRadius: proj.pushRadius || 0, pushStrength: proj.pushStrength || 0,
        explosionRadius: proj.explosionRadius || 0,
        hitSlots: [], delayTicks: 0,
      });
    } else {
      // Copied dash skills keep their dash (天逆鉾/星怒重拳/释魂一闪).
      if (['toji-inverted-spear', 'yuki-star-punch', 'maki-soul-flash']
        .includes(copied.id)) {
        const fromX = fighter.x;
        fighter.x = Math.max(ARENA.minX, Math.min(ARENA.maxX,
          fighter.x + fighter.facing * (copied.dashDistance || 170)));
        this.events.push({ type: 'toji-dash', slot: fighter.slot,
          skillId: copied.id, fromX, x: fighter.x, y: fighter.y,
          facing: fighter.facing });
      }
      const foe = this.nearestEnemy(fighter);
      if (foe && Math.abs(foe.x - fighter.x) < 280 && foe.hp > 0) {
        const blocked = CombatSystem.isBlocking(foe, fighter);
        // Copied 游云连击 lands as one combined heavy hit.
        const base = copied.id === 'maki-playful-cloud'
          ? copied.damage * 3 : (copied.damage || 150);
        this.#applyDamage(fighter, foe,
          { ...copied, damage: Math.round(base * boost),
            trueDamage: Math.round((copied.trueDamage || 0) * boost) },
          blocked, { source: 'melee-skill', skillId: copied.id });
        if (copied.guardBreak && blocked && foe.hp > 0) {
          this.#guardBreak(fighter, foe, foe.x, foe.y - 90, 'star-rage');
        }
      }
    }
    return true;
  }

  #tryMechanicRecast(fighter, def) {
    const done = (type, extra = {}) => {
      this.events.push({ type, slot: fighter.slot, x: fighter.x, y: fighter.y, ...extra });
      fighter.fsm.transition(fighter.grounded ? 'idle' : 'jump');
      return true;
    };
    if (def.id === 'yuta-copy' && fighter.storedCopy) {
      this.#releaseCopy(fighter);
      return done('copy-release-cast', { x: fighter.x, y: fighter.y });
    }
    if (def.id === 'mahito-transfigured-human') {
      const clone = this.summons.find((m) => m.ownerSlot === fighter.slot && m.kind === 'mahito-clone');
      if (!clone) return false;
      const fx = fighter.x; const fy = fighter.y;
      fighter.x = clone.x; fighter.y = clone.y;
      this.summons = this.summons.filter((m) => m !== clone);
      fighter.invulnTicks = Math.max(fighter.invulnTicks, 6);
      return done('clone-swap', { fromX: fx, fromY: fy, x: fighter.x });
    }
    if (def.id === 'mahito-soul-multiplicity') {
      const tr = this.summons.find((m) => m.ownerSlot === fighter.slot && m.kind === 'transfigured');
      if (!tr) return false;
      this.#killSummon(tr, true);
      return done('transfigured-detonate');
    }
    if (def.id === 'kenjaku-cursed-spirit') {
      const spirits = this.summons.filter((m) => m.ownerSlot === fighter.slot && m.kind === 'kenjaku-spirit');
      if (!spirits.length) return false;
      if (fighter.focusTicks > 0) { // 集火中再按 = 引爆全部
        fighter.focusTicks = 0;
        for (const sm of [...spirits]) this.#killSummon(sm, true);
        fighter.status.add('spirit-stock', { durationTicks: 900 });
        return done('spirit-detonate-all');
      }
      return false; // 首次集火走正常施法
    }
    if (def.id === 'yuji-blood-edge') {
      // 血刃二段引爆: 飞行中再按 I，血刃原地血爆（免 CD 免蓝）。
      const blade = this.projectiles.find((pr) => pr.ownerSlot === fighter.slot
        && pr.skillId === 'yuji-blood-edge' && pr.state === 'projectile');
      if (!blade) return false;
      this.projectiles = this.projectiles.filter((pr) => pr !== blade);
      const det = def.projectile.bloodDetonate || { radius: 175, damage: 140 };
      for (const foe of this.enemiesOf(fighter)) {
        if (foe.hp <= 0 || foe.dashInvuln || foe.skillInvuln) continue;
        if (Math.hypot(foe.x - blade.x, (foe.y - 80) - blade.y) > det.radius) continue;
        const blockedD = CombatSystem.isBlocking(foe, fighter);
        this.#applyDamage(fighter, foe, {
          id: 'yuji-blood-detonate', kind: 'skill2', damage: det.damage,
          hitstun: 30, blockstun: 15, knockback: 9, launch: -9,
        }, blockedD, { source: 'projectile',
          dir: foe.x >= blade.x ? 1 : -1, x: blade.x, y: blade.y });
      }
      this.#hitPropsAt(fighter, blade.x, blade.y, det.radius, det.damage, 'projectile');
      return done('blood-detonate', { x: blade.x, y: blade.y, radius: det.radius });
    }
    if (def.id === 'mahito-instant-spirit' && fighter.mahitoFormTicks > 0) {
      fighter.mahitoFormTicks = 0;
      this.#detonateSoulMarks(fighter, 'recast');
      return done('soul-detonate-cast');
    }
    return false;
  }
  #executeMechanic(fighter, def) {
    const foe = this.nearestEnemy(fighter);
    switch (def.id) {
      case 'mahito-transfigured-human': { // 多重魂・拔体分身
        this.summons = this.summons.filter((m) => !(m.ownerSlot === fighter.slot && m.kind === 'mahito-clone'));
        this.#spawnSummon(fighter, 'mahito-clone', fighter.x + fighter.facing * 90, 420, 720);
        break;
      }
      case 'mahito-soul-multiplicity': // 改造人放出
        this.#spawnSummon(fighter, 'transfigured', fighter.x + fighter.facing * 70, 520, 780);
        break;
      case 'mahito-instant-spirit': // 遍杀即灵体变身8s
        fighter.mahitoFormTicks = 480;
        fighter.status.add('attack-up', { durationTicks: 480, stacks: 2 });
        this.events.push({ type: 'mahito-form', slot: fighter.slot, x: fighter.x, y: fighter.y });
        this.#scheduleUltimateStages(fighter, fighter,
          { id: 'mahito-instant-spirit', kind: 'ultimate' }, false, true);
        break;
      case 'jogo-magma-fist': { // 地底喷发: 敌人脚下延迟柱+池
        const empowered = this.#consumeHeat(fighter);
        this.pendingEruptions.push({ ownerSlot: fighter.slot,
          x: foe ? foe.x : fighter.x + fighter.facing * 220, delayTicks: 30,
          damage: empowered ? 355 : 275, radius: empowered ? 195 : 165,
          kind: 'magma-pillar', leavePool: empowered ? 220 : 175 });
        this.events.push({ type: 'eruption-warn', slot: fighter.slot, x: foe ? foe.x : fighter.x, y: ARENA.groundY });
        break;
      }
      case 'kenjaku-gravity-wave': { // 咒灵轮换召唤 max2
        const types = ['eye', 'eel', 'mask', 'multi-eye'];
        const type = types[fighter.spiritIndex % 4]; fighter.spiritIndex += 1;
        const mine = this.summons.filter((m) => m.ownerSlot === fighter.slot && m.kind === 'kenjaku-spirit');
        if (mine.length >= 2) this.#killSummon(mine[0], false);
        this.#spawnSummon(fighter, 'kenjaku-spirit',
          fighter.x + fighter.facing * 80, type === 'mask' ? 460 : 340, 900, type);
        break;
      }
      case 'kenjaku-cursed-spirit': // 集火
        fighter.focusTicks = 300;
        this.events.push({ type: 'spirit-focus', slot: fighter.slot, x: fighter.x, y: fighter.y - 100 });
        break;
      case 'kenjaku-uzumaki': { // 重力切换
        if (foe && foe.hp > 0 && Math.abs(foe.x - fighter.x) < 520) {
          foe.gravityState = foe.lastGravityState === 'float' ? 'press' : 'float';
          foe.lastGravityState = foe.gravityState;
          foe.gravityTicks = 270; // 4.5s (v2.24.2, was 8s)
          if (foe.gravityState === 'float' && foe.grounded) { foe.vy = -7; foe.fsm.transition('jump'); }
          this.events.push({ type: 'gravity-switch', slot: fighter.slot,
            defenderSlot: foe.slot, state: foe.gravityState, x: foe.x, y: foe.y - 110 });
          const blocked = CombatSystem.isBlocking(foe, fighter);
          this.#applyDamage(fighter, foe, def, blocked,
            { source: 'melee-skill', x: foe.x, y: foe.y - 100 });
        }
        break;
      }
      case 'nanami-rubble': { // 瓦落瓦落: delayed rubble eruption
        this.pendingEruptions.push({ ownerSlot: fighter.slot,
          characterId: 'nanami', kind: 'rubble-wall',
          x: foe ? foe.x : fighter.x + fighter.facing * 260,
          delayTicks: 30, damage: def.damage, radius: 155,
          hitstun: def.hitstun, blockstun: def.blockstun,
          knockback: def.knockback, launch: def.launch });
        this.events.push({ type: 'rubble-warn', slot: fighter.slot,
          x: foe ? foe.x : fighter.x, y: ARENA.groundY });
        break;
      }
      case 'megumi-divine-dog':
        this.summons = this.summons.filter((m) => !(m.ownerSlot === fighter.slot && m.kind === 'divine-dog'));
        this.#spawnSummon(fighter, 'divine-dog', fighter.x + fighter.facing * 80, 520, 720);
        break;
      case 'megumi-nue':
        this.summons = this.summons.filter((m) => !(m.ownerSlot === fighter.slot && m.kind === 'nue'));
        this.#spawnSummon(fighter, 'nue', fighter.x + fighter.facing * 60, 460, 660, null,
          { y: ARENA.groundY - 200 });
        break;
      case 'megumi-mahoraga': {
        this.summons = this.summons.filter((m) => m.kind !== 'mahoraga');
        const mh = this.#spawnSummon(fighter, 'mahoraga',
          fighter.x + fighter.facing * 150, 1800, 720, null,
          { hostileAll: true, attackCd: 55 });
        this.events.push({ type: 'mahoraga-summon', slot: fighter.slot,
          x: mh.x, y: mh.y });
        this.#scheduleUltimateStages(fighter, fighter,
          { id: 'megumi-mahoraga', kind: 'ultimate' }, false, true);
        break;
      }
      case 'nobara-nails':
        this.#spawnNails(fighter, def.damage, 1);
        break;
      case 'nobara-hairpin':
        this.#detonateNails(fighter, def.damage, 1);
        break;
      case 'nobara-resonance': {
        const target = this.enemiesOf(fighter)
          .filter((f) => f.hp > 0 && f.nailMarks > 0 && f.nailMarkOwner === fighter.slot)
          .sort((a, b) => b.nailMarks - a.nailMarks)[0];
        if (!target) {
          this.events.push({ type: 'resonance-whiff', slot: fighter.slot,
            x: fighter.x, y: fighter.y - 110 });
          break;
        }
        const dmg = def.damage + target.nailMarks * 35;
        this.events.push({ type: 'resonance', slot: fighter.slot,
          defenderSlot: target.slot, marks: target.nailMarks,
          x: target.x, y: target.y - 100 });
        // 共鸣无视距离与普通格挡.
        this.#applyDamage(fighter, target, { id: 'nobara-resonance-hit',
          kind: 'special', damage: dmg, hitstun: 36, blockstun: 18,
          knockback: 7, launch: -7 }, false,
          { source: 'melee-skill', x: target.x, y: target.y - 100 });
        break;
      }
      case 'nobara-ult-resonance': {
        const target = this.enemiesOf(fighter)
          .filter((f) => f.hp > 0)
          .sort((a, b) => (b.nailMarks || 0) - (a.nailMarks || 0))[0];
        if (!target) break;
        const marks = target.nailMarkOwner === fighter.slot ? target.nailMarks : 0;
        target.nailMarks = 0; target.status.remove('nail-mark');
        const total = def.damage + marks * 105;
        const chunks = Math.max(3, marks + 2);
        this.pendingResonance.push({ ownerSlot: fighter.slot,
          targetSlot: target.slot, remaining: chunks,
          perChunk: Math.ceil(total / chunks), wait: 6, interval: 12,
          marks, stage: 0, total: chunks });
        this.events.push({ type: 'ult-resonance', slot: fighter.slot,
          defenderSlot: target.slot, marks, total,
          x: target.x, y: target.y - 110 });
        this.#scheduleUltimateStages(fighter, target,
          { id: 'nobara-ult-resonance', kind: 'ultimate' }, false);
        break;
      }
      case 'yuki-garuda-bind': {
        if (!foe || foe.hp <= 0 || Math.abs(foe.x - fighter.x) > 650) {
          this.events.push({ type: 'garuda-bind-whiff', slot: fighter.slot,
            x: fighter.x, y: fighter.y - 110 });
          break;
        }
        this.#spawnSummon(fighter, 'garuda-bind', foe.x, 9999, 78, null,
          { y: foe.y, attackCd: 9999, targetSlot: foe.slot });
        const blockedB = CombatSystem.isBlocking(foe, fighter);
        const res = this.#applyDamage(fighter, foe, { id: 'yuki-garuda-bind-hit',
          kind: 'special', damage: def.damage, hitstun: 72, blockstun: 16,
          knockback: 0, launch: 0 }, blockedB,
          { source: 'melee-skill', x: foe.x, y: foe.y - 100 });
        if (!res.blocked && foe.hp > 0 && foe.grounded) {
          foe.stunTicks = Math.max(foe.stunTicks, 72);
          foe.vx = 0; foe.fsm.transition('hitstun');
          foe.status.add('garuda-bind', { durationTicks: 72 });
        }
        this.events.push({ type: 'garuda-bind', slot: fighter.slot,
          defenderSlot: foe.slot, blocked: Boolean(res.blocked),
          x: foe.x, y: foe.y - 100 });
        break;
      }
      case 'yuki-black-hole': {
        this.blackHole = { ownerSlot: fighter.slot,
          x: Math.max(ARENA.minX + 120, Math.min(ARENA.maxX - 120,
            fighter.x + fighter.facing * 180)),
          y: fighter.y - 110, ticks: 300, totalTicks: 300, tickIn: 20 };
        this.events.push({ type: 'black-hole-start', slot: fighter.slot,
          x: this.blackHole.x, y: this.blackHole.y });
        this.#scheduleUltimateStages(fighter, fighter,
          { id: 'yuki-black-hole', kind: 'ultimate' }, false, true);
        break;
      }
      case 'higuruma-adjourn': { // 休庭: brief invuln + knockback + energy
        fighter.invulnTicks = Math.max(fighter.invulnTicks, 36);
        fighter.energy.gain(30);
        this.events.push({ type: 'adjourn', slot: fighter.slot,
          x: fighter.x, y: fighter.y - 110 });
        for (const foe2 of this.enemiesOf(fighter)) {
          if (foe2.hp <= 0 || Math.abs(foe2.x - fighter.x) > 310
            || Math.abs(foe2.y - fighter.y) > 210) continue;
          const blockedA = CombatSystem.isBlocking(foe2, fighter);
          this.#applyDamage(fighter, foe2, { id: 'higuruma-adjourn',
            kind: 'special', damage: def.damage, hitstun: 30,
            blockstun: 16, knockback: 15, launch: -8 }, blockedA,
            { source: 'melee-skill',
              dir: foe2.x >= fighter.x ? 1 : -1,
              x: foe2.x, y: foe2.y - 92 });
        }
        break;
      }
      case 'higuruma-executioner': { // 处刑人一剑: scaling + sword empower
        const target = foe;
        const charges = target && target.crimeOwner === fighter.slot
          ? target.crimeCharges : 0;
        const sword = fighter.executionerSword;
        const fromX = fighter.x;
        if (!target || target.hp <= 0
          || Math.abs(target.x - fighter.x) > 560
          || Math.abs(target.y - fighter.y) > 240) {
          // Whiff: dash through, charges/sword kept for the next try.
          fighter.x = Math.max(ARENA.minX, Math.min(ARENA.maxX,
            fighter.x + fighter.facing * 300));
          this.events.push({ type: 'executioner-whiff', slot: fighter.slot,
            fromX, x: fighter.x, y: fighter.y, facing: fighter.facing,
            charges, sword });
          break;
        }
        fighter.facing = target.x >= fighter.x ? 1 : -1;
        fighter.x = Math.max(ARENA.minX, Math.min(ARENA.maxX,
          target.x - fighter.facing * 95));
        fighter.y = target.y; fighter.floorY = target.floorY;
        fighter.platformId = target.platformId;
        const damage = def.damage + charges * 90 + (sword ? 180 : 0);
        if (target.crimeOwner === fighter.slot) {
          target.crimeCharges = 0; target.crimeOwner = null;
          target.status.remove('crime-charge');
        }
        fighter.executionerSword = false;
        fighter.status.remove('executioner-sword');
        this.events.push({ type: 'executioner', slot: fighter.slot,
          defenderSlot: target.slot, charges, sword, damage,
          fromX, x: target.x, y: target.y - 100, facing: fighter.facing });
        const blockedE = CombatSystem.isBlocking(target, fighter);
        this.#applyDamage(fighter, target, { id: 'higuruma-executioner',
          kind: 'ultimate', damage, hitstun: 42, blockstun: 22,
          knockback: 14, launch: -11, guardBreak: true }, blockedE,
          { source: 'ultimate', x: target.x, y: target.y - 100 });
        break;
      }
      default: break;
    }
  }

  #spawnShadowClone(fighter, lifeTicks) {
    this.summons = this.summons.filter((m) => !(m.ownerSlot === fighter.slot && m.kind === 'shadow-clone'));
    return this.#spawnSummon(fighter, 'shadow-clone',
      fighter.x - fighter.facing * 90, 420, lifeTicks);
  }

  #spawnNails(fighter, perNail, boost) {
    for (let i = 0; i < 3; i += 1) {
      this.projectileSeq += 1;
      this.projectiles.push({
        id: this.projectileSeq, ownerSlot: fighter.slot,
        skillId: 'nobara-nails', effect: 'nobara-nails', kind: 'skill1',
        def: { id: 'nobara-nails', kind: 'skill1',
          damage: Math.round(perNail * boost), hitstun: 24, blockstun: 12,
          knockback: 4, launch: -3 },
        x: fighter.x + fighter.facing * 44,
        y: fighter.y - 104 + (i - 1) * 26,
        vx: fighter.facing * (15 + i * 1.6), vy: (i - 1) * 0.55,
        speed: 15, radius: 17, gravity: 0, lifeTicks: 80,
        piercing: false, homing: false, homingTurn: 0,
        explosionRadius: 0, pullRadius: 0, pullStrength: 0,
        pushRadius: 0, pushStrength: 0,
        hasHit: false, hitSlots: [], state: 'projectile',
        ageTicks: 0, travelTicks: 0, lingerTicks: 0, reserved: false,
        delayTicks: i * 5,
      });
    }
    this.events.push({ type: 'nails-fire', slot: fighter.slot,
      x: fighter.x, y: fighter.y - 100, facing: fighter.facing });
  }

  #detonateNails(fighter, perMark, boost) {
    let totalMarks = 0;
    for (const foe of this.enemiesOf(fighter)) {
      if (foe.hp <= 0 || !foe.nailMarks || foe.nailMarkOwner !== fighter.slot) continue;
      const marks = foe.nailMarks;
      totalMarks += marks;
      foe.nailMarks = 0; foe.status.remove('nail-mark');
      for (let i = 0; i < marks; i += 1) {
        if (foe.hp <= 0) break;
        const blocked = CombatSystem.isBlocking(foe, fighter);
        this.#applyDamage(fighter, foe, { id: 'nobara-hairpin-hit',
          kind: 'skill2', damage: Math.round(perMark * boost),
          hitstun: 28, blockstun: 14, knockback: 7,
          launch: i === marks - 1 ? -11 : -4 }, blocked,
          { source: 'melee-skill', x: foe.x, y: foe.y - 96 });
        this.events.push({ type: 'hairpin-pop', slot: fighter.slot,
          defenderSlot: foe.slot, index: i + 1, marks,
          x: foe.x, y: foe.y - 110 });
      }
    }
    this.events.push({ type: totalMarks ? 'hairpin' : 'hairpin-whiff',
      slot: fighter.slot, marks: totalMarks, x: fighter.x, y: fighter.y - 110 });
    return totalMarks;
  }

  #updatePendingResonance() {
    if (!this.pendingResonance.length || this.phase !== 'fight') return;
    const keep = [];
    for (const seq of this.pendingResonance) {
      const owner = this.fighters[seq.ownerSlot - 1];
      const target = this.fighters[seq.targetSlot - 1];
      if (!owner || !target || target.hp <= 0 || owner.hp <= 0) continue;
      seq.wait -= 1;
      if (seq.wait > 0) { keep.push(seq); continue; }
      seq.wait = seq.interval;
      seq.remaining -= 1; seq.stage += 1;
      this.events.push({ type: 'resonance-chunk', slot: owner.slot,
        defenderSlot: target.slot, stage: seq.stage, total: seq.total,
        x: target.x, y: target.y - 100 });
      // 灵魂伤害无视普通格挡, 分段打入.
      this.#applyDamage(owner, target, { id: 'nobara-ult-chunk',
        kind: 'ultimate', damage: seq.perChunk, noComboScale: true, hitstun: 24,
        blockstun: 14, knockback: 4, launch: seq.remaining <= 0 ? -10 : -3 },
        false, { source: 'ultimate', x: target.x, y: target.y - 100 });
      if (seq.remaining > 0 && target.hp > 0) keep.push(seq);
    }
    this.pendingResonance = keep;
  }

  /** 黑洞: pulls + damages every fighter; Yuki dies on collapse.
   *  Mutual death settles as draw (1v1) / double swap (relay). */
  #updateBlackHole() {
    if (!this.blackHole || this.phase !== 'fight') return;
    const bh = this.blackHole;
    const owner = this.fighters[bh.ownerSlot - 1];
    bh.ticks -= 1; bh.tickIn -= 1;
    for (const f of this.fighters) {
      if (f.active === false || f.hp <= 0) continue;
      const dx = bh.x - f.x;
      const dy = bh.y - (f.y - 80);
      const dist = Math.max(40, Math.hypot(dx, dy));
      const pull = Math.min(7.5, 900 / dist);
      if (f !== owner || bh.ticks > 30) {
        f.x = Math.max(ARENA.minX, Math.min(ARENA.maxX,
          f.x + Math.sign(dx) * pull));
        if (!f.grounded) f.vy += Math.sign(dy) * 0.35;
      }
    }
    if (bh.tickIn <= 0 && bh.ticks > 0) {
      bh.tickIn = 30;
      for (const f of this.fighters) {
        if (f.active === false || f.hp <= 0) continue;
        if (f.invulnTicks > 0 || f.substitutionInvulnTicks > 0) continue;
        const guarding = f.input.down
          && ['guard', 'blockstun'].includes(f.fsm.state);
        let dmg = f === owner ? 42 : 55;
        if (guarding) dmg = Math.round(dmg / 2);
        f.hp = Math.max(0, f.hp - dmg);
        f.record.damageTaken += dmg;
        if (owner && f !== owner) owner.record.damageDealt += dmg;
        f.postureIdleTicks = 0;
        this.events.push({ type: 'black-hole-damage', slot: f.slot,
          x: f.x, y: f.y - 100, damage: dmg });
      }
      this.#resolveBlackHoleDeaths(owner, false);
      if (!this.blackHole) return;
    }
    if (bh.ticks <= 0) {
      // Collapse: final blast to everyone else, Yuki dies with it.
      for (const f of this.fighters) {
        if (f.active === false || f.hp <= 0 || f === owner) continue;
        const guarding = f.input.down
          && ['guard', 'blockstun'].includes(f.fsm.state);
        const dmg = guarding ? 110 : 220;
        f.hp = Math.max(0, f.hp - dmg);
        f.record.damageTaken += dmg;
        if (owner) owner.record.damageDealt += dmg;
        this.events.push({ type: 'black-hole-damage', slot: f.slot,
          x: f.x, y: f.y - 100, damage: dmg });
        f.vx = Math.sign(f.x - bh.x || 1) * 13; f.vy = -11;
        f.y = Math.min(f.y, ARENA.groundY - 2);
        if (f.hp > 0) f.fsm.transition('launched');
      }
      if (owner && owner.hp > 0) {
        owner.record.damageTaken += owner.hp;
        owner.hp = 0;
      }
      this.events.push({ type: 'black-hole-collapse', slot: bh.ownerSlot,
        x: bh.x, y: bh.y });
      this.blackHole = null;
      this.#resolveBlackHoleDeaths(owner, true);
    }
  }

  #resolveBlackHoleDeaths(owner, collapsed) {
    const dead = this.fighters.filter((f) => f.active !== false && f.hp <= 0
      && f.fsm.state !== 'ko');
    if (!dead.length) return;
    // 钉崎不屈意志 can still save her from the black hole once.
    for (const f of [...dead]) {
      if (this.#tryUndying(f)) dead.splice(dead.indexOf(f), 1);
    }
    if (!dead.length) return;
    // 同归于尽: the black hole claims Yuki too — if it kills anyone
    // else first, collapse accelerates and she dies in the same beat.
    if (owner && owner.hp > 0 && dead.some((f) => f !== owner)) {
      owner.record.damageTaken += owner.hp;
      owner.hp = 0;
      if (!this.#tryUndying(owner)) dead.push(owner);
      this.events.push({ type: 'black-hole-collapse', slot: owner.slot,
        x: this.blackHole?.x || owner.x, y: this.blackHole?.y || owner.y - 110 });
      this.blackHole = null;
    }
    if (dead.length >= 2 && !this.teamMode) {
      for (const f of dead) {
        f.fsm.transition('ko'); f.downAnnounced = true;
        f.skillId = null; f.skillDef = null; f.attackId = null;
      }
      this.blackHole = null;
      this.#endRound(null, 'ko'); // 同归于尽: 1v1平局 / 车轮双换人
      return;
    }
    for (const f of dead) {
      const killer = f === owner
        ? this.nearestEnemy(f) : owner;
      this.#onFighterDown(killer || null, f);
    }
    if (owner && owner.hp <= 0) this.blackHole = null;
    void collapsed;
  }

  /** 钉崎不屈意志: lethal hit leaves 1 HP + 30 energy, once. */
  #tryUndying(fighter) {
    if (!fighter || fighter.characterId !== 'nobara' || fighter.rctUsed
      || fighter.hp > 0 || this.phase !== 'fight') return false;
    fighter.rctUsed = true;
    fighter.hp = 1;
    fighter.energy.gain(30);
    fighter.invulnTicks = Math.max(fighter.invulnTicks, 60);
    fighter.rctFxTicks = 90;
    fighter.stunTicks = 0;
    fighter.fsm.transition(fighter.grounded ? 'idle' : 'jump');
    this.events.push({ type: 'nobara-undying', slot: fighter.slot,
      x: fighter.x, y: fighter.y });
    return true;
  }
  /** 赫落点斥力爆发: 赫球停驻瞬间范围内敌人吃一发击飞。 */
  #redSettleBurst(proj, owner, enemies) {
    const burst = proj.def?.projectile?.settleBurst;
    if (!burst || !owner || owner.hp <= 0) return;
    this.events.push({ type: 'red-burst', slot: owner.slot,
      x: proj.x, y: proj.y, radius: burst.radius });
    for (const foe of enemies) {
      if (foe.hp <= 0 || foe.dashInvuln || foe.skillInvuln) continue;
      if (Math.hypot(foe.x - proj.x, (foe.y - 70) - proj.y) > burst.radius) continue;
      const blockedB = CombatSystem.isBlocking(foe, owner);
      this.#applyDamage(owner, foe, {
        id: 'gojo-red-burst', kind: 'skill2', damage: burst.damage,
        hitstun: 26, blockstun: 14,
        knockback: burst.knockback, launch: burst.launch,
      }, blockedB, { source: 'projectile',
        dir: foe.x >= proj.x ? 1 : -1, x: foe.x, y: foe.y - 90 });
    }
  }

  /** 捌五斩分时斩入: 每 interval 一斩锁定斩向目标当前位置；
   *  目标替身/无敌/倒下则断锁定。末斩引爆全部斩印（≥3 层）。 */
  #updatePendingSlashes() {
    if (!this.pendingSlashes.length || this.phase !== 'fight') return;
    const keep = [];
    for (const seq of this.pendingSlashes) {
      const owner = this.fighters[seq.ownerSlot - 1];
      const target = this.fighters[seq.targetSlot - 1];
      if (!owner || !target || target.hp <= 0 || owner.hp <= 0
        || target.invulnTicks > 0 || target.substitutionInvulnTicks > 0
        || target.dashInvuln || target.skillInvuln) {
        if (target && target.hp > 0) {
          this.events.push({ type: 'cleave-broken', slot: seq.ownerSlot,
            defenderSlot: seq.targetSlot, x: target.x, y: target.y - 90 });
        }
        continue;
      }
      seq.wait -= 1;
      if (seq.wait > 0) { keep.push(seq); continue; }
      seq.wait = seq.interval;
      seq.remaining -= 1;
      seq.stage += 1;
      const final = seq.remaining <= 0;
      const blocked = CombatSystem.isBlocking(target, owner);
      this.events.push({ type: 'cleave-slash', slot: owner.slot,
        defenderSlot: target.slot, stage: seq.stage, total: seq.total,
        final, x: target.x, y: target.y - 90 });
      this.#applyDamage(owner, target, {
        id: 'sukuna-cleave-slash', kind: 'skill2', damage: seq.perSlash,
        hitstun: 16, blockstun: 10,
        knockback: final ? 6 : 2, launch: final ? -7 : 0,
      }, blocked, { source: 'projectile',
        dir: target.x >= owner.x ? 1 : -1, x: target.x, y: target.y - 90 });
      if (final) {
        // 末斩引爆斩印: ≥3 层全部消耗，每层 markPer 伤。
        const marks = target.status.get('slash-mark')?.stackCount || 0;
        if (marks >= 3 && target.hp > 0) {
          const blocked2 = CombatSystem.isBlocking(target, owner);
          this.#applyDamage(owner, target, {
            id: 'sukuna-cleave-detonate', kind: 'skill2',
            damage: marks * seq.markPer,
            hitstun: 30, blockstun: 16, knockback: 9, launch: -10,
          }, blocked2, { source: 'projectile',
            dir: target.x >= owner.x ? 1 : -1, x: target.x, y: target.y - 90 });
          target.status.remove('slash-mark');
          owner.status.remove('slash-ready');
          this.events.push({ type: 'cleave-detonate', slot: owner.slot,
            defenderSlot: target.slot, marks, bonus: marks * seq.markPer,
            x: target.x, y: target.y - 110 });
        }
      } else {
        keep.push(seq);
      }
    }
    this.pendingSlashes = keep;
  }

  #addWebZone(owner, x, radius, durationTicks) {
    this.webZones = this.webZones.filter((z) => z.ownerSlot !== owner.slot);
    this.webZones.push({ ownerSlot: owner.slot,
      x: Math.max(ARENA.minX, Math.min(ARENA.maxX, x)),
      radius, remainingTicks: durationTicks });
  }

  /** 残留斩网: 敌人站在网内持续减速（刷新 slow）。 */
  #updateWebZones() {
    if (!this.webZones.length || this.phase !== 'fight') return;
    const keep = [];
    for (const zone of this.webZones) {
      zone.remainingTicks -= 1;
      if (zone.remainingTicks <= 0) continue;
      const owner = this.fighters[zone.ownerSlot - 1];
      if (owner) {
        for (const foe of this.enemiesOf(owner)) {
          if (foe.hp <= 0) continue;
          if (Math.abs(foe.x - zone.x) < zone.radius
            && foe.y > ARENA.groundY - 150) {
            foe.status.add('slow', { durationTicks: 30 });
          }
        }
      }
      keep.push(zone);
    }
    this.webZones = keep;
  }

  /** 蜘蛛之网空中版落地冲击波。 */
  #spiderwebLanding(fighter) {
    const def = fighter.skillDef;
    this.#addWebZone(fighter, fighter.x,
      def?.webZone?.radius || 250, def?.webZone?.durationTicks || 150);
    this.events.push({ type: 'spiderweb-land', slot: fighter.slot,
      x: fighter.x, y: ARENA.groundY, radius: 340 });
    this.events.push({ type: 'spiderweb-stage', slot: fighter.slot,
      stage: 3, x: fighter.x, y: ARENA.groundY, radius: 340, pillar: true });
    for (const foe of this.enemiesOf(fighter)) {
      if (foe.hp <= 0 || foe.dashInvuln || foe.skillInvuln) continue;
      if (Math.abs(foe.x - fighter.x) > 340 || foe.y < ARENA.groundY - 250) continue;
      const blocked = CombatSystem.isBlocking(foe, fighter);
      this.#applyDamage(fighter, foe, {
        id: 'sukuna-spiderweb-land', kind: 'special', damage: 155,
        hitstun: 34, blockstun: 17, knockback: 9, launch: -15,
      }, blocked, { source: 'melee-skill',
        dir: foe.x >= fighter.x ? 1 : -1, x: foe.x, y: foe.y - 80 });
    }
    this.#hitPropsAt(fighter, fighter.x, ARENA.groundY - 40, 340, 140, 'melee-skill');
  }

  #updatePending() {
    if (this.phase !== 'fight') return;
    const resolve = (list, isDomain) => {
      const keep = [];
      for (const a of list) {
        a.delayTicks -= 1;
        if (a.delayTicks > 0) { keep.push(a); continue; }
        const owner = this.fighters[a.ownerSlot - 1];
        if (!owner || owner.hp <= 0) continue;
        this.events.push({ type: isDomain ? 'domain-attack' : 'eruption',
          slot: owner.slot, kind: a.kind, characterId: a.characterId,
          x: a.x, y: ARENA.groundY, radius: a.radius });
        if (a.kind === 'rubble-wall') {
          this.events.push({ type: 'rubble-erupt', slot: owner.slot,
            x: a.x, y: ARENA.groundY, radius: a.radius });
        }
        for (const foe of this.enemiesOf(owner)) {
          if (isDomain && foe.domainImmune) continue; // 领域识别不到甚尔
          if (foe.hp <= 0 || foe.invulnTicks > 0 || foe.dashInvuln) continue;
          const inRange = a.kind === 'slash-sweep'
            ? true // 横扫全场: 只能防御/瞬步无敌帧
            : Math.abs(foe.x - a.x) < a.radius && foe.y > ARENA.groundY - 260;
          if (!inRange) continue;
          const blocked = CombatSystem.isBlocking(foe, owner);
          this.#applyDamage(owner, foe, { id: isDomain ? `domain-attack-${a.kind}` : `${a.kind}-hit`,
            damage: a.damage,
            hitstun: a.hitstun || 26, blockstun: a.blockstun || 14,
            knockback: a.knockback ?? 5,
            launch: a.launch ?? (a.kind === 'gravity-pillar' ? 4 : -6) },
            blocked, { source: isDomain ? 'domain' : 'melee-skill', x: foe.x, y: foe.y - 90 });
          if (a.kind === 'giant-hand') foe.soulMarks = Math.min(5, foe.soulMarks + 1);
        }
        if (isDomain) {
          this.#hitPropsAt(owner, a.x, ARENA.groundY - 120, a.radius + 60, a.damage, 'domain');
        }
        if (a.leavePool) this.#addLavaPool(owner, a.x, a.leavePool, 330);
        if (a.kind === 'magma-pillar' && isDomain) this.#addLavaPool(owner, a.x, 120, 300, false, null, true);
        if (a.kind === 'gravity-pillar') {
          const mine = this.summons.filter((m) => m.ownerSlot === owner.slot && m.kind === 'kenjaku-spirit');
          if (mine.length < 2) this.#spawnSummon(owner, 'kenjaku-spirit', a.x, 300, 600, 'mask');
        }
      }
      return keep;
    };
    this.pendingEruptions = resolve(this.pendingEruptions, false);
    this.pendingDomainAttacks = resolve(this.pendingDomainAttacks, true);
  }

  #updateDomain() {
    if (this.phase !== 'fight') return;
    // Court + enemy domain coexist: both tick (double guaranteed-hit).
    for (const domain of [this.domain, this.courtDomain].filter(Boolean)) {
      this.#updateOneDomain(domain);
      if (this.phase !== 'fight') return;
    }
  }

  #updateOneDomain(domain) {
    domain.remainingTicks -= 1;
    domain.nextTickIn -= 1;
    domain.attackIn = (domain.attackIn ?? 70) - 1;
    if (domain.attackIn <= 0) {
      domain.attackIn = 105;
      const owner0 = this.fighters[domain.ownerSlot - 1];
      // Domain attacks only target fighters the domain can detect
      // (Toji is invisible to it; no warn/entity if he is alone).
      const foe0 = owner0 && this.enemiesOf(owner0)
        .filter((foe) => foe.hp > 0 && !foe.domainImmune)
        .sort((a, b) => Math.abs(a.x - owner0.x) - Math.abs(b.x - owner0.x))[0];
      if (foe0 && foe0.hp > 0) {
        const kindMap = { gojo: 'info-pillar', sukuna: 'slash-sweep', yuji: 'soul-fist',
          yuta: 'sword-rain', mahito: 'giant-hand', jogo: 'magma-pillar', kenjaku: 'gravity-pillar', megumi: 'shadow-beast', higuruma: 'gavel-judgment' };
        this.pendingDomainAttacks.push({
          ownerSlot: domain.ownerSlot, characterId: owner0.characterId,
          kind: kindMap[owner0.characterId] || 'pillar',
          x: foe0.x, delayTicks: 24, damage: 110, radius: 135,
        });
        this.events.push({ type: 'domain-attack-warn', slot: domain.ownerSlot,
          characterId: owner0.characterId, kind: kindMap[owner0.characterId], x: foe0.x, y: ARENA.groundY });
      }
    }
    if (domain.remainingTicks <= 0) {
      this.#endDomain(domain, { burnout: true });
      return;
    }
    // 诛伏赐死: trial every 3s, independent of guaranteed-hit ticks.
    if (domain.def.id === 'higuruma-deadly-sentencing') {
      const ownerT = this.fighters[domain.ownerSlot - 1];
      domain.trialIn = (domain.trialIn ?? 180) - 1;
      if (domain.trialIn <= 0 && ownerT && ownerT.hp > 0) {
        domain.trialIn = 180;
        this.#runTrial(domain, ownerT);
        if (this.#courtDomain() !== domain) return; // innocent: court ended
      }
    }
    if (domain.nextTickIn > 0) return;
    domain.nextTickIn = domain.def.tickInterval;

    const owner = this.fighters[domain.ownerSlot - 1];
    if (!owner || owner.hp <= 0) { // owner fell: domain collapses
      this.#endDomain(domain);
      return;
    }
    const style = domain.def.domainStyle
      || (domain.def.id === 'sukuna-malevolent-shrine' ? 'slash' : 'void');
    // Guaranteed hit: every living enemy, allies untouched.
    for (const defender of this.enemiesOf(owner)) {
      if (defender.domainImmune) continue; // 必中对甚尔无效
      if (defender.hp <= 0 || defender.fsm.state === 'down') continue;
      if (defender.skillInvuln || defender.invulnTicks > 0) continue;
      if (style === 'slash') {
        const blocked = defender.grounded && defender.input.down
          && ['guard', 'blockstun', 'idle', 'run'].includes(defender.fsm.state);
        this.#applyDamage(owner, defender, {
          id: domain.def.id, damage: this.#domainTickDamage(domain, defender),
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
          id: domain.def.id, damage: this.#domainTickDamage(domain, defender),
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
    if (this.#tryUndying(defender)) return; // 钉崎不屈意志
    if (defender.fsm.state === 'ko' && defender.downAnnounced) return;
    // v2.32.3 double KO: opposing active fighter also at 0 HP this
    // tick = draw / relay double swap, never a dead winner.
    const deadActive = this.fighters.filter((f) => f.active !== false
      && f.hp <= 0 && f.fsm.state !== 'ko');
    const mutual = deadActive.length >= 2 && deadActive.some(
      (f) => f !== defender && (this.teamMode || this.relayMode
        ? f.side !== defender.side : true));
    if (mutual && this.phase === 'fight') {
      for (const f of deadActive) {
        if (this.#tryUndying(f)) continue;
        f.downAnnounced = true;
        f.skillId = null; f.skillDef = null; f.attackId = null;
        f.buffer = []; f.input = emptyInput(); f.rikaTicks = 0;
        f.fsm.transition('ko');
        for (const d of [this.domain, this.courtDomain].filter(Boolean)) {
          if (d.ownerSlot === f.slot) this.#endDomain(d);
        }
        if (this.teamMode || this.relayMode) {
          this.events.push({ type: 'fighter-down', slot: f.slot,
            characterId: f.characterId, name: f.name, side: f.side,
            killerSlot: null, x: f.x, y: f.y,
            remaining: { school: this.sideAlive('school').length,
              curse: this.sideAlive('curse').length } });
        }
      }
      this.events.push({ type: 'double-ko',
        slots: deadActive.map((f) => f.slot) });
      if (this.teamMode) {
        const schoolAlive = this.sideAlive('school').length;
        const curseAlive = this.sideAlive('curse').length;
        if (schoolAlive === 0 && curseAlive === 0) this.#endRound(null, 'ko', null);
        else if (schoolAlive === 0) this.#endRound(null, 'ko', 'curse');
        else if (curseAlive === 0) this.#endRound(null, 'ko', 'school');
      } else {
        this.#endRound(null, 'ko');
      }
      return;
    }
    if (this.phase === 'end' || this.phase === 'team-swap') {
      defender.downAnnounced = true;
      defender.fsm.transition('ko');
      if (this.phase === 'team-swap' && this.teamSwap
        && !this.teamSwap.fallen.some((x) => x.slot === defender.slot)) {
        const next = this.relayNext(defender.side);
        this.events.push({ type: 'double-ko',
          slots: [...this.teamSwap.fallen.map((x) => x.slot),
            defender.slot] });
        if (next) {
          defender.queueState = 'down';
          this.teamSwap.fallen.push({
            slot: defender.slot, name: defender.name,
            characterId: defender.characterId,
            nextSlot: next.fighter.slot, nextName: next.fighter.name,
            nextId: next.fighter.characterId, nextIndex: next.index,
            side: defender.side,
          });
          this.teamSwap.winnerSlot = null;
          this.events.push({ type: 'team-swap',
            fallen: this.teamSwap.fallen, reason: 'ko', winnerSlot: null,
            text: this.teamSwap.fallen.map((x) => x.characterId).join('+') });
        } else {
          const other = this.teamSwap.fallen[0];
          this.teamSwap = null;
          this.phase = 'fight';
          this.#endRound(other ? other.nextSlot : null, 'ko');
        }
      }
      if (this.phase === 'end' && this.winnerSlot) {
        const winner = this.fighters[this.winnerSlot - 1];
        if (winner && winner.hp <= 0) {
          this.winnerSlot = null; this.winnerSide = null;
          this.events.push({ type: 'double-ko',
            slots: [winner.slot, defender.slot] });
          this.events.push({ type: 'round-end', winnerSlot: null,
            winnerSide: null, reason: 'ko' });
        }
      }
      return;
    }
    defender.downAnnounced = true;
    defender.skillId = null;
    defender.skillDef = null;
    defender.attackId = null;
    defender.buffer = [];
    defender.input = emptyInput();
    defender.rikaTicks = 0;
    defender.fsm.transition('ko');
    for (const d of [this.domain, this.courtDomain].filter(Boolean)) {
      if (d.ownerSlot === defender.slot) this.#endDomain(d);
    }
    if (!this.teamMode) {
      // v2.32.4 root-cause fix: self-kill (prop explosion, own
      // projectile/DoT) used to credit the DEAD attacker as winner;
      // relay then swapped the living opponent out and left the
      // corpse on the field forever (screen soft-lock). A dead or
      // self attacker can never win: the living opponent does.
      let winner = attacker;
      if (!winner || winner === defender || winner.hp <= 0
        || winner.active === false) {
        winner = this.nearestEnemy(defender);
        if (winner && winner.hp <= 0) winner = null;
      }
      this.#endRound(winner ? winner.slot : null, 'ko');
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
    // v2.32.4 guard: a dead fighter can never be declared winner.
    // Living opponent wins instead; both dead = draw (double swap).
    if (winnerSlot) {
      const w = this.fighters[winnerSlot - 1];
      if (!w || w.hp <= 0) {
        const alive = this.fighters.filter(
          (f) => f.active !== false && f.hp > 0 && f !== w);
        const opp = w
          ? alive.find((f) => f.side !== w.side) || alive[0]
          : alive[0];
        winnerSlot = opp ? opp.slot : null;
      }
    }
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
        this.voidZones = [];
        this.pendingSlashes = []; this.webZones = []; this.pendingResonance = []; this.blackHole = null;
        this.summons = []; this.lavaPools = []; this.pendingEruptions = []; this.pendingDomainAttacks = [];
        this.domain = null; this.courtDomain = null;
        this.presentationQueue = [];
        for (const f of this.fighters) {
          f.buffer = []; f.input = emptyInput(); f.combo.reset();
          f.rikaTicks = 0; f.infinityTicks = 0; f.awakeningTicks = 0; f.storedCopy = null;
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
    // v2.32.4 guard: any active fighter at 0 HP who is not in the
    // fallen list (missed death registration) joins it now if a
    // teammate can replace them, instead of re-entering as a corpse.
    for (const f of this.fighters) {
      if (f.active === false || f.hp > 0) continue;
      if (fallen.some((x) => x.slot === f.slot)) continue;
      const next = this.relayNext(f.side);
      if (next) {
        fallen.push({
          slot: f.slot, name: f.name, characterId: f.characterId,
          nextSlot: next.fighter.slot, nextName: next.fighter.name,
          nextId: next.fighter.characterId, nextIndex: next.index,
          side: f.side,
        });
      }
    }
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
      fresh.downAnnounced = false;
      fresh.hp = fresh.maxHp; // next human enters at full HP
      fresh.energy.value = 100;
      this.#initMeta(fresh);
      fresh.invulnTicks = 45;
    }
    // Winner keeps HP/energy/cooldowns/stacks; clear continuous
    // effects and reset the two active fighters to opening positions.
    // Map destruction stage is preserved.
    this.projectiles = [];
    this.domain = null; this.courtDomain = null;
    this.domainCinematic = null;
    for (const f of this.fighters) {
      f.buffer = []; f.input = emptyInput(); f.combo.reset();
      if (f.active === false) continue;
      f.x = f.spawnX;
      f.y = ARENA.groundY; f.floorY = ARENA.groundY; f.platformId = null; f.vx = 0; f.vy = 0;
      f.facing = f.spawnFacing;
      f.rikaTicks = 0; f.infinityTicks = 0; f.awakeningTicks = 0;
      f.skillId = null; f.skillDef = null; f.attackId = null;
      f.stunTicks = 0;
      f.posture = 0; f.guardBreakTicks = 0; f.soulErosionTicks = 0; f.soulMarks = 0;
      f.huntTicks = 0; f.soulWoundTicks = 0; f.bleedTicks = 0; f.armorTicks = 0; f.status.remove('super-armor'); f.status.remove('toji-hunt'); f.status.remove('soul-wound'); f.status.remove('bleed');
      f.nanamiFormTicks = 0; f.makiFormTicks = 0; f.nobaraFormTicks = 0;
      f.yukiFormTicks = 0; f.makiCounterTicks = 0; f.megumiShadowTicks = 0;
      f.soulScarTicks = 0; f.ratioCharge = 0; f.pendingRatioBonus = 0;
      f.overtimeMarks = 0; f.nailMarks = 0;
      f.crimeCharges = 0; f.crimeOwner = null; f.crimeIdleTicks = 0;
      f.executionerSword = false;
      for (const id of ['nanami-overtime', 'maki-asura', 'nobara-array',
        'yuki-limit', 'maki-counter', 'shadow-garden', 'soul-scar',
        'overtime-mark', 'nail-mark', 'ratio-line', 'crime-charge',
        'confiscation', 'executioner-sword', 'evidence-slow']) f.status.remove(id);
      f.status.remove('technique-burnout');
      f.status.remove('guaranteed-hit');
      f.status.remove('domain');
      f.fsm.state = 'idle'; f.fsm.stateTick = 0;
      if (f.hp > 0) f.downAnnounced = false;
      this.#initMeta(f);
    }
    this.teamSwap = null;
    this.timeLeftTicks = ROUND.timeLimitTicks; // fresh 99s per sub-round
    // 登场特写后接该角色入场动作 (1.5s, skippable), then count-in.
    this.phase = 'entrance';
    this.phaseTick = 0;
    this.entrance = {
      slots: fallen.map((e) => this.relayActive(e.side)?.slot).filter(Boolean),
      totalTicks: 90,
    };
    this.countdownTotal = 60;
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
              posture: Math.round(f.posture),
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
      countdownTicks: this.countdownTotal,
      entrance: this.entrance ? {
        slots: this.entrance.slots, totalTicks: this.entrance.totalTicks,
        tick: this.phaseTick,
      } : null,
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
        floorY: Math.round(f.floorY),
        platformId: f.platformId,
        substitutionCd: f.substitutionCooldown,
        substitutionInvulnTicks: f.substitutionInvulnTicks,
        isBot: Boolean(f.isBot),
        botDifficulty: f.botDifficulty || null,
        pursuitWindow: f.pursuitWindowTicks,
        parryWindow: f.parryWindowTicks,
        invulnerable: f.invulnTicks > 0 || Boolean(f.dashInvuln),
        comboCount: f.combo.count,
        posture: Math.round(f.posture),
        guardBroken: f.guardBreakTicks > 0,
        soulMarks: f.soulMarks,
        ratioCharge: Math.round(f.ratioCharge),
        overtimeMarks: f.overtimeMarks,
        nailMarks: f.nailMarks,
        crimeCharges: f.crimeCharges,
        crimeOwner: f.crimeOwner,
        executionerSword: f.executionerSword,
        confiscated: f.status.has('confiscation'),
        nanamiForm: f.nanamiFormTicks > 0,
        makiForm: f.makiFormTicks > 0,
        makiCounter: f.makiCounterTicks > 0,
        megumiShadow: f.megumiShadowTicks > 0,
        nobaraForm: f.nobaraFormTicks > 0,
        yukiForm: f.yukiFormTicks > 0,
        soulErosionTicks: f.soulErosionTicks,
        mahitoForm: f.mahitoFormTicks > 0,
        gravityState: f.gravityState,
        comboDamage: f.combo.totalDamage,
        skillId: f.skillId,
        uppercutHoming: f.skillId === 'yuji-soul-punch' && f.uppercutHoming
          ? { phase: f.uppercutHoming.phase,
            targetSlot: f.uppercutHoming.targetSlot,
            locked: f.uppercutHoming.locked,
            aimX: Math.round(f.uppercutHoming.aimX),
            aimY: Math.round(f.uppercutHoming.aimY) }
          : null,
        cooldowns: f.skills.cooldownSnapshot(this.tickCount),
        buffs: {
          superArmor: f.hasSuperArmor,
          armorTicks: f.armorTicks,
          infinity: f.infinityTicks > 0,
          awakening: f.awakeningTicks > 0,
          awakeningTicks: f.awakeningTicks,
          rctUsed: f.rctUsed,
        rika: f.rikaTicks > 0 ? { x: Math.round(f.rikaX), y: Math.round(f.rikaY), ticks: f.rikaTicks } : null,
          storedCopy: f.storedCopy ? { name: f.storedCopy.name,
            icon: f.storedCopy.icon, ticks: f.storedCopy.ticks } : null,
          rctFx: f.rctFxTicks > 0,
          passiveRegen: f.passiveRegenActive,
          hunt: f.huntActive,
          // Enemy domain up but cannot detect Toji (nameplate label).
          domainImmune: Boolean(f.domainImmune
            && [this.domain, this.courtDomain].filter(Boolean).some((d) =>
              d.ownerSlot !== f.slot
              && this.fighters[d.ownerSlot - 1]?.teamKey !== f.teamKey)),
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
        delayTicks: proj.delayTicks || 0,
        slashDir: proj.slashDir || null,
        targetX: proj.targetX !== undefined ? Math.round(proj.targetX) : null,
        targetY: proj.targetY !== undefined ? Math.round(proj.targetY) : null,
      })),
      voidZones: this.voidZones.map((z) => ({
        x: Math.round(z.x), radius: z.radius, remainingTicks: z.remainingTicks,
      })),
      webZones: this.webZones.map((z) => ({
        ownerSlot: z.ownerSlot, x: Math.round(z.x), radius: z.radius,
        remainingTicks: z.remainingTicks, durationTicks: 180,
      })),
      summons: this.summons.map((m) => ({
        id: m.id, ownerSlot: m.ownerSlot, kind: m.kind, spiritType: m.spiritType,
        x: Math.round(m.x), y: Math.round(m.y), hp: Math.round(m.hp), maxHp: m.maxHp,
        facing: m.facing || 1, lifeTicks: m.lifeTicks,
        ageTicks: m.ageTicks || 0, attackAnimTicks: m.attackAnimTicks || 0,
        hostileAll: Boolean(m.hostileAll),
      })),
      blackHole: this.blackHole ? {
        ownerSlot: this.blackHole.ownerSlot,
        x: Math.round(this.blackHole.x), y: Math.round(this.blackHole.y),
        ticks: this.blackHole.ticks, totalTicks: this.blackHole.totalTicks,
      } : null,
      lavaPools: this.lavaPools.map((pl) => ({
        ownerSlot: pl.ownerSlot, x: Math.round(pl.x), y: Math.round(pl.y ?? ARENA.groundY), radius: pl.radius,
        remainingTicks: pl.remainingTicks,
      })),
      pendingAttacks: [...this.pendingEruptions, ...this.pendingDomainAttacks].map((a) => ({
        x: Math.round(a.x), radius: a.radius, delayTicks: a.delayTicks,
        kind: a.kind, characterId: a.characterId || 'jogo',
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
      stageProps: {
        platforms: this.platforms.map((pl) => ({
          id: pl.id, kind: pl.kind, label: pl.label, x1: pl.x1, x2: pl.x2, y: pl.y,
          hp: Math.max(0, Math.round(pl.hp)), maxHp: pl.maxHp, alive: pl.alive,
        })),
        interactives: this.interactives.map((it) => ({
          id: it.id, kind: it.kind, label: it.label, x: it.x, y: Math.round(it.y),
          hp: Math.max(0, Math.round(it.hp)), maxHp: it.maxHp, alive: it.alive,
          falling: it.falling, respawnTicks: it.respawnTicks,
        })),
      },
      destruction: this.destruction.snapshot(),
      interactions: this.interactions.snapshot(),
      // Court background has priority when domains coexist.
      domain: (() => {
        const d = this.#courtDomain() || this.domain;
        return d ? {
          ownerSlot: d.ownerSlot,
          characterId: this.fighters[d.ownerSlot - 1].characterId,
          skillId: d.def.id,
          remainingTicks: d.remainingTicks,
          durationTicks: d.def.durationTicks,
          trialIn: d.trialIn ?? null,
          coexisting: Boolean(this.courtDomain && this.domain),
          enemyDomain: this.courtDomain && this.domain ? {
            ownerSlot: this.domain.ownerSlot,
            characterId: this.fighters[this.domain.ownerSlot - 1].characterId,
            skillId: this.domain.def.id,
            remainingTicks: this.domain.remainingTicks,
          } : null,
        } : null;
      })(),
      domainCinematic: this.domainCinematic ? {
        ownerSlot: this.domainCinematic.ownerSlot,
        characterId: 'higuruma',
        skillId: this.domainCinematic.def.id,
        tick: this.phaseTick,
        totalTicks: this.domainCinematic.totalTicks,
        charges: (() => {
          const owner = this.fighters[this.domainCinematic.ownerSlot - 1];
          const foe = owner ? this.nearestEnemy(owner) : null;
          return foe && foe.crimeOwner === owner.slot ? foe.crimeCharges : 0;
        })(),
      } : null,
    };
  }
}

module.exports = BattleSimulation;
