/**
 * PixelRenderer (2.0) — procedural pixel-sprite fighters.
 * Characters are rasterized onto a coarse pixel grid (5px blocks) with
 * layered shading: outline, base, shadow side, highlight rim. Poses are
 * driven by the authoritative state/stateTick, so both clients match.
 * Pipeline follows create-game-assets: locked palette per character,
 * silhouette-first shapes, consistent grid + outline treatment.
 */
const PX = 3; // finer grid = higher detail density
const PAL = {
  gojo:   { hair: 0xf4f7ff, hairS: 0xb9c8e8, skin: 0xf6d8b8, skinS: 0xdfb48c, cloth: 0x1c2233, clothS: 0x10141f, pants: 0x1a1f2e, accent: 0x57c8ff, eye: 0x2a9bff },
  sukuna: { hair: 0xf0a8bc, hairS: 0xc46a86, skin: 0xf4c79b, skinS: 0xd9a276, cloth: 0xe9e2d2, clothS: 0xcabfa4, pants: 0x2e2a3a, accent: 0xff3355, eye: 0xc2183a },
  yuji:   { hair: 0xf2a65a, hairS: 0xc97a3a, skin: 0xf4d2ae, skinS: 0xdbac7e, cloth: 0x27304f, clothS: 0x171e33, pants: 0x232a44, accent: 0xc23b2e, eye: 0x6b3a1e },
  yuta:   { hair: 0x1e2a33, hairS: 0x10181f, skin: 0xf6d8b8, skinS: 0xdfb48c, cloth: 0xf2f4f6, clothS: 0xc9d2dc, pants: 0x23262e, accent: 0x9fe0ff, eye: 0x2a3a44 },
  kashimo:{ hair: 0x9fe8d8, hairS: 0x5fb8a4, skin: 0xf4d2ae, skinS: 0xdbac7e, cloth: 0x3a3f52, clothS: 0x232838, pants: 0x2a2f42, accent: 0xffe14d, eye: 0x8a6a1a },
  mahito: { hair: 0xb8c7e8, hairS: 0x8296c4, skin: 0xe8e2d8, skinS: 0xc4bcb0, cloth: 0x1e2436, clothS: 0x121826, pants: 0x1a2030, accent: 0x8fb8ff, eye: 0x33507a },
  jogo:   { hair: 0x3a2a22, hairS: 0x241a14, skin: 0xc98a5e, skinS: 0xa06840, cloth: 0x4a3226, clothS: 0x2e1e16, pants: 0x3a281e, accent: 0xff8a3c, eye: 0xff5a1a },
  kenjaku:{ hair: 0x1e1a2e, hairS: 0x100e1c, skin: 0xf4d2ae, skinS: 0xdbac7e, cloth: 0x2c2745, clothS: 0x1a1730, pants: 0x241f3a, accent: 0xc792ff, eye: 0x4a2a7a },
  toji:   { hair: 0x14161f, hairS: 0x05060a, skin: 0xf0c69c, skinS: 0xd19a68, cloth: 0x171a20, clothS: 0x0c0e12, pants: 0xdfe1e6, accent: 0x8fb8d8, eye: 0x2a2e38 },
  nanami: { hair: 0xe8c85e, hairS: 0xb8942e, skin: 0xf4cf9e, skinS: 0xd9a276, cloth: 0xd8c49a, clothS: 0xb89b6e, pants: 0xcbb489, accent: 0x2fd4c4, eye: 0x1c2733 },
  maki:   { hair: 0x1e4d33, hairS: 0x0e2a1c, skin: 0xf6d3ac, skinS: 0xd9a276, cloth: 0x14161c, clothS: 0x0a0c10, pants: 0x16181f, accent: 0x3fae6a, eye: 0x1e5e3a },
  megumi: { hair: 0x14161f, hairS: 0x05060a, skin: 0xf6d8b8, skinS: 0xd9a276, cloth: 0x232c4e, clothS: 0x141a30, pants: 0x1c2447, accent: 0x5a7aff, eye: 0x1c2a4a },
  nobara: { hair: 0xc45e2a, hairS: 0x8a3a14, skin: 0xffe0c2, skinS: 0xe0aa7e, cloth: 0x2a3460, clothS: 0x1c2447, pants: 0x232c4e, accent: 0xff8a4a, eye: 0x7a3a1e },
  yuki:   { hair: 0xf2d06e, hairS: 0xc9a83a, skin: 0xffe3c4, skinS: 0xe0aa7e, cloth: 0x14161c, clothS: 0x0a0c10, pants: 0x2a4a7a, accent: 0xffd94d, eye: 0x5e4a1e },
};

