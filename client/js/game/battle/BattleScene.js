import { ARENA } from '/shared/combat.mjs';
import { AnimationController } from './AnimationController.js';
import { PixelRenderer } from './PixelRenderer.js';
import { GojoRig } from './GojoRig.js';
import { SpriteFighter } from './SpriteFighter.js';
import { soundFX } from './SoundFX.js';
import { SkillEffects } from './SkillEffects.js';
import { DomainBackgrounds } from './DomainBackgrounds.js';
import { ShinjukuStage } from './ShinjukuStage.js';
import { IntroCinematic } from './IntroCinematic.js';
import { CinematicCameraController } from './CinematicCameraController.js';
import { CinematicEffects } from './CinematicEffects.js';
import { MangaFX } from './MangaFX.js';
import { PixelFx } from './PixelFx.js';
import { VICTORY } from '../../ui/victory.js';
import { ENTRANCE_LINES, entranceOffset, drawEntrance } from './EntranceFx.js';
import { drawLavaPools, drawPending, drawSummons, drawFighterMarks, drawBlackHole } from './TrioFx.js';
import { ULTIMATES, drawUltimateCast, ultimateStageFx } from './UltimateFx.js';

/**
 * Phaser 3 battle scene: Shinjuku stage, interpolated fighters,
 * impact FX (sparks, damage numbers, hitstop, screen shake).
 * All gameplay truth comes from NetworkSync snapshots.
 */
const PhaserScene = window.Phaser?.Scene ?? class {}; // CDN-fail safe

export class BattleScene extends PhaserScene {
  constructor() {
    super('BattleScene');
    this.network = null; // injected by main.js
    this.animator = new AnimationController(); // detailed vector style (Le preferred)
    this.pixelAnimator = new PixelRenderer();
    this.gojoRig = new GojoRig(); // layered skeletal sample
    this.spriteFighter = null; // created in create()
    this.skillFx = new SkillEffects();
    this.pixelFx = new PixelFx(this); // restrained pixelfx accents
    this.domainBg = new DomainBackgrounds();
    this.domainVisual = null; // { skillId, phase, startedAt, cover, domain, ageTicks }
    this.effects = [];
    this.freezeUntil = 0;
    if (this.camera) this.camera.reset();
  }

  preload() {
    // Sprite-sheet route was rolled back to vector models; these three
    // sheets (~13MB) were still preloaded every battle but never drawn.
    // Files stay in the repo — uncomment to revive the sprite route.
    // this.load.spritesheet('gojo-atlas', 'assets/characters/gojo/gojo-atlas.png',
    //   { frameWidth: 512, frameHeight: 512 });
    // this.load.spritesheet('char-gojo', 'assets/characters/gojo-sheet.png',
    //   { frameWidth: 314, frameHeight: 408 });
    // this.load.spritesheet('char-sukuna', 'assets/characters/sukuna-sheet.png',
    //   { frameWidth: 286, frameHeight: 408 });
    this.pixelFx.preload(); // pixelfx accent sheets (see PixelFx.js)
  }

  create() {
    this.domainVisual = null;
    this.stage = new ShinjukuStage(this); // SHINJUKU SHOWDOWN map
    this.introFx = new IntroCinematic(this);
    this.camera = new CinematicCameraController();
    this.impactFx = new CinematicEffects();
    this.manga = new MangaFX(); // shonen manga presentation layer
    this.spriteFighter = new SpriteFighter(this);
    this.mangaG = this.add.graphics().setDepth(4);
    this.domainG = this.add.graphics().setDepth(1);
    this.shadowG = this.add.graphics().setDepth(1);
    this.rikaG = this.add.graphics().setDepth(1.5); // Rika behind the fighters
    this.fighterG = this.add.graphics().setDepth(2);
    this.fxG = this.add.graphics().setDepth(3);
    if (this.resizeHandler) this.scale.off('resize', this.resizeHandler);
    this.resizeHandler = () => { if (this.scene.isActive()) this.layout(); };
    this.scale.on('resize', this.resizeHandler);
    this.layout();
  }

  layout() {
    const { width, height } = this.scale;
    this.viewScale = Math.min(width / ARENA.viewWidth, height / ARENA.viewHeight);
    this.offsetX = (width - ARENA.viewWidth * this.viewScale) / 2;
    this.offsetY = (height - ARENA.viewHeight * this.viewScale) / 2;
    for (const g of [this.domainG, this.shadowG, this.rikaG, this.fighterG, this.fxG, this.mangaG]) {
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
        : { zoom: 1, cx: 1280, cy: 360 };
    } else if (state.phase === 'team-swap') {
      // 车轮换人哀悼缓速: push in on the fallen fighter, then ease
      // out as the next fighter's close-up takes over (DOM overlay).
      const fallenSlot = state.team?.swap?.fallen?.[0]?.slot;
      const fallen = state.fighters.find((f) => f.slot === fallenSlot);
      const k = Math.min(1, (state.phaseTick || 0) / 90);
      target = fallen
        ? { zoom: 1 + k * 0.34, cx: fallen.x, cy: fallen.y - 110 }
        : { zoom: 1, cx: 1280, cy: 360 };
    } else if (state.phase === 'fated-title') {
      target = { zoom: 0.86, cx: 1280, cy: 360 };
    } else if (state.phase === 'fated-line') {
      const gojo = state.fighters.find((f) => f.characterId === 'gojo');
      target = gojo ? { zoom: 1.45, cx: gojo.x, cy: gojo.y - 140 }
        : { zoom: 1, cx: 1280, cy: 360 };
    } else if (state.phase === 'domain-cinematic' && state.domainCinematic) {
      // 诛伏赐死长动画镜头调度（不跳切、双人不丢）:
      // 0-25% 法庭全景双人同框 -> 25-55% 推近日车（被告仍在框内）
      // -> 55-80% 被告审判特写 -> 80-100% 法槌定格拉回全景。
      // 镜头目标按 smoothstep 混合，控制器再平滑，杜绝跳帧。
      const owner = state.fighters.find(
        (f) => f.slot === state.domainCinematic.ownerSlot);
      const defendant = state.fighters
        .filter((f) => f.active !== false && f.slot !== state.domainCinematic.ownerSlot
          && (!owner || f.side !== owner.side))
        .sort((a, b) => Math.abs(a.x - (owner?.x ?? 1280))
          - Math.abs(b.x - (owner?.x ?? 1280)))[0];
      const k = Math.min(1, (state.phaseTick || 0)
        / (state.domainCinematic.totalTicks || 270));
      const both = [owner, defendant].filter(Boolean);
      const fitZoom = (margin, cap) => {
        if (both.length < 2) return cap;
        const spread = Math.abs(both[0].x - both[1].x);
        return Math.max(0.45, Math.min(cap, 1280 / (spread + margin)));
      };
      const midX = both.length
        ? both.reduce((sum, f) => sum + f.x, 0) / both.length : 1280;
      const wide = { zoom: fitZoom(560, 0.98), cx: midX, cy: 348 };
      const ownerShot = owner ? {
        zoom: fitZoom(430, 1.32),
        cx: owner.x * 0.72 + midX * 0.28, cy: owner.y - 150,
      } : wide;
      const defShot = defendant ? {
        zoom: fitZoom(430, 1.28),
        cx: defendant.x * 0.72 + midX * 0.28, cy: defendant.y - 150,
      } : wide;
      const smooth = (a, b, x) => {
        const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
        return t * t * (3 - 2 * t);
      };
      const mix = (A, B, t) => ({
        zoom: A.zoom + (B.zoom - A.zoom) * t,
        cx: A.cx + (B.cx - A.cx) * t,
        cy: A.cy + (B.cy - A.cy) * t,
      });
      target = mix(wide, ownerShot, smooth(0.22, 0.38, k));
      target = mix(target, defShot, smooth(0.55, 0.68, k));
      target = mix(target, wide, smooth(0.82, 0.96, k));
      // Keep the frame inside the arena at the chosen zoom.
      const halfView = 640 / target.zoom;
      target.cx = halfView >= ARENA.width / 2 ? ARENA.width / 2
        : Math.max(halfView, Math.min(ARENA.width - halfView, target.cx));
      target.cy = Math.max(240, Math.min(400, target.cy));
    } else if (state.phase === 'entrance') {
      target = { zoom: 0.94, cx: 1280, cy: 350 };
    } else if (intro && this.introFx) {
      target = this.introFx.cameraTarget(intro, state.fighters);
    } else if (state.fighters.length >= 2) {
      // Dynamic battle camera framing ALL living fighters (1v1..3v3):
      // zoom out as the pack spreads, follow the midpoint, keep the
      // view inside the arena. Exponential smoothing is in the
      // camera controller; targets here are pure functions of state.
      const alive = state.fighters.filter((f) => f.hp > 0 && f.active !== false);
      const framed = alive.length ? alive : state.fighters;
      const minX = Math.min(...framed.map((f) => f.x));
      const maxX = Math.max(...framed.map((f) => f.x));
      const spread = maxX - minX;
      // 法庭领域期间留更大边距: 审判/没收/死刑演出双人不贴边不丢人。
      const courtUp = state.domain?.skillId === 'higuruma-deadly-sentencing'
        || state.courtDomain?.skillId === 'higuruma-deadly-sentencing';
      const margin = courtUp ? 580 : 460;
      const zoom = Math.max(0.45, Math.min(1.1, 1280 / (spread + margin))); // v2.31: 2560 arena extremes fit
      const halfView = 640 / zoom;
      const midX = (minX + maxX) / 2;
      const cx = halfView >= ARENA.width / 2 ? ARENA.width / 2
        : Math.max(halfView, Math.min(ARENA.width - halfView, midX));
      const highest = Math.min(...framed.map((f) => f.y));
      const cy = 360 - Math.max(0, (ARENA.groundY - highest)) * 0.14;
      target = { zoom, cx, cy };
    } else {
      target = { zoom: 1, cx: 1280, cy: 360 };
    }
    // 死刑演出镜头: 1.7秒内双人同框缓推，印章不挡住两人站位。
    const dsAge = this.deathSentence
      ? performance.now() - this.deathSentence.startedAt : Infinity;
    if (dsAge < 1700 && state.phase === 'fight') {
      const ds = this.deathSentence;
      const a = state.fighters.find((f) => f.slot === ds.slot);
      const b = state.fighters.find((f) => f.slot === ds.defenderSlot);
      const ax = a ? a.x : (ds.ownerX ?? ds.x);
      const bx = b ? b.x : ds.x;
      const spread = Math.abs(ax - bx);
      const push = Math.sin(Math.min(1, dsAge / 1700) * Math.PI);
      target = {
        zoom: Math.max(0.5, Math.min(1.05 + push * 0.16,
          1280 / (spread + 520))),
        cx: (ax + bx) / 2,
        cy: 340 - push * 22,
      };
      const halfView = 640 / target.zoom;
      target.cx = halfView >= ARENA.width / 2 ? ARENA.width / 2
        : Math.max(halfView, Math.min(ARENA.width - halfView, target.cx));
    }
    // 战斗跟随用快平滑（不拖尾丢人），演出镜头用慢平滑（不跳）。
    const cinematicCam = ['intro', 'domain-cinematic', 'team-swap',
      'fated-title', 'fated-line', 'entrance', 'end'].includes(state.phase)
      || dsAge < 1700;
    const { zoom, tx, ty } = this.camera.update(target, cinematicCam);
    const scale = this.viewScale * zoom;
    const ox = this.offsetX + tx * this.viewScale;
    const oy = this.offsetY + ty * this.viewScale;
    for (const g of [this.domainG, this.shadowG, this.rikaG, this.fighterG, this.fxG, this.mangaG,
      this.introFx && this.introFx.worldG]) {
      if (!g) continue;
      g.setPosition(ox, oy);
      g.setScale(scale);
    }
    if (this.stage) this.stage.applyTransform(ox, oy, scale);
    this.camOx = ox; this.camOy = oy; this.camScale = scale;
  }

  resetFx() {
    for (const fx of this.effects) {
      if (fx.text) fx.text.destroy();
      if (fx.shadow) fx.shadow.destroy();
      for (const g of fx.ghosts || []) g.destroy();
    }
    this.effects = [];
    this.freezeUntil = 0;
    this.domainVisual = null;
    if (this.pixelFx) this.pixelFx.clear();
    if (this.stage) this.stage.setDomainCover(0);
  }

