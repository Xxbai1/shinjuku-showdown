'use strict';

/**
 * BotBrain — server-side AI driver (v2.23).
 *
 * Layered like a fighting-game FSM: perceive (public battle state:
 * positions / hp / energy / states — never the opponent's raw input
 * or input buffer) -> decide (an intent held for a few ticks) ->
 * emit the exact same { keys, pressed } input a human client sends.
 * All damage / cooldown / energy rules stay in BattleSimulation;
 * the bot cannot cheat them, it can only press buttons.
 *
 * Difficulty scales reaction (think interval), guard/parry rates,
 * combo continuation, skill usage, escape usage and mistake rate.
 */
const BOT_DIFFICULTIES = {
  easy: {
    id: 'easy', label: '简单',
    thinkEvery: 18, // ticks between decisions (~0.30s reaction)
    guardChance: 0.25, parryChance: 0.05,
    skillRate: 0.35, comboContinue: 0.45,
    escapeChance: 0.30, pursuitChance: 0.35, dodgeChance: 0.30,
    blackFlashChance: 0.20, blackFlashSpread: 5,
    aggression: 0.45, mistakeRate: 0.25,
  },
  normal: {
    id: 'normal', label: '普通',
    thinkEvery: 10, // ~0.17s
    guardChance: 0.50, parryChance: 0.20,
    skillRate: 0.65, comboContinue: 0.75,
    escapeChance: 0.60, pursuitChance: 0.65, dodgeChance: 0.55,
    blackFlashChance: 0.50, blackFlashSpread: 2,
    aggression: 0.70, mistakeRate: 0.12,
  },
  hard: {
    id: 'hard', label: '困难',
    thinkEvery: 5, // ~0.08s
    guardChance: 0.75, parryChance: 0.45,
    skillRate: 0.90, comboContinue: 0.95,
    escapeChance: 0.85, pursuitChance: 0.90, dodgeChance: 0.80,
    blackFlashChance: 0.80, blackFlashSpread: 1,
    aggression: 0.90, mistakeRate: 0.04,
  },
};
const BOT_DIFFICULTY_IDS = Object.keys(BOT_DIFFICULTIES);

function emptyKeys() {
  return { left: false, right: false, up: false, down: false };
}

class BotBrain {
  constructor(difficulty = 'normal', rand = Math.random) {
    this.params = BOT_DIFFICULTIES[difficulty] || BOT_DIFFICULTIES.normal;
    this.difficulty = this.params.id;
    this.rand = rand;
    this.nextThinkTick = 0;
    this.moveDir = 0; // held intent: -1 / 0 / 1
    this.guardUntilTick = -1;
    this.retreatUntilTick = -1;
    this._stunEntry = -1; // tick the current hitstun/launched began
    this._blockEntry = -1;
    this._pursuitWindowSeen = -1;
    this._comboPressMark = '';
    this._bfWindowSeen = -1;
    this._bfPressTick = -1;
    this._qtePromptSeen = '';
    this._qtePressTick = -1;
    this._enemyAttackMark = '';
  }

  roll(chance) { return this.rand() < chance; }

