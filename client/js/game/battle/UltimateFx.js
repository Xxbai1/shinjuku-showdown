/**
 * Ultimate (H 奥义) presentation for all nine fighters.
 *
 * Server schedules the staged beats ('ultimate-stage' events with
 * escalating hitstop + slow-mo finale, see BattleSimulation), so
 * players and relay spectators see the same sequence. This module
 * owns: per-character line/colours, the cast overlay drawn from the
 * authoritative skill state (whiffs still get the full motion), and
 * the per-stage impact rendering. Presentation only — 判定/伤害 are
 * the server's, unchanged.
 */
export const ULTIMATES = {
  'gojo-hollow-purple': {
    characterId: 'gojo', line: '「虚式・茈。」',
    colors: [0x9b30ff, 0x2a0a4a, 0xe6ccff], label: '茈',
  },
  'sukuna-fire-arrow': {
    characterId: 'sukuna', line: '「竈。烧成灰吧。」',
    colors: [0xff5a1e, 0x7a1408, 0xffe45e], label: '竈',
  },
  'yuji-black-flash-rush': {
    characterId: 'yuji', line: '「黑闪——连打！」',
    colors: [0xff2244, 0x1a050c, 0xffffff], label: '黑闪！',
  },
  'yuta-pure-love': {
    characterId: 'yuta', line: '「里香——全部都是借口。」',
    colors: [0x9b4dff, 0x2a0a4a, 0xe6ccff], label: '里香！',
  },
  'kashimo-lightning-strike': {
    characterId: 'kashimo', line: '「落下来吧，雷！」',
    colors: [0xffe14d, 0x2e9fd8, 0xffffff], label: '落雷！',
  },
  'mahito-instant-spirit': {
    characterId: 'mahito', line: '「遍杀即灵体——」',
    colors: [0x8fd8d2, 0x31556b, 0xeafffb], label: '遍杀即灵体！',
  },
  'mahito-soul-detonate': {
    characterId: 'mahito', line: '「灵魂，爆开吧。」',
    colors: [0x8fd8d2, 0x31556b, 0xeafffb], label: '灵魂爆裂！',
  },
  'jogo-maximum-meteor': {
    characterId: 'jogo', line: '「极之番・陨！」',
    colors: [0xff7a1f, 0xc93a08, 0xffd23c], label: '陨！',
  },
  'kenjaku-gravity-collapse': {
    characterId: 'kenjaku', line: '「极之番・漩涡。」',
    colors: [0x9b5ee8, 0x0d0518, 0xe9dcff], label: '漩涡！',
  },
  'toji-tyrant': {
    characterId: 'toji', line: '「术师什么的，杀起来最顺手了。」',
    colors: [0x8fb8d8, 0x232c44, 0xeaf3fb], label: '天与暴君！',
  },
  'nanami-overtime-ult': {
    characterId: 'nanami', line: '「接下来是加班时间——我讨厌加班。」',
    colors: [0x2fd4c4, 0x0a3a36, 0xeafffb], label: '7:3 一刀两断！',
  },
  'maki-soul-annihilation': {
    characterId: 'maki', line: '「灵魂，也一起斩断。」',
    colors: [0x3fae6a, 0x0e2a1c, 0xeafff2], label: '斩魂绝灭！',
  },
  'megumi-mahoraga': {
    characterId: 'megumi', line: '「布瑠部・由良由良——魔虚罗。」',
    colors: [0x5a7aff, 0x0e1428, 0xdfe8ff], label: '魔虚罗！',
  },
  'nobara-ult-resonance': {
    characterId: 'nobara', line: '「刍灵咒法・共鸣——全部钉进去！」',
    colors: [0xff8a4a, 0x4a1a08, 0xfff2e8], label: '刍灵共鸣！',
  },
  'yuki-black-hole': {
    characterId: 'yuki', line: '「星之怒——变成黑洞吧。」',
    colors: [0xffd94d, 0x0a0818, 0xffffff], label: '黑洞！',
  },
  'higuruma-executioner': {
    characterId: 'higuruma', line: '「有罪——处刑。」',
    colors: [0xe8c85e, 0x2a2118, 0xffffff], label: '处刑！',
  },
};

const ULT_SKILL_IDS = new Set(Object.keys(ULTIMATES));

function bolt(g, x0, y0, x1, y1, width, color, alpha, t, seed) {
  g.lineStyle(width, color, alpha);
  g.beginPath();
  const segs = 6;
  for (let i = 0; i <= segs; i += 1) {
    const k = i / segs;
    const px = x0 + (x1 - x0) * k
      + Math.sin(t * 43 + seed + i * 2.7) * 13 * Math.sin(k * Math.PI);
    const py = y0 + (y1 - y0) * k
      + Math.cos(t * 37 + seed + i * 2.1) * 9 * Math.sin(k * Math.PI);
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  }
  g.strokePath();
}