  /**
   * Domain background state machine, driven by the authoritative
   * snapshot: domain appears -> barrier expands over the map
   * (~0.52s); domain active -> its interior IS the background and
   * the map layers hide; domain ends/clashes/round ends -> barrier
   * cracks and dissolves (~0.42s), revealing the map exactly as it
   * was (destruction stage and map kept updating underneath).
   * Stage transition also fades the domain out first.
   */
  #updateDomainVisual(state, time) {
    const IN_MS = 520;
    const OUT_MS = 420;
    // Courtroom rises during Higuruma's long cinematic too, then
    // seamlessly becomes the active domain background.
    const active = state.phase === 'fight' ? state.domain
      : state.phase === 'domain-cinematic' && state.domainCinematic
        ? { ownerSlot: state.domainCinematic.ownerSlot,
          skillId: state.domainCinematic.skillId,
          remainingTicks: 900, durationTicks: 900 }
        : null;
    let dv = this.domainVisual;
    if (active) {
      const ageTicks = Math.max(0,
        (active.durationTicks ?? 480) - (active.remainingTicks ?? 480));
      if (!dv || dv.skillId !== active.skillId || dv.phase === 'out') {
        dv = {
          skillId: active.skillId, phase: 'in', startedAt: time,
          cover: 0, domain: active, ageTicks,
        };
      } else {
        dv.domain = active;
        dv.ageTicks = ageTicks;
        if (dv.phase === 'in' && time - dv.startedAt >= IN_MS) dv.phase = 'active';
      }
    } else if (dv && dv.phase !== 'out') {
      dv = { ...dv, phase: 'out', startedAt: time, fromCover: dv.cover ?? 1 };
    }
    if (dv) {
      if (dv.phase === 'in') {
        const k = Math.max(0, Math.min(1, (time - dv.startedAt) / IN_MS));
        dv.cover = 1 - (1 - k) * (1 - k); // ease-out swallow
        if (k >= 1) dv.phase = 'active';
      } else if (dv.phase === 'active') {
        dv.cover = 1;
      } else {
        const k = Math.max(0, Math.min(1, (time - dv.startedAt) / OUT_MS));
        dv.cover = (dv.fromCover ?? 1) * (1 - k * k); // ease-in dissolve
        if (k >= 1) dv = null;
      }
    }
    this.domainVisual = dv;
    const cover = dv ? dv.cover : 0;
    if (this.stage) this.stage.setDomainCover(cover);
    this.domainG.clear();
    if (!dv) return;
    const domain = { ...dv.domain, ageTicks: dv.ageTicks };
    if (dv.skillId === 'yuta-true-love') {
      this.skillFx.drawYutaDomain(this.domainG, domain, time, cover);
    } else if (!this.domainBg.draw(this.domainG, domain, time, cover)) {
      this.skillFx.drawDomain(this.domainG, domain, time); // unknown fallback
    }
    const owner = state.fighters.find((f) => f.slot === dv.domain.ownerSlot);
    const origin = owner
      ? { x: owner.x, y: owner.y - 110 } : { x: 1280, y: 360 };
    this.domainBg.drawTransition(this.domainG, dv.skillId, cover, dv.phase, time, origin);
  }

  /** Discrete battle events -> FX + sound + screen feedback. */
  handleEvent(event) {
    switch (event.type) {
      case 'attack': {
        soundFX.attack();
        const stageNo = { ground1: 1, ground2: 2, ground3: 3, ground4: 4,
          air1: 2, air2: 4, dashAttack: 3 }[event.attackId] || 1;
        const color = event.characterId === 'gojo' ? 0x7fd4ff
          : event.characterId === 'jogo' ? 0xff7a1f : 0xff3355;
        this.impactFx.burst(event.x + (event.facing || 1) * 74, event.y - 96, {
          count: 6 + stageNo * 4, color: [color, 0xffffff],
          speed: 4 + stageNo, size: 3.6, streak: true,
        });
        if (stageNo >= 2 && this.manga) {
          this.manga.speedLines(event.x + (event.facing || 1) * 60, event.y - 92,
            { color, intensity: stageNo >= 4 ? 1.3 : 0.7 });
        }
        if (stageNo >= 3) {
          this.impactFx.ring(event.x + (event.facing || 1) * 80, event.y - 92, {
            color, maxRadius: 60 + stageNo * 26, width: 5, speed: 9,
          });
        }
        break;
      }
      case 'shunpo': {
        soundFX.dash();
        // Afterimages along the teleport path + vanish/appear rings.
        for (let i = 0; i <= 4; i += 1) {
          const gx = event.fromX + (event.x - event.fromX) * (i / 4);
          this.impactFx.ring(gx, event.y - 70, {
            color: 0xbfe9ff, maxRadius: 46 - i * 5, width: 3.4, speed: 9,
          });
          this.spawnSparks(gx, event.y - 70, 0xbfe9ff, 4);
        }
        if (this.manga) this.manga.speedLines(event.x, event.y - 80, { intensity: 0.9 });
        break;
      }
      case 'double-jump':
        soundFX.jump();
        this.impactFx.ring(event.x, event.y + 4, { color: 0xffffff, maxRadius: 66, width: 4, speed: 10 });
        break;
      case 'tech-roll':
        soundFX.dash();
        this.spawnDust(event.x, ARENA.groundY, 10);
        this.spawnDamageNumber(event.x, event.y - 150, '受身!', false);
        break;
      case 'dash':
        soundFX.dash();
        if (this.manga) this.manga.speedLines(event.x, event.y - 80, { intensity: 0.55 });
        this.spawnDust(event.x, ARENA.groundY, 6);
        break;
      case 'jump':
        soundFX.jump();
        break;
      case 'hit': {
        const heavy = event.launched || event.damage >= 80;
        // Restrained pixelfx accent: skill hits only, anchored to the
        // real impact point, sized by tier (see PixelFx.js rules).
        {
          const render0 = this.network && this.network.getRenderState
            ? this.network.getRenderState() : null;
          const atk = render0 && render0.fighters.find(
            (f) => f.slot === event.attackerSlot);
          this.pixelFx.hitAccent(event,
            atk ? atk.characterId : null, atk ? atk.facing : 1);
        }
        if (event.skillId === 'yuta-pure-love' && this.manga) {
          this.manga.impactFrame(event.x, event.y - 80, { intensity: 2 });
          this.manga.speedLines(event.x, event.y - 80, { intensity: 2.2, color: 0x7a2bff });
          this.impactFx.burst(event.x, event.y - 80, {
            count: 90, color: [0x7a2bff, 0x2a0a4a, 0xe6ccff], speed: 11, size: 6, streak: true,
          });
          this.impactFx.ring(event.x, event.y - 80, { color: 0x9b4dff, maxRadius: 240, width: 7, speed: 10 });
          if (this.camera) this.camera.addImpact(1.1);
        }
        if (ULTIMATES[event.skillId]) {
          // 奥义 stage 1 (stages 2-5 arrive as server ultimate-stage
          // events with escalating hitstop + slow-mo finale).
          ultimateStageFx(this, { ...event, groundY: ARENA.groundY }, 1);
        }
        if (event.skillId === 'sukuna-cleave') {
          // 捌命中: multi-slash cutting + lingering slash scars
          this.clawMarks = this.clawMarks || [];
          for (let i = 0; i < 3; i += 1) {
            this.clawMarks.push({ x: event.x + (i - 1) * 26, y: event.y + (i - 1) * 18, life: 1 });
          }
          if (this.clawMarks.length > 9) this.clawMarks.splice(0, this.clawMarks.length - 9);
          this.impactFx.burst(event.x, event.y, {
            count: 46, color: [0xff3355, 0x1a050c, 0xffffff], speed: 10, size: 5, streak: true,
          });
          this.spawnDamageNumber(event.x, event.y - 110, '捌', true);
          if (this.manga) this.manga.speedLines(event.x, event.y, { intensity: 1.6, color: 0xff3355 });
        }
        if (event.skillId === 'sukuna-dismantle') {
          // 解十字围杀命中: slash scar + 解 mark per connecting slash.
          this.clawMarks = this.clawMarks || [];
          this.clawMarks.push({ x: event.x, y: event.y, life: 1 });
          if (this.clawMarks.length > 8) this.clawMarks.shift();
          this.impactFx.burst(event.x, event.y, {
            count: 30, color: [0xff3355, 0x1a050c, 0xffffff], speed: 9, size: 5, streak: true,
          });
          this.spawnDamageNumber(event.x, event.y - 110, '解', true);
          if (this.manga) this.manga.speedLines(event.x, event.y, { intensity: 1.1, color: 0xff3355 });
        }
        if (event.skillId === 'yuji-blood-edge') {
          // Blood blade bursts on impact: blood spray + slash ring.
          this.impactFx.burst(event.x, event.y, {
            count: 38, color: [0xd81f3e, 0x7d0d22, 0xff7a8a], speed: 9, size: 5, streak: true,
          });
          this.impactFx.ring(event.x, event.y, {
            color: 0xe83a52, maxRadius: 120, width: 6, speed: 12,
          });
          if (this.manga) {
            this.manga.speedLines(event.x, event.y, { intensity: 1.2, color: 0xd81f3e });
          }
        }
        if (!event.skillId && event.attackId) {
          // Yuji normal-hit language per stage (other fighters keep the
          // generic impact below): fist-wind ring, elbow sweep ring,
          // smash ground shockwave; blue while enchanted.
          const render = this.network && this.network.getRenderState
            ? this.network.getRenderState() : null;
          const attacker = render && render.fighters.find(
            (f) => f.slot === event.attackerSlot);
          if (attacker && attacker.characterId === 'yuji') {
            const enchanted = (attacker.buffs?.statuses || [])
              .some((s) => s.statusId === 'cursed-fist');
            const main = enchanted ? 0x33c8ff : 0xff7a59;
            if (event.attackId === 'ground3') {
              this.impactFx.ring(event.x, event.y, {
                color: main, maxRadius: 104, width: 6, speed: 12,
              });
              this.impactFx.burst(event.x, event.y, {
                count: 20, color: [main, 0xffffff], speed: 8, size: 4.5, streak: true,
              });
            } else if (event.attackId === 'ground4' || event.attackId === 'air2') {
              this.impactFx.ring(event.x, ARENA.groundY + 4, {
                color: main, maxRadius: 190, width: 7, speed: 11,
              });
              this.impactFx.dust(event.x, ARENA.groundY, { count: 18, spread: 220 });
            } else {
              this.impactFx.ring(event.x, event.y, {
                color: main, maxRadius: event.attackId === 'ground2' ? 96 : 72,
                width: 5, speed: 12,
              });
            }
          } else if (attacker && attacker.characterId === 'jogo') {
            // Flame-claw hits: ember burst + lava ring, ground
            // shockwave on the stage-4 slam.
            this.impactFx.burst(event.x, event.y, {
              count: 18, color: [0xff7a1f, 0xffd23c, 0xffffff],
              speed: 7.5, size: 4.4, streak: true,
            });
            this.impactFx.ring(event.x, event.y, {
              color: 0xff8a2a,
              maxRadius: event.attackId === 'ground4' ? 150 : 92,
              width: 5.5, speed: 12,
            });
            if (event.attackId === 'ground4' || event.attackId === 'air2') {
              this.impactFx.ring(event.x, ARENA.groundY + 4, {
                color: 0xff7a1f, maxRadius: 200, width: 7, speed: 11,
              });
              this.impactFx.dust(event.x, ARENA.groundY, { count: 18, spread: 230 });
            }
          }
        }
        if (event.skillId && event.skillId.startsWith('jogo')) {
          // Lava burst on every Jogo skill hit; the meteor adds a
          // ground shockwave + manga impact frame.
          this.impactFx.burst(event.x, event.y, {
            count: event.skillId === 'jogo-maximum-meteor' ? 64 : 30,
            color: [0xff7a1f, 0xffd23c, 0xc93a08], speed: 9.5, size: 5.4, streak: true,
          });
          this.impactFx.ring(event.x, event.y, {
            color: 0xff8a2a,
            maxRadius: event.skillId === 'jogo-maximum-meteor' ? 230 : 118,
            width: 6.5, speed: 12,
          });
          if (event.skillId === 'jogo-maximum-meteor') {
            this.impactFx.ring(event.x, ARENA.groundY + 5, {
              color: 0xff7a1f, maxRadius: 300, width: 8, speed: 13,
            });
            this.impactFx.dust(event.x, ARENA.groundY, { count: 26, spread: 320 });
            if (this.manga) {
              this.manga.impactFrame(event.x, event.y, { intensity: 1.9 });
              this.manga.speedLines(event.x, event.y, { intensity: 2, color: 0xff7a1f });
            }
            if (this.camera) this.camera.addImpact(1);
          }
        }
        if (event.skillId === 'yuta-cursed-wave') {
          // Crescent shatters on impact: blue-white shards + slash ring.
          this.impactFx.burst(event.x, event.y, {
            count: 34, color: [0xffffff, 0x9fdcff, 0x3fa9f5], speed: 9, size: 5, streak: true,
          });
          this.impactFx.ring(event.x, event.y, {
            color: 0x9fdcff, maxRadius: 130, width: 6, speed: 12,
          });
          if (this.manga) {
            this.manga.speedLines(event.x, event.y, { intensity: 1.3, color: 0x9fdcff });
          }
        }
        if (event.armored) {
          // Super armor: hit lands but the skill does not flinch —
          // Yuji H 1s window / Yuta H charge. Show it loud.
          this.spawnDamageNumber(event.x, event.y - 120, '霸体!', true);
          this.impactFx.ring(event.x, event.y - 40, {
            color: 0xff2038, maxRadius: 96, width: 6, speed: 11,
          });
          this.impactFx.ring(event.x, event.y - 40, {
            color: 0x1a050c, maxRadius: 72, width: 4, speed: 9,
          });
        }
        soundFX.hit(heavy);
        this.spawnSparks(event.x, event.y, heavy ? 0xffcc44 : 0xffffff, heavy ? 18 : 11);
        // Manga damage numbers: tier by weight, drift along the
        // knockback direction, spawn beside the defender's head so
        // the body stays readable.
        this.spawnDamageNumber(event.x, event.y - 58, event.damage, heavy, null, {
          tier: event.crit ? 'crit' : heavy ? 'heavy' : 'normal',
          dir: event.dir || 1, launched: event.launched,
        });
        if (event.comboCount >= 2) {
          this.spawnComboTotal(event);
        }
        if (event.backAttack) {
          this.spawnDamageNumber(event.x, event.y - 86, '背击!', true);
        }
        this.freezeUntil = performance.now() + (heavy ? 85 : 45); // hitstop
        // Impact ring + debris + ground dust, scaled by hit weight.
        const skillColor = event.skillId && event.skillId.startsWith('gojo')
          ? 0x57c8ff
          : event.skillId && event.skillId.startsWith('yuta') ? 0x9fe0ff
            : event.skillId && event.skillId.startsWith('jogo') ? 0xff7a1f
              : event.skillId ? 0xff5a7a : 0xffffff;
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
        if (this.manga) {
          this.manga.inkBurst(event.x, event.y, { intensity: heavy ? 1.4 : 0.8 });
          this.manga.speedLines(event.x, event.y, { color: skillColor, intensity: heavy ? 1.5 : 0.8 });
          if (heavy) this.manga.impactFrame(event.x, event.y, { intensity: 1 });
          if (event.launched) this.manga.panelSplit(skillColor);
        }
        if (this.camera) this.camera.addShake(heavy ? 7 : 2.6);
        break;
      }
      case 'block':
        soundFX.block();
        this.spawnSparks(event.x, event.y, 0xffd94d, 12);
        this.spawnDamageNumber(event.x, event.y - 30, `-${event.damage}`, false);
        this.impactFx.ring(event.x, event.y, {
          color: 0xffd94d, maxRadius: 62, width: 4, speed: 10,
        });
        break;
      case 'guard-break': {
        soundFX.blackFlash(3);
        const label = event.cause === 'blackflash' ? '黑闪破防!'
          : event.cause === 'unblockable' ? '不可防御・破防!' : '破防!';
        this.spawnDamageNumber(event.x, event.y - 90, label, true);
        this.impactFx.burst(event.x, event.y, {
          count: 44, color: [0xffd94d, 0xffffff, 0xff2244], speed: 10, size: 5, streak: true,
        });
        this.impactFx.ring(event.x, event.y, {
          color: 0xffd94d, maxRadius: 170, width: 8, speed: 12,
        });
        if (this.manga) {
          this.manga.impactFrame(event.x, event.y, { intensity: 1.5 });
          this.manga.speedLines(event.x, event.y, { intensity: 1.8, color: 0xffd94d });
        }
        if (this.camera) this.camera.addImpact(0.8);
        this.cameras.main.flash(140, 255, 217, 77, false);
        break;
      }
      case 'purple-burst':
        this.impactFx.burst(event.x, event.y, {
          count: 80, color: [0x9b30ff, 0xc77dff, 0x2a0a4a, 0xffffff], speed: 11, size: 6, streak: true,
        });
        this.impactFx.ring(event.x, event.y, {
          color: 0x9b30ff, maxRadius: 260, width: 9, speed: 12,
        });
        this.spawnDamageNumber(event.x, event.y - 110, '虚式・茈 二段爆裂', true);
        if (this.camera) this.camera.addImpact(1);
        break;
      case 'domain-attack': {
        const colors = { 'info-pillar': [0x9fe0ff, 0xffffff, 0x57c8ff],
          'slash-sweep': [0xff2244, 0xffffff, 0x2a0a12],
          'soul-fist': [0x57c8ff, 0xffffff, 0xffd94d],
          'sword-rain': [0xdfe9ff, 0x9fe0ff, 0xffffff],
          'giant-hand': [0xb8c4d8, 0xffffff, 0x6a7a94],
          'magma-pillar': [0xff7a1f, 0xffc21f, 0xff3a00],
          'gravity-pillar': [0x9b30ff, 0x2a0a4a, 0xc77dff] };
        const cols = colors[event.kind] || [0xffd94d, 0xffffff];
        this.impactFx.burst(event.x, ARENA.groundY - 90, {
          count: 60, color: cols, speed: 10, size: 6, streak: true });
        this.impactFx.ring(event.x, ARENA.groundY - 30, {
          color: cols[0], maxRadius: event.radius || 150, width: 8, speed: 12 });
        if (event.kind === 'slash-sweep' && this.manga) {
          this.manga.speedLines(event.x, ARENA.groundY - 120, { intensity: 2, color: 0xff2244 });
        }
        if (this.camera) this.camera.addImpact(0.7);
        soundFX.skill('skill');
        break;
      }
      case 'eruption':
        this.impactFx.burst(event.x, ARENA.groundY - 70, {
          count: 55, color: [0xff7a1f, 0xffc21f, 0x3a0d02], speed: 10, size: 6, streak: true });
        this.spawnDust(event.x, ARENA.groundY, 14);
        if (this.camera) this.camera.addImpact(0.6);
        break;
      case 'soul-detonate':
        this.spawnDamageNumber(event.x, event.y - 60, `灵魂刻印引爆 x${event.marks}!`, true);
        this.impactFx.burst(event.x, event.y, {
          count: 70, color: [0xb8c4d8, 0xffffff, 0x57c8ff], speed: 11, size: 6, streak: true });
        break;
      case 'clone-swap':
        this.spawnDamageNumber(event.x, event.y - 170, '换位!', true);
        this.impactFx.ring(event.fromX, event.fromY - 80, { color: 0xb8c4d8, maxRadius: 110, width: 5, speed: 10 });
        this.impactFx.ring(event.x, event.y - 80, { color: 0xffffff, maxRadius: 130, width: 6, speed: 11 });
        break;
      case 'gravity-switch':
        this.spawnDamageNumber(event.x, event.y - 60,
          event.state === 'float' ? '重力・浮空!' : '重力・压地!', true);
        break;
      case 'summon-down':
        this.impactFx.burst(event.x, event.y, {
          count: 46, color: [0x9b30ff, 0xc88a7a, 0xffffff], speed: 9, size: 5.5, streak: true });
        break;
      case 'summon-attack':
        this.spawnSparks(event.targetX, event.targetY, 0xc77dff, 8);
        break;
      case 'lava-burn':
        this.spawnSparks(event.x, event.y, 0xff7a1f, 6);
        this.spawnDamageNumber(event.x, event.y - 24, `-${event.damage}`, false);
        break;
      case 'uzumaki-absorb':
        this.spawnDamageNumber(event.x, event.y - 70, `漩涡吸收 +${event.bonus}!`, true);
        this.impactFx.ring(event.x, event.y, { color: 0x9b30ff, maxRadius: 220, width: 8, speed: 10 });
        break;
      case 'mahito-form':
        this.spawnDamageNumber(event.x, event.y - 220, '遍杀即灵体!', true);
        break;
      case 'void-zone-damage':
        this.spawnSparks(event.x, event.y, 0xc77dff, 8);
        this.spawnDamageNumber(event.x, event.y - 24, `-${event.damage}`, false);
        break;
      case 'field-damage': // 五条苍/赫力场持续伤害 (v2.32.1: 此前客户端无此 case, 飘字被吞)
        this.spawnSparks(event.x, event.y + 30,
          event.color === '#ff5a7a' ? 0xff5a7a : 0x57c8ff, 7);
        this.spawnDamageNumber(event.x, event.y - 24, `-${event.damage}`,
          false, event.color);
        break;
      case 'soul-erosion': // 真人灵魂侵蚀 DoT
        this.spawnSparks(event.x, event.y, 0xb8c4d8, 6);
        this.spawnDamageNumber(event.x, event.y - 24, `-${event.damage}`, false, '#b8c4d8');
        break;
      case 'bleed-apply':
        this.spawnDamageNumber(event.x, event.y - 140, '流血！', false, '#ff3355');
        this.spawnSparks(event.x, event.y, 0xd81f3e, 14);
        break;
      case 'bleed': // 宿傩流血 DoT 血滴
        this.spawnSparks(event.x, event.y, 0xd81f3e, 8);
        this.spawnDamageNumber(event.x, event.y - 24, `-${event.damage}`, false, '#ff3355');
        break;
      case 'soul-scar': // 真希斩魂灵魂创伤 DoT
        this.spawnSparks(event.x, event.y, 0x9fd4ff, 6);
        this.spawnDamageNumber(event.x, event.y - 24, `-${event.damage}`, false, '#9fd4ff');
        break;
      case 'summon-hit':
        this.spawnSparks(event.x, event.y, 0xc77dff, 8);
        this.spawnDamageNumber(event.x, event.y - 24, `-${event.damage}`, false);
        break;
      case 'bounce':
      case 'knockdown':
        soundFX.land();
        this.spawnDust(event.x, ARENA.groundY, 12);
        this.cameras.main.shake(110, 0.004);
        break;
      case 'skill-start': {
        soundFX.skill(event.sound);
        this.pixelFx.castAccent(event, ARENA.groundY);
        const envColor = event.skillId && event.skillId.startsWith('gojo')
          ? 0x57c8ff
          : event.skillId && event.skillId.startsWith('yuta') ? 0x9fe0ff
            : event.skillId && event.skillId.startsWith('toji') ? 0x8fb8d8
              : event.skillId && event.skillId.startsWith('jogo') ? 0xff7a1f : 0xff5a7a;
        this.impactFx.burst(event.x, event.y - 84, {
          count: event.kind === 'ultimate' || event.kind === 'domain' ? 40 : 16,
          color: [envColor, 0xffffff], speed: 6.5, size: 4.5, streak: true,
        });
        this.impactFx.dust(event.x, ARENA.groundY, {
          count: event.kind === 'special' ? 20 : 8, spread: 220,
        });
        if (event.skillId === 'yuta-pure-love' && this.manga) {
          // Charge begins: name call only — the 2.5s gather does the rest.
          this.manga.impactFrame(event.x, event.y - 96, { intensity: 1.8 });
          this.manga.speedLines(event.x, event.y - 96, { intensity: 2, color: 0x9fe0ff });
          this.impactFx.burst(event.x, event.y - 96, {
            count: 70, color: [0x9fe0ff, 0x7a2bff, 0xffffff], speed: 9, size: 5.5, streak: true,
          });
          if (this.camera) this.camera.addImpact(1);
        }
        if (event.skillId === 'yuji-cursed-fist') {
          // Knuckle-clash ignition: blue burst + ring at the fists.
          const fx = event.x + (event.facing || 1) * 42;
          this.impactFx.burst(fx, event.y - 102, {
            count: 42, color: [0x33c8ff, 0x1e6bff, 0xbdf3ff], speed: 8, size: 5, streak: true,
          });
          this.impactFx.ring(fx, event.y - 102, {
            color: 0x33c8ff, maxRadius: 110, width: 6, speed: 12,
          });
          if (this.manga) {
            this.manga.speedLines(fx, event.y - 102, { intensity: 1, color: 0x33c8ff });
          }
          if (this.camera) this.camera.addImpact(0.35);
        }
        if (event.skillId === 'sukuna-spiderweb') {
          // 斩网扩散: three expanding web rings + crack bursts.
          for (let i = 0; i < 9; i += 1) {
            this.impactFx.ring(event.x, ARENA.groundY + 8, {
              color: i % 3 ? 0xff3355 : 0xffffff,
              maxRadius: 80 + i * 52, width: 3.6, speed: 8,
            });
          }
          this.impactFx.burst(event.x, ARENA.groundY - 10, {
            count: 44, color: [0xff3355, 0x1a050c, 0xffffff],
            speed: 9, size: 4.5, streak: true,
          });
          if (this.camera) this.camera.addImpact(0.4);
        }
        if (event.skillId === 'yuji-black-flash-rush') {
          // 霸体字幕: 1s super armor from cast — hits hurt, never interrupt.
          this.spawnDamageNumber(event.x, event.y - 196, '霸体・1秒', true);
          this.impactFx.ring(event.x, event.y - 82, {
            color: 0xff2038, maxRadius: 150, width: 6, speed: 11,
          });
          this.impactFx.burst(event.x, event.y - 82, {
            count: 36, color: [0xff2038, 0x1a050c, 0xffffff],
            speed: 8, size: 5, streak: true,
          });
        }
        if (event.skillId === 'yuji-soul-punch') {
          // 升龙蓄势: ground crack ring + rising pressure column.
          this.impactFx.ring(event.x, ARENA.groundY + 6, {
            color: 0xffb03c, maxRadius: 150, width: 5, speed: 10,
          });
          this.impactFx.burst(event.x + (event.facing || 1) * 50, event.y - 60, {
            count: 40, color: [0x33c8ff, 0xffb03c, 0xffffff],
            speed: 8, size: 5, streak: true,
          });
        }
        if (['ultimate', 'domain', 'awakening'].includes(event.kind)) {
          if (this.manga && event.skillId) {
            if (event.kind === 'domain') {
              // Buff-type G （幻兽琥珀/术师狩猎） is NOT a domain: show
              // the skill name, never 「领域展开」.
              const notDomain = ['kashimo-mythical-beast', 'toji-hunt',
                'nanami-overtime-form', 'maki-asura', 'nobara-nail-array',
                'yuki-star-limit']
                .includes(event.skillId);
              this.spawnDamageNumber(event.x, event.y - 190,
                notDomain ? (event.name || '') : '领域展开', true,
                null, { tier: 'manga', dir: event.facing || 1 });
            } else if (ULTIMATES[event.skillId]) {
              // 奥义专属字幕台词 + 技能名特写
              const ult = ULTIMATES[event.skillId];
              this.spawnDamageNumber(event.x, event.y - 226, ult.line,
                true, null, { tier: 'manga', dir: event.facing || 1 });
              this.manga.showCutIn(ult.characterId, event.name || '');
              this.manga.panelSplit(ult.colors[0]);
            } else {
              this.manga.showCutIn(
                event.skillId.startsWith('gojo') ? 'gojo' : 'sukuna',
                event.name || '');
            }
            this.manga.speedLines(event.x, event.y - 90, { color: envColor, intensity: 1.6, inward: true });
          }
          this.cameras.main.flash(220, 255, 255, 255, false);
          if (this.camera) this.camera.addImpact(0.45);
        }
        break;
      }
      case 'ultimate-stage': {
        soundFX.hit(event.final);
        ultimateStageFx(this, event, event.stage);
        if (event.hitstop) {
          this.freezeUntil = Math.min(performance.now() + 260, Math.max(
            this.freezeUntil,
            performance.now() + Math.min(16, event.hitstop) * 16.7));
        }
        if (event.final) this.cameras.main.flash(200, 255, 244, 230, false);
        break;
      }
      case 'projectile-spawn':
        if (event.skillId === 'sukuna-cleave') {
          // 捌命中: multi-slash cutting + lingering slash scars
          this.clawMarks = this.clawMarks || [];
          for (let i = 0; i < 3; i += 1) {
            this.clawMarks.push({ x: event.x + (i - 1) * 26, y: event.y + (i - 1) * 18, life: 1 });
          }
          if (this.clawMarks.length > 9) this.clawMarks.splice(0, this.clawMarks.length - 9);
          this.impactFx.burst(event.x, event.y, {
            count: 46, color: [0xff3355, 0x1a050c, 0xffffff], speed: 10, size: 5, streak: true,
          });
          this.spawnDamageNumber(event.x, event.y - 110, '捌', true);
          if (this.manga) this.manga.speedLines(event.x, event.y, { intensity: 1.6, color: 0xff3355 });
        }
        if (event.skillId === 'yuji-blood-edge') {
          // Blood blade leaves the hand: blood spray + slash ring.
          this.impactFx.burst(event.x, event.y, {
            count: 30, color: [0xd81f3e, 0xff7a8a, 0x7d0d22], speed: 8, size: 4.5, streak: true,
          });
          this.impactFx.ring(event.x, event.y, {
            color: 0xe83a52, maxRadius: 96, width: 5, speed: 13,
          });
          if (this.manga) {
            this.manga.speedLines(event.x, event.y, { intensity: 1.1, color: 0xd81f3e });
          }
          soundFX.skill('skill');
        }
        if (event.skillId === 'yuta-pure-love') {
          // Full charge released: flash, ring and recoil burst.
          this.cameras.main.flash(180, 230, 204, 255, false);
          this.impactFx.ring(event.x, event.y, {
            color: 0xc792ff, maxRadius: 260, width: 10, speed: 14,
          });
          this.impactFx.burst(event.x, event.y, {
            count: 84, color: [0xffffff, 0xc792ff, 0x7a2bff], speed: 11, size: 6, streak: true,
          });
          if (this.manga) {
            this.manga.speedLines(event.x, event.y, { intensity: 2, color: 0x9b4dff });
          }
          if (this.camera) this.camera.addImpact(0.8);
          soundFX.skill('ultimate');
        }
        break;
      case 'rika-summon':
        if (this.manga) this.manga.impactFrame(event.x, event.y - 130, { intensity: 1.4 });
        this.spawnDamageNumber(event.x, event.y - 205, '里香降临', true);
        if (this.camera) this.camera.addImpact(0.6);
        break;
      case 'rika-attack': {
        // Claw marks: three parallel diagonal slashes with purple glow.
        if (this.manga) this.manga.inkBurst(event.x, event.y, 0x7a2bff, 0.8);
        this.clawMarks = this.clawMarks || [];
        this.clawMarks.push({ x: event.x, y: event.y, life: 1 });
        this.rikaSwingAt = performance.now();
        if (this.clawMarks.length > 6) this.clawMarks.shift();
        break;
      }
      case 'cross-slash-start': // 解锁定十字: ring on the locked point
        this.impactFx.ring(event.x, event.y, {
          color: 0xff3355, maxRadius: 90, width: 4, speed: 8,
        });
        this.spawnDamageNumber(event.x, event.y - 150, '解・十字围杀', true);
        break;
      case 'cleave-lock':
        this.spawnDamageNumber(event.x, event.y - 120, '捌・五斩锁定', true);
        this.impactFx.ring(event.x, event.y, {
          color: 0xff3355, maxRadius: 110, width: 4, speed: 9,
        });
        break;
      case 'cleave-slash': {
        this.impactFx.burst(event.x, event.y, {
          count: event.final ? 60 : 34,
          color: [0xff3355, 0x1a050c, 0xffffff], speed: 10, size: 5, streak: true,
        });
        this.clawMarks = this.clawMarks || [];
        this.clawMarks.push({ x: event.x, y: event.y, life: 1 });
        if (this.clawMarks.length > 9) this.clawMarks.shift();
        this.spawnDamageNumber(event.x, event.y - 110,
          `斬 ${event.stage}/${event.total}`, true);
        if (this.manga) {
          this.manga.speedLines(event.x, event.y,
            { intensity: event.final ? 1.8 : 1.1, color: 0xff3355 });
        }
        if (this.camera) this.camera.addImpact(event.final ? 0.7 : 0.3);
        soundFX.hit(event.final);
        break;
      }
      case 'cleave-detonate':
        this.spawnDamageNumber(event.x, event.y - 60,
          `斩印引爆 ×${event.marks} -${event.bonus}`, true);
        if (this.manga) {
          this.manga.inkBurst(event.x, event.y, 0xff2244, 1.6);
          this.manga.impactFrame(event.x, event.y, { intensity: 1.3 });
        }
        if (this.camera) this.camera.addImpact(0.85);
        soundFX.blackFlash(2);
        break;
      case 'cleave-broken':
        this.spawnDamageNumber(event.x, event.y - 110, '锁定解除', true);
        break;
      case 'blood-detonate':
        this.impactFx.burst(event.x, event.y, {
          count: 80, color: [0xd81f3e, 0xff7a8a, 0x7d0d22, 0xffffff],
          speed: 12, size: 6, streak: true,
        });
        this.impactFx.ring(event.x, event.y, {
          color: 0xe83a52, maxRadius: event.radius || 175, width: 7, speed: 16,
        });
        this.spawnDamageNumber(event.x, event.y - 130, '血爆！', true);
        if (this.manga) {
          this.manga.speedLines(event.x, event.y, { intensity: 1.6, color: 0xd81f3e });
        }
        if (this.camera) this.camera.addImpact(0.75);
        soundFX.hit(true);
        break;
      case 'spiderweb-stage': {
        // 三段蔓延: 斩线环逐段扩散，终段斩柱冲天+全屏震感。
        const R = event.radius || 200;
        for (let i = 0; i < (event.pillar ? 7 : 4); i += 1) {
          this.impactFx.ring(event.x, ARENA.groundY + 8, {
            color: i % 2 ? 0xff3355 : 0xffffff,
            maxRadius: R * (0.35 + i * 0.16), width: event.pillar ? 5 : 3.6,
            speed: 13,
          });
        }
        this.impactFx.burst(event.x, ARENA.groundY - 16, {
          count: event.pillar ? 70 : 36,
          color: [0xff3355, 0x1a050c, 0xffffff],
          speed: event.pillar ? 13 : 9, size: 5, streak: true,
        });
        if (event.pillar) {
          this.spawnDamageNumber(event.x, ARENA.groundY - 330,
            '终段・斩柱！', true);
          if (this.manga) this.manga.speedLines(event.x, ARENA.groundY - 160,
            { intensity: 1.5, color: 0xff3355 });
          if (this.camera) this.camera.addImpact(0.85);
          soundFX.hit(true);
        } else if (this.camera) this.camera.addImpact(0.35);
        break;
      }
      case 'spiderweb-cast':
      case 'spiderweb-land': {
        for (let i = 0; i < 6; i += 1) {
          this.impactFx.ring(event.x, ARENA.groundY + 8, {
            color: 0xff3355, maxRadius: 90 + i * 55, width: 4, speed: 10,
          });
        }
        this.impactFx.dust(event.x, ARENA.groundY, { count: 26, spread: 320 });
        this.spawnDamageNumber(event.x, ARENA.groundY - 210,
          event.type === 'spiderweb-land' ? '斩网冲击波' : '蜘蛛之网', true);
        if (this.camera) this.camera.addImpact(0.55);
        break;
      }
      case 'red-burst':
        this.impactFx.ring(event.x, event.y, {
          color: 0xff2244, maxRadius: event.radius || 300, width: 8, speed: 18,
        });
        this.impactFx.burst(event.x, event.y, {
          count: 60, color: [0xff2244, 0xff7a8a, 0xffffff],
          speed: 12, size: 5.5, streak: true,
        });
        this.spawnDamageNumber(event.x, event.y - 150, '赫・斥力爆发', true);
        if (this.camera) this.camera.addImpact(0.7);
        break;
      case 'uppercut-lock':
        if (event.locked) {
          this.impactFx.ring(event.tx, event.ty - 78, {
            color: 0xffb03c, maxRadius: 84, width: 4, speed: 9,
          });
          this.spawnDamageNumber(event.tx, event.ty - 168, '吸附锁定', true);
        }
        break;
      case 'uppercut-fly':
        this.impactFx.burst(event.x, event.y - 40, {
          count: 34, color: [0x33c8ff, 0xffb03c, 0xffffff],
          speed: 9, size: 5, streak: true,
        });
        if (this.camera) this.camera.addImpact(0.35);
        break;
      case 'uppercut-lock-break':
        this.spawnDamageNumber(event.x, event.y - 170, '吸附断开！', true);
        break;
      case 'uppercut-rise':
        this.impactFx.ring(event.x, ARENA.groundY + 6, {
          color: 0x33c8ff, maxRadius: 190, width: 6, speed: 13,
        });
        this.impactFx.burst(event.x, event.y - 80, {
          count: 50, color: [0x33c8ff, 0xffb03c, 0xffffff],
          speed: 10, size: 5.5, streak: true,
        });
        this.spawnDamageNumber(event.x, event.y - 230, '升龙！', true);
        if (this.camera) this.camera.addImpact(0.6);
        break;
      case 'rika-arrival':
        this.impactFx.ring(event.x, ARENA.groundY + 6, {
          color: 0x9b4dff, maxRadius: event.radius || 275, width: 8, speed: 17,
        });
        this.impactFx.burst(event.x, event.y - 90, {
          count: 70, color: [0x9b4dff, 0xe6ccff, 0xffffff],
          speed: 11, size: 6, streak: true,
        });
        this.spawnDamageNumber(event.x, event.y - 250, '里香降临！', true);
        if (this.camera) this.camera.addImpact(0.8);
        soundFX.hit(true);
        break;
      case 'copy-store':
        this.spawnDamageNumber(event.x, event.y - 210,
          `复制储存：${event.copiedName}（再按L强化释放）`, true);
        this.impactFx.ring(event.x, event.y - 100, {
          color: 0x9fe0ff, maxRadius: 120, width: 5, speed: 11,
        });
        break;
      case 'copy-release':
        this.spawnDamageNumber(event.x, event.y - 230,
          `复制强化・${event.copiedName}！`, true);
        if (this.manga) {
          this.manga.speedLines(event.x, event.y - 100,
            { intensity: 1.5, color: 0x9fe0ff });
        }
        if (this.camera) this.camera.addImpact(0.55);
        break;
      case 'copy-expire':
        this.spawnDamageNumber(event.x, event.y - 200,
          `复制储存过期：${event.copiedName}`, true);
        break;
      case 'copy-skill':
        this.spawnDamageNumber(event.x, event.y - 190, `复制术式：${event.copiedName}`, true);
        break;
      case 'cursed-fist-hit':
        if (event.bonus) {
          this.spawnDamageNumber(event.x, event.y - 96, `-${event.bonus}`, false, '#33c8ff');
        }
        if (this.manga) {
          this.manga.inkBurst(event.x, event.y, { intensity: 0.9 });
          this.manga.speedLines(event.x, event.y, { intensity: 0.9, color: 0xff2244 });
        }
        break;
      case 'fated-black-flash':
        if (this.manga) {
          this.manga.panelSplit(0xff2244);
          this.manga.impactFrame(640, 330, { intensity: 1.6 });
          this.manga.speedLines(event.x, event.y, { intensity: 2, color: 0xff2244 });
        }
        this.spawnDamageNumber(640, 250, `宿命的黑闪 ×${event.chain}`, true);
        if (this.camera) this.camera.addImpact(0.9);
        soundFX.blackFlash(event.chain + 2);
        break;
      case 'kashimo-charge-mark':
        this.spawnSparks(event.x, event.y, 0xffe14d, 16);
        this.impactFx.ring(event.x, event.y,
          { color: 0xffe14d, maxRadius: 54, width: 4, speed: 8 });
        break;
      case 'kashimo-chain':
        this.spawnSparks(event.x, event.y, 0x9fe8ff, 26);
        this.impactFx.ring(event.x, event.y,
          { color: 0x9fe8ff, maxRadius: 90, width: 5, speed: 11 });
        this.showAnnouncement(`雷电贯穿！电荷×${event.used} +${event.bonus}`, true);
        break;
      case 'slash-consume':
        if (this.manga) {
          this.manga.inkBurst(event.x, event.y, { intensity: 1.5 });
          this.manga.speedLines(event.x, event.y, { intensity: 1.5, color: 0xff2244 });
          this.manga.impactFrame(event.x, event.y, { intensity: 1.1 });
        }
        this.spawnDamageNumber(event.x, event.y - 40, `斩裂 -${event.bonus}`, true);
        if (this.camera) this.camera.addImpact(0.55);
        soundFX.blackFlash(2);
        break;
      case 'blackflash':
        if (this.manga) {
          this.manga.blackFlash(event.x, event.y, event.chain,
            event.grade === 'PERFECT');
        }
        this.spawnDamageNumber(event.x, event.y - 64, `黑闪 -${event.bonus}`, true, null, { tier: 'blackflash' });
        if (this.camera) {
          this.camera.addShake(6 + event.chain * 2);
          if (event.grade === 'PERFECT') this.camera.addImpact(0.7);
        }
        this.cameras.main.flash(120, 255, 40, 70, false);
        soundFX.blackFlash(event.chain);
        break;
      case 'hitstop': // 顿帧分级: freeze pose + graded shake + directional sparks
        this.freezeUntil = Math.min(performance.now() + 260, Math.max(
          this.freezeUntil,
          performance.now() + Math.min(16, event.frames || 0) * 16.7));
        if (this.camera) this.camera.addShake(
          event.grade === 'ultimate' ? 12 : event.grade === 'heavy' ? 7 : 2.6);
        this.impactFx.burst(event.x + (event.dir || 1) * 26, event.y, {
          count: event.frames * 4, color: [0xffffff, 0xffcc44],
          speed: 7, size: 4, streak: true,
        });
        break;
      case 'substitution': // 木桩残影 at origin, appear ring behind foe
        soundFX.dash();
        this.spawnDamageNumber(event.fromX, event.fromY - 150, '替身!', true);
        this.impactFx.ring(event.fromX, event.fromY - 60, { color: 0xd8b36a, maxRadius: 58, width: 5, speed: 9 });
        this.spawnDust(event.fromX, event.fromY, 12);
        this.impactFx.ring(event.x, event.y - 70, { color: 0xbfe9ff, maxRadius: 52, width: 4, speed: 10 });
        this.spawnSparks(event.x, event.y - 80, 0xbfe9ff, 10);
        break;
      case 'pursuit':
        soundFX.dash();
        this.spawnDamageNumber(event.x, event.y - 160, '追击!', true);
        for (let i = 0; i <= 4; i += 1) {
          const gx = event.fromX + (event.x - event.fromX) * (i / 4);
          const gy = event.fromY + (event.y - event.fromY) * (i / 4);
          this.impactFx.ring(gx, gy - 70, { color: 0xffcc44, maxRadius: 44 - i * 4, width: 3.4, speed: 10 });
        }
        break;
      case 'parry':
        soundFX.block();
        this.spawnDamageNumber(event.x, event.y - 60, '弹反!', true);
        this.impactFx.ring(event.x, event.y, { color: 0xffe45e, maxRadius: 110, width: 7, speed: 12 });
        this.spawnSparks(event.x, event.y, 0xffe45e, 20);
        if (this.camera) this.camera.addImpact(0.7);
        break;
      case 'parry-fail':
        this.spawnDamageNumber(event.x, event.y - 40, '弹反失败…', false);
        break;
      case 'guard-push':
        soundFX.block();
        this.spawnDamageNumber(event.x, event.y - 50, '格挡推开!', false);
        this.impactFx.ring(event.x + event.dir * 40, event.y, { color: 0xffd94d, maxRadius: 76, width: 5, speed: 11 });
        break;
      case 'air-tech':
        soundFX.dash();
        this.spawnDamageNumber(event.x, event.y - 140, '受身!', false);
        this.impactFx.ring(event.x, event.y - 60, { color: 0xffffff, maxRadius: 54, width: 4, speed: 10 });
        break;
      case 'prop-explosion':
        this.impactFx.ring(event.x, event.y, { color: 0xff8a3c, maxRadius: event.radius || 200, width: 10, speed: 13 });
        this.impactFx.dust(event.x, event.y + 40, { count: 26, spread: 300 });
        this.spawnDust(event.x, event.y + 60, 14);
        if (this.camera) this.camera.addImpact(0.9);
        this.cameras.main.flash(120, 255, 170, 80, false);
        break;
      case 'platform-break':
        this.impactFx.dust(event.x, event.y, { count: 30, spread: (event.x2 - event.x1) || 300 });
        this.spawnDust(event.x, event.y + 20, 16);
        if (this.camera) this.camera.addShake(7);
        break;
      case 'sign-crash':
        this.impactFx.dust(event.x, event.y, { count: 16, spread: 180 });
        if (this.camera) this.camera.addShake(4);
        break;
      case 'prop-hit':
        this.spawnDust(event.x, event.y, 4);
        break;
      case 'destruction-stage':
        // Street visibly worsens: dust falls across the stage.
        for (const x of [220, 640, 1060]) {
          this.impactFx.dust(x, ARENA.groundY, { count: 22, spread: 340 });
        }
        if (this.camera) this.camera.addShake(6);
        soundFX.land();
        break;
      case 'explosion': {
        soundFX.hit(true);
        if (event.skillId === 'yuta-pure-love') {
          // 全部都是借口大爆炸: radius-synced purple detonation
          // (330), white core flash, double shockwave, ground dust.
          const R = event.radius || 330;
          this.cameras.main.flash(260, 230, 204, 255, false);
          this.cameras.main.shake(420, 0.014);
          this.impactFx.ring(event.x, event.y, {
            color: 0xffffff, maxRadius: R * 0.62, width: 10, speed: 16,
          });
          this.impactFx.ring(event.x, event.y, {
            color: 0x9b4dff, maxRadius: R, width: 13, speed: 14,
          });
          this.impactFx.ring(event.x, ARENA.groundY + 4, {
            color: 0xc792ff, maxRadius: R * 1.15, width: 8, speed: 12,
          });
          this.impactFx.burst(event.x, event.y, {
            count: 110, color: [0xffffff, 0xe6ccff, 0x9b4dff, 0x2a0a4a],
            speed: 13, size: 6.5, streak: true,
          });
          this.spawnDust(event.x, ARENA.groundY, 30);
          this.spawnDamageNumber(event.x, event.y - R * 0.72, '全部都是借口！！',
            true, null, { tier: 'crit' });
          if (this.manga) {
            this.manga.impactFrame(event.x, event.y, { intensity: 2 });
            this.manga.speedLines(event.x, event.y,
              { intensity: 2, color: 0x9b4dff });
          }
          if (this.camera) this.camera.addImpact(1.2);
        } else {
          this.spawnSparks(event.x, event.y, 0xff8a2a, 26);
          this.spawnDust(event.x, ARENA.groundY, 10);
          this.cameras.main.shake(180, 0.007);
        }
        break;
      }
      case 'infinity-block':
        soundFX.block();
        this.spawnSparks(event.x, event.y, 0x66ccff, 9);
        if (event.damage) {
          this.spawnDamageNumber(event.x, event.y - 30, `-${event.damage}`, false, '#66ccff');
        }
        break;
      case 'toji-shield-break':
        soundFX.hit(true);
        this.spawnSparks(event.x, event.y, 0x8fb8d8, 26);
        this.spawnSparks(event.x, event.y, 0xffffff, 14);
        this.spawnDamageNumber(event.x, event.y - 150, '术式解除！', true);
        this.impactFx.ring(event.x, event.y, { color: 0x8fb8d8, maxRadius: 120, width: 6, speed: 12 });
        break;
      case 'soul-wound-apply':
        this.spawnDamageNumber(event.x, event.y - 140, '灵魂创伤', false);
        this.spawnSparks(event.x, event.y, 0x9fd4ff, 12);
        break;
      case 'soul-wound':
        this.spawnSparks(event.x, event.y - 80, 0x9fd4ff, 6);
        if (event.damage) {
          this.spawnDamageNumber(event.x, event.y - 104, `-${event.damage}`, false, '#9fd4ff');
        }
        break;
      case 'toji-chain-pull':
        soundFX.dash();
        this.spawnDamageNumber(event.x, event.y - 130, '万里锁！', false);
        this.impactFx.dust(event.fromX, ARENA.groundY, { count: 14, spread: 200 });
        break;
      case 'toji-dash':
      case 'toji-tyrant-dash':
        soundFX.dash();
        this.impactFx.dust(event.fromX, ARENA.groundY, { count: 16, spread: 260 });
        this.spawnSparks(event.x, event.y - 90, 0x8fb8d8, 10);
        break;
      case 'toji-hunt-start':
        soundFX.skill('dash');
        this.spawnDamageNumber(event.x, event.y - 190, '术师狩猎！', true);
        this.impactFx.ring(event.x, ARENA.groundY + 5, { color: 0x8fb8d8, maxRadius: 220, width: 7, speed: 13 });
        this.impactFx.dust(event.x, ARENA.groundY, { count: 26, spread: 380 });
        if (this.camera) this.camera.addImpact(0.5);
        break;
      case 'domain-immune':
        this.spawnDamageNumber(event.x, event.y - 160, '天与咒缚・免疫', false);
        break;
      case 'ratio-crit':
        soundFX.hit(true);
        this.spawnDamageNumber(event.x, event.y - 170, '7:3 分割点！', true, null, { tier: 'crit' });
        this.spawnSparks(event.x, event.y, 0x2fd4c4, 26);
        this.impactFx.ring(event.x, event.y, { color: 0x2fd4c4, maxRadius: 150, width: 6, speed: 14 });
        break;
      case 'ratio-double':
        this.spawnDamageNumber(event.x, event.y - 200, '黑闪×分割点！', true, null, { tier: 'blackflash' });
        if (event.bonus) {
          this.spawnDamageNumber(event.x, event.y - 140, `-${event.bonus}`, true, null, { tier: 'blackflash' });
        }
        this.spawnSparks(event.x, event.y, 0xffe14d, 30);
        break;
      case 'overtime-mark':
        this.spawnDamageNumber(event.x, event.y - 140, `加班标记×${event.marks}`, false);
        break;
      case 'nanami-overtime-start':
        soundFX.skill('dash');
        this.spawnDamageNumber(event.x, event.y - 190, '加班模式！', true);
        this.impactFx.ring(event.x, ARENA.groundY + 5, { color: 0x2fd4c4, maxRadius: 230, width: 7, speed: 13 });
        break;
      case 'tie-bind':
        this.spawnDamageNumber(event.x, event.y - 150, '领带束缚！', false);
        break;
      case 'rubble-erupt':
        soundFX.hit(true);
        this.spawnSparks(event.x, ARENA.groundY - 60, 0xb89b6e, 30);
        this.spawnDust(event.x, ARENA.groundY, 18);
        this.cameras.main.shake(200, 0.008);
        break;
      case 'maki-flash':
        soundFX.dash();
        this.spawnSparks(event.x, event.y - 90, 0x3fae6a, 16);
        break;
      case 'maki-sky-step':
        soundFX.dash();
        this.spawnSparks(event.x, event.y - 60, 0xa8ffc8, 12);
        break;
      case 'maki-asura-start':
        soundFX.skill('dash');
        this.spawnDamageNumber(event.x, event.y - 190, '修罗之境！', true);
        this.impactFx.ring(event.x, ARENA.groundY + 5, { color: 0x3fae6a, maxRadius: 230, width: 7, speed: 13 });
        break;
      case 'maki-counter-arm':
        this.spawnDamageNumber(event.x, event.y - 170, '看穿了！', false);
        this.spawnSparks(event.x, event.y - 100, 0xa8ffc8, 14);
        break;
      case 'maki-counter':
        soundFX.hit(true);
        this.spawnDamageNumber(event.x, event.y - 170, '修罗反击！', true);
        this.spawnSparks(event.x, event.y, 0x3fae6a, 24);
        break;
      case 'soul-scar-apply':
        this.spawnDamageNumber(event.x, event.y - 150, '灵魂创伤・难愈', false);
        this.spawnSparks(event.x, event.y, 0x3fae6a, 16);
        break;
      case 'maki-limit':
        soundFX.skill('rct');
        this.spawnDamageNumber(event.x, event.y - 180, '肉体极限！', true);
        this.spawnSparks(event.x, event.y - 90, 0xa8ffc8, 24);
        break;
      case 'clear-abnormal':
        this.spawnDamageNumber(event.x, event.y - 170, '异常解除！', false);
        this.spawnSparks(event.x, event.y - 90, 0xffffff, 16);
        break;
      case 'shadow-garden-start':
        this.spawnDamageNumber(event.x, event.y - 190,
          event.coexist ? '嵌合暗翳庭・共存！' : '嵌合暗翳庭！', true);
        break;
      case 'mahoraga-summon':
        soundFX.ko();
        this.spawnDamageNumber(event.x, event.y - 260, '魔虚罗！！', true);
        this.cameras.main.shake(420, 0.013);
        this.cameras.main.flash(260, 90, 122, 255, false);
        this.spawnDust(event.x, ARENA.groundY, 30);
        break;
      case 'summon-spawn': {
        // 影子沸腾升起: shadow splash + ring at the emergence pool.
        const shikigami = ['divine-dog', 'nue', 'max-elephant',
          'round-deer', 'rabbits', 'shadow-clone', 'mahoraga']
          .includes(event.kind);
        if (shikigami) {
          soundFX.skill('dash');
          this.impactFx.ring(event.x, ARENA.groundY + 5,
            { color: 0x5a7aff, maxRadius: event.kind === 'mahoraga' ? 340 : 200,
              width: 6, speed: 11 });
          this.spawnSparks(event.x, ARENA.groundY - 30, 0x5a7aff,
            event.kind === 'mahoraga' ? 34 : 16);
          this.spawnDust(event.x, ARENA.groundY, 10);
        }
        break;
      }
      case 'shikigami-down':
        this.spawnSparks(event.x, event.y, 0x5a7aff, 22);
        this.impactFx.ring(event.x, ARENA.groundY + 5,
          { color: 0x5a7aff, maxRadius: 170, width: 5, speed: 10 });
        break;
      case 'shikigami-attack':
        this.spawnSparks(event.targetX, event.targetY,
          event.kind === 'nue' ? 0xffe14d : event.kind === 'mahoraga' ? 0xffd94d : 0x5a7aff, 12);
        break;
      case 'nue-paralysis':
        this.spawnDamageNumber(event.x, event.y - 40, '麻痹！', false);
        this.spawnSparks(event.x, event.y, 0xffe14d, 16);
        break;
      case 'rabbit-swarm':
        this.spawnDamageNumber(event.x, event.y - 150, '脱兔！', false);
        break;
      case 'round-deer':
        this.spawnDamageNumber(event.x, event.y - 170, '圆鹿！', false);
        break;
      case 'nail-mark':
        this.spawnDamageNumber(event.x, event.y - 140, `咒钉×${event.marks}`, false);
        break;
      case 'hairpin':
        soundFX.hit(true);
        this.spawnDamageNumber(event.x, event.y - 170, `簪！×${event.marks}`, true);
        break;
      case 'hairpin-pop':
        this.spawnSparks(event.x, event.y, 0xff8a4a, 18);
        this.impactFx.ring(event.x, event.y, { color: 0xff8a4a, maxRadius: 110, width: 5, speed: 14 });
        break;
      case 'resonance':
        soundFX.hit(true);
        this.spawnDamageNumber(event.x, event.y - 60, '共鸣！', true);
        this.spawnSparks(event.x, event.y, 0xff8a4a, 26);
        break;
      case 'ult-resonance':
        this.spawnDamageNumber(event.x, event.y - 60, `刍灵共鸣×${event.marks}`, true);
        break;
      case 'resonance-chunk':
        soundFX.hit(event.stage >= event.total);
        this.spawnSparks(event.x, event.y, 0xff8a4a, 16);
        break;
      case 'nobara-array-start':
        soundFX.skill('dash');
        this.spawnDamageNumber(event.x, event.y - 190, '百钉咒阵！', true);
        this.impactFx.ring(event.x, ARENA.groundY + 5, { color: 0xff8a4a, maxRadius: 230, width: 7, speed: 13 });
        break;
      case 'nobara-undying':
        soundFX.ko();
        this.spawnDamageNumber(event.x, event.y - 200, '不屈意志！！', true);
        this.cameras.main.flash(240, 255, 160, 90, false);
        this.impactFx.ring(event.x, event.y - 90, { color: 0xff8a4a, maxRadius: 240, width: 8, speed: 13 });
        break;
      case 'yuki-dash':
        soundFX.dash();
        this.spawnSparks(event.x, event.y - 90, 0xffd94d, 16);
        this.impactFx.dust(event.fromX, ARENA.groundY, { count: 16, spread: 260 });
        break;
      case 'yuki-limit-start':
        soundFX.skill('dash');
        this.spawnDamageNumber(event.x, event.y - 190, '极限输出！', true);
        this.impactFx.ring(event.x, ARENA.groundY + 5, { color: 0xffd94d, maxRadius: 250, width: 8, speed: 13 });
        break;
      case 'garuda-bind':
        this.spawnDamageNumber(event.x, event.y - 60, event.blocked ? '凰轮重缚・被挡' : '凰轮重缚！', false);
        break;
      case 'garuda-guard':
        this.spawnDamageNumber(event.x, event.y - 170, '凰轮护身！', false);
        this.impactFx.ring(event.x, event.y - 90, { color: 0xffd94d, maxRadius: 270, width: 7, speed: 14 });
        break;
      case 'black-hole-start':
        soundFX.ko();
        this.spawnDamageNumber(event.x, event.y - 90, '黑洞！！', true);
        this.cameras.main.shake(380, 0.012);
        break;
      case 'black-hole-collapse':
        soundFX.ko();
        this.cameras.main.flash(320, 255, 240, 200, false);
        this.cameras.main.shake(460, 0.016);
        this.impactFx.ring(event.x, event.y, { color: 0xffd94d, maxRadius: 520, width: 12, speed: 16 });
        break;
      case 'black-hole-damage':
        this.spawnSparks(event.x, event.y, 0xffd94d, 7);
        if (event.damage) {
          this.spawnDamageNumber(event.x, event.y - 24, `-${event.damage}`, false, '#ffd94d');
        }
        break;
      case 'newcomer-ult-dash':
        soundFX.dash();
        this.impactFx.dust(event.fromX, ARENA.groundY, { count: 18, spread: 300 });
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
      case 'crime-charge':
        this.spawnDamageNumber(event.x, event.y - 60,
          `罪状×${event.charges}`, event.charges >= 3);
        this.spawnSparks(event.x, event.y, 0xe8c85e, 10);
        break;
      case 'crime-decay':
        this.spawnDamageNumber(event.x, event.y - 60,
          event.charges > 0 ? `罪状×${event.charges}` : '罪状清除', false);
        break;
      case 'evidence-slow':
        this.spawnDamageNumber(event.x, event.y - 90, '证据缠身！', false);
        break;
      case 'confiscation':
        soundFX.skill('dash');
        this.spawnDamageNumber(event.x, event.y - 90,
          '术式没收！技能封印', true);
        this.impactFx.ring(event.x, ARENA.groundY + 5,
          { color: 0xe8c85e, maxRadius: 340, width: 8, speed: 13 });
        break;
      case 'trial-verdict':
        if (event.guilty) {
          soundFX.ko();
          this.spawnDamageNumber(event.x, event.y - 110,
            `有罪！罪状×${event.charges}`, true);
          this.cameras.main.flash(240, 255, 220, 120, false);
          this.cameras.main.shake(240, 0.008);
        } else {
          this.spawnDamageNumber(event.x, event.y - 110,
            `无罪——领域解除（罪状×${event.charges}）`, true);
        }
        break;
      case 'executioner-sword':
        this.spawnDamageNumber(event.x, event.y - 80,
          '处刑人之剑！H强化', true);
        this.spawnSparks(event.x, event.y, 0xe8c85e, 26);
        break;
      case 'executioner':
        soundFX.dash();
        this.spawnDamageNumber(event.x, event.y - 150,
          `有罪——处刑！${event.sword ? '（处刑人之剑）' : ''}`, true);
        this.impactFx.dust(event.fromX, ARENA.groundY,
          { count: 20, spread: 320 });
        break;
      case 'executioner-whiff':
        soundFX.dash();
        this.spawnDamageNumber(event.x, event.y - 170, '处刑落空', false);
        break;
      case 'adjourn':
        soundFX.skill('dash');
        this.spawnDamageNumber(event.x, event.y - 80, '休庭！', true);
        this.impactFx.ring(event.x, ARENA.groundY + 5,
          { color: 0xe8c85e, maxRadius: 280, width: 7, speed: 13 });
        break;
      case 'appeal-flash':
        this.spawnDamageNumber(event.x, event.y - 170, '上诉闪身', false);
        for (let i = 0; i < 8; i += 1) {
          this.effects.push({ kind: 'heal',
            x: event.x + (Math.random() - 0.5) * 110,
            y: event.y - 30 - Math.random() * 90,
            vx: (Math.random() - 0.5) * 2.4, vy: -1.6 - Math.random() * 2,
            life: 1, decay: 0.02, color: 0xf2ead8 });
        }
        break;
      case 'domain-cinematic-start':
        soundFX.skill('domain');
        if (this.manga) {
          this.manga.speedLines(event.x, event.y - 120,
            { intensity: 1.6, color: 0xe8c85e });
        }
        break;
      case 'domain-cinematic-end':
        soundFX.ko();
        this.cameras.main.flash(200, 255, 230, 150, false);
        this.cameras.main.shake(220, 0.007);
        this.spawnDamageNumber(event.x, event.y - 210,
          '开庭！术式没收 · 每3秒审判', true);
        break;
      case 'domain-coexist':
        soundFX.skill('domain');
        this.spawnDamageNumber(event.x, event.y - 60,
          '领域共存！诛伏赐死不被对撞抵消', true);
        this.impactFx.ring(event.x, ARENA.groundY + 5,
          { color: 0xe8c85e, maxRadius: 300, width: 7, speed: 12 });
        break;
      case 'death-sentence': {
        // 死刑判决: full-screen red stamp overlay + gavel slam.
        soundFX.ko();
        this.deathSentence = { startedAt: performance.now(),
          x: event.x, y: event.y, charges: event.charges,
          slot: event.slot, defenderSlot: event.defenderSlot,
          ownerX: event.ownerX, ownerY: event.ownerY };
        this.cameras.main.flash(420, 255, 30, 30, false);
        this.cameras.main.shake(520, 0.016);
        if (this.manga) {
          this.manga.impactFrame(event.x, event.y - 40, { intensity: 2 });
          this.manga.speedLines(event.x, event.y - 40,
            { intensity: 2, color: 0xff2233 });
        }
        this.impactFx.ring(event.x, ARENA.groundY + 5,
          { color: 0xff2233, maxRadius: 420, width: 10, speed: 15 });
        this.spawnSparks(event.x, event.y - 40, 0xff2233, 42);
        break;
      }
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
      case 'fighter-down': {
        soundFX.ko();
        this.cameras.main.flash(200, 255, 255, 255, false);
        if (this.camera) this.camera.addImpact(0.7);
        if (this.manga) {
          this.manga.impactFrame(event.x, event.y - 90, { intensity: 1.4 });
          this.manga.speedLines(event.x, event.y - 90, { intensity: 1.4 });
        }
        break;
      }
      case 'round-end':
        if (event.reason === 'ko') soundFX.ko();
        break;
      default:
        break;
    }
  }

  /** Persistent ground-crack decal (ultimate impacts), fading out. */
  addGroundCrack(x, groundY, radius, color) {
    if (!this.groundCracks) this.groundCracks = [];
    this.groundCracks.push({ x, groundY, radius, color, life: 1 });
    if (this.groundCracks.length > 6) this.groundCracks.shift();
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

  /**
   * Manga damage numbers (v2.32.3, shrunk per Le): thick-stroke
   * italic numerals with a pop-in scale, spawning up-and-beside the
   * defender (never on the body) and drifting away along the
   * knockback direction so fighters stay readable.
   * Tiers: dot (持续伤害小字) < normal < heavy < crit < blackflash
   * (红黑字, no longer oversized); label = skill/status callouts.
   * opts: {tier, dir, launched}. Plain `-N` strings default to dot.
   */
  spawnDamageNumber(x, y, damage, heavy, color, opts = {}) {
    const label = String(damage);
    const numeric = /^-?\d+$/.test(label);
    const tier = opts.tier
      || (!numeric ? 'label' : !heavy && label.startsWith('-') ? 'dot'
        : heavy ? 'heavy' : 'normal');
    const TIERS = {
      dot: { size: 16, fill: ['#ffffff', '#b8c4d8'], stroke: 3, pop: 1.1, decay: 0.034, alpha: 0.85 },
      normal: { size: 28, fill: ['#ffffff', '#ffd94d'], stroke: 5, pop: 1.25, decay: 0.024, alpha: 1 },
      heavy: { size: 38, fill: ['#fff6d8', '#ff9a1f'], stroke: 7, pop: 1.35, decay: 0.02, alpha: 1 },
      crit: { size: 44, fill: ['#ffe14d', '#ff2038'], stroke: 8, pop: 1.45, decay: 0.017, alpha: 1 },
      blackflash: { size: 46, fill: ['#ff5a6e', '#c4001d'], stroke: 9, pop: 1.5, decay: 0.015, alpha: 1 },
      label: { size: heavy ? 32 : 24, fill: ['#ffffff', '#ffd94d'], stroke: 6, pop: 1.2, decay: 0.02, alpha: 1 },
      // v2.32.3 manga big-text (奥义台词/领域展开/技能名): slanted
      // thick-stroke, slam pop, red/blue chromatic offset ghosts.
      manga: { size: 46, fill: ['#ffffff', '#ffd94d'], stroke: 10, pop: 1.9, decay: 0.013, alpha: 1 },
    };
    const st = TIERS[tier] || TIERS.normal;
    const dir = opts.dir || (Math.random() < 0.5 ? -1 : 1);
    // Cap simultaneous numerals (v2.32.3: 26 -> 14, less clutter):
    // oldest dot/normal goes first.
    const alive = this.effects.filter((fx) => fx.kind === 'damage');
    if (alive.length >= 14) {
      const victim = alive.find((fx) => fx.tier === 'dot' || fx.tier === 'normal')
        || alive[0];
      victim.life = 0;
      if (victim.text) victim.text.destroy();
      if (victim.shadow) victim.shadow.destroy();
      for (const g of victim.ghosts || []) g.destroy();
    }
    const style = {
      fontFamily: '"Arial Black", "Microsoft YaHei", sans-serif',
      fontStyle: 'italic bold',
      fontSize: `${st.size}px`,
      color: color || st.fill[1],
      stroke: tier === 'blackflash' ? '#0a0005' : '#0a0c1c',
      strokeThickness: st.stroke,
    };
    // Hard offset shadow layer = manga ink edge (blackflash gets a
    // white halo layer instead so the red reads on dark domains).
    const shadow = this.add.text(0, 0, label, {
      ...style,
      color: tier === 'blackflash' ? '#ffffff' : '#000000',
      stroke: tier === 'blackflash' ? '#ffffff' : '#000000',
      strokeThickness: st.stroke + 5,
    }).setOrigin(0.5).setDepth(4);
    const text = this.add.text(0, 0, label, style)
      .setOrigin(0.5).setDepth(5);
    // 红蓝错位: chromatic ghost layers behind manga big-text.
    const ghosts = tier === 'manga' ? ['#ff2038', '#2e9bff'].map((c) =>
      this.add.text(0, 0, label, { ...style, color: c, stroke: c,
        strokeThickness: st.stroke + 2 }).setOrigin(0.5).setDepth(4)) : [];
    if (!color) {
      try {
        const grad = text.context.createLinearGradient(0, 0, 0, st.size);
        grad.addColorStop(0, st.fill[0]);
        grad.addColorStop(1, st.fill[1]);
        text.setFill(grad);
      } catch { /* flat color fallback */ }
    }
    const drift = tier === 'dot' ? 0.9
      : (opts.launched ? 4.2 : heavy ? 3.1 : 2.1);
    // v2.32.3 placement: well clear of the body — numeric tiers sit
    // up-and-beside the head and drift outward; labels lift clear too.
    const sideX = tier === 'dot' ? 38 : tier === 'label' ? 56
      : tier === 'manga' ? 0 : 74;
    const liftY = tier === 'dot' ? 26 : tier === 'label' ? 34
      : tier === 'manga' ? 18 : 52;
    if (tier === 'manga' && this.manga) {
      // 撕裂感: speed lines + ink shards burst as the text slams in.
      this.manga.speedLines(x, y - liftY, { color: 0xffffff, intensity: 1.5, inward: true });
      this.manga.inkBurst(x, y - liftY, { intensity: 1.3 });
      if (this.camera) this.camera.addImpact(0.35); // 砸入震屏
    }
    this.effects.push({
      kind: 'damage', tier,
      x: x + dir * sideX,
      y: y - liftY, vx: dir * drift + (Math.random() - 0.5) * 0.8,
      vy: tier === 'dot' ? -2.1 : -(3.8 + (heavy ? 0.9 : 0)),
      life: 1, decay: st.decay, text, shadow, ghosts,
      age: 0, pop: st.pop, baseAlpha: st.alpha,
      tilt: tier === 'manga' ? -0.055
        : dir * (0.05 + Math.random() * 0.06),
    });
  }

  /**
   * Combo total: one aggregated numeral per attacker, updated in
   * place as the combo grows (no per-hit spam), parked far up-and-
   * away toward the screen edge (v2.32.3) so it never covers
   * either fighter.
   */
  spawnComboTotal(event) {
    if (!this.comboTotals) this.comboTotals = {};
    const dir = event.dir || 1;
    const x = event.x + dir * 186;
    const y = event.y - 226;
    const label = `${event.comboCount}连 ${event.comboDamage}`;
    const existing = this.comboTotals[event.attackerSlot];
    if (existing && existing.life > 0 && existing.text) {
      existing.text.setText(label);
      if (existing.shadow) existing.shadow.setText(label);
      existing.x = x; existing.y = y;
      existing.life = 1; existing.age = 0;
      existing.pop = 1.15 + Math.min(0.3, event.comboCount * 0.03);
      return;
    }
    this.spawnDamageNumber(x, y, label, event.comboCount >= 5, '#ffe14d',
      { tier: 'label', dir });
    const fx = this.effects[this.effects.length - 1];
    fx.decay = 0.014;
    this.comboTotals[event.attackerSlot] = fx;
  }

  /** Blue-flame fist trails for enchanted Yuji, per attack stage. */
  #flameTrails(state, time) {
    if (!this.trails) this.trails = [];
    for (const f of state.fighters) {
      const enchanted = (f.buffs?.statuses || [])
        .some((s) => s.statusId === 'cursed-fist');
      if (f.characterId !== 'yuji' || !enchanted || f.state !== 'attack') continue;
      const stage = { ground1: 1, ground2: 2, ground3: 3, ground4: 4,
        air1: 2, air2: 4, dashAttack: 3 }[f.attackId] || 1;
      // Fist position follows the boxing module's strike direction.
      const ext = Math.min(1, Math.max(0, (f.stateTick - 4) / 6));
      const reach = [0, 58, 84, 66, 52][stage] * ext;
      const drop = stage === 4 ? -58 + ext * 84 : stage === 3 ? -14 : 2;
      const hx = f.x + f.facing * (26 + reach);
      const hy = f.y - 96 + drop;
      if (this.trails.length < 90) {
        this.trails.push({
          x: hx, y: hy, life: 1, stage,
          width: [0, 13, 22, 18, 24][stage],
          seed: Math.random() * 10,
        });
      }
    }
    const g = this.fxG;
    this.trails = this.trails.filter((tr) => tr.life > 0);
    for (const tr of this.trails) {
      tr.life -= 0.055;
      tr.y -= 1.1; // flames rise as they fade
      const w = tr.width * tr.life;
      const sway = Math.sin(time / 60 + tr.seed) * 5 * tr.life;
      g.fillStyle(0x1e6bff, 0.5 * tr.life);
      g.beginPath();
      g.moveTo(tr.x - w, tr.y + w * 0.5);
      g.lineTo(tr.x + sway, tr.y - w * 1.7);
      g.lineTo(tr.x + w, tr.y + w * 0.5);
      g.lineTo(tr.x, tr.y + w * 0.85);
      g.closePath(); g.fillPath();
      g.fillStyle(0x9feaff, 0.65 * tr.life);
      g.fillCircle(tr.x + sway * 0.5, tr.y - w * 0.5, w * 0.42);
    }
  }

  #drawSpriteFighter(fighter, time) {
    const key = `char-${fighter.characterId}`;
    if (!this.textures.exists(key)) return false;
    if (!this.spriteFighters) this.spriteFighters = {};
    let spr = this.spriteFighters[fighter.slot];
    if (!spr || spr.texture.key !== key) {
      if (spr) spr.destroy();
      spr = this.add.sprite(0, 0, key).setDepth(2).setOrigin(0.5, 1);
      this.spriteFighters[fighter.slot] = spr;
    }
    const frameByState = {
      idle: 0, run: 1, dash: 1, jump: 2, guard: 3, blockstun: 3,
      attack: 4, skill: 6, hitstun: 7, launched: 7, down: 7, ko: 7,
    };
    let frame = frameByState[fighter.state] ?? 0;
    if (fighter.state === 'attack' && fighter.attackId === 'ground2') frame = 5;
    if (fighter.state === 'attack' && fighter.attackId === 'ground4') frame = 5;
    const bob = fighter.state === 'idle' ? Math.sin(time / 220) * 3 : 0;
    spr.setFrame(frame);
    spr.setPosition(this.offsetX + fighter.x * this.viewScale,
      this.offsetY + (fighter.y + bob) * this.viewScale);
    spr.setScale(0.52 * this.viewScale);
    spr.setFlipX(fighter.facing < 0);
    spr.setVisible(true);
    return true;
  }

  /**
   * Overhead name + HP plates for every fighter. Own plate is gold
   * with a ▼ marker; teammates blue, enemies red (team modes).
   * Text objects are pooled per slot; bars drawn on fxG in arena space.
   */
  #drawNameplates(state) {
    if (!this.nameplates) this.nameplates = {};
    const youSlot = this.network ? this.network.youSlot : null;
    const me = state.fighters.find((f) => f.slot === youSlot);
    const seen = new Set();
    // 名牌避让：横向接近的角色名牌纵向错开，避免叠字。
    const activeFighters = state.fighters.filter((x) => x.active !== false);
    const plateLift = new Map();
    [...activeFighters].sort((a, b) => a.x - b.x).forEach((f, i, arr) => {
      let lift = 0;
      for (let j = 0; j < i; j += 1) {
        if (Math.abs(arr[j].x - f.x) < 96 && Math.abs(arr[j].y - f.y) < 60) {
          lift = Math.max(lift, (plateLift.get(arr[j].slot) || 0) + 24);
        }
      }
      plateLift.set(f.slot, lift);
    });
    for (const f of activeFighters) {
      seen.add(f.slot);
      let plate = this.nameplates[f.slot];
      if (!plate) {
        plate = this.add.text(0, 0, '', {
          fontFamily: 'Arial, sans-serif', fontSize: '13px',
          color: '#ffffff', stroke: '#0a0c1c', strokeThickness: 3,
        }).setOrigin(0.5, 1).setDepth(4);
        this.nameplates[f.slot] = plate;
      }
      const isYou = f.slot === youSlot;
      const relation = !state.team || !me ? 'foe'
        : isYou ? 'you' : f.side === me.side ? 'ally' : 'foe';
      const label = `${isYou ? '▼ ' : ''}${f.name}${f.disconnected ? '（断线）' : ''}${f.buffs?.domainImmune ? ' · 天与咒缚・免疫' : ''}${f.crimeCharges > 0 ? ` · 罪状×${f.crimeCharges}` : ''}${f.confiscated ? ' · 术式没收' : ''}${f.executionerSword ? ' · 处刑人之剑' : ''}`;
      if (plate.text !== label) plate.setText(label);
      plate.setColor(relation === 'you' ? '#ffd94d'
        : relation === 'ally' ? '#7fd4ff' : '#ff8a9a');
      const scale = this.camScale ?? this.viewScale;
      plate.setPosition(
        (this.camOx ?? this.offsetX) + f.x * scale,
        (this.camOy ?? this.offsetY) + (f.y - 188 - (plateLift.get(f.slot) || 0)) * scale,
      );
      plate.setScale(Math.min(scale, 1) * (isYou ? 1.08 : 1));
      plate.setAlpha(f.hp > 0 ? 0.92 : 0.4);
      // HP bar under the name (arena space, camera-transformed layer).
      const w = 54; const h = 5;
      const x = f.x - w / 2; const y = f.y - 184 - (plateLift.get(f.slot) || 0);
      const pct = Math.max(0, Math.min(1, f.hp / f.maxHp));
      this.fxG.fillStyle(0x0a0c1c, 0.72);
      this.fxG.fillRect(x - 1, y - 1, w + 2, h + 2);
      this.fxG.fillStyle(relation === 'you' ? 0xffd94d
        : relation === 'ally' ? 0x33aaff : 0xff3355, 0.95);
      this.fxG.fillRect(x, y, w * pct, h);
    }
    for (const slot of Object.keys(this.nameplates)) {
      if (!seen.has(Number(slot))) {
        this.nameplates[slot].destroy();
        delete this.nameplates[slot];
      }
    }
  }

  #drawEntranceText(state) {
    if (!this.entranceTexts) this.entranceTexts = {};
    const active = state.phase === 'entrance' && state.entrance;
    const seen = new Set();
    if (active) {
      const k = Math.min(1, state.phaseTick / state.entrance.totalTicks);
      const scale = this.camScale ?? this.viewScale;
      for (const slot of state.entrance.slots) {
        const f = state.fighters.find((x) => x.slot === slot);
        if (!f) continue;
        seen.add(slot);
        let txt = this.entranceTexts[slot];
        if (!txt) {
          txt = this.add.text(0, 0, '', {
            fontFamily: 'Arial, sans-serif', fontSize: '44px', fontStyle: 'bold',
            color: '#ffffff', stroke: '#0a0c1c', strokeThickness: 7, align: 'center',
          }).setOrigin(0.5, 1).setDepth(6);
          this.entranceTexts[slot] = txt;
        }
        const info = ENTRANCE_LINES[f.characterId] || { name: f.characterId, line: '', color: '#fff' };
        const label = `${info.name}（${f.name}）\n${info.line}`;
        if (txt.text !== label) txt.setText(label);
        txt.setColor(info.color);
        const slide = Math.min(1, k * 2.4);
        txt.setPosition(
          (this.camOx ?? this.offsetX) + f.x * scale,
          (this.camOy ?? this.offsetY) + (f.y - 236 - (1 - slide) * 34) * scale,
        );
        txt.setScale(scale * (0.72 + slide * 0.28));
        txt.setAlpha(Math.min(1, k * 3) * (k > 0.9 ? (1 - k) / 0.1 : 1));
        txt.setVisible(true);
      }
      // skip hint
      let hint = this.entranceTexts.hint;
      if (!hint) {
        hint = this.add.text(0, 0, '按任意键跳过入场', {
          fontFamily: 'Arial, sans-serif', fontSize: '19px',
          color: '#cfd6ff', stroke: '#0a0c1c', strokeThickness: 4,
        }).setOrigin(0.5, 0).setDepth(6);
        this.entranceTexts.hint = hint;
      }
      seen.add('hint');
      const scale2 = this.camScale ?? this.viewScale;
      hint.setPosition((this.camOx ?? this.offsetX) + 640 * scale2,
        (this.camOy ?? this.offsetY) + 664 * scale2);
      hint.setScale(scale2);
      hint.setVisible(true);
    }
    for (const key of Object.keys(this.entranceTexts)) {
      if (!seen.has(Number(key)) && !seen.has(key)) {
        this.entranceTexts[key].setVisible(false);
      }
    }
  }

  /**
   * 诛伏赐死长动画 overlay (~4.5s, server phase domain-cinematic):
   * courtroom rises (domain background), Judgeman scales tilt,
   * 「领域展开・诛伏赐死」 title, charge-reading + rules subtitles,
   * gavel-strike freeze. Driven purely by snapshot tick/charges so
   * both players and spectators see the identical sequence.
   * v2.32.3: FULLSCREEN screen-space overlay, UNSKIPPABLE, battle
   * timer + domain duration frozen server-side until it ends.
   */
  #drawDomainCinematic(state) {
    if (!this.cineTexts) this.cineTexts = {};
    const active = state.phase === 'domain-cinematic'
      && state.domainCinematic;
    const mk = (key, style) => {
      if (!this.cineTexts[key]) {
        this.cineTexts[key] = this.add.text(0, 0, '', style)
          .setOrigin(0.5, 0.5).setDepth(7);
      }
      return this.cineTexts[key];
    };
    if (!active) {
      for (const txt of Object.values(this.cineTexts)) txt.setVisible(false);
      return;
    }
    const cine = state.domainCinematic;
    const k = Math.min(1, (state.phaseTick || 0) / (cine.totalTicks || 270));
    // Fullscreen: anchor to the viewport (1280x720 logical), NOT the
    // world camera, so the courtroom presentation fills the screen
    // while the camera keeps both fighters framed underneath.
    const scale = this.viewScale;
    const cx = this.offsetX + 640 * scale;
    const top = this.offsetY;
    const fade = Math.min(1, k * 6) * (k > 0.93 ? (1 - k) / 0.07 : 1);
    // Letterbox bars (screen-space text bands).
    const barTop = mk('barTop', { fontFamily: 'Arial', fontSize: '10px',
      backgroundColor: '#060402' });
    const barBot = mk('barBot', { fontFamily: 'Arial', fontSize: '10px',
      backgroundColor: '#060402' });
    for (const [bar, yy] of [[barTop, 26], [barBot, 694]]) {
      bar.setText(' '.repeat(220));
      bar.setPosition(cx, top + yy * scale);
      bar.setScale(scale * 2.2, scale * 4.6); // full-width letterbox
      bar.setAlpha(0.92 * fade);
      bar.setVisible(true);
    }
    // Title beats.
    const title = mk('title', { fontFamily: 'Arial, sans-serif',
      fontSize: '88px', fontStyle: 'bold', color: '#ffe89a',
      stroke: '#1c1206', strokeThickness: 10, align: 'center' });
    const titleText = k < 0.16 ? '领 域 展 开'
      : '领域展开・诛伏赐死';
    if (title.text !== titleText) title.setText(titleText);
    const titleIn = Math.min(1, Math.max(0, (k - 0.1) / 0.12));
    const titleY = top + (150 - (1 - titleIn) * 46) * scale;
    const titleScale = scale * (0.8 + titleIn * 0.34);
    // 红蓝错位 ghosts behind the fullscreen court title.
    for (const [key, col, off] of [['titleR', '#ff2038', -6],
      ['titleB', '#2e9bff', 6]]) {
      const ghost = mk(key, { fontFamily: 'Arial, sans-serif',
        fontSize: '88px', fontStyle: 'italic bold', color: col,
        stroke: col, strokeThickness: 10, align: 'center' });
      if (ghost.text !== titleText) ghost.setText(titleText);
      ghost.setPosition(cx + off * scale, titleY);
      ghost.setScale(titleScale);
      ghost.setRotation(-0.03);
      ghost.setAlpha(fade * Math.min(1, k * 8) * 0.7);
      ghost.setVisible(true);
    }
    title.setPosition(cx, titleY);
    title.setScale(titleScale);
    title.setRotation(-0.03);
    title.setAlpha(fade * Math.min(1, k * 8));
    title.setVisible(true);
    // Subtitle beats: charge reading -> rules -> gavel freeze.
    const sub = mk('sub', { fontFamily: 'Arial, sans-serif',
      fontSize: '30px', fontStyle: 'bold', color: '#ffffff',
      stroke: '#0a0602', strokeThickness: 6, align: 'center',
      backgroundColor: 'rgba(10,6,2,0.72)',
      padding: { x: 22, y: 10 } });
    const charges = cine.charges ?? 0;
    const subText = k < 0.34
      ? `「被告——罪状 ${charges} 条，记录在案。」`
      : k < 0.58
        ? '法庭规则：领域内技能被没收封印 · 每3秒开庭审判'
        : k < 0.8
          ? (charges >= 3
            ? '罪状≥3 —— 有罪判决后，日车获得处刑人之剑'
            : '罪状不足3 —— 无罪则领域提前结束 · 乖乖等审判可减罪状')
          : '「开庭。」——法槌落下，审判开始';
    if (sub.text !== subText) sub.setText(subText);
    sub.setPosition(cx, top + 612 * scale);
    sub.setScale(scale);
    sub.setAlpha(fade);
    sub.setVisible(true);
    // Charge pips row under the title.
    const pips = mk('pips', { fontFamily: 'Arial, sans-serif',
      fontSize: '34px', fontStyle: 'bold',
      color: charges >= 3 ? '#ff5a7a' : '#e8c85e',
      stroke: '#0a0602', strokeThickness: 6, align: 'center' });
    const pipText = '罪状 ' + '●'.repeat(Math.min(5, charges))
      + '○'.repeat(Math.max(0, 5 - charges))
      + (charges >= 3 ? '  有罪线已达' : '');
    if (pips.text !== pipText) pips.setText(pipText);
    pips.setPosition(cx, top + 228 * scale);
    pips.setScale(scale);
    pips.setAlpha(fade * Math.min(1, Math.max(0, (k - 0.2) / 0.1)));
    pips.setVisible(true);
    // Unskippable notice (v2.32.3): no skip hint anymore.
    const hint = mk('hint', { fontFamily: 'Arial, sans-serif',
      fontSize: '19px', color: '#cfd6ff',
      stroke: '#0a0c1c', strokeThickness: 4, align: 'center' });
    if (hint.text !== '审判演出中 · 计时冻结') {
      hint.setText('审判演出中 · 计时冻结');
    }
    hint.setPosition(cx, top + 664 * scale);
    hint.setScale(scale);
    hint.setAlpha(0.9 * fade);
    hint.setVisible(true);
  }

  /** 死刑 overlay: giant red 死刑 stamp slams in, Judgeman-eye
   *  subtitle, gavel line — ~1.6s, both clients + spectators. */
  #drawDeathSentence() {
    if (!this.deathTexts) this.deathTexts = {};
    const mk = (key, style) => {
      if (!this.deathTexts[key]) {
        this.deathTexts[key] = this.add.text(0, 0, '', style)
          .setOrigin(0.5, 0.5).setDepth(9);
      }
      return this.deathTexts[key];
    };
    const ds = this.deathSentence;
    const age = ds ? performance.now() - ds.startedAt : 99999;
    if (!ds || age > 1700) {
      for (const txt of Object.values(this.deathTexts)) txt.setVisible(false);
      return;
    }
    const scale = this.camScale ?? this.viewScale;
    const cx = (this.camOx ?? this.offsetX) + 640 * scale;
    const top = (this.camOy ?? this.offsetY);
    const slam = Math.min(1, age / 190); // stamp slams down fast
    const fade = age > 1250 ? 1 - (age - 1250) / 450 : 1;
    const stamp = mk('stamp', { fontFamily: 'Arial, sans-serif',
      fontSize: '190px', fontStyle: 'bold', color: '#ff1a2e',
      stroke: '#2a0006', strokeThickness: 16, align: 'center',
      backgroundColor: 'rgba(60,0,8,0.55)', padding: { x: 46, y: 18 } });
    if (stamp.text !== '死 刑') stamp.setText('死 刑');
    stamp.setPosition(cx, top + 300 * scale);
    stamp.setScale(scale * (2.1 - slam * 1.1));
    stamp.setRotation(-0.045);
    stamp.setAlpha(fade * Math.min(1, age / 60));
    stamp.setVisible(true);
    const sub = mk('sub', { fontFamily: 'Arial, sans-serif',
      fontSize: '34px', fontStyle: 'bold', color: '#ffe8ea',
      stroke: '#2a0006', strokeThickness: 7, align: 'center',
      backgroundColor: 'rgba(40,0,6,0.78)', padding: { x: 24, y: 10 } });
    const subText = `「判决——死刑。罪状 ${ds.charges} 条，即刻执行。」`;
    if (sub.text !== subText) sub.setText(subText);
    sub.setPosition(cx, top + 520 * scale);
    sub.setScale(scale);
    sub.setAlpha(fade * Math.min(1, Math.max(0, (age - 220) / 200)));
    sub.setVisible(true);
    const eye = mk('eye', { fontFamily: 'Arial, sans-serif',
      fontSize: '26px', fontStyle: 'bold', color: '#ffb3ba',
      stroke: '#2a0006', strokeThickness: 5, align: 'center' });
    if (eye.text !== '判官之眼 · 全开 —— 法槌落下') {
      eye.setText('判官之眼 · 全开 —— 法槌落下');
    }
    eye.setPosition(cx, top + 150 * scale);
    eye.setScale(scale);
    eye.setAlpha(fade * Math.min(1, Math.max(0, (age - 140) / 200)));
    eye.setVisible(true);
  }

  update(time) {
    // v2.32.4 antifreeze: Phaser's RAF loop dies permanently if a
    // scene update throws — the classic "screen suddenly frozen
    // forever". The whole frame is wrapped; segment guards inside
    // keep one bad draw from erasing the rest.
    try {
      this.#updateFrame(time);
    } catch (err) {
      if (!this.perf) this.perf = { frames: 0, slow: 0, errors: 0, lastLog: 0 };
      this.perf.errors += 1;
      if (performance.now() - this.perf.lastLog > 2000) {
        this.perf.lastLog = performance.now();
        console.error('[shinjuku] frame error (recovered):', err);
      }
      this.freezeUntil = 0;
    }
  }

  #updateFrame(time) {
    // Frame monitor + per-segment error isolation: one bad draw call
    // must never freeze the game or erase the fighters.
    const frameStart = performance.now();
    if (!this.perf) this.perf = { frames: 0, slow: 0, errors: 0, lastLog: 0 };
    this.perf.frames += 1;
    const guard = (label, fn) => {
      try { fn(); } catch (err) {
        this.perf.errors += 1;
        if (performance.now() - this.perf.lastLog > 2000) {
          this.perf.lastLog = performance.now();
          console.error(`[shinjuku] render error in ${label}:`, err);
        }
      }
    };
    this._guard = guard;
    guard('stage', () => { if (this.stage) this.stage.update(time); });
    if (!this.network) return;
    const state = this.network.getRenderState();
    if (!state) return;
    guard('camera', () => this.#applyCamera(state));
    // Adaptive FX: sustained slow frames shed pixel/manga layers
    // instead of spiralling into a slideshow.
    if (!this._lowFx || this.perf.frames % 2 === 0) {
      guard('pixelFx', () => this.pixelFx.update());
    }
    guard('stageState', () => {
      if (this.stage && state.destruction) {
        this.stage.setDestruction(state.destruction.stage);
        this.stage.setInteractions(state.interactions);
        if (state.mapId) this.stage.setMap(state.mapId);
        if (state.stageProps) this.stage.setStageProps(state.stageProps);
      }
    });

    // Domain interior replaces the whole background behind fighters
    guard('domain', () => this.#updateDomainVisual(state, time));

    // Shadows
    guard('shadows', () => {
    this.shadowG.clear();
    for (const fighter of state.fighters.filter((x) => x.active !== false)) {
      const floorY = fighter.floorY ?? ARENA.groundY;
      const heightAbove = Math.max(0, floorY - fighter.y);
      const scale = Math.max(0.35, 1 - heightAbove / 520);
      this.shadowG.fillStyle(0x000000, 0.42 * scale);
      this.shadowG.fillEllipse(fighter.x, floorY + 12, 92 * scale, 17 * scale);
    }
    });

    // 击飞轨迹残影: launched fighters leave fading rings along the arc.
    if (time - (this._trailAt || 0) > 70) {
      this._trailAt = time;
      for (const f of state.fighters) {
        if (f.state === 'launched' && f.active !== false) {
          this.impactFx.ring(f.x, f.y - 70, { color: 0xffffff, maxRadius: 34, width: 2.6, speed: 6 });
        }
      }
    }
    // Fighters (hitstop freezes the pose briefly on impact).
    // Draw into the cleared layer per-fighter with isolation: if one
    // fighter's draw throws, the other still renders this frame.
    if (performance.now() >= this.freezeUntil) {
      this.fighterG.clear();
      const sorted = state.fighters.filter((x) => x.active !== false).sort((a, b) => a.slot - b.slot);
      for (const fighter of sorted) {
        const recoil = state.phase === 'intro' && state.intro
          && fighter.slot === state.intro.sukunaSlot && this.introFx
          ? this.introFx.recoil : 0;
        const isWinner = state.phase === 'end' && state.phaseTick > 45
          && fighter.hp > 0 && fighter.slot === state.winnerSlot
          && (state.team
            ? fighter.side === state.winnerSide
            : fighter.slot === state.winnerSlot);
        let drawFighter = isWinner
          ? { ...fighter, state: 'victory', stateTick: state.phaseTick }
          : recoil ? { ...fighter, x: fighter.x + recoil } : fighter;
        if (state.phase === 'entrance' && state.entrance?.slots.includes(fighter.slot)) {
          const k = Math.min(1, state.phaseTick / state.entrance.totalTicks);
          const off = entranceOffset(fighter.characterId, k, fighter.facing);
          drawFighter = { ...drawFighter, x: fighter.x + off.dx, y: fighter.y + off.dy };
        }
        guard(`fighter-${drawFighter.characterId}`, () => this.animator.draw(this.fighterG, drawFighter, time));
      }
    }

    // Buffs + projectiles + effects
    guard('fx', () => {
      this.fxG.clear();
      this.rikaG.clear();
      const activeFighters = state.fighters.filter((x) => x.active !== false);
      for (const f of activeFighters) this.skillFx.drawRika(this.rikaG, f, time, this.rikaSwingAt);
      this.skillFx.drawBuffs(this.fxG, activeFighters, time);
      this.skillFx.drawYutaCharge(this.fxG, activeFighters, time);
      this.skillFx.drawYujiBloodCharge(this.fxG, activeFighters, time);
      this.skillFx.drawYujiUppercutHoming(this.fxG, activeFighters, time);
      this.skillFx.drawJogoCast(this.fxG, activeFighters, time);
      this.skillFx.drawKashimoCast(this.fxG, activeFighters, time);
      this.skillFx.drawMahitoCast(this.fxG, activeFighters, time);
      this.skillFx.drawKenjakuCast(this.fxG, activeFighters, time);
      this.skillFx.drawTojiCast(this.fxG, activeFighters, time);
      this.skillFx.drawNewcomerCast(this.fxG, activeFighters, time);
      drawBlackHole(this.fxG, state.blackHole, time);
      drawLavaPools(this.fxG, state.lavaPools, ARENA.groundY, time);
      drawPending(this.fxG, state.pendingAttacks, ARENA.groundY, time);
      drawSummons(this.fxG, state.summons, time);
      drawFighterMarks(this.fxG, activeFighters, time);
      drawUltimateCast(this.fxG, activeFighters, time, ARENA.groundY);
      this.skillFx.drawProjectiles(this.fxG, state.projectiles, time);
      for (const zone of state.voidZones || []) {
        const frac = Math.max(0, Math.min(1, zone.remainingTicks / 120));
        this.fxG.fillStyle(0x2a0a4a, 0.5 * frac + 0.15);
        this.fxG.fillEllipse(zone.x, ARENA.groundY + 6, zone.radius * 2, 44);
        this.fxG.lineStyle(3, 0x9b30ff, 0.75 * frac + 0.2);
        this.fxG.strokeEllipse(zone.x, ARENA.groundY + 6, zone.radius * 2, 44);
        for (let i = 0; i < 7; i += 1) {
          const px = zone.x - zone.radius + ((i * 53 + time * 0.06) % (zone.radius * 2));
          const py = ARENA.groundY - ((time * 0.05 + i * 29) % 90);
          this.fxG.fillStyle(0xc77dff, 0.7 * frac);
          this.fxG.fillCircle(px, py, 3.4);
        }
      }
      for (const zone of state.webZones || []) {
        // 残留斩网: 裂纹蔓延 + 斩线交织成网收拢 + 中心斩气柱。
        const frac = Math.max(0, Math.min(1,
          zone.remainingTicks / (zone.durationTicks || 180)));
        const grow = Math.min(1, (1 - frac) * 6 + 0.25); // 蔓延展开
        const R = zone.radius * grow;
        const cy = ARENA.groundY + 8;
        this.fxG.fillStyle(0x2a0510, 0.42 * frac + 0.1);
        this.fxG.fillEllipse(zone.x, cy, R * 2, 56);
        // Ground cracks: deterministic jagged polylines radiating out.
        for (let i = 0; i < 14; i += 1) {
          const dir = i % 2 ? 1 : -1;
          const len = R * (0.45 + ((i * 37) % 50) / 90);
          let px = zone.x; let py = cy;
          this.fxG.lineStyle(i % 3 ? 2.4 : 3.6, i % 3 ? 0xff3355 : 0xff8899,
            (0.8 - (i % 4) * 0.12) * frac + 0.15);
          this.fxG.beginPath();
          this.fxG.moveTo(px, py);
          for (let k = 1; k <= 4; k += 1) {
            px = zone.x + dir * len * (k / 4);
            py = cy + (((i * 53 + k * 29) % 17) - 8) * (k / 4);
            this.fxG.lineTo(px, py);
          }
          this.fxG.strokePath();
        }
        // Concentric web arcs + radial slash threads converging.
        for (let i = 1; i <= 5; i += 1) {
          this.fxG.lineStyle(2.4, 0xff3355, (0.8 - i * 0.12) * frac + 0.12);
          this.fxG.strokeEllipse(zone.x, cy, (R * 2 * i) / 5, (58 * i) / 5);
        }
        for (let i = 0; i < 16; i += 1) {
          const ang = (i / 16) * Math.PI * 2 + time * 0.00035;
          const shrink = 1 - 0.12 * Math.sin(time * 0.006 + i); // 收拢呼吸
          this.fxG.lineStyle(2, 0xff5577, 0.6 * frac + 0.1);
          this.fxG.lineBetween(zone.x, cy,
            zone.x + Math.cos(ang) * R * shrink,
            cy + Math.sin(ang) * 29 * shrink);
        }
        // Rising slash threads + faint center pillar.
        for (let i = 0; i < 12; i += 1) {
          const px = zone.x - R + ((i * 97 + time * 0.09) % Math.max(1, R * 2));
          const ph = 26 + ((i * 41) % 70);
          this.fxG.lineStyle(2.2, 0xff8899, 0.55 * frac);
          this.fxG.lineBetween(px, cy, px + 7, cy - ph);
        }
        this.fxG.fillStyle(0xff3355, 0.10 * frac + 0.03);
        this.fxG.fillTriangle(zone.x - 34, cy, zone.x + 34, cy,
          zone.x, cy - 190 - Math.sin(time * 0.008) * 22);
      }
      if (state.phase === 'entrance' && state.entrance) {
        const k = Math.min(1, state.phaseTick / state.entrance.totalTicks);
        for (const slot of state.entrance.slots) {
          const f = state.fighters.find((x) => x.slot === slot);
          if (!f) continue;
          const off = entranceOffset(f.characterId, k, f.facing);
          drawEntrance(this.fxG, { ...f, x: f.x + off.dx, y: f.y + off.dy }, k, time);
        }
      }
      if (this.domainVisual && this.domainVisual.skillId === 'yuta-true-love') {
        this.skillFx.drawYutaDomainForeground(this.fxG,
          { ...this.domainVisual.domain, ageTicks: this.domainVisual.ageTicks },
          time, this.domainVisual.cover);
      }
    });
    guard('nameplates', () => this.#drawNameplates(state));
    guard('entrance-text', () => this.#drawEntranceText(state));
    guard('domain-cinematic', () => this.#drawDomainCinematic(state));
    guard('death-sentence', () => this.#drawDeathSentence());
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
        fx.age = (fx.age || 0) + 1;
        fx.vy += 0.085; // arc: burst out along knockback, then settle
        fx.vx *= 0.94;
        const cam = this.camScale ?? this.viewScale;
        const sx = (this.camOx ?? this.offsetX) + fx.x * cam;
        const sy = (this.camOy ?? this.offsetY) + fx.y * cam;
        // Pop-in: overshoot scale in ~7 frames, settle to 1, shrink out.
        const t = fx.age / 7;
        const popScale = t < 1
          ? 0.35 + (fx.pop - 0.35) * (1 - Math.pow(1 - t, 3))
          : fx.pop + (1 - fx.pop) * Math.min(1, (fx.age - 7) / 9);
        const fadeScale = fx.life < 0.25 ? 0.75 + fx.life : 1;
        const scale = cam * popScale * fadeScale;
        const tilt = (fx.tilt || 0) * Math.max(0.35, 1 - fx.age / 26);
        fx.text.setPosition(sx, sy);
        fx.text.setScale(scale * 1.06, scale); // slight horizontal stretch
        fx.text.setRotation(tilt);
        fx.text.setAlpha(Math.max(0,
          Math.min(1, fx.life * 1.7)) * (fx.baseAlpha ?? 1));
        if (fx.shadow) {
          fx.shadow.setPosition(sx + 2.5 * cam, sy + 3 * cam);
          fx.shadow.setScale(scale * 1.06, scale);
          fx.shadow.setRotation(tilt);
          fx.shadow.setAlpha(fx.text.alpha * 0.9);
        }
        // Chromatic ghosts: offset widens on slam, settles to a
        // tight red/blue fringe (撕裂错位).
        (fx.ghosts || []).forEach((ghost, gi) => {
          const off = (gi === 0 ? -1 : 1)
            * (3 + Math.max(0, 10 - fx.age) * 1.1) * cam;
          ghost.setPosition(sx + off, sy + (gi === 0 ? -2 : 2) * cam);
          ghost.setScale(scale * 1.06, scale);
          ghost.setRotation(tilt);
          ghost.setAlpha(fx.text.alpha * 0.75);
        });
        if (fx.life <= 0) {
          fx.text.destroy();
          if (fx.shadow) fx.shadow.destroy();
          for (const g of fx.ghosts || []) g.destroy();
        }
      }
    }

    if (state.phase === 'end' && state.winnerSlot && state.phaseTick > 45) {
      const winner = state.fighters.find((f) => f.slot === state.winnerSlot);
      if (winner) {
        this.fxG.fillStyle(0x05060f, 0.34);
        this.fxG.fillRect(0, 0, ARENA.width, ARENA.height);
        if (Math.floor(time / 120) !== this.lastVictoryFx) {
          this.lastVictoryFx = Math.floor(time / 120);
          // Victory particles follow the winner's settlement theme.
          const theme = VICTORY[winner.characterId];
          const accent = theme ? parseInt(theme.accent.slice(1), 16) : 0xffcc44;
          const accent2 = theme ? parseInt(theme.accent2.slice(1), 16) : 0xffffff;
          this.impactFx.burst(winner.x, winner.y - 90, {
            count: 12,
            color: [accent, accent2, 0xffffff],
            speed: 3.6, size: 4.2, streak: true,
          });
          this.impactFx.ring(winner.x, winner.y - 84, {
            color: accent,
            maxRadius: 130, width: 3.4, speed: 4.5,
          });
        }
      }
    }
    guard('impactFx', () => { if (this.impactFx) this.impactFx.update(this.fxG, 1); });
    guard('flameTrails', () => this.#flameTrails(state, time));
    guard('groundCracks', () => {
      if (!this.groundCracks) return;
      this.groundCracks = this.groundCracks.filter((c) => c.life > 0);
      for (const c of this.groundCracks) {
        c.life -= 0.011;
        for (let i = -3; i <= 3; i += 1) {
          if (!i) continue;
          const dir = Math.sign(i);
          const len = c.radius * (0.45 + Math.abs(i) * 0.2);
          this.fxG.lineStyle(3.6 - Math.abs(i) * 0.5, c.color,
            c.life * (0.95 - Math.abs(i) * 0.15));
          this.fxG.beginPath();
          this.fxG.moveTo(c.x + dir * 12, c.groundY + 4);
          this.fxG.lineTo(c.x + dir * len * 0.45, c.groundY + 7 + Math.abs(i) * 2);
          this.fxG.lineTo(c.x + dir * len * 0.72, c.groundY + 5);
          this.fxG.lineTo(c.x + dir * len, c.groundY + 10 + Math.abs(i));
          this.fxG.strokePath();
        }
        this.fxG.lineStyle(2.4, 0xffffff, c.life * 0.6);
        this.fxG.strokeEllipse(c.x, c.groundY + 5,
          c.radius * 1.5, 16 + c.radius * 0.05);
      }
    });
    guard('clawMarks', () => {
      if (!this.clawMarks) return;
      this.clawMarks = this.clawMarks.filter((c) => c.life > 0);
      for (const c of this.clawMarks) {
        c.life -= 0.045;
        for (let i = -1; i <= 1; i += 1) {
          const ox = i * 19; const oy = i * 7;
          this.fxG.lineStyle(8, 0x7a2bff, 0.45 * c.life);
          this.fxG.lineBetween(c.x - 38 + ox, c.y - 42 + oy, c.x + 29 + ox, c.y + 38 + oy);
          this.fxG.lineStyle(4, 0xffffff, 0.95 * c.life);
          this.fxG.lineBetween(c.x - 38 + ox, c.y - 42 + oy, c.x + 29 + ox, c.y + 38 + oy);
          this.fxG.lineStyle(2, 0xd9b8ff, c.life);
          this.fxG.lineBetween(c.x - 32 + ox, c.y - 36 + oy, c.x + 25 + ox, c.y + 32 + oy);
        }
      }
    });
    if (this.manga && this.mangaG && (!this._lowFx || this.perf.frames % 2 === 0)) {
      this.mangaG.clear();
      guard('manga', () => this.manga.update());
      this.manga.draw(this.mangaG, time);
      // 奥义技能名特写字: slanted thick-stroke + red/blue offset.
      const cl = this.manga.cutInLabel;
      if (!this.cutInTexts) {
        const mkT = (color, stroke, depth) => this.add.text(0, 0, '', {
          fontFamily: '"Arial Black", "Microsoft YaHei", sans-serif',
          fontStyle: 'italic bold', fontSize: '44px',
          color, stroke, strokeThickness: 9, align: 'center',
        }).setOrigin(0.5).setDepth(depth);
        this.cutInTexts = [mkT('#ff2038', '#ff2038', 5),
          mkT('#2e9bff', '#2e9bff', 5), mkT('#ffffff', '#0a0c1c', 6)];
      }
      const showLabel = Boolean(cl && cl.text && this.manga.cutIn);
      this.cutInTexts.forEach((txt, i) => {
        txt.setVisible(showLabel);
        if (!showLabel) return;
        if (txt.text !== cl.text) txt.setText(cl.text);
        const off = (i - 1) * 5;
        txt.setPosition(cl.x + off, cl.y + (i - 1) * 2);
        txt.setRotation(-0.055);
        txt.setAlpha((cl.alpha ?? 1) * (i === 2 ? 1 : 0.75));
      });
      // Black Flash timing ring: shrinks onto the target moment.
      for (const f of state.fighters) {
        const inTicks = f.buffs?.blackFlashInTicks;
        if (inTicks === null || inTicks === undefined) continue;
        const g = this.mangaG;
        const cx = f.x; const cy = f.y - 92;
        const r = 34 + Math.max(0, inTicks) * 7;
        g.lineStyle(5, 0x0a0a12, 0.9); g.strokeCircle(cx, cy, 34);
        g.lineStyle(4, Math.abs(inTicks) <= 3 ? 0xff2244 : 0xffffff, 0.95);
        g.strokeCircle(cx, cy, r);
        g.fillStyle(0xff2244, 0.9); g.fillCircle(cx, cy, 5);
      }
    }
    guard('introFx', () => {
      if (this.introFx) {
        this.introFx.draw(
          state.phase === 'intro' ? state.intro : null,
          state.fighters, time, this.network.youSlot, this.camera,
        );
      }
    });
    const frameMs = performance.now() - frameStart;
    if (frameMs > 34) this.perf.slow += 1;
    this._frameEma = this._frameEma === undefined
      ? frameMs : this._frameEma * 0.95 + frameMs * 0.05;
    if (!this._lowFx && this._frameEma > 26 && this.perf.frames > 120) {
      this._lowFx = true;
      console.warn('[shinjuku] adaptive FX: low mode on');
    } else if (this._lowFx && this._frameEma < 15) {
      this._lowFx = false;
    }
    if (this.perf.frames % 300 === 0) {
      window.__shinjukuPerf = { ...this.perf, lastFrameMs: Math.round(frameMs) };
      if (this.perf.slow > 30 || this.perf.errors > 0) {
        console.warn('[shinjuku] perf', window.__shinjukuPerf);
      }
    }
  }
}