  /**
   * One tick of input for `slot`. Called every server tick by
   * BattleManager; decisions refresh every `thinkEvery` ticks,
   * reflexes (parry / substitution / black flash / pursuit) are
   * checked each tick but gated by difficulty probabilities.
   */
  decide(sim, slot) {
    const tick = sim.tickCount;
    const pressed = [];
    const fighter = sim.fighters[slot - 1];
    if (!fighter) return { keys: emptyKeys(), pressed };

    // Fated-battle QTE: the bot plays its own prompts (with
    // difficulty-scaled reaction + occasional wrong key), otherwise
    // a Gojo/Sukuna bot would stall the intro until the watchdog.
    if (sim.phase === 'intro' && sim.intro) {
      const snap = sim.intro.snapshot();
      if (snap.promptKey && snap.activeSlot === slot) {
        const mark = `${snap.stage}:${snap.chantIndex}:${snap.seqIndex}:${snap.hits}:${snap.promptKey}`;
        if (mark !== this._qtePromptSeen) {
          this._qtePromptSeen = mark;
          this._qtePressTick = tick + this.params.thinkEvery
            + Math.floor(this.rand() * this.params.thinkEvery);
        }
        if (tick >= this._qtePressTick) {
          const keys = ['W', 'A', 'S', 'D', 'J', 'K', 'Q', 'E'];
          const wrong = keys.filter((k) => k !== snap.promptKey);
          const key = this.roll(this.params.mistakeRate)
            ? wrong[Math.floor(this.rand() * wrong.length)]
            : snap.promptKey;
          pressed.push(`qte:${key}`);
          this._qtePressTick = tick + 9999; // once per prompt
        }
      }
      return { keys: emptyKeys(), pressed };
    }

    // Entrance / countdown / team-swap / end: hands off. In
    // particular the bot never skips the entrance animation —
    // only a human press does that.
    if (sim.phase !== 'fight' || fighter.active === false
      || fighter.hp <= 0 || fighter.disconnected) {
      return { keys: emptyKeys(), pressed };
    }

    const enemy = sim.nearestEnemy(fighter);
    if (!enemy) return { keys: emptyKeys(), pressed };
    const state = fighter.fsm.state;
    const p = this.params;

    // ---- reflexes -------------------------------------------------
    // Black Flash timing press, planned once per window.
    const bf = fighter.blackFlash?.window;
    if (bf && bf.targetTick !== this._bfWindowSeen) {
      this._bfWindowSeen = bf.targetTick;
      this._bfPressTick = this.roll(p.blackFlashChance)
        ? bf.targetTick + Math.round((this.rand() * 2 - 1) * p.blackFlashSpread)
        : -1;
    }
    if (this._bfPressTick >= 0 && tick >= this._bfPressTick) {
      pressed.push('blackflash');
      this._bfPressTick = -1;
    }

    // Defense reflex: enemy starts an attack/skill close by ->
    // one guard roll per enemy action (even between think cycles,
    // so a bot finishing its own combo still blocks the reply).
    {
      const enemyActing = ['attack', 'skill'].includes(enemy.fsm.state)
        && Math.abs(enemy.x - fighter.x) < 300;
      const mark = enemyActing
        ? `${enemy.slot}:${enemy.attackId || enemy.skillId}:${tick - enemy.fsm.stateTick}`
        : '';
      if (mark && mark !== this._enemyAttackMark) {
        this._enemyAttackMark = mark;
        if (fighter.grounded && fighter.fsm.isNeutral
          && this.roll(p.guardChance)) {
          this.guardUntilTick = tick + 16 + Math.floor(this.rand() * 14);
          this.moveDir = 0;
        }
      } else if (!mark) this._enemyAttackMark = '';
    }

    // Parry: one roll per blockstun entry, inside the 8f window.
    if (state === 'blockstun') {
      if (fighter.fsm.stateTick === 0) this._blockEntry = tick;
      if (fighter.parryWindowTicks > 0 && this._blockEntry === tick - 1
        && this.roll(p.parryChance)) {
        pressed.push('attack');
      }
    }

    // Escape: substitution out of a combo, else air-tech.
    if (state === 'hitstun' || state === 'launched') {
      if (fighter.fsm.stateTick === 0) this._stunEntry = tick;
      const comboTaken = enemy.combo?.count || 0;
      if (tick === this._stunEntry + p.thinkEvery
        && fighter.substitutionCooldown <= 0
        && fighter.energy.value >= (['toji', 'maki'].includes(fighter.characterId) ? 18 : fighter.characterId === 'megumi' ? 20 : 25)
        && (comboTaken >= 3 || fighter.hp < fighter.maxHp * 0.35)
        && this.roll(p.escapeChance)) {
        pressed.push('substitution');
      } else if (state === 'launched' && fighter.fsm.stateTick >= 8
        && fighter.airTechCooldown <= 0
        && tick === this._stunEntry + 8 + p.thinkEvery
        && this.roll(p.escapeChance)) {
        this.moveDir = fighter.x < enemy.x ? -1 : 1;
        pressed.push('jump');
      }
    }

    // Pursuit after a launch: direction toward foe + attack.
    if (fighter.pursuitWindowTicks > 0
      && fighter.pursuitWindowTicks !== this._pursuitWindowSeen) {
      this._pursuitWindowSeen = fighter.pursuitWindowTicks;
      if (this.roll(p.pursuitChance)) {
        this.moveDir = enemy.x > fighter.x ? 1 : -1;
        pressed.push('attack');
      }
    }

    // Combo continuation / skill cancel on hit-confirm.
    if (state === 'attack' && fighter.hitConfirmed) {
      const mark = `${fighter.attackId}:${enemy.combo?.count || 0}:${fighter.fsm.stateTick > 20 ? 'late' : 'early'}`;
      if (mark !== this._comboPressMark && fighter.fsm.stateTick >= 6) {
        this._comboPressMark = mark;
        const combo = enemy.combo?.count || 0;
        if (combo >= 3 && this.roll(p.skillRate)) {
          const kind = this.#pickSkill(sim, fighter, enemy, ['special', 'ultimate', 'skill2', 'skill1']);
          if (kind) pressed.push(kind);
          else if (this.roll(p.comboContinue)) pressed.push('attack');
        } else if (this.roll(p.comboContinue)) {
          pressed.push('attack');
        }
      }
    }

    // ---- decisions (difficulty-scaled reaction) -------------------
    if (tick >= this.nextThinkTick) {
      this.nextThinkTick = tick + p.thinkEvery;
      this.#think(sim, fighter, enemy, pressed);
    }

    const keys = emptyKeys();
    if (tick < this.guardUntilTick && fighter.grounded) {
      keys.down = true; // guard
    } else if (this.moveDir < 0) keys.left = true;
    else if (this.moveDir > 0) keys.right = true;
    return { keys, pressed };
  }

