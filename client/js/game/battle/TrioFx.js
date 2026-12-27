/**
 * TrioFx — 真人/漏瑚/羂索机制实体 + 领域攻击预警渲染.
 * Summons (clone/transfigured/spirits), lava pools, telegraphs,
 * soul marks, gravity rings. Pure presentation from server snapshot.
 */
export function drawLavaPools(g, pools, groundY, time) {
  for (const pl of pools || []) {
    groundY = pl.y ?? groundY;
    const pulse = 0.75 + Math.sin(time * 0.006 + pl.x) * 0.25;
    g.fillStyle(0x3a0d02, 0.85);
    g.fillEllipse(pl.x, groundY + 8, pl.radius * 2, 40);
    g.fillStyle(0xff5a00, 0.75 * pulse);
    g.fillEllipse(pl.x, groundY + 7, pl.radius * 1.8, 30);
    g.fillStyle(0xffc21f, 0.8 * pulse);
    g.fillEllipse(pl.x, groundY + 6, pl.radius * 1.25, 18);
    g.lineStyle(3, 0xff8a2a, 0.9);
    g.strokeEllipse(pl.x, groundY + 8, pl.radius * 2, 40);
    for (let i = 0; i < 8; i += 1) {
      const bx = pl.x - pl.radius * 0.8 + ((i * 67 + time * 0.03) % (pl.radius * 1.6));
      const by = groundY - ((time * 0.04 + i * 23) % 46);
      g.fillStyle(i % 2 ? 0xffc21f : 0xff7a1f, 0.8);
      g.fillCircle(bx, by, 2.6 + (i % 3));
    }
  }
}

export function drawPending(g, pending, groundY, time) {
  for (const a of pending || []) {
    const urgency = 1 - Math.min(1, a.delayTicks / 36);
    const colors = {
      'info-pillar': 0x9fe0ff, 'slash-sweep': 0xff2244, 'soul-fist': 0x57c8ff,
      'sword-rain': 0xdfe9ff, 'giant-hand': 0xb8c4d8, 'magma-pillar': 0xff7a1f,
      'gravity-pillar': 0x9b30ff, 'shadow-beast': 0x5a7aff,
      'rubble-wall': 0x2fd4c4, 'gavel-judgment': 0xe8c85e,
    };
    const color = colors[a.kind] || 0xffd94d;
    if (a.kind === 'slash-sweep') {
      g.lineStyle(3, color, 0.35 + urgency * 0.6);
      for (let i = 0; i < 3; i += 1) {
        const y = groundY - 60 - i * 70;
        g.beginPath(); g.moveTo(40, y + 26); g.lineTo(1240, y - 26); g.strokePath();
      }
      continue;
    }
    g.lineStyle(3.5, color, 0.45 + urgency * 0.55);
    g.strokeEllipse(a.x, groundY + 6, a.radius * 2 * (1.25 - urgency * 0.25), 38);
    g.fillStyle(color, 0.10 + urgency * 0.22);
    g.fillEllipse(a.x, groundY + 6, a.radius * 2, 38);
    g.fillStyle(color, 0.9);
    const bob = Math.sin(time * 0.02) * 4;
    g.fillTriangle(a.x - 10, groundY - 150 + bob, a.x + 10, groundY - 150 + bob, a.x, groundY - 128 + bob);
  }
}

function hpBar(g, x, y, hp, maxHp, w = 64) {
  g.fillStyle(0x11131f, 0.8); g.fillRect(x - w / 2, y, w, 6);
  g.fillStyle(0x7dff8a, 0.95); g.fillRect(x - w / 2, y, w * Math.max(0, hp / maxHp), 6);
}


/**
 * 伏黑惠式神 detailed models (v2.29 presentation upgrade):
 * 玉犬・浑 black/white split fur + fangs/claws/shadow trail,
 * 鵺 layered feather wings + mask + lightning, 满象 shadow-textured
 * giant elephant + water cannon, 魔虚罗 muscle/wings/eight-handled
 * wheel, 圆鹿 branched antlers + healing light, 脱兔 detailed
 * hopping rabbits, 影分身 Megumi silhouette. Every shikigami rises
 * out of a boiling shadow pool on spawn (ageTicks from server);
 * attack keyframes key off attackAnimTicks. Presentation only.
 */