function block(g, x, y, w, h, color, alpha = 1) {
  g.fillStyle(color, alpha);
  g.fillRect(Math.round(x / PX) * PX, Math.round(y / PX) * PX,
    Math.max(PX, Math.round(w / PX) * PX), Math.max(PX, Math.round(h / PX) * PX));
}
function limb(g, x1, y1, x2, y2, thick, color, shade) {
  const steps = Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) / PX));
  for (let i = 0; i <= steps; i += 1) {
    const x = x1 + ((x2 - x1) * i) / steps;
    const y = y1 + ((y2 - y1) * i) / steps;
    block(g, x - thick / 2, y - thick / 2, thick, thick, color);
    block(g, x + thick / 4, y - thick / 2, thick / 3, thick, shade);
  }
}

const BODY = {
  gojo:   { h: 1.14, w: 0.92, leg: 1.16, shoulder: 0.94 },
  sukuna: { h: 1.08, w: 1.22, leg: 1.0, shoulder: 1.28 },
  yuji:   { h: 0.98, w: 1.08, leg: 0.94, shoulder: 1.1 },
  yuta:   { h: 1.06, w: 0.9, leg: 1.1, shoulder: 0.9 },
  kashimo:{ h: 1.02, w: 0.96, leg: 1.04, shoulder: 0.98 },
  mahito: { h: 1.1, w: 0.88, leg: 1.08, shoulder: 0.92 },
  jogo:   { h: 0.82, w: 1.3, leg: 0.72, shoulder: 1.24 },
  kenjaku:{ h: 1.04, w: 1.0, leg: 1.02, shoulder: 1.02 },
  toji:   { h: 1.06, w: 1.24, leg: 1.0, shoulder: 1.3 },
  nanami: { h: 1.05, w: 1.02, leg: 1.05, shoulder: 1.05 },
  maki:   { h: 1.0, w: 0.92, leg: 1.08, shoulder: 0.98 },
  megumi: { h: 0.99, w: 0.9, leg: 1.02, shoulder: 0.92 },
  nobara: { h: 0.96, w: 0.88, leg: 1.0, shoulder: 0.9 },
  yuki:   { h: 1.04, w: 0.98, leg: 1.06, shoulder: 1.0 },
};

