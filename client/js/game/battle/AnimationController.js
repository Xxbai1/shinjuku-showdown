import { ATTACKS } from '/shared/combat.mjs';
import { poseForSkill, drawExtraArms } from './SkillAnimation.js';

/**
 * Character art + animation (art upgrade, combat untouched).
 *
 * Until commissioned sprite sheets land (see docs/ASSET_REQUIREMENTS.md),
 * both fighters are drawn as layered, shaded anime figures — tapered
 * limbs with joints, clothing panels with folds, strand hair, detailed
 * faces (Sukuna's curse markings / Gojo's blue Six Eyes) — posed every
 * frame from the authoritative state + stateTick, so startup/active/
 * recovery, hitstun, launch and KO all read exactly as the server
 * simulates them. No static image is used as a fake animation.
 */
const PALETTES = {
  sukuna: {
    hair: 0xf3b3c6, hairShade: 0xd97f9c, hairLight: 0xffd9e4,
    skin: 0xf2c9a4, skinShade: 0xd9a276,
    outfit: 0xe9e2d2, outfitShade: 0xcabfa4, outfitDark: 0x35304a,
    pants: 0x2e2a44, pantsShade: 0x1d1a30,
    accent: 0xff3355, aura: 0xff2244, eye: 0xc2183a, marking: 0x241a30,
    shoe: 0x3a2c28,
  },
  gojo: {
    hair: 0xf6f8ff, hairShade: 0xc3cdea, hairLight: 0xffffff,
    skin: 0xf4d2ae, skinShade: 0xdbac7e,
    outfit: 0x1b2038, outfitShade: 0x0d1022, outfitDark: 0x0a0d1e,
    pants: 0x161a30, pantsShade: 0x0b0e20,
    accent: 0x33aaff, aura: 0x2288ff, eye: 0x2f9dff, marking: 0x1a2038,
    shoe: 0x10131f,
  },
};

function poly(g, pts, color, alpha = 1) {
  g.fillStyle(color, alpha);
  g.fillPoints(pts.map(([x, y]) => ({ x, y })), true);
}

function line(g, pts, width, color, alpha = 1) {
  g.lineStyle(width, color, alpha);
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) g.lineTo(pts[i][0], pts[i][1]);
  g.strokePath();
}

/** Tapered limb segment (muscle/clothing volume, not a stick). */
function segment(g, x1, y1, x2, y2, w1, w2, color, alpha = 1) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  poly(g, [
    [x1 + nx * w1 / 2, y1 + ny * w1 / 2],
    [x1 - nx * w1 / 2, y1 - ny * w1 / 2],
    [x2 - nx * w2 / 2, y2 - ny * w2 / 2],
    [x2 + nx * w2 / 2, y2 + ny * w2 / 2],
  ], color, alpha);
  g.fillStyle(color, alpha);
  g.fillCircle(x1, y1, w1 / 2);
  g.fillCircle(x2, y2, w2 / 2);
}

export class AnimationController {
  draw(g, fighter, timeMs) {
    const palette = PALETTES[fighter.characterId] || PALETTES.sukuna;
    const f = fighter.facing;
    const { state } = fighter;
    const t = timeMs / 1000;

    if (state === 'dash') {
      for (let i = 1; i <= 3; i += 1) {
        this.#body(g, fighter, palette, fighter.x - f * i * 26, 0.16 / i, t);
      }
    }
    if (fighter.energy >= 100 || state === 'attack') {
      const pulse = 0.16 + 0.08 * Math.sin(t * 14);
      g.fillStyle(palette.aura, state === 'attack' ? pulse : pulse * 0.8);
      g.fillEllipse(fighter.x, fighter.y - 76, 104, 176);
    }
    this.#body(g, fighter, palette, fighter.x, fighter.invulnerable ? 0.55 : 1, t);

    if (state === 'guard' || state === 'blockstun') {
      g.lineStyle(4, palette.accent, 0.85);
      g.beginPath();
      g.arc(fighter.x + f * 32, fighter.y - 80, 56,
        f === 1 ? -1.25 : Math.PI - 1.25, f === 1 ? 1.25 : Math.PI + 1.25, false);
      g.strokePath();
      g.fillStyle(palette.accent, 0.1);
      g.fillCircle(fighter.x + f * 32, fighter.y - 80, 56);
    }
  }

