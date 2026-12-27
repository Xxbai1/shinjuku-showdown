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
      'gravity-pillar': 0x9b30ff,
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
    } else { // multi-eye 自爆体
      const swell = 1 + Math.sin(time * 0.02) * 0.08;
      g.fillStyle(0x7a3a6e, 1); g.fillEllipse(m.x, m.y - 54 + bob, 88 * swell, 108 * swell);
      for (const [dx, dy, r] of [[-20, -86, 11], [16, -96, 13], [0, -58, 10], [-26, -36, 9], [24, -40, 9]]) {
        g.fillStyle(0xf2ead8, 1); g.fillCircle(m.x + dx, m.y + dy + bob, r);
        g.fillStyle(0xff2244, 1); g.fillCircle(m.x + dx, m.y + dy + bob, r * 0.45);
      }
    }
    hpBar(g, m.x, m.y - 162 + bob, m.hp, m.maxHp);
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
