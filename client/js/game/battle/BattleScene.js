import { ARENA } from '/shared/combat.mjs';
import { AnimationController } from './AnimationController.js';
import { soundFX } from './SoundFX.js';
import { SkillEffects } from './SkillEffects.js';
import { ShinjukuStage } from './ShinjukuStage.js';
import { IntroCinematic } from './IntroCinematic.js';
import { CinematicCameraController } from './CinematicCameraController.js';
import { CinematicEffects } from './CinematicEffects.js';

/**
 * Phaser 3 battle scene: Shinjuku stage, interpolated fighters,
 * impact FX (sparks, damage numbers, hitstop, screen shake).
 * All gameplay truth comes from NetworkSync snapshots.
 */
export class BattleScene extends window.Phaser.Scene {
  constructor() {
    super('BattleScene');
    this.network = null; // injected by main.js
    this.animator = new AnimationController();
    this.skillFx = new SkillEffects();
    this.effects = [];
    this.freezeUntil = 0;
    if (this.camera) this.camera.reset();
  }

  create() {
    this.stage = new ShinjukuStage(this); // SHINJUKU SHOWDOWN map
    this.introFx = new IntroCinematic(this);
    this.camera = new CinematicCameraController();
    this.impactFx = new CinematicEffects();
    this.domainG = this.add.graphics().setDepth(1);
    this.shadowG = this.add.graphics().setDepth(1);
    this.fighterG = this.add.graphics().setDepth(2);
    this.fxG = this.add.graphics().setDepth(3);
    if (this.resizeHandler) this.scale.off('resize', this.resizeHandler);
    this.resizeHandler = () => { if (this.scene.isActive()) this.layout(); };
    this.scale.on('resize', this.resizeHandler);
    this.layout();
  }

  layout() {
    const { width, height } = this.scale;
    this.viewScale = Math.min(width / ARENA.width, height / ARENA.height);
    this.offsetX = (width - ARENA.width * this.viewScale) / 2;
    this.offsetY = (height - ARENA.height * this.viewScale) / 2;
    for (const g of [this.domainG, this.shadowG, this.fighterG, this.fxG]) {
      if (!g) continue;
      g.setPosition(this.offsetX, this.offsetY);
      g.setScale(this.viewScale);
    }
    if (this.stage) this.stage.layout(this.offsetX, this.offsetY, this.viewScale);
    if (this.introFx) this.introFx.layout(this.offsetX, this.offsetY, this.viewScale);
  }

