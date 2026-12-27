import { ATTACKS, attackFor } from '/shared/combat.mjs';
import { poseForSkill, drawExtraArms } from './SkillAnimation.js';
import { amberForm, amberParts } from './AmberForm.js';
import { normalPose, normalLean, drawNormalFx } from './NormalMoves.js';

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
  yuji: { hair: 0xf2a65a, hairShade: 0xc97a34, hairLight: 0xffc98a, skin: 0xf2c9a4, skinShade: 0xd9a276, outfit: 0x27304f, outfitShade: 0x161d33, outfitDark: 0x10162a, pants: 0x1d2438, pantsShade: 0x11172a, accent: 0xff7a59, aura: 0xff6a3c, eye: 0x6b3a1e, marking: 0x27304f, shoe: 0xc23b2e },
  yuta: { hair: 0x1e2a33, hairShade: 0x10181f, hairLight: 0x3a4a56, skin: 0xf6d8b8, skinShade: 0xdfb48c, outfit: 0xf2f4f6, outfitShade: 0xc9d2dc, outfitDark: 0x9fb0c0, pants: 0x23262e, pantsShade: 0x14161c, accent: 0x9fe0ff, aura: 0x7fd4ff, eye: 0x2a3a44, marking: 0x9fe0ff, shoe: 0xe8eaec },
  kashimo: { hair: 0x8fe6c8, hairShade: 0x4fae94, hairLight: 0xd8fff0, skin: 0xf2c9a4, skinShade: 0xd9a276, outfit: 0xf2f0ea, outfitShade: 0xcac4d8, outfitDark: 0x9a94b0, pants: 0xeceaf2, pantsShade: 0xbdb6cc, accent: 0xffe14d, aura: 0xffd21f, eye: 0x2e7a6b, marking: 0x4a4458, shoe: 0x8a939e },
  mahito: { hair: 0x91a9bd, hairShade: 0x5d768d, hairLight: 0xc7d8e2, skin: 0xf2e0cc, skinShade: 0xd8bda6, outfit: 0x1d2233, outfitShade: 0x2c3550, outfitDark: 0x0e111c, pants: 0x141722, pantsShade: 0x0c0f18, accent: 0x8fd8d2, aura: 0x6fc7c0, eye: 0x718ca3, marking: 0x6a5548, shoe: 0xe8e8e4 },
  jogo: { hair: 0x54382a, hairShade: 0x342116, hairLight: 0x7a563e, skin: 0xecc79c, skinShade: 0xc99a68, outfit: 0xe6dcc4, outfitShade: 0xc9b995, outfitDark: 0x7a4a26, pants: 0x5e4632, pantsShade: 0x3e2c1e, accent: 0xff8a3c, aura: 0xff6a1f, eye: 0xff7a1f, marking: 0x3a2418, shoe: 0x2a1c14 },
  // Toji: black tight tee, grey-white baggy martial pants, navy belt.
  toji: { hair: 0x14161f, hairShade: 0x05060a, hairLight: 0x3d4458, skin: 0xf0c69c, skinShade: 0xd19a68, outfit: 0x171a20, outfitShade: 0x0c0e12, outfitDark: 0x05070a, pants: 0xdfe1e6, pantsShade: 0xb4b8c2, accent: 0x8fb8d8, aura: 0x5a8ab0, eye: 0x2a2e38, marking: 0x14161c, shoe: 0x14161c },
  nanami: { hair: 0xe8c85e, hairShade: 0xb8942e, hairLight: 0xffe89a, skin: 0xf4cf9e, skinShade: 0xd9a276, outfit: 0xd8c49a, outfitShade: 0xb89b6e, outfitDark: 0x8a744e, pants: 0xcbb489, pantsShade: 0xa8915e, accent: 0x2fd4c4, aura: 0x2fd4c4, eye: 0x1c2733, marking: 0x5e6e1e, shoe: 0x6e4a2a },
  maki: { hair: 0x1e4d33, hairShade: 0x0e2a1c, hairLight: 0x3fae6a, skin: 0xf6d3ac, skinShade: 0xd9a276, outfit: 0x14161c, outfitShade: 0x0a0c10, outfitDark: 0x05070a, pants: 0x16181f, pantsShade: 0x0c0e12, accent: 0x3fae6a, aura: 0x3fae6a, eye: 0x1e5e3a, marking: 0x123d26, shoe: 0x14161c },
  megumi: { hair: 0x14161f, hairShade: 0x05060a, hairLight: 0x3a4668, skin: 0xf6d8b8, skinShade: 0xd9a276, outfit: 0x232c4e, outfitShade: 0x161d38, outfitDark: 0x0e1428, pants: 0x1c2447, pantsShade: 0x12172e, accent: 0x5a7aff, aura: 0x2a3a8a, eye: 0x1c2a4a, marking: 0x14161f, shoe: 0x6e4a2a },
  nobara: { hair: 0xc45e2a, hairShade: 0x8a3a14, hairLight: 0xff9a5e, skin: 0xffe0c2, skinShade: 0xe0aa7e, outfit: 0x2a3460, outfitShade: 0x1c2447, outfitDark: 0x141a30, pants: 0x1a1a22, pantsShade: 0x101014, accent: 0xff8a4a, aura: 0xff8a4a, eye: 0x7a3a1e, marking: 0x5e2a14, shoe: 0x6e4a2a },
  yuki: { hair: 0xf2d06e, hairShade: 0xc9a83a, hairLight: 0xffe89a, skin: 0xffe3c4, skinShade: 0xe0aa7e, outfit: 0x14161c, outfitShade: 0x0a0c10, outfitDark: 0x05070a, pants: 0x2a4a7a, pantsShade: 0x1c3458, accent: 0xffd94d, aura: 0xffd94d, eye: 0x5e4a1e, marking: 0x8a6a1e, shoe: 0x14161c },
  // Higuruma: black suit, white shirt, black tie, gold court accent.
  higuruma: { hair: 0x14161f, hairShade: 0x05060a, hairLight: 0x3d4458, skin: 0xf0d0aa, skinShade: 0xdcb088, outfit: 0x171a20, outfitShade: 0x0c0e12, outfitDark: 0x05070a, pants: 0x1a1d24, pantsShade: 0x0e1014, accent: 0xe8c85e, aura: 0xe8c85e, eye: 0x2a2e38, marking: 0x8a7a8e, shoe: 0x14161c },
  kenjaku: { hair: 0x232838, hairShade: 0x10131f, hairLight: 0x4a5478, skin: 0xf0cda6, skinShade: 0xd4a87c, outfit: 0x232a4a, outfitShade: 0x161c36, outfitDark: 0x0e1226, pants: 0x1c2242, pantsShade: 0x12172e, accent: 0xc792ff, aura: 0xa86ee8, eye: 0x2a2138, marking: 0x6e5a6e, shoe: 0xf0ead8 },
};

/** Distinct body silhouettes — not palette swaps. */
const BODY_PROFILES = {
  gojo:    { leg: 84, torso: 56, shoulder: 10, lean: -4, crouch: 0, arm: 1.0, spread: 1.0 },
  sukuna:  { leg: 76, torso: 54, shoulder: 15, lean: 7, crouch: 4, arm: 1.08, spread: 1.25 },
  yuji:    { leg: 66, torso: 48, shoulder: 13, lean: 6, crouch: 10, arm: 0.95, spread: 1.3 },
  yuta:    { leg: 82, torso: 56, shoulder: 8, lean: -2, crouch: 1, arm: 1.06, spread: 0.92 },
  kashimo: { leg: 78, torso: 50, shoulder: 11, lean: 10, crouch: 7, arm: 1.05, spread: 1.15 },
  mahito:  { leg: 84, torso: 58, shoulder: 10, lean: -5, crouch: 3, arm: 1.14, spread: 0.88 },
  jogo:    { leg: 50, torso: 42, shoulder: 19, lean: 8, crouch: 10, arm: 0.92, spread: 1.22 },
  kenjaku: { leg: 74, torso: 56, shoulder: 15, lean: -1, crouch: 1, arm: 1.0, spread: 1.04 },
  toji:    { leg: 80, torso: 54, shoulder: 17, lean: 8, crouch: 5, arm: 1.1, spread: 1.18 }, // bulkiest frame
  nanami:  { leg: 82, torso: 55, shoulder: 13, lean: 3, crouch: 2, arm: 1.04, spread: 1.0 }, // adult salaryman
  maki:    { leg: 84, torso: 52, shoulder: 12, lean: 10, crouch: 7, arm: 1.08, spread: 1.16 }, // lean muscle
  megumi:  { leg: 80, torso: 53, shoulder: 10, lean: 2, crouch: 3, arm: 1.0, spread: 0.98 },
  nobara:  { leg: 76, torso: 50, shoulder: 10, lean: 6, crouch: 5, arm: 1.0, spread: 1.05 },
  yuki:    { leg: 83, torso: 54, shoulder: 12, lean: 5, crouch: 4, arm: 1.06, spread: 1.1 },
  higuruma:{ leg: 82, torso: 55, shoulder: 12, lean: 2, crouch: 3, arm: 1.03, spread: 0.98 }, // tired lawyer, slight slouch
};

