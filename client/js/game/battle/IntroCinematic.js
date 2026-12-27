import { ARENA } from '/shared/combat.mjs';
import { CinematicEffects } from './CinematicEffects.js';
import { settings, qteLabel } from '../../settings/keybinds.js';

/**
 * Intro cinematic presentation v2 (client only): film-style shots,
 * QTE UI with pop-in / success / error confirmation, grade演出,
 * fusion vortex, Purple flight, Sukuna shield pulses + recoil and
 * aftermath. Timing, scoring and damage remain server-authoritative;
 * this module only reacts to the synced snapshot + events.
 */
const GRADE_COLORS = {
  PERFECT: '#e0aaff', GREAT: '#9fd8ff', GOOD: '#7dffb0', MISS: '#8b93b8',
};

export class IntroCinematic {
  constructor(scene) {
    this.scene = scene;
    this.worldG = scene.add.graphics().setDepth(2.6);
    this.uiG = scene.add.graphics().setDepth(5);
    this.fx = new CinematicEffects();
    const text = (size, color) => scene.add.text(0, 0, '', {
      fontFamily: '"Hiragino Sans", "Noto Sans JP", sans-serif',
      fontSize: `${size}px`, fontStyle: 'bold', color,
      stroke: '#05060f', strokeThickness: 7, align: 'center',
    }).setOrigin(0.5).setDepth(6).setVisible(false);
    this.wordText = text(84, '#ffffff');
    this.subText = text(25, '#cfd6ff');
    this.keyText = text(52, '#ffffff');
    this.gradeText = text(92, '#e0aaff');
    this.outputText = text(44, '#ffffff');
    this.feedbackText = text(40, '#7dffb0');
    this.seqTexts = Array.from({ length: 10 }, () => text(30, '#ffffff'));
    this.flash = 0;
    this.promptId = null;
    this.promptBornAt = 0;
    this.feedback = null; // {text, color, at, ok}
    this.shieldPulseAt = -9999;
    this.shieldCrackAt = -9999;
    this.recoil = 0; // Sukuna visual knockback offset (px), decays
    this.contactFired = false;
    this.gradeFiredFor = null;
    this.lastStage = null;
  }

  /** Server events -> immediate visual confirmation. */
  onEvent(event, camera) {
    const now = performance.now();
    if (event.type === 'qte-result') {
      if (event.result === 'correct') {
        this.feedback = {
          text: event.stage === 'chant' ? '咒词确认！' : 'DEFENSE!',
          color: '#7dffb0', at: now, ok: true,
        };
        if (event.stage === 'defense') {
          this.shieldPulseAt = now;
          this.recoil = Math.max(this.recoil, 7);
        }
        if (camera) camera.addShake(2.2);
      } else {
        this.feedback = {
          text: event.result === 'timeout' ? 'TIME OUT' : 'MISS!',
          color: '#ff5a7a', at: now, ok: false,
        };
        if (event.stage === 'defense') {
          this.shieldCrackAt = now;
          this.recoil = Math.max(this.recoil, 16);
        }
        if (camera) camera.addShake(5);
      }
    }
    if (event.type === 'intro-fusion' && camera) camera.addShake(4);
    if (event.type === 'intro-fire' && camera) camera.addImpact(0.55);
    if (event.type === 'intro-impact') {
      this.flash = 0.8;
      this.recoil = 34;
      if (camera) camera.addImpact(1);
    }
    if (event.type === 'intro-damage' && camera) camera.addImpact(0.7);
  }

