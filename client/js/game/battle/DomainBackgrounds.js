/**
 * DomainBackgrounds — full-screen domain interiors.
 *
 * When a domain is active the whole battle background is replaced by
 * the owner's domain space (the city stage is hidden underneath and
 * restored untouched when the domain ends). Each domain is painted
 * from its own imagery — no recolored template:
 *   Gojo    Unlimited Void      cosmic eye + information streams
 *   Sukuna  Malevolent Shrine   blood shrine, bull skull, bone field
 *   Yuji    Soul Domain         snowy station platform, soul orbs
 *   Yuta    Authentic Mutual Love (painted in SkillEffects)
 *   Mahito  Self-Embodiment     a space built of giant hands
 *   Jogo    Coffin of Iron Mt.  volcano interior, lava sea
 *   Kenjaku Womb Profusion      womb sac, cords, cursed spirits
 * Kashimo has no domain (Mythical Beast Amber is a buff) and is
 * intentionally absent here.
 *
 * Pure presentation: driven by the authoritative snapshot domain
 * { ownerSlot, skillId, remainingTicks }. Layouts are seeded
 * constants, so per-frame cost stays flat. Coordinates are arena
 * space (2560x720, ground line y=620) to match the other layers.
 */

const W = 2560; // v2.31 wider arena
// v2.32.3 overscan: camera zoom-out / ultrawide reveals beyond the
// arena; sky+floor extend so no black bars ever show.
const OX = -1800; const OW = W + 3600; const OY = -1000;
const H = 720;
const GY = 620;

export const DOMAIN_BACKGROUND_SKILLS = [
  'gojo-unlimited-void',
  'sukuna-malevolent-shrine',
  'yuji-soul-domain',
  'yuta-true-love',
  'mahito-self-embodiment',
  'jogo-coffin-iron-mountain',
  'kenjaku-womb-profusion',
  'megumi-shadow-garden',
  'higuruma-deadly-sentencing',
];

function seed(i) {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function clamp01(v) { return Math.max(0, Math.min(1, v)); }

function fill(g, color, alpha) { g.fillStyle(color, clamp01(alpha)); }
function stroke(g, width, color, alpha) { g.lineStyle(width, color, clamp01(alpha)); }

function poly(g, pts, color, alpha) {
  fill(g, color, alpha);
  g.fillPoints(pts.map(([x, y]) => ({ x, y })), true);
}

function path(g, pts, width, color, alpha, close = false) {
  stroke(g, width, color, alpha);
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) g.lineTo(pts[i][0], pts[i][1]);
  if (close) g.closePath();
  g.strokePath();
}

function arcLine(g, x, y, r, a0, a1, width, color, alpha) {
  stroke(g, width, color, alpha);
  g.beginPath();
  g.arc(x, y, r, a0, a1, false);
  g.strokePath();
}

/** Vertical gradient bands from [color, y] stops down to yEnd. */
function bands(g, stops, yEnd, A) {
  for (let i = 0; i < stops.length; i += 1) {
    const [color, y0] = stops[i];
    const y1 = i + 1 < stops.length ? stops[i + 1][1] : yEnd;
    fill(g, color, A);
    g.fillRect(OX, i === 0 ? OY : y0, OW,
      (i === 0 ? y1 - OY : y1 - y0) + 1);
  }
}

/** Opaque floor below the fighting plane with a readable ground line. */
function floor(g, top, bottom, lineColor, A) {
  fill(g, bottom, A);
  g.fillRect(OX, GY, OW, H - GY + 900);
  fill(g, top, A);
  g.fillRect(OX, GY, OW, 16);
  stroke(g, 2.6, lineColor, 0.75 * A);
  g.lineBetween(OX, GY, OX + OW, GY);
}

function vignette(g, color, A) {
  fill(g, color, 0.20 * A); g.fillRect(OX, OY, OW, 46 - OY);
  fill(g, color, 0.20 * A); g.fillRect(OX, H - 40, OW, 940);
  fill(g, color, 0.16 * A); g.fillRect(OX, OY, 54 - OX, H - OY + 900);
  fill(g, color, 0.16 * A); g.fillRect(W - 54, OY, OW - W + 54, H - OY + 900);
}

/** Rotated ellipse as a polygon (Phaser ellipses are axis-aligned). */
function ellipsePoly(cx, cy, rx, ry, rot, n = 22) {
  const pts = [];
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2;
    const ex = Math.cos(a) * rx;
    const ey = Math.sin(a) * ry;
    pts.push([
      cx + ex * Math.cos(rot) - ey * Math.sin(rot),
      cy + ex * Math.sin(rot) + ey * Math.cos(rot),
    ]);
  }
  return pts;
}

export class DomainBackgrounds {
  /**
   * Draw one domain interior. `cover` 0..1 is the transition amount:
   * the stage underneath fades out by the same amount, so at cover=1
   * the domain fully replaces the map. Yuta is painted by
   * SkillEffects.drawYutaDomain (BattleScene routes it there).
   */
  draw(g, domain, timeMs, cover = 1) {
    if (!domain || cover <= 0.01) return false;
    const t = timeMs / 1000;
    switch (domain.skillId) {
      case 'gojo-unlimited-void': this.#gojo(g, t, cover); return true;
      case 'sukuna-malevolent-shrine': this.#sukuna(g, t, cover); return true;
      case 'yuji-soul-domain': this.#yuji(g, t, cover); return true;
      case 'mahito-self-embodiment': this.#mahito(g, t, cover); return true;
      case 'jogo-coffin-iron-mountain': this.#jogo(g, t, cover); return true;
      case 'kenjaku-womb-profusion': this.#kenjaku(g, t, cover); return true;
      case 'megumi-shadow-garden': this.#megumi(g, t, cover); return true;
      case 'higuruma-deadly-sentencing': this.#higuruma(g, t, cover); return true;
      default: return false;
    }
  }

  /**
   * Barrier transition overlay: expanding rings while the domain
   * swallows the screen, cracking shards while it dissolves.
   * origin = caster position (arena coords) or screen centre.
   */
  drawTransition(g, skillId, cover, phase, timeMs, origin = { x: 1280, y: 360 }) {
    if (phase === 'active' || cover <= 0.01) return;
    const accent = {
      'gojo-unlimited-void': 0x66ccff,
      'sukuna-malevolent-shrine': 0xff3355,
      'yuji-soul-domain': 0xffb08a,
      'yuta-true-love': 0x9b6bff,
      'mahito-self-embodiment': 0x9fd8d2,
      'jogo-coffin-iron-mountain': 0xff8a2a,
      'kenjaku-womb-profusion': 0xc792ff,
      'megumi-shadow-garden': 0x5a7aff,
      'higuruma-deadly-sentencing': 0xe8c85e,
    }[skillId] || 0xffffff;
    const t = timeMs / 1000;
    if (phase === 'in') {
      // Barrier dome expanding from the caster past the screen edges.
      for (let i = 0; i < 3; i += 1) {
        const k = clamp01(cover * 1.15 - i * 0.13);
        if (k <= 0) continue;
        const r = 60 + k * 980;
        stroke(g, 7 * (1 - k) + 2, i ? accent : 0xffffff, (1 - k * 0.75) * 0.85);
        g.strokeEllipse(origin.x, origin.y, r * 2, r * 1.32);
      }
      // Radial light seams racing outward with the barrier front.
      for (let i = 0; i < 14; i += 1) {
        const ang = (i / 14) * Math.PI * 2 + 0.22;
        const r0 = 40 + cover * 620;
        const r1 = r0 + 130 * cover;
        stroke(g, 2.6, accent, 0.5 * (1 - cover) + 0.12);
        g.lineBetween(origin.x + Math.cos(ang) * r0, origin.y + Math.sin(ang) * r0 * 0.68,
          origin.x + Math.cos(ang) * r1, origin.y + Math.sin(ang) * r1 * 0.68);
      }
    } else {
      // Dissolve: the barrier cracks apart and shards drift off.
      const k = 1 - cover; // 0 -> 1 while fading out
      for (let i = 0; i < 11; i += 1) {
        const x0 = seed(i * 7 + 3) * W;
        const y0 = seed(i * 7 + 4) * 180;
        const pts = [[x0, y0]];
        let x = x0; let y = y0;
        for (let s = 0; s < 5; s += 1) {
          x += (seed(i * 31 + s * 7 + 5) - 0.5) * 190;
          y += 74 + seed(i * 31 + s * 7 + 6) * 70;
          pts.push([x, y]);
        }
        path(g, pts, 2.6, 0xffffff, 0.75 * cover);
        path(g, pts.map(([px, py]) => [px + 3, py]), 1.6, accent, 0.7 * cover);
      }
      for (let i = 0; i < 26; i += 1) {
        const x = seed(i * 13 + 8) * W + Math.sin(t * 2 + i) * 12;
        const y = seed(i * 13 + 9) * H - k * 130;
        const s = 5 + seed(i * 13 + 10) * 15;
        poly(g, [[x, y], [x + s, y + s * 0.4], [x + s * 0.3, y + s]],
          accent, 0.5 * cover);
      }
      stroke(g, 3, accent, 0.55 * cover);
      g.strokeEllipse(1280, 400, 300 + k * 1150, 190 + k * 700);
    }
  }