const SHADOW = 0x0a0f24;
function shadowPool(g, x, y, w, time, strength = 1) {
  // Boiling shadow swamp pool: dark ellipse, bubbles, tendrils, rim.
  g.fillStyle(SHADOW, 0.82 * strength);
  g.fillEllipse(x, y + 5, w, w * 0.17);
  g.fillStyle(0x16224e, 0.75 * strength);
  g.fillEllipse(x, y + 4, w * 0.78, w * 0.12);
  g.lineStyle(2.6, 0x5a7aff, 0.55 * strength);
  g.strokeEllipse(x, y + 5, w, w * 0.17);
  for (let i = 0; i < 9; i += 1) {
    const bx = x + Math.sin(i * 2.39 + x * 0.01) * w * 0.4;
    const ph = (time * 0.0016 + i * 0.37) % 1;
    const by = y + 2 - Math.sin(ph * Math.PI) * (7 + (i % 3) * 5);
    g.fillStyle(i % 3 ? 0x22346e : 0x5a7aff, (0.35 + ph * 0.5) * strength);
    g.fillCircle(bx, by, 2 + (i % 4) + ph * 3.4);
  }
  g.lineStyle(3.4, SHADOW, 0.85 * strength);
  for (let i = 0; i < 5; i += 1) {
    const tx = x - w * 0.36 + i * w * 0.18;
    const sway = Math.sin(time * 0.01 + i * 1.8 + x) * 7;
    g.beginPath(); g.moveTo(tx, y + 4);
    g.lineTo(tx + sway, y - 16 - (i % 3) * 9); g.strokePath();
    g.fillStyle(SHADOW, 0.85 * strength);
    g.fillCircle(tx + sway, y - 18 - (i % 3) * 9, 3.6);
  }
}
function poly(g, pts, color, alpha = 1) {
  g.fillStyle(color, alpha);
  g.fillPoints(pts.map(([x, y]) => ({ x, y })), true);
}
function drawShikigami(g, m, time, bob) {
  const f = m.facing || 1;
  const age = m.ageTicks ?? 999;
  const big = m.kind === 'mahoraga';
  const riseTicks = big ? 58 : m.kind === 'max-elephant' ? 40 : 34;
  const rise = Math.min(1, age / riseTicks);
  const ease = 1 - (1 - rise) * (1 - rise);
  const heights = { 'divine-dog': 108, nue: 120, 'max-elephant': 190,
    'round-deer': 150, rabbits: 64, 'shadow-clone': 210, mahoraga: 400 };
  const hgt = heights[m.kind] || 120;
  const dy = (1 - ease) * hgt * 0.82; // body sinks into the pool
  const alpha = 0.35 + ease * 0.65;
  const atk = (m.attackAnimTicks || 0) / 22; // 1 -> 0 attack keyframe
  const atkK = Math.sin(Math.min(1, atk) * Math.PI); // strike peak
  const poolW = big ? 300 : m.kind === 'max-elephant' ? 280
    : m.kind === 'nue' ? 190 : 170;
  const groundY = m.kind === 'nue' ? m.y + 196 : m.y;
  shadowPool(g, m.x, groundY, poolW * (0.7 + ease * 0.3), time,
    rise < 1 ? 1 : 0.55);
  if (rise < 1) {
    // Shadow splash droplets while emerging.
    for (let i = 0; i < 12; i += 1) {
      const a = i * 2.4 + m.id;
      const dist = (1 - rise) * 30 + rise * (44 + (i % 4) * 16);
      g.fillStyle(0x16224e, 0.9 * (1 - rise * 0.5));
      g.fillCircle(m.x + Math.cos(a) * dist,
        groundY - Math.abs(Math.sin(a)) * (26 + rise * 60) - (i % 3) * 12,
        3 + (i % 3) * 1.6);
    }
    if (big) { // pressure rings as Mahoraga rises
      g.lineStyle(4, 0x5a7aff, 0.5 * (1 - rise) + 0.2);
      g.strokeEllipse(m.x, groundY + 4, 240 + rise * 260, 44 + rise * 30);
    }
  }
  const X = m.x; const Y = m.y + dy;

  if (m.kind === 'divine-dog') {
    // 玉犬・浑: black dog + white dog fused — split fur, mane, fangs.
    const run = Math.sin(time * 0.032 + m.id * 2);
    const lunge = atkK * 26 * f;
    const bx = X + lunge; const by = Y - 46 + bob * 0.35;
    // Shadow trail afterimages.
    for (let i = 1; i <= 3; i += 1) {
      g.fillStyle(0x16224e, 0.16 * alpha);
      g.fillEllipse(bx - f * i * 30, by + i * 2, 108 - i * 12, 50 - i * 6);
    }
    // Tail plume (black with white tip).
    g.lineStyle(11, 0x14161f, alpha);
    g.beginPath(); g.moveTo(bx - f * 50, by - 8);
    g.lineTo(bx - f * 84, by - 34 + run * 7); g.strokePath();
    g.fillStyle(0xf2f0ea, alpha);
    g.fillCircle(bx - f * 86, by - 36 + run * 7, 9);
    // Legs with knee bend + claws (run cycle).
    for (const [lx, ph, front] of [[-36, 0, 0], [-16, 3.1, 0], [26, 3.1, 1], [42, 0, 1]]) {
      const swing = Math.sin(time * 0.032 + ph + m.id * 2) * 15;
      const kneeX = bx + lx + swing * 0.5;
      const pawX = bx + lx + swing + (front && atkK > 0.3 ? f * atkK * 16 : 0);
      g.lineStyle(10, front ? 0x1c1f2c : 0x14161f, alpha);
      g.beginPath(); g.moveTo(bx + lx, by + 14);
      g.lineTo(kneeX, by + 32); g.lineTo(pawX, Y - 2); g.strokePath();
      g.lineStyle(2.6, 0xf2f0ea, alpha);
      for (let c = -1; c <= 1; c += 1) {
        g.beginPath(); g.moveTo(pawX + f * 4, Y - 3);
        g.lineTo(pawX + f * 11, Y - 1 + c * 2.4); g.strokePath();
      }
    }
    // Body: black top, white belly/chest split.
    g.fillStyle(0x14161f, alpha); g.fillEllipse(bx, by, 112, 56);
    g.fillStyle(0x232838, alpha); g.fillEllipse(bx - f * 6, by - 12, 96, 34);
    g.fillStyle(0xf2f0ea, alpha);
    g.fillEllipse(bx + f * 18, by + 14, 72, 30);
    poly(g, [[bx + f * 34, by - 16], [bx + f * 56, by + 4], [bx + f * 30, by + 22],
      [bx + f * 16, by - 2]], 0xf2f0ea, alpha); // white chest blaze
    // Mane spikes along the neck/back.
    g.fillStyle(0x0e1018, alpha);
    for (let i = 0; i < 7; i += 1) {
      const mx = bx - f * (38 - i * 13);
      const my = by - 24 - Math.sin(i * 0.8) * 5;
      poly(g, [[mx - 7, my + 8], [mx + f * 3, my - 15 - (i % 3) * 4],
        [mx + 8, my + 8]], 0x0e1018, alpha);
    }
    // Head: ears, snout, jaw opens on bite, fangs, forehead mark.
    const hx = bx + f * 56; const hy = by - 22 + atkK * 7;
    poly(g, [[hx - f * 16, hy - 14], [hx - f * 8, hy - 40], [hx + f * 4, hy - 16]],
      0x14161f, alpha);
    poly(g, [[hx - f * 2, hy - 16], [hx + f * 8, hy - 38], [hx + f * 16, hy - 14]],
      0x1c1f2c, alpha);
    g.fillStyle(0xff8aa8, alpha * 0.85);
    poly(g, [[hx - f * 10, hy - 18], [hx - f * 7, hy - 32], [hx, hy - 17]],
      0xff8aa8, alpha * 0.8);
    g.fillStyle(0x1a1d2a, alpha); g.fillCircle(hx, hy, 25);
    g.fillStyle(0xf2f0ea, alpha);
    poly(g, [[hx + f * 2, hy - 24], [hx + f * 22, hy - 8], [hx + f * 24, hy + 8],
      [hx, hy + 12]], 0xf2f0ea, alpha); // white face half
    // Upper snout + nose.
    poly(g, [[hx + f * 14, hy - 8], [hx + f * 46, hy - 2 + atkK * -3],
      [hx + f * 44, hy + 8], [hx + f * 14, hy + 10]], 0x232838, alpha);
    g.fillStyle(0x0a0a10, alpha); g.fillCircle(hx + f * 45, hy + 1, 5.4);
    // Lower jaw (drops open on bite) + tongue + fangs.
    const jaw = atkK * 15;
    poly(g, [[hx + f * 12, hy + 10], [hx + f * 42, hy + 12 + jaw],
      [hx + f * 36, hy + 20 + jaw], [hx + f * 12, hy + 18]], 0x14161f, alpha);
    if (atkK > 0.25) {
      g.fillStyle(0xd84a6e, alpha);
      g.fillEllipse(hx + f * 30, hy + 15 + jaw * 0.8, 24, 8);
    }
    g.fillStyle(0xffffff, alpha);
    for (const [fx2, len] of [[38, 13], [28, 9], [18, 7]]) {
      poly(g, [[hx + f * (fx2 - 3), hy + 8], [hx + f * (fx2 + 3), hy + 8],
        [hx + f * fx2, hy + 8 + len]], 0xffffff, alpha);
      poly(g, [[hx + f * (fx2 - 3), hy + 13 + jaw], [hx + f * (fx2 + 3), hy + 13 + jaw],
        [hx + f * fx2, hy + 13 + jaw - len * 0.7]], 0xffffff, alpha);
    }
    // Forehead mark + red eye + brow.
    g.fillStyle(0xf2f0ea, alpha); g.fillCircle(hx + f * 4, hy - 17, 6.4);
    g.fillStyle(0xff3b3b, alpha); g.fillCircle(hx + f * 13, hy - 7, 4);
    g.fillStyle(0xffffff, alpha); g.fillCircle(hx + f * 14.4, hy - 8.4, 1.5);
    g.lineStyle(3.4, 0x0a0a10, alpha);
    g.beginPath(); g.moveTo(hx + f * 4, hy - 14); g.lineTo(hx + f * 20, hy - 10);
    g.strokePath();
    if (atkK > 0.3) { // bite shock arc
      g.lineStyle(4, 0x8aa8ff, atkK * 0.8);
      g.strokeEllipse(hx + f * 52, hy + 6, 44, 62);
    }
  } else if (m.kind === 'nue') {
    // 鵺: owl shikigami — layered feather wings, mask, talons, lightning.
    const flap = Math.sin(time * 0.021 + m.id * 2);
    const by = Y - 46 + bob;
    // Tail feathers.
    for (let i = -2; i <= 2; i += 1) {
      poly(g, [[X + i * 11, by + 30], [X + i * 17, by + 74 + Math.abs(i) * -6],
        [X + i * 11 + 10, by + 30]], i % 2 ? 0x3a2c20 : 0x4a3a2a, alpha);
    }
    // Wings: three feather rows each side.
    for (const sgn of [-1, 1]) {
      const tipX = X + sgn * (128 + flap * 10);
      const tipY = by - 44 - flap * 34;
      poly(g, [[X + sgn * 14, by - 26], [tipX, tipY], [X + sgn * 92, by + 16],
        [X + sgn * 30, by + 26]], 0x4a3826, alpha);
      for (let row = 0; row < 3; row += 1) {
        for (let i = 0; i < 6 - row; i += 1) {
          const k = i / 6;
          const fx2 = X + sgn * (34 + k * 86 - row * 8);
          const fy2 = by - 18 - flap * (10 + k * 22) + row * 17 + k * 26;
          const len = 44 - row * 9 - k * 8;
          poly(g, [[fx2, fy2], [fx2 + sgn * len, fy2 + 13 + flap * 7],
            [fx2 + sgn * 8, fy2 + 17]], row % 2 ? 0x5e4832 : 0x6e563e, alpha);
          g.lineStyle(1.8, 0x2e2118, alpha * 0.8);
          g.beginPath(); g.moveTo(fx2, fy2 + 3);
          g.lineTo(fx2 + sgn * len * 0.92, fy2 + 13 + flap * 7); g.strokePath();
        }
      }
      // Wing claw.
      g.lineStyle(3.4, 0xd8cdb4, alpha);
      g.beginPath(); g.moveTo(X + sgn * 96, by - 30 - flap * 24);
      g.lineTo(X + sgn * 112, by - 16 - flap * 24); g.strokePath();
    }
    // Body + chest feather scallops.
    g.fillStyle(0x6e563e, alpha); g.fillEllipse(X, by, 66, 86);
    g.fillStyle(0x8a6e4e, alpha); g.fillEllipse(X, by + 8, 48, 62);
    g.lineStyle(2.2, 0x4a3826, alpha * 0.85);
    for (let r = 0; r < 4; r += 1) {
      for (let c = -1; c <= 1; c += 1) {
        g.strokeEllipse(X + c * 16, by - 12 + r * 16, 17, 11);
      }
    }
    // Talons tucked below.
    for (const sgn of [-1, 1]) {
      g.lineStyle(4.4, 0xd8a84e, alpha);
      for (let c = -1; c <= 1; c += 1) {
        g.beginPath(); g.moveTo(X + sgn * 15, by + 42);
        g.lineTo(X + sgn * 15 + c * 9, by + 58); g.strokePath();
      }
    }
    // Mask face: white mask, ear tufts, beak, fierce eyes.
    const hx = X + f * 5; const hy = by - 52;
    poly(g, [[hx - 24, hy - 16], [hx - 34, hy - 44], [hx - 8, hy - 24]], 0x4a3826, alpha);
    poly(g, [[hx + 24, hy - 16], [hx + 34, hy - 44], [hx + 8, hy - 24]], 0x4a3826, alpha);
    g.fillStyle(0xf2ead8, alpha); g.fillEllipse(hx, hy, 54, 50);
    g.fillStyle(0xd8cdb4, alpha); g.fillEllipse(hx, hy + 12, 40, 26);
    g.lineStyle(3, 0x8a7a52, alpha);
    g.beginPath(); g.moveTo(hx - 20, hy - 18); g.lineTo(hx - 4, hy - 8); g.strokePath();
    g.beginPath(); g.moveTo(hx + 20, hy - 18); g.lineTo(hx + 4, hy - 8); g.strokePath();
    g.fillStyle(0xffd94d, alpha);
    g.fillCircle(hx - 11, hy - 4, 6); g.fillCircle(hx + 11, hy - 4, 6);
    g.fillStyle(0x1a1208, alpha);
    g.fillCircle(hx - 11 + f * 2, hy - 4, 3); g.fillCircle(hx + 11 + f * 2, hy - 4, 3);
    poly(g, [[hx - 9, hy + 6], [hx + 9, hy + 6], [hx, hy + 22]], 0x2a2118, alpha);
    poly(g, [[hx - 9, hy + 6], [hx + 9, hy + 6], [hx, hy + 13]], 0xd8a84e, alpha);
    // Crackling lightning around wings; bolt on attack.
    g.lineStyle(2.6, 0xffe14d, 0.55 + atkK * 0.45);
    for (let i = 0; i < 5; i += 1) {
      const sx = X - 92 + i * 46 + Math.sin(time * 0.05 + i * 3) * 8;
      const sy = by - 52 - flap * 18 + (i % 2) * 26;
      g.beginPath(); g.moveTo(sx, sy);
      g.lineTo(sx + 11, sy + 24); g.lineTo(sx + 3, sy + 26);
      g.lineTo(sx + 15, sy + 50); g.strokePath();
    }
    if (atkK > 0.2) {
      g.lineStyle(4.4, 0xffe14d, atkK);
      g.beginPath(); g.moveTo(X + f * 30, by + 20);
      g.lineTo(X + f * 110, by + 66); g.lineTo(X + f * 84, by + 74);
      g.lineTo(X + f * 168, by + 128); g.strokePath();
      g.fillStyle(0xffffff, atkK * 0.9);
      g.fillCircle(X + f * 168, by + 128, 9);
    }
  } else if (m.kind === 'max-elephant') {
    // 满象: giant shadow-textured elephant, trunk water cannon.
    const bx = X - f * 26; const by = Y - 104;
    // Massive body fading into shadow behind.
    g.fillStyle(0x8a7a8e, alpha * 0.9); g.fillEllipse(bx - f * 96, by + 8, 220, 196);
    g.fillStyle(0xa894a8, alpha); g.fillEllipse(bx - f * 60, by, 200, 186);
    // Shadow texture swirls on the hide.
    g.lineStyle(3, 0x5a7aff, alpha * 0.4);
    for (let i = 0; i < 5; i += 1) {
      g.strokeEllipse(bx - f * (40 + i * 26), by - 40 + i * 22,
        60 - i * 7, 30 - i * 3);
    }
    // Front leg column + toenails.
    g.fillStyle(0x9a8496, alpha);
    g.fillRect(bx - f * 88 - 26, by + 58, 52, Y - by - 60);
    g.fillStyle(0xf2ead8, alpha);
    for (let i = -1; i <= 1; i += 1) {
      g.fillEllipse(bx - f * 88 + i * 17, Y - 6, 13, 9);
    }
    // Ear: huge flap with inner pink + edge fringe.
    const earFlap = Math.sin(time * 0.012 + m.id) * 8;
    g.fillStyle(0xb89aae, alpha);
    g.fillEllipse(bx - f * 66, by - 14 + earFlap * 0.3, 104, 138);
    g.fillStyle(0xd8a8b8, alpha);
    g.fillEllipse(bx - f * 58, by - 8 + earFlap * 0.3, 74, 104);
    g.lineStyle(2.6, 0x8a6e7e, alpha * 0.8);
    for (let i = 0; i < 4; i += 1) {
      g.beginPath(); g.moveTo(bx - f * (30 + i * 16), by - 52 + i * 8);
      g.lineTo(bx - f * (66 + i * 8), by + 26 + earFlap * 0.3); g.strokePath();
    }
    // Head + forehead mark + eye.
    g.fillStyle(0xbfa4b4, alpha); g.fillEllipse(bx, by - 16, 150, 140);
    g.fillStyle(0xd8bcc8, alpha); g.fillEllipse(bx + f * 16, by - 34, 104, 92);
    g.fillStyle(0x5a7aff, alpha * 0.9);
    g.fillCircle(bx + f * 8, by - 72, 7);
    g.fillStyle(0x1c1420, alpha); g.fillCircle(bx + f * 34, by - 34, 6);
    g.fillStyle(0xffffff, alpha); g.fillCircle(bx + f * 36, by - 36.4, 2);
    g.lineStyle(4, 0x8a6e7e, alpha);
    g.beginPath(); g.moveTo(bx + f * 20, by - 48); g.lineTo(bx + f * 46, by - 42);
    g.strokePath();
    // Tusks (pair, curved).
    for (const [off, len] of [[26, 92], [6, 66]]) {
      g.lineStyle(9, 0xf2ead8, alpha);
      g.beginPath(); g.moveTo(bx + f * (52 - off * 0.3), by + 26 + off * 0.2);
      g.lineTo(bx + f * (52 + len * 0.62), by + 40 + off * 0.2);
      g.lineTo(bx + f * (52 + len), by + 26 + off * 0.2); g.strokePath();
    }
    // Trunk: segmented, curls up and sprays.
    const tx = bx + f * 62; const ty = by + 6;
    const tipX = tx + f * 96; const tipY = ty - 51 + Math.sin(time * 0.02) * 3;
    for (let i = 0; i <= 7; i += 1) {
      const k = i / 7;
      const px = tx + (tipX - tx) * k;
      const py = ty + Math.sin(k * Math.PI * 0.72) * 58 - k * k * 96
        + Math.sin(time * 0.02 + k * 4) * 3;
      g.fillStyle(i % 2 ? 0xb89aae : 0xc4a8b8, alpha);
      g.fillCircle(px, py, 21 - k * 11);
      g.lineStyle(2.2, 0x8a6e7e, alpha * 0.75);
      g.strokeCircle(px, py, 21 - k * 11);
    }
    // Water cannon: layered streams + droplets + mist.
    for (let i = 0; i < 6; i += 1) {
      const spread = (i - 2.5) * 17;
      g.lineStyle(7 - Math.abs(i - 2.5), 0x57c8ff, alpha * (0.5 + (i % 2) * 0.3));
      g.beginPath(); g.moveTo(tipX, tipY);
      g.lineTo(tipX + f * 150, tipY - 14 + spread);
      g.lineTo(tipX + f * 310, tipY + 24 + spread * 2.1); g.strokePath();
    }
    for (let i = 0; i < 16; i += 1) {
      const k = ((time * 0.004 + i * 0.17) % 1);
      g.fillStyle(i % 3 ? 0x9fe0ff : 0xffffff, alpha * (1 - k) * 0.95);
      g.fillCircle(tipX + f * k * 330,
        tipY - 4 + Math.sin(i * 2.7) * 34 * k + k * k * 66, 3 + (i % 3) * 1.7);
    }
    g.fillStyle(0xdff4ff, alpha * 0.35);
    g.fillEllipse(tipX + f * 320, tipY + 56, 130, 62);
  } else if (m.kind === 'round-deer') {
    // 圆鹿: branched antlers, spotted coat, healing light.
    const by = Y - 56 + bob * 0.5;
    const stepPh = Math.sin(time * 0.016 + m.id * 2);
    // Legs slender with hooves.
    for (const [lx, ph] of [[-34, 0], [-16, 3.1], [24, 3.1], [40, 0]]) {
      const swing = Math.sin(time * 0.016 + ph) * 7;
      g.lineStyle(7.4, 0xd8c8a8, alpha);
      g.beginPath(); g.moveTo(X + lx, by + 18);
      g.lineTo(X + lx + swing * 0.4, by + 38);
      g.lineTo(X + lx + swing, Y - 2); g.strokePath();
      g.fillStyle(0x5e4a2e, alpha); g.fillRect(X + lx + swing - 4, Y - 6, 9, 6);
    }
    // Tail + body + spots.
    poly(g, [[X - f * 48, by - 14], [X - f * 66, by + 8], [X - f * 44, by + 10]],
      0xf2ead8, alpha);
    g.fillStyle(0xe8dcc8, alpha); g.fillEllipse(X, by, 100, 60);
    g.fillStyle(0xf6efe0, alpha); g.fillEllipse(X + f * 6, by + 10, 78, 38);
    g.fillStyle(0xc8b088, alpha * 0.9);
    for (const [sx, sy, sr] of [[-30, -12, 6], [-8, -18, 5], [14, -10, 6],
      [-20, 2, 5], [4, -2, 4.4], [26, -18, 4.6]]) {
      g.fillCircle(X + sx, by + sy, sr);
    }
    // Neck + head + ears + muzzle.
    g.lineStyle(17, 0xe8dcc8, alpha);
    g.beginPath(); g.moveTo(X + f * 38, by - 8);
    g.lineTo(X + f * 56, by - 36); g.strokePath();
    const hx = X + f * 62; const hy = by - 44 + stepPh * 2;
    poly(g, [[hx - f * 12, hy - 10], [hx - f * 30, hy - 20], [hx - f * 14, hy + 2]],
      0xd8c8a8, alpha);
    g.fillStyle(0xffc8d4, alpha);
    poly(g, [[hx - f * 14, hy - 9], [hx - f * 25, hy - 16], [hx - f * 15, hy - 1]],
      0xffc8d4, alpha);
    g.fillStyle(0xeee2cc, alpha); g.fillEllipse(hx, hy, 46, 36);
    g.fillStyle(0xf6efe0, alpha); g.fillEllipse(hx + f * 16, hy + 7, 26, 18);
    g.fillStyle(0x3a2a1c, alpha); g.fillCircle(hx + f * 27, hy + 4, 4.6);
    g.fillStyle(0x2a2118, alpha); g.fillCircle(hx + f * 8, hy - 6, 4.2);
    g.fillStyle(0xffffff, alpha); g.fillCircle(hx + f * 9.4, hy - 7.4, 1.5);
    // Branched antlers (golden, glowing tips).
    for (const back of [0, 1]) {
      const ax = hx - f * (4 + back * 9); const ay = hy - 15;
      const col = back ? 0x9a7a3e : 0xc9a24d;
      g.lineStyle(5 - back, col, alpha);
      g.beginPath(); g.moveTo(ax, ay);
      g.lineTo(ax - f * 10, ay - 34); g.lineTo(ax - f * 4, ay - 62); g.strokePath();
      g.lineStyle(3.6 - back * 0.8, col, alpha);
      g.beginPath(); g.moveTo(ax - f * 7, ay - 24);
      g.lineTo(ax + f * 12, ay - 40); g.strokePath();
      g.beginPath(); g.moveTo(ax - f * 9, ay - 42);
      g.lineTo(ax - f * 26, ay - 56); g.strokePath();
      g.beginPath(); g.moveTo(ax - f * 5, ay - 54);
      g.lineTo(ax + f * 8, ay - 70); g.strokePath();
      g.fillStyle(0x51ff9e, alpha * (0.6 + 0.4 * Math.sin(time * 0.01 + back)));
      g.fillCircle(ax - f * 4, ay - 64, 4);
      g.fillCircle(ax + f * 12, ay - 42, 3.2);
    }
    // Healing aura: ring + rising crosses/sparkles.
    g.lineStyle(3.4, 0x51ff9e, alpha * (0.4 + 0.25 * Math.sin(time * 0.008)));
    g.strokeEllipse(X, Y + 2, 190, 34);
    for (let i = 0; i < 8; i += 1) {
      const rise2 = (time * 0.045 + i * 31) % 110;
      const px = X - 64 + i * 18 + Math.sin(time * 0.01 + i * 2) * 6;
      const py = Y - 16 - rise2;
      const a2 = alpha * (1 - rise2 / 110);
      g.fillStyle(0x51ff9e, a2);
      if (i % 2) { g.fillRect(px - 2, py - 7, 4, 14); g.fillRect(px - 7, py - 2, 14, 4); }
      else g.fillCircle(px, py, 3.6);
    }
  } else if (m.kind === 'rabbits') {
    // 脱兔: detailed rabbit — flopping ears, feet, shadow trail.
    const hop = Math.abs(Math.sin(time * 0.014 + m.id * 1.7));
    const by = Y - 18;
    g.fillStyle(0x16224e, 0.35 * alpha);
    g.fillEllipse(X - f * 26, Y + 3, 58, 13);
    // Hind foot + front paws.
    g.fillStyle(0xe8e2d4, alpha);
    g.fillEllipse(X - f * 14, by + 13, 30, 11);
    g.fillEllipse(X + f * 16, by + 14, 18, 9);
    // Fluffy tail + body + belly.
    g.fillStyle(0xffffff, alpha); g.fillCircle(X - f * 24, by - 4, 10);
    g.fillStyle(0xf6f2ea, alpha); g.fillEllipse(X, by, 48, 36);
    g.fillStyle(0xffffff, alpha); g.fillEllipse(X + f * 5, by + 7, 32, 20);
    g.lineStyle(2, 0xcac2b0, alpha * 0.8);
    g.strokeEllipse(X, by, 48, 36);
    // Head, cheeks, nose, eye, whiskers.
    const hx = X + f * 24; const hy = by - 16;
    g.fillStyle(0xf6f2ea, alpha); g.fillCircle(hx, hy, 16);
    g.fillStyle(0xffe4ec, alpha * 0.9);
    g.fillCircle(hx + f * 7, hy + 6, 6);
    g.fillStyle(0xff8aa8, alpha); g.fillCircle(hx + f * 15, hy + 1, 3);
    g.fillStyle(0x2a2118, alpha); g.fillCircle(hx + f * 7, hy - 5, 3.4);
    g.fillStyle(0xffffff, alpha); g.fillCircle(hx + f * 8.2, hy - 6.2, 1.3);
    g.lineStyle(1.6, 0x9a9284, alpha * 0.9);
    for (let i = -1; i <= 1; i += 1) {
      g.beginPath(); g.moveTo(hx + f * 13, hy + 3 + i * 2.4);
      g.lineTo(hx + f * 27, hy + 1 + i * 4.4); g.strokePath();
    }
    // Long ears flopping with the hop.
    const flop = (1 - hop) * 16 - 4;
    for (const back of [0, 1]) {
      const ex = hx - f * (3 + back * 8);
      const tilt = f * (flop + back * 7);
      g.fillStyle(back ? 0xe8e2d4 : 0xf6f2ea, alpha);
      g.fillEllipse(ex - tilt * 0.4, hy - 30, 11, 38);
      g.fillStyle(0xffb8cc, alpha);
      g.fillEllipse(ex - tilt * 0.4, hy - 30, 5, 26);
    }
    // Shadow wisps at the feet.
    g.lineStyle(3, SHADOW, 0.7 * alpha);
    for (let i = 0; i < 3; i += 1) {
      g.beginPath(); g.moveTo(X - f * (10 + i * 12), Y + 2);
      g.lineTo(X - f * (22 + i * 14), Y - 8 - hop * 8); g.strokePath();
    }
  } else if (m.kind === 'shadow-clone') {
    // 影分身: Megumi's living-shadow double — sea-urchin hair,
    // high collar, punching keyframe, dripping shadow.
    const by = Y - 84 + bob * 0.5;
    const punch = atkK * 34 * f;
    // Legs in stride.
    const stride = Math.sin(time * 0.02 + m.id) * 10;
    g.lineStyle(13, 0x10182e, alpha);
    g.beginPath(); g.moveTo(X - 8, by + 44);
    g.lineTo(X - 16 + stride, Y - 2); g.strokePath();
    g.beginPath(); g.moveTo(X + 10, by + 44);
    g.lineTo(X + 20 - stride, Y - 2); g.strokePath();
    // Torso: dark uniform silhouette with collar + belt glint.
    poly(g, [[X - 31, by - 52], [X + 31, by - 52], [X + 24, by + 48],
      [X - 24, by + 48]], 0x1c2c5e, alpha);
    poly(g, [[X - 31, by - 52], [X + 31, by - 52], [X + 21, by - 28],
      [X - 21, by - 28]], 0x2a3f7e, alpha);
    g.lineStyle(2.6, 0x5a7aff, alpha * 0.65);
    g.beginPath(); g.moveTo(X - 31, by - 52); g.lineTo(X - 24, by + 48); g.strokePath();
    g.beginPath(); g.moveTo(X + 31, by - 52); g.lineTo(X + 24, by + 48); g.strokePath();
    g.fillStyle(0x0a0f24, alpha); g.fillRect(X - 21, by + 34, 42, 9);
    g.fillStyle(0x5a7aff, alpha * 0.9); g.fillRect(X - 4, by + 35, 8, 7);
    // Arms: back arm guard, front arm punches on attack.
    g.lineStyle(11, 0x10182e, alpha);
    g.beginPath(); g.moveTo(X - f * 20, by - 42);
    g.lineTo(X - f * 40, by - 8); g.lineTo(X - f * 26, by + 16); g.strokePath();
    g.beginPath(); g.moveTo(X + f * 20, by - 42);
    g.lineTo(X + f * 38 + punch * 0.6, by - 22 + atkK * -6);
    g.lineTo(X + f * 52 + punch, by - 34 + atkK * -8); g.strokePath();
    g.fillStyle(0x1c2c5e, alpha);
    g.fillCircle(X + f * 54 + punch, by - 35 + atkK * -8, 10);
    if (atkK > 0.3) {
      g.lineStyle(3.6, 0x8aa8ff, atkK * 0.85);
      g.strokeEllipse(X + f * 66 + punch, by - 35, 30, 44);
    }
    // Head: shadow face, glowing eyes, sea-urchin hair spikes.
    const hy = by - 76;
    g.fillStyle(0x24366e, alpha); g.fillCircle(X + f * 3, hy, 22);
    g.fillStyle(0x0a0f24, alpha);
    for (let i = 0; i < 9; i += 1) {
      const a = Math.PI * (0.95 + i * 0.14);
      poly(g, [[X + Math.cos(a) * 17, hy + Math.sin(a) * 15],
        [X + Math.cos(a) * 40, hy + Math.sin(a) * 36 - 8],
        [X + Math.cos(a + 0.24) * 17, hy + Math.sin(a + 0.24) * 15]],
        0x0a0f24, alpha);
    }
    g.fillStyle(0x8aa8ff, alpha);
    g.fillEllipse(X + f * 11, hy + 1, 8, 5);
    g.fillEllipse(X - f * 3, hy + 1, 8, 5);
    g.lineStyle(2.6, 0x5a7aff, alpha * 0.8);
    g.beginPath(); g.moveTo(X + f * 2, hy + 13); g.lineTo(X + f * 13, hy + 12);
    g.strokePath();
    // Dripping shadow from elbows/hem.
    g.lineStyle(3.2, SHADOW, 0.85 * alpha);
    for (let i = 0; i < 4; i += 1) {
      const dx2 = X - 18 + i * 12;
      const drip = ((time * 0.06 + i * 23) % 34);
      g.beginPath(); g.moveTo(dx2, by + 46);
      g.lineTo(dx2, by + 46 + drip); g.strokePath();
      g.fillStyle(SHADOW, 0.85 * alpha);
      g.fillCircle(dx2, by + 48 + drip, 3);
    }
  } else if (m.kind === 'mahoraga') {
    // 魔虚罗: towering muscle, four wing-blades, eight-handled
    // adaptation wheel, serrated blade arm, oppressive aura.
    const sway = Math.sin(time * 0.004 + m.id) * 4;
    const by = Y - 150 + sway * 0.3;
    const slash = atkK * 44 * f;
    // Oppressive aura rings + ground cracks.
    g.lineStyle(3.4, 0x5a7aff, alpha * (0.3 + 0.2 * Math.sin(time * 0.01)));
    g.strokeEllipse(X, Y + 4, 330, 52);
    g.lineStyle(2.6, 0x0a0f24, alpha * 0.75);
    for (let i = 0; i < 6; i += 1) {
      const a = i * 1.05 + 0.4;
      g.beginPath(); g.moveTo(X + Math.cos(a) * 60, Y + 6);
      g.lineTo(X + Math.cos(a) * (120 + (i % 3) * 34), Y + 8 + Math.sin(a) * 12);
      g.strokePath();
    }
    // Four wing-blades on the back, feathered segments.
    for (let i = 0; i < 4; i += 1) {
      const wy = by - 96 + i * 46;
      const reach = 150 - i * 14;
      const lift = Math.sin(time * 0.006 + i * 1.3) * 9;
      poly(g, [[X - f * 40, wy], [X - f * reach, wy - 52 + lift],
        [X - f * (reach - 26), wy + 6 + lift], [X - f * 38, wy + 30]],
        i % 2 ? 0xcfc6ae : 0xddd5c2, alpha);
      g.lineStyle(2.4, 0xa89a7a, alpha * 0.85);
      for (let sIdx = 1; sIdx <= 3; sIdx += 1) {
        const k = sIdx / 4;
        g.beginPath();
        g.moveTo(X - f * (40 + (reach - 40) * k), wy + 24 * k);
        g.lineTo(X - f * (40 + (reach - 40) * k), wy - 40 * k + lift * k);
        g.strokePath();
      }
    }
    // Legs: thick muscle, clawed feet.
    for (const sgn of [-1, 1]) {
      g.lineStyle(30, 0xddd5c2, alpha);
      g.beginPath(); g.moveTo(X + sgn * 30, by + 92);
      g.lineTo(X + sgn * 40, Y - 26); g.strokePath();
      g.lineStyle(22, 0xcfc6ae, alpha);
      g.beginPath(); g.moveTo(X + sgn * 40, Y - 40);
      g.lineTo(X + sgn * 44, Y - 4); g.strokePath();
      g.fillStyle(0xe9e4d8, alpha);
      g.fillEllipse(X + sgn * 48, Y - 4, 44, 16);
      g.lineStyle(3.4, 0x8a7a52, alpha);
      for (let c = -1; c <= 1; c += 1) {
        g.beginPath(); g.moveTo(X + sgn * 62, Y - 6 + c * 4);
        g.lineTo(X + sgn * 78, Y - 3 + c * 5); g.strokePath();
      }
    }
    // Torso muscle: pecs, abs, obliques, loincloth shadow.
    g.fillStyle(0xe9e4d8, alpha); g.fillEllipse(X, by, 132, 226);
    g.fillStyle(0xf4efe2, alpha); g.fillEllipse(X + f * 14, by - 34, 96, 150);
    g.fillStyle(0xd8d0be, alpha);
    g.fillEllipse(X - f * 30, by - 62, 56, 44); // pec shadow
    g.fillEllipse(X + f * 30, by - 62, 56, 44);
    g.lineStyle(3, 0xb8ae94, alpha * 0.55);
    g.beginPath(); g.moveTo(X, by - 84); g.lineTo(X, by + 58); g.strokePath();
    for (let i = 0; i < 3; i += 1) {
      g.beginPath(); g.moveTo(X - 34, by - 24 + i * 30);
      g.lineTo(X + 34, by - 24 + i * 30); g.strokePath();
      g.fillStyle(0xd8d0be, alpha * 0.5);
      g.fillEllipse(X - 18, by - 9 + i * 30, 30, 24);
      g.fillEllipse(X + 18, by - 9 + i * 30, 30, 24);
    }
    poly(g, [[X - 52, by + 66], [X + 52, by + 66], [X + 34, by + 118],
      [X - 34, by + 118]], 0x2a2f42, alpha); // shadow loincloth
    g.fillStyle(0x5a7aff, alpha * 0.85); g.fillRect(X - 52, by + 62, 104, 7);
    // Back arm hanging, front blade arm slashes.
    g.lineStyle(24, 0xddd5c2, alpha);
    g.beginPath(); g.moveTo(X - f * 54, by - 70);
    g.lineTo(X - f * 82, by + 6); g.lineTo(X - f * 74, by + 66); g.strokePath();
    g.fillStyle(0xe9e4d8, alpha); g.fillCircle(X - f * 74, by + 74, 17);
    g.lineStyle(3.2, 0x8a7a52, alpha);
    for (let c = 0; c < 3; c += 1) {
      g.beginPath(); g.moveTo(X - f * 82 + c * 8, by + 86);
      g.lineTo(X - f * 84 + c * 8, by + 102); g.strokePath();
    }
    // Blade arm: forearm is a serrated sword.
    const shX = X + f * 54; const shY = by - 72;
    const elX = X + f * 104 + slash * 0.5; const elY = by - 26 - atkK * 26;
    g.lineStyle(26, 0xe9e4d8, alpha);
    g.beginPath(); g.moveTo(shX, shY); g.lineTo(elX, elY); g.strokePath();
    const tipX = elX + f * (118 + atkK * 30); const tipY = elY + 34 - atkK * 52;
    poly(g, [[elX - f * 6, elY - 15], [tipX, tipY], [elX + f * 10, elY + 17]],
      0xf4efe2, alpha);
    g.lineStyle(3.4, 0xb8ae94, alpha);
    g.beginPath(); g.moveTo(elX, elY); g.lineTo(tipX - f * 12, tipY); g.strokePath();
    for (let i = 1; i <= 5; i += 1) { // serrations
      const k = i / 6;
      const sx = elX + (tipX - elX) * k;
      const sy = elY + 15 + (tipY - elY - 15) * k;
      poly(g, [[sx - f * 5, sy], [sx + f * 5, sy], [sx, sy + 11]], 0xd8d0be, alpha);
    }
    if (atkK > 0.25) { // slash arc
      g.lineStyle(6, 0xffd94d, atkK * 0.85);
      g.strokeEllipse(X + f * 150, by - 30, 190, 250);
      g.lineStyle(3, 0xffffff, atkK * 0.9);
      g.strokeEllipse(X + f * 158, by - 30, 170, 228);
    }
    // Head: fin crest, eye stalks, grin.
    const hy = by - 148 + sway * 0.3;
    for (let i = 0; i < 5; i += 1) {
      const a = -0.4 - i * 0.34;
      poly(g, [[X + Math.cos(a) * 24, hy + Math.sin(a) * 26],
        [X + Math.cos(a) * 58, hy + Math.sin(a) * 58 - 16],
        [X + Math.cos(a + 0.3) * 24, hy + Math.sin(a + 0.3) * 26]],
        0xcfc6ae, alpha);
    }
    g.fillStyle(0xeee8da, alpha); g.fillEllipse(X + f * 6, hy, 74, 84);
    g.fillStyle(0xd8d0be, alpha); g.fillEllipse(X + f * 20, hy + 16, 48, 52);
    // Eye stalks.
    for (const [ox, oy] of [[-16, -30], [16, -34]]) {
      g.lineStyle(5, 0xcfc6ae, alpha);
      g.beginPath(); g.moveTo(X + ox, hy - 26);
      g.lineTo(X + ox * 1.5, hy + oy - 18); g.strokePath();
      g.fillStyle(0xf4efe2, alpha); g.fillCircle(X + ox * 1.5, hy + oy - 22, 9);
      g.fillStyle(0x1a1208, alpha); g.fillCircle(X + ox * 1.5 + f * 3, hy + oy - 22, 4);
    }
    g.fillStyle(0x1a1208, alpha);
    g.fillCircle(X + f * 22, hy - 8, 5.4);
    g.fillStyle(0xff4a4a, alpha); g.fillCircle(X + f * 22, hy - 8, 2.4);
    // Wide grin with teeth.
    g.fillStyle(0x2a1c14, alpha);
    g.fillEllipse(X + f * 18, hy + 22, 46, 17);
    g.fillStyle(0xffffff, alpha);
    for (let i = 0; i < 5; i += 1) {
      poly(g, [[X + f * (2 + i * 8), hy + 15], [X + f * (8 + i * 8), hy + 15],
        [X + f * (5 + i * 8), hy + 24]], 0xffffff, alpha);
    }
    // Eight-handled adaptation wheel, always turning, gold hub.
    const wy = hy - 96 + sway;
    g.lineStyle(4, 0x5a7aff, alpha * (0.35 + 0.25 * Math.sin(time * 0.012)));
    g.strokeCircle(X, wy, 66);
    g.lineStyle(9, 0xd8cdb4, alpha);
    g.strokeCircle(X, wy, 54);
    g.lineStyle(4, 0xb8ae94, alpha);
    g.strokeCircle(X, wy, 38);
    for (let i = 0; i < 8; i += 1) {
      const a = time * 0.0035 + (i / 8) * Math.PI * 2;
      const px = X + Math.cos(a) * 54; const py = wy + Math.sin(a) * 54;
      g.lineStyle(5, 0xb8ae94, alpha);
      g.beginPath(); g.moveTo(X, wy); g.lineTo(px, py); g.strokePath();
      // Handle knob + grip bar.
      g.fillStyle(0xe9e4d8, alpha); g.fillCircle(px, py, 10.4);
      g.lineStyle(3.4, 0x8a7a52, alpha); g.strokeCircle(px, py, 10.4);
      g.beginPath();
      g.moveTo(px + Math.cos(a + 1.57) * 13, py + Math.sin(a + 1.57) * 13);
      g.lineTo(px - Math.cos(a + 1.57) * 13, py - Math.sin(a + 1.57) * 13);
      g.strokePath();
    }
    g.fillStyle(0xffd94d, alpha); g.fillCircle(X, wy, 11);
    g.fillStyle(0xfff2b0, alpha); g.fillCircle(X - 3, wy - 3, 4.4);
  }
}