  /** Film shots per stage (targets for CinematicCameraController). */
  cameraTarget(intro, fighters) {
    if (!intro || intro.stage === 'done') return { zoom: 1, cx: 1280, cy: 360 };
    const gojo = fighters.find((f) => f.slot === intro.gojoSlot);
    const sukuna = fighters.find((f) => f.slot === intro.sukunaSlot);
    const gx = gojo ? gojo.x : 360;
    const sx = sukuna ? sukuna.x : 920;
    switch (intro.stage) {
      case 'chant': {
        // Silence -> face -> hands -> half-body -> low angle -> release pose.
        const shots = [
          { zoom: 1.65, cx: gx + 55, cy: 452 }, // face close-up
          { zoom: 1.95, cx: gx + 78, cy: 512 }, // hands / seal
          { zoom: 1.42, cx: gx + 95, cy: 438 }, // half-body aura
          { zoom: 1.58, cx: gx + 70, cy: 540 }, // low angle
          { zoom: 1.85, cx: gx + 88, cy: 462 }, // final word
        ];
        return shots[Math.min(intro.chantIndex, shots.length - 1)];
      }
      case 'fusion': {
        const p = Math.min(1, intro.stageTick / intro.fusionTicks);
        return {
          zoom: 1.5 + p * 0.45,
          cx: gx + 150 + Math.sin(p * Math.PI * 1.6) * 46, // slow orbit
          cy: 448 - p * 26,
        };
      }
      case 'travel': {
        const p = Math.min(1, intro.stageTick / intro.travelTicks);
        const eased = p * p * (3 - 2 * p);
        return { zoom: 1.62, cx: gx + 150 + (sx - gx - 70) * eased, cy: 452 };
      }
      case 'defense':
        return { zoom: 1.58, cx: sx - 72, cy: 448 };
      case 'finish': {
        const p = Math.min(1, intro.stageTick / intro.finishTicks);
        const eased = p * p * (3 - 2 * p);
        return {
          zoom: 1.58 - eased * 0.58,
          cx: (sx - 72) + (1280 - (sx - 72)) * eased,
          cy: 448 - eased * 88,
        };
      }
      default:
        return { zoom: 1, cx: 1280, cy: 360 };
    }
  }

  layout(offsetX, offsetY, viewScale) {
    this.offsetX = offsetX;
    this.offsetY = offsetY;
    this.viewScale = viewScale;
    this.uiG.setPosition(offsetX, offsetY);
    this.uiG.setScale(viewScale);
  }