function groundCracks(g, cx, groundY, radius, color, alpha, t, seed = 0) {
  for (let i = -3; i <= 3; i += 1) {
    if (!i) continue;
    const dir = Math.sign(i);
    const len = radius * (0.45 + Math.abs(i) * 0.2);
    g.lineStyle(3.4 - Math.abs(i) * 0.5, color,
      alpha * (0.9 - Math.abs(i) * 0.14));
    g.beginPath();
    g.moveTo(cx + dir * 12, groundY + 4);
    g.lineTo(cx + dir * len * 0.45, groundY + 7 + Math.abs(i) * 2);
    g.lineTo(cx + dir * len * 0.72 + Math.sin(seed + i * 3.1) * 14,
      groundY + 5);
    g.lineTo(cx + dir * len, groundY + 10 + Math.abs(i));
    g.strokePath();
  }
  g.lineStyle(2, 0xffffff, alpha * 0.55);
  g.strokeEllipse(cx, groundY + 5, radius * 1.5, 16 + radius * 0.05);
  void t;
}

/**
 * Cast overlay for every H, driven by authoritative stateTick.
 * Runs on top of each character's existing cast FX in SkillEffects
 * (Kashimo/Jogo/Mahito/Kenjaku/Yuta already had cast models; this
 * adds the missing Gojo/Sukuna/Yuji close-ups and the signature
 * sky/ground elements for the rest). Whiff = full motion regardless.
 */