export function drawSummons(g, summons, time) {
  for (const m of summons || []) {
    const bob = Math.sin(time * 0.008 + m.id * 2) * 4;
    if (m.kind === 'mahito-clone') {
      // 真人克隆体: a translucent mini-Mahito — grey-blue long hair,
      // stitched face, heterochromatic eyes, grid top, walking sway,
      // soul wisps orbiting. Attack = arm morphs into a blade.
      const f = m.facing || 1;
      const atk = Math.min(1, (m.attackAnimTicks || 0) / 10);
      const sway = Math.sin(time * 0.009 + m.id * 2.3) * 3;
      const X = m.x + sway * 0.4; const Y = m.y + bob;
      const A = 0.88;
      // Soul wisps.
      for (let i = 0; i < 3; i += 1) {
        const ang = time * 0.004 + i * 2.1 + m.id;
        g.fillStyle(0xb8c4d8, 0.5);
        g.fillEllipse(X + Math.cos(ang) * 46, Y - 84 + Math.sin(ang) * 44, 13, 19);
        g.fillStyle(0xffffff, 0.7);
        g.fillCircle(X + Math.cos(ang) * 46, Y - 88 + Math.sin(ang) * 44, 2.6);
      }
      // Long back hair mass.
      g.fillStyle(0x5d768d, A);
      g.fillEllipse(X - f * 13, Y - 92, 30, 96);
      g.fillStyle(0x91a9bd, A);
      g.fillEllipse(X - f * 16, Y - 104, 20, 76);
      // Legs (walking scissors) + shoes.
      const step = Math.sin(time * 0.014 + m.id * 3) * 13;
      g.lineStyle(11, 0x1d2233, A);
      g.beginPath(); g.moveTo(X - 4, Y - 52); g.lineTo(X - 8 + step, Y - 4); g.strokePath();
      g.beginPath(); g.moveTo(X + 5, Y - 52); g.lineTo(X + 9 - step, Y - 4); g.strokePath();
      g.fillStyle(0xe8e8e4, A);
      g.fillEllipse(X - 8 + step + f * 5, Y - 3, 17, 7);
      g.fillEllipse(X + 9 - step + f * 5, Y - 3, 17, 7);
      // Grid top torso.
      g.fillStyle(0x1d2233, A);
      g.fillEllipse(X, Y - 82, 46, 66);
      g.lineStyle(1.8, 0x8fd8d2, 0.55 * A);
      for (let i = -1; i <= 1; i += 1) {
        g.beginPath(); g.moveTo(X + i * 13, Y - 112); g.lineTo(X + i * 13, Y - 54); g.strokePath();
        g.beginPath(); g.moveTo(X - 20, Y - 82 + i * 15); g.lineTo(X + 20, Y - 82 + i * 15); g.strokePath();
      }
      // Back arm dangling, front arm morphs to blade on attack.
      g.lineStyle(9, 0xf2e0cc, A);
      g.beginPath(); g.moveTo(X - f * 16, Y - 102);
      g.lineTo(X - f * 30, Y - 62 + Math.sin(time * 0.01) * 5); g.strokePath();
      const handX = X + f * (30 + atk * 34);
      const handY = Y - 92 - atk * 16;
      g.beginPath(); g.moveTo(X + f * 16, Y - 102); g.lineTo(handX, handY); g.strokePath();
      if (atk > 0.15) {
        g.fillStyle(0xd8e4ee, A);
        g.fillTriangle(handX, handY - 7, handX + f * 44 * atk, handY + 3, handX, handY + 9);
        g.lineStyle(2.4, 0x8fd8d2, atk);
        g.beginPath(); g.moveTo(handX, handY - 7); g.lineTo(handX + f * 44 * atk, handY + 3); g.strokePath();
      } else {
        g.fillStyle(0xf2e0cc, A); g.fillCircle(handX, handY, 6.4);
      }
      // Head: pale face, stitched seam, heterochromia, grin.
      const hx = X + f * 4; const hy = Y - 134;
      g.fillStyle(0xf2e0cc, A); g.fillEllipse(hx, hy, 36, 42);
      g.fillStyle(0x91a9bd, A);
      g.fillEllipse(hx - f * 3, hy - 17, 40, 22);
      g.fillEllipse(hx - f * 17, hy + 8, 13, 46);
      g.fillEllipse(hx + f * 15, hy + 2, 11, 34);
      g.lineStyle(2.2, 0x6a5548, A);
      g.beginPath(); g.moveTo(hx - 15, hy - 6); g.lineTo(hx + 15, hy + 3); g.strokePath();
      for (let i = -2; i <= 2; i += 1) {
        g.beginPath(); g.moveTo(hx + i * 6, hy - 4 + i * 1.4);
        g.lineTo(hx + i * 6 + 2, hy + 3 + i * 1.4); g.strokePath();
      }
      g.fillStyle(0xc99a3c, 1); g.fillCircle(hx + f * 8, hy - 1, 3.4);
      g.fillStyle(0x57c8ff, 1); g.fillCircle(hx - f * 6, hy - 3, 3.2);
      g.lineStyle(2.4, 0x5e3440, A);
      g.beginPath(); g.moveTo(hx - f * 2, hy + 11);
      g.lineTo(hx + f * 11, hy + 8); g.strokePath();
      // Ground soul ring.
      g.lineStyle(3, 0xb8c4d8, 0.65);
      g.strokeEllipse(m.x, m.y + 4, 92, 22);
      g.lineStyle(1.8, 0x8fd8d2, 0.5);
      g.strokeEllipse(m.x, m.y + 4, 66 + Math.sin(time * 0.01) * 6, 15);
    } else if (m.kind === 'transfigured') {
      // 改造人: bloated stitched flesh mass — four flailing arms with
      // claws, extra eyes/mouths on the belly, veins, drool, attack
      // lunge squash. Wrong in every detail, on purpose.
      const f = m.facing || 1;
      const atk = Math.min(1, (m.attackAnimTicks || 0) / 10);
      const squash = 1 + Math.sin(time * 0.011 + m.id) * 0.05 - atk * 0.12;
      const X = m.x + f * atk * 16; const Y = m.y + bob * 0.6;
      // Back arms first.
      const arms = [[-52, -96, 0], [54, -104, 1], [-58, -48, 2], [60, -40, 3]];
      for (const [dx, dy, i] of arms) {
        const wave = Math.sin(time * 0.013 + i * 1.9 + m.id) * 11;
        const ex2 = X + dx + wave * 0.6 + f * atk * (i % 2 ? 26 : 8);
        const ey2 = Y + dy + wave - atk * (i % 2 ? 14 : 0);
        g.lineStyle(13 - i, 0xb87a68, 1);
        g.beginPath(); g.moveTo(X + dx * 0.42, Y - 66);
        g.lineTo(X + dx * 0.78, Y - 66 + (dy + 66) * 0.55 + wave * 0.4);
        g.lineTo(ex2, ey2); g.strokePath();
        g.fillStyle(0xe0a892, 1); g.fillCircle(ex2, ey2, 9 - i * 0.7);
        g.lineStyle(2.6, 0xf2ead8, 0.95);
        for (let c = -1; c <= 1; c += 1) {
          g.beginPath(); g.moveTo(ex2 + c * 5, ey2 + 4);
          g.lineTo(ex2 + c * 8 + f * 4, ey2 + 15); g.strokePath();
        }
      }
      // Bloated body with belly shading + veins.
      g.fillStyle(0xc88a7a, 1);
      g.fillEllipse(X, Y - 56, 96 * squash, 112 / squash);
      g.fillStyle(0xe0a892, 1);
      g.fillEllipse(X + f * 8, Y - 44, 66 * squash, 76);
      g.fillStyle(0xa86a58, 0.8);
      g.fillEllipse(X - f * 26, Y - 78, 34, 52);
      g.lineStyle(2.2, 0x7a4a6e, 0.75);
      for (let i = 0; i < 4; i += 1) {
        g.beginPath();
        g.moveTo(X - 30 + i * 18, Y - 96 + i * 6);
        g.lineTo(X - 18 + i * 16, Y - 62 + Math.sin(time * 0.01 + i) * 4);
        g.lineTo(X - 26 + i * 19, Y - 30);
        g.strokePath();
      }
      // Stitch seams with cross ticks.
      g.lineStyle(2.8, 0x5a2a22, 0.95);
      g.beginPath(); g.moveTo(X - 38, Y - 92); g.lineTo(X + 34, Y - 34); g.strokePath();
      for (let i = 0; i <= 6; i += 1) {
        const sx = X - 38 + i * 12; const sy = Y - 92 + i * 9.6;
        g.beginPath(); g.moveTo(sx - 4, sy - 5); g.lineTo(sx + 4, sy + 5); g.strokePath();
      }
      // Belly eyes + second mouth (souls trapped inside).
      for (const [ox, oy, r] of [[-22, -58, 7], [18, -70, 6], [2, -30, 5.4]]) {
        const blink = Math.sin(time * 0.006 + ox) > 0.92 ? 0.2 : 1;
        g.fillStyle(0xf2ead8, 1); g.fillEllipse(X + ox, Y + oy, r * 2, r * 2 * blink);
        g.fillStyle(0x8a2be2, 1); g.fillCircle(X + ox + f * 2, Y + oy, r * 0.48 * blink + 0.6);
        g.fillStyle(0x12081f, 1); g.fillCircle(X + ox + f * 2, Y + oy, r * 0.24);
      }
      g.fillStyle(0x3a1420, 1);
      g.fillEllipse(X + f * 20, Y - 46, 26, 11 + atk * 7);
      g.fillStyle(0xffffff, 0.95);
      for (let i = 0; i < 4; i += 1) {
        g.fillTriangle(X + f * 20 - 10 + i * 6, Y - 50, X + f * 20 - 5 + i * 6, Y - 50,
          X + f * 20 - 7.5 + i * 6, Y - 43);
      }
      // Head: small, tilted, drooling grin, one eye bigger.
      const hx = X + f * 6; const hy = Y - 124;
      g.fillStyle(0xe0a892, 1); g.fillEllipse(hx, hy, 48, 44);
      g.fillStyle(0xc88a7a, 1); g.fillEllipse(hx - f * 14, hy + 8, 24, 26);
      g.fillStyle(0x1a0d0d, 1);
      g.fillCircle(hx + f * 10, hy - 6, 5.6);
      g.fillCircle(hx - f * 8, hy - 9, 3.6);
      g.fillStyle(0xff4a4a, 0.9); g.fillCircle(hx + f * 10, hy - 6, 2.2);
      g.fillStyle(0x3a1420, 1);
      g.fillEllipse(hx + f * 6, hy + 12, 32, 13 + atk * 8);
      g.fillStyle(0xffffff, 1);
      for (let i = 0; i < 5; i += 1) {
        g.fillTriangle(hx + f * 6 - 13 + i * 6.4, hy + 7,
          hx + f * 6 - 8 + i * 6.4, hy + 7, hx + f * 6 - 10.5 + i * 6.4, hy + 15);
      }
      g.lineStyle(2.6, 0xb8e6d8, 0.8);
      g.beginPath(); g.moveTo(hx + f * 14, hy + 18);
      g.lineTo(hx + f * 15, hy + 30 + Math.sin(time * 0.012) * 4); g.strokePath();
      g.lineStyle(2.4, 0x5a2a22, 0.9);
      g.beginPath(); g.moveTo(hx - 20, hy - 16); g.lineTo(hx + 18, hy - 10); g.strokePath();
      // Soul-mist at the feet.
      g.fillStyle(0xb8c4d8, 0.28);
      g.fillEllipse(X, Y + 2, 116, 24);
      g.fillStyle(0x8fd8d2, 0.2);
      g.fillEllipse(X + Math.sin(time * 0.008) * 12, Y - 2, 84, 17);
    } else if (m.spiritType === 'eye') {
      g.fillStyle(0xf2ead8, 1); g.fillEllipse(m.x, m.y + bob, 74, 52);
      g.fillStyle(0x8a2be2, 1); g.fillCircle(m.x, m.y + bob, 17);
      g.fillStyle(0x12081f, 1); g.fillCircle(m.x, m.y + bob, 8);
      g.lineStyle(3, 0x6a4a8a, 0.9);
      for (let i = 0; i < 5; i += 1) {
        g.beginPath(); g.moveTo(m.x - 26 + i * 13, m.y + 22 + bob);
        g.lineTo(m.x - 32 + i * 16, m.y + 44 + bob + Math.sin(time * 0.01 + i) * 5); g.strokePath();
      }
    } else if (m.spiritType === 'eel') {
      g.lineStyle(13, 0x3a7a8a, 1);
      g.beginPath();
      for (let i = 0; i <= 6; i += 1) {
        const px = m.x - 60 + i * 20;
        const py = m.y - 46 + Math.sin(time * 0.01 + i * 1.2) * 17;
        if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.strokePath();
      g.fillStyle(0x57e0c8, 1); g.fillCircle(m.x + 62, m.y - 46 + Math.sin(time * 0.01 + 7) * 17, 13);
      g.fillStyle(0x0d1f24, 1); g.fillCircle(m.x + 66, m.y - 50, 3.4);
    } else if (m.spiritType === 'mask') {
      g.fillStyle(0x4a3a5e, 1); g.fillEllipse(m.x, m.y - 50 + bob, 66, 100);
      g.fillStyle(0xf2ead8, 1); g.fillEllipse(m.x, m.y - 112 + bob, 46, 58);
      g.fillStyle(0x12081f, 1);
      g.fillEllipse(m.x - 11, m.y - 120 + bob, 10, 16);
      g.fillEllipse(m.x + 11, m.y - 120 + bob, 10, 16);
      g.fillEllipse(m.x, m.y - 94 + bob, 22, 10);
      g.lineStyle(8, 0x4a3a5e, 1);
      g.beginPath(); g.moveTo(m.x - 24, m.y - 70 + bob); g.lineTo(m.x - 52, m.y - 24 + bob); g.strokePath();
      g.beginPath(); g.moveTo(m.x + 24, m.y - 70 + bob); g.lineTo(m.x + 52, m.y - 24 + bob); g.strokePath();
    } else if (['divine-dog', 'nue', 'max-elephant', 'round-deer',
      'rabbits', 'shadow-clone', 'mahoraga'].includes(m.kind)) {
      drawShikigami(g, m, time, bob);
    } else if (m.kind === 'straw-doll') {
      // 稻草替身: straw doll with nail, swelling before it blows.
      const swell = 1 + Math.max(0, 1 - (m.lifeTicks || 90) / 90) * 0.35;
      g.fillStyle(0xd8b878, 0.98);
      g.fillCircle(m.x, m.y - 96 * swell, 22 * swell);
      g.lineStyle(11 * swell, 0xb8944e, 0.98);
      g.beginPath(); g.moveTo(m.x, m.y - 76 * swell); g.lineTo(m.x, m.y - 16); g.strokePath();
      g.beginPath(); g.moveTo(m.x - 40 * swell, m.y - 58 * swell);
      g.lineTo(m.x + 40 * swell, m.y - 58 * swell); g.strokePath();
      g.lineStyle(3, 0x5e3a1e, 0.95);
      g.beginPath(); g.moveTo(m.x - 12, m.y - 102 * swell); g.lineTo(m.x - 4, m.y - 92 * swell); g.strokePath();
      g.beginPath(); g.moveTo(m.x - 4, m.y - 102 * swell); g.lineTo(m.x - 12, m.y - 92 * swell); g.strokePath();
      g.beginPath(); g.moveTo(m.x + 6, m.y - 102 * swell); g.lineTo(m.x + 14, m.y - 92 * swell); g.strokePath();
      g.beginPath(); g.moveTo(m.x + 14, m.y - 102 * swell); g.lineTo(m.x + 6, m.y - 92 * swell); g.strokePath();
      g.lineStyle(3.4, 0xc8ccd4, 0.98);
      g.beginPath(); g.moveTo(m.x + 8, m.y - 128 * swell); g.lineTo(m.x, m.y - 92 * swell); g.strokePath();
      g.fillStyle(0xff8a4a, 0.95); g.fillCircle(m.x + 8, m.y - 130 * swell, 4.4);
    } else if (m.kind === 'garuda-bind') {
      // 凰轮缠绕: Garuda coils around the bound target.
      for (let i = 0; i < 3; i += 1) {
        g.lineStyle(9, 0xd8cdb4, 0.95);
        g.strokeEllipse(m.x, m.y - 44 - i * 34, 86 - i * 8, 30);
        g.lineStyle(3, 0xa89a7a, 0.9);
        g.strokeEllipse(m.x, m.y - 44 - i * 34, 86 - i * 8, 30);
      }
      g.fillStyle(0xd8cdb4, 0.98); g.fillCircle(m.x + 40, m.y - 128, 19);
      g.fillStyle(0x2a2118, 1);
      g.fillCircle(m.x + 34, m.y - 131, 2.8); g.fillCircle(m.x + 47, m.y - 131, 2.8);
    } else { // multi-eye 自爆体
      const swell = 1 + Math.sin(time * 0.02) * 0.08;
      g.fillStyle(0x7a3a6e, 1); g.fillEllipse(m.x, m.y - 54 + bob, 88 * swell, 108 * swell);
      for (const [dx, dy, r] of [[-20, -86, 11], [16, -96, 13], [0, -58, 10], [-26, -36, 9], [24, -40, 9]]) {
        g.fillStyle(0xf2ead8, 1); g.fillCircle(m.x + dx, m.y + dy + bob, r);
        g.fillStyle(0xff2244, 1); g.fillCircle(m.x + dx, m.y + dy + bob, r * 0.45);
      }
    }
    if (!['rabbits', 'round-deer', 'max-elephant', 'garuda-bind', 'straw-doll'].includes(m.kind)) {
      const barY = { mahoraga: 428, 'divine-dog': 122, nue: 132,
        'shadow-clone': 208 }[m.kind] || 162;
      hpBar(g, m.x, m.y - barY + bob,
        m.hp, m.maxHp, m.kind === 'mahoraga' ? 150 : 64);
    }
  }
}

export function drawFighterMarks(g, fighters, time) {
  for (const f of fighters || []) {
    if (f.active === false || f.hp <= 0) continue;
    if (f.soulMarks > 0) {
      for (let i = 0; i < f.soulMarks; i += 1) {
        const x = f.x - (f.soulMarks - 1) * 11 + i * 22;
        const y = f.y - 196 + Math.sin(time * 0.01 + i) * 3;
        g.fillStyle(0xb8c4d8, 0.95); g.fillCircle(x, y, 8);
        g.lineStyle(2, 0x2a3444, 1);
        g.beginPath(); g.moveTo(x - 6, y - 3); g.lineTo(x + 6, y + 3); g.strokePath();
        g.beginPath(); g.moveTo(x - 3, y - 6); g.lineTo(x - 1, y + 1); g.strokePath();
        g.beginPath(); g.moveTo(x + 2, y - 5); g.lineTo(x + 4, y + 2); g.strokePath();
      }
    }
    if (f.soulErosionTicks > 0) {
      // 灵魂侵蚀: stitch line across the torso + rising soul bubbles.
      const pulse = 0.55 + 0.35 * Math.sin(time * 0.02);
      g.lineStyle(3, 0xb8c4d8, pulse);
      g.beginPath(); g.moveTo(f.x - 30, f.y - 104); g.lineTo(f.x + 30, f.y - 88); g.strokePath();
      for (let i = -2; i <= 2; i += 1) {
        const sx = f.x + i * 13;
        const sy = f.y - 96 + i * 3.2;
        g.beginPath(); g.moveTo(sx - 4, sy - 6); g.lineTo(sx + 2, sy + 5); g.strokePath();
      }
      for (let i = 0; i < 4; i += 1) {
        const rise = ((time * 0.05 + i * 37) % 90);
        g.fillStyle(0xdfe9ff, 0.5 * (1 - rise / 90));
        g.fillCircle(f.x + Math.sin(time * 0.01 + i * 2.1) * 26, f.y - 40 - rise, 4 + i);
      }
    }
    if (f.gravityState) {
      const up = f.gravityState === 'float';
      const color = up ? 0x9b30ff : 0xff2244;
      g.lineStyle(3.5, color, 0.85);
      g.strokeEllipse(f.x, f.y - 60, 110, 150);
      g.fillStyle(color, 0.95);
      const ay = f.y - 170 + Math.sin(time * 0.012) * 5;
      if (up) g.fillTriangle(f.x - 11, ay + 14, f.x + 11, ay + 14, f.x, ay - 8);
      else g.fillTriangle(f.x - 11, ay - 8, f.x + 11, ay - 8, f.x, ay + 14);
    }
    if (f.mahitoForm) {
      g.lineStyle(4, 0xb8c4d8, 0.75);
      g.strokeEllipse(f.x, f.y - 74, 128, 190);
      for (let i = 0; i < 6; i += 1) {
        const a = time * 0.004 + i * (Math.PI / 3);
        g.fillStyle(0xdfe9ff, 0.85);
        g.fillCircle(f.x + Math.cos(a) * 66, f.y - 74 + Math.sin(a) * 92, 5);
      }
    }
  }
}

/** 九十九黑洞: accretion disk + event horizon + pull streaks. */
export function drawBlackHole(g, bh, time) {
  if (!bh) return;
  const frac = Math.max(0, Math.min(1, bh.ticks / (bh.totalTicks || 300)));
  const r = 30 + (1 - frac) * 34;
  for (let i = 0; i < 22; i += 1) {
    const phase = (time * 0.0011 + i / 22) % 1;
    const ang = i * 2.4 + phase * 6.4;
    const dist = (1 - phase) * 340 + r;
    g.fillStyle(i % 3 ? 0xffd94d : 0xffffff, Math.sin(phase * Math.PI) * 0.9);
    g.fillCircle(bh.x + Math.cos(ang) * dist,
      bh.y + Math.sin(ang) * dist * 0.64, 2.6 + phase * 3.6);
    g.lineStyle(2, 0xffb03c, Math.sin(phase * Math.PI) * 0.5);
    g.beginPath();
    g.moveTo(bh.x + Math.cos(ang) * dist, bh.y + Math.sin(ang) * dist * 0.64);
    g.lineTo(bh.x + Math.cos(ang + 0.45) * dist * 0.84,
      bh.y + Math.sin(ang + 0.45) * dist * 0.54);
    g.strokePath();
  }
  g.fillStyle(0x05040c, 0.98); g.fillCircle(bh.x, bh.y, r);
  g.lineStyle(5, 0xffd94d, 0.92);
  g.strokeEllipse(bh.x, bh.y, (r + 58) * 2, (r + 58) * 0.62);
  g.lineStyle(2.6, 0xffffff, 0.75);
  g.strokeEllipse(bh.x, bh.y, (r + 34) * 2, (r + 34) * 0.6);
  g.lineStyle(3, 0xff8a2a, 0.55);
  g.strokeCircle(bh.x, bh.y, r + 7 + Math.sin(time * 0.02) * 3);
}