  #place(obj, x, y, scale = 1, alpha = 1) {
    obj.setPosition(
      this.offsetX + x * this.viewScale,
      this.offsetY + y * this.viewScale,
    );
    obj.setScale(this.viewScale * scale);
    obj.setAlpha(alpha);
    obj.setVisible(true);
  }

  draw(intro, fighters, timeMs, youSlot, camera) {
    const g = this.worldG;
    const ui = this.uiG;
    g.clear();
    ui.clear();
    for (const obj of [this.wordText, this.subText, this.keyText,
      this.gradeText, this.outputText, this.feedbackText, ...this.seqTexts]) {
      obj.setVisible(false);
    }
    if (!intro || intro.stage === 'done') {
      this.fx.clear();
      this.recoil = 0;
      this.lastStage = null;
      return;
    }
    if (intro.stage !== this.lastStage) {
      this.lastStage = intro.stage;
      if (intro.stage === 'chant') {
        this.contactFired = false;
        this.gradeFiredFor = null;
      }
    }
    const t = timeMs / 1000;
    const timeScale = camera ? camera.timeScale : 1;
    const gojo = fighters.find((f) => f.slot === intro.gojoSlot);
    const sukuna = fighters.find((f) => f.slot === intro.sukunaSlot);
    const gx = gojo ? gojo.x : 360;
    const sx = (sukuna ? sukuna.x : 920) + this.recoil;
    const GY = ARENA.groundY;
    const mine = intro.activeSlot === youSlot;
    this.recoil *= 0.92;
    if (this.recoil < 0.1) this.recoil = 0;

    // Letterbox + vignette.
    ui.fillStyle(0x000000, 0.94);
    ui.fillRect(0, 0, ARENA.width, 52);
    ui.fillRect(0, ARENA.height - 52, ARENA.width, 52);
    ui.fillStyle(0xc77dff, 0.55);
    ui.fillRect(0, 52, ARENA.width, 2);
    ui.fillRect(0, ARENA.height - 54, ARENA.width, 2);

    // Prompt pop-in tracking.
    const promptId = intro.promptKey
      ? `${intro.stage}:${intro.chantIndex}:${intro.seqIndex}` : null;
    if (promptId && promptId !== this.promptId) {
      this.promptId = promptId;
      this.promptBornAt = timeMs;
    }

    if (intro.stage === 'chant') this.#drawChant(g, ui, intro, gx, GY, t, mine, timeMs);
    if (intro.stage === 'fusion') this.#drawFusion(g, ui, intro, gx, GY, t, camera);
    if (intro.stage === 'travel') this.#drawTravel(g, ui, intro, gx, sx, GY, t);
    if (intro.stage === 'defense') {
      this.#drawDefense(g, ui, intro, sx, GY, t, mine, timeMs);
    }
    if (intro.stage === 'finish') this.#drawFinish(g, ui, intro, sx, GY, t);

    this.fx.update(g, timeScale);
    this.#drawFeedback(ui, timeMs);

    if (this.flash > 0) {
      ui.fillStyle(0xffffff, Math.min(0.85, this.flash));
      ui.fillRect(0, 0, ARENA.width, ARENA.height);
      this.flash -= 0.05;
    }
  }

  #drawChant(g, ui, intro, gx, GY, t, mine, timeMs) {
    // Opening silence: darken + drifting dust before the first word lands.
    if (intro.chantIndex === 0 && intro.promptTicksLeft > intro.promptWindow - 26) {
      ui.fillStyle(0x02030a, 0.42);
      ui.fillRect(0, 0, ARENA.width, ARENA.height);
    }
    const power = intro.chantIndex / intro.chantTotal;
    // Blue/red aura grows with each confirmed word; rings per word.
    g.fillStyle(0x33aaff, 0.08 + power * 0.14);
    g.fillEllipse(gx, GY - 88, 210 + power * 90, 270 + power * 80);
    g.fillStyle(0xff3355, 0.06 + power * 0.12);
    g.fillEllipse(gx, GY - 88, 160 + power * 70, 230 + power * 70);
    for (let ring = 0; ring <= intro.chantIndex; ring += 1) {
      g.lineStyle(2.6, ring % 2 ? 0xff5a7a : 0x57c8ff,
        0.35 + 0.3 * Math.sin(t * 4 + ring));
      g.beginPath();
      g.arc(gx, GY - 88, 62 + ring * 24 + Math.sin(t * 3 + ring) * 4,
        t * (ring % 2 ? -1.4 : 1.4), t * (ring % 2 ? -1.4 : 1.4) + 4.4, false);
      g.strokePath();
    }
    for (let i = 0; i < 46; i += 1) {
      const angle = t * (2.4 + (i % 5) * 0.4 + power * 2) + i * 2.4;
      const radius = 48 + (i % 7) * 15 + Math.sin(t * 3 + i) * 9;
      g.fillStyle(i % 2 ? 0x57c8ff : 0xff5a7a, 0.65);
      g.fillCircle(gx + Math.cos(angle) * radius,
        GY - 88 + Math.sin(angle) * radius * 1.28, 3.6);
    }
    if (Math.random() < 0.5) {
      this.fx.vortex(gx, GY - 92, {
        count: 2, color: Math.random() < 0.5 ? 0x33aaff : 0xff3355, radius: 200,
      });
    }

    const pop = Math.min(1, (timeMs - this.promptBornAt) / 220);
    const wordScale = 0.7 + pop * 0.3 + Math.sin(t * 5) * 0.012;
    this.wordText.setText(intro.word || '');
    this.wordText.setColor('#ffffff');
    this.#place(this.wordText, 640, 150, wordScale);
    this.subText.setText(mine
      ? '五条悟吟唱 — 按下提示按键'
      : '五条悟吟唱中…（对方操作）');
    this.#place(this.subText, 640, 212);
    // Five-stage progress: lit / glowing current / dark.
    for (let i = 0; i < intro.chantTotal; i += 1) {
      const x = 640 + (i - 2) * 52;
      const done = i < intro.chantIndex;
      const current = i === intro.chantIndex;
      ui.fillStyle(done ? 0xc77dff : current ? 0x3a1c5e : 0x141733, 0.96);
      ui.fillRoundedRect(x - 21, 238, 42, 14, 7);
      if (current) {
        ui.lineStyle(2.6, 0xe0aaff, 0.65 + 0.35 * Math.sin(t * 9));
        ui.strokeRoundedRect(x - 21, 238, 42, 14, 7);
      }
    }
    this.#prompt(ui, intro, mine, t, timeMs, 548, 0xc77dff);
  }

  #drawFusion(g, ui, intro, gx, GY, t, camera) {
    const p = Math.min(1, intro.stageTick / intro.fusionTicks);
    const outputScale = (intro.output || 100) / 200;
    const cx = gx + 150;
    const cy = GY - 122;
    // Grade演出 first, then fusion takes over.
    if (intro.stageTick < 78) {
      const gp = Math.min(1, intro.stageTick / 16);
      const fade = intro.stageTick > 58 ? 1 - (intro.stageTick - 58) / 20 : 1;
      ui.fillStyle(0x0a0618, 0.55 * fade);
      ui.fillRect(0, 0, ARENA.width, ARENA.height);
      this.gradeText.setText(intro.gojoGrade || '');
      this.gradeText.setColor(GRADE_COLORS[intro.gojoGrade] || '#ffffff');
      this.#place(this.gradeText, 640, 268, 0.6 + gp * 0.55, fade);
      this.outputText.setText(`${intro.output || 100}% OUTPUT`);
      this.outputText.setColor(intro.output >= 200 ? '#e0aaff' : '#cfd6ff');
      this.#place(this.outputText, 640, 356, 0.7 + gp * 0.4, fade);
      if (this.gradeFiredFor !== intro.gojoGrade) {
        this.gradeFiredFor = intro.gojoGrade;
        this.fx.ring(640, 300, {
          color: 0xc77dff, maxRadius: 520, width: 10, speed: 13,
        });
        this.fx.burst(640, 300, {
          count: 46, color: [0x33aaff, 0xff3355, 0xc77dff],
          speed: 9, size: 5, streak: true,
        });
      }
    }
    // Blue (gravity) + Red (repulsion) spiral in, debris sucked to center.
    const eased = p * p * (3 - 2 * p);
    const spread = 215 * (1 - eased);
    const orbit = Math.sin(p * Math.PI * 2.2) * 44 * (1 - p);
    if (p < 0.66) {
      this.#orb(g, cx - spread, cy - 66 * (1 - eased) + orbit,
        36 + eased * 30, 0x33aaff, t, true);
      this.#orb(g, cx + spread, cy + 66 * (1 - eased) - orbit,
        36 + eased * 30, 0xff3355, t + 2, false);
      this.fx.vortex(cx, cy, {
        count: 3, color: Math.random() < 0.5 ? 0x57c8ff : 0xff5a7a, radius: 260,
      });
      if (Math.random() < 0.6) this.fx.dust(cx, GY, { count: 2, spread: 320 });
    } else {
      if (!this.contactFired) {
        this.contactFired = true;
        this.flash = Math.max(this.flash, 0.75);
        this.fx.ring(cx, cy, { color: 0xffffff, maxRadius: 340, width: 9, speed: 15 });
        this.fx.burst(cx, cy, {
          count: 60, color: [0x33aaff, 0xff3355, 0xc77dff, 0xffffff],
          speed: 11, size: 5.5, streak: true,
        });
        if (camera) camera.addImpact(0.8);
      }
      const grow = (p - 0.66) / 0.34;
      const radius = (26 + grow * 62) * outputScale + 14;
      this.#orb(g, cx, cy, radius, 0xa64dff, t, true);
      g.fillStyle(0xa64dff, 0.1 + grow * 0.12);
      g.fillRect(0, 0, ARENA.width, ARENA.height);
      this.fx.vortex(cx, cy, { count: 3, color: 0xc77dff, radius: 240 });
    }
  }

  #drawTravel(g, ui, intro, gx, sx, GY, t) {
    const p = Math.min(1, intro.stageTick / intro.travelTicks);
    const eased = p * p * (3 - 2 * p);
    const outputScale = (intro.output || 100) / 200;
    const startX = gx + 150;
    const orbX = startX + (sx - 46 - startX) * eased;
    const orbY = GY - 122 + Math.sin(p * Math.PI) * -30;
    // Speed lines + shockwave trail.
    for (let i = 0; i < 22; i += 1) {
      const y = 120 + ((i * 67 + Math.floor(t * 900)) % 470);
      const x = ((i * 173 + Math.floor(t * 1400)) % 1400) - 60;
      ui.lineStyle(2.4, 0xc77dff, 0.28);
      ui.beginPath();
      ui.moveTo(x, y);
      ui.lineTo(x + 74, y);
      ui.strokePath();
    }
    for (let i = 1; i <= 7; i += 1) {
      g.fillStyle(0xa64dff, 0.15 / i);
      g.fillCircle(orbX - i * 38, orbY, (70 - i * 7) * outputScale + 14);
    }
    this.#orb(g, orbX, orbY, 70 * outputScale + 16, 0xa64dff, t, true);
    g.fillStyle(0xa64dff, 0.13);
    g.fillRect(0, 0, ARENA.width, ARENA.height);
    this.fx.burst(orbX - 40, orbY, {
      count: 3, color: [0xc77dff, 0xffffff], speed: 4, size: 4, streak: true,
    });
    if (Math.random() < 0.7) this.fx.dust(orbX, GY, { count: 3, spread: 180 });
  }

  #drawDefense(g, ui, intro, sx, GY, t, mine, timeMs) {
    const pulseAge = (timeMs - this.shieldPulseAt) / 1000;
    const crackAge = (timeMs - this.shieldCrackAt) / 1000;
    const pulse = Math.max(0, 1 - pulseAge * 2.6);
    const crack = Math.max(0, 1 - crackAge * 1.8);
    g.fillStyle(0xa64dff, 0.12);
    g.fillEllipse(sx, GY - 92, 360, 310);
    // Red defense aura: pulses on success, cracks/fades on failure.
    const shieldAlpha = 0.55 + pulse * 0.45 - crack * 0.3;
    g.fillStyle(0xff3355, 0.07 + pulse * 0.1);
    g.fillEllipse(sx, GY - 88, 190 + pulse * 36, 250 + pulse * 30);
    g.lineStyle(5 + pulse * 5, 0xff3355, Math.max(0.15, shieldAlpha));
    g.beginPath();
    g.arc(sx - 16, GY - 86, 88 + pulse * 14,
      Math.PI * 0.6, Math.PI * 1.4, false);
    g.strokePath();
    g.lineStyle(2.6, 0xffb3c2, Math.max(0.1, shieldAlpha * 0.8));
    g.beginPath();
    g.arc(sx - 16, GY - 86, 76 + pulse * 10,
      Math.PI * 0.64, Math.PI * 1.36, false);
    g.strokePath();
    if (crack > 0) {
      g.lineStyle(3, 0xffffff, crack * 0.9);
      for (const [dx, dy, len] of [[-86, -150, 52], [-96, -84, 64], [-80, -24, 46]]) {
        g.beginPath();
        g.moveTo(sx + dx, GY + dy);
        g.lineTo(sx + dx + len * 0.5, GY + dy + 18);
        g.lineTo(sx + dx + len * 0.3, GY + dy + 40);
        g.strokePath();
      }
      if (Math.random() < 0.6) {
        this.fx.burst(sx - 80, GY - 90, {
          count: 3, color: 0xff5a7a, speed: 4, size: 4, streak: true,
        });
      }
    }
    for (let i = 0; i < 28; i += 1) {
      const angle = t * 3.2 + i * 2.7;
      g.fillStyle(0xff5a7a, 0.5 + pulse * 0.4);
      g.fillCircle(sx + Math.cos(angle) * (76 + pulse * 12),
        GY - 88 + Math.sin(angle) * 100, 3.2);
    }

    this.wordText.setText('宿傩防御！');
    this.wordText.setColor('#ffb3c2');
    this.#place(this.wordText, 640, 138, 0.72);
    this.subText.setText(mine
      ? '按顺序按下按键抵挡虚式・茈'
      : '宿傩正在抵挡…（对方操作）');
    this.#place(this.subText, 640, 196);
    this.#sequence(ui, intro, mine);
    this.#prompt(ui, intro, mine, t, timeMs, 548, 0xff5a7a);
  }

  #drawFinish(g, ui, intro, sx, GY, t) {
    const p = Math.min(1, intro.stageTick / intro.finishTicks);
    // Aftermath: purple haze dissipates, motes settle, ground cracks.
    g.fillStyle(0xa64dff, 0.12 * (1 - p));
    g.fillEllipse(sx, GY - 92, 380, 320);
    for (let i = 0; i < 30; i += 1) {
      const x = sx - 190 + ((i * 53) % 380);
      const y = GY - 30 - ((i * 37 + Math.floor(t * 26)) % 230);
      g.fillStyle(i % 3 ? 0xc77dff : 0xff5a7a, 0.4 * (1 - p));
      g.fillCircle(x + Math.sin(t * 2 + i) * 8, y, 2.8);
    }
    g.lineStyle(3.4, 0x05040a, 0.9);
    for (const [x1, y1, x2, y2, x3, y3] of [
      [sx - 150, GY + 16, sx - 60, GY + 30, sx + 30, GY + 22],
      [sx - 90, GY + 44, sx + 10, GY + 56, sx + 130, GY + 46],
      [sx - 40, GY + 10, sx - 10, GY + 38, sx + 44, GY + 64],
    ]) {
      g.beginPath();
      g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineTo(x3, y3);
      g.strokePath();
    }
    if (intro.stageTick === 2) {
      this.fx.dust(sx, GY, { count: 42, spread: 360 });
      this.fx.ring(sx - 30, GY - 70, {
        color: 0xc77dff, maxRadius: 420, width: 8, speed: 11,
      });
    }
    const gp = Math.min(1, intro.stageTick / 16);
    const fade = p > 0.78 ? 1 - (p - 0.78) / 0.22 : 1;
    this.gradeText.setText(intro.sukunaGrade || '');
    this.gradeText.setColor(GRADE_COLORS[intro.sukunaGrade] || '#ffb3c2');
    this.#place(this.gradeText, 640, 226, 0.55 + gp * 0.5, fade);
    this.outputText.setText(intro.damagePct
      ? `宿傩损失 ${intro.damagePct}% 最大 HP` : '');
    this.outputText.setColor('#ffb3c2');
    this.#place(this.outputText, 640, 312, 0.62 + gp * 0.3, fade);
  }

  #orb(g, x, y, radius, color, t, gravity) {
    g.fillStyle(color, 0.2);
    g.fillCircle(x, y, radius * 1.6);
    g.fillStyle(color, 0.45);
    g.fillCircle(x, y, radius * 1.22);
    g.fillStyle(color, 0.95);
    g.fillCircle(x, y, radius);
    // Rotating energy arcs (not a plain circle).
    for (let i = 0; i < 3; i += 1) {
      const start = t * (gravity ? 3.4 : -3.4) + i * 2.1;
      g.lineStyle(4.5, 0xffffff, 0.55);
      g.beginPath();
      g.arc(x, y, radius * (0.72 + i * 0.14), start, start + 2.2, false);
      g.strokePath();
    }
    g.fillStyle(0xffffff, 0.92);
    g.fillCircle(x - radius * 0.26, y - radius * 0.26, radius * 0.32);
    for (let i = 0; i < 12; i += 1) {
      const angle = t * 5.4 + i * 2.5;
      const rr = radius * (gravity ? 1.45 - (i % 4) * 0.12 : 1.25 + (i % 4) * 0.14);
      g.fillStyle(color, 0.75);
      g.fillCircle(x + Math.cos(angle) * rr, y + Math.sin(angle) * rr, 3.8);
    }
  }

  /** Big QTE key: pop-in, glow ring, countdown arc, error shake. */
  #prompt(ui, intro, mine, t, timeMs, y, accent) {
    if (!intro.promptKey) return;
    const ratio = intro.promptWindow
      ? intro.promptTicksLeft / intro.promptWindow : 0;
    const age = (timeMs - this.promptBornAt) / 1000;
    const pop = age < 0.22
      ? 0.45 + (age / 0.22) * 0.72 : 1.17 - Math.min(0.17, (age - 0.22) * 0.7);
    const feedbackAge = this.feedback ? (timeMs - this.feedback.at) / 1000 : 9;
    const errorShake = this.feedback && !this.feedback.ok && feedbackAge < 0.3
      ? Math.sin(timeMs * 0.09) * 7 * (1 - feedbackAge / 0.3) : 0;
    const successPop = this.feedback && this.feedback.ok && feedbackAge < 0.25
      ? 1 + (1 - feedbackAge / 0.25) * 0.22 : 1;
    const x = 640 + errorShake;
    const radius = 56 * pop * successPop;
    // Backing panel + energy ring.
    ui.fillStyle(0x05060f, 0.78);
    ui.fillCircle(x, y, radius + 16);
    ui.fillStyle(0x141733, 0.96);
    ui.fillCircle(x, y, radius);
    const ringColor = this.feedback && !this.feedback.ok && feedbackAge < 0.3
      ? 0xff2244 : mine ? accent : 0x3a3f66;
    ui.lineStyle(6, ringColor, 0.95);
    ui.beginPath();
    ui.arc(x, y, radius + 7, -Math.PI / 2,
      -Math.PI / 2 + Math.PI * 2 * Math.max(0, ratio), false);
    ui.strokePath();
    ui.lineStyle(2.4, 0xffffff, 0.35 + 0.3 * Math.sin(t * 10));
    ui.beginPath();
    ui.arc(x, y, radius + 15, t * 2.4, t * 2.4 + 4.6, false);
    ui.strokePath();
    if (age < 0.16) { // spawn flash
      ui.fillStyle(0xffffff, 0.55 * (1 - age / 0.16));
      ui.fillCircle(x, y, radius * 1.25);
    }
    if (ratio < 0.3) { // urgency pulse
      ui.lineStyle(4, 0xff2244, 0.5 + 0.5 * Math.sin(t * 16));
      ui.beginPath();
      ui.arc(x, y, radius + 22, 0, Math.PI * 2, false);
      ui.strokePath();
    }
    this.keyText.setText(qteLabel(settings.bindings, intro.promptKey));
    this.keyText.setColor(mine ? '#ffffff' : '#8b93b8');
    this.#place(this.keyText, x, y, pop * successPop);
  }

  #sequence(ui, intro, mine) {
    if (!intro.sequence) return;
    const startX = 640 - (intro.sequence.length - 1) * 36;
    intro.sequence.forEach((key, i) => {
      const x = startX + i * 72;
      const done = i < intro.seqIndex;
      const current = i === intro.seqIndex;
      ui.fillStyle(done ? 0x1e5c38 : current ? 0x4a1428 : 0x141733, 0.96);
      ui.fillRoundedRect(x - 29, 224, 58, 58, 11);
      ui.lineStyle(3.4, done ? 0x7dffb0 : current ? 0xff5a7a : 0x3a3f66, 0.98);
      ui.strokeRoundedRect(x - 29, 224, 58, 58, 11);
      const label = this.seqTexts[i];
      if (label) {
        label.setText(done ? '✓' : qteLabel(settings.bindings, key));
        label.setColor(done ? '#b8ffd2' : current && mine ? '#ffffff' : '#8b93b8');
        this.#place(label, x, 253, current ? 1.12 : 1);
      }
    });
  }

  #drawFeedback(ui, timeMs) {
    if (!this.feedback) return;
    const age = (timeMs - this.feedback.at) / 1000;
    if (age > 0.85) { this.feedback = null; return; }
    const scale = age < 0.14 ? 0.6 + (age / 0.14) * 0.55 : 1.15 - age * 0.12;
    const alpha = age > 0.55 ? 1 - (age - 0.55) / 0.3 : 1;
    if (this.feedback.ok && age < 0.05) {
      this.fx.burst(640, 548, {
        count: 26, color: [0x7dffb0, 0xc77dff, 0xffffff],
        speed: 7, size: 4.5, streak: true,
      });
      this.fx.ring(640, 548, { color: 0x7dffb0, maxRadius: 150, width: 6, speed: 10 });
    }
    this.feedbackText.setText(this.feedback.text);
    this.feedbackText.setColor(this.feedback.color);
    this.#place(this.feedbackText, 640, 452 - age * 34, scale, alpha);
    void ui;
  }
}