export function drawUltimateCast(g, fighters, timeMs, groundY) {
  const t = timeMs / 1000;
  for (const fighter of fighters || []) {
    if (fighter.state !== 'skill' || !ULT_SKILL_IDS.has(fighter.skillId)) {
      continue;
    }
    const f = fighter.facing;
    const tick = fighter.stateTick;
    const x = fighter.x;
    const y = fighter.y;
    switch (fighter.skillId) {
      case 'gojo-hollow-purple': {
        // 双球融合特写: blue + red spiral into the purple core in
        // front of his raised hand, space tearing around it.
        const p = Math.min(1, tick / 32);
        const cx = x + f * 58;
        const cy = y - 118;
        const orbit = (1 - p) * 74 + 16;
        for (const [color, phase] of [[0x2288ff, 0], [0xff2244, Math.PI]]) {
          const ang = t * (3 + p * 9) + phase;
          const ox = cx + Math.cos(ang) * orbit;
          const oy = cy + Math.sin(ang) * orbit * 0.72;
          g.fillStyle(color, 0.3);
          g.fillCircle(ox, oy, 26 - p * 8);
          g.fillStyle(color, 0.95);
          g.fillCircle(ox, oy, 15 - p * 4);
          g.fillStyle(0xffffff, 0.95);
          g.fillCircle(ox - 4, oy - 4, 5);
          bolt(g, ox, oy, cx, cy, 2.4, color, 0.65, t, phase);
        }
        const coreR = 10 + p * 34;
        g.fillStyle(0x9b30ff, 0.24 + p * 0.2);
        g.fillCircle(cx, cy, coreR * 1.9);
        g.fillStyle(0x2a0a4a, 0.97);
        g.fillCircle(cx, cy, coreR);
        g.fillStyle(0xc77dff, 0.95);
        g.fillCircle(cx - coreR * 0.2, cy - coreR * 0.2, coreR * 0.45);
        // Space-tear streaks radiating off the core.
        for (let i = 0; i < 7; i += 1) {
          const ang = (i / 7) * Math.PI * 2 + t * 1.6;
          const r0 = coreR + 8;
          const r1 = coreR + 34 + p * 60 + Math.sin(t * 17 + i * 2.4) * 10;
          g.lineStyle(2.6, i % 2 ? 0xc77dff : 0xffffff, 0.75);
          g.lineBetween(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0 * 0.8,
            cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1 * 0.8);
        }
        if (tick >= 30) { // release: purple pillar through the core
          g.fillStyle(0x9b30ff, 0.2);
          g.fillRect(cx - 26, 0, 52, groundY);
          g.fillStyle(0xe6ccff, 0.35);
          g.fillRect(cx - 9, 0, 18, groundY);
        }
        break;
      }
      case 'sukuna-fire-arrow': {
        // 拉弓蓄力: flame bow + giant arrow condensing along the aim.
        const p = Math.min(1, tick / 30);
        const hx = x + f * 64;
        const hy = y - 104;
        // Bow limbs (flame arc) + string pulled to his cheek.
        for (const [w, color, a] of [[9, 0xc93a08, 0.55], [5, 0xff7a1f, 0.9], [2.4, 0xffe45e, 0.95]]) {
          g.lineStyle(w, color, a);
          g.beginPath();
          g.arc(hx, hy, 74, f > 0 ? -1.25 : Math.PI - 1.25,
            f > 0 ? 1.25 : Math.PI + 1.25, f < 0);
          g.strokePath();
        }
        const pullX = x + f * (64 - p * 52);
        g.lineStyle(2.2, 0xfff3b0, 0.9);
        g.lineBetween(hx + f * 22, hy - 68, pullX, hy);
        g.lineBetween(hx + f * 22, hy + 68, pullX, hy);
        // Giant arrow: shaft, broadhead, flame fletching.
        const tipX = hx + f * (30 + p * 96);
        g.lineStyle(7 + p * 5, 0xff5a1e, 0.9);
        g.lineBetween(pullX, hy, tipX, hy);
        g.lineStyle(3, 0xffe45e, 0.98);
        g.lineBetween(pullX, hy, tipX, hy);
        g.fillStyle(0xfff3b0, 0.98);
        g.fillTriangle(tipX, hy, tipX - f * (26 + p * 18), hy - 13 - p * 7,
          tipX - f * (26 + p * 18), hy + 13 + p * 7);
        for (let i = 0; i < 5; i += 1) {
          const phase = (t * 1.6 + i * 0.21) % 1;
          g.fillStyle(i % 2 ? 0xffb03c : 0xff7a1f, 0.85 * (1 - phase));
          g.fillCircle(pullX + f * phase * 90 + Math.sin(i * 3.7) * 8,
            hy + Math.cos(i * 2.9) * 16 - phase * 30, 4.6 - phase * 2.4);
        }
        g.fillStyle(0xff5a1e, 0.16 + p * 0.14);
        g.fillCircle(hx, hy, 54 + p * 40);
        break;
      }
      case 'yuji-black-flash-rush': {
        // 蓄势: black-red lightning crawling up both fists; 连打:
        // afterimage clone fists barrage the space in front (full
        // motion even on whiff), cracks spreading under him.
        if (tick < 28) {
          const p = tick / 28;
          for (const side of [-1, 1]) {
            const fx2 = x + f * (30 + side * 16) - f * p * 22;
            const fy2 = y - 96 + side * 14 + p * 10;
            g.fillStyle(0xff2244, 0.1 + p * 0.14);
            g.fillCircle(fx2, fy2, 16 + p * 20);
            for (let i = 0; i < 4; i += 1) {
              bolt(g, fx2, fy2,
                fx2 + Math.sin(i * 2.6 + t * 9) * (30 + p * 40),
                fy2 + Math.cos(i * 3.1 + t * 7) * (26 + p * 34),
                2.6, i % 2 ? 0xff2244 : 0xffffff, 0.85, t, i * 1.7 + side);
            }
          }
          groundCracks(g, x + f * 30, groundY, 60 + p * 130,
            0xff2244, 0.35 + p * 0.5, t, 1);
        } else {
          const k = Math.min(1, (tick - 28) / 26);
          const clones = 6;
          for (let i = 0; i < clones; i += 1) {
            const phase = ((tick - 28) / 5 + i / clones) % 1;
            const side = i % 2 ? 1 : -1;
            const cx2 = x + f * (66 + phase * 150 + Math.sin(i * 2.3) * 26);
            const cy2 = y - 96 + side * (18 + Math.sin(i * 3.7) * 30)
              + Math.sin(t * 30 + i * 2) * 8;
            const a = Math.sin(phase * Math.PI) * 0.9;
            // Clone fist: dark mass + red knuckle flash + white core.
            g.fillStyle(0x1a050c, a * 0.85);
            g.fillEllipse(cx2, cy2, 52, 40);
            g.fillStyle(0xff2244, a);
            g.fillEllipse(cx2 + f * 12, cy2, 34, 26);
            g.fillStyle(0xffffff, a * 0.95);
            g.fillCircle(cx2 + f * 22, cy2 - 3, 7);
            bolt(g, cx2 - f * 46, cy2 + side * 18, cx2 + f * 18, cy2,
              3, 0xff2244, a * 0.9, t, i * 2.2);
          }
          groundCracks(g, x + f * 110, groundY, 130 + k * 190,
            0xff2244, 0.85, t, 2);
          if (tick >= 50) { // 终结蓄力: one giant fist gathers
            const fp = Math.min(1, (tick - 50) / 7);
            const gx = x + f * 96;
            const gy = y - 100;
            g.fillStyle(0xff2244, 0.14 + fp * 0.18);
            g.fillCircle(gx, gy, 30 + fp * 44);
            g.fillStyle(0x1a050c, 0.88);
            g.fillEllipse(gx, gy, 46 + fp * 38, 36 + fp * 28);
            g.fillStyle(0xffffff, 0.95);
            g.fillCircle(gx + f * (26 + fp * 30), gy - 5, 9 + fp * 9);
          }
        }
        break;
      }
      case 'yuta-pure-love': {
        // 里香咆哮: roar rings rolling out from behind him while the
        // orb gathers; release = vertical beam pillar at the muzzle.
        if (tick < 150) {
          const p = tick / 150;
          const rx = x - f * 34;
          const ry = y - 128;
          for (let i = 0; i < 3; i += 1) {
            const phase = (t * (0.55 + p * 0.7) + i / 3) % 1;
            g.lineStyle(4.4 - phase * 2.4, 0x9b4dff,
              (1 - phase) * (0.35 + p * 0.5));
            g.strokeEllipse(rx + f * phase * 60, ry,
              50 + phase * (190 + p * 170), 74 + phase * (150 + p * 130));
          }
          if (tick > 132) { // final gather: sky darkens around them
            g.fillStyle(0x2a0a4a, (tick - 132) / 18 * 0.22);
            g.fillRect(0, 0, 1920, groundY);
          }
        } else {
          const cx = x + f * 70;
          g.fillStyle(0x9b4dff, 0.22);
          g.fillRect(cx - 30, 0, 60, groundY);
          g.fillStyle(0xe6ccff, 0.4);
          g.fillRect(cx - 10, 0, 20, groundY);
          for (let i = 0; i < 3; i += 1) {
            const phase = (t * 1.4 + i / 3) % 1;
            g.lineStyle(4, 0x9b4dff, (1 - phase) * 0.8);
            g.strokeEllipse(x - f * 34 + f * phase * 90, y - 128,
              70 + phase * 300, 100 + phase * 230);
          }
        }
        break;
      }
      case 'kashimo-lightning-strike': {
        // 天雷汇聚: storm cloud + side bolts + ground electric grid
        // charging under the target lane (existing cast adds the
        // converging arcs at the staff tip).
        const p = Math.min(1, tick / 28);
        const cx = x + f * 120;
        g.fillStyle(0x141a2e, 0.32 + p * 0.3);
        g.fillEllipse(cx, 44, 560 + p * 260, 92);
        g.fillStyle(0x23273a, 0.4 + p * 0.3);
        g.fillEllipse(cx - f * 130, 62, 380, 70);
        g.fillEllipse(cx + f * 150, 58, 340, 66);
        for (let i = -2; i <= 2; i += 1) {
          if (!i) continue;
          const bx = cx + i * (86 + p * 30);
          const flicker = Math.sin(t * 31 + i * 4.7) > 0.25 ? 1 : 0.25;
          bolt(g, bx, 66, bx + Math.sin(i * 3.3) * 26, groundY - 6,
            3.2, i % 2 ? 0x9fe8ff : 0xffe14d,
            (0.3 + p * 0.55) * flicker, t, i * 2.9);
        }
        // Ground grid: crackling lines racing outward.
        for (let i = -3; i <= 3; i += 1) {
          bolt(g, x + f * 40, groundY + 4,
            x + f * (40 + 300 * p) + i * 44, groundY + 6 + Math.abs(i) * 2,
            2.4, i % 2 ? 0x9fe8ff : 0xffe14d, 0.35 + p * 0.5, t, i * 1.9);
        }
        break;
      }
      case 'mahito-instant-spirit': {
        // 变形膨胀: membrane body swelling past his silhouette,
        // extra arms budding, stitch seams burning (existing cast
        // adds the dome + spiralling soul bubbles).
        const p = Math.min(1, tick / 29);
        const swell = Math.sin(Math.min(1, p) * Math.PI * 0.5);
        g.fillStyle(0x31556b, 0.07 + swell * 0.08);
        g.fillEllipse(x, y - 92, 88 + swell * 72, 168 + swell * 66);
        g.fillStyle(0x8fd8d2, 0.08 + swell * 0.09);
        g.fillEllipse(x + f * 8, y - 104, 64 + swell * 54, 134 + swell * 58);
        for (const side of [-1, 1]) {
          for (let arm = 0; arm < 2; arm += 1) {
            const ax = x + side * (34 + swell * 44);
            const ay = y - 118 + arm * 44;
            const hx2 = ax + side * (30 + swell * 66);
            const hy2 = ay - 26 + arm * 52 + Math.sin(t * 8 + arm * 2 + side) * 9;
            g.lineStyle(13 + swell * 7, 0xf2e0cc, 0.9);
            g.beginPath();
            g.moveTo(ax, ay);
            g.lineTo((ax + hx2) / 2, (ay + hy2) / 2 + 22);
            g.lineTo(hx2, hy2);
            g.strokePath();
            for (let fg = -1; fg <= 1; fg += 1) {
              g.lineStyle(4, 0xf2e0cc, 0.9);
              g.lineBetween(hx2, hy2, hx2 + side * 20, hy2 + fg * 13);
            }
          }
        }
        for (let i = 0; i < 4; i += 1) {
          const wy = y - 150 + i * 38;
          g.lineStyle(3, 0xeafffb, 0.35 + swell * 0.55);
          g.lineBetween(x - 30 - swell * 26, wy, x + 30 + swell * 26, wy + 6);
          for (let k2 = -2; k2 <= 2; k2 += 1) {
            g.lineStyle(2, 0x6a5548, 0.9);
            g.lineBetween(x + k2 * 16, wy - 4, x + k2 * 16, wy + 9);
          }
        }
        break;
      }
      case 'jogo-maximum-meteor': {
        // 天外陨石: burning silhouette descending through the sky
        // with a smoke trail + target ring (existing cast ring at
        // his claws; the projectile model takes over on launch).
        const p = Math.min(1, tick / 32);
        const mx = x + f * (330 - p * 210);
        const my = -30 + p * (groundY - 190);
        for (let i = 1; i <= 5; i += 1) {
          g.fillStyle(0x4a4250, 0.3 - i * 0.045);
          g.fillCircle(mx + f * i * 40, my - i * 34, 22 + i * 8);
          g.fillStyle(i % 2 ? 0xffb03c : 0xff7a1f, 0.7 - i * 0.1);
          g.fillCircle(mx + f * i * 34, my - i * 28, 9 - i);
        }
        g.fillStyle(0xff6a1f, 0.25);
        g.fillCircle(mx, my, 62);
        g.fillStyle(0x3a2418, 0.97);
        g.fillCircle(mx, my, 44);
        g.fillStyle(0xff8a2a, 0.95);
        g.fillEllipse(mx - f * 12, my + 8, 52, 38);
        g.fillStyle(0xffe45e, 0.97);
        g.fillEllipse(mx - f * 18, my + 12, 30, 21);
        const tx = x + f * 300;
        g.lineStyle(3.4, 0xff7a1f, 0.5 + p * 0.45);
        g.strokeEllipse(tx, groundY + 5, 150 + p * 190, 22 + p * 20);
        g.lineStyle(2.2, 0xffd23c, 0.7);
        g.strokeEllipse(tx, groundY + 5, 90 + p * 120, 14 + p * 13);
        break;
      }
      case 'toji-tyrant': {
        // 天与暴君: three weapon arcs cycle around him — 游云 whirl
        // ring, 释魂刀 crescent, 天逆鉾 stab streak + chain links —
        // full motion even on whiff.
        const p = Math.min(1, tick / 16);
        const phase = Math.floor(tick / 9) % 3;
        const cx = x + f * 40;
        const cy = y - 96;
        if (phase === 0) {
          for (const [radius, width, color, a] of [
            [128, 13, 0x8a3324, 0.45], [119, 7, 0xc65a3a, 0.8],
            [112, 3, 0xffd9b0, 0.95],
          ]) {
            g.lineStyle(width, color, a);
            g.beginPath();
            const a0 = -2.4 + (tick % 9) * 0.42;
            if (f > 0) g.arc(cx, cy, radius, a0, a0 + 1.7, false);
            else g.arc(cx, cy, radius, Math.PI - a0, Math.PI - a0 - 1.7, true);
            g.strokePath();
          }
        } else if (phase === 1) {
          for (const [radius, width, color, a] of [
            [142, 14, 0x3f6d94, 0.42], [133, 8, 0x9fd4ff, 0.78],
            [126, 3.2, 0xffffff, 0.97],
          ]) {
            g.lineStyle(width, color, a);
            g.beginPath();
            const a0 = -0.9 + (tick % 9) * 0.2;
            if (f > 0) g.arc(cx, cy, radius, a0, a0 + 1.25, false);
            else g.arc(cx, cy, radius, Math.PI - a0, Math.PI - a0 - 1.25, true);
            g.strokePath();
          }
          for (let i = 0; i < 5; i += 1) {
            const sx = cx + f * (70 + i * 26);
            g.lineStyle(2.4, 0x9fd4ff, 0.9);
            g.lineBetween(sx, cy - 34 + i * 15, sx + f * 12, cy - 20 + i * 15);
            g.lineBetween(sx + f * 12, cy - 20 + i * 15, sx + f * 4, cy - 8 + i * 15);
          }
        } else {
          for (const [off, width, color, a] of [
            [-14, 9, 0x5a8ab0, 0.5], [0, 5.4, 0xd7dde6, 0.95],
            [14, 3, 0xffffff, 0.97],
          ]) {
            g.lineStyle(width, color, a);
            g.lineBetween(x + f * 30, cy + off,
              x + f * (150 + p * 130), cy + off * 0.3);
          }
          for (let i = 0; i < 8; i += 1) {
            g.lineStyle(3.4, 0x8a94a6, 0.9);
            g.strokeEllipse(x + f * (56 + i * 30),
              cy + 34 + Math.sin(t * 18 - i) * 9, 18, 11);
          }
        }
        g.lineStyle(3.4, 0x8fb8d8, 0.55 + p * 0.4);
        g.strokeEllipse(x, groundY + 5, 170 + p * 160, 26 + p * 16);
        break;
      }
      case 'nanami-overtime-ult': {
        // 7:3分割线 across the whole screen + clock ticks.
        const p = Math.min(1, tick / 16);
        const splitX = x + f * (70 + p * 160);
        g.lineStyle(5, 0x2fd4c4, 0.9);
        g.lineBetween(splitX, 30, splitX - f * 130, groundY + 30);
        g.lineStyle(2.4, 0xeafffb, 0.95);
        g.lineBetween(splitX + f * 8, 30, splitX - f * 122, groundY + 30);
        for (let i = 0; i < 10; i += 1) {
          const a = (i / 10) * Math.PI * 2 + t * 2;
          g.lineStyle(3, i === 7 ? 0xffe14d : 0x2fd4c4, 0.85);
          g.lineBetween(x + Math.cos(a) * 74, y - 104 + Math.sin(a) * 74,
            x + Math.cos(a) * 92, y - 104 + Math.sin(a) * 92);
        }
        break;
      }
      case 'maki-soul-annihilation': {
        // Multi-direction afterimage slashes.
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2 + tick * 0.11;
          const cx = x + Math.cos(a) * 120;
          const cy = y - 96 + Math.sin(a) * 78;
          g.lineStyle(6, 0x3fae6a, 0.55);
          g.lineBetween(cx - Math.cos(a) * 70, cy - Math.sin(a) * 70,
            cx + Math.cos(a) * 70, cy + Math.sin(a) * 70);
          g.lineStyle(2.4, 0xeafff2, 0.95);
          g.lineBetween(cx - Math.cos(a) * 78, cy - Math.sin(a) * 78,
            cx + Math.cos(a) * 78, cy + Math.sin(a) * 78);
        }
        break;
      }
      case 'megumi-mahoraga': {
        // Summoning ritual: shadow pool + rising wheel silhouette.
        const p = Math.min(1, tick / 42);
        g.fillStyle(0x0e1428, 0.85);
        g.fillEllipse(x + f * 150, groundY + 6, 260 + p * 220, 44);
        g.lineStyle(4, 0x5a7aff, 0.8);
        g.strokeEllipse(x + f * 150, groundY + 6, 300 + p * 240, 50);
        const wy = groundY - 60 - p * 190;
        g.lineStyle(7, 0xd8cdb4, 0.95);
        g.strokeCircle(x + f * 150, wy, 54);
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * Math.PI * 2 + t * 1.4;
          g.fillStyle(0xd8cdb4, 0.95);
          g.fillCircle(x + f * 150 + Math.cos(a) * 54, wy + Math.sin(a) * 54, 8);
        }
        break;
      }
      case 'nobara-ult-resonance': {
        // Nail ring converging + straw-doll cross.
        for (let i = 0; i < 12; i += 1) {
          const a = (i / 12) * Math.PI * 2 - tick * 0.09;
          const r = 150 - Math.min(70, tick * 2.2);
          const nx = x + Math.cos(a) * r;
          const ny = y - 100 + Math.sin(a) * r * 0.72;
          g.lineStyle(3.6, 0xc8ccd4, 0.95);
          g.lineBetween(nx, ny, x + Math.cos(a) * (r - 30),
            y - 100 + Math.sin(a) * (r - 30) * 0.72);
          g.fillStyle(0xff8a4a, 0.95); g.fillCircle(nx, ny, 4.4);
        }
        break;
      }
      case 'higuruma-executioner': {
        // Executioner's Sword materialises: gold blade + scales tilt
        // + charge papers converging on the defendant.
        const p = Math.min(1, tick / 16);
        const bx = x + f * 70; const by = y - 150;
        g.fillStyle(0xe8c85e, 0.25 * p); g.fillCircle(bx, by, 66);
        g.lineStyle(7, 0xeaf6ff, 0.98);
        g.lineBetween(bx - f * 30 * p, by + 52 * p, bx + f * 74 * p, by - 66 * p);
        g.lineStyle(3, 0xe8c85e, 0.95);
        g.lineBetween(bx - f * 30 * p, by + 52 * p, bx + f * 74 * p, by - 66 * p);
        g.lineStyle(6, 0xc9a24d, 0.98);
        g.lineBetween(bx - f * 44 * p, by + 38 * p, bx - f * 16 * p, by + 66 * p);
        for (let i = 0; i < 7; i += 1) {
          const phase = (t * 1.3 + i / 7) % 1;
          const px = x + Math.sin(i * 2.9) * (130 - phase * 70);
          const py = y - 60 - phase * 150;
          g.fillStyle(0xf2ead8, 0.9 * (1 - phase));
          g.fillRect(px - 8, py - 11, 16, 22);
        }
        g.lineStyle(3.4, 0xe8c85e, 0.8);
        g.strokeEllipse(x, groundY + 5, 200 + p * 130, 30 + p * 14);
        break;
      }
      case 'yuki-black-hole': {
        // Accretion disk spiralling into the core.
        const p = Math.min(1, tick / 30);
        const cx = x + f * 180; const cy = y - 110;
        for (let i = 0; i < 16; i += 1) {
          const phase = (t * 0.9 + i / 16) % 1;
          const ang = i * 2.4 + phase * 6.2;
          const dist = (1 - phase) * 320 + 30;
          g.fillStyle(i % 3 ? 0xffd94d : 0xffffff,
            Math.sin(phase * Math.PI) * 0.95);
          g.fillCircle(cx + Math.cos(ang) * dist,
            cy + Math.sin(ang) * dist * 0.66, 3 + phase * 4);
        }
        g.fillStyle(0x05040c, 0.97); g.fillCircle(cx, cy, 34 + p * 30);
        g.lineStyle(5, 0xffd94d, 0.9);
        g.strokeEllipse(cx, cy, 220 + p * 160, 62 + p * 36);
        break;
      }
      case 'kenjaku-gravity-collapse': {
        // 黑洞吸入: debris + light bending into the core between his
        // palms (existing cast spirals the spirit faces in).
        const p = Math.min(1, tick / 30);
        const cx = x + f * 62;
        const cy = y - 128;
        for (let i = 0; i < 12; i += 1) {
          const phase = (t * (0.7 + p * 0.9) + i / 12) % 1;
          const ang = i * 2.4 + phase * 5.4 + t * 2;
          const dist = (1 - phase) * 270 + 26;
          const dx2 = cx + Math.cos(ang) * dist;
          const dy2 = cy + Math.sin(ang) * dist * 0.72;
          g.fillStyle(i % 3 ? 0x9b5ee8 : 0xe9dcff,
            Math.sin(phase * Math.PI) * 0.9);
          g.fillCircle(dx2, dy2, 2.6 + phase * 3.4);
          g.lineStyle(2, 0x7a3fd8, Math.sin(phase * Math.PI) * 0.55);
          g.lineBetween(dx2, dy2,
            cx + Math.cos(ang + 0.5) * dist * 0.82,
            cy + Math.sin(ang + 0.5) * dist * 0.6);
        }
        g.lineStyle(3, 0xe9dcff, 0.35 + p * 0.4);
        g.strokeEllipse(cx, cy, 190 + p * 150, 64 + p * 40);
        g.lineStyle(2, 0x9b5ee8, 0.5);
        g.strokeEllipse(cx, cy, 260 + p * 190, 88 + p * 52);
        break;
      }
      default:
        break;
    }
  }
}