  #body(g, fighter, p, x, alpha, t) {
    const f = fighter.facing;
    const { state, stateTick } = fighter;
    const groundY = fighter.y;
    const isSukuna = fighter.characterId === 'sukuna';

    if (state === 'down' || state === 'ko') {
      this.#lying(g, fighter, p, x, alpha, t);
      return;
    }

    let crouch = 0;
    let lean = 0;
    let bob = Math.sin(t * 4.6 + fighter.slot * 1.7) * 2.0;
    if (state === 'run') bob = Math.abs(Math.sin(t * 13)) * -4.5;
    if (state === 'guard' || state === 'blockstun') { crouch = 15; lean = -5; bob = 0; }
    if (state === 'dash') { crouch = 11; lean = 28; bob = 0; }
    if (state === 'hitstun') {
      const recoil = Math.max(0, 1 - stateTick / 14);
      lean = -16 - recoil * 16; crouch = 7 + recoil * 5; bob = 0;
    }
    if (state === 'attack' && fighter.attackId) {
      const atk = ATTACKS[fighter.attackId];
      if (atk) {
        if (stateTick < atk.startup) { // anticipation: coil back
          lean = -12 * (stateTick / Math.max(1, atk.startup));
          crouch = 6;
        } else if (stateTick < atk.startup + atk.active) { // strike
          lean = 20; crouch = 2;
        } else { // recovery: settle back
          const r = Math.min(1, (stateTick - atk.startup - atk.active)
            / Math.max(1, atk.recovery));
          lean = 20 * (1 - r) - 4 * r;
        }
        bob = 0;
      }
    }
    if (state === 'skill') { lean = 9; crouch = 4; bob = 0; }
    if (state === 'victory') {
      // Gojo: relaxed lean-back + head tilt; Sukuna: forward pressure.
      lean = fighter.characterId === 'gojo' ? -8 : 6;
      crouch = fighter.characterId === 'gojo' ? 2 : 7;
      bob = Math.sin(t * 2.2) * 2;
    }
    if (state === 'launched') { lean = -34; bob = 0; }
    if (state === 'jump') bob = 0;

    const hipY = groundY - 72 + crouch + bob;
    const shoulderX = x + f * lean;
    const shoulderY = hipY - 50;
    const headX = shoulderX + f * (state === 'hitstun' || state === 'launched' ? -7 : 5);
    const headY = shoulderY - 27;

    const pose = this.#pose(fighter, t);
    const frontHand = { x: shoulderX + f * pose.frontHand[0], y: shoulderY + pose.frontHand[1] };
    const backHand = { x: shoulderX + f * pose.backHand[0], y: shoulderY + pose.backHand[1] };
    const frontFoot = { x: x + f * pose.frontFoot[0], y: groundY + pose.frontFoot[1] };
    const backFoot = { x: x + f * pose.backFoot[0], y: groundY + pose.backFoot[1] };
    const frontElbow = { x: (shoulderX + frontHand.x) / 2 + f * 7, y: (shoulderY + frontHand.y) / 2 + 15 };
    const backElbow = { x: (shoulderX + backHand.x) / 2 - f * 7, y: (shoulderY + backHand.y) / 2 + 15 };
    const frontKnee = { x: (x + frontFoot.x) / 2 + f * 14, y: (hipY + frontFoot.y) / 2 + 2 };
    const backKnee = { x: (x + backFoot.x) / 2 + f * 5, y: (hipY + backFoot.y) / 2 + 2 };
    const shoulderBack = { x: shoulderX - f * 9, y: shoulderY + 3 };
    const shoulderFront = { x: shoulderX + f * 9, y: shoulderY + 1 };