  /** Cinematic camera via CinematicCameraController (intro only). */
  #applyCamera(state) {
    const intro = state.phase === 'intro' ? state.intro : null;
    let target;
    if (state.phase === 'end' && state.winnerSlot) {
      const winner = state.fighters.find((f) => f.slot === state.winnerSlot);
      target = winner
        ? { zoom: 1.38, cx: winner.x, cy: winner.y - 150 }
        : { zoom: 1, cx: 640, cy: 360 };
    } else if (intro && this.introFx) {
      target = this.introFx.cameraTarget(intro, state.fighters);
    } else if (state.fighters.length === 2) {
      // Dynamic battle camera: zoom out when apart, push in when close,
      // follow midpoint + jump height, always keeping both in frame.
      const [a, b] = state.fighters;
      const dist = Math.abs(a.x - b.x);
      const zoom = Math.max(0.9, Math.min(1.1, 1.14 - dist / 2600));
      const midX = (a.x + b.x) / 2;
      const cx = Math.max(520, Math.min(760, 640 + (midX - 640) * 0.42));
      const highest = Math.min(a.y, b.y);
      const cy = 360 - Math.max(0, (ARENA.groundY - highest)) * 0.16;
      target = { zoom, cx, cy };
    } else {
      target = { zoom: 1, cx: 640, cy: 360 };
    }
    const { zoom, tx, ty } = this.camera.update(target, true);
    const scale = this.viewScale * zoom;
    const ox = this.offsetX + tx * this.viewScale;
    const oy = this.offsetY + ty * this.viewScale;
    for (const g of [this.domainG, this.shadowG, this.fighterG, this.fxG,
      this.introFx && this.introFx.worldG]) {
      if (!g) continue;
      g.setPosition(ox, oy);
      g.setScale(scale);
    }
    if (this.stage) this.stage.applyTransform(ox, oy, scale);
    this.camOx = ox; this.camOy = oy; this.camScale = scale;
  }

  resetFx() {
    for (const fx of this.effects) if (fx.text) fx.text.destroy();
    this.effects = [];
    this.freezeUntil = 0;
  }

  /** Discrete battle events -> FX + sound + screen feedback. */
  handleEvent(event) {
    switch (event.type) {
      case 'attack': {
        soundFX.attack();
        const stageNo = { ground1: 1, ground2: 2, ground3: 3, ground4: 4,
          air1: 2, air2: 4, dashAttack: 3 }[event.attackId] || 1;
        const color = event.characterId === 'gojo' ? 0x7fd4ff : 0xff3355;
        this.impactFx.burst(event.x + (event.facing || 1) * 74, event.y - 96, {
          count: 6 + stageNo * 4, color: [color, 0xffffff],
          speed: 4 + stageNo, size: 3.6, streak: true,
        });
        if (stageNo >= 3) {
          this.impactFx.ring(event.x + (event.facing || 1) * 80, event.y - 92, {
            color, maxRadius: 60 + stageNo * 26, width: 5, speed: 9,
          });
        }
        break;
      }
      case 'dash':
        soundFX.dash();
        this.spawnDust(event.x, ARENA.groundY, 6);
        break;
      case 'jump':
        soundFX.jump();
        break;
      case 'hit': {
        const heavy = event.launched || event.damage >= 80;
        soundFX.hit(heavy);
        this.spawnSparks(event.x, event.y, heavy ? 0xffcc44 : 0xffffff, heavy ? 18 : 11);
        this.spawnDamageNumber(event.x, event.y - 36, event.damage, heavy);
        if (event.backAttack) {
          this.spawnDamageNumber(event.x, event.y - 86, '背击!', true);
        }
        this.freezeUntil = performance.now() + (heavy ? 85 : 45); // hitstop
        // Impact ring + debris + ground dust, scaled by hit weight.
        const skillColor = event.skillId && event.skillId.startsWith('gojo')
          ? 0x57c8ff : event.skillId ? 0xff5a7a : 0xffffff;
        this.impactFx.ring(event.x, event.y, {
          color: heavy ? 0xffcc44 : skillColor,
          maxRadius: heavy ? 150 : 88, width: heavy ? 7 : 5, speed: 11,
        });
        this.impactFx.burst(event.x, event.y, {
          count: heavy ? 26 : 14,
          color: [skillColor, 0xffffff, 0xffcc44],
          speed: heavy ? 8.5 : 6, size: 4.5, streak: true,
        });
        if (heavy) this.impactFx.dust(event.x, ARENA.groundY, { count: 14, spread: 170 });
        if (this.camera) this.camera.addShake(heavy ? 7 : 2.6);
        break;
      }
      case 'block':
        soundFX.block();
        this.spawnSparks(event.x, event.y, 0x66ccff, 7);
        break;
      case 'bounce':
      case 'knockdown':
        soundFX.land();
        this.spawnDust(event.x, ARENA.groundY, 12);
        this.cameras.main.shake(110, 0.004);
        break;
      case 'skill-start': {
        soundFX.skill(event.sound);
        const envColor = event.skillId && event.skillId.startsWith('gojo')
          ? 0x57c8ff : 0xff5a7a;
        this.impactFx.burst(event.x, event.y - 84, {
          count: event.kind === 'ultimate' || event.kind === 'domain' ? 40 : 16,
          color: [envColor, 0xffffff], speed: 6.5, size: 4.5, streak: true,
        });
        this.impactFx.dust(event.x, ARENA.groundY, {
          count: event.kind === 'special' ? 20 : 8, spread: 220,
        });
        if (event.skillId === 'sukuna-spiderweb') {
          // Ground web cracks radiate from Sukuna.
          for (let i = 0; i < 7; i += 1) {
            this.impactFx.ring(event.x, ARENA.groundY + 8, {
              color: 0xff3355, maxRadius: 90 + i * 46, width: 3.4, speed: 7,
            });
          }
        }
        if (['ultimate', 'domain', 'awakening'].includes(event.kind)) {
          this.cameras.main.flash(220, 255, 255, 255, false);
          if (this.camera) this.camera.addImpact(0.45);
        }
        break;
      }
      case 'destruction-stage':
        // Street visibly worsens: dust falls across the stage.
        for (const x of [220, 640, 1060]) {
          this.impactFx.dust(x, ARENA.groundY, { count: 22, spread: 340 });
        }
        if (this.camera) this.camera.addShake(6);
        soundFX.land();
        break;
      case 'explosion':
        soundFX.hit(true);
        this.spawnSparks(event.x, event.y, 0xff8a2a, 26);
        this.spawnDust(event.x, ARENA.groundY, 10);
        this.cameras.main.shake(180, 0.007);
        break;
      case 'infinity-block':
        soundFX.block();
        this.spawnSparks(event.x, event.y, 0x66ccff, 9);
        break;
      case 'domain-slash':
        soundFX.skill('slash');
        this.spawnSparks(event.x, event.y - 80, 0xffffff, 8);
        break;
      case 'domain-void':
        soundFX.skill('blue');
        this.spawnSparks(event.x, event.y - 100, 0xbfe9ff, 10);
        break;
      case 'rct-heal': {
        soundFX.skill('rct');
        for (let i = 0; i < 42; i += 1) {
          this.effects.push({
            kind: 'heal', x: event.x + (Math.random() - 0.5) * 90,
            y: event.y - Math.random() * 30,
            vx: (Math.random() - 0.5) * 1.2, vy: -2.2 - Math.random() * 2.4,
            life: 1, decay: 0.014 + Math.random() * 0.012,
            color: i % 3 === 0 ? 0xffffff : 0x51ff9e,
          });
        }
        this.spawnDamageNumber(event.x, event.y - 170, `+${event.healed}`, true);
        this.cameras.main.flash(200, 140, 255, 190, false);
        break;
      }
      case 'fusion-start':
        soundFX.skill('fusion');
        this.spawnSparks(event.blueX, event.blueY, 0x2288ff, 18);
        this.spawnSparks(event.redX, event.redY, 0xff2244, 18);
        this.spawnSparks(event.x, event.y, 0x9b30ff, 14);
        this.cameras.main.flash(180, 180, 120, 255, false);
        break;
      case 'fusion-complete':
        soundFX.skill('ultimate-purple');
        this.spawnSparks(event.x, event.y, 0x9b30ff, 34);
        this.spawnSparks(event.x, event.y, 0xffffff, 16);
        this.cameras.main.flash(260, 220, 180, 255, false);
        this.cameras.main.shake(280, 0.009);
        break;
      case 'field-settle':
        this.spawnSparks(event.x, event.y,
          event.skillId === 'gojo-blue' ? 0x2288ff : 0xff2244, 10);
        break;
      case 'field-expire':
        this.spawnSparks(event.x, event.y,
          event.skillId === 'gojo-blue' ? 0x2288ff : 0xff2244, 8);
        break;
      case 'domain-clash':
        soundFX.ko();
        this.cameras.main.flash(320, 255, 255, 255, false);
        this.cameras.main.shake(320, 0.01);
        break;
      case 'qte-result':
        if (this.introFx) this.introFx.onEvent(event, this.camera);
        if (event.result === 'correct') {
          if (event.stage === 'chant') soundFX.chant(event.index);
          else soundFX.defenseHit();
        } else if (event.stage === 'defense') soundFX.defenseFail();
        else soundFX.qteBad();
        break;
      case 'intro-grade':
        soundFX.gradeSting(event.grade === 'PERFECT');
        break;
      case 'intro-fusion':
        if (this.introFx) this.introFx.onEvent(event, this.camera);
        soundFX.purpleCharge();
        break;
      case 'intro-fire':
        if (this.introFx) this.introFx.onEvent(event, this.camera);
        soundFX.skill('ultimate-purple');
        break;
      case 'intro-impact':
        if (this.introFx) this.introFx.onEvent(event, this.camera);
        soundFX.introImpact();
        break;
      case 'intro-damage':
        if (this.introFx) this.introFx.onEvent(event, this.camera);
        break;
      case 'round-end':
        if (event.reason === 'ko') soundFX.ko();
        break;
      default:
        break;
    }
  }

  spawnSparks(x, y, color, count) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2.4 + Math.random() * 6;
      this.effects.push({
        kind: 'spark', x, y,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 1.5,
        life: 1, decay: 0.05 + Math.random() * 0.05, color,
      });
    }
  }

  spawnDust(x, y, count) {
    for (let i = 0; i < count; i += 1) {
      this.effects.push({
        kind: 'dust', x: x + (Math.random() - 0.5) * 50, y: y - Math.random() * 8,
        vx: (Math.random() - 0.5) * 3.4, vy: -Math.random() * 1.6,
        life: 1, decay: 0.03 + Math.random() * 0.03, color: 0x9aa3bd,
      });
    }
  }

  spawnDamageNumber(x, y, damage, heavy) {
    const text = this.add.text(0, 0, String(damage), {
      fontFamily: 'Arial Black, sans-serif',
      fontSize: heavy ? '40px' : '29px',
      color: heavy ? '#ffcc44' : '#ffffff',
      stroke: '#0a0c1c', strokeThickness: 5,
    }).setOrigin(0.5).setDepth(4);
    this.effects.push({
      kind: 'damage', x, y, vx: (Math.random() - 0.5) * 1.4, vy: -2.6,
      life: 1, decay: 0.022, text,
    });
  }

  update(time) {
    if (this.stage) this.stage.update(time);
    if (!this.network) return;
    const state = this.network.getRenderState();
    if (!state) return;
    this.#applyCamera(state);
    if (this.stage && state.destruction) {
      this.stage.setDestruction(state.destruction.stage);
      this.stage.setInteractions(state.interactions);
    }

    // Domain overlay behind fighters
    this.domainG.clear();
    this.skillFx.drawDomain(this.domainG, state.domain, time);

    // Shadows
    this.shadowG.clear();
    for (const fighter of state.fighters) {
      const heightAbove = Math.max(0, ARENA.groundY - fighter.y);
      const scale = Math.max(0.35, 1 - heightAbove / 520);
      this.shadowG.fillStyle(0x000000, 0.42 * scale);
      this.shadowG.fillEllipse(fighter.x, ARENA.groundY + 12, 92 * scale, 17 * scale);
    }

    // Fighters (hitstop freezes the pose briefly on impact)
    if (performance.now() >= this.freezeUntil) {
      this.fighterG.clear();
      const sorted = [...state.fighters].sort((a, b) => a.slot - b.slot);
      for (const fighter of sorted) {
        const recoil = state.phase === 'intro' && state.intro
          && fighter.slot === state.intro.sukunaSlot && this.introFx
          ? this.introFx.recoil : 0;
        const isWinner = state.phase === 'end' && state.phaseTick > 45
          && fighter.slot === state.winnerSlot;
        const drawFighter = isWinner
          ? { ...fighter, state: 'victory', stateTick: state.phaseTick }
          : recoil ? { ...fighter, x: fighter.x + recoil } : fighter;
        this.animator.draw(this.fighterG, drawFighter, time);
      }
    }

    // Buffs + projectiles + effects
    this.fxG.clear();
    this.skillFx.drawBuffs(this.fxG, state.fighters, time);
    this.skillFx.drawProjectiles(this.fxG, state.projectiles, time);
    this.effects = this.effects.filter((fx) => fx.life > 0);
    for (const fx of this.effects) {
      fx.life -= fx.decay;
      fx.x += fx.vx;
      fx.y += fx.vy;
      if (fx.kind === 'spark') {
        fx.vy += 0.32;
        this.fxG.lineStyle(3, fx.color, Math.max(0, fx.life));
        this.fxG.beginPath();
        this.fxG.moveTo(fx.x, fx.y);
        this.fxG.lineTo(fx.x - fx.vx * 2.4, fx.y - fx.vy * 2.4);
        this.fxG.strokePath();
      } else if (fx.kind === 'heal') {
        fx.vy -= 0.03;
        this.fxG.fillStyle(fx.color, 0.85 * Math.max(0, fx.life));
        this.fxG.fillCircle(fx.x, fx.y, 3.5 + fx.life * 3);
      } else if (fx.kind === 'dust') {
        this.fxG.fillStyle(fx.color, 0.22 * Math.max(0, fx.life));
        this.fxG.fillCircle(fx.x, fx.y, 9 + (1 - fx.life) * 17);
      } else if (fx.kind === 'damage' && fx.text) {
        fx.vy += 0.07;
        fx.text.setPosition(
          (this.camOx ?? this.offsetX) + fx.x * (this.camScale ?? this.viewScale),
          (this.camOy ?? this.offsetY) + fx.y * (this.camScale ?? this.viewScale),
        );
        fx.text.setScale((this.camScale ?? this.viewScale) * (0.8 + 0.2 * fx.life));
        fx.text.setAlpha(Math.max(0, Math.min(1, fx.life * 1.6)));
        if (fx.life <= 0) fx.text.destroy();
      }
    }

    if (state.phase === 'end' && state.winnerSlot && state.phaseTick > 45) {
      const winner = state.fighters.find((f) => f.slot === state.winnerSlot);
      if (winner) {
        this.fxG.fillStyle(0x05060f, 0.34);
        this.fxG.fillRect(0, 0, ARENA.width, ARENA.height);
        if (Math.floor(time / 120) !== this.lastVictoryFx) {
          this.lastVictoryFx = Math.floor(time / 120);
          this.impactFx.burst(winner.x, winner.y - 90, {
            count: 12,
            color: winner.characterId === 'gojo'
              ? [0x57c8ff, 0x9b30ff, 0xffffff] : [0xff3355, 0x1a050c, 0xff8a5c],
            speed: 3.6, size: 4.2, streak: true,
          });
          this.impactFx.ring(winner.x, winner.y - 84, {
            color: winner.characterId === 'gojo' ? 0x57c8ff : 0xff3355,
            maxRadius: 130, width: 3.4, speed: 4.5,
          });
        }
      }
    }
    if (this.impactFx) this.impactFx.update(this.fxG, 1);
    if (this.introFx) {
      this.introFx.draw(
        state.phase === 'intro' ? state.intro : null,
        state.fighters, time, this.network.youSlot, this.camera,
      );
    }
  }
}