/**
 * One staged impact beat (stage 1 = the hit event itself, stages
 * 2-5 = server 'ultimate-stage' events). Escalating burst/ring/
 * shake per stage; the finale adds the character's signature
 * shockwave shape + label. `scene` is the BattleScene (impactFx,
 * manga, camera, spawnDamageNumber, addGroundCrack).
 */
export function ultimateStageFx(scene, event, stage) {
  const cfg = ULTIMATES[event.skillId];
  if (!cfg) return;
  const [main, deep, white] = cfg.colors;
  const x = event.x;
  const y = event.y;
  const groundY = event.groundY ?? 640;
  const k = stage; // 1..5
  scene.impactFx.burst(x, y, {
    count: 26 + k * 16, color: [main, deep, white],
    speed: 8 + k * 1.6, size: 4.6 + k * 0.7, streak: true,
  });
  scene.impactFx.ring(x, y, {
    color: main, maxRadius: 120 + k * 52, width: 5 + k, speed: 10 + k,
  });
  if (scene.camera) scene.camera.addImpact(0.34 + k * 0.17);
  if (scene.manga && k >= 2) {
    scene.manga.speedLines(x, y, { intensity: 0.9 + k * 0.36, color: main });
  }
  // Yuji: every stage is another 黑闪 fist + 字 + spreading cracks.
  if (event.skillId === 'yuji-black-flash-rush') {
    scene.spawnDamageNumber(x + (k % 2 ? -34 : 34), y - 96 - k * 12,
      '黑闪！', true);
    if (scene.addGroundCrack) {
      scene.addGroundCrack(x, groundY, 90 + k * 70, main);
    }
    scene.impactFx.dust(x, groundY, { count: 10 + k * 5, spread: 240 + k * 60 });
  }
  if (!event.final && stage < 5) return;
  // ---- Finale: signature shockwave per character ----
  scene.spawnDamageNumber(x, y - 158, cfg.label, true);
  if (scene.manga) {
    scene.manga.panelSplit(main);
    scene.manga.impactFrame(x, y, { intensity: 2.1 });
    scene.manga.speedLines(x, y, { intensity: 2.5, color: main });
  }
  if (scene.camera) scene.camera.addImpact(1.25);
  scene.impactFx.ring(x, groundY + 5, {
    color: main, maxRadius: 430, width: 10, speed: 14,
  });
  scene.impactFx.dust(x, groundY, { count: 36, spread: 520 });
  if (scene.addGroundCrack) scene.addGroundCrack(x, groundY, 330, main);
  switch (cfg.characterId) {
    case 'gojo':
    case 'yuta': // 紫光柱冲天
      scene.impactFx.ring(x, y - 160, { color: white, maxRadius: 300, width: 8, speed: 12 });
      scene.spawnSparks(x, y - 220, main, 30);
      scene.spawnSparks(x, y - 60, white, 18);
      break;
    case 'sukuna':
    case 'jogo': // 爆炸蘑菇云
      scene.impactFx.burst(x, y - 120, {
        count: 70, color: [main, white, 0x4a4250], speed: 7, size: 8,
      });
      scene.impactFx.ring(x, y - 190, { color: main, maxRadius: 260, width: 9, speed: 9 });
      scene.spawnDust(x, groundY, 22);
      break;
    case 'kashimo': // 多道落雷 + 地面电网
      for (let i = -2; i <= 2; i += 1) {
        scene.spawnSparks(x + i * 72, y - 190, i % 2 ? 0x9fe8ff : 0xffe14d, 14);
        scene.impactFx.ring(x + i * 72, groundY + 5, {
          color: 0xffe14d, maxRadius: 110, width: 5, speed: 12,
        });
      }
      break;
    case 'mahito': // 灵魂爆裂: bubbles + stitch crosses
      scene.impactFx.burst(x, y - 40, {
        count: 60, color: [main, white, deep], speed: 6.5, size: 6.4,
      });
      scene.spawnDamageNumber(x - 60, y - 110, '✕', true);
      scene.spawnDamageNumber(x + 60, y - 110, '✕', true);
      break;
    case 'toji': { // 锁链十字 + 疤痕斩痕
      scene.impactFx.ring(x, y, { color: white, maxRadius: 340, width: 9, speed: 14 });
      scene.spawnSparks(x, y - 60, main, 30);
      scene.spawnDamageNumber(x - 70, y - 120, '✕', true);
      scene.spawnDamageNumber(x + 70, y - 120, '✕', true);
      if (scene.addGroundCrack) scene.addGroundCrack(x, groundY, 300, main);
      break;
    }
    case 'nanami': // 7:3全屏分割
      scene.spawnDamageNumber(x, y - 210, '7 : 3', true);
      scene.impactFx.ring(x, y, { color: white, maxRadius: 360, width: 9, speed: 15 });
      scene.spawnSparks(x, y - 80, main, 34);
      break;
    case 'maki': // 多方向残影斩终幕
      for (let i = 0; i < 6; i += 1) {
        scene.spawnSparks(x + Math.cos(i) * 130, y - 90 + Math.sin(i * 2.1) * 80, main, 10);
      }
      scene.spawnDamageNumber(x, y - 205, '灵魂创伤！', true);
      break;
    case 'megumi': // 魔虚罗降临
      scene.impactFx.ring(x, groundY + 5, { color: main, maxRadius: 460, width: 11, speed: 13 });
      scene.spawnDust(x, groundY, 30);
      break;
    case 'nobara': // 共鸣连爆
      for (let i = 0; i < 5; i += 1) {
        scene.impactFx.ring(x + (i - 2) * 56, y - 100, {
          color: i % 2 ? white : main, maxRadius: 130, width: 6, speed: 12 });
      }
      break;
    case 'higuruma': // 处刑: gold scales flash + verdict stamp
      scene.spawnDamageNumber(x, y - 210, '有 罪', true);
      scene.impactFx.ring(x, y, { color: white, maxRadius: 380, width: 10, speed: 15 });
      scene.spawnSparks(x, y - 90, main, 38);
      if (scene.addGroundCrack) scene.addGroundCrack(x, groundY, 320, main);
      break;
    case 'yuki': // 黑洞崩塌
      scene.impactFx.ring(x, y, { color: deep, maxRadius: 240, width: 16, speed: 7 });
      scene.impactFx.ring(x, y, { color: white, maxRadius: 460, width: 9, speed: 16 });
      scene.spawnSparks(x, y, main, 44);
      break;
    case 'kenjaku': // 黑洞坍缩后爆开
      scene.impactFx.ring(x, y, { color: deep, maxRadius: 190, width: 14, speed: 7 });
      scene.impactFx.ring(x, y, { color: white, maxRadius: 360, width: 7, speed: 15 });
      scene.spawnSparks(x, y, main, 36);
      break;
    default: // yuji final fist already handled above + bigger ring
      scene.impactFx.ring(x, y, { color: white, maxRadius: 380, width: 11, speed: 15 });
      break;
  }
}