    this.#arm(g, p, isSukuna, shoulderBack, backElbow, backHand, true, alpha, f);
    this.#leg(g, p, { x: x - f * 6, y: hipY + 4 }, backKnee, backFoot, true, alpha, f);
    this.#torso(g, fighter, p, x, hipY, shoulderX, shoulderY, alpha, t);
    drawExtraArms(g, fighter, shoulderX, shoulderY, alpha);
    this.#leg(g, p, { x: x + f * 6, y: hipY + 4 }, frontKnee, frontFoot, false, alpha, f);
    this.#arm(g, p, isSukuna, shoulderFront, frontElbow, frontHand, false, alpha, f);

    const flash = state === 'hitstun' && stateTick < 5;
    this.#head(g, fighter, p, headX, headY, alpha, t, flash);

    if (state === 'attack' && fighter.attackId) {
      const attack = ATTACKS[fighter.attackId];
      if (stateTick >= attack.startup && stateTick < attack.startup + attack.active + 3) {
        const progress = (stateTick - attack.startup) / (attack.active + 3);
        const cx = x + f * 62;
        const cy = groundY - 100;
        const radius = 62 + progress * 32;
        const start = f === 1 ? -1.5 + progress * 1.9 : Math.PI + 1.5 - progress * 1.9;
        const stageNo = { ground1: 1, ground2: 2, ground3: 3, ground4: 4,
          air1: 2, air2: 4, dashAttack: 3 }[fighter.attackId] || 1;
        g.lineStyle(7 + stageNo * 2.2 - progress * 5, p.accent,
          0.8 * (1 - progress));
        g.beginPath();
        g.arc(cx, cy, radius, start, start + f * 1.15, f !== 1);
        g.strokePath();
        g.lineStyle(3, 0xffffff, 0.85 * (1 - progress));
        g.beginPath();
        g.arc(cx, cy, radius - 8, start, start + f * 1.15, f !== 1);
        g.strokePath();
      }
    }
  }

  #arm(g, p, isSukuna, shoulder, elbow, hand, back, alpha, f) {
    const sleeve = back ? p.outfitShade : p.outfit;
    const skin = back ? p.skinShade : p.skin;
    segment(g, shoulder.x, shoulder.y, elbow.x, elbow.y, 17, 12, sleeve, alpha);
    segment(g, elbow.x, elbow.y, hand.x, hand.y, 11, 8,
      isSukuna ? skin : sleeve, alpha);
    if (isSukuna) {
      const mx = elbow.x + (hand.x - elbow.x) * 0.72;
      const my = elbow.y + (hand.y - elbow.y) * 0.72;
      line(g, [[mx - 4, my - 4], [mx + 4, my + 4]], 3, p.marking, alpha * 0.85);
      line(g, [[mx - 6, my - 1], [mx + 2, my + 7]], 2.4, p.marking, alpha * 0.7);
    } else {
      const mx = elbow.x + (hand.x - elbow.x) * 0.82;
      const my = elbow.y + (hand.y - elbow.y) * 0.82;
      line(g, [[mx - 4, my - 4], [mx + 4, my + 4]], 3, p.accent, alpha * 0.55);
    }
    g.fillStyle(p.skin, alpha);
    g.fillEllipse(hand.x, hand.y, 15, 13);
    g.fillStyle(p.skinShade, alpha * 0.8);
    g.fillEllipse(hand.x - f * 2, hand.y + 3, 11, 7);
    line(g, [[hand.x + f * 2, hand.y - 5], [hand.x + f * 6, hand.y - 2]],
      2.2, p.skinShade, alpha);
    line(g, [[hand.x + f * 3, hand.y - 1], [hand.x + f * 7, hand.y + 2]],
      2.2, p.skinShade, alpha);
  }

  #leg(g, p, hip, knee, foot, back, alpha, f) {
    const pants = back ? p.pantsShade : p.pants;
    segment(g, hip.x, hip.y, knee.x, knee.y, 19, 13, pants, alpha);
    segment(g, knee.x, knee.y, foot.x, foot.y - 6, 12, 9, pants, alpha);
    line(g, [[(hip.x + knee.x) / 2 + 3, (hip.y + knee.y) / 2],
      [knee.x + 2, knee.y - 4]], 2, p.pantsShade, alpha * 0.9);
    poly(g, [
      [foot.x - f * 9, foot.y - 9], [foot.x + f * 8, foot.y - 8],
      [foot.x + f * 17, foot.y - 2], [foot.x + f * 17, foot.y],
      [foot.x - f * 10, foot.y],
    ], p.shoe, alpha);
    line(g, [[foot.x - f * 10, foot.y - 1], [foot.x + f * 17, foot.y - 1]],
      2.4, 0x000000, alpha * 0.55);
  }

  #torso(g, fighter, p, x, hipY, shoulderX, shoulderY, alpha, t) {
    const f = fighter.facing;
    const isSukuna = fighter.characterId === 'sukuna';
    const sway = Math.sin(t * 4.6 + fighter.slot) * 1.6;

    if (isSukuna) {
      poly(g, [
        [shoulderX - f * 15, shoulderY - 4], [shoulderX + f * 16, shoulderY - 4],
        [x + f * 12, hipY + 6], [x - f * 12, hipY + 6],
      ], p.skin, alpha);
      poly(g, [
        [shoulderX + f * 2, shoulderY - 2], [shoulderX + f * 16, shoulderY - 4],
        [x + f * 12, hipY + 6], [x + f * 3, hipY + 6],
      ], p.skinShade, alpha * 0.55);
      line(g, [[shoulderX - f * 9, shoulderY + 13], [shoulderX + f * 11, shoulderY + 13]],
        2.2, p.skinShade, alpha);
      line(g, [[shoulderX + f * 1, shoulderY + 16], [shoulderX + f * 1, hipY - 4]],
        2, p.skinShade, alpha * 0.8);
      line(g, [[shoulderX - f * 7, shoulderY + 27], [shoulderX + f * 9, shoulderY + 27]],
        1.8, p.skinShade, alpha * 0.7);
      line(g, [[shoulderX - f * 12, shoulderY + 6], [shoulderX + f * 13, shoulderY + 24]],
        3.4, p.marking, alpha * 0.9);
      line(g, [[shoulderX + f * 13, shoulderY + 6], [shoulderX - f * 12, shoulderY + 24]],
        3.4, p.marking, alpha * 0.9);
      for (const side of [-1, 1]) {
        const sx = shoulderX + side * 15;
        poly(g, [
          [sx, shoulderY - 7], [sx + side * 9, shoulderY + 2],
          [x + side * 19 + sway * side, hipY + 26],
          [x + side * 8, hipY + 10], [sx - side * 3, shoulderY + 18],
        ], side === f ? p.outfit : p.outfitShade, alpha);
        line(g, [[sx + side * 4, shoulderY + 4],
          [x + side * 15 + sway * side, hipY + 22]],
          2.4, p.outfitDark, alpha * 0.75);
        line(g, [[sx, shoulderY + 14], [x + side * 12, hipY + 16]],
          1.8, p.outfitShade, alpha);
      }
      poly(g, [[x - 16, hipY + 1], [x + 16, hipY + 1],
        [x + 15, hipY + 12], [x - 15, hipY + 12]], p.outfitDark, alpha);
      line(g, [[x - 16, hipY + 6], [x + 16, hipY + 6]], 2.4, p.accent, alpha * 0.9);
    } else {
      poly(g, [
        [shoulderX - 18, shoulderY - 6], [shoulderX + 18, shoulderY - 6],
        [x + 14, hipY + 10], [x - 14, hipY + 10],
      ], p.outfit, alpha);
      poly(g, [
        [shoulderX + f * 3, shoulderY - 6], [shoulderX + f * 18, shoulderY - 6],
        [x + f * 14, hipY + 10], [x + f * 3, hipY + 10],
      ], p.outfitShade, alpha * 0.65);
      poly(g, [
        [shoulderX - 12, shoulderY - 16], [shoulderX + 13, shoulderY - 16],
        [shoulderX + 16, shoulderY - 2], [shoulderX - 15, shoulderY - 2],
      ], p.outfitShade, alpha);
      line(g, [[shoulderX - 12, shoulderY - 16], [shoulderX + 13, shoulderY - 16]],
        2.4, p.accent, alpha * 0.5);
      line(g, [[shoulderX + f * 3, shoulderY - 2], [x + f * 3, hipY + 8]],
        2.2, 0x39406b, alpha);
      line(g, [[shoulderX - f * 12, shoulderY + 16], [x - f * 6, hipY - 2]],
        1.8, p.outfitShade, alpha);
      line(g, [[shoulderX + f * 13, shoulderY + 20], [x + f * 8, hipY + 2]],
        1.8, p.outfitShade, alpha);
      poly(g, [[x - 15, hipY + 4], [x + 15, hipY + 4],
        [x + 14, hipY + 13], [x - 14, hipY + 13]], p.outfitDark, alpha);
      g.fillStyle(0x8b93ad, alpha);
      g.fillRect(x + f * 1 - 4, hipY + 6, 8, 5);
    }
  }

  #head(g, fighter, p, headX, headY, alpha, t, flash) {
    const f = fighter.facing;
    const isSukuna = fighter.characterId === 'sukuna';
    const skin = flash ? 0xffffff : p.skin;
    const hurt = fighter.state === 'hitstun' || fighter.state === 'launched';

    poly(g, [[headX - 6, headY + 12], [headX + 7, headY + 12],
      [headX + 8, headY + 24], [headX - 7, headY + 24]],
      flash ? skin : p.skinShade, alpha);
    if (isSukuna) {
      line(g, [[headX - 6, headY + 19], [headX + 7, headY + 19]],
        2.6, p.marking, alpha * 0.85);
    }

    poly(g, [
      [headX - f * 13, headY - 13], [headX + f * 11, headY - 14],
      [headX + f * 15, headY - 2], [headX + f * 12, headY + 8],
      [headX + f * 5, headY + 17], [headX - f * 4, headY + 16],
      [headX - f * 12, headY + 7], [headX - f * 14, headY - 4],
    ], skin, alpha);
    poly(g, [
      [headX - f * 13, headY - 6], [headX - f * 5, headY - 8],
      [headX - f * 4, headY + 16], [headX - f * 12, headY + 7],
    ], flash ? skin : p.skinShade, alpha * 0.5);
    g.fillStyle(flash ? skin : p.skinShade, alpha);
    g.fillEllipse(headX - f * 11, headY + 1, 7, 10);

    line(g, [[headX + f * 12, headY + 2], [headX + f * 14, headY + 6],
      [headX + f * 11, headY + 7]], 1.8, p.skinShade, alpha);
    if (isSukuna) {
      line(g, [[headX + f * 1, headY + 11], [headX + f * 11, headY + 10]],
        2.4, 0x6e2436, alpha);
      line(g, [[headX + f * 4, headY + 11], [headX + f * 4, headY + 13]],
        1.4, 0xffffff, alpha * 0.9);
      line(g, [[headX + f * 8, headY + 10.5], [headX + f * 8, headY + 12.5]],
        1.4, 0xffffff, alpha * 0.9);
    } else if (hurt) {
      g.fillStyle(0x6e3446, alpha);
      g.fillEllipse(headX + f * 7, headY + 12, 8, 6);
    } else {
      line(g, [[headX + f * 2, headY + 12], [headX + f * 10, headY + 11]],
        2.2, 0x8a4a56, alpha);
    }

    const eyeY = headY - 1;
    if (hurt) {
      line(g, [[headX + f * 3, eyeY - 3], [headX + f * 10, eyeY + 2]],
        2.6, p.marking, alpha);
      line(g, [[headX + f * 3, eyeY + 2], [headX + f * 10, eyeY - 3]],
        2.6, p.marking, alpha);
    } else {
      g.fillStyle(0xffffff, alpha);
      g.fillEllipse(headX + f * 7, eyeY, 10, 7);
      g.fillStyle(p.eye, alpha);
      g.fillCircle(headX + f * 8, eyeY, 3.4);
      g.fillStyle(0x10131f, alpha);
      g.fillCircle(headX + f * 8.4, eyeY, 1.7);
      g.fillStyle(0xffffff, alpha);
      g.fillCircle(headX + f * 9.4, eyeY - 1.4, 1.1);
      if (!isSukuna) {
        g.fillStyle(0x7fd0ff, alpha * (0.35 + 0.2 * Math.sin(t * 6)));
        g.fillCircle(headX + f * 8, eyeY, 5.6);
      }
      line(g, [[headX + f * 2, eyeY - 3.4], [headX + f * 12, eyeY - 3]],
        2.6, p.marking, alpha);
      g.fillStyle(p.eye, alpha * 0.85);
      g.fillCircle(headX - f * 3, eyeY, 2.2);
      line(g, [[headX - f * 6, eyeY - 3.2], [headX - f * 0.5, eyeY - 3.4]],
        2.2, p.marking, alpha * 0.8);
    }
    if (isSukuna) {
      line(g, [[headX + f * 1, eyeY - 8], [headX + f * 12, eyeY - 6]],
        3.2, 0x8a4a5e, alpha);
    } else {
      line(g, [[headX + f * 1, eyeY - 8], [headX + f * 12, eyeY - 7]],
        2.8, 0xdfe6f5, alpha);
    }

    if (isSukuna) this.#sukunaMarkings(g, p, headX, headY, alpha, f);
    this.#hair(g, fighter, p, headX, headY, alpha, t);
  }

  #sukunaMarkings(g, p, headX, headY, alpha, f) {
    const m = p.marking;
    line(g, [[headX - f * 9, headY - 11], [headX + f * 10, headY - 12]],
      2.8, m, alpha * 0.9);
    line(g, [[headX - f * 8, headY - 7.5], [headX + f * 10, headY - 8.5]],
      2.2, m, alpha * 0.8);
    line(g, [[headX + f * 13, headY - 4], [headX + f * 10, headY + 9]],
      2.6, m, alpha * 0.9);
    line(g, [[headX - f * 11, headY - 2], [headX - f * 8, headY + 10]],
      2.4, m, alpha * 0.85);
    line(g, [[headX - f * 4, headY + 15], [headX + f * 5, headY + 16]],
      2.2, m, alpha * 0.8);
    line(g, [[headX + f * 3, headY + 5.5], [headX + f * 11, headY + 5]],
      2.4, m, alpha * 0.95);
    g.fillStyle(p.eye, alpha);
    g.fillCircle(headX + f * 7.5, headY + 5.2, 1.6);
  }

  #hair(g, fighter, p, headX, headY, alpha, t) {
    const f = fighter.facing;
    const isSukuna = fighter.characterId === 'sukuna';
    // Dynamic sway: hair lags behind movement / dash / hit recoil.
    const speed = Math.min(1, Math.abs(fighter.vx || 0) / 9);
    const sway = Math.sin(t * 5 + fighter.slot) * 1.5
      - f * speed * 5
      + (fighter.state === 'hitstun' || fighter.state === 'launched' ? -f * 4 : 0)
      + (fighter.state === 'dash' ? -f * 6 : 0);
    const lift = fighter.grounded === false ? -3 : 0;
    // Individual strand spikes: [baseX, baseY, tipX, tipY, width]
    const strands = isSukuna ? [
      // back layer (darker)
      [-14, -6, -19, -20, 7], [-9, -11, -12, -29, 7], [-3, -13, -3, -33, 7],
      [4, -13, 7, -31, 7], [10, -11, 16, -26, 7], [14, -7, 20, -16, 6],
      // front layer
      [-12, -8, -15, -18, 6], [-6, -12, -7, -27, 6], [1, -13, 3, -30, 6],
      [8, -12, 13, -25, 6], [13, -8, 18, -14, 5],
    ] : [
      // Gojo: taller, sharper white spikes, clear front/side/back layers
      [-15, -5, -21, -19, 7], [-10, -11, -15, -33, 7], [-4, -13, -6, -39, 7],
      [3, -14, 4, -40, 7], [9, -12, 14, -34, 7], [14, -8, 21, -22, 6],
      [-13, -8, -17, -17, 6], [-7, -12, -10, -30, 6], [0, -13, 1, -36, 6],
      [7, -12, 11, -29, 6], [13, -7, 18, -15, 5],
    ];
    const drawStrand = ([bx, by, tx, ty, w], color, a) => {
      const tipX = headX + tx * f + sway * (Math.abs(ty) / 30);
      const tipY = headY + ty + lift;
      const baseX = headX + bx * f;
      const baseY = headY + by;
      poly(g, [
        [baseX - w / 2, baseY + 4],
        [tipX, tipY],
        [baseX + w / 2, baseY + 4],
        [baseX, baseY - 3],
      ], color, a);
    };
    // Back strands in shade, front strands in base + highlight edge.
    strands.slice(0, 6).forEach((s) => drawStrand(s, p.hairShade, alpha));
    strands.slice(6).forEach((s) => {
      drawStrand(s, p.hair, alpha);
      const [bx, by, tx, ty] = s;
      line(g, [
        [headX + bx * f, headY + by],
        [headX + tx * f + sway * (Math.abs(ty) / 30), headY + ty + lift],
      ], 1.8, p.hairLight, alpha * 0.95);
    });
    // Side locks framing the face (never fused into it).
    poly(g, [[headX - f * 14, headY - 9], [headX - f * 9, headY - 10],
      [headX - f * 10 + sway * 0.5, headY + 8]], p.hair, alpha);
    poly(g, [[headX + f * 12, headY - 11], [headX + f * 16, headY - 5],
      [headX + f * 11 + sway * 0.5, headY - 2]], p.hair, alpha);
    // Fringe points over the forehead.
    for (const dx of [-8, -2, 5]) {
      poly(g, [[headX + dx * f - 4, headY - 12], [headX + dx * f + 4, headY - 12],
        [headX + (dx + 1) * f + sway * 0.4, headY - 4]], p.hair, alpha);
    }
  }

  #lying(g, fighter, p, x, alpha, t) {
    const f = fighter.facing;
    const groundY = fighter.y;
    const dir = fighter.state === 'ko' ? -f : f;
    const isSukuna = fighter.characterId === 'sukuna';
    segment(g, x - dir * 6, groundY - 14, x - dir * 62, groundY - 8,
      16, 11, p.pants, alpha);
    segment(g, x - dir * 2, groundY - 20, x - dir * 54, groundY - 22,
      15, 10, p.pantsShade, alpha);
    poly(g, [[x - dir * 62, groundY - 14], [x - dir * 80, groundY - 10],
      [x - dir * 80, groundY - 3], [x - dir * 60, groundY - 3]], p.shoe, alpha);
    poly(g, [
      [x - dir * 26, groundY - 26], [x + dir * 34, groundY - 30],
      [x + dir * 40, groundY - 8], [x - dir * 22, groundY - 4],
    ], p.outfit, alpha);
    poly(g, [
      [x + dir * 6, groundY - 29], [x + dir * 34, groundY - 30],
      [x + dir * 40, groundY - 8], [x + dir * 8, groundY - 6],
    ], isSukuna ? p.skin : p.outfitShade, alpha * 0.8);
    segment(g, x + dir * 26, groundY - 22, x + dir * 58, groundY - 8,
      13, 9, isSukuna ? p.skin : p.outfit, alpha);
    g.fillStyle(p.skin, alpha);
    g.fillCircle(x + dir * 62, groundY - 7, 7);
    const headX = x + dir * 52;
    const headY = groundY - 24;
    g.fillStyle(p.skin, alpha);
    g.fillEllipse(headX, headY, 30, 26);
    if (isSukuna) this.#sukunaMarkings(g, p, headX, headY, alpha, dir);
    line(g, [[headX + dir * 2, headY - 1], [headX + dir * 11, headY - 1]],
      2.6, p.marking, alpha);
    this.#hair(g, { ...fighter, facing: dir }, p, headX, headY - 2, alpha, t);
    if (fighter.state === 'ko') {
      const wisp = 0.35 + 0.2 * Math.sin(t * 3);
      g.fillStyle(0xffffff, wisp * alpha);
      g.fillEllipse(headX, headY - 44 - Math.sin(t * 2) * 4, 16, 22);
    }
  }

  #pose(fighter, t) {
    const skillPose = poseForSkill(fighter);
    if (skillPose) return skillPose;
    const { state, stateTick } = fighter;
    const idle = {
      frontHand: [27, 14], backHand: [-17, 21],
      frontFoot: [25, 0], backFoot: [-27, 0],
    };
    switch (state) {
      case 'run': {
        const swing = Math.sin(t * 13) * 32;
        return {
          frontHand: [18 + swing * 0.5, 16], backHand: [-14 - swing * 0.5, 19],
          frontFoot: [swing, -Math.max(0, Math.cos(t * 13)) * 15],
          backFoot: [-swing, -Math.max(0, -Math.cos(t * 13)) * 15],
        };
      }
      case 'jump':
        return {
          frontHand: [25, -8], backHand: [-23, 7],
          frontFoot: [23, -27], backFoot: [-17, -42],
        };
      case 'dash':
        return {
          frontHand: [-31, 25], backHand: [-45, 11],
          frontFoot: [31, -4], backFoot: [-39, -11],
        };
      case 'guard':
      case 'blockstun':
        return {
          frontHand: [25, 0], backHand: [19, 19],
          frontFoot: [21, 0], backFoot: [-25, 0],
        };
      case 'hitstun':
      case 'launched':
        return {
          frontHand: [-7, -36], backHand: [-35, -13],
          frontFoot: [17, -9], backFoot: [-23, -19],
        };
      case 'attack': {
        const attack = ATTACKS[fighter.attackId];
        if (!attack) return idle;
        const windup = Math.min(1, stateTick / Math.max(1, attack.startup));
        const strike = stateTick >= attack.startup
          ? Math.min(1, (stateTick - attack.startup + 1) / 3)
          : 0;
        const recover = stateTick > attack.startup + attack.active
          ? Math.min(1, (stateTick - attack.startup - attack.active) / attack.recovery)
          : 0;
        const extend = strike * (1 - recover * 0.75);
        const pull = (1 - strike) * windup;
        const id = fighter.attackId;
        const overhead = id === 'ground4' || id === 'air2';
        const handY = overhead ? -54 + extend * 76 : 6 - extend * 6;
        if (id === 'ground2') { // reverse punch: back hand strikes
          return {
            frontHand: [27 - extend * 30, 18],
            backHand: [-17 - pull * 22 + extend * 86, 2 - pull * 8],
            frontFoot: [25 + extend * 10, 0],
            backFoot: [-27 - extend * 12, 0],
          };
        }
        if (id === 'ground3') { // fast kick: front foot high
          return {
            frontHand: [10 - extend * 22, 24],
            backHand: [-24, 10],
            frontFoot: [25 + extend * 62, -extend * 74],
            backFoot: [-27, 0],
          };
        }
        return {
          frontHand: [27 - pull * 35 + extend * 64, handY - pull * 11],
          backHand: [-17 - extend * 19, 21],
          frontFoot: [25 + extend * 17, fighter.grounded ? 0 : -15],
          backFoot: [-27 - extend * 9, fighter.grounded ? 0 : -31],
        };
      }
      case 'victory': {
        const sway = Math.sin(t * 2.2) * 3;
        return fighter.characterId === 'gojo'
          ? { // Gojo: raised seal hand, relaxed stance
            frontHand: [30, -58 + sway], backHand: [-20, 26],
            frontFoot: [24, 0], backFoot: [-26, 0],
          }
          : { // Sukuna: arms spread, oppressive
            frontHand: [52, -16 + sway], backHand: [-52, -10 - sway],
            frontFoot: [30, 0], backFoot: [-32, 0],
          };
      }
      default:
        return idle;
    }
  }
}