export class PixelRenderer {
  draw(g, fighter, timeMs) {
    const p = PAL[fighter.characterId] || PAL.sukuna;
    const f = fighter.facing;
    const t = timeMs / 1000;
    const x = fighter.x; const groundY = fighter.y;
    const state = fighter.state;
    const tick = fighter.stateTick || 0;
    const bob = state === 'idle' ? Math.sin(t * 4) * 3 : 0;
    const runSwing = state === 'run' ? Math.sin(t * 13) * 26 : 0;
    const crouch = state === 'guard' || state === 'blockstun' ? 12 : 0;
    const lean = state === 'run' ? f * 8 : state === 'hitstun' ? -f * 10 : 0;
    const body = BODY[fighter.characterId] || BODY.sukuna;
    const hipY = groundY - 78 * body.leg * body.h + bob + crouch;
    const shoulderY = hipY - 58 * body.h;
    const headY = shoulderY - 42 * body.h;
    const sx = x + lean;

    // Attack extension by stage.
    let punch = 0; let punchY = 0;
    if (state === 'attack') {
      const ext = Math.min(1, Math.max(0, (tick - 4) / 5));
      punch = [0, 52, 68, 44, 58][{ ground1: 1, ground2: 2, ground3: 3, ground4: 4 }[fighter.attackId] || 2] * ext;
      punchY = fighter.attackId === 'ground4' ? -34 * ext : fighter.attackId === 'ground3' ? 16 * ext : 0;
    }
    if (state === 'skill') { punch = 44; punchY = -18; }

    // Legs (pixel limbs with shading).
    const footSpread = state === 'run' ? runSwing : 22;
    limb(g, sx, hipY, x + f * footSpread, groundY - 4, 17, p.pants, p.clothS);
    limb(g, sx, hipY, x - f * (state === 'run' ? runSwing : 24),
      groundY - (state === 'jump' || !fighter.grounded ? 26 : 4), 17, p.pants, p.clothS);
    block(g, x + f * footSpread - 8, groundY - 9, 24, 9, 0x14161f);
    block(g, x - f * 24 - 8, groundY - 9, 24, 9, 0x14161f);

    // Torso with gradient rows + shadow side + accent trim.
    for (let i = 0; i < Math.round(58 * body.h / PX); i += 1) {
      const yy = shoulderY + i * PX;
      const wdt = (52 - Math.abs(i - 4) * 2) * body.w * body.shoulder;
      block(g, sx - wdt / 2, yy, wdt, PX, i < 3 ? p.cloth : p.cloth);
      block(g, sx + wdt / 6, yy, wdt / 3, PX, p.clothS);
      block(g, sx - wdt / 2, yy, PX, PX, p.accent, 0.55);
    }
    if (fighter.characterId === 'sukuna') {
      block(g, sx - 14, shoulderY + 16, 28, 34, p.skin);
      block(g, sx - 12, shoulderY + 22, 24, PX, 0x241a30);
      block(g, sx - 12, shoulderY + 36, 24, PX, 0x241a30);
    }
    if (fighter.characterId === 'yuji') block(g, sx - 20, shoulderY - 4, 40, 13, p.accent);
    if (fighter.characterId === 'toji') {
      // Pec/abs lines through the tight tee + navy belt bow.
      block(g, sx - 18, shoulderY + 15, 36, PX, 0x454a58);
      block(g, sx - 2, shoulderY + 18, PX, 34, 0x3a3f4c);
      block(g, sx - 14, shoulderY + 30, 28, PX, 0x3a3f4c);
      block(g, sx - 13, shoulderY + 42, 26, PX, 0x3a3f4c);
      block(g, sx - 20, hipY - 4, 40, 9, 0x232c44);
      block(g, sx - 5, hipY + 4, 10, 22, 0x2c3757);
    }

    // Arms: front arm punches/slashes, back arm guards.
    const handX = sx + f * (26 + punch);
    const handY = shoulderY + 24 + punchY;
    limb(g, sx + f * 20, shoulderY + 8, handX, handY, 15, p.cloth, p.clothS);
    block(g, handX - 8, handY - 8, 17, 17, p.skin);
    block(g, handX + 2, handY - 8, 7, 17, p.skinS);
    const backHandX = sx - f * 24 + (state === 'run' ? -runSwing * 0.5 : 0);
    limb(g, sx - f * 20, shoulderY + 8, backHandX, shoulderY + 42, 15, p.cloth, p.clothS);
    block(g, backHandX - 8, shoulderY + 36, 16, 16, p.skin);

    // Katana for Yuta.
    if (fighter.characterId === 'yuta') {
      limb(g, handX, handY, handX + f * 72, handY + (state === 'attack' ? punchY : 26),
        6, 0xeaf6ff, 0x9fd4ff);
      block(g, handX - 4, handY - 4, 9, 9, 0xc9a24d);
    }
    // 天逆鉾 for Toji (short broad blade + crossguard).
    if (fighter.characterId === 'toji') {
      limb(g, handX, handY, handX + f * 58, handY + (state === 'attack' ? punchY * 0.4 : 20),
        9, 0xd7dde6, 0x9aa6b8);
      block(g, handX + f * 6 - 4, handY - 13, 9, 26, 0x3c4454);
    }
    // Staff for Kashimo.
    if (fighter.characterId === 'kashimo') {
      limb(g, sx - f * 34, groundY - 6, sx + f * 26, shoulderY - 40, 7, 0x4a3a28, 0x2e2118);
    }

    // Head: face, shading, eye, hair spikes (pixel clusters).
    block(g, sx - 17, headY, 36, 40, p.skin);
    block(g, sx + 8, headY, 11, 40, p.skinS);
    block(g, sx + f * 8 - 3, headY + 19, 7, 7, p.eye);
    if (fighter.characterId === 'sukuna') {
      block(g, sx - 16, headY + 12, 34, 4, 0x241a30);
      block(g, sx - 2, headY, 4, 40, 0x241a30);
    }
    if (fighter.characterId === 'jogo') {
      block(g, sx - 22, headY - 34, 46, 36, 0x4a3226);
      block(g, sx - 12, headY - 42, 26, 12, 0xff5a1a);
      block(g, sx - 4, headY + 16, 11, 11, 0xff5a1a);
    } else {
      const spikes = fighter.characterId === 'mahito' ? 9 : 7;
      for (let i = 0; i < spikes; i += 1) {
        const hx = sx - 24 + i * (48 / spikes);
        const hh = 22 + ((i * 13) % 18) + Math.sin(t * 5 + i) * 2;
        block(g, hx, headY - hh + 8, 11, hh, i % 2 ? p.hair : p.hairS);
      }
      block(g, sx - 20, headY - 8, 42, 13, p.hair);
      if (fighter.characterId === 'kashimo') block(g, sx - 7, headY - 40, 16, 16, p.hair);
      if (fighter.characterId === 'kenjaku') block(g, sx - 18, headY + 6, 38, 4, 0x8a4a56);
      if (fighter.characterId === 'toji') block(g, sx + f * 12, headY + 27, 9, PX, 0xb07a52); // mouth scar
    }
    // Rim light on facing side (game-visuals: motivated accent light).
    block(g, sx + f * 24, shoulderY, PX, 54, p.accent, 0.5);
  }
}