  // ---- Gojo: Unlimited Void -------------------------------------------
  #gojo(g, t, A) {
    bands(g, [
      [0x01020f, 0], [0x03041f, 120], [0x060836, 260],
      [0x0a0d4a, 400], [0x10135e, 520], [0x171a72, 590],
    ], GY, A);
    // Nebula clouds.
    const nebula = [
      [240, 170, 520, 210, 0x1c3fae], [1020, 140, 560, 230, 0x4a1c8e],
      [640, 470, 820, 260, 0x123a8e], [150, 480, 420, 190, 0x6e1c6e],
      [1150, 470, 430, 200, 0x0e5a8e],
    ];
    for (const [x, y, w, h, color] of nebula) {
      fill(g, color, 0.20 * A); g.fillEllipse(x, y, w, h);
      fill(g, color, 0.14 * A); g.fillEllipse(x, y, w * 0.62, h * 0.62);
    }
    // Starfield, two depths, twinkling.
    for (let i = 0; i < 190; i += 1) {
      const x = seed(i * 3 + 1) * W;
      const y = seed(i * 3 + 2) * 600;
      const tw = 0.3 + 0.7 * Math.abs(Math.sin(t * (1.4 + seed(i) * 2) + i * 1.7));
      fill(g, i % 6 ? 0xcfe9ff : 0xffffff, A * tw * (i % 4 ? 0.75 : 1));
      g.fillCircle(x, y, i % 11 === 0 ? 2.7 : i % 4 === 0 ? 1.9 : 1.25);
      if (i % 17 === 0) { // cross sparkle on the brightest
        stroke(g, 1.6, 0xffffff, A * tw * 0.8);
        g.lineBetween(x - 9, y, x + 9, y);
        g.lineBetween(x, y - 9, x, y + 9);
      }
    }
    const cx = 1280; const cy = 292;
    // Information rings: broken concentric arcs rotating both ways.
    for (let ring = 0; ring < 5; ring += 1) {
      const r = 168 + ring * 74 + Math.sin(t * 1.6 + ring) * 7;
      const dir = ring % 2 ? -1 : 1;
      const base = t * (0.16 + ring * 0.045) * dir + ring * 0.9;
      for (let s = 0; s < 4; s += 1) {
        const a0 = base + s * (Math.PI / 2) + ring * 0.24;
        arcLine(g, cx, cy, r, a0, a0 + 0.86 - ring * 0.07,
          3.4 - ring * 0.4, ring % 2 ? 0x9b6bff : 0x66ccff,
          (0.5 - ring * 0.07) * A);
      }
      // Data nodes riding the rings.
      for (let n = 0; n < 3; n += 1) {
        const a = base * 1.7 + n * 2.1 + ring;
        fill(g, 0xeaf7ff, 0.85 * A);
        g.fillCircle(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 3.4);
      }
    }
    // The great eye.
    fill(g, 0x66ccff, 0.16 * A); g.fillEllipse(cx, cy, 560, 330);
    fill(g, 0xeaf7ff, 0.96 * A);
    g.fillPoints([
      { x: cx - 238, y: cy }, { x: cx - 120, y: cy - 104 },
      { x: cx, y: cy - 122 }, { x: cx + 120, y: cy - 104 },
      { x: cx + 238, y: cy }, { x: cx + 120, y: cy + 104 },
      { x: cx, y: cy + 122 }, { x: cx - 120, y: cy + 104 },
    ], true);
    fill(g, 0xbfe0f5, 0.55 * A); g.fillEllipse(cx, cy + 52, 330, 110);
    // Iris: layered Six-Eyes blue with radial fibres.
    fill(g, 0x0b3d91, A); g.fillCircle(cx, cy, 96);
    fill(g, 0x1c6fe0, A); g.fillCircle(cx, cy, 82);
    fill(g, 0x3fa9f5, A); g.fillCircle(cx, cy, 62);
    for (let i = 0; i < 36; i += 1) {
      const a = (i / 36) * Math.PI * 2 + Math.sin(t * 0.7) * 0.05;
      stroke(g, 2, i % 3 ? 0x9fdcff : 0xffffff, 0.5 * A);
      g.lineBetween(cx + Math.cos(a) * 30, cy + Math.sin(a) * 30,
        cx + Math.cos(a) * (74 + (i % 5) * 4), cy + Math.sin(a) * (74 + (i % 5) * 4));
    }
    fill(g, 0x02021c, A); g.fillCircle(cx, cy, 30);
    fill(g, 0xffffff, 0.95 * A); g.fillCircle(cx - 26, cy - 34, 13);
    fill(g, 0xffffff, 0.6 * A); g.fillCircle(cx + 30, cy + 26, 6.5);
    // Eyelid ink lines + lashes.
    path(g, [[cx - 238, cy], [cx - 120, cy - 104], [cx, cy - 122],
      [cx + 120, cy - 104], [cx + 238, cy]], 6, 0x0a1a3d, 0.9 * A);
    path(g, [[cx - 238, cy], [cx - 120, cy + 104], [cx, cy + 122],
      [cx + 120, cy + 104], [cx + 238, cy]], 4.5, 0x0a1a3d, 0.7 * A);
    for (let i = -3; i <= 3; i += 1) {
      if (!i) continue;
      const x = cx + i * 58;
      const y = cy - 118 + Math.abs(i) * 13;
      stroke(g, 5, 0xeaf7ff, 0.85 * A);
      g.lineBetween(x, y, x + i * 9, y - 34);
    }
    // Falling information streams (glyph-like dashes) at the sides.
    for (let col = 0; col < 12; col += 1) {
      const x = 46 + col * 108 + seed(col * 7) * 40;
      if (Math.abs(x - cx) < 300) continue;
      const speed = 46 + seed(col * 7 + 1) * 60;
      for (let d = 0; d < 7; d += 1) {
        const y = ((seed(col * 31 + d * 7) * 760 + t * speed) % 760) - 30;
        fill(g, d % 3 ? 0x66ccff : 0xffffff, A * (0.34 + 0.4 * seed(col + d)));
        g.fillRect(x, y, 4.5, 13 + seed(col * 3 + d) * 20);
      }
    }
    // Reflective void floor with ripple rings under the eye.
    floor(g, 0x0d1060, 0x03041c, 0x66ccff, A);
    for (let i = 0; i < 5; i += 1) {
      const k = ((t * 0.22 + i / 5) % 1);
      stroke(g, 2.4, 0x66ccff, (1 - k) * 0.5 * A);
      g.strokeEllipse(cx, GY + 26, 180 + k * 900, 26 + k * 78);
    }
    for (let i = 0; i < 40; i += 1) {
      const x = seed(i * 11 + 4) * W;
      const y = GY + 10 + seed(i * 11 + 5) * 80;
      const shimmer = 0.15 + 0.3 * Math.abs(Math.sin(t * 2.4 + i * 2.1));
      stroke(g, 2, i % 4 ? 0x3fa9f5 : 0xeaf7ff, A * shimmer);
      g.lineBetween(x - 22, y, x + 22, y);
    }
    vignette(g, 0x01020f, A);
  }

  // ---- Sukuna: Malevolent Shrine --------------------------------------
  #skull(g, x, y, s, A, glow) {
    // Bull skull: horns, cranium, eye sockets, teeth.
    for (const dir of [-1, 1]) {
      path(g, [[x + dir * s * 0.42, y - s * 0.3], [x + dir * s * 1.05, y - s * 0.62],
        [x + dir * s * 1.5, y - s * 0.34], [x + dir * s * 1.62, y + s * 0.08]],
      s * 0.17, 0xd8cdb4, 0.95 * A);
      path(g, [[x + dir * s * 1.5, y - s * 0.34], [x + dir * s * 1.62, y + s * 0.08]],
        s * 0.1, 0xf2ead2, 0.95 * A);
    }
    fill(g, 0xe6dcc2, A); g.fillEllipse(x, y, s * 1.15, s * 1.3);
    poly(g, [[x - s * 0.34, y + s * 0.42], [x + s * 0.34, y + s * 0.42],
      [x + s * 0.26, y + s * 1.05], [x - s * 0.26, y + s * 1.05]], 0xdccfb0, A);
    fill(g, 0x1a0208, A);
    g.fillEllipse(x - s * 0.27, y + s * 0.02, s * 0.34, s * 0.42);
    g.fillEllipse(x + s * 0.27, y + s * 0.02, s * 0.34, s * 0.42);
    fill(g, 0xff2244, (0.65 + glow * 0.35) * A);
    g.fillCircle(x - s * 0.27, y + s * 0.02, s * 0.09);
    g.fillCircle(x + s * 0.27, y + s * 0.02, s * 0.09);
    poly(g, [[x, y + s * 0.3], [x - s * 0.1, y + s * 0.55],
      [x + s * 0.1, y + s * 0.55]], 0x1a0208, A);
    stroke(g, Math.max(1.6, s * 0.035), 0x8a7a5c, 0.9 * A);
    for (let i = -2; i <= 2; i += 1) {
      g.lineBetween(x + i * s * 0.13, y + s * 0.72, x + i * s * 0.13, y + s * 1.0);
    }
    path(g, [[x - s * 0.4, y - s * 0.44], [x - s * 0.12, y - s * 0.2],
      [x - s * 0.3, y + s * 0.1]], Math.max(1.8, s * 0.04), 0x9a8a68, 0.8 * A);
  }

  #sukuna(g, t, A) {
    bands(g, [
      [0x0d0105, 0], [0x1c020a, 130], [0x2e0410, 280],
      [0x42061a, 430], [0x560a22, 540], [0x6e0f2c, 595],
    ], GY, A);
    // Blood moon behind the shrine.
    fill(g, 0xff3355, 0.14 * A); g.fillCircle(1280, 250, 300);
    fill(g, 0xa8122e, 0.85 * A); g.fillCircle(1280, 250, 205);
    fill(g, 0xc2183a, 0.8 * A); g.fillCircle(1280, 250, 178);
    for (let i = 0; i < 9; i += 1) { // moon blotches
      fill(g, 0x7a0a20, 0.5 * A);
      g.fillEllipse(500 + seed(i * 7) * 290, 130 + seed(i * 7 + 1) * 240,
        34 + seed(i * 7 + 2) * 70, 22 + seed(i * 7 + 3) * 44);
    }
    // Distant dead trees / broken torii silhouettes.
    for (const [x, s, dir] of [[92, 1, 1], [1188, 1.1, -1], [212, 0.7, 1], [1072, 0.66, -1]]) {
      stroke(g, 13 * s, 0x12030a, 0.95 * A);
      g.lineBetween(x, GY, x + dir * 16 * s, GY - 250 * s);
      for (let b = 0; b < 4; b += 1) {
        const by = GY - (130 + b * 42) * s;
        path(g, [[x + dir * b * 4, by], [x + dir * (66 + b * 16) * s, by - 44 * s],
          [x + dir * (104 + b * 20) * s, by - 38 * s]], 6.5 * s, 0x12030a, 0.95 * A);
        path(g, [[x, by + 18], [x - dir * (52 + b * 12) * s, by - 26 * s]],
          5.5 * s, 0x12030a, 0.9 * A);
      }
    }
    // The shrine: tiered roofs, pillars, dark mouth interior.
    const cx = 1280;
    poly(g, [[cx - 430, 330], [cx, 176], [cx + 430, 330],
      [cx + 352, 330], [cx, 238], [cx - 352, 330]], 0x18040c, A);
    path(g, [[cx - 430, 330], [cx, 176], [cx + 430, 330]], 7, 0xff3355, 0.55 * A);
    poly(g, [[cx - 330, 420], [cx, 300], [cx + 330, 420],
      [cx + 268, 420], [cx, 350], [cx - 268, 420]], 0x20060f, A);
    path(g, [[cx - 330, 420], [cx, 300], [cx + 330, 420]], 6, 0xff3355, 0.45 * A);
    // Upturned eave tips.
    for (const dir of [-1, 1]) {
      poly(g, [[cx + dir * 430, 330], [cx + dir * 486, 282], [cx + dir * 442, 344]],
        0x18040c, A);
      poly(g, [[cx + dir * 330, 420], [cx + dir * 378, 380], [cx + dir * 342, 432]],
        0x20060f, A);
    }
    // Interior: black mouth with red glow deep inside.
    fill(g, 0x070108, A); g.fillRect(cx - 250, 420, 500, GY - 420);
    fill(g, 0xff2244, (0.1 + Math.sin(t * 3.2) * 0.035) * A);
    g.fillEllipse(cx, 540, 420, 190);
    fill(g, 0xff5a7a, 0.1 * A); g.fillEllipse(cx, 556, 250, 110);
    // Pillars + crossbeam.
    for (const px of [cx - 286, cx - 196, cx + 164, cx + 254]) {
      fill(g, 0x2a0714, A); g.fillRect(px, 408, 32, GY - 408);
      fill(g, 0x42091d, A); g.fillRect(px, 408, 9, GY - 408);
      stroke(g, 2, 0xff3355, 0.35 * A); g.lineBetween(px + 31, 412, px + 31, GY);
    }
    fill(g, 0x2a0714, A); g.fillRect(cx - 310, 396, 620, 24);
    // Hanging ropes with bells and paper streamers.
    for (let i = 0; i < 7; i += 1) {
      const x = cx - 240 + i * 80;
      const sway = Math.sin(t * 1.7 + i * 1.3) * 7;
      stroke(g, 4, 0x8a6d3a, 0.9 * A);
      g.lineBetween(x, 420, x + sway, 486);
      fill(g, 0xc9a24d, A); g.fillCircle(x + sway, 494, 9);
      poly(g, [[x + sway - 7, 504], [x + sway + 7, 504],
        [x + sway + 3, 540], [x + sway - 3, 540]], 0xe9e2d2, 0.9 * A);
    }
    // Bull skull crowning the shrine.
    this.#skull(g, cx, 268, 86, A, 0.5 + Math.sin(t * 3.2) * 0.5);
    // Slash lines flickering across the domain (sure-hit pressure).
    const bucket = Math.floor(t * 7);
    for (let i = 0; i < 8; i += 1) {
      const s0 = bucket * 17 + i * 131;
      const x = seed(s0) * W;
      const y = 90 + seed(s0 + 1) * 440;
      const len = 90 + seed(s0 + 2) * 170;
      const ang = 0.5 + seed(s0 + 3) * 0.5;
      const life = 1 - ((t * 7) % 1);
      stroke(g, 5, 0x1a0208, 0.8 * A * life);
      g.lineBetween(x, y, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      stroke(g, 2.4, 0xffffff, 0.85 * A * life);
      g.lineBetween(x, y - 2, x + Math.cos(ang) * len, y + Math.sin(ang) * len - 2);
    }
    // Bone field floor: ribs, small skulls, blood pools.
    floor(g, 0x2e0714, 0x12030a, 0xff3355, A);
    for (let i = 0; i < 12; i += 1) {
      const x = 60 + seed(i * 9 + 2) * (W - 120);
      const s = 0.6 + seed(i * 9 + 3) * 0.9;
      for (let r = 0; r < 3; r += 1) {
        arcLine(g, x, GY + 40, (20 + r * 12) * s, Math.PI * 1.12, Math.PI * 1.88,
          4 * s, 0xd8cdb4, 0.48 * A);
      }
    }
    for (let i = 0; i < 10; i += 1) {
      const x = 70 + seed(i * 13 + 6) * (W - 140);
      const y = GY + 26 + seed(i * 13 + 7) * 58;
      const s = 13 + seed(i * 13 + 8) * 15;
      fill(g, 0xdccfb0, 0.9 * A); g.fillEllipse(x, y, s * 1.7, s * 1.45);
      fill(g, 0x1a0208, A);
      g.fillCircle(x - s * 0.32, y, s * 0.2);
      g.fillCircle(x + s * 0.32, y, s * 0.2);
    }
    for (let i = 0; i < 7; i += 1) {
      const x = seed(i * 17 + 3) * W;
      const y = GY + 18 + seed(i * 17 + 4) * 72;
      fill(g, 0x8e0f2c, 0.55 * A);
      g.fillEllipse(x, y, 90 + seed(i) * 150, 15 + seed(i + 2) * 12);
      fill(g, 0xff5a7a, 0.22 * A);
      g.fillEllipse(x - 18, y - 2, 52, 6);
    }
    // Rising embers.
    for (let i = 0; i < 44; i += 1) {
      const speed = 26 + seed(i * 7 + 1) * 44;
      const y = H - ((seed(i * 7 + 2) * 780 + t * speed) % 780);
      const x = seed(i * 7 + 3) * W + Math.sin(t * 2 + i * 2.4) * 18;
      fill(g, i % 3 ? 0xff8a5c : 0xff3355, A * (0.35 + 0.45 * seed(i)));
      g.fillCircle(x, y, 1.8 + seed(i * 3) * 2.2);
    }
    vignette(g, 0x0d0105, A);
  }

  // ---- Yuji: Soul Domain ------------------------------------------------
  #yuji(g, t, A) {
    // Quiet dawn: pale blue melting into warm peach at the horizon.
    bands(g, [
      [0x1c2a52, 0], [0x2e4470, 120], [0x52739b, 260],
      [0x93a8bd, 390], [0xd9b8a3, 500], [0xf2cf9f, 580],
    ], GY, A);
    // Low sun + halo.
    fill(g, 0xffe9b0, 0.2 * A); g.fillCircle(1280, 512, 210);
    fill(g, 0xfff3d0, 0.32 * A); g.fillCircle(1280, 512, 128);
    fill(g, 0xfff8e2, 0.92 * A); g.fillCircle(1280, 512, 62);
    // Thin dawn clouds.
    for (let i = 0; i < 9; i += 1) {
      const y = 70 + seed(i * 7 + 1) * 300;
      const x = ((seed(i * 7 + 2) * 1500 + t * (4 + i)) % 1500) - 110;
      const w = 190 + seed(i * 7 + 3) * 260;
      fill(g, i % 2 ? 0xf6e3d3 : 0xdfe9f5, 0.2 * A);
      g.fillEllipse(x, y, w, 15 + seed(i) * 10);
      g.fillEllipse(x + w * 0.24, y - 8, w * 0.52, 13);
    }
    // Distant snow hills.
    poly(g, [[0, 560], [180, 470], [380, 545], [560, 492], [760, 552],
      [1280, 478], [1140, 540], [1280, 500], [1280, GY], [0, GY]], 0xb9c9da, 0.85 * A);
    poly(g, [[0, 596], [260, 528], [520, 590], [820, 534], [1080, 592],
      [1280, 552], [1280, GY], [0, GY]], 0xd7e3ef, 0.95 * A);
    // Station building silhouette, left; waiting shelter, right.
    fill(g, 0x2c3550, A); g.fillRect(66, 448, 300, GY - 448);
    poly(g, [[46, 452], [216, 392], [386, 452]], 0x1d243c, A);
    poly(g, [[46, 452], [216, 392], [386, 452], [362, 452], [216, 404], [70, 452]],
      0xe8f0f8, 0.95 * A); // snow on the roof
    fill(g, 0xffd98a, 0.95 * A);
    for (let i = 0; i < 4; i += 1) g.fillRect(94 + i * 68, 486, 42, 54);
    fill(g, 0x1d243c, A); g.fillRect(196, 540, 44, GY - 540); // door
    fill(g, 0xf2ead2, A); g.fillRect(150, 424, 132, 30); // blank station sign
    stroke(g, 3, 0x2c3550, A); g.strokeRect(150, 424, 132, 30);
    fill(g, 0x2c3550, A);
    for (let i = 0; i < 5; i += 1) g.fillRect(166 + i * 24, 434, 13, 10);
    // Platform canopy + posts, right side.
    poly(g, [[880, 470], [1252, 446], [1252, 472], [880, 496]], 0x232c48, A);
    poly(g, [[880, 470], [1252, 446], [1252, 458], [880, 482]], 0xe8f0f8, 0.9 * A);
    for (const px of [912, 1036, 1160, 1232]) {
      fill(g, 0x232c48, A); g.fillRect(px, 486, 13, GY - 486);
    }
    fill(g, 0xffd98a, 0.9 * A);
    for (const px of [970, 1100]) { g.fillCircle(px, 502, 8); }
    fill(g, 0xffd98a, 0.16 * A);
    for (const px of [970, 1100]) { g.fillEllipse(px, 540, 130, 120); }
    // Bench under the canopy.
    fill(g, 0x3a2c22, A);
    g.fillRect(990, 578, 150, 10);
    g.fillRect(990, 552, 150, 8);
    g.fillRect(1002, 588, 10, 32); g.fillRect(1118, 588, 10, 32);
    // Bare winter trees.
    for (const [x, s] of [[452, 1], [812, 0.82], [1246, 0.7]]) {
      stroke(g, 11 * s, 0x2a2438, A);
      g.lineBetween(x, GY, x + 8 * s, GY - 170 * s);
      for (let b = 0; b < 5; b += 1) {
        const by = GY - (84 + b * 30) * s;
        const dir = b % 2 ? 1 : -1;
        path(g, [[x + 4, by], [x + dir * (52 + b * 13) * s, by - 40 * s],
          [x + dir * (86 + b * 16) * s, by - 34 * s]], 5 * s, 0x2a2438, A);
        path(g, [[x + dir * (52 + b * 13) * s, by - 40 * s],
          [x + dir * (70 + b * 14) * s, by - 74 * s]], 3.4 * s, 0x2a2438, A);
      }
    }
    // Soul orbs drifting up — warm lights of the dead.
    for (let i = 0; i < 30; i += 1) {
      const speed = 13 + seed(i * 9 + 1) * 22;
      const y = 660 - ((seed(i * 9 + 2) * 700 + t * speed) % 700);
      const x = seed(i * 9 + 3) * W + Math.sin(t * 1.1 + i * 2.2) * 30;
      const pulse = 0.55 + 0.45 * Math.sin(t * 2.6 + i * 1.9);
      fill(g, 0xffb08a, 0.16 * A * pulse); g.fillCircle(x, y, 15);
      fill(g, 0xffd9a8, 0.5 * A * pulse); g.fillCircle(x, y, 6.5);
      fill(g, 0xffffff, 0.9 * A * pulse); g.fillCircle(x, y, 3);
    }
    // Snow ground: platform edge, rails vanishing, footprints.
    floor(g, 0xeef4fa, 0xc9d8e8, 0xffffff, A);
    fill(g, 0x9fb4c9, 0.8 * A); g.fillRect(0, GY + 34, W, 7); // platform edge
    for (const [y, wdt] of [[GY + 58, 3.4], [GY + 76, 4.4]]) {
      stroke(g, wdt, 0x5a6a82, 0.85 * A); g.lineBetween(0, y, W, y);
    }
    for (let x = 24; x < W; x += 74) { // sleepers
      fill(g, 0x4a3a2e, 0.75 * A);
      g.fillRect(x, GY + 52, 34, 30);
    }
    fill(g, 0xeef4fa, 0.55 * A); g.fillRect(0, GY + 52, W, 30); // snow over sleepers
    for (let i = 0; i < 16; i += 1) { // footprints crossing the snow
      const x = 90 + i * 72;
      const y = GY + 22 + (i % 2) * 9;
      fill(g, 0xaec4da, 0.85 * A);
      g.fillEllipse(x, y, 17, 7.5);
    }
    // Faint red-black cursed ribbons curling low (Yuji's fist wind).
    for (let i = 0; i < 3; i += 1) {
      const pts = [];
      for (let s = 0; s <= 24; s += 1) {
        const x = (s / 24) * W;
        pts.push([x, GY - 26 - i * 30 + Math.sin(s * 0.9 + t * 2.2 + i * 2) * 13]);
      }
      path(g, pts, 3.2, i ? 0x2a0a12 : 0xff3355, (0.34 - i * 0.08) * A);
    }
    // Falling snow.
    for (let i = 0; i < 130; i += 1) {
      const speed = 26 + seed(i * 7 + 1) * 46;
      const y = ((seed(i * 7 + 2) * 760 + t * speed) % 760) - 20;
      const x = seed(i * 7 + 3) * W + Math.sin(t * 1.3 + i * 2.6) * 24;
      fill(g, 0xffffff, A * (0.4 + 0.55 * seed(i)));
      g.fillCircle(x, y, 1.5 + seed(i * 3) * 2.6);
    }
    vignette(g, 0x1c2a52, A * 0.7);
  }

  // ---- Mahito: Self-Embodiment of Perfection -----------------------------
  #hand(g, x, y, s, rot, A, tone, shade) {
    // Giant stylised hand: palm + five jointed fingers, rotated.
    const pt = (dx, dy) => [
      x + (dx * Math.cos(rot) - dy * Math.sin(rot)) * s,
      y + (dx * Math.sin(rot) + dy * Math.cos(rot)) * s,
    ];
    // Wrist / forearm trailing off.
    const wrist = pt(0, 150);
    stroke(g, 62 * s, shade, A);
    g.lineBetween(x, y, wrist[0], wrist[1]);
    stroke(g, 46 * s, tone, A);
    g.lineBetween(x, y, wrist[0], wrist[1]);
    // Fingers (thumb shorter, angled out).
    const fingers = [
      [-52, -34, -86, -96, -98, -148, 21],
      [-27, -52, -36, -128, -38, -188, 23],
      [0, -56, 2, -140, 6, -206, 24],
      [27, -52, 36, -126, 44, -180, 22],
      [50, -40, 76, -104, 92, -150, 19],
    ];
    for (const [x0, y0, x1, y1, x2, y2, w] of fingers) {
      const sway = Math.sin(rot * 7 + x0) * 4;
      const p0 = pt(x0, y0);
      const p1 = pt(x1 + sway, y1);
      const p2 = pt(x2 + sway * 1.6, y2);
      path(g, [p0, p1, p2], w * s, shade, A);
      path(g, [p0, p1, p2], w * 0.72 * s, tone, A);
      fill(g, tone, A); g.fillCircle(p1[0], p1[1], w * 0.4 * s);
      fill(g, 0xe8ded2, 0.9 * A); // nail
      g.fillEllipse(p2[0], p2[1], w * 0.62 * s, w * 0.4 * s);
      // Finger stitch rings (soul seams).
      for (const k of [0.42, 0.74]) {
        const sx = p0[0] + (p2[0] - p0[0]) * k;
        const sy = p0[1] + (p2[1] - p0[1]) * k;
        stroke(g, 2.2 * s, 0x2c3e46, 0.8 * A);
        g.lineBetween(sx - w * 0.34 * s, sy, sx + w * 0.34 * s, sy);
      }
    }
    // Palm with soul-contour rings and a watching eye.
    poly(g, ellipsePoly(x, y, 58 * s, 68 * s, rot), tone, A);
    poly(g, ellipsePoly(x, y, 46 * s, 55 * s, rot), shade, 0.55 * A);
    for (let r = 0; r < 3; r += 1) {
      const pts = ellipsePoly(x, y, (16 + r * 13) * s, (20 + r * 15) * s, rot, 26);
      path(g, pts, 2.2 * s, 0x9fd8d2, (0.55 - r * 0.13) * A, true);
    }
    fill(g, 0xf2ede2, 0.95 * A); g.fillEllipse(x, y, 34 * s, 20 * s);
    fill(g, 0x3a6e7a, A); g.fillCircle(x, y, 7.5 * s);
    fill(g, 0x0c1a20, A); g.fillCircle(x, y, 3.6 * s);
    // Palm stitch seam.
    const seam = [];
    for (let i = 0; i <= 8; i += 1) {
      seam.push(pt(-44 + i * 11, 34 + Math.sin(i * 1.4) * 7));
    }
    path(g, seam, 2.4 * s, 0x2c3e46, 0.85 * A);
    for (let i = 1; i < 8; i += 1) {
      const [sx, sy] = seam[i];
      stroke(g, 2 * s, 0x2c3e46, 0.8 * A);
      g.lineBetween(sx - 5 * s, sy - 6 * s, sx + 5 * s, sy + 6 * s);
    }
  }

  #mahito(g, t, A) {
    bands(g, [
      [0x0a1418, 0], [0x10222a, 140], [0x17323c, 300],
      [0x1e4048, 450], [0x26525a, 560], [0x2e6266, 600],
    ], GY, A);
    // Organic membrane wall: contour rings + veins.
    for (let i = 0; i < 8; i += 1) {
      const x = seed(i * 9 + 1) * W;
      const y = seed(i * 9 + 2) * 560;
      for (let r = 0; r < 4; r += 1) {
        stroke(g, 2.2, 0x9fd8d2, (0.2 - r * 0.04) * A);
        g.strokeEllipse(x, y, (90 + r * 62) * (0.8 + seed(i) * 0.5),
          (64 + r * 44) * (0.8 + seed(i) * 0.5));
      }
    }
    for (let i = 0; i < 14; i += 1) { // veins
      const pts = [];
      let x = seed(i * 13 + 3) * W;
      let y = -10;
      for (let s = 0; s < 7; s += 1) {
        pts.push([x, y]);
        x += (seed(i * 31 + s * 7) - 0.5) * 150;
        y += 96;
      }
      path(g, pts, 3.4, 0x0e2a30, 0.65 * A);
      path(g, pts, 1.6, 0x6fb5ac, 0.4 * A);
    }
    // Soul bubbles drifting.
    for (let i = 0; i < 34; i += 1) {
      const speed = 10 + seed(i * 7 + 1) * 20;
      const y = 680 - ((seed(i * 7 + 2) * 740 + t * speed) % 740);
      const x = seed(i * 7 + 3) * W + Math.sin(t * 0.9 + i * 2.3) * 26;
      const r = 4 + seed(i * 7 + 4) * 13;
      fill(g, 0xbfe8e2, 0.13 * A); g.fillCircle(x, y, r);
      stroke(g, 1.8, 0x9fd8d2, 0.5 * A); g.strokeCircle(x, y, r);
      fill(g, 0xffffff, 0.55 * A); g.fillCircle(x - r * 0.34, y - r * 0.34, r * 0.24);
    }
    // The hands: walls of reaching arms framing the arena. Slow
    // grasping sway keeps them alive without covering the fighters.
    const sway = Math.sin(t * 0.8) * 0.045;
    const sway2 = Math.sin(t * 0.8 + 2.1) * 0.045;
    this.#hand(g, 96, 300, 1.28, 1.92 + sway, A, 0x9db8b4, 0x6e8f8c);
    this.#hand(g, 1184, 288, 1.34, -1.98 + sway2, A, 0xa8c2bc, 0x75948f);
    this.#hand(g, 330, 66, 1.02, 2.86 + sway2, A, 0x93adae, 0x64827f);
    this.#hand(g, 950, 58, 1.08, -2.9 + sway, A, 0x9db8b4, 0x6e8f8c);
    this.#hand(g, 1280, -34, 0.86, Math.PI + sway, A, 0x87a5a6, 0x5c7a78);
    this.#hand(g, 210, 668, 0.94, 0.5 + sway2, A, 0x93adae, 0x64827f);
    this.#hand(g, 1076, 676, 0.98, -0.54 + sway, A, 0xa8c2bc, 0x75948f);
    // Small distant hands in the membrane.
    for (let i = 0; i < 6; i += 1) {
      const x = 180 + seed(i * 11 + 5) * 920;
      const y = 150 + seed(i * 11 + 6) * 330;
      this.#hand(g, x, y, 0.34 + seed(i) * 0.16, seed(i * 3) * 6.28,
        A * 0.5, 0x7d9c9c, 0x557270);
    }
    // Fleshy floor with veins and stitch seams.
    floor(g, 0x35666a, 0x142c30, 0x9fd8d2, A);
    for (let i = 0; i < 10; i += 1) {
      const pts = [];
      let x = seed(i * 17 + 2) * W;
      for (let s = 0; s < 6; s += 1) {
        pts.push([x, GY + 12 + s * 15]);
        x += (seed(i * 29 + s * 7) - 0.5) * 170;
      }
      path(g, pts, 3, 0x0e2a30, 0.7 * A);
      path(g, pts, 1.5, 0x6fb5ac, 0.45 * A);
    }
    for (let i = 0; i < 22; i += 1) { // floor stitches
      const x = 40 + i * 58;
      stroke(g, 2.6, 0x0e2a30, 0.8 * A);
      g.lineBetween(x - 8, GY + 30, x + 8, GY + 44);
      g.lineBetween(x + 8, GY + 30, x - 8, GY + 44);
    }
    vignette(g, 0x0a1418, A);
  }

  // ---- Jogo: Coffin of the Iron Mountain --------------------------------
  #jogo(g, t, A) {
    bands(g, [
      [0x0c0402, 0], [0x1a0803, 130], [0x2c0e04, 280],
      [0x421505, 430], [0x5c1e06, 540], [0x75270a, 595],
    ], GY, A);
    // Cavern arch of black rock framing the top.
    poly(g, [[0, 0], [W, 0], [W, 210], [1080, 96], [820, 150], [640, 84],
      [450, 148], [200, 92], [0, 200]], 0x140a06, A);
    for (let i = 0; i < 26; i += 1) { // stalactites
      const x = seed(i * 7 + 1) * W;
      const len = 40 + seed(i * 7 + 2) * 130;
      const w = 13 + seed(i * 7 + 3) * 22;
      poly(g, [[x - w, 0], [x + w, 0], [x + (seed(i) - 0.5) * 16, len]], 0x1c0f08, A);
      stroke(g, 2, 0xff8a2a, 0.28 * A);
      g.lineBetween(x - w * 0.4, 6, x, len - 8);
    }
    // The volcano cone behind, crater glowing.
    poly(g, [[330, GY], [560, 268], [720, 268], [950, GY]], 0x341a0c, A);
    path(g, [[330, GY], [560, 268], [720, 268], [950, GY]], 4, 0xff8a2a, 0.4 * A);
    poly(g, [[470, GY], [590, 330], [690, 330], [820, GY]], 0x45220e, A);
    fill(g, 0xff6a1e, 0.3 * A); g.fillEllipse(1280, 272, 250, 58);
    fill(g, 0xffa03c, 0.9 * A); g.fillEllipse(1280, 270, 152, 34);
    fill(g, 0xffe45e, A); g.fillEllipse(1280, 268, 92, 21);
    // Lava veins running down the cone, pulsing.
    for (let i = 0; i < 9; i += 1) {
      const x0 = 560 + i * 20;
      const pts = [[x0, 284]];
      let x = x0;
      for (let s = 0; s < 6; s += 1) {
        x += (seed(i * 31 + s * 7) - 0.5) * 90 + (x0 - 640) * 0.16;
        pts.push([x, 330 + s * 50]);
      }
      const pulse = 0.55 + 0.45 * Math.sin(t * 3.4 + i * 1.8);
      path(g, pts, 6.5, 0xff6a1e, 0.75 * A * pulse);
      path(g, pts, 2.8, 0xffd23c, 0.9 * A * pulse);
    }
    // Smoke column from the crater.
    for (let i = 0; i < 9; i += 1) {
      const phase = (t * 0.09 + i / 9) % 1;
      const x = 640 + Math.sin(phase * 6 + i) * 40 + phase * 90;
      const y = 258 - phase * 240;
      const r = 26 + phase * 76;
      fill(g, 0x4a3428, 0.34 * (1 - phase) * A);
      g.fillEllipse(x, y, r * 2.1, r * 1.15);
    }
    // Basalt columns at the sides.
    for (const side of [0, 1]) {
      for (let i = 0; i < 6; i += 1) {
        const x = side ? W - 44 - i * 52 : 8 + i * 52;
        const h = 210 + seed(i * 7 + side * 31) * 260;
        fill(g, i % 2 ? 0x1c0f08 : 0x26150a, A);
        g.fillRect(x, GY - h, 40, h);
        poly(g, [[x, GY - h], [x + 40, GY - h], [x + 30, GY - h - 22],
          [x + 10, GY - h - 22]], 0x301c0e, A);
        stroke(g, 2.2, 0xff8a2a, 0.4 * A);
        g.lineBetween(x + 39, GY - h + 8, x + 39, GY - 14);
      }
    }
    // Lava falls pouring from the cavern walls.
    for (const [x, w] of [[206, 21], [1062, 25], [326, 13], [950, 15]]) {
      const flow = (t * 130 + x) % 90;
      fill(g, 0xff6a1e, 0.72 * A); g.fillRect(x, 120, w, GY - 120);
      fill(g, 0xffa03c, 0.9 * A); g.fillRect(x + w * 0.24, 120, w * 0.52, GY - 120);
      fill(g, 0xffe45e, 0.85 * A);
      for (let d = 0; d < 6; d += 1) {
        g.fillRect(x + w * 0.34, 120 + ((flow + d * 90) % (GY - 130)), w * 0.3, 30);
      }
      fill(g, 0xffa03c, 0.5 * A);
      g.fillEllipse(x + w / 2, GY + 4, w * 3.4, 26);
    }
    // Floating rocks bobbing in the heat.
    for (let i = 0; i < 12; i += 1) {
      const x = 90 + seed(i * 11 + 2) * (W - 180);
      const y = 150 + seed(i * 11 + 3) * 330 + Math.sin(t * 0.9 + i * 2.1) * 12;
      const s = 15 + seed(i * 11 + 4) * 34;
      poly(g, [[x - s, y], [x - s * 0.3, y - s * 0.62], [x + s * 0.7, y - s * 0.4],
        [x + s, y + s * 0.24], [x + s * 0.2, y + s * 0.66], [x - s * 0.6, y + s * 0.44]],
      0x2c180a, A);
      stroke(g, 2.2, 0xff8a2a, 0.65 * A);
      g.lineBetween(x - s * 0.5, y + s * 0.3, x + s * 0.5, y + s * 0.1);
      fill(g, 0xff6a1e, 0.35 * A); g.fillEllipse(x, y + s * 0.9, s * 1.5, 9);
    }
    // Rock platform floor over a lava sea.
    floor(g, 0x3a2010, 0x1c0d05, 0xffa03c, A);
    // Lava sea in front, flowing bright cracks.
    fill(g, 0x8e2c06, 0.9 * A); g.fillRect(0, GY + 42, W, H - GY - 42);
    for (let i = 0; i < 16; i += 1) {
      const y = GY + 50 + seed(i * 13 + 2) * 56;
      const pts = [];
      for (let s = 0; s <= 8; s += 1) {
        pts.push([(s / 8) * W, y + Math.sin(s * 1.7 + t * 2.4 + i * 2.2) * 5]);
      }
      const pulse = 0.5 + 0.5 * Math.sin(t * 3 + i * 1.6);
      path(g, pts, 5, 0xff6a1e, (0.5 + pulse * 0.4) * A);
      path(g, pts, 2.2, 0xffd23c, (0.55 + pulse * 0.45) * A);
    }
    for (let i = 0; i < 22; i += 1) { // crust plates
      const x = seed(i * 17 + 4) * W;
      const y = GY + 48 + seed(i * 17 + 5) * 58;
      const s = 18 + seed(i * 17 + 6) * 40;
      poly(g, [[x - s, y], [x - s * 0.2, y - 7], [x + s * 0.8, y - 4],
        [x + s, y + 5], [x, y + 9]], 0x241008, 0.95 * A);
    }
    // Heat shimmer glow + ash and embers.
    fill(g, 0xff8a2a, 0.1 * A); g.fillEllipse(1280, GY - 30, 1150, 190);
    for (let i = 0; i < 70; i += 1) {
      const speed = 20 + seed(i * 7 + 1) * 52;
      const y = H - ((seed(i * 7 + 2) * 780 + t * speed) % 780);
      const x = seed(i * 7 + 3) * W + Math.sin(t * 2.2 + i * 2.5) * 22;
      fill(g, i % 3 ? 0xffa03c : 0xcfc4b8, A * (0.3 + 0.5 * seed(i)));
      g.fillCircle(x, y, 1.6 + seed(i * 3) * 2.6);
    }
    vignette(g, 0x0c0402, A);
  }

  // ---- Kenjaku: Womb Profusion ------------------------------------------
  #spirit(g, x, y, s, A, t, i) {
    // Cursed-spirit silhouette: wobbling blob, eyes, mouth, tail.
    const bob = Math.sin(t * 1.6 + i * 2.3) * 7;
    const pts = [];
    for (let k = 0; k < 20; k += 1) {
      const a = (k / 20) * Math.PI * 2;
      const r = s * (1 + Math.sin(a * 3 + t * 2.4 + i) * 0.1);
      pts.push([x + Math.cos(a) * r * 0.86, y + bob + Math.sin(a) * r]);
    }
    poly(g, pts, 0x1c0f33, 0.94 * A);
    stroke(g, 2.6, 0x9b6bff, 0.55 * A);
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (let k = 1; k < pts.length; k += 1) g.lineTo(pts[k][0], pts[k][1]);
    g.closePath(); g.strokePath();
    // Wispy tail.
    poly(g, [[x - s * 0.4, y + bob + s * 0.8], [x + s * 0.4, y + bob + s * 0.8],
      [x + Math.sin(t * 3 + i) * s * 0.3, y + bob + s * 1.75]], 0x1c0f33, 0.8 * A);
    // Eyes (one to three) + mouth.
    const eyes = 1 + (i % 3);
    for (let e = 0; e < eyes; e += 1) {
      const ex = x + (e - (eyes - 1) / 2) * s * 0.52;
      fill(g, 0xe9defc, 0.95 * A);
      g.fillEllipse(ex, y + bob - s * 0.22, s * 0.34, s * 0.44);
      fill(g, 0x2a0a4a, A);
      g.fillCircle(ex + Math.sin(t * 1.3 + i + e) * s * 0.06, y + bob - s * 0.2, s * 0.1);
    }
    fill(g, 0x0a0418, A);
    g.fillEllipse(x, y + bob + s * 0.34, s * 0.62, s * 0.3);
    fill(g, 0xe9defc, 0.9 * A);
    for (let tooth = -2; tooth <= 2; tooth += 1) {
      poly(g, [[x + tooth * s * 0.13 - s * 0.05, y + bob + s * 0.22],
        [x + tooth * s * 0.13 + s * 0.05, y + bob + s * 0.22],
        [x + tooth * s * 0.13, y + bob + s * 0.38]], 0xe9defc, 0.9 * A);
    }
  }

  #kenjaku(g, t, A) {
    bands(g, [
      [0x07030f, 0], [0x0e0620, 130], [0x170b33, 290],
      [0x21104a, 440], [0x2c1660, 550], [0x371e78, 600],
    ], GY, A);
    // Placenta membrane: radial veins from the womb.
    const cx = 1280; const cy = 320;
    for (let i = 0; i < 22; i += 1) {
      const ang = (i / 22) * Math.PI * 2 + 0.14;
      const pts = [];
      for (let s = 0; s <= 6; s += 1) {
        const r = 150 + s * 105;
        const wob = Math.sin(s * 1.8 + i * 2.4) * 26;
        pts.push([cx + Math.cos(ang) * r - Math.sin(ang) * wob,
          cy + Math.sin(ang) * r * 0.72 + Math.cos(ang) * wob * 0.6]);
      }
      path(g, pts, 4.6, 0x12082a, 0.75 * A);
      path(g, pts, 2, 0x7a4de0, 0.42 * A);
    }
    // Gravity rings slowly rotating around the womb.
    for (let ring = 0; ring < 3; ring += 1) {
      const r = 268 + ring * 96;
      const base = t * (ring % 2 ? -0.12 : 0.15) + ring * 1.1;
      for (let s = 0; s < 3; s += 1) {
        const a0 = base + s * (Math.PI * 2 / 3);
        stroke(g, 3.2, 0x9b6bff, (0.42 - ring * 0.09) * A);
        g.beginPath();
        g.arc(cx, cy, r, a0, a0 + 1.25, false);
        g.strokePath();
      }
    }
    // The womb sac: translucent membrane, inner glow, curled form.
    fill(g, 0x7a4de0, 0.16 * A); g.fillEllipse(cx, cy, 560, 520);
    fill(g, 0x4a268c, 0.5 * A); g.fillEllipse(cx, cy, 452, 428);
    fill(g, 0x6e3ec2, 0.42 * A); g.fillEllipse(cx, cy, 372, 350);
    fill(g, 0xb79aff, 0.2 * A); g.fillEllipse(cx - 60, cy - 70, 230, 190);
    stroke(g, 3.4, 0xd9c8ff, 0.6 * A); g.strokeEllipse(cx, cy, 452, 428);
    stroke(g, 2, 0x9b6bff, 0.45 * A); g.strokeEllipse(cx, cy, 486, 458);
    // Curled silhouette inside, gently pulsing like a heartbeat.
    const pulse = 1 + Math.sin(t * 2.2) * 0.025;
    const body = ellipsePoly(cx + 6, cy + 26, 104 * pulse, 128 * pulse, 0.5, 26);
    poly(g, body, 0x12062a, 0.92 * A);
    path(g, body, 2.6, 0xd9c8ff, 0.4 * A, true);
    fill(g, 0x1c0b38, 0.92 * A); g.fillCircle(cx - 52, cy - 74, 56 * pulse); // head
    arcLine(g, cx + 30, cy + 60, 78 * pulse, 0.4, 2.5, 15, 0x1c0b38, 0.85 * A); // limb curl
    arcLine(g, cx - 6, cy + 96, 62 * pulse, 0.2, 2.2, 13, 0x1c0b38, 0.8 * A);
    stroke(g, 3, 0xd9c8ff, 0.5 * A); // closed-eye seam on the head
    g.lineBetween(cx - 78, cy - 76, cx - 34, cy - 70);
    // Umbilical cord spiralling out of the sac.
    const cord = [];
    for (let s = 0; s <= 30; s += 1) {
      const k = s / 30;
      const ang = k * Math.PI * 4.4 + t * 0.5;
      cord.push([cx + 40 + Math.cos(ang) * (26 + k * 150) + k * 330,
        cy + 120 + Math.sin(ang) * (16 + k * 74) + k * 210]);
    }
    path(g, cord, 11, 0x3d1e78, 0.9 * A);
    path(g, cord, 5.5, 0x7a4de0, 0.85 * A);
    path(g, cord, 2.2, 0xd9c8ff, 0.6 * A);
    // Membrane bubbles / spirit orbs.
    for (let i = 0; i < 40; i += 1) {
      const speed = 9 + seed(i * 7 + 1) * 18;
      const y = 680 - ((seed(i * 7 + 2) * 740 + t * speed) % 740);
      const x = seed(i * 7 + 3) * W + Math.sin(t + i * 2.4) * 24;
      const r = 3.5 + seed(i * 7 + 4) * 11;
      fill(g, 0xcdbcf5, 0.14 * A); g.fillCircle(x, y, r);
      stroke(g, 1.7, 0x9b6bff, 0.5 * A); g.strokeCircle(x, y, r);
    }
    // Cursed spirits gestating around the womb.
    const spirits = [
      [148, 210, 52], [1132, 196, 58], [238, 438, 40], [1046, 452, 44],
      [402, 132, 34], [886, 122, 37], [96, 470, 30], [1196, 486, 32],
    ];
    spirits.forEach(([x, y, s], i) => this.#spirit(g, x, y, s, A, t, i));
    // Membrane floor with vein network + reflection.
    floor(g, 0x2e1660, 0x0e0620, 0x9b6bff, A);
    for (let i = 0; i < 12; i += 1) {
      const pts = [];
      let x = seed(i * 17 + 2) * W;
      for (let s = 0; s < 6; s += 1) {
        pts.push([x, GY + 10 + s * 16]);
        x += (seed(i * 29 + s * 7) - 0.5) * 180;
      }
      path(g, pts, 3.4, 0x12082a, 0.8 * A);
      path(g, pts, 1.7, 0x7a4de0, 0.55 * A);
    }
    fill(g, 0x9b6bff, 0.13 * A); g.fillEllipse(cx, GY + 30, 560, 52);
    for (let i = 0; i < 34; i += 1) {
      const x = seed(i * 11 + 4) * W;
      const y = GY + 10 + seed(i * 11 + 5) * 78;
      const shimmer = 0.14 + 0.28 * Math.abs(Math.sin(t * 2.2 + i * 2));
      stroke(g, 2, i % 4 ? 0x7a4de0 : 0xe9defc, A * shimmer);
      g.lineBetween(x - 20, y, x + 20, y);
    }
    vignette(g, 0x07030f, A);
  }

  #megumi(g, t, A) {
    // Chimera Shadow Garden: a flooded shadow swamp under a drowned
    // moon — black water, rising shikigami silhouettes, ripples.
    bands(g, [[0x060a1c, 0], [0x0c1430, 240], [0x101c44, 460]], GY, A);
    // Drowned moon + halo.
    fill(g, 0x5a7aff, 0.16 * A); g.fillCircle(1280, 168, 150);
    fill(g, 0xdfe8ff, 0.9 * A); g.fillCircle(1280, 168, 82);
    fill(g, 0xb8c8ee, 0.75 * A); g.fillCircle(928, 148, 58);
    fill(g, 0x8aa8dd, 0.5 * A);
    g.fillCircle(990, 196, 16); g.fillCircle(936, 190, 11); g.fillCircle(968, 132, 9);
    // Shikigami silhouettes rising from the swamp.
    const beasts = [[260, 470, 1], [560, 520, 0.7], [1360, 500, 0.85], [1660, 450, 1.1]];
    beasts.forEach(([x, y, sc], i) => {
      const rise = Math.sin(t * 0.9 + i * 1.7) * 10;
      fill(g, 0x05070f, 0.92 * A);
      g.fillEllipse(x, y + rise, 190 * sc, 120 * sc);
      g.fillCircle(x + 74 * sc, y - 58 * sc + rise, 42 * sc);
      poly(g, [[x + 52 * sc, y - 92 * sc + rise], [x + 66 * sc, y - 140 * sc + rise],
        [x + 84 * sc, y - 90 * sc + rise]], 0x05070f, 0.92 * A);
      poly(g, [[x + 86 * sc, y - 88 * sc + rise], [x + 104 * sc, y - 130 * sc + rise],
        [x + 114 * sc, y - 82 * sc + rise]], 0x05070f, 0.92 * A);
      fill(g, i % 2 ? 0xffd94d : 0xff4a4a, 0.95 * A);
      g.fillCircle(x + 88 * sc, y - 62 * sc + rise, 4.6 * sc);
      stroke(g, 3, 0x5a7aff, 0.5 * A);
      g.strokeEllipse(x, GY - 6, 280 * sc, 34);
    });
    // Nue silhouettes circling the moon.
    for (let i = 0; i < 5; i += 1) {
      const a = t * 0.35 + (i / 5) * Math.PI * 2;
      const x = 1280 + Math.cos(a) * (300 + i * 36);
      const y = 168 + Math.sin(a) * 96;
      const flap = Math.sin(t * 6 + i * 2) * 12;
      fill(g, 0x0a0f24, 0.9 * A);
      poly(g, [[x - 44, y - flap], [x, y + 8], [x + 44, y - flap], [x, y - 10]], 0x0a0f24, 0.9 * A);
      fill(g, 0xffd94d, 0.9 * A); g.fillCircle(x + 6, y, 2.6);
    }
    // Shadow water floor with moon reflection + ripples.
    floor(g, 0x0a1230, 0x04060f, 0x5a7aff, A);
    fill(g, 0x5a7aff, 0.2 * A); g.fillEllipse(1280, GY + 34, 620, 54);
    for (let i = 0; i < 26; i += 1) {
      const x = seed(i * 13 + 2) * W;
      const y = GY + 12 + seed(i * 13 + 5) * 76;
      const shimmer = 0.16 + 0.3 * Math.abs(Math.sin(t * 2.4 + i * 1.9));
      stroke(g, 2.2, i % 4 ? 0x5a7aff : 0xdfe8ff, A * shimmer);
      g.lineBetween(x - 26, y, x + 26, y);
    }
    for (let i = 0; i < 10; i += 1) {
      const phase = (t * 0.4 + i / 10) % 1;
      const x = seed(i * 31 + 7) * W;
      stroke(g, 2.4, 0x8aa8ff, A * (1 - phase) * 0.55);
      g.strokeEllipse(x, GY + 16 + seed(i * 31 + 3) * 60,
        40 + phase * 190, 10 + phase * 26);
    }
    // Boiling shadow swamp: bubbles bursting + tendrils reaching up.
    for (let i = 0; i < 22; i += 1) {
      const x = seed(i * 17 + 4) * W;
      const ph = (t * 0.55 + seed(i * 17 + 9)) % 1;
      const r = 6 + ph * 26;
      fill(g, 0x16224e, A * 0.8 * (1 - ph * 0.4));
      g.fillEllipse(x, GY + 18 + seed(i * 17 + 2) * 54, r * 2, r * 0.72);
      stroke(g, 2.2, 0x5a7aff, A * (1 - ph) * 0.7);
      g.strokeEllipse(x, GY + 18 + seed(i * 17 + 2) * 54, r * 2.3, r * 0.82);
      if (ph > 0.82) { // burst droplets
        fill(g, 0x2a3a8a, A * 0.9);
        g.fillCircle(x - 12, GY + 2 + seed(i * 17 + 2) * 54, 3.4);
        g.fillCircle(x + 10, GY - 4 + seed(i * 17 + 2) * 54, 2.8);
        g.fillCircle(x, GY - 12 + seed(i * 17 + 2) * 54, 3);
      }
    }
    for (let i = 0; i < 9; i += 1) {
      const x = 120 + i * 210 + seed(i * 23) * 70;
      const reach = 90 + Math.sin(t * 1.6 + i * 2.1) * 42 + seed(i * 23 + 1) * 60;
      stroke(g, 9 - (i % 3) * 2, 0x05070f, 0.92 * A);
      g.beginPath(); g.moveTo(x, GY + 16);
      g.lineTo(x + Math.sin(t * 2 + i) * 26, GY - reach * 0.55);
      g.lineTo(x + Math.sin(t * 2.6 + i * 1.4) * 40, GY - reach);
      g.strokePath();
      fill(g, 0x05070f, 0.92 * A);
      g.fillCircle(x + Math.sin(t * 2.6 + i * 1.4) * 40, GY - reach, 8);
      fill(g, 0xffd94d, 0.85 * A);
      g.fillCircle(x + Math.sin(t * 2.6 + i * 1.4) * 40 + 3, GY - reach - 2, 2.2);
    }
    // Mahoraga wheel silhouette turning behind the moon + elephant/deer.
    {
      const wx = 1280; const wy = 168;
      stroke(g, 10, 0x0a0f24, 0.55 * A);
      g.strokeCircle(wx, wy, 196);
      for (let i = 0; i < 8; i += 1) {
        const a = t * 0.22 + (i / 8) * Math.PI * 2;
        stroke(g, 6, 0x0a0f24, 0.5 * A);
        g.lineBetween(wx, wy, wx + Math.cos(a) * 196, wy + Math.sin(a) * 196);
        fill(g, 0x0a0f24, 0.6 * A);
        g.fillCircle(wx + Math.cos(a) * 196, wy + Math.sin(a) * 196, 17);
      }
      // Elephant silhouette left, deer right, half-submerged.
      fill(g, 0x05070f, 0.9 * A);
      g.fillEllipse(150, 540, 260, 190);
      g.fillEllipse(268, 512, 120, 130);
      stroke(g, 20, 0x05070f, 0.9 * A);
      g.beginPath(); g.moveTo(318, 540); g.lineTo(372, 596);
      g.lineTo(398, 556); g.strokePath();
      fill(g, 0x9fe0ff, 0.8 * A); g.fillCircle(292, 496, 4);
      fill(g, 0x05070f, 0.9 * A);
      g.fillEllipse(1780, 556, 150, 92);
      g.fillCircle(1862, 500, 34);
      stroke(g, 6, 0x05070f, 0.9 * A);
      g.beginPath(); g.moveTo(1852, 476); g.lineTo(1832, 420);
      g.lineTo(1844, 384); g.strokePath();
      g.beginPath(); g.moveTo(1840, 438); g.lineTo(1872, 412); g.strokePath();
      g.beginPath(); g.moveTo(1836, 404); g.lineTo(1808, 382); g.strokePath();
      fill(g, 0x51ff9e, 0.9 * A); g.fillCircle(1844, 382, 4.4);
      g.fillCircle(1874, 500, 3.6);
    }
    // Shadow droplets rising.
    for (let i = 0; i < 34; i += 1) {
      const speed = 12 + seed(i * 7 + 1) * 22;
      const y = 660 - ((seed(i * 7 + 2) * 700 + t * speed) % 700);
      const x = seed(i * 7 + 3) * W + Math.sin(t + i * 2.2) * 20;
      fill(g, 0x2a3a8a, 0.55 * A); g.fillCircle(x, y, 3 + seed(i * 7 + 4) * 5);
    }
    vignette(g, 0x02040c, A);
  }

  #higuruma(g, t, A) {
    // Deadly Sentencing: a solemn courtroom — dark wood panelling,
    // marble columns, the judge's bench, giant Judgeman eye with
    // tilting scales above it, charge-record boards, defendant
    // stand, gallery silhouettes, drifting case papers.
    bands(g, [[0x14100a, 0], [0x241a10, 200], [0x32220f, 420], [0x3e2a14, 560]], GY, A);
    // Wall panels + gold trim lines.
    for (let i = 0; i < 8; i += 1) {
      const x = 60 + i * 235;
      fill(g, 0x2e2012, 0.85 * A); g.fillRect(x, 70, 190, 470);
      stroke(g, 3, 0x8a6a3a, 0.65 * A); g.strokeRect(x, 70, 190, 470);
      stroke(g, 1.8, 0xc9a24d, 0.4 * A); g.strokeRect(x + 14, 84, 162, 442);
    }
    // Marble columns.
    for (const cx of [150, 520, 1400, 1770]) {
      fill(g, 0xd8d2c4, 0.92 * A); g.fillRect(cx - 34, 40, 68, 580);
      fill(g, 0xb8b0a0, 0.92 * A); g.fillRect(cx + 8, 40, 26, 580);
      for (let i = -2; i <= 2; i += 1) {
        stroke(g, 2.4, 0x9a9284, 0.55 * A);
        g.lineBetween(cx + i * 13, 60, cx + i * 13, 600);
      }
      fill(g, 0xc9a24d, 0.95 * A);
      g.fillRect(cx - 46, 30, 92, 22); g.fillRect(cx - 46, 596, 92, 24);
    }
    // Hanging lamps with warm glow.
    for (const lx of [460, 1280, 2100]) {
      stroke(g, 3, 0x2a2118, 0.9 * A); g.lineBetween(lx, 0, lx, 74);
      fill(g, 0xffd94d, 0.16 * A); g.fillCircle(lx, 104, 86);
      poly(g, [[lx - 42, 108], [lx + 42, 108], [lx + 20, 72], [lx - 20, 72]],
        0x8a6a2a, 0.97 * A);
      fill(g, 0xffe89a, (0.85 + 0.15 * Math.sin(t * 7 + lx)) * A);
      g.fillCircle(lx, 110, 13);
    }
    // Giant Judgeman above the bench: eye-body + tilting scales.
    const jx = 1280; const jy = 212 + Math.sin(t * 1.6) * 8;
    const tilt = Math.sin(t * 1.35) * 16;
    fill(g, 0xe8c85e, 0.13 * A); g.fillEllipse(jx, jy, 430, 380);
    for (let i = -2; i <= 2; i += 1) {
      path(g, [[jx + i * 42, jy + 96],
        [jx + i * 56 + Math.sin(t * 2.4 + i * 1.8) * 13, jy + 168],
        [jx + i * 40, jy + 224]], 17, 0xd8cdb4, 0.92 * A);
    }
    fill(g, 0xe8dcc0, 0.98 * A); g.fillEllipse(jx, jy, 196, 252);
    fill(g, 0xd8cdb4, 0.9 * A); g.fillEllipse(jx - 34, jy + 34, 132, 188);
    fill(g, 0xffffff, 0.99 * A); g.fillEllipse(jx, jy - 24, 108, 146);
    fill(g, 0x1c2733, 0.99 * A); g.fillCircle(jx + Math.sin(t * 0.9) * 14, jy - 24, 29);
    fill(g, 0xffffff, 0.95 * A);
    g.fillCircle(jx + 10 + Math.sin(t * 0.9) * 14, jy - 36, 9);
    // Scales beam over the eye.
    path(g, [[jx - 300, jy - 168 + tilt], [jx + 300, jy - 168 - tilt]],
      11, 0xc9a24d, 0.98 * A);
    path(g, [[jx, jy - 128], [jx, jy - 182]], 11, 0xc9a24d, 0.98 * A);
    fill(g, 0xe8c85e, A); g.fillCircle(jx, jy - 188, 15);
    for (const side of [-1, 1]) {
      const px = jx + side * 300;
      const py = jy - 168 - side * tilt;
      path(g, [[px, py], [px - 52, py + 92]], 5, 0xc9a24d, 0.95 * A);
      path(g, [[px, py], [px + 52, py + 92]], 5, 0xc9a24d, 0.95 * A);
      path(g, [[px, py], [px, py + 92]], 4, 0xc9a24d, 0.8 * A);
      fill(g, 0xc9a24d, 0.98 * A); g.fillEllipse(px, py + 98, 132, 30);
      fill(g, 0xffe89a, 0.9 * A); g.fillEllipse(px, py + 92, 96, 17);
    }
    // Judge's bench: long dark-wood desk, gold crest, gavel rest.
    fill(g, 0x3a2812, 0.98 * A); g.fillRect(430, 470, 1060, 150);
    fill(g, 0x54381a, 0.98 * A); g.fillRect(406, 448, 1108, 34);
    fill(g, 0x2a1c0c, 0.98 * A); g.fillRect(430, 560, 1060, 60);
    for (let i = 0; i < 6; i += 1) {
      const x = 486 + i * 168;
      stroke(g, 3, 0x8a6a3a, 0.7 * A); g.strokeRect(x, 496, 128, 104);
    }
    fill(g, 0xc9a24d, 0.97 * A); g.fillCircle(1280, 548, 34);
    fill(g, 0x2a2118, 0.97 * A); g.fillCircle(1280, 548, 25);
    fill(g, 0xe8c85e, A); g.fillEllipse(1280, 542, 30, 38);
    fill(g, 0x1c2733, A); g.fillCircle(1280, 540, 7);
    // Charge-record boards flanking the bench.
    for (const bx of [238, 1546]) {
      fill(g, 0x1c1610, 0.96 * A); g.fillRect(bx, 210, 136, 240);
      stroke(g, 4, 0xc9a24d, 0.9 * A); g.strokeRect(bx, 210, 136, 240);
      fill(g, 0xe8c85e, 0.95 * A); g.fillRect(bx + 14, 226, 108, 17);
      for (let r = 0; r < 6; r += 1) {
        const lit = (r + Math.floor(t * 0.7)) % 3 !== 0;
        fill(g, lit ? 0xf2ead8 : 0x6e5e4a, 0.9 * A);
        g.fillRect(bx + 16, 262 + r * 30, 74 + seed(bx + r) * 30, 9);
        fill(g, r < 3 ? 0xff3355 : 0xe8c85e, 0.95 * A);
        g.fillCircle(bx + 116, 266 + r * 30, 6.4);
      }
    }
    // Defendant stand + witness box silhouettes.
    for (const sx of [330, 1590]) {
      fill(g, 0x2e2012, 0.95 * A); g.fillRect(sx - 84, 512, 168, 108);
      fill(g, 0x54381a, 0.95 * A); g.fillRect(sx - 96, 496, 192, 22);
      for (let i = -3; i <= 3; i += 1) {
        stroke(g, 4, 0x8a6a3a, 0.75 * A);
        g.lineBetween(sx + i * 22, 518, sx + i * 22, 616);
      }
    }
    // Gallery silhouettes along the back.
    for (let i = 0; i < 22; i += 1) {
      const x = 70 + i * 86 + seed(i * 3) * 26;
      if (x > 560 && x < 1360) continue;
      const bob = Math.sin(t * 2 + i * 1.4) * 3;
      fill(g, 0x0e0a06, 0.88 * A);
      g.fillCircle(x, 452 + bob, 17);
      g.fillEllipse(x, 492 + bob, 52, 44);
    }
    // Drifting case papers.
    for (let i = 0; i < 26; i += 1) {
      const speed = 14 + seed(i * 7 + 1) * 26;
      const y = 640 - ((seed(i * 7 + 2) * 680 + t * speed) % 680);
      const x = seed(i * 7 + 3) * W + Math.sin(t * 1.4 + i * 2.1) * 34;
      const rot = Math.sin(t * 2 + i) * 0.6;
      const pts = ellipsePoly(x, y, 13, 18, rot, 4);
      poly(g, pts, 0xf2ead8, A * (0.35 + seed(i) * 0.45));
    }
    // Polished wood floor + red carpet to the bench.
    floor(g, 0x4a3418, 0x241708, 0xc9a24d, A);
    poly(g, [[760, GY], [1160, GY], [1330, H], [590, H]], 0x7a1e2e, 0.92 * A);
    poly(g, [[800, GY], [1120, GY], [1250, H], [670, H]], 0x8e2438, 0.9 * A);
    for (let i = 0; i < 12; i += 1) {
      stroke(g, 2.2, 0x2a1c0c, 0.55 * A);
      g.lineBetween(i * 175, GY + 4, i * 175 - 60, H);
    }
    stroke(g, 3, 0xe8c85e, 0.65 * A);
    g.lineBetween(760, GY, 590, H); g.lineBetween(1160, GY, 1330, H);
    vignette(g, 0x0a0602, A);
  }
}