/** Independent head/face shapes (Phase 2: Gojo + Yuji first). */
const HEAD_PROFILES = {
  gojo:   { jaw: 0.82, cheek: 13, chin: 19, eye: 3.8, brow: 0xdfe6f5 },
  yuji:   { jaw: 1.18, cheek: 16, chin: 14, eye: 3.0, brow: 0x8a5a34 },
  sukuna: { jaw: 1.0, cheek: 15, chin: 17, eye: 3.4, brow: 0x8a4a5e },
  yuta:   { jaw: 0.9, cheek: 13.5, chin: 17, eye: 3.2, brow: 0xb9c2d4 },
  jogo:   { jaw: 1.3, cheek: 19, chin: 12, eye: 5.2, brow: 0x8a5a34 }, // broad face, one huge eye
  kashimo: { jaw: 0.94, cheek: 14, chin: 17.5, eye: 3.4, brow: 0x2e7a6b }, // lean face, sharp grin
  mahito: { jaw: 0.86, cheek: 13, chin: 18, eye: 3.3, brow: 0x718ca3 }, // narrow face, stitched grin
  kenjaku: { jaw: 0.88, cheek: 13.5, chin: 18, eye: 2.1, brow: 0x14161f }, // narrow face, smiling slit eyes
  toji: { jaw: 1.12, cheek: 15.5, chin: 16, eye: 3.1, brow: 0x14161c }, // broad jaw, cocky grin + scar
  nanami: { jaw: 1.02, cheek: 14.5, chin: 17, eye: 3.0, brow: 0xb8942e }, // goggles over eyes
  maki: { jaw: 0.96, cheek: 13.5, chin: 16.5, eye: 3.4, brow: 0x123d26 },
  megumi: { jaw: 0.9, cheek: 13, chin: 17, eye: 3.2, brow: 0x14161f },
  nobara: { jaw: 0.88, cheek: 13.5, chin: 16, eye: 3.5, brow: 0x5e2a14 },
  yuki: { jaw: 0.92, cheek: 13.5, chin: 16.5, eye: 3.4, brow: 0x8a6a1e },
  higuruma: { jaw: 0.94, cheek: 13.5, chin: 17.5, eye: 3.0, brow: 0x2a2e38 }, // tired face, dark circles in signatureHead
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
    // Mythical Beast form leaves electric afterimages on the move and
    // through attacks — the whole beast silhouette, not a blur blob.
    if (fighter.characterId === 'kashimo'
      && amberForm(fighter).amount > 0.5
      && (state === 'run' || state === 'attack' || state === 'jump')) {
      for (let i = 1; i <= 2; i += 1) {
        this.#body(g, fighter, palette,
          fighter.x - f * i * 30, 0.06 / i, t - i * 0.045);
      }
    }
    // 术师狩猎: steel-blue afterimages trail the hunt.
    if (fighter.characterId === 'toji'
      && (fighter.buffs?.statuses || []).some((s) => s.statusId === 'toji-hunt')
      && (state === 'run' || state === 'attack' || state === 'jump' || state === 'dash')) {
      for (let i = 1; i <= 2; i += 1) {
        this.#body(g, fighter, palette,
          fighter.x - f * i * 24, 0.14 / i, t - i * 0.04);
      }
    }
    if (fighter.energy >= 100 || state === 'attack') {
      const pulse = 0.16 + 0.08 * Math.sin(t * 14);
      g.fillStyle(palette.aura, state === 'attack' ? pulse : pulse * 0.8);
      g.fillEllipse(fighter.x, fighter.y - 76, 104, 176);
    }
    // 替身现身无敌光效: pulsing cyan aura + ring while the 48f
    // substitution invulnerability lasts (snapshot-driven, both
    // clients + spectators see the same window).
    if (fighter.substitutionInvulnTicks > 0) {
      const fade = Math.min(1, fighter.substitutionInvulnTicks / 14);
      const pulse = 0.5 + 0.5 * Math.sin(t * 16);
      g.fillStyle(0x9fe8ff, (0.10 + 0.08 * pulse) * fade);
      g.fillEllipse(fighter.x, fighter.y - 82, 128, 196);
      g.lineStyle(3, 0xbfe9ff, (0.55 + 0.35 * pulse) * fade);
      g.strokeEllipse(fighter.x, fighter.y - 82, 118 + pulse * 10, 188 + pulse * 8);
      g.lineStyle(2.5, 0xffffff, 0.7 * fade);
      g.strokeEllipse(fighter.x, fighter.y - 4, 92, 20);
    }
    // Super armor aura (Yuji H 黑闪连击 1s / Yuta H charge): black-red
    // flame shell for Yuji, purple for Yuta — readable at a glance
    // that hits will not interrupt. Snapshot-driven (buffs.superArmor).
    if (fighter.buffs?.superArmor && state !== 'ko' && state !== 'down') {
      const yuji = fighter.characterId === 'yuji';
      const pulse = 0.5 + 0.5 * Math.sin(t * 18);
      const shell = yuji ? 0x1a050c : 0x2a0a3a;
      const flame = yuji ? 0xff2038 : 0xc792ff;
      g.fillStyle(shell, 0.34 + 0.12 * pulse);
      g.fillEllipse(fighter.x, fighter.y - 82, 132 + pulse * 12, 202 + pulse * 10);
      g.lineStyle(3.5, flame, 0.75 + 0.25 * pulse);
      g.strokeEllipse(fighter.x, fighter.y - 82, 124 + pulse * 12, 194 + pulse * 10);
      g.lineStyle(2, 0xffffff, 0.45 + 0.3 * pulse);
      g.strokeEllipse(fighter.x, fighter.y - 4, 104 + pulse * 14, 24);
      // Rising flame tongues around the shell.
      for (let i = 0; i < 7; i += 1) {
        const fx = fighter.x + Math.sin(i * 2.4 + t * 3) * 52;
        const fh = 34 + 26 * Math.abs(Math.sin(t * 13 + i * 1.8));
        g.fillStyle(flame, 0.5);
        g.fillTriangle(fx - 8, fighter.y - 6, fx + 8, fighter.y - 6,
          fx + Math.sin(t * 16 + i) * 7, fighter.y - 6 - fh);
      }
    }
    // Turn ghost: facing flips blend through a 130ms afterimage of
    // the previous facing instead of snapping (丝滑转向过渡).
    if (!this._turnGhost) this._turnGhost = {};
    const tgKey = `${fighter.slot}:${fighter.characterId}`;
    const tg = this._turnGhost[tgKey];
    if (tg && tg.facing !== fighter.facing
      && !['down', 'ko', 'launched', 'hitstun'].includes(state)) {
      tg.until = timeMs + 130; tg.from = tg.facing;
    }
    this._turnGhost[tgKey] = { facing: fighter.facing,
      from: tg?.from, until: tg?.until || 0 };
    const ghost = this._turnGhost[tgKey];
    if (ghost.from && ghost.from !== fighter.facing && timeMs < ghost.until) {
      const k = (ghost.until - timeMs) / 130;
      this.#body(g, { ...fighter, facing: ghost.from }, palette,
        fighter.x - fighter.facing * 10 * (1 - k), 0.3 * k, t);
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
    // Kashimo Mythical Beast form amount (0 normal .. 1 full beast),
    // read by the limb/torso/head painters below for this draw only.
    this._amber = fighter.characterId === 'kashimo'
      ? amberForm(fighter).amount : 0;
    this._amberParts = amberParts(this._amber);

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
    if (fighter.characterId === 'yuta' && state === 'dash') { crouch = 15; lean = 19; }
    if (fighter.characterId === 'yuta' && state === 'idle') { bob = Math.sin(t * 3.4 + fighter.slot * 1.7) * 1.6; }
    if (fighter.characterId === 'jogo') {
      // Heavy low centre of gravity: slow breathing bob, stomping run,
      // deep crouch on guard/dash, crater-first skill leans.
      if (state === 'idle') bob = Math.sin(t * 2.6 + fighter.slot * 1.7) * 1.4;
      if (state === 'run') bob = Math.abs(Math.sin(t * 10.5)) * -3.2;
      if (state === 'guard' || state === 'blockstun') { crouch = 19; lean = -3; }
      if (state === 'dash') { crouch = 16; lean = 34; }
      if (state === 'skill') {
        crouch = 10; lean = 12;
        if (fighter.skillId === 'jogo-ember-insects') {
          lean = stateTick < 12 ? -14 : 24; crouch = stateTick < 12 ? 13 : 8;
        } else if (fighter.skillId === 'jogo-magma-fist') {
          lean = stateTick < 11 ? -8 : 22; crouch = stateTick < 11 ? 6 : 15;
        } else if (fighter.skillId === 'jogo-volcano-eruption') {
          lean = stateTick < 15 ? 4 : -10; crouch = stateTick < 15 ? 18 : 4;
        } else if (fighter.skillId === 'jogo-maximum-meteor') {
          lean = stateTick < 32 ? -12 : 26; crouch = stateTick < 32 ? 8 : 16;
        } else if (fighter.skillId === 'jogo-coffin-iron-mountain') {
          lean = 2; crouch = 12;
        }
      }
    }
    if (fighter.characterId === 'kashimo') {
      // Battle-maniac stance: weight always forward, coiled to pounce;
      // Mythical Beast form leans in even harder.
      const beast = (fighter.buffs?.statuses || [])
        .some((s) => s.statusId === 'attack-up');
      if (state === 'idle') { lean = beast ? 13 : 9; crouch = 6; bob = Math.sin(t * 6.2 + fighter.slot * 1.7) * 2.2; }
      if (state === 'run') { lean = 16; bob = Math.abs(Math.sin(t * 15)) * -4.2; }
      if (state === 'guard' || state === 'blockstun') { crouch = 13; lean = 2; }
      if (state === 'dash') { crouch = 14; lean = 36; }
    }
    if (fighter.characterId === 'mahito') {
      // Loose, playful menace: weight slung to one side, head-led
      // idle sway; soul-form stacks make the sway wronger and wider.
      const soul = (fighter.buffs?.statuses || [])
        .find((st) => st.statusId === 'soul-form')?.stackCount || 0;
      if (state === 'idle') {
        lean = -4 + Math.sin(t * 2.1 + fighter.slot) * (2.5 + soul * 0.8);
        crouch = 4;
        bob = Math.sin(t * 2.7 + fighter.slot * 1.7) * 2.4;
      }
      if (state === 'run') { lean = 9; bob = Math.abs(Math.sin(t * 12)) * -4; }
      if (state === 'guard' || state === 'blockstun') { crouch = 12; lean = -2; }
      if (state === 'dash') { crouch = 15; lean = 31; }
      if (state === 'skill') {
        crouch = 8; lean = 8;
        if (fighter.skillId === 'mahito-soul-hand') {
          lean = stateTick < 11 ? -13 : 24; crouch = stateTick < 11 ? 10 : 6;
        } else if (fighter.skillId === 'mahito-transfigured-human') {
          lean = stateTick < 13 ? -9 : 20; crouch = 9;
        } else if (fighter.skillId === 'mahito-soul-multiplicity') {
          lean = stateTick < 15 ? 14 : 30; crouch = stateTick < 15 ? 19 : 7;
        } else if (fighter.skillId === 'mahito-instant-spirit') {
          lean = stateTick < 29 ? -7 : 25; crouch = stateTick < 29 ? 3 : 10;
        } else if (fighter.skillId === 'mahito-self-embodiment') {
          lean = 1; crouch = 7;
        }
      }
    }
    if (fighter.characterId === 'toji') {
      const hunt = (fighter.buffs?.statuses || [])
        .some((s) => s.statusId === 'toji-hunt');
      if (state === 'idle') { lean = hunt ? 13 : 7; crouch = 5; bob = Math.sin(t * (hunt ? 7 : 3.8) + fighter.slot * 1.7) * 2; }
      if (state === 'run') { lean = hunt ? 22 : 17; bob = Math.abs(Math.sin(t * 16.5)) * -4.4; }
      if (state === 'guard' || state === 'blockstun') { crouch = 14; lean = 0; }
      if (state === 'dash') { crouch = 15; lean = 38; }
      if (state === 'skill') {
        crouch = 8; lean = 14;
        if (fighter.skillId === 'toji-inverted-spear') lean = stateTick < 7 ? -6 : 30;
        else if (fighter.skillId === 'toji-soul-split') lean = stateTick < 10 ? -12 : 26;
        else if (fighter.skillId === 'toji-chain') lean = stateTick < 13 ? -14 : 22;
        else if (fighter.skillId === 'toji-tyrant') { lean = stateTick < 16 ? -8 : 34; crouch = 10; }
        else if (fighter.skillId === 'toji-hunt') { lean = -4; crouch = 16; }
        else if (fighter.skillId === 'toji-body') { lean = -6; crouch = 6; }
      }
    }
    if (fighter.characterId === 'kenjaku') {
      // Composed千年术师: upright, unhurried, barely bobbing; he
      // conducts spirits rather than lunging himself. Skill leans
      // stay small — the spirits do the travelling.
      if (state === 'idle') { lean = -1; crouch = 1; bob = Math.sin(t * 2.2 + fighter.slot) * 1.2; }
      if (state === 'run') { lean = 7; bob = Math.abs(Math.sin(t * 11)) * -3; }
      if (state === 'guard' || state === 'blockstun') { crouch = 10; lean = -3; }
      if (state === 'dash') { crouch = 8; lean = 24; }
      if (state === 'skill') {
        crouch = 4; lean = 4;
        if (fighter.skillId === 'kenjaku-gravity-wave') {
          lean = stateTick < 12 ? -4 : 10; crouch = 3;
        } else if (fighter.skillId === 'kenjaku-cursed-spirit') {
          lean = stateTick < 12 ? -2 : 12; crouch = 5;
        } else if (fighter.skillId === 'kenjaku-uzumaki') {
          lean = stateTick < 16 ? 2 : -6; crouch = stateTick < 16 ? 9 : 3;
        } else if (fighter.skillId === 'kenjaku-gravity-collapse') {
          lean = stateTick < 30 ? -6 : 16; crouch = stateTick < 30 ? 6 : 9;
        } else if (fighter.skillId === 'kenjaku-womb-profusion') {
          lean = 0; crouch = 6;
        }
      }
    }
    if (['nanami', 'maki', 'megumi', 'nobara', 'yuki', 'higuruma'].includes(fighter.characterId)) {
      const form = (fighter.buffs?.statuses || []).some((s) =>
        ['nanami-overtime', 'maki-asura', 'nobara-array', 'yuki-limit'].includes(s.statusId));
      const baseLean = { nanami: 3, maki: 10, megumi: 2, nobara: 6, yuki: 5, higuruma: 2 }[fighter.characterId];
      if (state === 'idle') { lean = baseLean + (form ? 7 : 0); crouch = form ? 8 : 4; bob = Math.sin(t * (form ? 6.4 : 3.2) + fighter.slot) * 2; }
      if (state === 'run') { lean = baseLean + 11 + (form ? 6 : 0); bob = Math.abs(Math.sin(t * 15)) * -4; }
      if (state === 'guard' || state === 'blockstun') { crouch = 12; lean = 0; }
      if (state === 'dash') { crouch = 14; lean = 34; }
    }
    if (state === 'hitstun') {
      const recoil = Math.max(0, 1 - stateTick / 14);
      lean = -16 - recoil * 16; crouch = 7 + recoil * 5; bob = 0;
    }
    if (state === 'attack' && fighter.attackId) {
      const atk = attackFor(fighter.characterId, fighter.attackId,
        (fighter.buffs?.statuses || []).some((s) => ['toji-hunt', 'nanami-overtime', 'maki-asura', 'nobara-array'].includes(s.statusId)));
      const nl = atk ? normalLean(fighter, atk) : null;
      if (nl) { lean = nl.lean; crouch = nl.crouch; bob = 0; }
      else if (atk) {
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
    if (fighter.characterId === 'kashimo' && state === 'skill') {
      crouch = 7; lean = 12;
      if (fighter.skillId === 'kashimo-lightning-strike') {
        lean = stateTick < 28 ? -10 : 26; crouch = stateTick < 28 ? 4 : 12;
      } else if (fighter.skillId === 'kashimo-mythical-beast') {
        lean = stateTick < 24 ? 16 : -8; crouch = stateTick < 24 ? 18 : 3;
      } else if (fighter.skillId === 'kashimo-thunder-dash') {
        lean = stateTick < 13 ? -14 : 30; crouch = 10;
      }
    }
    if (fighter.characterId === 'yuji' && state === 'skill') {
      if (fighter.skillId === 'yuji-blood-edge') {
        // Twist away while the blood gathers, whip through on the fling.
        const fling = Math.max(0, Math.min(1, (stateTick - 23.4) / 3.6));
        lean = -13 + fling * 37; crouch = 9 - fling * 5;
      } else if (fighter.skillId === 'yuji-cursed-fist') {
        lean = stateTick < 14 ? 3 : 12; crouch = stateTick < 14 ? 13 : 6;
      } else if (fighter.skillId === 'yuji-soul-domain') {
        lean = 0; crouch = 7;
      }
    }
    if (fighter.characterId === 'yuji' && state === 'attack'
      && fighter.attackId === 'ground3') {
      // Spinning elbow: coil away, then drive the whole torso through.
      const atk3 = ATTACKS.ground3;
      if (stateTick < atk3.startup) { lean = -18 * (stateTick / atk3.startup); crouch = 9; }
      else if (stateTick < atk3.startup + atk3.active) { lean = 28; crouch = 8; }
    }
    if (state === 'victory') {
      // Gojo: relaxed lean-back + head tilt; Sukuna: forward pressure.
      lean = fighter.characterId === 'gojo' ? -8
        : fighter.characterId === 'yuta' ? -3
          : fighter.characterId === 'jogo' ? -6
            : fighter.characterId === 'kashimo' ? -10
              : fighter.characterId === 'mahito' ? -7
              : fighter.characterId === 'kenjaku' ? -4
              : fighter.characterId === 'toji' ? -7 : 6;
      crouch = fighter.characterId === 'gojo' ? 2
        : fighter.characterId === 'yuta' ? 4
          : fighter.characterId === 'jogo' ? 5
            : fighter.characterId === 'kashimo' ? 3
              : fighter.characterId === 'mahito' ? 4
              : fighter.characterId === 'kenjaku' ? 2
              : fighter.characterId === 'toji' ? 0 : 7;
      bob = Math.sin(t * 2.2) * 2;
    }
    if (state === 'launched') { lean = -34; bob = 0; }
    if (state === 'jump') bob = 0;

    const prof = BODY_PROFILES[fighter.characterId] || BODY_PROFILES.gojo;
    const hipY = groundY - prof.leg + crouch + prof.crouch + bob;
    const shoulderX = x + f * (lean + prof.lean);
    const shoulderY = hipY - prof.torso;
    const headX = shoulderX + f * (state === 'hitstun' || state === 'launched' ? -7 : 5);
    const headY = shoulderY - 27 - (this._amber || 0) * 5; // beast: head rides clear of mane/collar

    const pose = this.#pose(fighter, t);
    const frontHand = { x: shoulderX + f * pose.frontHand[0] * prof.arm, y: shoulderY + pose.frontHand[1] * prof.arm };
    const backHand = { x: shoulderX + f * pose.backHand[0] * prof.arm, y: shoulderY + pose.backHand[1] * prof.arm };
    const frontFoot = { x: x + f * pose.frontFoot[0] * prof.spread, y: groundY + pose.frontFoot[1] };
    const backFoot = { x: x + f * pose.backFoot[0] * prof.spread, y: groundY + pose.backFoot[1] };
    // Poses may pin the elbows explicitly (Yuji's spinning elbow drives
    // the elbow tip itself); otherwise elbows sit at the arm midpoint.
    const frontElbow = pose.frontElbow
      ? { x: shoulderX + f * pose.frontElbow[0] * prof.arm, y: shoulderY + pose.frontElbow[1] * prof.arm }
      : { x: (shoulderX + frontHand.x) / 2 + f * 7, y: (shoulderY + frontHand.y) / 2 + 15 };
    const backElbow = pose.backElbow
      ? { x: shoulderX + f * pose.backElbow[0] * prof.arm, y: shoulderY + pose.backElbow[1] * prof.arm }
      : { x: (shoulderX + backHand.x) / 2 - f * 7, y: (shoulderY + backHand.y) / 2 + 15 };
    const frontKnee = { x: (x + frontFoot.x) / 2 + f * 14, y: (hipY + frontFoot.y) / 2 + 2 };
    const backKnee = { x: (x + backFoot.x) / 2 + f * 5, y: (hipY + backFoot.y) / 2 + 2 };
    const shoulderBack = { x: shoulderX - f * prof.shoulder, y: shoulderY + 3 };
    const shoulderFront = { x: shoulderX + f * prof.shoulder, y: shoulderY + 1 };

    if (this._amber > 0.02) {
      this.#amberBack(g, fighter, p, x, groundY, hipY,
        shoulderX, shoulderY, headX, headY, alpha, t);
    }
    this.#arm(g, p, isSukuna, shoulderBack, backElbow, backHand, true, alpha, f, fighter.characterId);
    this.#leg(g, p, { x: x - f * 6, y: hipY + 4 }, backKnee, backFoot, true, alpha, f, fighter.characterId);
    this.#torso(g, fighter, p, x, hipY, shoulderX, shoulderY, alpha, t);
    drawExtraArms(g, fighter, shoulderX, shoulderY, alpha);
    this.#leg(g, p, { x: x + f * 6, y: hipY + 4 }, frontKnee, frontFoot, false, alpha, f, fighter.characterId);
    this.#arm(g, p, isSukuna, shoulderFront, frontElbow, frontHand, false, alpha, f, fighter.characterId);

    const flash = state === 'hitstun' && stateTick < 5;
    this.#signature(g, fighter, p, x, groundY, shoulderX, shoulderY, headX, headY, alpha, t);
    if (fighter.characterId === 'kashimo' && this._amber > 0.05) {
      // Dark separation halo: the head+horns read against mane,
      // wings and bright domain backgrounds at any camera zoom.
      g.fillStyle(0x140f08, alpha * 0.42 * this._amber);
      g.fillEllipse(headX, headY - 12, 62, 78);
      g.lineStyle(2.4, 0xffe14d, alpha * 0.5 * this._amber);
      g.strokeEllipse(headX, headY - 12, 62, 78);
    }
    this.#head(g, fighter, p, headX, headY, alpha, t, flash);
    this.#signatureHead(g, fighter, p, headX, headY, alpha, t);

    if (state === 'attack' && fighter.attackId) {
      const attack = attackFor(fighter.characterId, fighter.attackId,
        (fighter.buffs?.statuses || []).some((s) => ['toji-hunt', 'nanami-overtime', 'maki-asura', 'nobara-array'].includes(s.statusId)));
      if (stateTick >= attack.startup && stateTick < attack.startup + attack.active + 3) {
        const progress = (stateTick - attack.startup) / (attack.active + 3);
        const stageNo = { ground1: 1, ground2: 2, ground3: 3, ground4: 4,
          air1: 2, air2: 4, dashAttack: 3 }[fighter.attackId] || 1;
        if (drawNormalFx(g, fighter, x, groundY, alpha, t, progress, attack)) {
          // v2.30 per-character normal FX (NormalMoves.js)
        } else if (fighter.characterId === 'yuji') {
          // Per-stage impact language: straight fist-wind (J1/J2),
          // horizontal elbow sweep (J3), overhead smash + ground
          // shockwave (J4). Blue-flame palette while enchanted.
          const enchanted = (fighter.buffs?.statuses || [])
            .some((s) => s.statusId === 'cursed-fist');
          const main = enchanted ? 0x33c8ff : 0xff7a59;
          const deep = enchanted ? 0x1e6bff : 0xc2183a;
          const fade = 1 - progress;
          if (fighter.attackId === 'ground3') {
            // Elbow arc: a wide horizontal band swept at elbow height.
            const cx = x + f * 44;
            const cy = groundY - 108;
            for (const [radius, width, color, a] of [
              [50, 13, deep, 0.4], [44, 8, main, 0.75], [38, 3.2, 0xffffff, 0.95],
            ]) {
              g.lineStyle(width, color, alpha * a * fade);
              g.beginPath();
              const a0 = -0.95 + progress * 0.85;
              const a1 = 0.55 + progress * 0.85;
              if (f > 0) g.arc(cx, cy, radius, a0, a1, false);
              else g.arc(cx, cy, radius, Math.PI - a0, Math.PI - a1, true);
              g.strokePath();
            }
            // Elbow-tip glint at the foremost point of the strike.
            g.fillStyle(0xffffff, alpha * 0.95 * fade);
            g.fillCircle(x + f * 92, groundY - 110, 4.5 * fade + 1);
          } else if (stageNo === 4) {
            // Smash: downward arc + expanding ground shockwave.
            const cx = x + f * 42;
            const cy = groundY - 112;
            for (const [radius, width, color, a] of [
              [62, 13, deep, 0.4], [55, 8, main, 0.8], [48, 3.2, 0xffffff, 0.95],
            ]) {
              g.lineStyle(width, color, alpha * a * fade);
              g.beginPath();
              const a0 = -1.7 + progress * 2.1;
              const a1 = -0.5 + progress * 2.1;
              if (f > 0) g.arc(cx, cy, radius, a0, a1, false);
              else g.arc(cx, cy, radius, Math.PI - a0, Math.PI - a1, true);
              g.strokePath();
            }
            if (fighter.grounded) {
              g.lineStyle(5, main, alpha * 0.75 * fade);
              g.strokeEllipse(x + f * 62, groundY + 5,
                90 + progress * 190, 15 + progress * 22);
              g.lineStyle(2.6, 0xffffff, alpha * 0.8 * fade);
              g.strokeEllipse(x + f * 62, groundY + 5,
                60 + progress * 140, 10 + progress * 15);
            }
          } else {
            // J1/J2: straight fist-wind cone along the punch line.
            const cy = groundY - (stageNo === 1 ? 104 : 100);
            const reach = stageNo === 1 ? 92 : 112;
            for (const [off, width, color, a] of [
              [13, 5, deep, 0.55], [0, 7, main, 0.85], [-13, 5, deep, 0.55],
            ]) {
              g.lineStyle(width, color, alpha * a * fade);
              g.beginPath();
              g.moveTo(x + f * 34, cy + off);
              g.lineTo(x + f * (34 + reach * (0.45 + progress * 0.55)),
                cy + off * (1 - progress * 0.7));
              g.strokePath();
            }
            g.lineStyle(3, 0xffffff, alpha * 0.95 * fade);
            g.beginPath();
            g.arc(x + f * (52 + progress * 44), cy, 17 + stageNo * 4 + progress * 13,
              f > 0 ? -1.25 : Math.PI - 1.25, f > 0 ? 1.25 : Math.PI + 1.25, f < 0);
            g.strokePath();
          }
        } else if (fighter.characterId === 'toji') {
          // Weapon-mixed arcs, reach synced to rangeScale 1.25
          // hitbox fronts (~135/144/160/169px): spear stab streak,
          // soul-blade crescent, staff whirl ring, chain sweep.
          const fade = 1 - progress;
          const cy = groundY - [0, 102, 98, 108, 94][stageNo];
          const reach = [0, 135, 144, 160, 169][stageNo];
          if (stageNo === 1) {
            for (const [off, width, color, al] of [
              [-9, 7, 0x5a8ab0, 0.45], [0, 4.4, 0xd7dde6, 0.9],
              [9, 2.4, 0xffffff, 0.95],
            ]) {
              line(g, [[x + f * 44, cy + off],
                [x + f * (44 + (reach - 44) * (0.4 + progress * 0.6)),
                  cy + off * 0.4]], width, color, alpha * al * fade);
            }
            g.fillStyle(0xffffff, alpha * 0.95 * fade);
            g.fillCircle(x + f * reach, cy, 4.4 * fade + 1);
          } else if (stageNo === 2) {
            for (const [radius, width, color, al] of [
              [118, 12, 0x3f6d94, 0.4], [110, 7, 0x9fd4ff, 0.7],
              [103, 3, 0xffffff, 0.95],
            ]) {
              g.lineStyle(width, color, alpha * al * fade);
              g.beginPath();
              const a0 = -0.72 + progress * 0.9;
              const a1 = 0.28 + progress * 0.9;
              if (f > 0) g.arc(x + f * 34, cy, radius, a0, a1, false);
              else g.arc(x - f * 34, cy, radius, Math.PI - a0, Math.PI - a1, true);
              g.strokePath();
            }
            // Soul crack ticks along the crescent.
            for (let i = 0; i < 4; i += 1) {
              const cx2 = x + f * (86 + i * 22 + progress * 18);
              line(g, [[cx2, cy - 26 + i * 13], [cx2 + f * 9, cy - 14 + i * 13],
                [cx2 + f * 3, cy - 4 + i * 13]], 2.2, 0x9fd4ff,
                alpha * 0.85 * fade);
            }
          } else if (stageNo === 3) {
            for (const [radius, width, color, al] of [
              [126, 11, 0x8a3324, 0.42], [118, 6.4, 0xc65a3a, 0.75],
              [111, 2.8, 0xffd9b0, 0.95],
            ]) {
              g.lineStyle(width, color, alpha * al * fade);
              g.beginPath();
              const a0 = -2.3 + progress * 3.4;
              const a1 = -0.7 + progress * 3.4;
              if (f > 0) g.arc(x + f * 36, cy, radius, a0, a1, false);
              else g.arc(x - f * 36, cy, radius, Math.PI - a0, Math.PI - a1, true);
              g.strokePath();
            }
          } else {
            // Chain sweep: link ellipses riding the arc to full reach.
            for (let i = 0; i < 9; i += 1) {
              const k = i / 8;
              const lx = x + f * (40 + (reach - 40) * k * (0.35 + progress * 0.65));
              const ly = cy - 34 + k * 62 + Math.sin(t * 20 - i) * 5;
              g.lineStyle(3.6, i % 2 ? 0x8a94a6 : 0xd7dde6,
                alpha * (0.95 - k * 0.3) * fade);
              g.strokeEllipse(lx, ly, 17, 10);
            }
            line(g, [[x + f * 40, cy - 30],
              [x + f * reach, cy + 26]], 2.2, 0x5a8ab0, alpha * 0.5 * fade);
          }
        } else if (['nanami', 'maki', 'megumi', 'nobara', 'yuki', 'higuruma'].includes(fighter.characterId)) {
          // Per-character normal arcs synced to hitbox fronts:
          // nanami blunt crescent, maki dual slash, megumi shadow
          // claw, nobara hammer shock, yuki mass fist cone.
          const fade = 1 - progress;
          const cfg = {
            nanami: { main: 0x2fd4c4, deep: 0x0a6e64, reach: [0, 132, 140, 156, 165] },
            maki: { main: 0x3fae6a, deep: 0x14532e, reach: [0, 139, 148, 164, 173] },
            megumi: { main: 0x5a7aff, deep: 0x1c2a6e, reach: [0, 103, 110, 121, 128] },
            nobara: { main: 0xff8a4a, deep: 0xa83a1e, reach: [0, 114, 121, 134, 142] },
            yuki: { main: 0xffd94d, deep: 0xa87a1e, reach: [0, 110, 117, 130, 138] },
            higuruma: { main: 0xe8c85e, deep: 0x8a6a1e, reach: [0, 121, 129, 142, 150] },
          }[fighter.characterId];
          const cy = groundY - [0, 102, 98, 106, 92][stageNo];
          const reach = cfg.reach[stageNo];
          for (const [radius, width, color, al] of [
            [reach - 26, 12, cfg.deep, 0.4], [reach - 33, 7, cfg.main, 0.75],
            [reach - 39, 3, 0xffffff, 0.95],
          ]) {
            g.lineStyle(width, color, alpha * al * fade);
            g.beginPath();
            const a0 = -0.95 + progress * 1.15;
            const a1 = 0.05 + progress * 1.15;
            if (f > 0) g.arc(x + f * 32, cy, radius, a0, a1, false);
            else g.arc(x - f * 32, cy, radius, Math.PI - a0, Math.PI - a1, true);
            g.strokePath();
          }
          if (fighter.characterId === 'maki') {
            g.lineStyle(4, 0xa8ffc8, alpha * 0.8 * fade);
            g.beginPath();
            const b0 = 0.7 - progress * 1.15;
            const b1 = -0.3 - progress * 1.15;
            if (f > 0) g.arc(x + f * 28, cy + 8, reach - 44, b0, b1, true);
            else g.arc(x - f * 28, cy + 8, reach - 44, Math.PI - b0, Math.PI - b1, false);
            g.strokePath();
          }
          g.fillStyle(0xffffff, alpha * 0.95 * fade);
          g.fillCircle(x + f * reach, cy + 8, 4.4 * fade + 1);
        } else if (fighter.characterId === 'kashimo') {
          // Staff language: a crackling electric arc swept along the
          // staff tip's path, direction/height per stage; stage 4
          // slams the staff down and discharges into the ground.
          const fade = 1 - progress;
          const cy = groundY - [0, 96, 104, 92, 78][stageNo];
          const reach = [0, 96, 108, 104, 98][stageNo];
          const sweepY = stageNo === 3 ? -progress * 44
            : stageNo === 4 ? progress * 52 : Math.sin(progress * Math.PI) * 14;
          // Beast form: the staff arc fattens and amber claw streaks
          // rake alongside it (presentation only, same hitbox).
          const beastK = 1 + (this._amber || 0) * 0.85;
          for (const [width, color, a] of [
            [10 * beastK, 0x2e9fd8, 0.4], [6 * beastK, 0xffe14d, 0.8],
            [2.6 * beastK, 0xffffff, 0.95],
          ]) {
            g.lineStyle(width, color, alpha * a * fade);
            g.beginPath();
            const segs = 6;
            for (let i = 0; i <= segs; i += 1) {
              const px = x + f * (30 + reach * progress * (i / segs)
                + reach * 0.35 * (i / segs));
              const py = cy + sweepY * (i / segs)
                + Math.sin(t * 46 + i * 2.6) * 7 * (i / segs);
              if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
            }
            g.strokePath();
          }
          // Branch sparks jumping off the arc.
          for (let i = 0; i < 5; i += 1) {
            const bx = x + f * (44 + progress * reach * 0.8 + Math.sin(i * 3.3) * 22);
            const by = cy + sweepY + Math.cos(i * 2.9) * 30;
            g.lineStyle(2.2, i % 2 ? 0x9fe8ff : 0xffe14d, alpha * 0.9 * fade);
            g.beginPath();
            g.moveTo(bx, by);
            g.lineTo(bx + f * 13, by - 9);
            g.lineTo(bx + f * 7, by + 2);
            g.lineTo(bx + f * 20, by + 6);
            g.strokePath();
          }
          if (this._amber > 0.4) {
            for (let claw = -1; claw <= 1; claw += 1) {
              const off = claw * 19;
              for (const [width, color, a] of [
                [7, 0xd98a1f, 0.5], [3.6, 0xffb03c, 0.85],
                [1.8, 0xffffff, 0.95],
              ]) {
                g.lineStyle(width * this._amber, color,
                  alpha * a * fade * this._amber);
                g.beginPath();
                g.moveTo(x + f * 40, cy + off - 8 + sweepY * 0.3);
                g.lineTo(x + f * (40 + reach * (0.3 + progress * 0.45)),
                  cy + off + sweepY * 0.7);
                g.lineTo(x + f * (40 + reach * (0.45 + progress * 0.65)),
                  cy + off * 0.6 + sweepY + 10);
                g.strokePath();
              }
            }
          }
          if (stageNo === 4 && fighter.grounded) {
            // Ground discharge: ring + radial lightning cracks.
            g.lineStyle(5, 0xffe14d, alpha * 0.8 * fade);
            g.strokeEllipse(x + f * 72, groundY + 5,
              90 + progress * 200, 15 + progress * 22);
            g.lineStyle(2.6, 0x9fe8ff, alpha * 0.85 * fade);
            for (let i = -2; i <= 2; i += 1) {
              g.beginPath();
              g.moveTo(x + f * 72, groundY + 4);
              g.lineTo(x + f * (72 + i * 30) + i * 16, groundY + 7);
              g.lineTo(x + f * (72 + i * 44) + i * 24, groundY + 11);
              g.strokePath();
            }
          }
        } else if (fighter.characterId === 'mahito') {
          // Soul-texture language: wavy membrane rings, stitch crosses
          // and soul bubbles bursting off the morphing limb — never a
          // fist-wind cone, claw streak or staff arc.
          const fade = 1 - progress;
          const cy = groundY - [0, 104, 98, 96, 82][stageNo];
          const reach = [0, 118, 112, 120, 108][stageNo];
          const cx = x + f * (44 + reach * (0.35 + progress * 0.55));
          for (const [radius, width, color, a] of [
            [44, 11, 0x31556b, 0.42], [37, 7, 0x8fd8d2, 0.72],
            [30, 3, 0xeafffb, 0.95],
          ]) {
            g.lineStyle(width, color, alpha * a * fade);
            g.beginPath();
            const segs = 14;
            for (let i = 0; i <= segs; i += 1) {
              const ang = -1.25 + (i / segs) * 2.5;
              const rr = radius * (0.72 + progress * 0.55)
                + Math.sin(t * 24 + i * 1.8) * 5;
              const px = cx + f * Math.cos(ang) * rr * 0.72;
              const py = cy + Math.sin(ang) * rr;
              if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
            }
            g.strokePath();
          }
          // Stitch crosses tearing open along the impact seam.
          for (let i = -2; i <= 2; i += 1) {
            const sx = cx + f * i * 7;
            const sy = cy + i * 19;
            g.lineStyle(2.6, 0xeafffb, alpha * 0.9 * fade);
            g.lineBetween(sx - 7, sy - 6, sx + 7, sy + 6);
            g.lineBetween(sx - 7, sy + 6, sx + 7, sy - 6);
          }
          // Soul bubbles with tiny inner faces drifting off the hit.
          for (let i = 0; i < 6; i += 1) {
            const bx = cx + Math.sin(i * 2.6 + t * 7) * 34;
            const by = cy - progress * 42 + Math.cos(i * 3.1) * 28;
            const br = 5.5 - i * 0.45 + progress * 3;
            g.fillStyle(0x8fd8d2, alpha * 0.32 * fade);
            g.fillCircle(bx, by, br);
            g.lineStyle(1.7, 0xeafffb, alpha * 0.8 * fade);
            g.strokeCircle(bx, by, br);
            g.fillStyle(0xeafffb, alpha * 0.85 * fade);
            g.fillCircle(bx - 1.8, by - 1, 1.1);
            g.fillCircle(bx + 1.8, by - 1, 1.1);
          }
          if (stageNo === 4 && fighter.grounded) {
            g.lineStyle(5, 0x8fd8d2, alpha * 0.75 * fade);
            g.strokeEllipse(x + f * 76, groundY + 5,
              100 + progress * 210, 16 + progress * 24);
            g.lineStyle(2.4, 0xeafffb, alpha * 0.8 * fade);
            for (let i = -2; i <= 2; i += 1) {
              g.lineBetween(x + f * 76, groundY + 4,
                x + f * (76 + i * 42) + i * 18, groundY + 10);
            }
          }
        } else if (fighter.characterId === 'kenjaku') {
          // Conductor language: he barely moves — palm ripple rings
          // (J1), a spirit lunging in to bite (J2), anti-gravity
          // lift rings + rising debris (J3), spirit and palm shock
          // together (J4). Purple-black, never fist-wind or claws.
          const fade = 1 - progress;
          const cy = groundY - [0, 104, 100, 92, 86][stageNo];
          const cx = x + f * (46 + progress * 62);
          if (stageNo === 1 || stageNo === 4) {
            for (let ring = 0; ring < 3; ring += 1) {
              const rr = 14 + progress * 40 + ring * 15;
              g.lineStyle(4.4 - ring, ring ? 0x9b5ee8 : 0xe9dcff,
                alpha * (0.9 - ring * 0.22) * fade);
              g.beginPath();
              g.ellipse(cx, cy, rr * 0.62, rr, 0,
                f > 0 ? -1.35 : Math.PI - 1.35,
                f > 0 ? 1.35 : Math.PI + 1.35, f < 0);
              g.strokePath();
            }
            g.fillStyle(0xc792ff, alpha * 0.85 * fade);
            g.fillCircle(cx - f * 16, cy, 5 * fade + 1.5);
          }
          if (stageNo === 2 || stageNo === 4) {
            // Spirit silhouette snapping its jaws at the hit point.
            const sx = cx + (stageNo === 4 ? f * 26 : 0);
            const sy = cy + (stageNo === 4 ? -24 : 0);
            const jaw = Math.sin(progress * Math.PI) * 13;
            g.fillStyle(0x1c1633, alpha * 0.94 * fade);
            g.fillEllipse(sx, sy, 56, 44);
            g.fillTriangle(sx - f * 18, sy - 18, sx - f * 44, sy - 34,
              sx - f * 30, sy - 2);
            g.fillTriangle(sx + f * 20, sy - 6 - jaw, sx + f * 52, sy - 2,
              sx + f * 18, sy + 6);
            g.fillTriangle(sx + f * 20, sy + 8 + jaw, sx + f * 50, sy + 10,
              sx + f * 16, sy + 16);
            for (let i = 0; i < 3; i += 1) {
              g.fillStyle(0xe9dcff, alpha * 0.95 * fade);
              g.fillTriangle(sx + f * (28 + i * 8), sy - 3 - jaw * 0.6,
                sx + f * (32 + i * 8), sy + 5, sx + f * (36 + i * 8),
                sy - 3 - jaw * 0.6);
            }
            g.fillStyle(0xc792ff, alpha * fade);
            g.fillCircle(sx + f * 8, sy - 12, 5);
            g.fillStyle(0x1c0f33, alpha * fade);
            g.fillCircle(sx + f * 9.5, sy - 12, 2.2);
            for (let i = 1; i <= 3; i += 1) {
              g.fillStyle(0x2a1c4a, alpha * (0.5 - i * 0.13) * fade);
              g.fillEllipse(sx - f * i * 30, sy + Math.sin(t * 16 + i * 2) * 7,
                44 - i * 7, 34 - i * 5);
            }
          }
          if (stageNo === 3) {
            // Anti-gravity lift: concentric rings rising off the
            // ground, debris floating up through them.
            for (let ring = 0; ring < 3; ring += 1) {
              const ry = groundY - 8 - progress * 86 - ring * 26;
              const rw = 52 + progress * 92 - ring * 16;
              g.lineStyle(4.6 - ring, ring ? 0x9b5ee8 : 0xe9dcff,
                alpha * (0.85 - ring * 0.2) * fade);
              g.strokeEllipse(x + f * 74, ry, rw * 2, rw * 0.34);
            }
            for (let i = 0; i < 8; i += 1) {
              const dx = x + f * (34 + (i % 4) * 30)
                + Math.sin(t * 7 + i * 2.4) * 7;
              const dy = groundY - 12 - ((progress * 130 + i * 23) % 128);
              g.fillStyle(i % 2 ? 0x4a3a6e : 0xc792ff,
                alpha * 0.85 * fade);
              g.fillRect(dx - 3, dy - 3, 6.5, 6.5);
            }
            g.lineStyle(3, 0xc792ff, alpha * 0.7 * fade);
            g.beginPath();
            g.moveTo(x + f * 30, groundY - 4);
            g.lineTo(x + f * 74, groundY - 58 - progress * 42);
            g.lineTo(x + f * 118, groundY - 4);
            g.strokePath();
          }
          if (stageNo === 4 && fighter.grounded) {
            g.lineStyle(5, 0x9b5ee8, alpha * 0.75 * fade);
            g.strokeEllipse(x + f * 78, groundY + 5,
              100 + progress * 200, 16 + progress * 24);
          }
        } else if (fighter.characterId === 'jogo') {
          // Flame-claw language: three parallel claw streaks per swipe,
          // direction/height per stage; stage 4 slams both claws down
          // into a lava-crack ground shockwave.
          const fade = 1 - progress;
          const cy = groundY - [0, 84, 92, 88, 70][stageNo];
          const reach = [0, 111, 127, 138, 124][stageNo]; // v2.24.2 +35% claw reach
          for (let claw = -1; claw <= 1; claw += 1) {
            const off = claw * 17;
            const drop = stageNo === 4 ? 44 * progress : claw * 10 * progress;
            for (const [width, color, a] of [
              [9, 0xc93a08, 0.5], [5.5, 0xff7a1f, 0.85], [2.4, 0xffe45e, 0.95],
            ]) {
              g.lineStyle(width, color, alpha * a * fade);
              g.beginPath();
              g.moveTo(x + f * 54, cy + off - drop * 0.4);
              g.lineTo(x + f * (54 + reach * (0.25 + progress * 0.35)),
                cy + off - 7 - drop * 0.2);
              g.lineTo(x + f * (54 + reach * (0.4 + progress * 0.6)),
                cy + off * (1 - progress * 0.5) + drop);
              g.strokePath();
            }
          }
          // Ember spray off the claw tips.
          for (let i = 0; i < 6; i += 1) {
            const ex = x + f * (58 + progress * reach * 0.7 + Math.sin(i * 2.7) * 14);
            const ey = cy + Math.cos(i * 3.1) * 30 - progress * 18;
            g.fillStyle(i % 2 ? 0xffb03c : 0xff7a1f, alpha * 0.9 * fade);
            g.fillCircle(ex, ey, 3.4 - i * 0.3);
          }
          if (stageNo === 4 && fighter.grounded) {
            g.lineStyle(6, 0xff7a1f, alpha * 0.8 * fade);
            g.strokeEllipse(x + f * 66, groundY + 5,
              100 + progress * 210, 16 + progress * 24);
            g.lineStyle(3, 0xffe45e, alpha * 0.85 * fade);
            for (let i = -2; i <= 2; i += 1) {
              g.beginPath();
              g.moveTo(x + f * 66, groundY + 4);
              g.lineTo(x + f * (66 + i * 34) + i * 18, groundY + 9 + Math.abs(i) * 2);
              g.strokePath();
            }
          }
        } else {
          const cx = x + f * 62;
          const cy = groundY - 100;
          const radius = 62 + progress * 32;
          const start = f === 1 ? -1.5 + progress * 1.9 : Math.PI + 1.5 - progress * 1.9;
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
  }

  /**
   * Mythical Beast Amber back layer: electric mane cape, lightning
   * wings and a long plated tail. Drawn behind the body in EVERY
   * state while the form lasts, scaled by per-part growth so the
   * transformation sprouts piece by piece and dissolves in reverse.
   */
  #amberBack(g, fighter, p, x, groundY, hipY, shoulderX, shoulderY,
    headX, headY, alpha, t) {
    const f = fighter.facing;
    const parts = this._amberParts;
    const sway = Math.sin(t * 5.2 + fighter.slot) * 4
      - Math.max(-10, Math.min(10, (fighter.vx || 0) * 1.1));
    // Mane cape: layered mint spikes streaming off the back, tips
    // crackling amber. This is what changes the silhouette most.
    if (parts.mane > 0.02) {
      const m = parts.mane;
      for (let layer = 0; layer < 3; layer += 1) {
        const topY = headY + 30 + layer * 15; // well below the jaw — head stays clear
        const len = (62 - layer * 11) * m;
        const drop = (64 + layer * 22) * m;
        poly(g, [
          [shoulderX - f * (6 + layer * 3), topY - 14],
          [shoulderX - f * (26 + layer * 7), topY - 4],
          [shoulderX - f * (30 + len * 0.55) + sway, topY + drop * 0.55],
          [shoulderX - f * (18 + len) + sway * 1.4, topY + drop],
          [shoulderX - f * (8 + len * 0.4) + sway * 0.7, topY + drop * 0.72],
          [x - f * 12, hipY + 8 + layer * 6],
          [shoulderX - f * 8, topY + 18],
        ], [0x2e7a6b, 0x4fae94, 0x8fe6c8][layer],
        alpha * (0.55 - layer * 0.08));
        // Electric tip on each mane layer.
        const tipX = shoulderX - f * (18 + len) + sway * 1.4;
        const tipY = topY + drop;
        line(g, [[tipX + f * 16, tipY - 12], [tipX, tipY],
          [tipX + f * 12, tipY + 8]], 2.6, 0xffe14d, alpha * 0.9 * m);
      }
    }
    // Lightning wings: segmented electric feather blades fanning
    // from the shoulder blades, beating slowly.
    if (parts.wings > 0.02) {
      const w = parts.wings;
      const beat = Math.sin(t * 3.4 + fighter.slot) * 7;
      for (let i = 0; i < 4; i += 1) {
        const baseX = shoulderX - f * 8;
        const baseY = shoulderY + 13 + i * 7;
        const tipX = baseX - f * (44 + i * 13) * w + sway * 0.6;
        const tipY = Math.max(shoulderY + 2, baseY - (24 - i * 8) * w + beat * (1 - i * 0.18));
        const midX = baseX - f * (34 + i * 10) * w;
        const midY = baseY - (34 - i * 11) * w + beat * 0.5;
        poly(g, [
          [baseX, baseY - 5], [midX, midY - 6], [tipX, tipY],
          [midX + f * 4, midY + 7], [baseX - f * 3, baseY + 7],
        ], i % 2 ? 0xffb03c : 0xd98a1f, alpha * (0.42 - i * 0.05) * w);
        line(g, [[baseX, baseY], [midX, midY], [tipX, tipY]],
          2.4, 0xffe14d, alpha * 0.85 * w);
        line(g, [[tipX, tipY], [tipX - f * 13, tipY - 9],
          [tipX - f * 7, tipY + 2]], 2, 0x9fe8ff, alpha * 0.8 * w);
      }
    }
    // Long plated tail: segmented curve off the hip, swaying, with
    // a lightning fork at the tip. Anchored to the hip so it follows
    // every pose (run/jump/hitstun/victory alike).
    if (parts.tail > 0.02) {
      const tl = parts.tail;
      const segs = 7;
      let px = x - f * 12;
      let py = hipY + 8;
      for (let i = 1; i <= segs; i += 1) {
        const k = i / segs;
        const nx = x - f * (12 + 74 * tl * k) + Math.sin(t * 4.4 + k * 3.4) * 9 * k;
        const ny = hipY + 8 + Math.sin(k * Math.PI * 0.92) * 34 * tl
          - k * k * 52 * tl + Math.cos(t * 3.8 + k * 2.6) * 5 * k;
        const wdt = (11.5 - k * 7) * tl;
        segment(g, px, py, nx, ny, wdt + 3, wdt,
          i % 2 ? 0xd98a1f : 0xb96f14, alpha);
        // Amber plate ridge + electric seam on each segment.
        line(g, [[px, py - wdt * 0.42], [nx, ny - wdt * 0.36]],
          2.2, 0xffe14d, alpha * 0.75 * tl);
        poly(g, [
          [(px + nx) / 2 - f * 3, (py + ny) / 2 - wdt * 0.5],
          [(px + nx) / 2 + f * 2, (py + ny) / 2 - wdt * 0.5 - 8 * tl],
          [(px + nx) / 2 + f * 6, (py + ny) / 2 - wdt * 0.42],
        ], 0xffb03c, alpha * tl);
        px = nx; py = ny;
      }
      // Lightning fork tail tip.
      line(g, [[px, py], [px - f * 20 * tl, py - 15 * tl],
        [px - f * 11 * tl, py - 4 * tl], [px - f * 26 * tl, py + 9 * tl]],
        3, 0xffe14d, alpha * 0.95 * tl);
      line(g, [[px, py], [px - f * 14 * tl, py + 14 * tl]],
        2.4, 0x9fe8ff, alpha * 0.85 * tl);
      g.fillStyle(0xffffff, alpha * 0.9 * tl);
      g.fillCircle(px, py, 3.4 * tl);
    }
    // Ground electric ring under the beast (feet stay readable).
    if (fighter.grounded !== false) {
      const a = this._amber;
      g.lineStyle(3, 0xffe14d, alpha * 0.55 * a);
      g.strokeEllipse(x, groundY + 5, 118 * a + 30, 22 * a + 6);
      g.lineStyle(1.8, 0x9fe8ff, alpha * 0.5 * a);
      g.strokeEllipse(x, groundY + 5, 88 * a + 22, 16 * a + 5);
    }
  }

  #signature(g, fighter, p, x, groundY, shoulderX, shoulderY, headX, headY, alpha, t) {
    const f = fighter.facing;
    const id = fighter.characterId;
    if (id === 'toji') {
      const pose = this.#pose(fighter, t);
      const prof = BODY_PROFILES.toji;
      const handX = shoulderX + f * pose.frontHand[0] * prof.arm;
      const handY = shoulderY + pose.frontHand[1] * prof.arm;
      this.#tojiWeapon(g, fighter, pose, handX, handY, alpha, t);
      // Dark-navy belt bow hanging in front of the pants.
      const hipY = groundY - prof.leg + 8;
      const sway = Math.sin(t * 4.4 + fighter.slot) * 2.4
        - Math.max(-7, Math.min(7, (fighter.vx || 0) * 0.8));
      poly(g, [[x - 17, hipY], [x + 17, hipY], [x + 16, hipY + 8],
        [x - 16, hipY + 8]], 0x232c44, alpha);
      poly(g, [[x + f * 2 - 5, hipY + 4], [x + f * 2 + 5, hipY + 4],
        [x + f * 2 + 3, hipY + 13], [x + f * 2 - 3, hipY + 13]],
        0x2c3757, alpha);
      poly(g, [[x + f * 2 - 3, hipY + 10],
        [x + f * 2 - 10 + sway, hipY + 38],
        [x + f * 2 - 3 + sway, hipY + 34],
        [x + f * 2 + 1, hipY + 14]], 0x232c44, alpha);
      poly(g, [[x + f * 2 + 3, hipY + 10],
        [x + f * 2 + 11 + sway, hipY + 36],
        [x + f * 2 + 4 + sway, hipY + 32],
        [x + f * 2 - 1, hipY + 14]], 0x1a2138, alpha);
      // 狩猎: veins bulging at the neck/temple, steel-blue pressure.
      if ((fighter.buffs?.statuses || [])
        .some((s) => s.statusId === 'toji-hunt')) {
        const pulse = 0.6 + 0.4 * Math.sin(t * 13);
        line(g, [[headX - f * 8, headY + 8], [headX - f * 11, headY + 20],
          [shoulderX - f * 14, shoulderY + 6]], 2.2, 0x7a4a3a,
          alpha * pulse);
        line(g, [[headX + f * 13, headY - 6], [headX + f * 15, headY + 4]],
          1.9, 0x7a4a3a, alpha * pulse);
        g.lineStyle(3, 0x8fb8d8, alpha * 0.5 * pulse);
        g.strokeEllipse(x, groundY - 78, 118, 182);
      }
    } else if (id === 'yuta') {
      // Katana gripped in the front hand exactly where the arm ends.
      // Blade angle comes from the pose keyframes, so the edge always
      // travels in the direction of the slash being performed.
      const pose = this.#pose(fighter, t);
      const prof = BODY_PROFILES.yuta;
      const handX = shoulderX + f * pose.frontHand[0] * prof.arm;
      const handY = shoulderY + pose.frontHand[1] * prof.arm;
      const ang = ((pose.blade ?? 64) * Math.PI) / 180;
      const dx = f * Math.cos(ang);
      const dy = Math.sin(ang);
      const nx = -dy;
      const ny = dx;
      const bladeLen = 82;
      const tipX = handX + dx * bladeLen;
      const tipY = handY + dy * bladeLen;
      // Slash crescent during the active frames, swept along the blade's
      // own travel direction (different shape per move, never Yuji's).
      const atk = fighter.state === 'attack' ? attackFor(fighter.characterId, fighter.attackId) : null;
      if (false && atk && fighter.stateTick >= atk.startup // v2.30: crescent in NormalMoves
        && fighter.stateTick < atk.startup + atk.active + 3) {
        const prog = (fighter.stateTick - atk.startup) / (atk.active + 3);
        const sweep = {
          ground1: [-0.5, 0.55], ground2: [-1.9, 0.75], ground3: [-0.16, 0.16],
          ground4: [1.9, -1.25], air1: [-1.8, 0.8], air2: [1.9, -1.15],
          dashAttack: [-0.35, 0.7],
        }[fighter.attackId] || [-0.6, 0.6];
        const a0 = sweep[0] + (sweep[1] - sweep[0]) * Math.max(0, prog - 0.45);
        const a1 = sweep[0] + (sweep[1] - sweep[0]) * Math.min(1, prog + 0.25);
        const cx = shoulderX + f * 10;
        const cy = shoulderY + 16;
        for (const [radius, width, color, a] of [
          [104, 13, 0x3f8fd8, 0.34], [98, 8, 0xbfe9ff, 0.62], [92, 3.4, 0xffffff, 0.9],
        ]) {
          g.lineStyle(width, color, alpha * a * (1 - prog * 0.75));
          g.beginPath();
          if (f > 0) g.arc(cx, cy, radius, a0, a1, a1 < a0);
          else g.arc(cx, cy, radius, Math.PI - a0, Math.PI - a1, a1 > a0);
          g.strokePath();
        }
      }
      // Wrapped handle behind the hand, gold tsuba, tapered blade with
      // bright edge and fuller line — complete in every state.
      const gripX = handX - dx * 17;
      const gripY = handY - dy * 17;
      line(g, [[gripX, gripY], [handX, handY]], 6.4, 0x24304a, alpha);
      for (let i = 1; i <= 3; i += 1) {
        const wx = handX - dx * i * 5;
        const wy = handY - dy * i * 5;
        line(g, [[wx + nx * 3.4, wy + ny * 3.4], [wx - nx * 3.4, wy - ny * 3.4]],
          1.7, 0x9fd4ff, alpha * 0.9);
      }
      g.fillStyle(0xc9a24d, alpha);
      g.fillCircle(gripX, gripY, 3.6);
      poly(g, [
        [handX + nx * 8, handY + ny * 8], [handX - nx * 8, handY - ny * 8],
        [handX + dx * 4 - nx * 8, handY + dy * 4 - ny * 8],
        [handX + dx * 4 + nx * 8, handY + dy * 4 + ny * 8],
      ], 0xc9a24d, alpha);
      poly(g, [
        [handX + dx * 4 + nx * 3.1, handY + dy * 4 + ny * 3.1],
        [handX + dx * 4 - nx * 3.1, handY + dy * 4 - ny * 3.1],
        [tipX - dx * 13 - nx * 1.7, tipY - dy * 13 - ny * 1.7],
        [tipX, tipY],
        [tipX - dx * 13 + nx * 1.7, tipY - dy * 13 + ny * 1.7],
      ], 0xeaf6ff, alpha);
      line(g, [[handX + dx * 8, handY + dy * 8],
        [tipX - dx * 16, tipY - dy * 16]], 1.5, 0x8fc8ee, alpha * 0.95);
      // Cursed-energy sheen running along the edge while attacking.
      if (fighter.state === 'attack' || fighter.state === 'skill') {
        line(g, [[handX + dx * 10 + nx * 3.4, handY + dy * 10 + ny * 3.4],
          [tipX - dx * 10 + nx * 1.8, tipY - dy * 10 + ny * 1.8]],
          2.6, 0x9fe0ff, alpha * 0.85);
      }
    } else if (id === 'kenjaku') {
      // Flowing hakama skirt panels over the legs (pleats swaying
      // against movement) + resident cursed spirits orbiting him:
      // one base spirit always, one more per 咒灵储备 stack (max 5),
      // each a different silhouette — eyeball, horned blob, eel,
      // winged mask, many-eyed head. They are his stock made visible.
      const stock = (fighter.buffs?.statuses || [])
        .find((st) => st.statusId === 'spirit-stock')?.stackCount || 0;
      const hemSway = Math.sin(t * 3.4 + fighter.slot) * 3
        - Math.max(-8, Math.min(8, (fighter.vx || 0) * 0.9));
      poly(g, [
        [x - 20, shoulderY + 34], [x + 20, shoulderY + 34],
        [x + 36 + hemSway, groundY - 16], [x + 14 + hemSway * 0.6, groundY - 9],
        [x + hemSway * 0.4, groundY - 18], [x - 15 + hemSway * 0.6, groundY - 9],
        [x - 36 + hemSway, groundY - 16],
      ], p.outfitShade, alpha * 0.97);
      poly(g, [
        [x + f * 4, shoulderY + 34], [x + 20, shoulderY + 34],
        [x + 36 + hemSway, groundY - 16], [x + 14 + hemSway * 0.6, groundY - 9],
        [x + f * 4 + hemSway * 0.4, groundY - 18],
      ], p.outfitDark, alpha * 0.65);
      for (let i = -2; i <= 2; i += 1) {
        line(g, [[x + i * 8, shoulderY + 38],
          [x + i * 13 + hemSway * 0.7, groundY - 15]],
          1.9, 0x454e6e, alpha * 0.85);
      }
      line(g, [[x - 34 + hemSway, groundY - 17],
        [x + 34 + hemSway, groundY - 17]], 2.4, 0x454e6e, alpha * 0.7);
      const spirits = 1 + Math.min(5, stock);
      const drawSpirit = (i, cx, cy, scale, dir) => {
        const wob = Math.sin(t * (5 + i) + i * 2.1) * 2.4;
        if (i % 5 === 0) { // eyeball spirit
          g.fillStyle(0x1c1633, alpha * 0.94);
          g.fillEllipse(cx, cy, 34 * scale, 38 * scale);
          g.fillTriangle(cx - 10 * scale, cy - 15 * scale,
            cx - 18 * scale, cy - 30 * scale, cx - 2 * scale, cy - 17 * scale);
          g.fillStyle(0xe9dcff, alpha);
          g.fillEllipse(cx + dir * 4 * scale, cy - 4 * scale,
            19 * scale, 16 * scale);
          g.fillStyle(0x9b5ee8, alpha);
          g.fillCircle(cx + dir * 6 * scale, cy - 4 * scale, 5.6 * scale);
          g.fillStyle(0x1c0f33, alpha);
          g.fillCircle(cx + dir * 7 * scale, cy - 4 * scale, 2.6 * scale);
          g.lineStyle(2.2, 0xc792ff, alpha * 0.9);
          g.beginPath();
          g.moveTo(cx - 8 * scale, cy + 10 * scale);
          g.lineTo(cx + 9 * scale, cy + 10 * scale + wob * 0.4);
          g.strokePath();
        } else if (i % 5 === 1) { // horned blob
          g.fillStyle(0x241a42, alpha * 0.94);
          g.fillEllipse(cx, cy, 38 * scale, 32 * scale);
          g.fillTriangle(cx - 13 * scale, cy - 11 * scale,
            cx - 20 * scale, cy - 27 * scale, cx - 5 * scale, cy - 14 * scale);
          g.fillTriangle(cx + 13 * scale, cy - 11 * scale,
            cx + 20 * scale, cy - 27 * scale, cx + 5 * scale, cy - 14 * scale);
          g.fillStyle(0xc792ff, alpha);
          g.fillCircle(cx - 6 * scale, cy - 3 * scale, 3.4 * scale);
          g.fillCircle(cx + 7 * scale, cy - 3 * scale, 3.4 * scale);
          g.fillStyle(0x120a24, alpha);
          g.fillEllipse(cx + dir * 2 * scale, cy + 8 * scale,
            17 * scale, 9 * scale);
          for (let k = -1; k <= 1; k += 1) {
            g.fillStyle(0xe9dcff, alpha);
            g.fillTriangle(cx + k * 6 * scale - 2.4 * scale, cy + 5 * scale,
              cx + k * 6 * scale, cy + 11 * scale,
              cx + k * 6 * scale + 2.4 * scale, cy + 5 * scale);
          }
        } else if (i % 5 === 2) { // eel spirit, S-curve body
          for (const [width, color, a] of [
            [15, 0x1c1633, 0.94], [8, 0x2e2154, 0.95],
          ]) {
            g.lineStyle(width * scale, color, alpha * a);
            g.beginPath();
            for (let k = 0; k <= 8; k += 1) {
              const px = cx - dir * (k / 8) * 46 * scale;
              const py = cy + Math.sin(t * 7 + k * 1.15 + i) * 9 * scale
                - (k / 8) * 6 * scale;
              if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
            }
            g.strokePath();
          }
          g.fillStyle(0x2e2154, alpha);
          g.fillEllipse(cx + dir * 5 * scale, cy, 24 * scale, 19 * scale);
          g.fillStyle(0xc792ff, alpha);
          g.fillCircle(cx + dir * 9 * scale, cy - 4 * scale, 3.6 * scale);
          g.fillTriangle(cx + dir * 13 * scale, cy + 3 * scale,
            cx + dir * 24 * scale, cy + 7 * scale + wob,
            cx + dir * 11 * scale, cy + 9 * scale);
        } else if (i % 5 === 3) { // winged mask
          const flap = Math.sin(t * 11 + i * 2) * 9 * scale;
          g.fillStyle(0x2a1c4a, alpha * 0.92);
          g.fillTriangle(cx - 6 * scale, cy, cx - 34 * scale, cy - 16 * scale - flap,
            cx - 26 * scale, cy + 9 * scale);
          g.fillTriangle(cx + 6 * scale, cy, cx + 34 * scale, cy - 16 * scale - flap,
            cx + 26 * scale, cy + 9 * scale);
          g.fillStyle(0xe6ddf2, alpha);
          g.fillEllipse(cx, cy, 23 * scale, 29 * scale);
          g.fillStyle(0x1c1633, alpha);
          g.fillEllipse(cx - 5 * scale, cy - 3 * scale, 6 * scale, 9 * scale);
          g.fillEllipse(cx + 5 * scale, cy - 3 * scale, 6 * scale, 9 * scale);
          g.lineStyle(2.2, 0x6e5a6e, alpha);
          g.beginPath();
          g.moveTo(cx - 6 * scale, cy + 8 * scale);
          g.lineTo(cx + 6 * scale, cy + 8 * scale);
          g.strokePath();
        } else { // many-eyed head
          g.fillStyle(0x1c1633, alpha * 0.94);
          g.fillEllipse(cx, cy, 36 * scale, 40 * scale);
          for (const [ex, ey, er] of [[-8, -8, 4.4], [7, -11, 3.6],
            [0, 0, 5.2], [-10, 6, 3.2], [10, 5, 3.8]]) {
            g.fillStyle(0xe9dcff, alpha);
            g.fillCircle(cx + ex * scale, cy + ey * scale, er * scale);
            g.fillStyle(0x9b5ee8, alpha);
            g.fillCircle(cx + ex * scale + dir * 1.4, cy + ey * scale,
              er * 0.52 * scale);
          }
          g.lineStyle(2.4, 0xc792ff, alpha * 0.85);
          g.beginPath();
          g.moveTo(cx - 9 * scale, cy + 14 * scale);
          g.lineTo(cx + 9 * scale, cy + 14 * scale + wob * 0.5);
          g.strokePath();
        }
        // Wispy tail under every spirit.
        g.fillStyle(0x2a1c4a, alpha * 0.55);
        g.fillTriangle(cx - 8 * scale, cy + 15 * scale,
          cx + 8 * scale, cy + 15 * scale,
          cx + wob, cy + 30 * scale);
      };
      for (let i = 0; i < spirits; i += 1) {
        const ang = t * (0.9 + stock * 0.12) + (i / 6) * Math.PI * 2;
        const orbitX = Math.cos(ang) * (52 + (i % 2) * 14);
        const orbitY = Math.sin(ang) * 46;
        const behind = orbitY < -18;
        drawSpirit(i, x + orbitX, groundY - 96 + orbitY,
          behind ? 0.72 : 0.92, f);
      }
      // Stock pips: a faint purple mote per stack above the robe hem.
      for (let i = 0; i < stock; i += 1) {
        const phase = (t * 0.7 + i / 5) % 1;
        g.fillStyle(0xc792ff, alpha * 0.75 * (1 - phase));
        g.fillCircle(x + Math.sin(i * 2.6 + t * 1.8) * 40,
          groundY - 20 - phase * 116, 3.2);
      }
    } else if (id === 'kashimo') {
      // Lightning staff gripped in the front hand in EVERY state —
      // angle comes from the pose keyframes (staff = degrees, 0
      // forward, -90 up, 90 down, 180 back), so the charged tip
      // always leads the swing. Charge stacks grow the tip orb and
      // thicken the arcs crawling over his body; Mythical Beast form
      // (attack-up) wraps him in a full electric shroud.
      const pose = this.#pose(fighter, t);
      const prof = BODY_PROFILES.kashimo;
      const handX = shoulderX + f * pose.frontHand[0] * prof.arm;
      const handY = shoulderY + pose.frontHand[1] * prof.arm;
      const ang = ((pose.staff ?? -38) * Math.PI) / 180;
      const dx = f * Math.cos(ang);
      const dy = Math.sin(ang);
      const nx = -dy;
      const ny = dx;
      const charge = (fighter.buffs?.statuses || [])
        .find((s) => s.statusId === 'charge')?.stackCount || 0;
      const beast = this._amber > 0.3;
      const tipLen = 96;
      const buttLen = 44;
      const tipX = handX + dx * tipLen;
      const tipY = handY + dy * tipLen;
      const buttX = handX - dx * buttLen;
      const buttY = handY - dy * buttLen;
      // Reference staff: RED shaft, black cord-wrapped grips near
      // both ends, gold caps on the very ends.
      line(g, [[buttX, buttY], [tipX, tipY]], 6.6, 0xb8321e, alpha);
      line(g, [[buttX + nx * 1.6, buttY + ny * 1.6],
        [tipX + nx * 1.6, tipY + ny * 1.6]], 2, 0xe86a4a, alpha * 0.95);
      for (const d of [-38, -33, -28, 74, 79, 84]) {
        const bx = handX + dx * d;
        const by = handY + dy * d;
        line(g, [[bx + nx * 4.4, by + ny * 4.4],
          [bx - nx * 4.4, by - ny * 4.4]], 4.4, 0x2a2320, alpha);
      }
      // Gold butt cap + charged tip orb (grows with charge stacks).
      g.fillStyle(0xd9a83c, alpha);
      g.fillCircle(buttX, buttY, 5.6);
      g.fillStyle(0xffe9a8, alpha);
      g.fillCircle(buttX - 1.4, buttY - 1.4, 2.2);
      const orbR = 6 + charge * 1.9 + (beast ? 3.4 : 0)
        + Math.sin(t * 16) * 0.8;
      g.fillStyle(0xffe14d, alpha * 0.2);
      g.fillCircle(tipX, tipY, orbR * 1.55);
      g.fillStyle(0xd9a83c, alpha);
      g.fillCircle(tipX, tipY, Math.max(5.6, orbR * 0.78));
      g.fillStyle(0xffe14d, alpha * (0.75 + charge * 0.05));
      g.fillCircle(tipX, tipY, orbR * 0.52);
      g.fillStyle(0xffffff, alpha * 0.95);
      g.fillCircle(tipX - dx * 1.6, tipY - 1.6, orbR * 0.24);
      // Arcs crawling along the shaft and jumping off the tip.
      const arcCount = 2 + charge + (beast ? 3 : 0);
      for (let i = 0; i < arcCount; i += 1) {
        const phase = (t * (2.4 + charge * 0.5) + i * 0.37) % 1;
        const ax = handX + dx * (-26 + phase * 118);
        const ay = handY + dy * (-26 + phase * 118);
        const jag = Math.sin(t * 40 + i * 5.1) * 8;
        g.lineStyle(2.2, i % 2 ? 0x9fe8ff : 0xffe14d,
          alpha * (0.55 + charge * 0.08) * (1 - Math.abs(phase - 0.5)));
        g.beginPath();
        g.moveTo(ax, ay);
        g.lineTo(ax + nx * jag + dx * 9, ay + ny * jag + dy * 9);
        g.lineTo(ax - nx * jag * 0.5 + dx * 17, ay - ny * jag * 0.5 + dy * 17);
        g.strokePath();
      }
      // Body arcs: density follows charge; beast form is a shroud.
      const bodyArcs = beast ? 7 : charge;
      for (let i = 0; i < bodyArcs; i += 1) {
        const phase = (t * 1.9 + i * 0.29) % 1;
        const bx = x + Math.sin(i * 4.7 + t * 3) * 24;
        const by = groundY - 26 - phase * 118;
        g.lineStyle(2, i % 2 ? 0x9fe8ff : 0xffe14d,
          alpha * (beast ? 0.85 : 0.6) * (1 - phase * 0.6));
        g.beginPath();
        g.moveTo(bx, by);
        g.lineTo(bx + f * 11, by - 10);
        g.lineTo(bx + f * 4, by - 17);
        g.lineTo(bx + f * 15, by - 26);
        g.strokePath();
      }
      if (beast) {
        // Electric arcs hug the torso only — no shroud ellipse
        // crossing the face (head-readability regression fix).
        for (let i = 0; i < 3; i += 1) {
          const ay = groundY - 34 - i * 26;
          line(g, [[x - 26, ay], [x - 8, ay - 9], [x + 10, ay - 2],
            [x + 26, ay - 11]], 2, i % 2 ? 0x9fe8ff : 0xffe14d,
            alpha * (0.4 + 0.2 * Math.sin(t * 18 + i * 2)));
        }
      }
    } else if (id === 'mahito') {
      // Idle Transfiguration made visible: extra arms bud from his
      // back/side as soul-form stacks grow, stitch seams glow, and
      // attack/skill poses continuously morph the striking limb —
      // pointed extension, side arm, torso sweep or hammer fist.
      // The pose keyframes carry the morph amounts, so anticipation
      // grows the shape, the strike lands it, recovery melts it back.
      const pose = this.#pose(fighter, t);
      const prof = BODY_PROFILES.mahito;
      const soul = (fighter.buffs?.statuses || [])
        .find((st) => st.statusId === 'soul-form')?.stackCount || 0;
      const frontHand = {
        x: shoulderX + f * pose.frontHand[0] * prof.arm,
        y: shoulderY + pose.frontHand[1] * prof.arm,
      };
      const backHand = {
        x: shoulderX + f * pose.backHand[0] * prof.arm,
        y: shoulderY + pose.backHand[1] * prof.arm,
      };
      const glow = 0.25 + soul * 0.15 + 0.12 * Math.sin(t * (5 + soul));
      const drawMorphHand = (hx, hy, scale, dir = f) => {
        g.fillStyle(p.skin, alpha);
        g.fillEllipse(hx, hy, 17 * scale, 14 * scale);
        for (let i = -2; i <= 2; i += 1) {
          const fx = hx + dir * (10 + Math.abs(i) * 1.5) * scale;
          const fy = hy + i * 5.2 * scale;
          line(g, [[hx + dir * 5 * scale, hy + i * 3.4 * scale],
            [fx + dir * 9 * scale, fy + Math.sin(t * 9 + i * 1.7) * 2.4]],
            3.2 * scale, p.skin, alpha);
          line(g, [[fx + dir * 4 * scale, fy - 2.4 * scale],
            [fx + dir * 4 * scale, fy + 2.4 * scale]],
            1.6, p.marking, alpha * 0.8);
        }
      };
      const drawExtraArm = (i, extend) => {
        const side = i % 2 ? 1 : -1;
        const wave = Math.sin(t * (4.6 + i * 0.7) + i * 1.9) * (7 + soul * 1.6);
        const sx = shoulderX - f * 7;
        const sy = shoulderY + 9 + i * 11;
        const elbowX = x - f * (34 + extend * 24) + side * 7;
        const elbowY = sy + 22 + wave * 0.55;
        const handX = x - f * (42 + extend * 46) + side * 12;
        const handY = sy + 30 + wave + side * extend * 22;
        segment(g, sx, sy, elbowX, elbowY, 13, 9.5, p.skinShade, alpha);
        segment(g, elbowX, elbowY, handX, handY, 9.5, 7, p.skin, alpha);
        // Stitch seam along the grown arm, brighter with stacks.
        line(g, [[sx, sy + 3], [elbowX, elbowY + 3], [handX, handY + 2]],
          2.1, 0x8fd8d2, alpha * glow);
        for (const fr of [0.3, 0.55, 0.8]) {
          const wx = elbowX + (handX - elbowX) * fr;
          const wy = elbowY + (handY - elbowY) * fr;
          line(g, [[wx - 3.6, wy - 3.6], [wx + 3.6, wy + 3.6]],
            1.7, p.marking, alpha * 0.85);
        }
        drawMorphHand(handX, handY, 0.82 + extend * 0.28, -f);
      };
      const skillExtra = fighter.state === 'skill'
        && fighter.skillId === 'mahito-transfigured-human' ? 4 : 0;
      const morphExtra = pose.morphExtra || 0;
      const extraCount = Math.max(skillExtra,
        Math.round(morphExtra * 2), soul > 0 ? Math.min(3, soul) : 0);
      for (let i = 0; i < extraCount; i += 1) {
        const base = skillExtra ? 0.75 : 0.2 + soul * 0.1;
        drawExtraArm(i, Math.min(1, base + morphExtra * 0.72));
      }
      // Ground2's side arm sweeps THROUGH the body to the front.
      if (morphExtra > 0.03 && fighter.state === 'attack') {
        const sx = shoulderX - f * 4;
        const sy = shoulderY + 18;
        const elbowX = x + f * (8 + morphExtra * 34);
        const elbowY = sy + 34 - morphExtra * 18;
        const handX = x + f * (30 + morphExtra * 82);
        const handY = shoulderY + 12 + Math.sin(t * 18) * 4;
        segment(g, sx, sy, elbowX, elbowY, 14, 10, p.skinShade, alpha);
        segment(g, elbowX, elbowY, handX, handY, 10, 7.5, p.skin, alpha);
        line(g, [[sx, sy + 4], [elbowX, elbowY + 4], [handX, handY + 3]],
          2.3, 0x8fd8d2, alpha * (0.45 + morphExtra * 0.5));
        drawMorphHand(handX, handY, 0.9 + morphExtra * 0.35);
      }
      // Ground1 / U: front arm stretches into a pointed spear-hand.
      const morphFront = pose.morphFront || 0;
      if (morphFront > 0.03) {
        const tipX = frontHand.x + f * (22 + morphFront * 58);
        const tipY = frontHand.y + Math.sin(t * 15) * 2.5;
        poly(g, [
          [frontHand.x - f * 8, frontHand.y - 10 - morphFront * 4],
          [tipX, tipY],
          [frontHand.x - f * 8, frontHand.y + 10 + morphFront * 4],
          [frontHand.x + f * 12, frontHand.y],
        ], p.skin, alpha);
        line(g, [[frontHand.x - f * 4, frontHand.y],
          [tipX - f * 9, tipY]], 2.4, 0x8fd8d2,
          alpha * (0.4 + morphFront * 0.55));
        for (let i = -1; i <= 1; i += 1) {
          line(g, [[tipX - f * 15, tipY + i * 6],
            [tipX + f * 5, tipY + i * 10]],
            2.7, p.skin, alpha);
        }
      }
      // Ground4 / air2: the whole forearm swells into a hammer fist.
      const morphHammer = pose.morphHammer || 0;
      if (morphHammer > 0.03) {
        const hs = 0.55 + morphHammer * 0.95;
        g.fillStyle(p.skinShade, alpha);
        g.fillEllipse(frontHand.x - f * 7, frontHand.y + 3,
          42 * hs, 38 * hs);
        g.fillStyle(p.skin, alpha);
        g.fillEllipse(frontHand.x + f * 5, frontHand.y - 2,
          46 * hs, 42 * hs);
        for (let i = -1; i <= 1; i += 1) {
          line(g, [[frontHand.x + f * (2 + i * 3), frontHand.y - 17 * hs],
            [frontHand.x + f * (5 + i * 3), frontHand.y + 15 * hs]],
            2.4, p.marking, alpha * 0.75);
          g.fillStyle(p.skinShade, alpha);
          g.fillCircle(frontHand.x + f * (17 + Math.abs(i) * 2),
            frontHand.y + i * 13 * hs, 6.5 * hs);
        }
        line(g, [[frontHand.x - f * 18 * hs, frontHand.y + 8],
          [frontHand.x + f * 20 * hs, frontHand.y - 7]],
          2.6, 0x8fd8d2, alpha * (0.4 + morphHammer * 0.55));
      }
      // Ground3 / L: torso itself warps into the sweep — a translucent
      // stretched silhouette trailing the real body.
      const morphTorso = pose.morphTorso || 0;
      if (morphTorso > 0.03
        && (fighter.state === 'attack' || fighter.state === 'skill')) {
        const stretch = morphTorso * 74;
        poly(g, [
          [shoulderX - f * 18, shoulderY - 8],
          [shoulderX + f * (34 + stretch), shoulderY + 16],
          [x + f * (28 + stretch * 0.72), groundY - 48],
          [x - f * 20, groundY - 38],
        ], 0x31556b, alpha * 0.34 * morphTorso);
        for (let i = 0; i < 4; i += 1) {
          const wy = shoulderY + 12 + i * 24;
          g.lineStyle(2.6, 0x8fd8d2, alpha * (0.3 + morphTorso * 0.5));
          g.beginPath();
          g.moveTo(shoulderX - f * 14, wy);
          g.lineTo(x + f * (22 + stretch * (0.55 + i * 0.12)),
            wy + Math.sin(t * 17 + i * 2) * 7);
          g.strokePath();
        }
        drawMorphHand(x + f * (38 + stretch), shoulderY + 18,
          0.85 + morphTorso * 0.4);
      }
      // H Instant Spirit Body: elongated soul silhouette around him,
      // stitch seams burning through the shirt.
      if (fighter.state === 'skill'
        && fighter.skillId === 'mahito-instant-spirit') {
        const phase = Math.min(1, fighter.stateTick / 29);
        g.fillStyle(0x8fd8d2, alpha * (0.08 + phase * 0.12));
        g.fillEllipse(x, groundY - 92, 86 + phase * 42, 196 + phase * 34);
        g.lineStyle(3, 0xeafffb, alpha * (0.35 + phase * 0.5));
        g.beginPath();
        g.ellipse(x, groundY - 92, 48 + phase * 22, 102 + phase * 18,
          0, t * 2.4, t * 2.4 + 4.4);
        g.strokePath();
        for (let i = 0; i < 5; i += 1) {
          const wy = groundY - 150 + i * 27;
          line(g, [[x - 20, wy], [x + 20, wy + 7]],
            2.2, 0xeafffb, alpha * (0.3 + phase * 0.6));
        }
      }
      // Soul bubbles shed from the stitches, denser with stacks.
      if (fighter.state !== 'down' && fighter.state !== 'ko') {
        for (let i = 0; i < 2 + soul; i += 1) {
          const phase = (t * (0.34 + soul * 0.05) + i / 7) % 1;
          const bx = x + Math.sin(i * 2.8 + t * 1.6) * (30 + soul * 4);
          const by = groundY - 24 - phase * 132;
          g.fillStyle(0x8fd8d2, alpha * (0.16 + soul * 0.06) * (1 - phase));
          g.fillCircle(bx, by, 4.6 + soul * 0.7);
          g.lineStyle(1.4, 0xeafffb, alpha * 0.5 * (1 - phase));
          g.strokeCircle(bx, by, 4.6 + soul * 0.7);
        }
      }
      // Back hand always ends in long restless fingers.
      drawMorphHand(backHand.x, backHand.y, 0.9, -f);
    } else if (id === 'jogo') {
      // Black claws on both hands, wreathed in flame while attacking
      // or casting; embers shed from the fingertips at idle.
      const pose = this.#pose(fighter, t);
      const prof = BODY_PROFILES.jogo;
      const hands = [
        [shoulderX + f * pose.frontHand[0] * prof.arm, shoulderY + pose.frontHand[1] * prof.arm],
        [shoulderX + f * pose.backHand[0] * prof.arm, shoulderY + pose.backHand[1] * prof.arm],
      ];
      const hot = fighter.state === 'attack' || fighter.state === 'skill';
      hands.forEach(([hx, hy], hi) => {
        if (hot) {
          for (let layer = 0; layer < 3; layer += 1) {
            const w = 15 - layer * 4;
            const h = 34 - layer * 8;
            const sway = Math.sin(t * 15 + hi * 2.4 + layer * 1.6) * 5;
            g.fillStyle([0xc93a08, 0xff7a1f, 0xffd23c][layer],
              alpha * (0.5 + layer * 0.18));
            g.beginPath();
            g.moveTo(hx - w, hy + 9);
            g.lineTo(hx - w * 0.4 + sway * 0.4, hy - h * 0.55);
            g.lineTo(hx + sway, hy - h);
            g.lineTo(hx + w * 0.5 + sway * 0.4, hy - h * 0.5);
            g.lineTo(hx + w, hy + 9);
            g.lineTo(hx, hy + 14);
            g.closePath();
            g.fillPath();
          }
        }
        for (let claw = -1; claw <= 1; claw += 1) {
          poly(g, [
            [hx + f * 4, hy + claw * 6 - 3],
            [hx + f * (hot ? 24 : 19), hy + claw * 8],
            [hx + f * 4, hy + claw * 6 + 3],
          ], 0x17171c, alpha);
        }
        if (!hot && fighter.state !== 'down') {
          const rise = (t * 30 + hi * 17) % 30;
          g.fillStyle(0xff9a3c, alpha * 0.8 * (1 - rise / 30));
          g.fillCircle(hx + Math.sin(t * 5 + hi * 3) * 7, hy - 8 - rise, 2.4);
        }
      });
    } else if (['nanami', 'maki', 'megumi', 'nobara', 'yuki', 'higuruma'].includes(id)) {
      this.#newcomerSignature(g, fighter, p, x, groundY, shoulderX, shoulderY, headX, headY, alpha, t);
    } else if (id === 'yuji') {
      // Hood behind neck + red shoes stance already; hood silhouette.
      poly(g, [[shoulderX - f * 20, shoulderY - 6], [shoulderX - f * 30, shoulderY + 22], [shoulderX - f * 4, shoulderY + 16]], 0xc23b2e, alpha);
    }
  }

  #signatureHead(g, fighter, p, headX, headY, alpha, t) {
    const f = fighter.facing;
    const id = fighter.characterId;
    if (id === 'jogo') {
      // Volcano head: layered rock cone, strata, glowing lava seams,
      // crater pool, constant smoke + spark venting. Heat stacks make
      // the crater burn brighter and vent harder.
      const heat = (fighter.buffs?.statuses || [])
        .find((s) => s.statusId === 'heat')?.stackCount || 0;
      const erupt = fighter.state === 'victory'
        || (fighter.state === 'skill'
          && ['jogo-ember-insects', 'jogo-volcano-eruption',
            'jogo-maximum-meteor', 'jogo-coffin-iron-mountain']
            .includes(fighter.skillId));
      const glow = 0.72 + heat * 0.06 + 0.18 * Math.sin(t * (6 + heat));
      poly(g, [[headX - 33, headY - 4], [headX - 18, headY - 44],
        [headX + 18, headY - 44], [headX + 33, headY - 4],
        [headX + 14, headY - 11], [headX - 14, headY - 11]], 0x54382a, alpha);
      poly(g, [[headX - 33, headY - 4], [headX - 18, headY - 44],
        [headX - 5, headY - 44], [headX - 10, headY - 9]], 0x3e2a1e, alpha);
      line(g, [[headX - 27, headY - 18], [headX + 27, headY - 18]],
        3, 0x2e1c12, alpha * 0.8);
      line(g, [[headX - 22, headY - 31], [headX + 22, headY - 31]],
        2.6, 0x2e1c12, alpha * 0.75);
      line(g, [[headX - 7, headY - 42], [headX - 4, headY - 28],
        [headX - 10, headY - 14]], 2.8, 0xff7a1f, alpha * glow);
      line(g, [[headX + 8, headY - 42], [headX + 5, headY - 29],
        [headX + 11, headY - 16]], 2.8, 0xff7a1f, alpha * glow);
      g.fillStyle(0x2e1c12, alpha);
      g.fillEllipse(headX, headY - 44, 37, 11);
      g.fillStyle(0xff8a2a, alpha * Math.min(1, glow + 0.15));
      g.fillEllipse(headX, headY - 45, 30, 8.4);
      g.fillStyle(0xffe45e, alpha * Math.min(1, glow + 0.25));
      g.fillEllipse(headX - 4, headY - 46, 16, 4.6);
      // Lava drips over the rim.
      line(g, [[headX - 16, headY - 41], [headX - 14, headY - 28]],
        3.6, 0xff8a2a, alpha * 0.9);
      line(g, [[headX + 17, headY - 41], [headX + 15, headY - 31]],
        3.2, 0xff8a2a, alpha * 0.85);
      // Smoke: three puffs cycling upward, drifting against facing.
      for (let i = 0; i < 3; i += 1) {
        const phase = (t * (0.32 + heat * 0.05) + i / 3) % 1;
        const px = headX - f * phase * 16 + Math.sin(t * 2 + i * 2.2) * 5;
        const py = headY - 54 - phase * 34;
        g.fillStyle(0x4a4250, alpha * 0.42 * (1 - phase));
        g.fillCircle(px, py, 7 + phase * 9);
      }
      // Sparks venting from the crater (more when hot / erupting).
      const sparks = erupt ? 9 : 4 + heat;
      for (let i = 0; i < sparks; i += 1) {
        const phase = (t * (erupt ? 1.5 : 0.8) + i * 0.37) % 1;
        const px = headX + Math.sin(i * 4.7) * (6 + phase * (erupt ? 30 : 15));
        const py = headY - 48 - phase * (erupt ? 62 : 34)
          + phase * phase * 22;
        g.fillStyle(i % 2 ? 0xffb03c : 0xff7a1f,
          alpha * 0.95 * (1 - phase));
        g.fillCircle(px, py, 2.8 - phase * 1.4);
      }
      if (erupt) {
        // Eruption jet: layered flame column out of the crater.
        for (let layer = 0; layer < 3; layer += 1) {
          const w = 15 - layer * 4.5;
          const h = 52 - layer * 11 + Math.sin(t * 17 + layer) * 7;
          g.fillStyle([0xc93a08, 0xff7a1f, 0xffd23c][layer],
            alpha * (0.55 + layer * 0.16));
          g.beginPath();
          g.moveTo(headX - w, headY - 42);
          g.lineTo(headX - w * 0.35, headY - 42 - h * 0.6);
          g.lineTo(headX + Math.sin(t * 13 + layer * 2) * 6, headY - 42 - h);
          g.lineTo(headX + w * 0.4, headY - 42 - h * 0.6);
          g.lineTo(headX + w, headY - 42);
          g.closePath();
          g.fillPath();
        }
      }
    } else if (id === 'nanami') {
      // Round goggle sunglasses, gold rims, lens glint.
      for (const off of [-9, 10]) {
        g.fillStyle(0x1c2733, alpha);
        g.fillCircle(headX + f * off, headY - 2, 8.6);
        g.lineStyle(2.6, 0xc9a24d, alpha);
        g.strokeCircle(headX + f * off, headY - 2, 8.6);
        line(g, [[headX + f * off - 4, headY - 7], [headX + f * off + 3, headY + 2]],
          2.2, 0x9fe8ff, alpha * 0.85);
      }
      line(g, [[headX - f * 1, headY - 4], [headX + f * 2, headY - 4]], 2.6, 0xc9a24d, alpha);
    } else if (id === 'higuruma') {
      // Tired face: heavy dark circles + droopy lids over the eyes.
      for (const off of [-9, 10]) {
        g.fillStyle(0x8a7a8e, alpha * 0.55);
        g.fillEllipse(headX + f * off, headY + 5, 15, 7.5);
        g.fillStyle(0x6e5e7a, alpha * 0.5);
        g.fillEllipse(headX + f * off, headY + 7.5, 11, 4.6);
        line(g, [[headX + f * off - 6, headY - 5], [headX + f * off + 6, headY - 4]],
          2.6, 0x2a2e38, alpha * 0.95);
      }
      // Faint gold scales glint above the head while sword is held.
      if (fighter.executionerSword) {
        const pulse = 0.65 + 0.35 * Math.sin(t * 9);
        line(g, [[headX - 20, headY - 34], [headX + 20, headY - 38]],
          2.6, 0xe8c85e, alpha * pulse);
        g.fillStyle(0xe8c85e, alpha * pulse);
        g.fillEllipse(headX - 20, headY - 26, 15, 6);
        g.fillEllipse(headX + 20, headY - 30, 15, 6);
      }
    } else if (id === 'mahito') {
      // Stitch seam crossing the whole face + neck, glowing faintly
      // as soul-form stacks build (reference look).
      const soul = (fighter.buffs?.statuses || [])
        .find((st) => st.statusId === 'soul-form')?.stackCount || 0;
      const seamGlow = 0.16 + soul * 0.15 + 0.08 * Math.sin(t * 6);
      line(g, [[headX - f * 14, headY + 1], [headX + f * 15, headY + 5]],
        4.6, 0x8fd8d2, alpha * seamGlow);
      line(g, [[headX - f * 14, headY + 1], [headX + f * 15, headY + 5]],
        2.4, p.marking, alpha * 0.95);
      for (let i = -2; i <= 2; i += 1) {
        const sx = headX + f * i * 6;
        const sy = headY + 3 + i * 0.8;
        line(g, [[sx, sy - 5], [sx, sy + 5]], 1.9, p.marking, alpha * 0.95);
      }
      line(g, [[headX - f * 7, headY + 19], [headX + f * 8, headY + 20]],
        2.2, p.marking, alpha * 0.9);
      for (let i = -1; i <= 1; i += 1) {
        line(g, [[headX + f * i * 5, headY + 16],
          [headX + f * i * 5, headY + 23]], 1.7, p.marking, alpha * 0.9);
      }
    } else if (id === 'kenjaku') {
      // Half topknot + THE forehead stitch line (his signature),
      // glowing faintly while he gathers a domain / vortex.
      const gathering = fighter.state === 'skill'
        && ['kenjaku-womb-profusion', 'kenjaku-gravity-collapse']
          .includes(fighter.skillId);
      const knotX = headX - f * 2;
      const knotY = headY - 27;
      g.fillStyle(p.hair, alpha);
      g.fillEllipse(knotX, knotY, 17, 14);
      g.fillStyle(p.hairShade, alpha * 0.8);
      g.fillEllipse(knotX + 3, knotY + 2, 12, 10);
      line(g, [[knotX - 6, knotY - 2], [knotX + 6, knotY - 4]],
        1.7, p.hairLight, alpha * 0.8);
      line(g, [[knotX, knotY + 6], [headX, headY - 17]],
        5, p.hair, alpha);
      if (gathering) {
        line(g, [[headX - 15, headY - 13], [headX + 15, headY - 13]],
          6.5, 0xc792ff, alpha * (0.3 + 0.2 * Math.sin(t * 12)));
      }
      line(g, [[headX - 15, headY - 13], [headX + 15, headY - 13]],
        2.8, 0x6e5a6e, alpha);
      for (let i = -3; i <= 3; i += 1) {
        line(g, [[headX + i * 4.5, headY - 16.5],
          [headX + i * 4.5, headY - 9.5]], 1.6, 0x6e5a6e, alpha);
      }
      // Small dark ear studs (reference).
      g.fillStyle(0x14161f, alpha);
      g.fillCircle(headX - f * 12, headY + 6, 2.2);
    } else if (id === 'kashimo') {
      // Reference look: two SMALL upright topknots like little
      // antennae, each bound with wrapped cord, mint-green hair.
      // No earring. Beast form: the knots sprout into curved amber
      // lightning horns with arcs jumping between the tips.
      const hornK = this._amberParts?.horns || 0;
      for (const side of [-1, 1]) {
        const bx = headX + side * 10;
        const by = headY - 20;
        const tipX = bx + side * 5;
        const tipY = by - 15;
        // Slim tapered knot leaning outward.
        poly(g, [
          [bx - 4.6, by + 3], [tipX - 2.6, tipY], [tipX + 2.8, tipY + 1],
          [bx + 4.6, by + 3],
        ], p.hair, alpha);
        poly(g, [
          [bx, by + 3], [tipX, tipY], [tipX + 2.8, tipY + 1],
          [bx + 4.6, by + 3],
        ], p.hairShade, alpha * 0.75);
        // Cord wraps around the knot.
        for (let i = 0; i < 3; i += 1) {
          const wy = by - 2 - i * 4.4;
          const wx = bx + side * (1.6 + i * 1.1);
          line(g, [[wx - 4.2, wy], [wx + 4.2, wy - 1.6]],
            1.9, 0x3f8a72, alpha);
        }
        g.fillStyle(p.hairLight, alpha);
        g.fillCircle(tipX, tipY + 1, 2.2);
        if (hornK > 0.02) {
          // Curved amber horn growing out of the knot, ringed
          // segments, electric edge, forked spark at the tip.
          const hx = tipX;
          const hy = tipY + 2;
          const len = 38 * hornK;
          const tx2 = hx + side * len * 0.4 - f * len * 0.34;
          const ty2 = hy - len;
          const mx = hx + side * len * 0.28 - f * len * 0.14;
          const my = hy - len * 0.55;
          poly(g, [
            [hx - 5.2 * hornK, hy + 2], [mx - 3.6 * hornK, my],
            [tx2, ty2], [mx + 4.4 * hornK, my + 3],
            [hx + 5.2 * hornK, hy + 2],
          ], 0xd98a1f, alpha * hornK);
          poly(g, [
            [hx, hy + 2], [mx, my], [tx2, ty2],
            [mx + 4.4 * hornK, my + 3], [hx + 5.2 * hornK, hy + 2],
          ], 0xb96f14, alpha * 0.8 * hornK);
          for (let i = 1; i <= 3; i += 1) {
            const k = i / 4;
            const rx = hx + (tx2 - hx) * k;
            const ry = hy + (ty2 - hy) * k;
            line(g, [[rx - 4.6 * hornK * (1 - k * 0.6), ry + 2],
              [rx + 4.6 * hornK * (1 - k * 0.6), ry - 1]],
              2, 0xffe14d, alpha * 0.75 * hornK);
          }
          line(g, [[hx - 3 * hornK, hy], [mx - 2 * hornK, my],
            [tx2, ty2]], 2.2, 0xffe14d, alpha * 0.9 * hornK);
          line(g, [[tx2, ty2], [tx2 + side * 11 * hornK, ty2 - 8 * hornK],
            [tx2 + side * 5 * hornK, ty2 - 3 * hornK],
            [tx2 + side * 15 * hornK, ty2 + 5 * hornK]],
            2.2, 0x9fe8ff, alpha * 0.9 * hornK);
        }
      }
      if (hornK > 0.5) {
        // Arc jumping between the two horn tips.
        const lx = headX - 15 - 13 * hornK;
        const rx = headX + 15 + 13 * hornK;
        const hy = headY - 52 * hornK - 12;
        g.lineStyle(2.2, 0xffe14d, alpha * 0.75 * hornK);
        g.beginPath();
        g.moveTo(lx, hy);
        g.lineTo(headX - 8, hy - 7 + Math.sin(t * 31) * 3);
        g.lineTo(headX + 4, hy + 3);
        g.lineTo(rx, hy);
        g.strokePath();
      }
    }
  }

  #arm(g, p, isSukuna, shoulder, elbow, hand, back, alpha, f, id) {
    const sleeve = back ? p.outfitShade : p.outfit;
    const skin = back ? p.skinShade : p.skin;
    if (id === 'toji') {
      // Black tight short sleeve ending mid-bicep, then a huge bare
      // forearm; veins pop during 狩猎.
      const cuffX = shoulder.x + (elbow.x - shoulder.x) * 0.52;
      const cuffY = shoulder.y + (elbow.y - shoulder.y) * 0.52;
      segment(g, shoulder.x, shoulder.y, cuffX, cuffY, 24, 19, sleeve, alpha);
      line(g, [[cuffX - 7, cuffY - 5], [cuffX + 7, cuffY + 5]],
        3, 0x2c3140, alpha);
      segment(g, cuffX, cuffY, elbow.x, elbow.y, 17, 14, skin, alpha);
      segment(g, elbow.x, elbow.y, hand.x, hand.y, 14, 10.5, skin, alpha);
      line(g, [[cuffX + f * 3, cuffY + 3], [elbow.x + f * 3, elbow.y + 2],
        [hand.x - f * 2, hand.y - 2]], 2, p.skinShade, alpha * 0.8);
      g.fillStyle(p.skin, alpha);
      g.fillEllipse(hand.x, hand.y, 16, 14);
      line(g, [[hand.x - f * 5, hand.y - 3], [hand.x + f * 6, hand.y - 3]],
        2, p.skinShade, alpha * 0.8);
      return;
    }
    if (id === 'mahito') {
      // Reference sleeves are uneven: the front arm's black checkered
      // sleeve ends above the elbow, leaving a bare stitched forearm;
      // the back arm keeps a longer loose sleeve. Hands end in long
      // restless fingers, never a plain fist ellipse.
      if (back) {
        segment(g, shoulder.x, shoulder.y, elbow.x, elbow.y, 20, 14, sleeve, alpha);
        const cuffX = elbow.x + (hand.x - elbow.x) * 0.42;
        const cuffY = elbow.y + (hand.y - elbow.y) * 0.42;
        segment(g, elbow.x, elbow.y, cuffX, cuffY, 14, 11, sleeve, alpha);
        segment(g, cuffX, cuffY, hand.x, hand.y, 9.5, 7.5, skin, alpha);
        line(g, [[cuffX - 5, cuffY - 4], [cuffX + 5, cuffY + 4]],
          2.2, 0x46506b, alpha);
      } else {
        const cuffX = shoulder.x + (elbow.x - shoulder.x) * 0.58;
        const cuffY = shoulder.y + (elbow.y - shoulder.y) * 0.58;
        segment(g, shoulder.x, shoulder.y, cuffX, cuffY, 21, 15, sleeve, alpha);
        segment(g, cuffX, cuffY, elbow.x, elbow.y, 11, 9.5, skin, alpha);
        segment(g, elbow.x, elbow.y, hand.x, hand.y, 9.5, 7.5, skin, alpha);
        line(g, [[cuffX - 6, cuffY - 4], [cuffX + 6, cuffY + 4]],
          2.4, 0x46506b, alpha);
      }
      // Stitch seam circling the forearm.
      const mx = elbow.x + (hand.x - elbow.x) * 0.55;
      const my = elbow.y + (hand.y - elbow.y) * 0.55;
      line(g, [[mx - 5, my - 4], [mx + 5, my + 4]], 2.4, p.marking, alpha * 0.9);
      for (const off of [-3, 0, 3]) {
        line(g, [[mx + off - 2, my + off - 4], [mx + off + 2, my + off + 4]],
          1.5, p.marking, alpha * 0.85);
      }
      g.fillStyle(p.skin, alpha);
      g.fillEllipse(hand.x, hand.y, 14, 12);
      for (let i = -2; i <= 2; i += 1) {
        line(g, [[hand.x + f * 4, hand.y + i * 3.2],
          [hand.x + f * (15 - Math.abs(i) * 1.6), hand.y + i * 5.4]],
          3, p.skin, alpha);
      }
      return;
    }
    if (id === 'kenjaku') {
      // Very wide navy monk sleeve: a hanging bell of cloth from
      // shoulder to wrist, cuff opening dark, hand emerging with
      // long conducting fingers. The sleeve IS the silhouette.
      const swayX = (hand.x - shoulder.x) * 0.18;
      poly(g, [
        [shoulder.x - f * 11, shoulder.y - 7],
        [shoulder.x + f * 13, shoulder.y - 5],
        [elbow.x + f * 19, elbow.y + 18],
        [hand.x + f * 12, hand.y + 17],
        [hand.x - f * 14, hand.y + 22],
        [elbow.x - f * 6 + swayX, elbow.y + 46],
        [elbow.x - f * 17 + swayX, elbow.y + 30],
        [shoulder.x - f * 16, shoulder.y + 18],
      ], sleeve, alpha);
      poly(g, [
        [shoulder.x + f * 3, shoulder.y - 5],
        [shoulder.x + f * 11, shoulder.y - 4],
        [elbow.x + f * 15, elbow.y + 16],
        [hand.x + f * 9, hand.y + 15],
        [hand.x - f * 1, hand.y + 10],
        [elbow.x + f * 2, elbow.y + 8],
      ], p.outfitDark, alpha * 0.55);
      line(g, [[shoulder.x - f * 6, shoulder.y + 8],
        [elbow.x - f * 8 + swayX, elbow.y + 22]], 2, 0x454e6e, alpha * 0.9);
      line(g, [[shoulder.x + f * 6, shoulder.y + 6],
        [hand.x - f * 5, hand.y + 15]], 2, 0x454e6e, alpha * 0.8);
      // Dark cuff mouth the hand emerges from.
      g.fillStyle(0x0a0d1e, alpha);
      g.fillEllipse(hand.x - f * 3, hand.y + 7, 19, 13);
      line(g, [[hand.x - f * 11, hand.y + 16], [hand.x + f * 8, hand.y + 13]],
        2.6, 0x454e6e, alpha);
      // Forearm stub + hand with long fingers.
      segment(g, elbow.x, elbow.y, hand.x, hand.y, 10, 8, skin, alpha);
      g.fillStyle(p.skin, alpha);
      g.fillEllipse(hand.x, hand.y, 14, 12);
      for (let i = -2; i <= 2; i += 1) {
        line(g, [[hand.x + f * 4, hand.y + i * 3],
          [hand.x + f * (14 - Math.abs(i) * 1.8), hand.y + i * 5]],
          2.8, p.skin, alpha);
      }
      return;
    }
    if (id === 'kashimo') {
      // Wide loose white sleeve gathered at the elbow cuff, then a
      // white bandage-wrapped forearm (reference look).
      segment(g, shoulder.x, shoulder.y, elbow.x, elbow.y, 21, 13, sleeve, alpha);
      segment(g, elbow.x, elbow.y, hand.x, hand.y, 10.5, 8, 0xf4f1e8, alpha);
      for (const fr of [0.22, 0.45, 0.68, 0.88]) {
        const wx = elbow.x + (hand.x - elbow.x) * fr;
        const wy = elbow.y + (hand.y - elbow.y) * fr;
        line(g, [[wx - 4.6, wy - 3.4], [wx + 4.6, wy + 3.4]],
          2, 0xb8b2c4, alpha);
      }
      // Beast form: amber shell plates over the bandaged forearm,
      // elbow spike — the bandages still peek through the seams.
      const sh = this._amberParts?.shell || 0;
      if (sh > 0.02) {
        for (let i = 0; i < 3; i += 1) {
          const a = 0.08 + i * 0.3;
          const b = a + 0.26;
          const ax = elbow.x + (hand.x - elbow.x) * a;
          const ay = elbow.y + (hand.y - elbow.y) * a;
          const bx = elbow.x + (hand.x - elbow.x) * b;
          const by = elbow.y + (hand.y - elbow.y) * b;
          segment(g, ax, ay, bx, by, 13.5 * sh + 2, 12 * sh + 2,
            i % 2 ? 0xb96f14 : 0xd98a1f, alpha * sh);
          line(g, [[bx - 5, by - 4], [bx + 5, by + 4]],
            2, 0xffe14d, alpha * 0.7 * sh);
        }
        poly(g, [
          [elbow.x - f * 4, elbow.y - 6],
          [elbow.x - f * (16 * sh + 4), elbow.y - 16 * sh - 4],
          [elbow.x + f * 3, elbow.y + 2],
        ], 0xffb03c, alpha * sh);
      }
    } else {
      segment(g, shoulder.x, shoulder.y, elbow.x, elbow.y, 17, 12, sleeve, alpha);
      segment(g, elbow.x, elbow.y, hand.x, hand.y, 11, 8,
        isSukuna ? skin : sleeve, alpha);
    }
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
    // Beast claws: three curved amber blades off each hand, electric
    // edge, grown by the claws part amount. Both hands, every state.
    if (id === 'kashimo') {
      const cl = this._amberParts?.claws || 0;
      if (cl > 0.02) {
        for (let i = -1; i <= 1; i += 1) {
          const len = (26 - Math.abs(i) * 5) * cl;
          const bx = hand.x + f * 6;
          const by = hand.y + i * 5.5;
          poly(g, [
            [bx, by - 3.4], [bx + f * len * 0.62, by + i * 4 - 2.4],
            [bx + f * len, by + i * 7 + 3.4],
            [bx + f * len * 0.5, by + i * 3 + 3],
            [bx, by + 3.4],
          ], 0xd98a1f, alpha * cl);
          line(g, [[bx + f * 2, by - 1.6],
            [bx + f * len * 0.66, by + i * 4 - 0.6],
            [bx + f * len, by + i * 7 + 3.4]],
            1.9, 0xffe14d, alpha * 0.9 * cl);
        }
        g.fillStyle(0xffe14d, alpha * 0.35 * cl);
        g.fillCircle(hand.x + f * 8, hand.y, 9 * cl);
      }
    }
  }

  #leg(g, p, hip, knee, foot, back, alpha, f, id) {
    const pants = back ? p.pantsShade : p.pants;
    if (id === 'toji') {
      // Grey-white baggy martial pants, wide folds, gathered ankle,
      // black cloth shoe.
      poly(g, [
        [hip.x - 15, hip.y - 4], [hip.x + 15, hip.y - 4],
        [knee.x + f * 17, knee.y + 4], [foot.x + f * 13, foot.y - 12],
        [foot.x - f * 13, foot.y - 12], [knee.x - f * 17, knee.y + 4],
      ], pants, alpha);
      poly(g, [
        [hip.x + f * 4, hip.y - 4], [hip.x + 15, hip.y - 4],
        [knee.x + f * 17, knee.y + 4], [foot.x + f * 13, foot.y - 12],
        [foot.x + f * 3, foot.y - 12],
      ], p.pantsShade, alpha * 0.75);
      for (const off of [-9, 0, 9]) {
        line(g, [[hip.x + off, hip.y + 3],
          [foot.x + off * 1.2, foot.y - 14]], 2, 0x9aa0ae, alpha * 0.9);
      }
      line(g, [[foot.x - f * 13, foot.y - 13], [foot.x + f * 13, foot.y - 13]],
        3, 0x8f94a2, alpha);
      poly(g, [
        [foot.x - f * 9, foot.y - 12], [foot.x + f * 8, foot.y - 11],
        [foot.x + f * 18, foot.y - 3], [foot.x + f * 18, foot.y],
        [foot.x - f * 10, foot.y],
      ], p.shoe, alpha);
      line(g, [[foot.x - f * 10, foot.y - 1], [foot.x + f * 18, foot.y - 1]],
        2.4, 0x3c4454, alpha);
      return;
    }
    if (id === 'mahito') {
      // Slim black trousers on long legs, white shoes (palette).
      segment(g, hip.x, hip.y, knee.x, knee.y, 16, 11, pants, alpha);
      segment(g, knee.x, knee.y, foot.x, foot.y - 7, 10.5, 8, pants, alpha);
      line(g, [[(hip.x + knee.x) / 2 + f * 3, (hip.y + knee.y) / 2],
        [knee.x + f * 2, knee.y - 5]], 1.8, 0x46506b, alpha * 0.8);
      line(g, [[knee.x - 4, knee.y + 8], [knee.x + 4, knee.y + 12]],
        1.7, p.marking, alpha * 0.65);
    } else if (id === 'kenjaku') {
      // Wide pleated hakama legs flaring to the ankle, white tabi
      // socks, red-strapped zori sandals (reference look).
      poly(g, [
        [hip.x - 13, hip.y - 4], [hip.x + 13, hip.y - 4],
        [knee.x + f * 15, knee.y + 6], [foot.x + f * 13, foot.y - 13],
        [foot.x - f * 13, foot.y - 13], [knee.x - f * 15, knee.y + 6],
      ], pants, alpha);
      poly(g, [
        [hip.x + f * 3, hip.y - 4], [hip.x + 13, hip.y - 4],
        [knee.x + f * 15, knee.y + 6], [foot.x + f * 13, foot.y - 13],
        [foot.x + f * 2, foot.y - 13],
      ], p.pantsShade, alpha * 0.7);
      for (const off of [-8, 0, 8]) {
        line(g, [[hip.x + off, hip.y + 2],
          [foot.x + off * 1.25, foot.y - 15]], 1.9, 0x454e6e, alpha * 0.9);
      }
      line(g, [[foot.x - f * 13, foot.y - 14], [foot.x + f * 13, foot.y - 14]],
        2.6, 0x454e6e, alpha);
      // White tabi + zori sole with red thong straps.
      poly(g, [
        [foot.x - f * 8, foot.y - 13], [foot.x + f * 8, foot.y - 13],
        [foot.x + f * 16, foot.y - 3], [foot.x - f * 9, foot.y - 3],
      ], 0xf0ead8, alpha);
      poly(g, [
        [foot.x - f * 11, foot.y - 4], [foot.x + f * 18, foot.y - 4],
        [foot.x + f * 18, foot.y], [foot.x - f * 11, foot.y],
      ], 0xc9b995, alpha);
      line(g, [[foot.x - f * 11, foot.y - 1], [foot.x + f * 18, foot.y - 1]],
        2, 0x8a6a48, alpha);
      line(g, [[foot.x + f * 12, foot.y - 5], [foot.x + f * 1, foot.y - 12]],
        3, 0xb8322e, alpha);
      line(g, [[foot.x + f * 12, foot.y - 5], [foot.x - f * 7, foot.y - 9]],
        3, 0xb8322e, alpha);
      g.fillStyle(0xb8322e, alpha);
      g.fillCircle(foot.x + f * 12, foot.y - 5, 2.6);
      return;
    } else if (id === 'kashimo') {
      // Loose white cropped pants gathered below the knee, white
      // bandage-wrapped calf, grey short boot (reference look).
      segment(g, hip.x, hip.y, knee.x, knee.y, 21, 14, pants, alpha);
      const cuffX = knee.x + (foot.x - knee.x) * 0.3;
      const cuffY = knee.y + (foot.y - 6 - knee.y) * 0.3;
      segment(g, knee.x, knee.y, cuffX, cuffY, 14, 11, pants, alpha);
      line(g, [[cuffX - 6, cuffY - 2], [cuffX + 6, cuffY + 2]],
        2.6, p.pantsShade, alpha);
      segment(g, cuffX, cuffY, foot.x, foot.y - 7, 10, 8.4, 0xf4f1e8, alpha);
      for (const fr of [0.25, 0.5, 0.75]) {
        const wx = cuffX + (foot.x - cuffX) * fr;
        const wy = cuffY + (foot.y - 7 - cuffY) * fr;
        line(g, [[wx - 4.4, wy - 3], [wx + 4.4, wy + 3]],
          2, 0xb8b2c4, alpha);
      }
      // Beast form: amber shin shell over the bandages + knee spike.
      const sh = this._amberParts?.shell || 0;
      if (sh > 0.02) {
        segment(g, cuffX, cuffY, foot.x, foot.y - 8,
          13 * sh + 2, 10.5 * sh + 2, 0xd98a1f, alpha * sh);
        segment(g, cuffX + f * 2, cuffY + 4, foot.x + f * 2, foot.y - 10,
          6 * sh + 1, 4.5 * sh + 1, 0xffb03c, alpha * 0.8 * sh);
        line(g, [[cuffX - 5, cuffY + 8], [foot.x - 4, foot.y - 12]],
          2, 0xffe14d, alpha * 0.7 * sh);
        poly(g, [
          [knee.x + f * 5, knee.y - 6],
          [knee.x + f * (17 * sh + 5), knee.y - 13 * sh - 3],
          [knee.x + f * 7, knee.y + 5],
        ], 0xffb03c, alpha * sh);
      }
    } else {
      segment(g, hip.x, hip.y, knee.x, knee.y, 19, 13, pants, alpha);
      segment(g, knee.x, knee.y, foot.x, foot.y - 6, 12, 9, pants, alpha);
    }
    line(g, [[(hip.x + knee.x) / 2 + 3, (hip.y + knee.y) / 2],
      [knee.x + 2, knee.y - 4]], 2, p.pantsShade, alpha * 0.9);
    poly(g, [
      [foot.x - f * 9, foot.y - 9], [foot.x + f * 8, foot.y - 8],
      [foot.x + f * 17, foot.y - 2], [foot.x + f * 17, foot.y],
      [foot.x - f * 10, foot.y],
    ], p.shoe, alpha);
    line(g, [[foot.x - f * 10, foot.y - 1], [foot.x + f * 17, foot.y - 1]],
      2.4, 0x000000, alpha * 0.55);
    // Beast toe claws raking out of the boot front.
    if (id === 'kashimo') {
      const cl = this._amberParts?.claws || 0;
      if (cl > 0.02) {
        for (let i = 0; i < 3; i += 1) {
          const bx = foot.x + f * (13 + i * 2);
          const by = foot.y - 5 + i * 2.2;
          poly(g, [
            [bx, by - 2.4], [bx + f * 15 * cl, by + 2.6],
            [bx - f * 2, by + 3.2],
          ], 0xd98a1f, alpha * cl);
          line(g, [[bx, by - 1.4], [bx + f * 15 * cl, by + 2.6]],
            1.6, 0xffe14d, alpha * 0.85 * cl);
        }
      }
    }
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
    } else if (fighter.characterId === 'toji') {
      // Black tight short-sleeve tee stretched over the huge chest:
      // pec shelf, ab grid and obliques show through the fabric.
      poly(g, [
        [shoulderX - 23, shoulderY - 6], [shoulderX + 23, shoulderY - 6],
        [x + 17, hipY + 12], [x - 17, hipY + 12],
      ], p.outfit, alpha);
      poly(g, [
        [shoulderX + f * 4, shoulderY - 6], [shoulderX + f * 23, shoulderY - 6],
        [x + f * 17, hipY + 12], [x + f * 4, hipY + 12],
      ], p.outfitShade, alpha * 0.8);
      // Collar + trap slope.
      poly(g, [
        [shoulderX - 10, shoulderY - 13], [shoulderX + 11, shoulderY - 13],
        [shoulderX + 14, shoulderY - 4], [shoulderX - 13, shoulderY - 4],
      ], 0x23262e, alpha);
      line(g, [[shoulderX - 10, shoulderY - 13], [shoulderX + 11, shoulderY - 13]],
        2.4, 0x3c4454, alpha);
      // Pec lines + centre seam.
      line(g, [[shoulderX - 19, shoulderY + 9],
        [shoulderX - f * 2, shoulderY + 15],
        [shoulderX + 19, shoulderY + 9]], 2.6, 0x454a58, alpha);
      line(g, [[shoulderX + f * 1, shoulderY + 14], [x + f * 1, hipY + 8]],
        2.2, 0x3a3f4c, alpha);
      // Ab grid.
      for (const dy of [24, 34, 44]) {
        line(g, [[shoulderX - 12 + dy * 0.06, shoulderY + dy],
          [shoulderX + 13 - dy * 0.06, shoulderY + dy]],
          2, 0x3a3f4c, alpha * 0.95);
      }
      line(g, [[shoulderX - 11, shoulderY + 18], [x - 9, hipY + 6]],
        1.9, 0x323744, alpha);
      line(g, [[shoulderX + 12, shoulderY + 18], [x + 10, hipY + 6]],
        1.9, 0x323744, alpha);
      // Fabric sheen over the chest.
      line(g, [[shoulderX - 16, shoulderY + 2], [shoulderX - 6, shoulderY + 12]],
        3, 0x4a5164, alpha * 0.7);
    } else if (fighter.characterId === 'yuji') {
      // Yuji: dark uniform jacket, red hood, zipper, kangaroo pocket.
      poly(g, [
        [shoulderX - 19, shoulderY - 4], [shoulderX + 19, shoulderY - 4],
        [x + 16, hipY + 12], [x - 16, hipY + 12],
      ], p.outfit, alpha);
      poly(g, [
        [shoulderX - 13, shoulderY - 12], [shoulderX + 13, shoulderY - 12],
        [shoulderX + 16, shoulderY - 1], [shoulderX - 16, shoulderY - 1],
      ], 0xc23b2e, alpha); // red hood collar
      line(g, [[shoulderX + f * 2, shoulderY - 2], [x + f * 2, hipY + 10]], 2.6, 0xd8dee8, alpha);
      poly(g, [[x - 11, hipY - 6], [x + 11, hipY - 6], [x + 13, hipY + 8], [x - 13, hipY + 8]], p.outfitShade, alpha * 0.9);
      line(g, [[x - 11, hipY - 6], [x + 11, hipY - 6]], 2.2, 0xc23b2e, alpha * 0.8);
    } else if (fighter.characterId === 'yuta') {
      // Yuta: white high-collar jacket, center zipper, flared hem that
      // sways against his movement, dark belt.
      const hem = Math.sin(t * 4.2 + fighter.slot) * 2.4
        - Math.max(-6, Math.min(6, (fighter.vx || 0) * 0.7));
      poly(g, [
        [shoulderX - 19, shoulderY - 5], [shoulderX + 19, shoulderY - 5],
        [x + 20 + hem, hipY + 13], [x - 20 + hem, hipY + 13],
      ], p.outfit, alpha);
      poly(g, [
        [shoulderX + f * 3, shoulderY - 5], [shoulderX + f * 19, shoulderY - 5],
        [x + f * 20 + hem, hipY + 13], [x + f * 3 + hem * 0.5, hipY + 13],
      ], p.outfitShade, alpha * 0.55);
      // High collar standing up around the neck.
      poly(g, [
        [shoulderX - 12, shoulderY - 19], [shoulderX + 13, shoulderY - 19],
        [shoulderX + 15, shoulderY - 4], [shoulderX - 14, shoulderY - 4],
      ], 0xffffff, alpha);
      poly(g, [
        [shoulderX + f * 4, shoulderY - 19], [shoulderX + f * 13, shoulderY - 19],
        [shoulderX + f * 15, shoulderY - 4], [shoulderX + f * 4, shoulderY - 4],
      ], p.outfitShade, alpha * 0.7);
      line(g, [[shoulderX - 12, shoulderY - 19], [shoulderX + 13, shoulderY - 19]],
        2.2, 0x9fe0ff, alpha * 0.75);
      // Zipper + pull tab, chest seam, hem stitching.
      line(g, [[shoulderX + f * 2, shoulderY - 16], [x + f * 2 + hem * 0.4, hipY + 11]],
        2.6, 0x7e93a8, alpha);
      g.fillStyle(0xc9a24d, alpha);
      g.fillRect(shoulderX + f * 2 - 2, shoulderY - 12, 4, 7);
      line(g, [[shoulderX - 14, shoulderY + 14], [x - 12 + hem * 0.6, hipY + 12]],
        1.7, p.outfitShade, alpha);
      line(g, [[shoulderX + 15, shoulderY + 16], [x + 14 + hem * 0.6, hipY + 12]],
        1.7, p.outfitShade, alpha);
      poly(g, [[x - 15, hipY + 3], [x + 15, hipY + 3],
        [x + 15, hipY + 11], [x - 15, hipY + 11]], 0x23262e, alpha);
      g.fillStyle(0xc9a24d, alpha);
      g.fillRect(x - 4, hipY + 4.5, 8, 5);
    } else if (fighter.characterId === 'jogo') {
      // Jogo: wide cream robe over a spotted bare chest, rope belt,
      // lava cracks glowing through the skin when heat is stacked.
      const heat = (fighter.buffs?.statuses || [])
        .find((s) => s.statusId === 'heat')?.stackCount || 0;
      poly(g, [
        [shoulderX - 26, shoulderY - 5], [shoulderX + 26, shoulderY - 5],
        [x + 25, hipY + 13], [x - 25, hipY + 13],
      ], p.outfit, alpha);
      poly(g, [
        [shoulderX - 10, shoulderY - 4], [shoulderX + 12, shoulderY - 4],
        [x + 10, hipY + 12], [x - 8, hipY + 12],
      ], p.skin, alpha);
      poly(g, [
        [shoulderX + f * 12, shoulderY - 5], [shoulderX + f * 24, shoulderY - 5],
        [x + f * 21, hipY + 13], [x + f * 10, hipY + 13],
      ], p.outfitShade, alpha * 0.8);
      line(g, [[shoulderX - 12, shoulderY - 2], [x - 9, hipY + 11]],
        3.4, p.outfitDark, alpha);
      line(g, [[shoulderX + 14, shoulderY - 2], [x + 11, hipY + 11]],
        3.4, p.outfitDark, alpha);
      for (const [sx, sy, sr] of [[-17, 12, 3.6], [18, 20, 3.2],
        [-14, 30, 2.8], [3, 16, 2.6], [-3, 32, 2.4]]) {
        g.fillStyle(0xa8733f, alpha * 0.8);
        g.fillCircle(shoulderX + sx, shoulderY + sy, sr);
      }
      if (heat > 0) {
        line(g, [[shoulderX + 1, shoulderY + 4], [shoulderX - 3, shoulderY + 18],
          [shoulderX + 2, shoulderY + 32]],
          2.6, 0xff7a1f, alpha * (0.45 + heat * 0.11));
      }
      poly(g, [[x - 19, hipY + 4], [x + 19, hipY + 4],
        [x + 18, hipY + 13], [x - 18, hipY + 13]], p.outfitDark, alpha);
      line(g, [[x - 19, hipY + 8.5], [x + 19, hipY + 8.5]],
        2.4, 0xa8733f, alpha);
      g.fillStyle(0x54382a, alpha);
      g.fillCircle(x + f * 6, hipY + 9, 4);
    } else if (fighter.characterId === 'kashimo') {
      // Kashimo (reference look): white high-collar loose top with a
      // stacked collar, cloth sash wrapped around the waist, wide
      // sleeves gathered at the cuff. Beast form adds glowing
      // electric veins crawling over the white cloth.
      const beast = (fighter.buffs?.statuses || [])
        .some((st) => st.statusId === 'attack-up');
      const hem = Math.sin(t * 5.4 + fighter.slot) * 2.6
        - Math.max(-7, Math.min(7, (fighter.vx || 0) * 0.8));
      // Loose white top, wider than the waist, hem swaying.
      poly(g, [
        [shoulderX - 22, shoulderY - 5], [shoulderX + 22, shoulderY - 5],
        [x + 20 + hem, hipY + 13], [x - 20 + hem, hipY + 13],
      ], p.outfit, alpha);
      poly(g, [
        [shoulderX + f * 8, shoulderY - 5], [shoulderX + f * 22, shoulderY - 5],
        [x + f * 20 + hem, hipY + 13], [x + f * 7, hipY + 13],
      ], p.outfitShade, alpha * 0.65);
      // Cloth folds.
      line(g, [[shoulderX - 14, shoulderY + 6], [x - 12 + hem * 0.6, hipY + 10]],
        1.9, p.outfitShade, alpha);
      line(g, [[shoulderX + 15, shoulderY + 8], [x + 13 + hem * 0.6, hipY + 10]],
        1.9, p.outfitShade, alpha);
      line(g, [[shoulderX - 6, shoulderY + 18], [x - 4 + hem * 0.5, hipY + 8]],
        1.6, p.outfitShade, alpha * 0.8);
      // Stacked high collar. In beast form it drops to the neck so
      // chin/jaw stay visible (it used to swallow the lower face).
      const collarTop = shoulderY - 20 + (this._amber || 0) * 11;
      poly(g, [
        [shoulderX - 13, collarTop], [shoulderX + 14, collarTop],
        [shoulderX + 16, shoulderY - 4], [shoulderX - 15, shoulderY - 4],
      ], 0xf7f5ef, alpha);
      poly(g, [
        [shoulderX + f * 5, collarTop], [shoulderX + f * 14, collarTop],
        [shoulderX + f * 16, shoulderY - 4], [shoulderX + f * 5, shoulderY - 4],
      ], p.outfitShade, alpha * 0.6);
      line(g, [[shoulderX - 13, collarTop], [shoulderX + 14, collarTop]],
        2.4, p.outfitDark, alpha * 0.8);
      line(g, [[shoulderX - 14, collarTop + 7], [shoulderX + 15, collarTop + 7]],
        2, p.outfitShade, alpha);
      line(g, [[shoulderX - 15, shoulderY - 7], [shoulderX + 16, shoulderY - 7]],
        2, p.outfitShade, alpha);
      if (beast || this._amber > 0.02) {
        // Amber shell plates growing OVER the white top (the white
        // collar and sash stay visible — he is still Kashimo):
        // chest plate, segmented abdomen, shoulder pauldrons, all
        // seamed with electric veins.
        const sh = this._amberParts?.shell || 0;
        if (sh > 0.02) {
          const grow = (v) => v * sh;
          // Chest plate.
          poly(g, [
            [shoulderX - grow(17), shoulderY + 1],
            [shoulderX + grow(18), shoulderY + 1],
            [shoulderX + grow(14), shoulderY + grow(24)],
            [shoulderX + grow(3), shoulderY + grow(31)],
            [shoulderX - grow(11), shoulderY + grow(25)],
          ], 0xd98a1f, alpha * sh);
          poly(g, [
            [shoulderX + f * grow(2), shoulderY + 1],
            [shoulderX + grow(18), shoulderY + 1],
            [shoulderX + grow(14), shoulderY + grow(24)],
            [shoulderX + f * grow(3), shoulderY + grow(31)],
          ], 0xb96f14, alpha * 0.75 * sh);
          // Amber core in the chest.
          g.fillStyle(0xffe14d, alpha * (0.55 + 0.3 * Math.sin(t * 13)) * sh);
          g.fillEllipse(shoulderX + f * 2, shoulderY + grow(14),
            grow(13), grow(17));
          g.fillStyle(0xffffff, alpha * 0.9 * sh);
          g.fillCircle(shoulderX + f * 2, shoulderY + grow(14), grow(3.4));
          // Segmented abdomen plates down to the sash.
          for (let i = 0; i < 3; i += 1) {
            const py = shoulderY + grow(30 + i * 9);
            const pw = grow(13 - i * 1.6);
            poly(g, [
              [x - pw, py], [x + pw, py],
              [x + pw * 0.82, py + grow(8)], [x - pw * 0.82, py + grow(8)],
            ], i % 2 ? 0xb96f14 : 0xd98a1f, alpha * sh);
            line(g, [[x - pw, py + grow(8)], [x + pw * 0.82, py + grow(8)]],
              2, 0xffe14d, alpha * 0.7 * sh);
          }
          // Shoulder pauldrons with a back spike each.
          for (const side of [-1, 1]) {
            const sx = shoulderX + side * grow(19);
            poly(g, [
              [sx - side * grow(9), shoulderY - grow(6)],
              [sx + side * grow(8), shoulderY - grow(3)],
              [sx + side * grow(11), shoulderY + grow(11)],
              [sx - side * grow(4), shoulderY + grow(14)],
              [sx - side * grow(11), shoulderY + grow(5)],
            ], side === f ? 0xd98a1f : 0xb96f14, alpha * sh);
            poly(g, [
              [sx - side * grow(2), shoulderY - grow(5)],
              [sx - side * grow(12), shoulderY - grow(19)],
              [sx + side * grow(5), shoulderY - grow(6)],
            ], 0xffb03c, alpha * sh);
            line(g, [[sx - side * grow(8), shoulderY + grow(4)],
              [sx + side * grow(9), shoulderY + grow(7)]],
              2, 0xffe14d, alpha * 0.75 * sh);
          }
        }
        line(g, [[shoulderX + 1, shoulderY + 2], [shoulderX - 5, shoulderY + 16],
          [shoulderX + 3, shoulderY + 30]],
          2.4, 0xffe14d, alpha * (0.7 + 0.3 * Math.sin(t * 17)));
        line(g, [[shoulderX - 4, shoulderY + 10], [shoulderX - 12, shoulderY + 22]],
          1.9, 0x9fe8ff, alpha * 0.8);
        line(g, [[shoulderX + 6, shoulderY + 12], [shoulderX + 14, shoulderY + 24]],
          1.9, 0x9fe8ff, alpha * 0.8);
      }
      // Waist cloth wrap: layered sash bands with a side knot.
      poly(g, [[x - 18, hipY + 2], [x + 18, hipY + 2],
        [x + 17, hipY + 13], [x - 17, hipY + 13]], p.outfitShade, alpha);
      line(g, [[x - 18, hipY + 6], [x + 18, hipY + 6]], 2, p.outfitDark, alpha * 0.8);
      line(g, [[x - 17, hipY + 10], [x + 17, hipY + 10]], 2, p.outfitDark, alpha * 0.8);
      g.fillStyle(p.outfitDark, alpha);
      g.fillCircle(x + f * 13, hipY + 8, 3.6);
    } else if (fighter.characterId === 'mahito') {
      // Reference top: loose black checkered shirt, wide body,
      // uneven hem, one shoulder slipping. The tied hair bundle
      // hangs over his chest; soul stacks light the stitch seams
      // crawling across the cloth.
      const soul = (fighter.buffs?.statuses || [])
        .find((st) => st.statusId === 'soul-form')?.stackCount || 0;
      const hem = Math.sin(t * 3.8 + fighter.slot) * 3
        - Math.max(-7, Math.min(7, (fighter.vx || 0) * 0.8));
      const warp = fighter.state === 'attack'
        && fighter.attackId === 'ground3' ? 10 : 0;
      poly(g, [
        [shoulderX - 23, shoulderY - 7], [shoulderX + 22, shoulderY - 5],
        [x + 21 + hem + f * warp, hipY + 15], [x - 19 + hem, hipY + 11],
      ], p.outfit, alpha);
      poly(g, [
        [shoulderX + f * 7, shoulderY - 6], [shoulderX + f * 22, shoulderY - 5],
        [x + f * 21 + hem + f * warp, hipY + 15], [x + f * 6 + hem, hipY + 13],
      ], p.outfitShade, alpha * 0.55);
      // Checkered grid clipped loosely to the shirt body.
      for (let i = -2; i <= 2; i += 1) {
        line(g, [[shoulderX + i * 10, shoulderY - 5],
          [x + i * 9 + hem, hipY + 13]],
          1.7, 0x556284, alpha * 0.9);
      }
      for (let i = 0; i < 4; i += 1) {
        const wy = shoulderY + 8 + i * 13;
        line(g, [[shoulderX - 21 + i, wy],
          [shoulderX + 20 + f * warp * (i / 3), wy + 2]],
          1.7, 0x556284, alpha * 0.85);
      }
      // Slipped collar + neck stitch showing above it.
      poly(g, [
        [shoulderX - 13, shoulderY - 13], [shoulderX + 14, shoulderY - 10],
        [shoulderX + 16, shoulderY - 2], [shoulderX - 15, shoulderY - 3],
      ], p.outfitDark, alpha);
      line(g, [[shoulderX - 13, shoulderY - 13],
        [shoulderX + 14, shoulderY - 10]], 2.2, 0x46506b, alpha);
      // Stitch seams across the shirt, glowing with soul stacks.
      const seamA = alpha * (0.35 + soul * 0.13
        + 0.08 * Math.sin(t * (5 + soul)));
      line(g, [[shoulderX - 17, shoulderY + 17],
        [x + 15 + hem, hipY - 2]], 2.3, 0x8fd8d2, seamA);
      for (let i = 0; i < 5; i += 1) {
        const sx = shoulderX - 12 + i * 7;
        const sy = shoulderY + 20 + i * 5;
        line(g, [[sx, sy - 4], [sx, sy + 4]], 1.7, p.marking, alpha * 0.8);
      }
      // Tied grey-blue hair bundle hanging over the chest, swaying
      // against his movement (signature silhouette from the ref).
      const bundleX = shoulderX + f * 3 - hem * 0.7;
      const bundleTop = shoulderY + 2;
      const bundleTipY = hipY + 3 + Math.sin(t * 3.1) * 2.5;
      poly(g, [
        [bundleX - 6.5, bundleTop], [bundleX + 6.5, bundleTop],
        [bundleX + 5, bundleTipY - 15], [bundleX, bundleTipY],
        [bundleX - 5, bundleTipY - 15],
      ], p.hair, alpha);
      poly(g, [
        [bundleX, bundleTop], [bundleX + 6.5, bundleTop],
        [bundleX + 5, bundleTipY - 15], [bundleX, bundleTipY],
      ], p.hairShade, alpha * 0.7);
      line(g, [[bundleX - 3, bundleTop + 7],
        [bundleX - 2, bundleTipY - 14]], 1.8, p.hairShade, alpha);
      line(g, [[bundleX + 3, bundleTop + 7],
        [bundleX + 2, bundleTipY - 14]], 1.8, p.hairLight, alpha * 0.9);
      g.fillStyle(0x20263a, alpha);
      g.fillEllipse(bundleX, bundleTop + 2, 17, 8);
      line(g, [[bundleX - 8, bundleTop + 2], [bundleX + 8, bundleTop + 2]],
        2, 0x8fd8d2, alpha * 0.8);
      // Uneven hem band.
      poly(g, [[x - 19 + hem, hipY + 9], [x + 21 + hem + f * warp, hipY + 13],
        [x + 20 + hem, hipY + 16], [x - 18 + hem, hipY + 13]],
        p.outfitDark, alpha);
    } else if (fighter.characterId === 'kenjaku') {
      // Reference robe: deep-navy monk robe with wide shoulders,
      // white inner collar V, and the green gold-trimmed kesa sash
      // worn diagonally across the torso. Hem sways against motion;
      // the kesa grid is his instant read at gameplay size.
      const hem = Math.sin(t * 3.2 + fighter.slot) * 2.6
        - Math.max(-7, Math.min(7, (fighter.vx || 0) * 0.8));
      poly(g, [
        [shoulderX - 28, shoulderY - 6], [shoulderX + 28, shoulderY - 6],
        [x + 25 + hem, hipY + 14], [x - 25 + hem, hipY + 14],
      ], p.outfit, alpha);
      poly(g, [
        [shoulderX + f * 10, shoulderY - 6], [shoulderX + f * 28, shoulderY - 6],
        [x + f * 25 + hem, hipY + 14], [x + f * 9 + hem * 0.5, hipY + 14],
      ], p.outfitShade, alpha * 0.7);
      // Robe folds.
      line(g, [[shoulderX - 20, shoulderY + 8], [x - 18 + hem * 0.6, hipY + 11]],
        2, 0x454e6e, alpha * 0.9);
      line(g, [[shoulderX + 21, shoulderY + 10], [x + 19 + hem * 0.6, hipY + 11]],
        2, 0x454e6e, alpha * 0.8);
      // White inner collar V.
      poly(g, [
        [shoulderX - 11, shoulderY - 15], [shoulderX + 12, shoulderY - 15],
        [shoulderX + f * 2, shoulderY + 8],
      ], 0xf2eee2, alpha);
      poly(g, [
        [shoulderX - 13, shoulderY - 16], [shoulderX - 4, shoulderY - 16],
        [shoulderX + f * 2, shoulderY + 8], [shoulderX - 8, shoulderY + 2],
      ], p.outfitShade, alpha);
      poly(g, [
        [shoulderX + 14, shoulderY - 16], [shoulderX + 5, shoulderY - 16],
        [shoulderX + f * 2, shoulderY + 8], [shoulderX + 9, shoulderY + 2],
      ], p.outfit, alpha);
      // Green kesa: rectangular front panel with gold border and
      // gold grid hanging from a diagonal gold shoulder strap
      // (reference look), knot with tails at the side.
      const kL = shoulderX - 20 + hem * 0.3;
      const kR = shoulderX + f * 4 + 20 + hem * 0.3;
      const kTopY = shoulderY + 14;
      const kBotY = hipY + 13;
      const kBotL = x - 22 + hem * 0.6;
      const kBotR = x + f * 4 + 22 + hem * 0.6;
      poly(g, [[kL, kTopY], [kR, kTopY], [kBotR, kBotY], [kBotL, kBotY]],
        0x1f4a38, alpha);
      poly(g, [[(kL + kR) / 2, kTopY], [kR, kTopY],
        [kBotR, kBotY], [(kBotL + kBotR) / 2, kBotY]], 0x16382a, alpha * 0.75);
      line(g, [[kL, kTopY], [kR, kTopY]], 3.6, 0xc9a24d, alpha);
      line(g, [[kBotL, kBotY], [kBotR, kBotY]], 3.6, 0xc9a24d, alpha);
      line(g, [[kL, kTopY], [kBotL, kBotY]], 3.6, 0xc9a24d, alpha);
      line(g, [[kR, kTopY], [kBotR, kBotY]], 3.6, 0xc9a24d, alpha);
      // Gold grid across the panel.
      for (const fr of [0.34, 0.67]) {
        line(g, [[kL + (kBotL - kL) * fr, kTopY + (kBotY - kTopY) * fr],
          [kR + (kBotR - kR) * fr, kTopY + (kBotY - kTopY) * fr]],
          2.4, 0xc9a24d, alpha * 0.95);
        line(g, [[kL + (kR - kL) * fr, kTopY],
          [kBotL + (kBotR - kBotL) * fr, kBotY]],
          2.4, 0xc9a24d, alpha * 0.95);
      }
      // Diagonal gold strap from the front shoulder to the panel,
      // with the side knot and ribbon tails.
      line(g, [[shoulderX + f * 15, shoulderY - 13],
        [shoulderX + f * 6, kTopY + 2]], 7, 0xc9a24d, alpha);
      line(g, [[shoulderX + f * 15, shoulderY - 13],
        [shoulderX + f * 6, kTopY + 2]], 2.4, 0xffe9a8, alpha * 0.9);
      g.fillStyle(0xc9a24d, alpha);
      g.fillCircle(shoulderX + f * 19, shoulderY + 8, 4.4);
      poly(g, [[shoulderX + f * 19, shoulderY + 8],
        [shoulderX + f * 33, shoulderY + 2],
        [shoulderX + f * 30, shoulderY + 14]], 0xa8842f, alpha);
      poly(g, [[shoulderX + f * 19, shoulderY + 8],
        [shoulderX + f * 31, shoulderY + 16],
        [shoulderX + f * 24, shoulderY + 20]], 0xc9a24d, alpha);
      // Hem band.
      poly(g, [[x - 25 + hem, hipY + 10], [x + 25 + hem, hipY + 10],
        [x + 25 + hem, hipY + 15], [x - 25 + hem, hipY + 15]],
        p.outfitDark, alpha);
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

    const hp = HEAD_PROFILES[fighter.characterId] || HEAD_PROFILES.sukuna;
    poly(g, [
      [headX - f * 13 * hp.jaw, headY - 13], [headX + f * 11 * hp.jaw, headY - 14],
      [headX + f * hp.cheek, headY - 2], [headX + f * 12 * hp.jaw, headY + 8],
      [headX + f * 5 * hp.jaw, headY + hp.chin], [headX - f * 4 * hp.jaw, headY + hp.chin - 1],
      [headX - f * 12 * hp.jaw, headY + 7], [headX - f * 14 * hp.jaw, headY - 4],
    ], skin, alpha);
    poly(g, [
      [headX - f * 13, headY - 6], [headX - f * 5, headY - 8],
      [headX - f * 4, headY + 16], [headX - f * 12, headY + 7],
    ], flash ? skin : p.skinShade, alpha * 0.5);
    g.fillStyle(flash ? skin : p.skinShade, alpha);
    g.fillEllipse(headX - f * 11, headY + 1, 7, 10);

    if (fighter.characterId === 'jogo') {
      // Jogo face: spotted skin, cork ear plugs, ONE huge central eye
      // under an angry brow ridge, wide black-toothed grin. The volcano
      // cone itself is drawn in #signatureHead; no hair, ever.
      for (const [sx, sy, sr] of [[-13, 6, 2.8], [-9, 12, 2.2],
        [14, 8, 2.4], [-15, -4, 2]]) {
        g.fillStyle(0xa8733f, alpha * 0.85);
        g.fillCircle(headX + f * sx, headY + sy, sr);
      }
      // Ear + dark cork plug on the back side of the head.
      g.fillStyle(p.skinShade, alpha);
      g.fillEllipse(headX - f * 16, headY + 2, 9, 13);
      g.fillStyle(0x3a3f4a, alpha);
      g.fillRect(headX - f * 21 - 4, headY - 3, 8, 10);
      line(g, [[headX - f * 24, headY], [headX - f * 18, headY]],
        1.8, 0x6a7284, alpha);
      line(g, [[headX - f * 24, headY + 4], [headX - f * 18, headY + 4]],
        1.8, 0x6a7284, alpha);
      // Brow ridge slanting down toward the eye (permanent scowl).
      poly(g, [[headX - f * 14, headY - 12], [headX + f * 16, headY - 9],
        [headX + f * 15, headY - 3], [headX - f * 12, headY - 6]],
        0x8a5a34, alpha);
      const eyeX = headX + f * 4;
      const eyeY2 = headY + 1;
      if (hurt) {
        line(g, [[eyeX - 8, eyeY2 - 6], [eyeX + 8, eyeY2 + 6]],
          3.4, p.marking, alpha);
        line(g, [[eyeX - 8, eyeY2 + 6], [eyeX + 8, eyeY2 - 6]],
          3.4, p.marking, alpha);
      } else {
        g.fillStyle(0xfff6e8, alpha);
        g.fillEllipse(eyeX, eyeY2, 23, 18);
        g.fillStyle(0x7a2b08, alpha);
        g.fillCircle(eyeX + f * 2, eyeY2, 7.6);
        g.fillStyle(p.eye, alpha * (0.8 + 0.2 * Math.sin(t * 7)));
        g.fillCircle(eyeX + f * 2, eyeY2, 5.2);
        g.fillStyle(0x1a0d04, alpha);
        g.fillCircle(eyeX + f * 2.6, eyeY2, 2.5);
        g.fillStyle(0xffffff, alpha);
        g.fillCircle(eyeX + f * 4.6, eyeY2 - 2.6, 1.7);
        line(g, [[eyeX - 11, eyeY2 - 6], [eyeX + 11, eyeY2 - 7]],
          3.4, p.marking, alpha);
      }
      // Black-toothed grin (open snarl while attacking/casting).
      const snarl = fighter.state === 'attack' || fighter.state === 'skill'
        || fighter.state === 'victory';
      const mouthY = headY + 13;
      poly(g, [[headX - f * 8, mouthY - 3], [headX + f * 16, mouthY - 4],
        [headX + f * 14, mouthY + (snarl ? 7 : 4)],
        [headX - f * 5, mouthY + (snarl ? 6 : 3)]],
        0x2a1408, alpha);
      for (let i = 0; i < 4; i += 1) {
        const tx = headX + f * (-4 + i * 6);
        poly(g, [[tx, mouthY - 2], [tx + f * 3, mouthY + (snarl ? 5 : 3)],
          [tx + f * 5, mouthY - 2]], 0x17171c, alpha);
      }
      return; // volcano cone + smoke drawn by #signatureHead
    }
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
    } else if (fighter.characterId === 'kashimo') {
      // Manic battle grin: open mouth, teeth showing, wider while
      // attacking / casting / victorious.
      const wild = fighter.state === 'attack' || fighter.state === 'skill'
        || fighter.state === 'victory';
      poly(g, [[headX + f * 0, headY + 10], [headX + f * 13, headY + 9],
        [headX + f * 11, headY + (wild ? 16 : 14)],
        [headX + f * 2, headY + (wild ? 15 : 13.5)]], 0x5e2436, alpha);
      poly(g, [[headX + f * 2, headY + 10.4], [headX + f * 11.4, headY + 9.8],
        [headX + f * 10.4, headY + 12.6], [headX + f * 3, headY + 13]],
        0xffffff, alpha);
      line(g, [[headX + f * 5.4, headY + 10.4], [headX + f * 5.4, headY + 12.8]],
        1.3, 0xc9c2b8, alpha);
      line(g, [[headX + f * 8.4, headY + 10.1], [headX + f * 8.4, headY + 12.6]],
        1.3, 0xc9c2b8, alpha);
      // Beast fangs: two long canines over the grin, lower tusks up.
      const fangK = this._amberParts?.horns || 0;
      if (fangK > 0.05) {
        for (const fx of [3.4, 10.6]) {
          poly(g, [
            [headX + f * (fx - 1.7), headY + 10],
            [headX + f * fx, headY + 10 + 8.5 * fangK],
            [headX + f * (fx + 1.7), headY + 10],
          ], 0xffffff, alpha * fangK);
        }
        poly(g, [
          [headX + f * 5.6, headY + 15.4],
          [headX + f * 7.2, headY + 15.4 - 5 * fangK],
          [headX + f * 8.8, headY + 15.4],
        ], 0xf2ead8, alpha * fangK);
      }
    } else if (fighter.characterId === 'mahito') {
      // Crooked playful grin, wider while attacking/casting/victory.
      const wild = fighter.state === 'attack' || fighter.state === 'skill'
        || fighter.state === 'victory';
      poly(g, [[headX - f * 1, headY + 11], [headX + f * 13, headY + 9],
        [headX + f * 11, headY + (wild ? 16 : 14.5)],
        [headX + f * 2, headY + (wild ? 15 : 14)]], 0x5e3440, alpha);
      poly(g, [[headX + f * 2, headY + 11.2], [headX + f * 11.4, headY + 10],
        [headX + f * 10.2, headY + 12.8], [headX + f * 3.4, headY + 13.2]],
        0xffffff, alpha);
    } else if (fighter.characterId === 'toji') {
      // Cocky grin, teeth showing, scar nicking the mouth corner.
      const wild = fighter.state === 'attack' || fighter.state === 'skill'
        || fighter.state === 'victory';
      poly(g, [[headX - f * 2, headY + 11], [headX + f * 14, headY + 9],
        [headX + f * 12, headY + (wild ? 17 : 15)],
        [headX + f * 1, headY + (wild ? 16 : 14.5)]], 0x5e2436, alpha);
      poly(g, [[headX + f * 1, headY + 11.2], [headX + f * 12.4, headY + 9.8],
        [headX + f * 11.2, headY + 13], [headX + f * 2.4, headY + 13.4]],
        0xffffff, alpha);
      line(g, [[headX + f * 14, headY + 9], [headX + f * 17.5, headY + 6.5]],
        2.2, 0xb07a52, alpha);
      line(g, [[headX + f * 14.5, headY + 11], [headX + f * 17, headY + 11.5]],
        1.8, 0xb07a52, alpha * 0.9);
    } else if (fighter.characterId === 'kenjaku') {
      // Calm sinister smile — wider when casting / victorious,
      // never an open shout. A millennium of patience.
      const pleased = fighter.state === 'skill'
        || fighter.state === 'victory' || fighter.state === 'attack';
      g.lineStyle(2.5, 0x7a4250, alpha);
      g.beginPath();
      g.arc(headX + f * 5, headY + (pleased ? 8 : 9.5),
        pleased ? 7.5 : 6, f > 0 ? 0.25 : Math.PI - 2.5,
        f > 0 ? 2.5 : Math.PI - 0.25, f < 0);
      g.strokePath();
      line(g, [[headX + f * 1, headY + 13.5], [headX + f * 9, headY + 13]],
        1.6, 0xa86a72, alpha * 0.7);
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
      g.fillEllipse(headX + f * 7, eyeY, 10,
        fighter.characterId === 'kenjaku' ? 4.6 : 7);
      if (fighter.characterId === 'kenjaku') {
        // Heavy smiling eyelid over a slit eye.
        g.lineStyle(2.6, p.marking, alpha);
        g.beginPath();
        g.arc(headX + f * 7, eyeY + 1.5, 5.6,
          f > 0 ? Math.PI + 0.35 : -0.35,
          f > 0 ? Math.PI * 2 - 0.35 : Math.PI + 0.35, f < 0);
        g.strokePath();
      }
      g.fillStyle(p.eye, alpha);
      g.fillCircle(headX + f * 8, eyeY, (HEAD_PROFILES[fighter.characterId] || HEAD_PROFILES.sukuna).eye);
      g.fillStyle(0x10131f, alpha);
      g.fillCircle(headX + f * 8.4, eyeY, 1.7);
      g.fillStyle(0xffffff, alpha);
      g.fillCircle(headX + f * 9.4, eyeY - 1.4, 1.1);
      if (fighter.characterId === 'gojo') {
        g.fillStyle(0x7fd0ff, alpha * (0.35 + 0.2 * Math.sin(t * 6)));
        g.fillCircle(headX + f * 8, eyeY, 6.6);
      }
      if (fighter.characterId === 'yuta') {
        // Tired dark circles under the eyes — his signature look.
        g.lineStyle(2, 0x8a7a72, alpha * 0.75);
        g.beginPath();
        g.arc(headX + f * 7, eyeY + 3.4, 5.4, 0.25, Math.PI - 0.25, false);
        g.strokePath();
        g.beginPath();
        g.arc(headX - f * 3, eyeY + 3.2, 4.2, 0.25, Math.PI - 0.25, false);
        g.strokePath();
      }
      line(g, [[headX + f * 2, eyeY - 3.4], [headX + f * 12, eyeY - 3]],
        2.6, p.marking, alpha);
      // Mahito's far eye is amber (heterochromia); everyone else
      // keeps their palette eye colour on both sides.
      g.fillStyle(fighter.characterId === 'mahito' ? 0xc99a3c : p.eye,
        alpha * 0.95);
      g.fillCircle(headX - f * 3, eyeY, 2.2);
      line(g, [[headX - f * 6, eyeY - 3.2], [headX - f * 0.5, eyeY - 3.4]],
        2.2, p.marking, alpha * 0.8);
    }
    if (isSukuna) {
      line(g, [[headX + f * 1, eyeY - 8], [headX + f * 12, eyeY - 6]],
        3.2, 0x8a4a5e, alpha);
    } else if (fighter.characterId === 'yuta') {
      // Straight dark brows, slightly worried tilt.
      line(g, [[headX + f * 1, eyeY - 9], [headX + f * 12, eyeY - 7]],
        2.8, 0x1e2a33, alpha);
      line(g, [[headX - f * 6, eyeY - 8], [headX - f * 0.5, eyeY - 8.6]],
        2.4, 0x1e2a33, alpha * 0.85);
    } else if (fighter.characterId === 'mahito') {
      // Grey-blue brows, one raised higher — amused, not angry.
      line(g, [[headX + f * 1, eyeY - 9.5], [headX + f * 12, eyeY - 7.5]],
        2.8, 0x718ca3, alpha);
      line(g, [[headX - f * 6.5, eyeY - 7], [headX - f * 0.5, eyeY - 8.6]],
        2.4, 0x718ca3, alpha * 0.9);
    } else if (fighter.characterId === 'kashimo') {
      // Teal brows angled down toward the nose — permanent battle scowl.
      line(g, [[headX + f * 0.5, eyeY - 6.5], [headX + f * 12.5, eyeY - 10]],
        3, 0x2e7a6b, alpha);
      line(g, [[headX - f * 6.5, eyeY - 9.5], [headX - f * 0.5, eyeY - 7]],
        2.6, 0x2e7a6b, alpha * 0.9);
    } else if (fighter.characterId === 'toji') {
      // Heavy black brows, one cocked higher — amused predator.
      line(g, [[headX + f * 0.5, eyeY - 8.5], [headX + f * 12.5, eyeY - 6.5]],
        3.4, 0x14161c, alpha);
      line(g, [[headX - f * 6.5, eyeY - 10], [headX - f * 0.5, eyeY - 8.8]],
        2.8, 0x14161c, alpha * 0.9);
    } else if (fighter.characterId === 'kenjaku') {
      // Thin arched black brows, raised in mild amusement.
      g.lineStyle(2.6, 0x14161f, alpha);
      g.beginPath();
      g.arc(headX + f * 6.5, eyeY - 4.5, 6.4,
        f > 0 ? Math.PI + 0.5 : -0.5,
        f > 0 ? Math.PI * 2 - 0.5 : Math.PI + 0.5, f < 0);
      g.strokePath();
      line(g, [[headX - f * 6.5, eyeY - 8], [headX - f * 0.5, eyeY - 9]],
        2.3, 0x14161f, alpha * 0.9);
    } else {
      line(g, [[headX + f * 1, eyeY - 8], [headX + f * 12, eyeY - 7]],
        2.8, 0xdfe6f5, alpha);
    }

    if (isSukuna) this.#sukunaMarkings(g, p, headX, headY, alpha, f);
    if (fighter.characterId === 'kashimo' && this._amber > 0.05) {
      // Beast markings: amber stripes raking the cheeks and brow,
      // glowing beast eye with a slit pupil.
      const mk = this._amber;
      for (let i = 0; i < 3; i += 1) {
        line(g, [[headX - f * (2 + i * 3.4), headY + 3 + i * 3.6],
          [headX + f * (9 - i * 1.6), headY + 6.4 + i * 3.6]],
          2.6, 0xd98a1f, alpha * 0.85 * mk);
      }
      line(g, [[headX + f * 1, headY - 12.5], [headX + f * 12, headY - 14]],
        3, 0xd98a1f, alpha * 0.8 * mk);
      if (!hurt) {
        g.fillStyle(0xffe14d, alpha * (0.5 + 0.25 * Math.sin(t * 15)) * mk);
        g.fillCircle(headX + f * 8, eyeY, 5.6);
        g.fillStyle(0x2a1a04, alpha * mk);
        g.fillEllipse(headX + f * 8.4, eyeY, 2.2, 6.4);
        g.fillStyle(0xffffff, alpha * mk);
        g.fillCircle(headX + f * 9.6, eyeY - 1.6, 1.2);
      }
    }
    if (fighter.characterId === 'kashimo' && this._amber > 0.05) {
      // Dark face outline so the head separates from mane/wings at
      // gameplay zoom in every state.
      const hp2 = HEAD_PROFILES.kashimo;
      const pts = [
        [headX - f * 13 * hp2.jaw, headY - 13], [headX + f * 11 * hp2.jaw, headY - 14],
        [headX + f * hp2.cheek, headY - 2], [headX + f * 12 * hp2.jaw, headY + 8],
        [headX + f * 5 * hp2.jaw, headY + hp2.chin],
        [headX - f * 4 * hp2.jaw, headY + hp2.chin - 1],
        [headX - f * 12 * hp2.jaw, headY + 7], [headX - f * 14 * hp2.jaw, headY - 4],
      ];
      g.lineStyle(3.6, 0x1c1206, alpha * 0.95 * this._amber);
      g.beginPath();
      pts.forEach(([px, py], i) => {
        if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
      });
      g.closePath();
      g.strokePath();
    }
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
    if (fighter.characterId === 'toji') {
      // Black SHORT hair: straight fringe over the brow, cropped
      // sides, no spikes/locks — the reference cut.
      poly(g, [
        [headX - 16, headY - 2], [headX - 15, headY - 16],
        [headX - 6, headY - 22], [headX + 7, headY - 22],
        [headX + 15, headY - 15], [headX + 16, headY - 2],
        [headX + 12, headY - 9], [headX + 7, headY - 4],
        [headX + 2, headY - 9], [headX - 3, headY - 4],
        [headX - 8, headY - 9], [headX - 12, headY - 4],
      ], p.hair, alpha);
      poly(g, [[headX - f * 16, headY - 4], [headX - f * 11, headY - 6],
        [headX - f * 13 + sway * 0.4, headY + 8]], p.hairShade, alpha);
      poly(g, [[headX + f * 15, headY - 5], [headX + f * 11, headY - 7],
        [headX + f * 13, headY + 6]], p.hair, alpha);
      line(g, [[headX - 10, headY - 18], [headX + 2, headY - 20]],
        2.2, p.hairLight, alpha * 0.85);
      line(g, [[headX + 4, headY - 20], [headX + 12, headY - 15]],
        2, p.hairLight, alpha * 0.7);
      return;
    }
    if (['nanami', 'maki', 'megumi', 'nobara', 'yuki', 'higuruma'].includes(fighter.characterId)) {
      const id = fighter.characterId;
      if (id === 'megumi') {
        // Sea-urchin spikes all over.
        const spikes = [[-15, -6, -24, -26], [-9, -14, -14, -36], [-2, -17, -3, -40],
          [5, -17, 8, -38], [12, -13, 20, -32], [16, -6, 26, -22], [-16, 2, -26, -10], [17, 2, 27, -10]];
        for (const [bx, by, tx, ty] of spikes) {
          poly(g, [[headX + bx - 4, headY + by], [headX + tx + sway * 0.5, headY + ty + lift],
            [headX + bx + 4, headY + by]], p.hair, alpha);
        }
        poly(g, [[headX - 16, headY - 2], [headX - 12, headY - 16], [headX + 12, headY - 16],
          [headX + 16, headY - 2], [headX + 8, headY - 9], [headX, headY - 6],
          [headX - 8, headY - 9]], p.hair, alpha);
      } else if (id === 'nanami') {
        // Blond 3:7 side-part swept across.
        poly(g, [[headX - 16, headY - 4], [headX - 13, headY - 18], [headX + 2, headY - 23],
          [headX + 15, headY - 16], [headX + 16, headY - 3], [headX + 8, headY - 11],
          [headX - f * 8, headY - 13], [headX - 14, headY - 8]], p.hair, alpha);
        line(g, [[headX - f * 10, headY - 19], [headX + f * 12, headY - 13]],
          2.6, p.hairShade, alpha * 0.9);
        line(g, [[headX - 10, headY - 20], [headX + 8, headY - 21]], 2.2, p.hairLight, alpha * 0.9);
      } else if (id === 'maki') {
        // Dark-green short jagged cut.
        poly(g, [[headX - 16, headY - 3], [headX - 14, headY - 18], [headX - 4, headY - 23],
          [headX + 8, headY - 22], [headX + 15, headY - 15], [headX + 16, headY - 2],
          [headX + 11, headY - 10], [headX + 5, headY - 4], [headX - 1, headY - 11],
          [headX - 7, headY - 4], [headX - 12, headY - 10]], p.hair, alpha);
        poly(g, [[headX - f * 16, headY - 4], [headX - f * 11, headY - 6],
          [headX - f * 13 + sway * 0.5, headY + 9]], p.hairShade, alpha);
        line(g, [[headX - 9, headY - 19], [headX + 7, headY - 20]], 2.2, p.hairLight, alpha * 0.85);
      } else if (id === 'nobara') {
        // Orange-brown bob with side locks.
        poly(g, [[headX - 17, headY - 2], [headX - 15, headY - 18], [headX - 4, headY - 23],
          [headX + 9, headY - 22], [headX + 16, headY - 14], [headX + 17, headY - 1],
          [headX + 11, headY - 10], [headX + 4, headY - 4], [headX - 3, headY - 11],
          [headX - 10, headY - 4]], p.hair, alpha);
        poly(g, [[headX - f * 17, headY - 4], [headX - f * 11, headY - 6],
          [headX - f * 14 + sway, headY + 16]], p.hair, alpha);
        poly(g, [[headX + f * 16, headY - 5], [headX + f * 11, headY - 7],
          [headX + f * 14 + sway * 0.6, headY + 14]], p.hairShade, alpha);
        line(g, [[headX - 9, headY - 20], [headX + 8, headY - 21]], 2.4, p.hairLight, alpha * 0.9);
      } else if (id === 'higuruma') {
        // Messy black hair drooping over the forehead, uneven locks,
        // side locks to the jaw — exhausted lawyer, never spiky.
        poly(g, [[headX - 17, headY - 2], [headX - 15, headY - 18], [headX - 4, headY - 23],
          [headX + 9, headY - 22], [headX + 16, headY - 14], [headX + 17, headY - 1],
          [headX + 11, headY - 9], [headX + 4, headY - 3], [headX - 3, headY - 10],
          [headX - 10, headY - 3]], p.hair, alpha);
        const locks = [[-13, -16, 6, 7], [-7, -9, 2, 7], [-2, -3, 5, 7],
          [3, 4, 1, 7], [8, 11, 4, 6], [13, 16, 8, 6]];
        for (const [bx, tx, ty, w] of locks) {
          poly(g, [[headX + bx * f - w / 2, headY - 13],
            [headX + tx * f + sway * 0.6, headY + ty + lift],
            [headX + bx * f + w / 2, headY - 13],
            [headX + bx * f, headY - 17]], p.hair, alpha);
        }
        poly(g, [[headX - f * 16, headY - 4], [headX - f * 11, headY - 6],
          [headX - f * 14 + sway, headY + 18]], p.hairShade, alpha);
        poly(g, [[headX + f * 15, headY - 5], [headX + f * 10, headY - 7],
          [headX + f * 13 + sway * 0.7, headY + 15]], p.hair, alpha);
        line(g, [[headX - 9, headY - 20], [headX + 7, headY - 21]],
          2.2, p.hairLight, alpha * 0.85);
      } else {
        // Yuki long blond: cap + front locks (back mass in signature).
        poly(g, [[headX - 17, headY - 2], [headX - 15, headY - 19], [headX - 4, headY - 24],
          [headX + 9, headY - 23], [headX + 16, headY - 15], [headX + 17, headY - 1],
          [headX + 10, headY - 11], [headX + 2, headY - 5], [headX - 6, headY - 12],
          [headX - 12, headY - 5]], p.hair, alpha);
        poly(g, [[headX + f * 16, headY - 5], [headX + f * 10, headY - 7],
          [headX + f * 15 + sway, headY + 34]], p.hair, alpha);
        line(g, [[headX - 9, headY - 21], [headX + 8, headY - 22]], 2.4, p.hairLight, alpha * 0.9);
      }
      return;
    }
    if (fighter.characterId === 'kashimo') {
      // Mint hair swept BACK off the forehead (never Gojo's white
      // spikes, never Yuta's droop), side locks, twin buns drawn in
      // #signatureHead. Mythical Beast form: the hair becomes an
      // electric mane — longer, standing on end, amber-lit tips.
      const maneK = this._amberParts?.mane || 0;
      const rise = -7 * maneK;
      // Beast mane sweeps BACK and the cap edge lifts clear of the
      // brow — the face must stay fully readable (「又没头了」 fix).
      const capLift = maneK * 5;
      poly(g, [
        [headX - 16, headY - 4 - capLift], [headX - 14, headY - 18 + rise],
        [headX - 5, headY - 23 + rise], [headX + 6, headY - 22 + rise],
        [headX + 14, headY - 16 + rise], [headX + 16, headY - 3 - capLift],
        [headX + 9, headY - 10 - capLift], [headX, headY - 12 - capLift],
        [headX - 9, headY - 10 - capLift],
      ], p.hairShade, alpha);
      const locks = [
        [-13, -18, -14, 7], [-7, -11, -20, 7], [0, -2, -22, 7],
        [7, 10, -19, 7], [13, 18, -12, 6],
      ];
      locks.forEach(([bx, tx, ty, w], i) => {
        const tipX = headX + (tx * (1 + maneK * 0.3) - maneK * 17) * f + sway * 0.8;
        const tipY = headY + ty * (1 + maneK * 0.45) + rise + lift;
        const baseX = headX + bx * f;
        poly(g, [
          [baseX - w / 2 - maneK * 2, headY - 11], [tipX, tipY],
          [baseX + w / 2 + maneK * 2, headY - 11], [baseX, headY - 16],
        ], i % 2 ? p.hairShade : p.hair, alpha);
        line(g, [[baseX, headY - 13], [tipX, tipY + 2]],
          1.6, p.hairLight, alpha * 0.85);
        if (maneK > 0.05) {
          // Amber electric tip on every mane spike.
          poly(g, [
            [tipX - f * 3.4 * maneK, tipY + 9 * maneK],
            [tipX, tipY - 3 * maneK],
            [tipX + f * 3.4 * maneK, tipY + 9 * maneK],
          ], 0xffb03c, alpha * 0.9 * maneK);
          line(g, [[tipX, tipY - 3 * maneK],
            [tipX + f * 7 * maneK, tipY - 11 * maneK]],
            1.8, 0xffe14d, alpha * 0.85 * maneK);
        }
      });
      // Side locks framing the ears, swept back.
      poly(g, [[headX - f * 15, headY - 10], [headX - f * 9, headY - 12],
        [headX - f * 13 + sway * 0.5, headY + 10]], p.hair, alpha);
      poly(g, [[headX + f * 13, headY - 12 - capLift],
        [headX + f * 16, headY - 8 - capLift],
        [headX + f * (12 - maneK * 5) + sway * 0.5,
          headY + 2 - maneK * 9]], p.hair, alpha);
      return;
    }
    if (fighter.characterId === 'mahito') {
      // Grey-blue LONG hair: crown cap, uneven fringe, and two long
      // locks falling past the shoulders to the waist (the tied
      // chest bundle is drawn with the torso). Locks sway and lag
      // behind movement; soul stacks make the tips curl outward.
      const soul = (fighter.buffs?.statuses || [])
        .find((st) => st.statusId === 'soul-form')?.stackCount || 0;
      poly(g, [
        [headX - 16, headY - 5], [headX - 13, headY - 17],
        [headX - 4, headY - 21], [headX + 6, headY - 20],
        [headX + 14, headY - 15], [headX + 16, headY - 4],
        [headX + 10, headY - 10], [headX, headY - 12],
        [headX - 10, headY - 10],
      ], p.hairShade, alpha);
      // Long back lock down to the waist.
      const backSway = sway * 1.5 - f * soul * 1.6;
      poly(g, [
        [headX - f * 15, headY - 12], [headX - f * 6, headY - 14],
        [headX - f * 8 + backSway, headY + 62],
        [headX - f * 14 + backSway, headY + 78],
        [headX - f * 19 + backSway, headY + 58],
      ], p.hairShade, alpha);
      line(g, [[headX - f * 12, headY - 8],
        [headX - f * 13 + backSway, headY + 64]],
        1.8, p.hair, alpha * 0.9);
      // Long front-side lock past the shoulder.
      const frontSway = sway * 1.2 + f * soul * 1.2;
      poly(g, [
        [headX + f * 12, headY - 13], [headX + f * 17, headY - 6],
        [headX + f * 16 + frontSway, headY + 48],
        [headX + f * 11 + frontSway, headY + 60],
        [headX + f * 9, headY + 20],
      ], p.hair, alpha);
      line(g, [[headX + f * 14, headY - 8],
        [headX + f * 13 + frontSway, headY + 50]],
        1.7, p.hairLight, alpha * 0.9);
      // Uneven fringe locks over the forehead.
      const fringe = [
        [-12, -15, 1, 7], [-7, -9, -2, 7], [-2, -3, 2, 7],
        [3, 4, -2, 7], [8, 11, 1, 7], [12, 15, -3, 6],
      ];
      fringe.forEach(([bx, tx, ty, w], i) => {
        const tipX = headX + tx * f + sway * 0.7;
        const tipY = headY + ty + lift;
        const baseX = headX + bx * f;
        poly(g, [
          [baseX - w / 2, headY - 14], [tipX, tipY],
          [baseX + w / 2, headY - 14], [baseX, headY - 18],
        ], i % 2 ? p.hairShade : p.hair, alpha);
        line(g, [[baseX, headY - 15], [tipX, tipY - 2]],
          1.5, p.hairLight, alpha * 0.8);
      });
      return;
    }
    if (fighter.characterId === 'kenjaku') {
      // Black LONG hair pulled back off the forehead (centre part,
      // stitch line fully exposed), half topknot drawn in
      // #signatureHead, long mass falling behind the shoulders to
      // the waist. Sways and lags like cloth, never spikes.
      poly(g, [
        [headX - 16, headY - 5], [headX - 13, headY - 17],
        [headX - 4, headY - 21], [headX + 6, headY - 20],
        [headX + 14, headY - 15], [headX + 16, headY - 4],
        [headX + 11, headY - 11], [headX, headY - 13],
        [headX - 11, headY - 11],
      ], p.hairShade, alpha);
      // Long back mass to the waist.
      const backSway = sway * 1.6;
      poly(g, [
        [headX - f * 15, headY - 13], [headX - f * 5, headY - 15],
        [headX - f * 7 + backSway, headY + 66],
        [headX - f * 13 + backSway, headY + 84],
        [headX - f * 20 + backSway, headY + 62],
        [headX - f * 18, headY + 8],
      ], p.hairShade, alpha);
      line(g, [[headX - f * 12, headY - 8],
        [headX - f * 13 + backSway, headY + 70]],
        1.9, p.hairLight, alpha * 0.85);
      line(g, [[headX - f * 8, headY - 10],
        [headX - f * 9 + backSway, headY + 58]],
        1.6, p.hair, alpha * 0.9);
      // Front side lock past the shoulder.
      const frontSway = sway * 1.25;
      poly(g, [
        [headX + f * 12, headY - 14], [headX + f * 16, headY - 7],
        [headX + f * 15 + frontSway, headY + 34],
        [headX + f * 11 + frontSway, headY + 44],
        [headX + f * 10, headY + 14],
      ], p.hair, alpha);
      line(g, [[headX + f * 13.5, headY - 9],
        [headX + f * 12.5 + frontSway, headY + 36]],
        1.7, p.hairLight, alpha * 0.85);
      // Swept-back crown strands from the centre part.
      for (const [bx, tx] of [[-11, -15], [-6, -11], [0, -2],
        [5, 7], [10, 14]]) {
        const baseX = headX + bx * f;
        const tipX = headX + tx * f + sway * 0.6;
        poly(g, [
          [baseX - 3.4, headY - 13], [tipX, headY - 20 + lift],
          [baseX + 3.4, headY - 13], [baseX, headY - 16],
        ], p.hair, alpha);
        line(g, [[baseX, headY - 14], [tipX, headY - 19 + lift]],
          1.5, p.hairLight, alpha * 0.8);
      }
      line(g, [[headX, headY - 20], [headX, headY - 13]],
        2, p.hairLight, alpha * 0.7);
      return;
    }
    if (fighter.characterId === 'yuta') {
      // Yuta: messy black hair falling DOWN over the forehead and ears,
      // uneven fringe, longer side locks — the opposite of Gojo's spikes.
      const locks = [
        // [baseX, tipX, tipY, width] drooping locks, back layer first
        [-14, -19, 12, 8], [-10, -14, 16, 8], [12, 17, 10, 7], [15, 20, 4, 7],
        [-12, -15, 2, 7], [-7, -9, -2, 7], [-2, -3, 1, 7], [3, 4, -3, 7],
        [8, 11, 0, 7], [12, 15, -4, 6],
      ];
      // Crown cap so no scalp shows between locks.
      poly(g, [
        [headX - 16, headY - 6], [headX - 13, headY - 17], [headX - 4, headY - 21],
        [headX + 6, headY - 20], [headX + 14, headY - 15], [headX + 16, headY - 5],
        [headX + 10, headY - 10], [headX, headY - 12], [headX - 10, headY - 10],
      ], p.hairShade, alpha);
      locks.forEach(([bx, tx, ty, w], i) => {
        const tipX = headX + tx * f + sway * 0.7;
        const tipY = headY + ty + lift;
        const baseX = headX + bx * f;
        poly(g, [
          [baseX - w / 2, headY - 14], [tipX, tipY],
          [baseX + w / 2, headY - 14], [baseX, headY - 18],
        ], i < 4 ? p.hairShade : p.hair, alpha);
        if (i >= 4) {
          line(g, [[baseX, headY - 15], [tipX, tipY - 2]],
            1.6, p.hairLight, alpha * 0.8);
        }
      });
      return;
    }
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
    if (fighter.characterId === 'toji') {
      // 天逆鉾 + chain links spilled beside the outstretched hand,
      // navy belt bow splayed on the ground.
      poly(g, [[x + dir * 66, groundY - 7], [x + dir * 118, groundY - 4],
        [x + dir * 136, groundY - 2], [x + dir * 118, groundY - 1],
        [x + dir * 66, groundY - 2]], 0xd7dde6, alpha);
      line(g, [[x + dir * 64, groundY - 11], [x + dir * 64, groundY + 1]],
        4.6, 0x3c4454, alpha);
      line(g, [[x + dir * 46, groundY - 5], [x + dir * 64, groundY - 5]],
        5.6, 0x23262e, alpha);
      for (let i = 0; i < 5; i += 1) {
        g.lineStyle(3, 0x8a94a6, alpha * 0.9);
        g.strokeEllipse(x + dir * (86 + i * 17),
          groundY - 3 + Math.sin(i * 1.7) * 2.4, 15, 8);
      }
      poly(g, [[x - dir * 4, groundY - 12], [x + dir * 14, groundY - 6],
        [x + dir * 4, groundY - 2], [x - dir * 10, groundY - 4]],
        0x232c44, alpha);
    }
    if (['nanami', 'maki', 'megumi', 'nobara', 'yuki', 'higuruma'].includes(fighter.characterId)) {
      const id = fighter.characterId;
      if (id === 'nanami') {
        segment(g, x + dir * 62, groundY - 6, x + dir * 128, groundY - 3, 13, 11, 0xd8cdb4, alpha);
        g.fillStyle(0x8a7a5a, alpha);
        g.fillCircle(x + dir * 88, groundY - 6, 2.8); g.fillCircle(x + dir * 108, groundY - 4, 2.8);
        poly(g, [[x + dir * 8, groundY - 16], [x + dir * 30, groundY - 8],
          [x + dir * 22, groundY - 3], [x + dir * 4, groundY - 6]], 0xa8b83a, alpha);
      } else if (id === 'maki') {
        line(g, [[x + dir * 58, groundY - 5], [x + dir * 132, groundY - 2]], 4, 0xeaf6ff, alpha);
        line(g, [[x - dir * 20, groundY - 4], [x - dir * 88, groundY - 2]], 3.6, 0xcfe8d8, alpha);
      } else if (id === 'megumi') {
        g.fillStyle(0x0e1428, alpha * 0.8);
        g.fillEllipse(x, groundY - 2, 170, 20);
        g.fillStyle(0xff4a4a, alpha); g.fillCircle(x - dir * 62, groundY - 12, 3);
      } else if (id === 'nobara') {
        line(g, [[x + dir * 56, groundY - 5], [x + dir * 104, groundY - 3]], 6, 0x8a5a34, alpha);
        segment(g, x + dir * 100, groundY - 12, x + dir * 112, groundY - 2, 13, 13, 0x5a6474, alpha);
        for (let i = 0; i < 3; i += 1) {
          line(g, [[x - dir * (30 + i * 16), groundY - 8], [x - dir * (38 + i * 16), groundY - 2]],
            2.6, 0xc8ccd4, alpha);
        }
      } else if (id === 'higuruma') {
        line(g, [[x + dir * 58, groundY - 6], [x + dir * 104, groundY - 3]], 6, 0x6e4a2a, alpha);
        segment(g, x + dir * 100, groundY - 13, x + dir * 114, groundY - 2, 15, 15, 0x8a5a34, alpha);
        g.fillStyle(0xc9a24d, alpha);
        g.fillCircle(x + dir * 102, groundY - 11, 3); g.fillCircle(x + dir * 112, groundY - 4, 3);
        for (let i = 0; i < 3; i += 1) {
          poly(g, [[x - dir * (24 + i * 22), groundY - 9], [x - dir * (8 + i * 22), groundY - 11],
            [x - dir * (6 + i * 22), groundY - 2], [x - dir * (22 + i * 22), groundY - 1]],
            0xf2ead8, alpha * 0.92);
        }
        poly(g, [[x + dir * 10, groundY - 18], [x + dir * 34, groundY - 8],
          [x + dir * 26, groundY - 3], [x + dir * 6, groundY - 6]], 0x14161c, alpha);
      } else {
        g.fillStyle(0xd8cdb4, alpha);
        g.fillCircle(x + dir * 96, groundY - 14, 19);
        g.fillStyle(0x2a2118, alpha);
        g.fillCircle(x + dir * 90, groundY - 17, 2.6); g.fillCircle(x + dir * 102, groundY - 17, 2.6);
        poly(g, [[x + dir * 16, groundY - 24], [x + dir * 52, groundY - 14],
          [x + dir * 64, groundY - 3], [x + dir * 28, groundY - 3]], 0xe8c85e, alpha);
      }
    }
    if (fighter.characterId === 'yuta') {
      // His katana rests on the ground beside the outstretched hand.
      line(g, [[x + dir * 56, groundY - 5], [x + dir * 128, groundY - 2]],
        4.2, 0xeaf6ff, alpha);
      line(g, [[x + dir * 62, groundY - 3.4], [x + dir * 120, groundY - 1.2]],
        1.6, 0x8fc8ee, alpha);
      g.fillStyle(0xc9a24d, alpha);
      g.fillEllipse(x + dir * 54, groundY - 5, 7, 11);
      line(g, [[x + dir * 38, groundY - 6], [x + dir * 52, groundY - 5]],
        6, 0x24304a, alpha);
    }
    if (fighter.characterId === 'mahito') {
      // Hair bundle spilled on the ground, stitch seam across the
      // shirt, one extra arm gone limp beside him.
      poly(g, [
        [x + dir * 18, groundY - 18], [x + dir * 42, groundY - 12],
        [x + dir * 58, groundY - 4], [x + dir * 34, groundY - 3],
        [x + dir * 16, groundY - 8],
      ], p.hair, alpha);
      g.fillStyle(0x20263a, alpha);
      g.fillEllipse(x + dir * 24, groundY - 14, 13, 7);
      line(g, [[x - dir * 14, groundY - 24], [x + dir * 24, groundY - 12]],
        2.3, 0x8fd8d2, alpha * 0.55);
      segment(g, x - dir * 4, groundY - 24, x - dir * 44, groundY - 10,
        11, 8, p.skinShade, alpha);
      g.fillStyle(p.skin, alpha);
      g.fillEllipse(x - dir * 48, groundY - 8, 15, 11);
      for (let i = -1; i <= 1; i += 1) {
        line(g, [[x - dir * 52, groundY - 8 + i * 3],
          [x - dir * 64, groundY - 6 + i * 5]], 2.8, p.skin, alpha);
      }
    }
    if (fighter.characterId === 'kashimo') {
      // His staff lies on the ground beside the outstretched hand,
      // tip orb dimming with a fading arc.
      line(g, [[x + dir * 30, groundY - 4], [x + dir * 138, groundY - 2]],
        5.6, 0xb8321e, alpha);
      line(g, [[x + dir * 34, groundY - 5.6], [x + dir * 132, groundY - 3.6]],
        1.8, 0xe86a4a, alpha * 0.9);
      line(g, [[x + dir * 112, groundY - 6], [x + dir * 112, groundY + 1]],
        5, 0x2a2320, alpha);
      g.fillStyle(0xd9a83c, alpha);
      g.fillCircle(x + dir * 140, groundY - 3, 6);
      g.fillStyle(0xffe14d, alpha * (0.35 + 0.2 * Math.sin(t * 6)));
      g.fillCircle(x + dir * 140, groundY - 3, 3);
      g.fillStyle(0xd9a83c, alpha);
      g.fillCircle(x + dir * 28, groundY - 4, 4.6);
      // Beast form down: plated tail sprawled behind him, amber
      // shell still on the torso, mane pooled under the shoulders.
      if (this._amber > 0.05) {
        const tl = this._amberParts.tail;
        let px = x - dir * 18;
        let py = groundY - 16;
        for (let i = 1; i <= 6; i += 1) {
          const k = i / 6;
          const nx = x - dir * (18 + 104 * tl * k);
          const ny = groundY - 16 + Math.sin(k * 2.6) * 7 * tl + k * 9;
          segment(g, px, py, nx, ny, (14 - k * 8) * tl + 2,
            (12 - k * 8) * tl + 2, i % 2 ? 0xd98a1f : 0xb96f14,
            alpha * tl);
          line(g, [[px, py - 5 * tl], [nx, ny - 4 * tl]],
            2, 0xffe14d, alpha * 0.65 * tl);
          px = nx; py = ny;
        }
        line(g, [[px, py], [px - dir * 18 * tl, py - 10 * tl]],
          2.6, 0xffe14d, alpha * 0.8 * tl);
        const sh = this._amberParts.shell;
        poly(g, [
          [x - dir * 14, groundY - 27], [x + dir * 30, groundY - 29],
          [x + dir * 36, groundY - 12], [x - dir * 10, groundY - 9],
        ], 0xd98a1f, alpha * 0.9 * sh);
        line(g, [[x - dir * 8, groundY - 24], [x + dir * 28, groundY - 15]],
          2.4, 0xffe14d, alpha * 0.7 * sh);
        poly(g, [
          [x + dir * 8, groundY - 30], [x + dir * 44, groundY - 22],
          [x + dir * 58, groundY - 4], [x + dir * 24, groundY - 3],
          [x + dir * 6, groundY - 12],
        ], p.hairShade, alpha * 0.85 * this._amberParts.mane);
      }
    }
    const headX = x + dir * 52;
    const headY = groundY - 24;
    g.fillStyle(p.skin, alpha);
    g.fillEllipse(headX, headY, 30, 26);
    if (fighter.characterId === 'jogo') {
      // Volcano cone tipped sideways, crater dimming, thin smoke wisp,
      // single eye shut, black teeth bared.
      poly(g, [[headX - dir * 4, headY - 14], [headX + dir * 30, headY - 26],
        [headX + dir * 44, headY - 12], [headX + dir * 18, headY + 2]],
        0x54382a, alpha);
      g.fillStyle(0xff8a2a, alpha * (0.4 + 0.2 * Math.sin(t * 5)));
      g.fillEllipse(headX + dir * 38, headY - 19, 13, 7);
      for (let i = 0; i < 3; i += 1) {
        const phase = (t * 0.3 + i / 3) % 1;
        g.fillStyle(0x4a4250, alpha * 0.4 * (1 - phase));
        g.fillCircle(headX + dir * 40 - dir * phase * 10,
          headY - 28 - phase * 30, 6 + phase * 8);
      }
      line(g, [[headX - dir * 2, headY - 4], [headX + dir * 12, headY - 5]],
        3.2, p.marking, alpha);
      for (let i = 0; i < 3; i += 1) {
        const tx = headX + dir * (2 + i * 6);
        poly(g, [[tx, headY + 6], [tx + dir * 3, headY + 12],
          [tx + dir * 5, headY + 6]], 0x17171c, alpha);
      }
      g.fillStyle(0x3a3f4a, alpha);
      g.fillRect(headX - dir * 14 - 4, headY - 2, 8, 10);
      return;
    }
    if (fighter.characterId === 'mahito') {
      // Long hair pooled horizontally on the ground, stitch seam
      // across the face, heterochromatic eyes shut in a grin.
      poly(g, [
        [headX - dir * 12, headY - 13], [headX + dir * 30, headY - 16],
        [headX + dir * 58, headY - 2], [headX + dir * 34, headY + 7],
        [headX - dir * 8, headY + 8],
      ], p.hair, alpha);
      poly(g, [
        [headX - dir * 4, headY - 15], [headX + dir * 34, headY - 13],
        [headX + dir * 52, headY - 3], [headX + dir * 20, headY + 2],
      ], p.hairShade, alpha * 0.75);
      line(g, [[headX - dir * 6, headY + 2], [headX + dir * 16, headY + 5]],
        2.4, p.marking, alpha * 0.95);
      for (let i = -1; i <= 2; i += 1) {
        line(g, [[headX + dir * i * 6, headY - 1],
          [headX + dir * i * 6, headY + 8]], 1.8, p.marking, alpha * 0.9);
      }
      line(g, [[headX + dir * 1, headY - 5], [headX + dir * 10, headY - 5]],
        2.6, p.marking, alpha);
      g.fillStyle(0xc99a3c, alpha);
      g.fillCircle(headX - dir * 4, headY - 5, 2);
      line(g, [[headX + dir * 2, headY + 11], [headX + dir * 12, headY + 9]],
        2.4, 0x5e3440, alpha);
      return;
    }
    if (fighter.characterId === 'kenjaku') {
      // Robe and kesa spread on the ground, long hair pooled,
      // topknot loosened, stitch line across the forehead, one
      // spirit wisp still drifting off him.
      poly(g, [
        [x - dir * 30, groundY - 24], [x + dir * 26, groundY - 27],
        [x + dir * 38, groundY - 5], [x - dir * 26, groundY - 3],
      ], 0x1f4a38, alpha * 0.95);
      line(g, [[x - dir * 28, groundY - 23], [x + dir * 34, groundY - 6]],
        3, 0xc9a24d, alpha);
      line(g, [[x - dir * 12, groundY - 25], [x + dir * 16, groundY - 5]],
        2.4, 0xc9a24d, alpha * 0.9);
      poly(g, [
        [headX - dir * 14, headY - 13], [headX + dir * 34, headY - 15],
        [headX + dir * 62, headY - 2], [headX + dir * 36, headY + 8],
        [headX - dir * 10, headY + 8],
      ], p.hair, alpha);
      poly(g, [
        [headX - dir * 4, headY - 15], [headX + dir * 36, headY - 12],
        [headX + dir * 54, headY - 2], [headX + dir * 20, headY + 3],
      ], p.hairShade, alpha * 0.8);
      g.fillStyle(p.hair, alpha);
      g.fillEllipse(headX + dir * 30, headY - 13, 17, 12);
      line(g, [[headX - dir * 8, headY - 8], [headX + dir * 14, headY - 10]],
        2.6, 0x6e5a6e, alpha);
      for (let i = -1; i <= 2; i += 1) {
        line(g, [[headX + dir * i * 6, headY - 13],
          [headX + dir * i * 6, headY - 5]], 1.8, 0x6e5a6e, alpha);
      }
      line(g, [[headX + dir * 1, headY - 1], [headX + dir * 10, headY - 2]],
        2.6, p.marking, alpha);
      line(g, [[headX + dir * 2, headY + 9], [headX + dir * 11, headY + 7]],
        2.3, 0x7a4250, alpha);
      const wispPhase = (t * 0.4) % 1;
      g.fillStyle(0x2a1c4a, alpha * 0.65 * (1 - wispPhase));
      g.fillEllipse(x - dir * 20, groundY - 44 - wispPhase * 52,
        30, 36);
      g.fillStyle(0xc792ff, alpha * 0.8 * (1 - wispPhase));
      g.fillCircle(x - dir * 16, groundY - 50 - wispPhase * 52, 3.2);
      if (fighter.state === 'ko') {
        const wisp = 0.35 + 0.2 * Math.sin(t * 3);
        g.fillStyle(0xffffff, wisp * alpha);
        g.fillEllipse(headX, headY - 44 - Math.sin(t * 2) * 4, 16, 22);
      }
      return;
    }
    if (isSukuna) this.#sukunaMarkings(g, p, headX, headY, alpha, dir);
    line(g, [[headX + dir * 2, headY - 1], [headX + dir * 11, headY - 1]],
      2.6, p.marking, alpha);
    this.#hair(g, { ...fighter, facing: dir }, p, headX, headY - 2, alpha, t);
    if (fighter.characterId === 'kashimo') {
      // Twin buns splayed on the ground beside his head; in beast
      // form the amber horns stay grown, tips sparking weakly.
      g.fillStyle(p.hair, alpha);
      g.fillEllipse(headX - dir * 8, headY - 16, 16, 13);
      g.fillEllipse(headX + dir * 14, headY - 18, 15, 12);
      g.fillStyle(0xffe14d, alpha);
      g.fillCircle(headX - dir * 8, headY - 8, 2.6);
      g.fillCircle(headX + dir * 14, headY - 10, 2.6);
      const hornK = this._amberParts?.horns || 0;
      if (hornK > 0.05) {
        for (const [hx, hy, s] of [
          [headX - dir * 8, headY - 20, -1],
          [headX + dir * 14, headY - 22, 1],
        ]) {
          poly(g, [
            [hx - 5 * hornK, hy + 3],
            [hx + dir * s * 12 * hornK, hy - 14 * hornK],
            [hx + dir * s * 20 * hornK, hy - 26 * hornK],
            [hx + dir * s * 8 * hornK, hy - 8 * hornK],
            [hx + 5 * hornK, hy + 3],
          ], 0xd98a1f, alpha * hornK);
          line(g, [[hx + dir * s * 20 * hornK, hy - 26 * hornK],
            [hx + dir * s * 29 * hornK, hy - 32 * hornK]],
            2, 0x9fe8ff, alpha * 0.7 * hornK);
        }
      }
    }
    if (fighter.state === 'ko') {
      const wisp = 0.35 + 0.2 * Math.sin(t * 3);
      g.fillStyle(0xffffff, wisp * alpha);
      g.fillEllipse(headX, headY - 44 - Math.sin(t * 2) * 4, 16, 22);
    }
  }

  // Yuta's dedicated katana move set. Every state has its own sword
  // language (iaido draw, diagonal chop, lunge thrust, rising moon
  // slash) with anticipation / strike / recovery keyframes — no Yuji
  // boxing poses, no shared skeleton timing. blade = degrees,
  // 0 forward, -90 up, 90 down, 180 pointing back.
  #yutaPose(fighter, t) {
    const { state, stateTick } = fighter;
    const sway = Math.sin(t * 3.4 + fighter.slot * 1.7);
    const idle = {
      frontHand: [20, 30 + sway * 2], backHand: [-15, 25 - sway * 1.5],
      frontFoot: [24, 0], backFoot: [-27, 0], blade: 64 + sway * 3,
    }; // single-hand low guard, blade tip down-forward, staggered stance
    switch (state) {
      case 'run': {
        const swing = Math.sin(t * 12.4);
        return { // blade trails behind while running, free arm pumps
          frontHand: [6, 26], backHand: [-8 - swing * 16, 18],
          frontFoot: [swing * 34, -Math.max(0, Math.cos(t * 12.4)) * 14],
          backFoot: [-swing * 34, -Math.max(0, -Math.cos(t * 12.4)) * 14],
          blade: 148,
        };
      }
      case 'jump':
        return { // blade cocked back over the shoulder, knees tucked unevenly
          frontHand: [-4, -34], backHand: [-26, 8],
          frontFoot: [26, -24], backFoot: [-14, -44], blade: -128,
        };
      case 'dash':
        return { // iaido crouch: hand on the grip at the hip, blade sheathed-back
          frontHand: [0, 27], backHand: [-30, 14],
          frontFoot: [32, -3], backFoot: [-40, -10], blade: 172,
        };
      case 'guard':
      case 'blockstun': {
        const recoil = state === 'blockstun' ? Math.max(0, 1 - stateTick / 12) : 0;
        return { // vertical blade parry in front of the face, free palm braced behind it
          frontHand: [30 - recoil * 8, 8], backHand: [20 - recoil * 6, 22],
          frontFoot: [22, 0], backFoot: [-28, 0], blade: -88 + recoil * 22,
        };
      }
      case 'hitstun':
      case 'launched':
        return { // sword arm flung back, free hand clutches his chest
          frontHand: [-28, -22], backHand: [4, 2],
          frontFoot: [16, -8], backFoot: [-24, -18], blade: -152,
        };
      case 'victory':
        return { // sheathing the katana, free hand behind his head, shy sway
          frontHand: [8, 29], backHand: [-8, -36 + sway * 2],
          frontFoot: [22, 0], backFoot: [-25, 0], blade: 154,
        };
      case 'attack': {
        const attack = attackFor(fighter.characterId, fighter.attackId);
        if (!attack) return idle;
        const wind = Math.min(1, stateTick / Math.max(1, attack.startup));
        const strike = stateTick >= attack.startup
          ? Math.min(1, (stateTick - attack.startup + 1) / 3) : 0;
        const rec = stateTick > attack.startup + attack.active
          ? Math.min(1, (stateTick - attack.startup - attack.active)
            / Math.max(1, attack.recovery)) : 0;
        // keyframes: [frontHand, backHand, frontFoot, backFoot, blade]
        const KEYS = {
          // 1: iaido draw — grip at hip, blade flashes out horizontal
          ground1: [[-14, 25], [-24, 16], [20, 0], [-28, 0], 176,
            [66, -4], [-30, 22], [36, 0], [-30, 0], -6,
            [42, 16], [-18, 24], [28, 0], [-27, 0], 38],
          // 2: two-hand overhead diagonal chop, high-back to low-front
          ground2: [[-18, -54], [-30, -40], [22, 0], [-29, 0], -126,
            [64, 32], [46, 18], [38, 0], [-30, 0], 44,
            [36, 30], [14, 26], [28, 0], [-27, 0], 70],
          // 3: deep lunge thrust, blade level, free arm counterbalances back
          ground3: [[-2, 10], [-16, 20], [18, 0], [-26, 0], -4,
            [88, -5], [-38, 14], [50, 0], [-42, 0], -1,
            [48, 8], [-20, 22], [32, 0], [-30, 0], 26],
          // 4: spinning rising moon slash, crouch low then blade sweeps up
          ground4: [[-26, 38], [-34, 24], [18, 0], [-30, 0], 134,
            [54, -60], [28, -44], [28, -16], [-26, 0], -74,
            [30, -30], [6, 10], [25, 0], [-26, 0], -38],
          // air1: downward diagonal chop in the air
          air1: [[-14, -48], [-26, -34], [22, -20], [-16, -38], -118,
            [62, 34], [42, 20], [30, -14], [-20, -30], 48,
            [36, 28], [12, 22], [24, -18], [-18, -34], 72],
          // air2: rising crescent, blade under then up past the shoulder
          air2: [[-20, 34], [-30, 22], [20, -22], [-18, -36], 128,
            [50, -58], [24, -42], [28, -30], [-22, -18], -70,
            [28, -34], [4, 6], [24, -24], [-18, -34], -34],
          // dash attack: low iaido slash while sliding in
          dashAttack: [[-12, 27], [-26, 16], [30, -3], [-38, -9], 174,
            [70, 10], [-34, 24], [44, 0], [-36, 0], 12,
            [44, 22], [-20, 26], [32, 0], [-30, 0], 52],
        };
        const k = KEYS[fighter.attackId] || KEYS.ground1;
        const frame = (i) => ({
          frontHand: k[i], backHand: k[i + 1], frontFoot: k[i + 2],
          backFoot: k[i + 3], blade: k[i + 4],
        });
        const lerpPt = (a, b, m) => [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m];
        const lerpPose = (a, b, m) => ({
          frontHand: lerpPt(a.frontHand, b.frontHand, m),
          backHand: lerpPt(a.backHand, b.backHand, m),
          frontFoot: lerpPt(a.frontFoot, b.frontFoot, m),
          backFoot: lerpPt(a.backFoot, b.backFoot, m),
          blade: a.blade + (b.blade - a.blade) * m,
        });
        // anticipation eases from idle into the windup key, strike snaps,
        // recovery settles into the follow-through key.
        const windPose = lerpPose(idle, frame(0), wind);
        const strikePose = lerpPose(windPose, frame(5), strike * strike * (3 - 2 * strike));
        return lerpPose(strikePose, frame(10), rec);
      }
      default:
        return idle;
    }
  }

  // Jogo's dedicated move set: hunched heavy stance, flame-claw
  // swipes (never Yuji's boxing, never Yuta's katana), stomping run,
  // crater-first casts. Anticipation / strike / recovery per move.
  #jogoPose(fighter, t) {
    const { state, stateTick } = fighter;
    const sway = Math.sin(t * 2.6 + fighter.slot * 1.7);
    const idle = {
      frontHand: [30, 26 + sway * 2], backHand: [-24, 30 - sway * 1.5],
      frontFoot: [30, 0], backFoot: [-32, 0],
    }; // hunched, claws hanging low and wide, wide planted stance
    switch (state) {
      case 'run': {
        const swing = Math.sin(t * 10.5);
        return { // heavy stomping charge, arms swinging low
          frontHand: [22 - swing * 20, 30], backHand: [-20 + swing * 20, 32],
          frontFoot: [swing * 36, -Math.max(0, Math.cos(t * 10.5)) * 10],
          backFoot: [-swing * 36, -Math.max(0, -Math.cos(t * 10.5)) * 10],
        };
      }
      case 'jump':
        return { // launched by his own crater: arms thrown up, legs tucked
          frontHand: [26, -46], backHand: [-30, -38],
          frontFoot: [24, -30], backFoot: [-20, -46],
        };
      case 'dash':
        return { // low shoulder/head charge, claws trailing
          frontHand: [-16, 34], backHand: [-40, 24],
          frontFoot: [38, -3], backFoot: [-44, -12],
        };
      case 'guard':
      case 'blockstun': {
        const recoil = state === 'blockstun' ? Math.max(0, 1 - stateTick / 12) : 0;
        return { // forearms crossed into an X wall before his face
          frontHand: [34 - recoil * 7, -16], backHand: [32 - recoil * 7, 22],
          frontFoot: [28, 0], backFoot: [-34, 0],
        };
      }
      case 'hitstun':
      case 'launched':
        return { // head snapped back, claws flailing, crater spraying
          frontHand: [-24, -40], backHand: [-44, -6],
          frontFoot: [18, -10], backFoot: [-26, -22],
        };
      case 'victory':
        return { // both claws raised to the sky, crater erupting, roaring
          frontHand: [34, -62 + sway * 3], backHand: [-36, -56 - sway * 3],
          frontFoot: [32, 0], backFoot: [-34, 0],
        };
      case 'attack': {
        const attack = attackFor(fighter.characterId, fighter.attackId);
        if (!attack) return idle;
        const wind = Math.min(1, stateTick / Math.max(1, attack.startup));
        const strike = stateTick >= attack.startup
          ? Math.min(1, (stateTick - attack.startup + 1) / 3) : 0;
        const rec = stateTick > attack.startup + attack.active
          ? Math.min(1, (stateTick - attack.startup - attack.active)
            / Math.max(1, attack.recovery)) : 0;
        const KEYS = {
          // 1: fore-claw horizontal swipe, wound across his chest
          ground1: [[-6, -6], [-28, 28], [26, 0], [-32, 0],
            [78, 2], [-36, 34], [42, 0], [-34, 0],
            [52, 22], [-26, 30], [34, 0], [-32, 0]],
          // 2: reverse back-claw rake, whole torso unwinding
          ground2: [[34, 30], [-38, -22], [28, 0], [-32, 0],
            [6, 36], [84, -8], [44, 0], [-40, -6],
            [26, 30], [52, 14], [36, 0], [-34, 0]],
          // 3: spinning double-claw, both arms scissoring through
          ground3: [[-30, -30], [-42, 18], [24, 0], [-30, 0],
            [74, -26], [66, 30], [40, 0], [-18, -8],
            [48, 4], [30, 34], [34, 0], [-30, 0]],
          // 4: both claws overhead, slam down into the ground
          ground4: [[-12, -64], [-34, -52], [28, 0], [-32, 0],
            [72, 48], [52, 54], [48, 0], [-38, -4],
            [56, 36], [38, 40], [40, 0], [-34, 0]],
          // air1: downward fore-claw rake
          air1: [[-10, -48], [-34, -20], [26, -24], [-20, -42],
            [70, 30], [-30, 26], [34, -16], [-24, -34],
            [48, 26], [-24, 30], [28, -20], [-22, -38]],
          // air2: spinning double-claw slam in the air
          air2: [[-26, -56], [-44, -34], [24, -28], [-22, -44],
            [68, 42], [46, 50], [38, -12], [-26, -26],
            [50, 34], [30, 38], [30, -20], [-24, -36]],
          // dash attack: crater headbutt lunge, claws trailing behind
          dashAttack: [[-22, 30], [-44, 20], [36, -3], [-42, -10],
            [58, -18], [-38, 36], [54, 0], [-40, -6],
            [44, 10], [-30, 32], [42, 0], [-36, 0]],
        };
        const k = KEYS[fighter.attackId] || KEYS.ground1;
        const frame = (i) => ({
          frontHand: k[i], backHand: k[i + 1],
          frontFoot: k[i + 2], backFoot: k[i + 3],
        });
        const lerpPt = (a, b, m) => [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m];
        const lerpPose = (a, b, m) => ({
          frontHand: lerpPt(a.frontHand, b.frontHand, m),
          backHand: lerpPt(a.backHand, b.backHand, m),
          frontFoot: lerpPt(a.frontFoot, b.frontFoot, m),
          backFoot: lerpPt(a.backFoot, b.backFoot, m),
        });
        const windPose = lerpPose(idle, frame(0), wind);
        const strikePose = lerpPose(windPose, frame(4),
          strike * strike * (3 - 2 * strike));
        return lerpPose(strikePose, frame(8), rec);
      }
      default:
        return idle;
    }
  }

  // Kashimo's dedicated move set: staff always in the front hand,
  // battle-maniac forward stance, twirling idle, staff-sweep normals
  // (never Yuji's boxing, never Yuta's katana, never Jogo's claws).
  // staff = degrees, 0 forward, -90 up, 90 down, 180 back.
  #kashimoPose(fighter, t) {
    const { state, stateTick } = fighter;
    const sway = Math.sin(t * 6.2 + fighter.slot * 1.7);
    const beast = (fighter.buffs?.statuses || [])
      .some((s) => s.statusId === 'attack-up');
    // Idle: staff resting across the shoulder, slowly twirling —
    // faster and wilder in Mythical Beast form.
    const twirl = Math.sin(t * (beast ? 7.5 : 2.6)) * (beast ? 26 : 13);
    const idle = {
      frontHand: [16, -22 + sway * 2], backHand: [-20, 26 - sway * 2],
      frontFoot: [30, 0], backFoot: [-30, 0], staff: -128 + twirl,
    };
    switch (state) {
      case 'run': {
        const swing = Math.sin(t * 15);
        return { // staff trailing behind, sparking off the ground
          frontHand: [-6, 24], backHand: [-10 - swing * 18, 16],
          frontFoot: [swing * 38, -Math.max(0, Math.cos(t * 15)) * 13],
          backFoot: [-swing * 38, -Math.max(0, -Math.cos(t * 15)) * 13],
          staff: 158,
        };
      }
      case 'jump':
        return { // staff cocked overhead, knees tucked to pounce down
          frontHand: [2, -46], backHand: [-28, 4],
          frontFoot: [28, -26], backFoot: [-16, -46], staff: -104,
        };
      case 'dash':
        return { // low lightning lunge, staff levelled like a lance
          frontHand: [30, 6], backHand: [-34, 20],
          frontFoot: [40, -3], backFoot: [-46, -12], staff: -4,
        };
      case 'guard':
      case 'blockstun': {
        const recoil = state === 'blockstun' ? Math.max(0, 1 - stateTick / 12) : 0;
        return { // staff held crosswise as a wall, both hands braced
          frontHand: [34 - recoil * 8, -14], backHand: [30 - recoil * 8, 26],
          frontFoot: [28, 0], backFoot: [-32, 0], staff: 84 + recoil * 18,
        };
      }
      case 'hitstun':
      case 'launched':
        return { // staff arm flung wide, free hand clawing at the air
          frontHand: [-34, -34], backHand: [22, -18],
          frontFoot: [18, -10], backFoot: [-26, -22], staff: -168,
        };
      case 'victory':
        return { // staff raised to the sky, head back, laughing
          frontHand: [30, -64 + sway * 3], backHand: [-38, 30],
          frontFoot: [32, 0], backFoot: [-30, 0], staff: -96 + sway * 6,
        };
      case 'attack': {
        const attack = attackFor(fighter.characterId, fighter.attackId);
        if (!attack) return idle;
        const wind = Math.min(1, stateTick / Math.max(1, attack.startup));
        const strike = stateTick >= attack.startup
          ? Math.min(1, (stateTick - attack.startup + 1) / 3) : 0;
        const rec = stateTick > attack.startup + attack.active
          ? Math.min(1, (stateTick - attack.startup - attack.active)
            / Math.max(1, attack.recovery)) : 0;
        // keyframes: [frontHand, backHand, frontFoot, backFoot, staff]
        const KEYS = {
          // 1: forehand horizontal staff sweep across the body
          ground1: [[-22, -18], [-34, 24], [28, 0], [-30, 0], -148,
            [62, -6], [-38, 28], [42, 0], [-32, 0], -8,
            [44, 14], [-26, 26], [34, 0], [-30, 0], 34],
          // 2: full spin, staff whirling around his back into a reverse sweep
          ground2: [[30, 30], [-24, -30], [28, 0], [-30, 0], 138,
            [58, -34], [-44, 10], [44, -6], [-36, 0], -52,
            [40, -12], [-30, 22], [34, 0], [-30, 0], -96],
          // 3: low crouch, staff scoops up in a rising arc (launcher)
          ground3: [[-16, 40], [-38, 30], [24, 0], [-32, 0], 116,
            [56, -58], [-40, 16], [40, -10], [-34, -4], -78,
            [38, -34], [-28, 24], [32, 0], [-30, 0], -118],
          // 4: both hands overhead, staff slams down and discharges
          ground4: [[-14, -62], [-30, -48], [28, 0], [-32, 0], -132,
            [66, 44], [44, 36], [48, 0], [-40, -6], 58,
            [50, 30], [20, 30], [40, 0], [-34, 0], 82],
          // air1: downward diagonal staff chop
          air1: [[-16, -52], [-32, -36], [26, -24], [-18, -42], -124,
            [64, 32], [-36, 24], [34, -16], [-24, -34], 42,
            [46, 26], [-24, 28], [28, -20], [-22, -38], 68],
          // air2: spinning overhead slam in the air
          air2: [[-24, -58], [-40, -40], [24, -28], [-20, -44], -140,
            [62, 46], [40, 40], [38, -12], [-28, -28], 62,
            [48, 34], [16, 34], [30, -20], [-24, -38], 88],
          // dash attack: lance thrust while sliding in
          dashAttack: [[8, 10], [-36, 22], [38, -3], [-44, -10], 168,
            [84, -4], [-42, 26], [52, 0], [-42, -4], -2,
            [52, 14], [-28, 26], [40, 0], [-34, 0], 30],
        };
        const k = KEYS[fighter.attackId] || KEYS.ground1;
        const frame = (i) => ({
          frontHand: k[i], backHand: k[i + 1], frontFoot: k[i + 2],
          backFoot: k[i + 3], staff: k[i + 4],
        });
        const lerpPt = (a, b, m) => [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m];
        const lerpPose = (a, b, m) => ({
          frontHand: lerpPt(a.frontHand, b.frontHand, m),
          backHand: lerpPt(a.backHand, b.backHand, m),
          frontFoot: lerpPt(a.frontFoot, b.frontFoot, m),
          backFoot: lerpPt(a.backFoot, b.backFoot, m),
          staff: a.staff + (b.staff - a.staff) * m,
        });
        const windPose = lerpPose(idle, frame(0), wind);
        const strikePose = lerpPose(windPose, frame(5),
          strike * strike * (3 - 2 * strike));
        return lerpPose(strikePose, frame(10), rec);
      }
      default:
        return idle;
    }
  }


  // Mahito's dedicated move set: loose playful stance, long arms,
  // and Idle Transfiguration morphs instead of punches — pointed
  // spear-hand, side arm grown through the torso, torso-warp sweep,
  // hammer fist. morph* fields (0..1) drive the grown shapes in
  // #signature and interpolate with the keyframes, so the body
  // visibly deforms through anticipation -> strike -> recovery.
  #mahitoPose(fighter, t) {
    const { state, stateTick } = fighter;
    const sway = Math.sin(t * 2.7 + fighter.slot * 1.7);
    const fingerWiggle = Math.sin(t * 7.3 + fighter.slot) * 3;
    const idle = {
      frontHand: [17, 40 + sway * 3 + fingerWiggle],
      backHand: [-15, 43 - sway * 2.5],
      frontFoot: [25, 0], backFoot: [-26, 0],
      morphFront: 0, morphExtra: 0, morphTorso: 0, morphHammer: 0,
    }; // arms hanging long and loose, fingers restless, weight slung
    switch (state) {
      case 'run': {
        const swing = Math.sin(t * 12);
        return { // loping run, long arms swinging past his knees
          frontHand: [12 - swing * 22, 38],
          backHand: [-14 + swing * 22, 40],
          frontFoot: [swing * 38, -Math.max(0, Math.cos(t * 12)) * 14],
          backFoot: [-swing * 38, -Math.max(0, -Math.cos(t * 12)) * 14],
          morphFront: 0, morphExtra: 0.12, morphTorso: 0, morphHammer: 0,
        };
      }
      case 'jump':
        return { // arms thrown wide and dangling, legs trailing unevenly
          frontHand: [38, -30], backHand: [-42, -12],
          frontFoot: [24, -30], backFoot: [-18, -48],
          morphFront: 0.18, morphExtra: 0.25, morphTorso: 0, morphHammer: 0,
        };
      case 'dash':
        return { // body stretches low and long, arms streaming behind
          frontHand: [-34, 30], backHand: [-52, 14],
          frontFoot: [40, -3], backFoot: [-46, -12],
          morphFront: 0, morphExtra: 0.3, morphTorso: 0.45, morphHammer: 0,
        };
      case 'guard':
      case 'blockstun': {
        const recoil = state === 'blockstun'
          ? Math.max(0, 1 - stateTick / 12) : 0;
        return { // forearms crossed into a stitched X, fingers splayed
          frontHand: [29 - recoil * 8, -14],
          backHand: [27 - recoil * 8, 22],
          frontFoot: [25, 0], backFoot: [-28, 0],
          morphFront: 0.1, morphExtra: 0.35, morphTorso: 0, morphHammer: 0,
        };
      }
      case 'hitstun':
      case 'launched':
        return { // limbs flail and stretch wrong, head snapped back
          frontHand: [-30, -42], backHand: [26, -26],
          frontFoot: [18, -12], backFoot: [-26, -24],
          morphFront: 0.3, morphExtra: 0.25, morphTorso: 0.3, morphHammer: 0,
        };
      case 'victory':
        return { // one hand up playing with his hair, other dangling,
          // grinning at the loser — pure Mahito
          frontHand: [16, -52 + sway * 3],
          backHand: [-26, 40 + fingerWiggle],
          frontFoot: [24, 0], backFoot: [-25, 0],
          morphFront: 0, morphExtra: 0.4, morphTorso: 0, morphHammer: 0,
        };
      case 'attack': {
        const attack = attackFor(fighter.characterId, fighter.attackId);
        if (!attack) return idle;
        const wind = Math.min(1, stateTick / Math.max(1, attack.startup));
        const strike = stateTick >= attack.startup
          ? Math.min(1, (stateTick - attack.startup + 1) / 3) : 0;
        const rec = stateTick > attack.startup + attack.active
          ? Math.min(1, (stateTick - attack.startup - attack.active)
            / Math.max(1, attack.recovery)) : 0;
        // keyframes: [frontHand, backHand, frontFoot, backFoot,
        //             morphFront, morphExtra, morphTorso, morphHammer]
        const KEYS = {
          // 1: arm coils back, then stretches into a pointed spear-hand
          ground1: [[-28, 6], [-34, 34], [24, 0], [-28, 0], 0.15, 0, 0, 0,
            [72, -2], [-44, 38], [44, 0], [-34, 0], 1, 0.1, 0, 0,
            [44, 18], [-28, 36], [32, 0], [-28, 0], 0.35, 0, 0, 0],
          // 2: a third arm grows through his side and rakes across
          ground2: [[30, 34], [-30, -16], [25, 0], [-27, 0], 0, 0.25, 0, 0,
            [2, 40], [58, -14], [42, 0], [-38, -5], 0, 1, 0.15, 0,
            [20, 36], [34, 12], [32, 0], [-28, 0], 0, 0.4, 0, 0],
          // 3: torso warps and sweeps, whole upper body stretches over
          ground3: [[-24, -24], [-40, 16], [23, 0], [-29, 0], 0, 0.2, 0.25, 0,
            [66, 8], [40, 34], [44, 0], [-20, -8], 0.25, 0.4, 1, 0,
            [42, 24], [10, 36], [32, 0], [-28, 0], 0, 0.15, 0.35, 0],
          // 4: forearm swells into a hammer fist, overhead slam
          ground4: [[-16, -58], [-36, -34], [26, 0], [-30, 0], 0, 0.15, 0, 0.35,
            [70, 44], [-46, 34], [48, 0], [-38, -5], 0, 0.3, 0.2, 1,
            [50, 34], [-30, 36], [38, 0], [-32, 0], 0, 0.1, 0, 0.45],
          // air1: diving spear-hand, arm stretched long below him
          air1: [[-20, -42], [-38, -14], [24, -26], [-18, -44], 0.2, 0.2, 0, 0,
            [66, 34], [-42, 20], [32, -16], [-24, -36], 1, 0.3, 0.1, 0,
            [44, 28], [-28, 28], [27, -22], [-21, -40], 0.4, 0.1, 0, 0],
          // air2: hammer arm grown huge, spike slam downward
          air2: [[-26, -56], [-42, -30], [23, -30], [-20, -46], 0, 0.2, 0, 0.4,
            [64, 52], [-44, 28], [36, -12], [-27, -28], 0, 0.35, 0.2, 1,
            [46, 38], [-30, 32], [29, -20], [-23, -38], 0, 0.1, 0, 0.5],
          // dash attack: body elongates into a lunge, spear-hand first
          dashAttack: [[-18, 24], [-44, 12], [36, -3], [-44, -10], 0.2, 0.3, 0.4, 0,
            [80, -4], [-50, 30], [52, 0], [-42, -5], 1, 0.4, 0.7, 0,
            [48, 16], [-32, 32], [38, 0], [-33, 0], 0.35, 0.15, 0.25, 0],
        };
        const k = KEYS[fighter.attackId] || KEYS.ground1;
        const frame = (i) => ({
          frontHand: k[i], backHand: k[i + 1],
          frontFoot: k[i + 2], backFoot: k[i + 3],
          morphFront: k[i + 4], morphExtra: k[i + 5],
          morphTorso: k[i + 6], morphHammer: k[i + 7],
        });
        const lerpPt = (a, b, m) => [a[0] + (b[0] - a[0]) * m,
          a[1] + (b[1] - a[1]) * m];
        const lerpPose = (a, b, m) => ({
          frontHand: lerpPt(a.frontHand, b.frontHand, m),
          backHand: lerpPt(a.backHand, b.backHand, m),
          frontFoot: lerpPt(a.frontFoot, b.frontFoot, m),
          backFoot: lerpPt(a.backFoot, b.backFoot, m),
          morphFront: a.morphFront + (b.morphFront - a.morphFront) * m,
          morphExtra: a.morphExtra + (b.morphExtra - a.morphExtra) * m,
          morphTorso: a.morphTorso + (b.morphTorso - a.morphTorso) * m,
          morphHammer: a.morphHammer + (b.morphHammer - a.morphHammer) * m,
        });
        const windPose = lerpPose(idle, frame(0), wind);
        const strikePose = lerpPose(windPose, frame(8),
          strike * strike * (3 - 2 * strike));
        return lerpPose(strikePose, frame(16), rec);
      }
      default:
        return idle;
    }
  }

  // Kenjaku's dedicated move set: a conductor, not a brawler. One
  // hand stays raised giving orders from the wide sleeve, the other
  // rests hidden; normals are palm ripple / spirit bite /
  // anti-gravity lift / spirit+palm together. He glides more than
  // he runs, guards behind a wall of sleeve, and wins with a raised
  // hand and a patient smile.
  // 伏黑甚尔 independent motion module: loose predator stance,
  // weapon-mixed normals (天逆鉾→释魂刀→游云→万里锁), cocky
  // victory lean-back. Weapon choice rides pose.weapon.
  #tojiPose(fighter, t) {
    const { state, stateTick } = fighter;
    const hunt = (fighter.buffs?.statuses || [])
      .some((s) => s.statusId === 'toji-hunt');
    const sway = Math.sin(t * 3.8 + fighter.slot) * 3;
    const idle = {
      frontHand: [36 + sway, -16], backHand: [-26 - sway, 30],
      frontFoot: [30, 0], backFoot: [-29, 0],
      weapon: hunt ? 'staff' : 'spear',
      weaponAngle: hunt ? -1.2 + Math.sin(t * 7) * 0.3 : 2.35,
    }; // front hand raised loose like the reference, spear reverse-grip
    switch (state) {
      case 'run': {
        const swing = Math.sin(t * 16.5);
        return {
          frontHand: [swing * 38, 6 - Math.abs(swing) * 14],
          backHand: [-swing * 38, 6 - Math.abs(swing) * 14],
          frontFoot: [swing * 46, -Math.max(0, Math.cos(t * 16.5)) * 16],
          backFoot: [-swing * 46, -Math.max(0, -Math.cos(t * 16.5)) * 16],
          weapon: 'spear', weaponAngle: 1.9 + swing * 0.4,
        };
      }
      case 'jump':
      case 'fall':
      case 'doubleJump': {
        const up = state === 'doubleJump' ? -16 : state === 'jump' ? -8 : 10;
        return {
          frontHand: [42, -34 + up], backHand: [-38, -4 - up],
          frontFoot: [34, -30], backFoot: [-24, -48],
          weapon: 'soul', weaponAngle: -0.9,
        };
      }
      case 'dash':
        return {
          frontHand: [-48, 26], backHand: [44, -8],
          frontFoot: [44, -4], backFoot: [-50, -12],
          weapon: 'spear', weaponAngle: 2.9,
        };
      case 'guard':
      case 'blockstun': {
        const recoil = state === 'blockstun'
          ? Math.max(0, 1 - stateTick / 12) : 0;
        return { // forearms crossed like a wall, chain wrapped round
          frontHand: [32 - recoil * 8, -22],
          backHand: [28 - recoil * 8, 14],
          frontFoot: [28, 0], backFoot: [-31, 0],
          weapon: 'chain', weaponAngle: 0.2,
        };
      }
      case 'hitstun':
      case 'launched': {
        const r = Math.max(0, 1 - stateTick / 16);
        return {
          frontHand: [-44 - r * 14, -26], backHand: [-50, 24],
          frontFoot: [26, -10], backFoot: [-30, -20],
          weapon: 'spear', weaponAngle: 2.4,
        };
      }
      case 'victory':
        return { // head back, chest out, spear spinning loose
          frontHand: [-30, -62 + Math.sin(t * 3) * 3],
          backHand: [-28, 26],
          frontFoot: [27, 0], backFoot: [-26, 0],
          weapon: 'spear', spin: true,
          weaponAngle: -0.7 + Math.sin(t * 9) * 0.5,
        };
      case 'attack': {
        const attack = attackFor(fighter.characterId, fighter.attackId);
        if (!attack) return idle;
        const wind = Math.min(1, stateTick / Math.max(1, attack.startup));
        const strike = stateTick >= attack.startup
          ? Math.min(1, (stateTick - attack.startup + 1) / 3) : 0;
        const rec = stateTick > attack.startup + attack.active
          ? Math.min(1, (stateTick - attack.startup - attack.active)
            / Math.max(1, attack.recovery)) : 0;
        const ext = strike * (1 - rec * 0.7);
        const pull = (1 - strike) * wind;
        switch (fighter.attackId) {
          case 'ground1': // 天逆鉾 reverse-grip stab
            return {
              frontHand: [36 - pull * 58 + ext * 72, -14 + ext * 8],
              backHand: [-30, 22],
              frontFoot: [30 + ext * 18, 0], backFoot: [-29 - ext * 10, 0],
              weapon: 'spear', weaponAngle: pull > 0.4 ? 2.5 : -0.08,
            };
          case 'ground2': // 释魂刀 wide horizontal draw-cut
            return {
              frontHand: [36 - pull * 84 + ext * 62, -16 - pull * 52 + ext * 26],
              backHand: [-26 + pull * 44 - ext * 30, 18],
              frontFoot: [30 + ext * 20, 0], backFoot: [-29 - ext * 12, 0],
              weapon: 'soul', weaponAngle: pull > 0.4 ? 2.2 : -0.12,
            };
          case 'ground3': // 游云 overhead three-section whirl
            return {
              frontHand: [20 - pull * 40 + ext * 52, -70 - pull * 26 + ext * 44],
              backHand: [-34, 14],
              frontFoot: [30 + ext * 16, 0], backFoot: [-31 - ext * 12, 0],
              weapon: 'staff',
              weaponAngle: -2.4 + (stateTick / attack.total) * 6.2,
            };
          case 'ground4': // 万里锁 full-body chain sweep
            return {
              frontHand: [30 - pull * 86 + ext * 78, -10 - pull * 46 + ext * 16],
              backHand: [-20 + pull * 50 - ext * 44, 8],
              frontFoot: [32 + ext * 24, 0], backFoot: [-30 - ext * 16, 0],
              weapon: 'chain', weaponAngle: pull > 0.4 ? 2.6 : -0.05,
            };
          case 'air1': // 释魂刀 falling draw-cut
            return {
              frontHand: [30 - pull * 56 + ext * 66, -52 + ext * 72],
              backHand: [-38, 6],
              frontFoot: [30, -22], backFoot: [-24, -40],
              weapon: 'soul', weaponAngle: pull > 0.4 ? -2.0 : 0.7,
            };
          case 'air2': // 游云 spinning slam
            return {
              frontHand: [24 - pull * 44 + ext * 58, -64 + ext * 62],
              backHand: [-40, 2],
              frontFoot: [32, -18], backFoot: [-26, -38],
              weapon: 'staff',
              weaponAngle: -2.2 + (stateTick / attack.total) * 6.8,
            };
          case 'dashAttack': // 天逆鉾 lunging stab
            return {
              frontHand: [10 - pull * 44 + ext * 92, -6],
              backHand: [-46, 24],
              frontFoot: [42, -3], backFoot: [-48, -10],
              weapon: 'spear', weaponAngle: pull > 0.4 ? 2.7 : 0,
            };
          default:
            return idle;
        }
      }
      default:
        return idle;
    }
  }

  // Toji's four weapons, drawn from the hand point at an angle.
  // kind: spear 天逆鉾 / soul 释魂刀 / staff 游云 / chain 万里锁.
  #tojiWeapon(g, fighter, pose, hx, hy, alpha, t) {
    const f = fighter.facing;
    const kind = pose.weapon || 'spear';
    const ang = (pose.weaponAngle ?? 0) * f + (f < 0 ? Math.PI : 0);
    const dx = Math.cos(ang); const dy = Math.sin(ang);
    const px = -dy; const py = dx;
    const at = (len, off = 0) => [hx + dx * len + px * off,
      hy + dy * len + py * off];
    if (kind === 'spear') {
      poly(g, [at(14, 7), at(62, 3), at(84, 0), at(62, -4), at(14, -7)],
        0xd7dde6, alpha);
      poly(g, [at(14, 0), at(62, 1), at(84, 0), at(62, -4), at(14, -7)],
        0x9aa6b8, alpha * 0.85);
      line(g, [at(12, 13), at(12, -13)], 5, 0x3c4454, alpha);
      line(g, [at(12, 13), at(16, 16)], 4, 0x3c4454, alpha);
      line(g, [at(12, -13), at(16, -16)], 4, 0x3c4454, alpha);
      line(g, [at(-16), at(12)], 6, 0x23262e, alpha);
      const gem = at(2);
      g.fillStyle(0x8fb8d8, alpha);
      g.fillCircle(gem[0], gem[1], 3.2);
      if (pose.spin) {
        g.lineStyle(2.4, 0x8fb8d8, alpha * 0.55);
        g.strokeCircle(hx, hy - 6, 34);
      }
    } else if (kind === 'soul') {
      const tip = at(118, 10);
      poly(g, [at(16, 5), at(78, 8), tip, at(76, -3), at(16, -5)],
        0xe8ecf2, alpha);
      poly(g, [at(16, -5), at(76, -3), tip, at(70, 1), at(16, 0)],
        0xaeb9ca, alpha * 0.9);
      line(g, [at(22, 1), at(58, 3), at(96, 7)], 2,
        0x9fd4ff, alpha * (0.55 + 0.3 * Math.sin(t * 11)));
      line(g, [at(14, 8), at(14, -8)], 4.4, 0x2c3757, alpha);
      line(g, [at(-20), at(14)], 5.6, 0x1c1f28, alpha);
      line(g, [at(-14, 3), at(-6, -3), at(2, 3), at(10, -3)],
        1.8, 0x8fb8d8, alpha * 0.9);
    } else if (kind === 'staff') {
      const j1 = at(52);
      const a2 = ang + Math.sin(t * 13 + fighter.slot) * 0.85;
      const j2 = [j1[0] + Math.cos(a2) * 48, j1[1] + Math.sin(a2) * 48];
      const a3 = a2 + Math.sin(t * 13 + fighter.slot + 1.4) * 1.15;
      const j3 = [j2[0] + Math.cos(a3) * 48, j2[1] + Math.sin(a3) * 48];
      for (const [s, e] of [[[hx, hy], j1], [j1, j2], [j2, j3]]) {
        line(g, [s, e], 8.5, 0x8a3324, alpha);
        line(g, [s, e], 3.4, 0xc65a3a, alpha * 0.9);
      }
      for (const j of [j1, j2]) {
        g.fillStyle(0xc9a24d, alpha);
        g.fillCircle(j[0], j[1], 4.6);
      }
      g.fillStyle(0x6e2417, alpha);
      g.fillCircle(hx, hy, 5); g.fillCircle(j3[0], j3[1], 5);
    } else {
      const links = 11;
      let prev = [hx, hy];
      for (let i = 1; i <= links; i += 1) {
        const k = i / links;
        const wave = Math.sin(t * 17 - i * 0.9) * 13 * k;
        const pt = at(15 * i, wave);
        g.lineStyle(3.6, 0x8a94a6, alpha);
        g.strokeEllipse((prev[0] + pt[0]) / 2, (prev[1] + pt[1]) / 2,
          15, 9);
        prev = pt;
      }
      poly(g, [at(168, 6), at(196, 0), at(168, -6)], 0xd7dde6, alpha);
    }
  }

  #kenjakuPose(fighter, t) {
    const { state, stateTick } = fighter;
    const sway = Math.sin(t * 2.2 + fighter.slot * 1.7);
    const conduct = Math.sin(t * 3.1 + fighter.slot) * 4;
    const idle = {
      frontHand: [26, -6 + conduct], backHand: [-14, 34],
      frontFoot: [23, 0], backFoot: [-25, 0],
    }; // front hand raised conducting, back hand lost in the sleeve
    switch (state) {
      case 'run': {
        const swing = Math.sin(t * 11);
        return { // gliding steps, robe trailing, hand still raised
          frontHand: [24 - swing * 7, -2 + conduct * 0.6],
          backHand: [-18 + swing * 10, 32],
          frontFoot: [swing * 34, -Math.max(0, Math.cos(t * 11)) * 11],
          backFoot: [-swing * 34, -Math.max(0, -Math.cos(t * 11)) * 11],
        };
      }
      case 'jump':
        return { // sleeves billowing, legs tucked under the hakama
          frontHand: [34, -34], backHand: [-38, -16],
          frontFoot: [20, -34], backFoot: [-14, -50],
        };
      case 'dash':
        return { // low glide, both sleeves streaming behind him
          frontHand: [-26, 18], backHand: [-46, 30],
          frontFoot: [38, -3], backFoot: [-42, -10],
        };
      case 'guard':
      case 'blockstun': {
        const recoil = state === 'blockstun'
          ? Math.max(0, 1 - stateTick / 12) : 0;
        return { // wall of wide sleeve raised before him
          frontHand: [30 - recoil * 7, -24],
          backHand: [24 - recoil * 7, 26],
          frontFoot: [24, 0], backFoot: [-27, 0],
        };
      }
      case 'hitstun':
      case 'launched':
        return { // composure cracks: sleeves flung wide, head back
          frontHand: [-34, -40], backHand: [30, -30],
          frontFoot: [17, -11], backFoot: [-25, -22],
        };
      case 'victory':
        return { // hand raised in gentle command, spirits circling,
          // patient smile — the plan proceeds
          frontHand: [30, -54 + sway * 2.5], backHand: [-18, 34],
          frontFoot: [23, 0], backFoot: [-24, 0],
        };
      case 'attack': {
        const attack = attackFor(fighter.characterId, fighter.attackId);
        if (!attack) return idle;
        const wind = Math.min(1, stateTick / Math.max(1, attack.startup));
        const strike = stateTick >= attack.startup
          ? Math.min(1, (stateTick - attack.startup + 1) / 3) : 0;
        const rec = stateTick > attack.startup + attack.active
          ? Math.min(1, (stateTick - attack.startup - attack.active)
            / Math.max(1, attack.recovery)) : 0;
        // keyframes: [frontHand, backHand, frontFoot, backFoot]
        const KEYS = {
          // 1: palm drawn to his chest, then opened — ripple rings
          ground1: [[2, 16], [-16, 34], [23, 0], [-25, 0],
            [58, -4], [-30, 36], [38, 0], [-30, 0],
            [40, 6], [-22, 34], [30, 0], [-27, 0]],
          // 2: two fingers flick — a spirit lunges in and bites
          ground2: [[36, -34], [-14, 34], [23, 0], [-25, 0],
            [62, 14], [-34, 36], [40, 0], [-32, -4],
            [44, 4], [-24, 34], [31, 0], [-28, 0]],
          // 3: palm pressed down then lifted — anti-gravity field
          ground3: [[30, 38], [-12, 30], [26, 0], [-28, 0],
            [46, -52], [-36, 22], [38, -6], [-30, 0],
            [38, -24], [-24, 30], [30, 0], [-27, 0]],
          // 4: both hands conduct — spirit and palm shock together
          ground4: [[-8, -44], [-40, -28], [24, 0], [-28, 0],
            [64, 10], [44, 34], [46, 0], [-38, -5],
            [46, 16], [10, 36], [34, 0], [-30, 0]],
          // air1: palm ripple downward-forward
          air1: [[0, -30], [-30, 6], [22, -28], [-16, -46],
            [56, 22], [-44, 24], [30, -16], [-22, -38],
            [40, 14], [-28, 22], [25, -22], [-19, -42]],
          // air2: gravity slam — both palms drive down
          air2: [[-6, -56], [-42, -40], [21, -30], [-18, -48],
            [52, 46], [30, 50], [34, -12], [-25, -28],
            [42, 34], [6, 40], [27, -20], [-21, -38]],
          // dash attack: gliding point, spirit spearing ahead of him
          dashAttack: [[8, -18], [-44, 24], [36, -3], [-42, -10],
            [72, -8], [-52, 32], [50, 0], [-40, -5],
            [48, 6], [-32, 32], [36, 0], [-31, 0]],
        };
        const k = KEYS[fighter.attackId] || KEYS.ground1;
        const frame = (i) => ({
          frontHand: k[i], backHand: k[i + 1],
          frontFoot: k[i + 2], backFoot: k[i + 3],
        });
        const lerpPt = (a, b, m) => [a[0] + (b[0] - a[0]) * m,
          a[1] + (b[1] - a[1]) * m];
        const lerpPose = (a, b, m) => ({
          frontHand: lerpPt(a.frontHand, b.frontHand, m),
          backHand: lerpPt(a.backHand, b.backHand, m),
          frontFoot: lerpPt(a.frontFoot, b.frontFoot, m),
          backFoot: lerpPt(a.backFoot, b.backFoot, m),
        });
        const windPose = lerpPose(idle, frame(0), wind);
        const strikePose = lerpPose(windPose, frame(4),
          strike * strike * (3 - 2 * strike));
        return lerpPose(strikePose, frame(8), rec);
      }
      default:
        return idle;
    }
  }

  #newcomerPose(fighter, t) {
    const { state, stateTick, characterId: id } = fighter;
    const form = (fighter.buffs?.statuses || []).some((s) =>
      ['nanami-overtime', 'maki-asura', 'nobara-array', 'yuki-limit']
        .includes(s.statusId));
    const idleBy = {
      nanami: { frontHand: [30, 18], backHand: [-14, 24], frontFoot: [24, 0], backFoot: [-26, 0], blade: 58 },
      maki: { frontHand: [34, 8], backHand: [-30, 16], frontFoot: [28, 0], backFoot: [-30, 0], blade: -18 },
      megumi: { frontHand: [24, 22], backHand: [8, 28], frontFoot: [24, 0], backFoot: [-26, 0], blade: 40 },
      nobara: { frontHand: [32, -22], backHand: [-18, 18], frontFoot: [26, 0], backFoot: [-27, 0], blade: -52 },
      yuki: { frontHand: [30, 10], backHand: [-22, 20], frontFoot: [27, 0], backFoot: [-29, 0], blade: 20 },
      higuruma: { frontHand: [28, 16], backHand: [-18, 26], frontFoot: [24, 0], backFoot: [-26, 0], blade: 46 },
    };
    const idle = idleBy[id];
    if (state === 'run') {
      const rate = id === 'maki' ? 17 : id === 'nanami' ? 12.5 : 14.5;
      const swing = Math.sin(t * rate) * (id === 'maki' ? 38 : 32);
      return { ...idle,
        frontHand: [idle.frontHand[0] + swing * 0.42, idle.frontHand[1] + 4],
        backHand: [idle.backHand[0] - swing * 0.42, idle.backHand[1] + 2],
        frontFoot: [swing, -Math.max(0, Math.cos(t * rate)) * 16],
        backFoot: [-swing, -Math.max(0, -Math.cos(t * rate)) * 16] };
    }
    if (state === 'jump') return { ...idle, frontHand: [30, -14],
      backHand: [-26, 4], frontFoot: [24, -28], backFoot: [-19, -44] };
    if (state === 'dash') return { ...idle, frontHand: [-28, 22],
      backHand: [-44, 8], frontFoot: [32, -4], backFoot: [-40, -12] };
    if (state === 'guard' || state === 'blockstun') {
      return { ...idle, frontHand: [28, 2], backHand: [16, 18],
        frontFoot: [22, 0], backFoot: [-26, 0], blade: id === 'nanami' ? -64 : idle.blade };
    }
    if (state === 'hitstun' || state === 'launched') {
      return { ...idle, frontHand: [-8, -34], backHand: [-36, -12],
        frontFoot: [18, -10], backFoot: [-24, -20] };
    }
    if (state === 'victory') {
      const sway = Math.sin(t * 2.4) * 3;
      if (id === 'nanami') return { ...idle, frontHand: [26, -34 + sway], backHand: [-18, 26] };
      if (id === 'maki') return { ...idle, frontHand: [48, -30 + sway], backHand: [-48, -18 - sway] };
      if (id === 'megumi') return { ...idle, frontHand: [20, 30], backHand: [2, 34] };
      if (id === 'nobara') return { ...idle, frontHand: [30, -66 + sway], backHand: [-24, 8] };
      if (id === 'higuruma') return { ...idle, frontHand: [34, -58 + sway], backHand: [-20, 24], blade: -70 }; // gavel raised: 结审
      return { ...idle, frontHand: [44, -44 + sway], backHand: [-30, 16] };
    }
    if (state === 'attack' && fighter.attackId) {
      const atk = attackFor(id, fighter.attackId, form);
      if (!atk) return idle;
      const windup = Math.min(1, stateTick / Math.max(1, atk.startup));
      const strike = stateTick >= atk.startup
        ? Math.min(1, (stateTick - atk.startup + 1) / 3) : 0;
      const recover = stateTick > atk.startup + atk.active
        ? Math.min(1, (stateTick - atk.startup - atk.active) / atk.recovery) : 0;
      const ex = strike * (1 - recover * 0.72);
      const pull = (1 - strike) * windup;
      const stage = fighter.attackId;
      if (id === 'nanami') {
        // Heavy blunt-blade chops: overhead / horizontal / rising / smash.
        const blade = stage === 'ground2' ? -70 + ex * 130
          : stage === 'ground3' ? 74 - ex * 132
            : stage === 'ground4' || stage === 'air2' ? -96 + ex * 168
              : -62 + ex * 122;
        return { frontHand: [26 - pull * 30 + ex * 58, 8 - pull * 26 + ex * 14],
          backHand: [-16 + ex * 22, 24], blade,
          frontFoot: [24 + ex * 18, fighter.grounded ? 0 : -16],
          backFoot: [-26 - ex * 8, fighter.grounded ? 0 : -30] };
      }
      if (id === 'maki') {
        // Dual-blade alternation, final spinning cross slash.
        const front = stage !== 'ground2';
        return { frontHand: front ? [30 - pull * 26 + ex * 66, 2 - pull * 18 + ex * 16] : [18 - ex * 26, 22],
          backHand: front ? [-30 - ex * 18, 14] : [-30 - pull * 28 + ex * 92, -2 - pull * 14 + ex * 12],
          blade: stage === 'ground4' || stage === 'air2' ? -100 + ex * 190 : -56 + ex * 124,
          frontFoot: [28 + ex * 18, fighter.grounded ? 0 : -18],
          backFoot: [-30 - ex * 10, fighter.grounded ? 0 : -32] };
      }
      if (id === 'megumi') {
        // Plain body strikes; shikigami do the heavy work.
        return { frontHand: [24 - pull * 22 + ex * 52, 10 - pull * 12],
          backHand: [-14 + ex * 18, 24], blade: 30,
          frontFoot: [24 + ex * 14, fighter.grounded ? 0 : -16],
          backFoot: [-26, fighter.grounded ? 0 : -30] };
      }
      if (id === 'nobara') {
        // Hammer swings: overhead smash / side swing / rising / slam.
        const blade = stage === 'ground2' ? -78 + ex * 138
          : stage === 'ground3' ? 66 - ex * 126
            : stage === 'ground4' || stage === 'air2' ? -104 + ex * 176
              : -72 + ex * 130;
        return { frontHand: [28 - pull * 26 + ex * 56, -8 - pull * 30 + ex * 26],
          backHand: [-18 + ex * 20, 18], blade,
          frontFoot: [26 + ex * 16, fighter.grounded ? 0 : -16],
          backFoot: [-27 - ex * 8, fighter.grounded ? 0 : -30] };
      }
      if (id === 'higuruma') {
        // Heavy gavel chops: overhead / horizontal / rising / slam.
        const blade = stage === 'ground2' ? -76 + ex * 136
          : stage === 'ground3' ? 70 - ex * 128
            : stage === 'ground4' || stage === 'air2' ? -102 + ex * 172
              : -68 + ex * 126;
        return { frontHand: [27 - pull * 28 + ex * 56, 2 - pull * 30 + ex * 22],
          backHand: [-17 + ex * 20, 24], blade,
          frontFoot: [24 + ex * 17, fighter.grounded ? 0 : -16],
          backFoot: [-26 - ex * 8, fighter.grounded ? 0 : -30] };
      }
      // Yuki virtual-mass punches/kick.
      if (stage === 'ground3') return { frontHand: [12 - ex * 20, 22],
        backHand: [-26, 12], blade: 10,
        frontFoot: [27 + ex * 64, -ex * 76], backFoot: [-29, 0] };
      return { frontHand: [28 - pull * 30 + ex * 68, 4 - pull * 16 + ex * 8],
        backHand: [-20 + ex * 24, 20], blade: 16,
        frontFoot: [27 + ex * 18, fighter.grounded ? 0 : -16],
        backFoot: [-29 - ex * 10, fighter.grounded ? 0 : -32] };
    }
    return idle;
  }

  #newcomerSignature(g, fighter, p, x, groundY, shoulderX, shoulderY, headX, headY, alpha, t) {
    const f = fighter.facing;
    const id = fighter.characterId;
    const pose = this.#pose(fighter, t);
    const prof = BODY_PROFILES[id];
    const handX = shoulderX + f * pose.frontHand[0] * prof.arm;
    const handY = shoulderY + pose.frontHand[1] * prof.arm;
    const backX = shoulderX + f * pose.backHand[0] * prof.arm;
    const backY = shoulderY + pose.backHand[1] * prof.arm;
    const statuses = fighter.buffs?.statuses || [];
    const has = (sid) => statuses.some((s) => s.statusId === sid);
    const hipY = groundY - prof.leg + 8;
    if (id === 'nanami') {
      const form = has('nanami-overtime');
      // Spotted-cloth blunt blade in the front hand, cyan energy flow.
      const ang = ((pose.blade ?? 58) * Math.PI) / 180;
      const dx = f * Math.cos(ang); const dy = Math.sin(ang);
      const nx = -dy; const ny = dx;
      const tipX = handX + dx * 86; const tipY = handY + dy * 86;
      line(g, [[handX - dx * 16, handY - dy * 16], [handX, handY]], 6.4, 0x4a3626, alpha);
      poly(g, [[handX + nx * 8, handY + ny * 8], [handX - nx * 8, handY - ny * 8],
        [tipX - nx * 6.4, tipY - ny * 6.4], [tipX + nx * 6.4, tipY + ny * 6.4]],
        0xd8cdb4, alpha);
      for (let i = 1; i <= 4; i += 1) {
        const sx = handX + dx * i * 19 + nx * (i % 2 ? 3 : -3);
        const sy = handY + dy * i * 19 + ny * (i % 2 ? 3 : -3);
        g.fillStyle(0x8a7a5a, alpha); g.fillCircle(sx, sy, 2.8);
      }
      line(g, [[handX + nx * 9, handY + ny * 9], [tipX + nx * 7.4, tipY + ny * 7.4]],
        2.6, 0x2fd4c4, alpha * (form ? 0.98 : 0.75));
      // Tie: neat spotted knot normally, loosened + flying in form.
      const sway = Math.sin(t * 4.6 + fighter.slot) * (form ? 7 : 2.4)
        - Math.max(-9, Math.min(9, (fighter.vx || 0) * 0.9));
      const tieTopY = shoulderY + 8;
      const tieLen = form ? 58 : 46;
      poly(g, [[shoulderX + f * 4 - 5, tieTopY], [shoulderX + f * 4 + 5, tieTopY],
        [shoulderX + f * 4 + sway, tieTopY + tieLen],
        [shoulderX + f * 4 - 4 + sway, tieTopY + tieLen - 8]],
        0xa8b83a, alpha);
      for (let i = 0; i < 4; i += 1) {
        g.fillStyle(0x5e6e1e, alpha);
        g.fillCircle(shoulderX + f * 4 + sway * (i / 4) + (i % 2 ? 2 : -2),
          tieTopY + 10 + i * 11, 2.2);
      }
      if (form) {
        // Jacket off: blue shirt + rolled sleeves + ratio aura.
        poly(g, [[shoulderX - 17, shoulderY - 2], [shoulderX + 17, shoulderY - 2],
          [x + 14, hipY + 6], [x - 14, hipY + 6]], 0x3a6ea8, alpha);
        line(g, [[shoulderX + f * 4, shoulderY + 4], [x + f * 2, hipY + 4]],
          2.4, 0x24486e, alpha);
        const pulse = 0.6 + 0.4 * Math.sin(t * 11);
        g.lineStyle(3.4, 0x2fd4c4, alpha * 0.55 * pulse);
        g.strokeEllipse(x, groundY - 80, 124, 188);
        line(g, [[x + f * 58, groundY - 176], [x - f * 26, groundY - 6]],
          3, 0xeafffb, alpha * 0.8 * pulse);
      }
      // Brown belt + buckle.
      poly(g, [[x - 16, hipY], [x + 16, hipY], [x + 16, hipY + 7], [x - 16, hipY + 7]],
        0x6e4a2a, alpha);
      poly(g, [[x - 6, hipY], [x + 6, hipY], [x + 6, hipY + 7], [x - 6, hipY + 7]],
        0xc9a24d, alpha);
    } else if (id === 'maki') {
      const form = has('maki-asura');
      const counter = has('maki-counter');
      // Dual blades: Split Soul Katana front, curved blade back.
      // Playful Cloud replaces them during I.
      if (fighter.skillId === 'maki-playful-cloud' && fighter.state === 'skill') {
        let px = handX; let py = handY;
        for (let i = 0; i < 3; i += 1) {
          const a = t * 17 + i * 1.15;
          const nx2 = handX + f * Math.cos(a) * (34 + i * 30);
          const ny2 = handY + Math.sin(a) * (30 + i * 24);
          line(g, [[px, py], [nx2, ny2]], 4.6, 0x5a6474, alpha);
          segment(g, px, py, nx2, ny2, 10, 8, i % 2 ? 0x8a3324 : 0xa83a24, alpha);
          px = nx2; py = ny2;
        }
      } else {
        const ang = ((pose.blade ?? -18) * Math.PI) / 180;
        const dx = f * Math.cos(ang); const dy = Math.sin(ang);
        line(g, [[handX - dx * 14, handY - dy * 14], [handX, handY]], 5.6, 0x24304a, alpha);
        poly(g, [[handX - dy * 3.2, handY + dx * 3.2], [handX + dy * 3.2, handY - dx * 3.2],
          [handX + dx * 84, handY + dy * 84]], 0xeaf6ff, alpha);
        line(g, [[handX, handY], [handX + dx * 78, handY + dy * 78]],
          1.8, 0x9fd4ff, alpha * 0.9);
        const a2 = pose.blade2 !== undefined ? (pose.blade2 * Math.PI) / 180 : ang + 2.5;
        const dx2 = f * Math.cos(a2); const dy2 = Math.sin(a2);
        line(g, [[backX - dx2 * 12, backY - dy2 * 12], [backX, backY]], 5.2, 0x3a2c28, alpha);
        poly(g, [[backX - dy2 * 3, backY + dx2 * 3], [backX + dy2 * 3, backY - dx2 * 3],
          [backX + dx2 * 66 + dy2 * 12, backY + dy2 * 66 - dx2 * 12]], 0xcfe8d8, alpha);
      }
      // Silver belt + muscle lines on arms/torso.
      poly(g, [[x - 15, hipY], [x + 15, hipY], [x + 15, hipY + 6], [x - 15, hipY + 6]],
        0xc8ccd4, alpha);
      line(g, [[shoulderX - 10, shoulderY + 20], [shoulderX + 10, shoulderY + 20]],
        2.2, 0x343a48, alpha * 0.9);
      line(g, [[shoulderX, shoulderY + 24], [x, hipY - 2]], 2.2, 0x343a48, alpha * 0.9);
      if (form || counter) {
        const pulse = 0.6 + 0.4 * Math.sin(t * 13);
        g.lineStyle(3.2, counter ? 0xa8ffc8 : 0x3fae6a, alpha * 0.6 * pulse);
        g.strokeEllipse(x, groundY - 80, 118, 184);
        g.fillStyle(0xa8ffc8, alpha * 0.95);
        g.fillCircle(headX + f * 9, headY - 2, 2.6);
      }
    } else if (id === 'megumi') {
      // Shadow pool under feet + hand-shadow gesture glow.
      g.fillStyle(0x0e1428, alpha * 0.72);
      g.fillEllipse(x, groundY + 5, 128, 24);
      g.lineStyle(2.6, 0x5a7aff, alpha * 0.55);
      g.strokeEllipse(x, groundY + 5, 140, 27);
      if (fighter.state === 'skill' || fighter.state === 'idle') {
        const pulse = 0.55 + 0.45 * Math.sin(t * 7);
        g.fillStyle(0x141a30, alpha * 0.8 * pulse);
        g.fillEllipse((handX + backX) / 2, (handY + backY) / 2 + 8, 52, 20);
        g.fillStyle(0x5a7aff, alpha * 0.85 * pulse);
        g.fillCircle((handX + backX) / 2 - 8, (handY + backY) / 2 + 4, 2.6);
        g.fillCircle((handX + backX) / 2 + 8, (handY + backY) / 2 + 4, 2.6);
      }
      if (has('shadow-garden')) {
        g.lineStyle(3.4, 0x2a3a8a, alpha * 0.65);
        g.strokeEllipse(x, groundY - 80, 130, 192);
      }
    } else if (id === 'nobara') {
      const form = has('nobara-array');
      // Hammer in front hand.
      const ang = ((pose.blade ?? -52) * Math.PI) / 180;
      const dx = f * Math.cos(ang); const dy = Math.sin(ang);
      const headHx = handX + dx * 52; const headHy = handY + dy * 52;
      line(g, [[handX - dx * 12, handY - dy * 12], [headHx, headHy]], 6.4, 0x8a5a34, alpha);
      segment(g, headHx - dy * 17, headHy + dx * 17, headHx + dy * 17, headHy - dx * 17,
        15, 15, 0x5a6474, alpha);
      g.fillStyle(0xff8a4a, alpha * 0.9);
      g.fillCircle(headHx, headHy, 4);
      // Nails between back-hand fingers.
      for (let i = -1; i <= 1; i += 1) {
        line(g, [[backX, backY + i * 5], [backX + f * 22, backY + i * 8 - 6]],
          2.8, 0xc8ccd4, alpha);
        g.fillStyle(0xff8a4a, alpha);
        g.fillCircle(backX, backY + i * 5, 2.6);
      }
      // Skirt + black belt + stockings.
      poly(g, [[x - 19, hipY - 4], [x + 19, hipY - 4], [x + 27, hipY + 30],
        [x - 27, hipY + 30]], 0x232c4e, alpha);
      line(g, [[x - 12, hipY], [x - 16, hipY + 28]], 2.4, 0x141a30, alpha);
      line(g, [[x + 12, hipY], [x + 16, hipY + 28]], 2.4, 0x141a30, alpha);
      poly(g, [[x - 16, hipY - 9], [x + 16, hipY - 9], [x + 16, hipY - 2], [x - 16, hipY - 2]],
        0x14161c, alpha);
      poly(g, [[x - 6, hipY - 9], [x + 6, hipY - 9], [x + 6, hipY - 2], [x - 6, hipY - 2]],
        0xc9a24d, alpha);
      if (form) {
        for (let i = 0; i < 8; i += 1) {
          const a = t * 3.4 + (i / 8) * Math.PI * 2;
          const nx2 = x + Math.cos(a) * 72;
          const ny2 = groundY - 88 + Math.sin(a) * 76;
          line(g, [[nx2, ny2], [x + Math.cos(a) * 48, groundY - 88 + Math.sin(a) * 50]],
            3, 0xc8ccd4, alpha * 0.95);
          g.fillStyle(0xff8a4a, alpha); g.fillCircle(nx2, ny2, 3.6);
        }
        g.lineStyle(3, 0xff8a4a, alpha * 0.5);
        g.strokeEllipse(x, groundY - 80, 140, 192);
      }
    } else if (id === 'higuruma') {
      const sword = fighter.executionerSword
        || fighter.skillId === 'higuruma-executioner';
      // Judgeman shikigami floating behind: pale eye-body, scales
      // beam tilting with the defendant's charges, tendril tails.
      const jx = x - f * 74 + Math.sin(t * 1.7 + fighter.slot) * 5;
      const jy = groundY - 178 + Math.sin(t * 2.3 + fighter.slot) * 7;
      const tilt = Math.sin(t * 1.9) * 7;
      g.fillStyle(0xe8c85e, alpha * 0.14);
      g.fillEllipse(jx, jy, 118, 148);
      for (let i = -1; i <= 1; i += 1) {
        line(g, [[jx + i * 14, jy + 34],
          [jx + i * 20 + Math.sin(t * 3 + i * 2) * 7, jy + 66],
          [jx + i * 13, jy + 88]], 6.5, 0xd8cdb4, alpha * 0.92);
      }
      g.fillStyle(0xe8dcc0, alpha * 0.97);
      g.fillEllipse(jx, jy, 58, 78);
      g.fillStyle(0xd8cdb4, alpha * 0.9);
      g.fillEllipse(jx - f * 10, jy + 12, 40, 58);
      g.fillStyle(0xffffff, alpha * 0.98);
      g.fillEllipse(jx + f * 4, jy - 8, 32, 44);
      g.fillStyle(0x1c2733, alpha * 0.98);
      g.fillCircle(jx + f * 9, jy - 8, 8.6);
      g.fillStyle(0xffffff, alpha * 0.95);
      g.fillCircle(jx + f * 12, jy - 12, 2.8);
      line(g, [[jx - 52, jy - 52 + tilt], [jx + 52, jy - 52 - tilt]],
        4.4, 0xc9a24d, alpha * 0.97);
      line(g, [[jx, jy - 40], [jx, jy - 56]], 4.4, 0xc9a24d, alpha * 0.97);
      g.fillStyle(0xc9a24d, alpha);
      g.fillCircle(jx, jy - 58, 5);
      for (const side of [-1, 1]) {
        const px = jx + side * 52;
        const py = jy - 52 - side * tilt;
        line(g, [[px, py], [px - 15, py + 27]], 2.4, 0xc9a24d, alpha * 0.92);
        line(g, [[px, py], [px + 15, py + 27]], 2.4, 0xc9a24d, alpha * 0.92);
        g.fillStyle(0xc9a24d, alpha * 0.97);
        g.fillEllipse(px, py + 29, 38, 11);
        g.fillStyle(0xffe89a, alpha * 0.9);
        g.fillEllipse(px, py + 27, 26, 6);
      }
      // White shirt V + black tie + suit lapels over the torso.
      poly(g, [[shoulderX - 13, shoulderY - 1], [shoulderX + 13, shoulderY - 1],
        [x + f * 3, hipY + 8], [x - f * 5, hipY + 8]], 0xf2f4f6, alpha);
      poly(g, [[shoulderX - 15, shoulderY - 2], [shoulderX - 3, shoulderY + 16],
        [x - f * 7, hipY + 10], [x - 17, hipY + 8]], 0x1e2129, alpha);
      poly(g, [[shoulderX + 15, shoulderY - 2], [shoulderX + 3, shoulderY + 16],
        [x + f * 9, hipY + 10], [x + 17, hipY + 8]], 0x101216, alpha);
      const tieSway = Math.sin(t * 4.2 + fighter.slot) * 3
        - Math.max(-8, Math.min(8, (fighter.vx || 0) * 0.8));
      poly(g, [[shoulderX + f * 2 - 4.6, shoulderY + 6],
        [shoulderX + f * 2 + 4.6, shoulderY + 6],
        [shoulderX + f * 2 + tieSway, shoulderY + 52],
        [shoulderX + f * 2 - 3.6 + tieSway, shoulderY + 44]],
        0x14161c, alpha);
      poly(g, [[x - 16, hipY + 2], [x + 16, hipY + 2],
        [x + 16, hipY + 9], [x - 16, hipY + 9]], 0x14161c, alpha);
      poly(g, [[x - 6, hipY + 2], [x + 6, hipY + 2],
        [x + 6, hipY + 9], [x - 6, hipY + 9]], 0xc9a24d, alpha);
      // Evidence papers in the back hand.
      poly(g, [[backX - 11, backY - 15], [backX + 10, backY - 18],
        [backX + 12, backY + 9], [backX - 9, backY + 12]],
        0xf2ead8, alpha * 0.96);
      line(g, [[backX - 7, backY - 8], [backX + 7, backY - 10]],
        2, 0x8a7a5a, alpha * 0.9);
      line(g, [[backX - 7, backY - 1], [backX + 7, backY - 3]],
        2, 0x8a7a5a, alpha * 0.9);
      // Front hand: gavel (grows huge on U) or Executioner's Sword.
      const ang = ((pose.blade ?? 46) * Math.PI) / 180;
      const dx = f * Math.cos(ang); const dy = Math.sin(ang);
      if (sword) {
        const tipX = handX + dx * 104; const tipY = handY + dy * 104;
        line(g, [[handX - dx * 16, handY - dy * 16], [handX, handY]],
          6, 0x2a2118, alpha);
        poly(g, [[handX - dy * 4.4, handY + dx * 4.4],
          [handX + dy * 4.4, handY - dx * 4.4], [tipX, tipY]],
          0xeaf6ff, alpha);
        line(g, [[handX, handY], [tipX - dx * 8, tipY - dy * 8]],
          2.2, 0xe8c85e, alpha * 0.95);
        line(g, [[handX - dy * 13, handY + dx * 13],
          [handX + dy * 13, handY - dx * 13]], 5.4, 0xc9a24d, alpha);
        const pulse = 0.55 + 0.45 * Math.sin(t * 11);
        g.fillStyle(0xe8c85e, alpha * 0.35 * pulse);
        g.fillCircle(tipX, tipY, 15);
      } else {
        const big = fighter.state === 'skill'
          && fighter.skillId === 'higuruma-gavel' ? 1.85 : 1;
        const headHx = handX + dx * 50 * big;
        const headHy = handY + dy * 50 * big;
        line(g, [[handX - dx * 13, handY - dy * 13], [headHx, headHy]],
          6.4 * big, 0x6e4a2a, alpha);
        segment(g, headHx - dy * 19 * big, headHy + dx * 19 * big,
          headHx + dy * 19 * big, headHy - dx * 19 * big,
          17 * big, 17 * big, 0x8a5a34, alpha);
        g.fillStyle(0xc9a24d, alpha);
        g.fillCircle(headHx - dy * 17 * big, headHy + dx * 17 * big, 4.6 * big);
        g.fillCircle(headHx + dy * 17 * big, headHy - dx * 17 * big, 4.6 * big);
        g.fillStyle(0xe8c85e, alpha * 0.9);
        g.fillCircle(headHx, headHy, 4.2 * big);
      }
      if (has('confiscation')) { /* never on higuruma himself */ }
    } else if (id === 'yuki') {
      const form = has('yuki-limit');
      // Long blond hair down the back + jacket over shoulder.
      const sway = Math.sin(t * 3.6 + fighter.slot) * 4
        - Math.max(-12, Math.min(12, (fighter.vx || 0) * 1.2));
      poly(g, [[headX - f * 14, headY - 12], [headX - f * 4, headY - 14],
        [x - f * 20 + sway, hipY + 34], [x - f * 30 + sway, hipY + 18],
        [headX - f * 19, headY + 16]], 0xe8c85e, alpha);
      line(g, [[headX - f * 11, headY - 6], [x - f * 23 + sway, hipY + 28]],
        2, 0xffe89a, alpha * 0.9);
      poly(g, [[shoulderX - f * 20, shoulderY - 4], [shoulderX - f * 4, shoulderY - 8],
        [x - f * 12, hipY + 22], [x - f * 26, hipY + 16]], 0x23262e, alpha);
      // Garuda orbiting (hidden while cannon/bind entities fly).
      const garudaOut = fighter.state === 'skill'
        && ['yuki-garuda-cannon', 'yuki-garuda-bind'].includes(fighter.skillId);
      if (!garudaOut) {
        const a = t * 2.7 + fighter.slot;
        const gx = x + Math.cos(a) * 66;
        const gy = groundY - 118 + Math.sin(a) * 40;
        g.fillStyle(0xd8cdb4, alpha); g.fillCircle(gx, gy, 21);
        g.lineStyle(2.6, 0xa89a7a, alpha * 0.9);
        g.strokeEllipse(gx, gy, 42, 15);
        g.fillStyle(0x2a2118, alpha);
        g.fillCircle(gx - 6 + f * 3, gy - 3, 2.8);
        g.fillCircle(gx + 6 + f * 3, gy - 3, 2.8);
        line(g, [[gx - 5, gy + 7], [gx + 5, gy + 6]], 2.4, 0x5e4a2a, alpha);
        line(g, [[gx, gy - 20], [gx - 4, gy - 34]], 4, 0xe8dcc0, alpha);
        line(g, [[gx - 12, gy - 16], [gx - 20, gy - 28]], 3.6, 0xe8dcc0, alpha);
        line(g, [[gx + 12, gy - 16], [gx + 20, gy - 28]], 3.6, 0xe8dcc0, alpha);
      }
      if (form) {
        const pulse = 0.6 + 0.4 * Math.sin(t * 12);
        g.lineStyle(3.6, 0xffd94d, alpha * 0.6 * pulse);
        g.strokeEllipse(x, groundY - 82, 132, 196);
        for (let i = 0; i < 8; i += 1) {
          const a = t * 5 + (i / 8) * Math.PI * 2;
          g.fillStyle(0xffe89a, alpha * 0.9 * pulse);
          g.fillCircle(x + Math.cos(a) * 62, groundY - 86 + Math.sin(a) * 84, 3.2);
        }
      }
      // Virtual-mass fist glow while attacking.
      if (fighter.state === 'attack' || fighter.state === 'skill') {
        g.fillStyle(0xffd94d, alpha * 0.4);
        g.fillCircle(handX, handY, 17);
        g.lineStyle(2.6, 0xffffff, alpha * 0.8);
        g.strokeCircle(handX, handY, 17);
      }
    }
    // 罪状 pips over the defendant (gold scales, red at >=3 guilty).
    if (fighter.crimeCharges > 0) {
      const guilty = fighter.crimeCharges >= 3;
      for (let i = 0; i < Math.min(5, fighter.crimeCharges); i += 1) {
        const mx = x - 28 + i * 14;
        const my = groundY - 196 + Math.sin(t * 5 + i) * 2.4;
        g.fillStyle(guilty ? 0xff3355 : 0xe8c85e, alpha * 0.97);
        g.fillEllipse(mx, my, 12, 15);
        g.fillStyle(0x2a2118, alpha * 0.95);
        g.fillCircle(mx, my - 1, 2.6);
      }
      if (fighter.confiscated) {
        g.lineStyle(3.4, 0xe8c85e, alpha * (0.6 + 0.4 * Math.sin(t * 8)));
        g.strokeEllipse(x, groundY - 84, 126, 190);
        line(g, [[x - 34, groundY - 150], [x + 34, groundY - 58]],
          4.4, 0xff3355, alpha * 0.9);
      }
    }
    // Ratio line / nail marks drawn on the victim.
    if (fighter.overtimeMarks > 0 || fighter.nailMarks > 0) {
      const marks = fighter.nailMarks || fighter.overtimeMarks;
      const color = fighter.nailMarks > 0 ? 0xff8a4a : 0x2fd4c4;
      for (let i = 0; i < Math.min(8, marks); i += 1) {
        const mx = x - 24 + i * 7;
        line(g, [[mx, groundY - 128], [mx + 4, groundY - 112]], 3, color, alpha * 0.95);
        g.fillStyle(color, alpha); g.fillCircle(mx, groundY - 130, 2.8);
      }
    }
  }

  #pose(fighter, t) {
    const skillPose = poseForSkill(fighter);
    if (skillPose) return skillPose;
    if (fighter.state === 'attack' && fighter.attackId) {
      const form = (fighter.buffs?.statuses || []).some((s) =>
        ['toji-hunt', 'nanami-overtime', 'maki-asura', 'nobara-array']
          .includes(s.statusId));
      const np = normalPose(fighter,
        attackFor(fighter.characterId, fighter.attackId, form));
      if (np) return np;
    }
    if (fighter.characterId === 'yuta') return this.#yutaPose(fighter, t);
    if (fighter.characterId === 'jogo') return this.#jogoPose(fighter, t);
    if (fighter.characterId === 'kashimo') return this.#kashimoPose(fighter, t);
    if (fighter.characterId === 'mahito') return this.#mahitoPose(fighter, t);
    if (fighter.characterId === 'kenjaku') return this.#kenjakuPose(fighter, t);
    if (fighter.characterId === 'toji') return this.#tojiPose(fighter, t);
    if (['nanami', 'maki', 'megumi', 'nobara', 'yuki', 'higuruma'].includes(fighter.characterId)) return this.#newcomerPose(fighter, t);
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
        const attack = attackFor(fighter.characterId, fighter.attackId);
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
        if (fighter.characterId === 'yuji') {
          // Yuji boxing module: jab / cross / spinning elbow / smash.
          if (id === 'ground1') return { // left jab, short & fast
            frontHand: [27 - pull * 18 + extend * 58, 2],
            backHand: [8, 16], frontFoot: [25 + extend * 12, 0], backFoot: [-27, 0],
          };
          if (id === 'ground2') return { // right cross, full rotation
            frontHand: [20 - extend * 34, 20],
            backHand: [-20 - pull * 26 + extend * 96, -2],
            frontFoot: [25 + extend * 16, 0], backFoot: [-27 - extend * 14, -extend * 6],
          };
          if (id === 'ground3') return { // spinning elbow: forearm folded
            // to the chin, elbow tip driven through as the foremost
            // striking point, free hand guarding the face, back foot
            // pivoting around with the spin.
            frontHand: [10 - pull * 4 + extend * 6, 16 - extend * 30],
            frontElbow: [-8 - pull * 14 + extend * 74, 24 + pull * 5 - extend * 32],
            backHand: [-26 - pull * 8 + extend * 28, 12 - extend * 42],
            backElbow: [-30 - pull * 6 + extend * 18, 30 - extend * 22],
            frontFoot: [18 + extend * 6, 0],
            backFoot: [-28 + extend * 38, -extend * 5],
          };
          // ground4 / air: jumping smash fist overhead
          return {
            frontHand: [16 - pull * 10 + extend * 44, -58 + extend * 84],
            backHand: [-22, 8],
            frontFoot: [25 + extend * 14, fighter.grounded ? 0 : -18],
            backFoot: [-27, fighter.grounded ? 0 : -30],
          };
        }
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
