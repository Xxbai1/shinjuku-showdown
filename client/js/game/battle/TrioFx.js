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
      'rubble-wall': 0x2fd4c4,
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

export function drawSummons(g, summons, time) {
  for (const m of summons || []) {
    const bob = Math.sin(time * 0.008 + m.id * 2) * 4;
    if (m.kind === 'mahito-clone') {
      // 真人假身: 半透明缝合人形
      g.fillStyle(0x9fb4c8, 0.55);
      g.fillEllipse(m.x, m.y - 58 + bob, 52, 116);
      g.fillCircle(m.x, m.y - 128 + bob, 21);
      g.lineStyle(2.5, 0x2a3444, 0.9);
      g.beginPath(); g.moveTo(m.x - 18, m.y - 134 + bob); g.lineTo(m.x + 18, m.y - 122 + bob); g.strokePath();
      g.fillStyle(0xffd94d, 0.95); g.fillCircle(m.x - 8, m.y - 130 + bob, 3);
      g.fillStyle(0x57c8ff, 0.95); g.fillCircle(m.x + 8, m.y - 130 + bob, 3);
      g.lineStyle(3, 0xb8c4d8, 0.7);
      g.strokeEllipse(m.x, m.y + 4, 90, 22);
    } else if (m.kind === 'transfigured') {
      // 改造人: 膨胀肉块多臂
      g.fillStyle(0xc88a7a, 1);
      g.fillEllipse(m.x, m.y - 52 + bob, 84, 104);
      g.fillStyle(0xe0a892, 1); g.fillCircle(m.x, m.y - 112 + bob, 26);
      g.fillStyle(0x1a0d0d, 1);
      g.fillCircle(m.x - 10, m.y - 118 + bob, 4); g.fillCircle(m.x + 12, m.y - 116 + bob, 5);
      g.fillEllipse(m.x, m.y - 98 + bob, 30, 13);
      g.lineStyle(9, 0xc88a7a, 1);
      for (const [dx, dy] of [[-46, -70], [46, -76], [-40, -34], [42, -30]]) {
        g.beginPath(); g.moveTo(m.x + dx * 0.5, m.y - 60 + bob);
        g.lineTo(m.x + dx + Math.sin(time * 0.012 + dx) * 7, m.y + dy + bob); g.strokePath();
      }
      g.lineStyle(2.5, 0x5a2a22, 0.9);
      g.beginPath(); g.moveTo(m.x - 30, m.y - 84 + bob); g.lineTo(m.x + 28, m.y - 40 + bob); g.strokePath();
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
    } else if (m.kind === 'divine-dog') {
      // 玉犬・浑: black shadow wolf, red eyes, white forehead mark.
      const f = m.facing || 1;
      const run = Math.sin(time * 0.03 + m.id) * 6;
      g.fillStyle(0x14161f, 0.96);
      g.fillEllipse(m.x, m.y - 44 + bob * 0.4, 104, 52);
      g.fillCircle(m.x + f * 52, m.y - 66 + bob * 0.4, 24);
      g.fillTriangle(m.x + f * 66, m.y - 78, m.x + f * 92, m.y - 58, m.x + f * 62, m.y - 50);
      g.fillTriangle(m.x + f * 38, m.y - 86, m.x + f * 48, m.y - 104, m.x + f * 56, m.y - 84);
      g.fillTriangle(m.x + f * 22, m.y - 82, m.x + f * 30, m.y - 98, m.x + f * 40, m.y - 80);
      g.fillStyle(0xf2f0ea, 0.95);
      g.fillCircle(m.x + f * 48, m.y - 80, 6);
      g.fillStyle(0xff4a4a, 1);
      g.fillCircle(m.x + f * 62, m.y - 68, 3.6);
      g.lineStyle(9, 0x14161f, 0.96);
      for (const [lx, ph] of [[-34, 0], [-16, 2], [24, 3], [40, 1]]) {
        g.beginPath(); g.moveTo(m.x + lx, m.y - 30);
        g.lineTo(m.x + lx + Math.sin(time * 0.03 + ph) * 10, m.y - 2); g.strokePath();
      }
      g.lineStyle(8, 0x14161f, 0.9);
      g.beginPath(); g.moveTo(m.x - f * 50, m.y - 56);
      g.lineTo(m.x - f * 82, m.y - 78 + run); g.strokePath();
      g.fillStyle(0x0e1428, 0.7); g.fillEllipse(m.x, m.y + 4, 120, 20);
    } else if (m.kind === 'nue') {
      // 鵺: owl shikigami, huge wings, lightning crackling.
      const f = m.facing || 1;
      const flap = Math.sin(time * 0.02 + m.id) * 26;
      g.fillStyle(0x4a3a2e, 0.97);
      g.fillTriangle(m.x - 12, m.y - 40 + bob, m.x - 118, m.y - 86 - flap, m.x - 30, m.y - 6 + bob);
      g.fillTriangle(m.x + 12, m.y - 40 + bob, m.x + 118, m.y - 86 - flap, m.x + 30, m.y - 6 + bob);
      g.fillStyle(0x6e563e, 0.97);
      g.fillEllipse(m.x, m.y - 38 + bob, 62, 78);
      g.fillCircle(m.x + f * 6, m.y - 82 + bob, 27);
      g.fillStyle(0xf2ead8, 0.95);
      g.fillEllipse(m.x + f * 8, m.y - 84 + bob, 40, 34);
      g.fillStyle(0xffd94d, 1);
      g.fillCircle(m.x + f * 2, m.y - 86 + bob, 4.4);
      g.fillCircle(m.x + f * 16, m.y - 86 + bob, 4.4);
      g.fillStyle(0x2a2118, 1);
      g.fillTriangle(m.x + f * 4, m.y - 76 + bob, m.x + f * 14, m.y - 76 + bob, m.x + f * 9, m.y - 66 + bob);
      g.lineStyle(2.6, 0xffe14d, 0.9);
      for (let i = 0; i < 4; i += 1) {
        const sx = m.x - 70 + i * 46;
        g.beginPath(); g.moveTo(sx, m.y - 70 - flap * 0.5);
        g.lineTo(sx + 10, m.y - 44); g.lineTo(sx + 2, m.y - 42);
        g.lineTo(sx + 14, m.y - 18); g.strokePath();
      }
    } else if (m.kind === 'max-elephant') {
      // 满象: pink elephant head/trunk spraying water (transient).
      const f = m.facing || 1;
      g.fillStyle(0xd8a8b8, 0.97);
      g.fillEllipse(m.x - f * 30, m.y - 96, 150, 128);
      g.fillEllipse(m.x - f * 78, m.y - 104, 74, 96);
      g.lineStyle(17, 0xc898a8, 0.97);
      g.beginPath(); g.moveTo(m.x + f * 34, m.y - 92);
      g.lineTo(m.x + f * 76, m.y - 58); g.lineTo(m.x + f * 96, m.y - 84); g.strokePath();
      g.fillStyle(0x2a1c22, 1); g.fillCircle(m.x + f * 18, m.y - 118, 5);
      g.lineStyle(6, 0xf2ead8, 0.95);
      g.beginPath(); g.moveTo(m.x + f * 40, m.y - 62);
      g.lineTo(m.x + f * 78, m.y - 48); g.strokePath();
      g.lineStyle(5, 0x57c8ff, 0.85);
      for (let i = 0; i < 5; i += 1) {
        g.beginPath(); g.moveTo(m.x + f * 96, m.y - 84);
        g.lineTo(m.x + f * (190 + i * 36), m.y - 96 + i * 22); g.strokePath();
      }
    } else if (m.kind === 'round-deer') {
      const f = m.facing || 1;
      g.fillStyle(0xe8dcc8, 0.97);
      g.fillEllipse(m.x, m.y - 52 + bob * 0.5, 92, 56);
      g.fillCircle(m.x + f * 50, m.y - 84 + bob * 0.5, 21);
      g.lineStyle(4.4, 0xb8944e, 0.95);
      for (const sgn of [-1, 1]) {
        g.beginPath(); g.moveTo(m.x + f * 46, m.y - 100);
        g.lineTo(m.x + f * (38 + sgn * 8), m.y - 132);
        g.lineTo(m.x + f * (26 + sgn * 14), m.y - 140); g.strokePath();
      }
      g.fillStyle(0x2a2118, 1); g.fillCircle(m.x + f * 58, m.y - 86, 3.4);
      g.lineStyle(7, 0xd8c8a8, 0.97);
      for (const lx of [-32, -14, 22, 38]) {
        g.beginPath(); g.moveTo(m.x + lx, m.y - 34); g.lineTo(m.x + lx, m.y - 2); g.strokePath();
      }
      g.fillStyle(0x51ff9e, 0.8);
      for (let i = 0; i < 5; i += 1) {
        const rise = (time * 0.04 + i * 29) % 80;
        g.fillCircle(m.x - 40 + i * 20, m.y - 60 - rise, 3.4);
      }
    } else if (m.kind === 'rabbits') {
      // 脱兔: white rabbit hopping.
      const f = m.facing || 1;
      g.fillStyle(0xf6f2ea, 0.97);
      g.fillEllipse(m.x, m.y - 16, 40, 30);
      g.fillCircle(m.x + f * 20, m.y - 30, 14);
      g.fillEllipse(m.x + f * 14, m.y - 52, 9, 26);
      g.fillEllipse(m.x + f * 24, m.y - 52, 9, 26);
      g.fillStyle(0xff8aa8, 0.9);
      g.fillEllipse(m.x + f * 14, m.y - 52, 4, 17);
      g.fillEllipse(m.x + f * 24, m.y - 52, 4, 17);
      g.fillStyle(0x2a2118, 1); g.fillCircle(m.x + f * 26, m.y - 32, 2.8);
      g.fillStyle(0xff8aa8, 1); g.fillCircle(m.x + f * 33, m.y - 27, 2.4);
    } else if (m.kind === 'shadow-clone') {
      // 影分身: Megumi silhouette in living shadow.
      const f = m.facing || 1;
      g.fillStyle(0x0e1428, 0.88);
      g.fillEllipse(m.x, m.y - 74 + bob * 0.5, 56, 148);
      g.fillCircle(m.x, m.y - 162 + bob * 0.5, 21);
      for (let i = 0; i < 7; i += 1) {
        const a = -2.6 + i * 0.44;
        g.fillTriangle(m.x + Math.cos(a) * 16, m.y - 172 + Math.sin(a) * 10,
          m.x + Math.cos(a) * 34, m.y - 196 + Math.sin(a) * 16,
          m.x + Math.cos(a + 0.3) * 16, m.y - 170 + Math.sin(a + 0.3) * 10);
      }
      g.fillStyle(0x5a7aff, 0.95);
      g.fillCircle(m.x + f * 7, m.y - 164 + bob * 0.5, 3.2);
      g.lineStyle(3, 0x5a7aff, 0.6);
      g.strokeEllipse(m.x, m.y + 4, 96, 22);
    } else if (m.kind === 'mahoraga') {
      // 魔虚罗: towering white shikigami, adaptation wheel, blade arm.
      const f = m.facing || 1;
      const sway = Math.sin(time * 0.004 + m.id) * 4;
      g.fillStyle(0xe9e4d8, 0.98);
      g.fillEllipse(m.x, m.y - 128 + sway * 0.3, 118, 220);
      g.fillStyle(0xd8d0be, 0.98);
      g.fillEllipse(m.x + f * 22, m.y - 120, 66, 190);
      g.fillCircle(m.x + f * 8, m.y - 252 + sway * 0.3, 34);
      g.fillStyle(0x2a2118, 1);
      g.fillCircle(m.x + f * 20, m.y - 256, 4.6);
      g.fillEllipse(m.x + f * 24, m.y - 234, 26, 10);
      // Four eye-stalks / wing blades on the back.
      g.fillStyle(0xcfc6ae, 0.95);
      for (let i = 0; i < 4; i += 1) {
        g.fillTriangle(m.x - f * 44, m.y - 210 + i * 34,
          m.x - f * 118, m.y - 248 + i * 44, m.x - f * 40, m.y - 178 + i * 34);
      }
      // Blade arm forward.
      g.fillStyle(0xe9e4d8, 0.98);
      g.fillTriangle(m.x + f * 44, m.y - 196, m.x + f * 150, m.y - 128,
        m.x + f * 52, m.y - 118);
      g.lineStyle(4, 0xb8ae94, 0.95);
      g.beginPath(); g.moveTo(m.x + f * 52, m.y - 150);
      g.lineTo(m.x + f * 146, m.y - 130); g.strokePath();
      // Legs.
      g.lineStyle(19, 0xddd5c2, 0.98);
      g.beginPath(); g.moveTo(m.x - 26, m.y - 52); g.lineTo(m.x - 34, m.y - 4); g.strokePath();
      g.beginPath(); g.moveTo(m.x + 28, m.y - 52); g.lineTo(m.x + 40, m.y - 4); g.strokePath();
      // Adaptation wheel above the head, always turning.
      const wy = m.y - 318 + sway;
      g.lineStyle(7, 0xd8cdb4, 0.98);
      g.strokeCircle(m.x, wy, 46);
      for (let i = 0; i < 8; i += 1) {
        const a = time * 0.0035 + (i / 8) * Math.PI * 2;
        g.fillStyle(0xd8cdb4, 0.98);
        g.fillCircle(m.x + Math.cos(a) * 46, wy + Math.sin(a) * 46, 8.4);
        g.lineStyle(3.4, 0xb8ae94, 0.9);
        g.beginPath(); g.moveTo(m.x, wy);
        g.lineTo(m.x + Math.cos(a) * 46, wy + Math.sin(a) * 46); g.strokePath();
      }
      g.fillStyle(0xffd94d, 0.95); g.fillCircle(m.x, wy, 7);
      g.fillStyle(0x0e1428, 0.65); g.fillEllipse(m.x, m.y + 5, 190, 28);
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
      hpBar(g, m.x, m.y - (m.kind === 'mahoraga' ? 386 : 162) + bob,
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