  /** Skill the bot may legally fire now (own energy/cooldown only). */
  #canUse(sim, fighter, kind) {
    const def = fighter.skills.definition(kind);
    if (!def) return null;
    if (!fighter.grounded && def.airAllowed === false) return null;
    // 诛伏赐死没收: sealed skills are never pressed (no spam).
    if (fighter.status.has('confiscation')
      && ['skill1', 'skill2', 'special', 'ultimate', 'domain'].includes(kind)) {
      return null;
    }
    // 处刑人一剑门槛: only press H when it can actually fire.
    if (def.id === 'higuruma-executioner' && !fighter.executionerSword) {
      const foe = sim.nearestEnemy(fighter);
      const charges = foe && foe.crimeOwner === fighter.slot
        ? foe.crimeCharges : 0;
      if (charges < 3) return null;
    }
    return fighter.skills.canUse(kind, fighter, sim.tickCount).ok ? def : null;
  }

  #pickSkill(sim, fighter, enemy, kinds) {
    const dist = Math.abs(enemy.x - fighter.x);
    for (const kind of kinds) {
      const def = this.#canUse(sim, fighter, kind);
      if (!def) continue;
      const range = def.botRange ? def.botRange
        : def.type === 'projectile' ? 950
        : def.type === 'buff' ? 9999
        : def.type === 'mechanic' ? 560
        : def.type === 'domain' ? 780
        : 300; // melee / aoe / rct handled by caller ranges
      if (dist <= range) return kind;
    }
    return null;
  }

  #think(sim, fighter, enemy, pressed) {
    const tick = sim.tickCount;
    const p = this.params;
    const state = fighter.fsm.state;
    const dx = enemy.x - fighter.x;
    const dist = Math.abs(dx);
    const toward = dx > 0 ? 1 : -1;
    const dy = enemy.y - fighter.y; // negative = enemy above

    if (!fighter.fsm.isNeutral && state !== 'dash') return;

    // Mistake: brief idle / wrong way (easy bots whiff decisions).
    if (this.roll(p.mistakeRate)) {
      this.moveDir = this.roll(0.5) ? 0 : -toward;
      return;
    }

    // Dodge telegraphed domain/eruption attacks landing on us.
    // Toji is invisible to domains: never dodge domain attacks.
    const danger = (['toji', 'maki'].includes(fighter.characterId)
      ? [] : (sim.pendingDomainAttacks || []))
      .concat(sim.pendingEruptions || [])
      .find((a) => Math.abs(a.x - fighter.x) < (a.radius || 90) + 30
        && a.delayTicks < 30);
    const lavaUnder = (sim.lavaPools || []).some((pl) =>
      pl.ownerSlot !== fighter.slot && Math.abs(pl.x - fighter.x) < pl.radius);
    if ((danger || lavaUnder) && fighter.grounded) {
      const away = danger && danger.x > fighter.x ? -1 : 1;
      this.moveDir = away;
      if (this.roll(p.dodgeChance) && fighter.shunpoCooldown <= 0
        && fighter.energy.value >= 8) {
        pressed.push('shunpo');
      } else if (this.roll(0.4)) {
        pressed.push('jump');
      }
      return;
    }

    // Incoming projectile: guard or jump it.
    const incoming = (sim.projectiles || []).some((proj) =>
      proj.ownerSlot !== fighter.slot
      && Math.sign(proj.vx || 0) === Math.sign(fighter.x - proj.x)
      && Math.abs(proj.x - fighter.x) < 300
      && Math.abs((proj.y ?? fighter.y) - fighter.y) < 170);
    const enemyAttacking = ['attack', 'skill'].includes(enemy.fsm.state)
      && dist < 430;
    if ((incoming || enemyAttacking) && fighter.grounded
      && this.roll(p.guardChance)) {
      this.guardUntilTick = tick + 14 + Math.floor(this.rand() * 16);
      this.moveDir = 0;
      // Hard bots sometimes guard-push instead of turtling.
      if (state === 'guard' && this.roll(p.parryChance)
        && fighter.guardPushCooldown <= 0 && fighter.energy.value >= 10) {
        pressed.push('dash');
      }
      return;
    }

    // Heal when hurt and safe-ish. Yuta's RCT is repeatable.
    const hpFrac = fighter.hp / fighter.maxHp;
    const rctThreshold = fighter.characterId === 'yuta' ? 0.62
      : fighter.characterId === 'toji' ? 0.55
        : fighter.characterId === 'megumi' ? 0.58
          : fighter.characterId === 'yuki' ? 0.55
            : fighter.characterId === 'maki' ? 0 // 肉体极限不回血, 下方单独判断
              : fighter.characterId === 'nobara' ? 0 // 不屈意志被动触发
                : 0.38;
    if (hpFrac < rctThreshold && fighter.grounded
      && (dist > 300 || ['down', 'launched', 'hitstun'].includes(enemy.fsm.state))
      && this.#canUse(sim, fighter, 'rct') && this.roll(p.skillRate)) {
      pressed.push('rct');
      this.moveDir = -toward;
      return;
    }

    // 真希肉体极限: 体力见底或被异常缠身时开, 不看血量.
    if (fighter.characterId === 'maki' && fighter.grounded
      && (fighter.energy.value < 30 || fighter.soulScarTicks > 0
        || fighter.soulWoundTicks > 0)
      && dist > 260 && this.#canUse(sim, fighter, 'rct')
      && this.roll(p.skillRate)) {
      pressed.push('rct');
      return;
    }
    // 被没收中: 技能全封, 拉开距离格挡等审判, 不白送罪状.
    if (fighter.status.has('confiscation')) {
      this.moveDir = dist < 420 ? -toward : 0;
      if (dist < 460 && fighter.grounded && this.roll(p.guardChance + 0.25)) {
        this.guardUntilTick = tick + 16 + Math.floor(this.rand() * 14);
        this.moveDir = 0;
      }
      return;
    }
    // 日车: 罪状够了就处刑; 罪状≥2 优先开领域等有罪判决.
    if (fighter.characterId === 'higuruma' && this.roll(p.skillRate)) {
      const charges = enemy.crimeOwner === fighter.slot
        ? enemy.crimeCharges : 0;
      if ((charges >= 3 || fighter.executionerSword)
        && dist < 520 && this.#canUse(sim, fighter, 'ultimate')) {
        pressed.push('ultimate'); return;
      }
      if (charges >= 2 && fighter.grounded && !sim.domain
        && this.#canUse(sim, fighter, 'domain')) {
        pressed.push('domain'); return;
      }
    }
    // 钉崎: 有印记就引爆/共鸣, 层数够了开奥义.
    if (fighter.characterId === 'nobara' && enemy.nailMarks > 0
      && enemy.nailMarkOwner === fighter.slot && this.roll(p.skillRate)) {
      if (enemy.nailMarks >= 4 && this.#canUse(sim, fighter, 'ultimate')) {
        pressed.push('ultimate'); return;
      }
      if (enemy.nailMarks >= 3 && this.#canUse(sim, fighter, 'skill2')) {
        pressed.push('skill2'); return;
      }
      if (dist > 420 && this.#canUse(sim, fighter, 'special')) {
        pressed.push('special'); return;
      }
    }
    // 虎杖: 中远距吸附升龙飞扑（空中敌人也追），防着的不乱送。
    if (fighter.characterId === 'yuji' && dist >= 230 && dist <= 800
      && enemy.fsm.state !== 'guard' && enemy.fsm.state !== 'down'
      && this.#canUse(sim, fighter, 'special') && this.roll(p.skillRate)) {
      pressed.push('special'); return;
    }
    // Domain (Kashimo's G is Amber form: pop it up close instead).
    if (fighter.grounded && this.#canUse(sim, fighter, 'domain')
      && this.roll(p.skillRate * 0.75)) {
      const enemyDomainUp = sim.domain && sim.domain.ownerSlot !== fighter.slot;
      const wantDomain = ['kashimo', 'toji', 'nanami', 'maki', 'nobara', 'yuki'].includes(fighter.characterId)
        ? dist < 420 // 无领域强化（幻兽琥珀/术师狩猎）贴身开
        : dist < 780 && (enemy.hp < enemy.maxHp * 0.75 || hpFrac < 0.55
          || enemyDomainUp);
      if (wantDomain && !sim.domain) {
        pressed.push('domain');
        return;
      }
      if (wantDomain && enemyDomainUp
        && !['kashimo', 'toji', 'nanami', 'maki', 'nobara', 'yuki']
          .includes(fighter.characterId)) {
        // 惠嵌合暗翳庭不抵消: 共存开沼泽; 其他领域正常对撞.
        pressed.push('domain'); // clash it
        return;
      }
    }

    // Ultimate when it can plausibly connect.
    if (this.roll(p.skillRate)) {
      const ult = this.#pickSkill(sim, fighter, enemy, ['ultimate']);
      const enemyVulnerable = ['hitstun', 'launched', 'down'].includes(enemy.fsm.state)
        || enemy.fsm.state === 'skill';
      // 九十九黑洞同归于尽: 只在自己残血或对手残血时开.
      const yukiOk = fighter.characterId !== 'yuki'
        || hpFrac < 0.35 || enemy.hp < enemy.maxHp * 0.32;
      if (ult && yukiOk && (enemyVulnerable || dist < 340) && enemy.fsm.state !== 'guard') {
        pressed.push('ultimate');
        return;
      }
    }

    // Platform play: chase up / drop down to the enemy's level.
    if (dy < -90 && fighter.grounded) {
      // Enemy above (platform): get under them, then jump up.
      this.moveDir = dist > 60 ? toward : 0;
      if (dist < 260 && this.roll(0.8)) pressed.push('jump');
      return;
    }
    if (dy > 90 && fighter.platformId && fighter.grounded) {
      // We are on a platform, enemy below: drop through or jump off.
      this.moveDir = toward;
      if (dist < 200) pressed.push('platformDrop');
      else if (this.roll(0.6)) pressed.push('jump');
      return;
    }

    // Airborne: drift toward enemy, air attack in range.
    if (!fighter.grounded) {
      this.moveDir = toward;
      if (dist < 190 && Math.abs(dy) < 160 && this.roll(p.aggression)) {
        if (dy > 40) this.guardUntilTick = tick; // ensure down not held
        pressed.push('attack');
      } else if (dist > 420 && this.roll(p.skillRate * 0.6)) {
        const kind = this.#pickSkill(sim, fighter, enemy, ['skill2', 'skill1']);
        if (kind) pressed.push(kind);
      }
      return;
    }

    // Retreat to breathe when low on energy/hp (not forever).
    if (tick < this.retreatUntilTick) {
      this.moveDir = -toward;
      return;
    }
    if ((fighter.energy.value < 18 || hpFrac < 0.25) && dist < 320
      && this.roll(0.35)) {
      this.retreatUntilTick = tick + 36;
      this.moveDir = -toward;
      return;
    }

    // Close range: normals / special / occasional step-back.
    if (dist < 165) {
      this.moveDir = 0;
      const r = this.rand();
      if (r < p.aggression * 0.62) {
        pressed.push('attack');
      } else if (r < p.aggression * 0.62 + p.skillRate * 0.3) {
        const kind = this.#pickSkill(sim, fighter, enemy,
          ['special', 'skill1', 'skill2']);
        if (kind) pressed.push(kind);
        else pressed.push('attack');
      } else if (this.roll(0.5)) {
        this.guardUntilTick = tick + 12;
      } else {
        this.moveDir = -toward;
      }
      return;
    }

    // Mid range: skills, dash/shunpo in, jump-in.
    if (dist < 520) {
      const r = this.rand();
      if (r < p.skillRate * 0.45) {
        const kind = this.#pickSkill(sim, fighter, enemy,
          ['skill2', 'skill1', 'special']);
        if (kind) { pressed.push(kind); this.moveDir = toward; return; }
      }
      this.moveDir = toward;
      if (dist > 270 && fighter.shunpoCooldown <= 0
        && fighter.energy.value >= 8 && this.roll(p.aggression * 0.4)) {
        pressed.push('shunpo'); // teleport in (260px)
      } else if (this.roll(0.35)) {
        pressed.push('dash');
      } else if (this.roll(0.18)) {
        pressed.push('jump');
      }
      return;
    }

    // Far: approach, poke with projectiles, buff up.
    this.moveDir = toward;
    const r = this.rand();
    if (r < p.skillRate * 0.4) {
      const kind = this.#pickSkill(sim, fighter, enemy, ['skill1', 'skill2']);
      if (kind) { pressed.push(kind); return; }
    }
    if (dist > 620 && fighter.shunpoCooldown <= 0
      && fighter.energy.value >= 8 && this.roll(p.aggression * 0.5)) {
      pressed.push('shunpo');
    } else if (this.roll(0.45)) {
      pressed.push('dash');
    } else if (this.roll(0.15)) {
      pressed.push('jump');
    }
  }
}

module.exports = { BotBrain, BOT_DIFFICULTIES, BOT_DIFFICULTY_IDS };
