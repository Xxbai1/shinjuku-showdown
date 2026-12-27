import { ARENA } from '/shared/combat.mjs';
import { yujiBloodHand } from './SkillAnimation.js';
import { amberForm } from './AmberForm.js';

/**
 * SkillEffects — rendering for projectiles, domains and buffs.
 * Everything drawn here comes from authoritative snapshots, so both
 * players see identical effects at identical positions.
 */
export class SkillEffects {
  drawProjectiles(g, projectiles, timeMs) {
    const t = timeMs / 1000;
    for (const proj of projectiles || []) {
      const dir = proj.vx >= 0 ? 1 : -1;
      switch (proj.effect) {
        case 'cross-slash': {
          // 解十字围杀: each slash flies in from top/bottom/left/right
          // toward the locked point. Delayed slashes telegraph with a
          // faint aim line + edge diamond so the defender can react.
          const angle = Math.atan2(proj.vy || 0, proj.vx || dir);
          const ux = Math.cos(angle); const uy = Math.sin(angle);
          const px = -uy; const py = ux;
          if (proj.delayTicks > 0) {
            const pulse = 0.35 + 0.3 * Math.sin(t * 18);
            if (proj.targetX !== null && proj.targetX !== undefined) {
              g.lineStyle(2, 0xff3355, pulse * 0.55);
              g.lineBetween(proj.x, proj.y, proj.targetX, proj.targetY);
              // Locked-point crosshair.
              g.lineStyle(2.4, 0xff3355, pulse);
              g.lineBetween(proj.targetX - 26, proj.targetY, proj.targetX + 26, proj.targetY);
              g.lineBetween(proj.targetX, proj.targetY - 26, proj.targetX, proj.targetY + 26);
            }
            // Spawn-edge diamond marker pointing inward.
            g.lineStyle(3, 0xff2244, 0.55 + pulse * 0.5);
            g.beginPath();
            g.moveTo(proj.x + ux * 30, proj.y + uy * 30);
            g.lineTo(proj.x + px * 15, proj.y + py * 15);
            g.lineTo(proj.x - ux * 18, proj.y - uy * 18);
            g.lineTo(proj.x - px * 15, proj.y - py * 15);
            g.closePath();
            g.strokePath();
            break;
          }
          // Space-tear trail: jagged dark rift with red edges.
          for (let i = 1; i <= 5; i += 1) {
            const tx = proj.x - ux * i * 30 + px * Math.sin(t * 26 + i * 2.4) * 7;
            const ty = proj.y - uy * i * 30 + py * Math.sin(t * 26 + i * 2.4) * 7;
            const w = 40 - i * 5;
            g.lineStyle(8 - i, 0x12020a, 0.8 - i * 0.13);
            g.lineBetween(tx - px * w, ty - py * w, tx + px * w, ty + py * w);
            g.lineStyle(2.4, 0xff3355, 0.85 - i * 0.14);
            g.lineBetween(tx - px * w, ty - py * w, tx + px * w * 0.35, ty + py * w * 0.35);
          }
          // Direction afterimages: shrinking ghost arcs behind.
          for (let i = 3; i >= 1; i -= 1) {
            const gx = proj.x - ux * i * 34;
            const gy = proj.y - uy * i * 34;
            g.lineStyle(6, 0xff2244, 0.34 - i * 0.09);
            g.beginPath();
            g.arc(gx, gy, 48 - i * 5, angle - 1.2, angle + 1.2, false);
            g.strokePath();
          }
          // Main blade arc: black outer, red body, white cutting edge,
          // opening toward the travel direction.
          g.lineStyle(13, 0x1a050c, 0.95);
          g.beginPath(); g.arc(proj.x, proj.y, 50, angle - 1.28, angle + 1.28, false); g.strokePath();
          g.lineStyle(8, 0xff2244, 0.97);
          g.beginPath(); g.arc(proj.x, proj.y, 46, angle - 1.24, angle + 1.24, false); g.strokePath();
          g.lineStyle(3.2, 0xffffff, 0.98);
          g.beginPath(); g.arc(proj.x, proj.y, 42, angle - 1.18, angle + 1.18, false); g.strokePath();
          // Blade tips flare past the arc ends.
          for (const s of [-1, 1]) {
            const ta = angle + s * 1.28;
            const tipX = proj.x + Math.cos(ta) * 50;
            const tipY = proj.y + Math.sin(ta) * 50;
            g.lineStyle(3.4, 0xff5577, 0.9);
            g.lineBetween(tipX, tipY,
              tipX + Math.cos(ta + s * 0.5) * 26, tipY + Math.sin(ta + s * 0.5) * 26);
          }
          break;
        }
        case 'homing-slash': {
          // 捌 REDESIGN: a bundle of interlocking red-black slash arcs
          // spiralling around a core, lock-on mark, space-tear trail.
          const angle = Math.atan2(proj.vy || 0, proj.vx || dir);
          const ux = Math.cos(angle); const uy = Math.sin(angle);
          const px = -uy; const py = ux;
          // Space-tear trail: jagged dark rift with red edges.
          for (let i = 1; i <= 6; i += 1) {
            const tx = proj.x - ux * i * 26 + px * Math.sin(t * 22 + i * 2.1) * 9;
            const ty = proj.y - uy * i * 26 + py * Math.sin(t * 22 + i * 2.1) * 9;
            const w = 30 - i * 3.4;
            g.lineStyle(7 - i * 0.7, 0x12020a, 0.75 - i * 0.1);
            g.lineBetween(tx - px * w, ty - py * w, tx + px * w, ty + py * w);
            g.lineStyle(2.4, 0xff3355, 0.8 - i * 0.11);
            g.lineBetween(tx - px * w, ty - py * w, tx + px * w * 0.4, ty + py * w * 0.4);
          }
          // Five slash arcs at helical phases around the flight axis.
          for (let k = 0; k < 5; k += 1) {
            const phase = t * 16 + (k * Math.PI * 2) / 5;
            const off = Math.sin(phase) * 30;
            const along = Math.cos(phase) * 20;
            const cx = proj.x + ux * along + px * off;
            const cy = proj.y + uy * along + py * off;
            const arcR = 40 - k * 3;
            const a0 = angle + phase * 0.7;
            g.lineStyle(10, 0x1a050c, 0.92);
            g.beginPath(); g.arc(cx, cy, arcR, a0 - 1.15, a0 + 1.15, false); g.strokePath();
            g.lineStyle(5.5, 0xff2244, 0.95);
            g.beginPath(); g.arc(cx, cy, arcR - 3, a0 - 1.1, a0 + 1.1, false); g.strokePath();
            g.lineStyle(2.2, 0xffffff, 0.95);
            g.beginPath(); g.arc(cx, cy, arcR - 6, a0 - 1.0, a0 + 1.0, false); g.strokePath();
          }
          // Outer counter-rotating slash ring (five-arc cage).
          for (let k = 0; k < 5; k += 1) {
            const a0 = -t * 7 + (k * Math.PI * 2) / 5;
            g.lineStyle(4.5, 0xff3355, 0.75);
            g.beginPath();
            g.arc(proj.x, proj.y, 66, a0, a0 + 0.85, false);
            g.strokePath();
            g.fillStyle(0xffffff, 0.9);
            g.fillCircle(proj.x + Math.cos(a0 + 0.85) * 66,
              proj.y + Math.sin(a0 + 0.85) * 66, 3);
          }
          // Core + lock-on mark (rotating diamond brackets + 斬 eye).
          g.fillStyle(0x1a050c, 0.95); g.fillCircle(proj.x, proj.y, 13);
          g.fillStyle(0xff2244, 0.98); g.fillCircle(proj.x, proj.y, 8);
          g.fillStyle(0xffffff, 1); g.fillCircle(proj.x, proj.y, 3.4);
          const lr = 58 + Math.sin(t * 10) * 5;
          g.lineStyle(3.4, 0xff3355, 0.9);
          for (let k = 0; k < 4; k += 1) {
            const a = t * 3.2 + (k * Math.PI) / 2;
            const bx = proj.x + Math.cos(a) * lr;
            const by = proj.y + Math.sin(a) * lr * 0.82;
            g.lineBetween(bx - Math.cos(a + 0.6) * 16, by - Math.sin(a + 0.6) * 16, bx, by);
            g.lineBetween(bx, by, bx - Math.cos(a - 0.6) * 16, by - Math.sin(a - 0.6) * 16);
          }
          break;
        }
        case 'fire-arrow': {
          // 竈・火之箭: a giant compressed-flame arrow — broadhead,
          // burning shaft, flame fletching, ember wake. Not a fireball.
          const r = proj.radius * (1 + Math.sin(t * 26) * 0.08);
          const tipX = proj.x + dir * r * 2.1;
          const tailX = proj.x - dir * r * 2.6;
          g.fillStyle(0xff5a1e, 0.22);
          g.fillEllipse(proj.x, proj.y, r * 5.6, r * 2.2);
          // Flame fletching streaming off the tail.
          for (let i = -2; i <= 2; i += 1) {
            const flick = 0.85 + 0.3 * Math.sin(t * 24 + i * 1.9);
            g.fillStyle(i % 2 ? 0xff7a1f : 0xc93a08, 0.85);
            g.beginPath();
            g.moveTo(tailX + dir * r * 0.7, proj.y + i * r * 0.16);
            g.lineTo(tailX - dir * r * 1.5 * flick, proj.y + i * r * 0.52);
            g.lineTo(tailX + dir * r * 0.4, proj.y + i * r * 0.3);
            g.closePath();
            g.fillPath();
          }
          // Shaft: layered flame core.
          for (const [w, color, a] of [[r * 0.62, 0xc93a08, 0.9],
            [r * 0.42, 0xff7a1f, 0.95], [r * 0.22, 0xffe45e, 0.98],
            [r * 0.1, 0xffffff, 0.98]]) {
            g.lineStyle(w, color, a);
            g.lineBetween(tailX, proj.y, tipX - dir * r * 0.7, proj.y);
          }
          // Broadhead: white-hot triangular blade + barbs.
          g.fillStyle(0xff8a2a, 0.97);
          g.fillTriangle(tipX, proj.y, tipX - dir * r * 1.5, proj.y - r * 0.78,
            tipX - dir * r * 1.5, proj.y + r * 0.78);
          g.fillStyle(0xffe45e, 0.98);
          g.fillTriangle(tipX, proj.y, tipX - dir * r * 1.15, proj.y - r * 0.46,
            tipX - dir * r * 1.15, proj.y + r * 0.46);
          g.fillStyle(0xffffff, 0.98);
          g.fillTriangle(tipX, proj.y, tipX - dir * r * 0.8, proj.y - r * 0.22,
            tipX - dir * r * 0.8, proj.y + r * 0.22);
          // Ember wake + heat rings.
          for (let i = 1; i <= 6; i += 1) {
            const phase = (t * 1.9 + i * 0.17) % 1;
            g.fillStyle(i % 2 ? 0xffb03c : 0xff5a1e, 0.85 * (1 - phase));
            g.fillCircle(tailX - dir * phase * 130,
              proj.y + Math.sin(i * 3.4 + t * 9) * 24 - phase * 34,
              5 - phase * 3);
          }
          break;
        }
        case 'blue-orb':
        case 'red-orb':
        case 'hollow-purple': {
          const color = proj.effect === 'blue-orb' ? 0x2288ff
            : proj.effect === 'red-orb' ? 0xff2244 : 0x9b30ff;
          const core = proj.effect === 'hollow-purple' ? 0x2a0a4a : 0xffffff;
          const r = proj.radius * (1 + Math.sin(t * 18) * 0.1);
          g.fillStyle(color, 0.28);
          g.fillCircle(proj.x, proj.y, r * 1.75);
          g.fillStyle(color, 0.88);
          g.fillCircle(proj.x, proj.y, r);
          g.fillStyle(core, 0.95);
          g.fillCircle(proj.x, proj.y, r * 0.48);
          // swirling arcs
          g.lineStyle(4, 0xffffff, 0.75);
          for (let i = 0; i < 3; i += 1) {
            const start = t * 9 + (i * Math.PI * 2) / 3;
            g.beginPath();
            g.arc(proj.x, proj.y, r * 1.22, start, start + 1.5, false);
            g.strokePath();
          }
          if (proj.effect === 'hollow-purple') {
            g.fillStyle(0x9b30ff, 0.2);
            g.fillEllipse(proj.x - dir * 120, proj.y, 260, r * 1.5);
            for (let i = 1; i <= 5; i += 1) {
              g.fillStyle(0xc77dff, 0.3 - i * 0.045);
              g.fillCircle(proj.x - dir * i * 42,
                proj.y + Math.sin(t * 22 + i * 1.7) * 9, r * (1 - i * 0.13));
            }
            g.fillStyle(0xa64dff, 0.07);
            g.fillRect(0, 0, ARENA.width, ARENA.height);
            // Space tear: jagged crack trailing the orb + purple
            // light pillar where it passes.
            g.fillStyle(0x9b30ff, 0.16);
            g.fillRect(proj.x - 20, 0, 40, ARENA.groundY);
            g.fillStyle(0xe6ccff, 0.28);
            g.fillRect(proj.x - 6, 0, 12, ARENA.groundY);
            for (const [w, color, a] of [[7, 0x2a0a4a, 0.9],
              [3.4, 0xc77dff, 0.95], [1.6, 0xffffff, 0.95]]) {
              g.lineStyle(w, color, a);
              g.beginPath();
              for (let i = 0; i <= 7; i += 1) {
                const px = proj.x - dir * i * 44;
                const py = proj.y + Math.sin(t * 21 + i * 2.3) * (10 + i * 5);
                if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
              }
              g.strokePath();
            }
            for (let i = 0; i < 6; i += 1) {
              const ang = (i / 6) * Math.PI * 2 + t * 2.6;
              g.lineStyle(2.4, 0xe6ccff, 0.8);
              g.lineBetween(proj.x + Math.cos(ang) * r * 1.15,
                proj.y + Math.sin(ang) * r * 0.95,
                proj.x + Math.cos(ang) * r * 2.1,
                proj.y + Math.sin(ang) * r * 1.7);
            }
          }
          // Layered core: counter-rotating inner arcs + hot center.
          if (proj.effect !== 'hollow-purple') {
            for (let i = 0; i < 4; i += 1) {
              const start = -t * 13 + (i * Math.PI) / 2;
              g.lineStyle(3.4, 0xffffff, 0.85);
              g.beginPath();
              g.arc(proj.x, proj.y, r * 0.78, start, start + 1.1, false);
              g.strokePath();
            }
            g.fillStyle(0xffffff, 0.95);
            g.fillCircle(proj.x, proj.y, r * 0.2);
            // Gravity streaks: Blue sucks debris inward, Red blasts out.
            for (let i = 0; i < 8; i += 1) {
              const ang = (i / 8) * Math.PI * 2 + t * 2.2;
              const phase = (t * 1.6 + i / 8) % 1;
              const d0 = proj.effect === 'blue-orb'
                ? r + (1 - phase) * 150 : r + phase * 150;
              const d1 = d0 + (proj.effect === 'blue-orb' ? -34 : 34);
              g.lineStyle(3, color, 0.65 * (1 - phase));
              g.lineBetween(proj.x + Math.cos(ang) * d0,
                proj.y + Math.sin(ang) * d0 * 0.78,
                proj.x + Math.cos(ang) * d1,
                proj.y + Math.sin(ang) * d1 * 0.78);
            }
          }
          // Space distortion rings around Blue/Red cores.
          if (proj.effect !== 'hollow-purple') {
            for (let i = 0; i < 3; i += 1) {
              const phase = (t * 1.4 + i / 3) % 1;
              const rr = proj.effect === 'blue-orb'
                ? r + (1 - phase) * 74 : r + phase * 84;
              g.lineStyle(2.6, color, 0.4 * (1 - phase));
              g.strokeCircle(proj.x, proj.y, rr);
            }
          }
          // Field entity (Blue/Red staying on the battlefield):
          // control-range ring + remaining-duration arc.
          if (proj.state === 'linger' || proj.state === 'travel') {
            const range = proj.effect === 'blue-orb' ? 390 : 345;
            g.lineStyle(2, color, 0.22 + Math.sin(t * 6) * 0.08);
            g.strokeCircle(proj.x, proj.y, range);
            if (proj.state === 'linger') {
              const frac = Math.max(0, Math.min(1, (proj.lingerTicks || 0) / 420));
              g.lineStyle(5, color, 0.9);
              g.beginPath();
              g.arc(proj.x, proj.y, r + 14, -Math.PI / 2,
                -Math.PI / 2 + frac * Math.PI * 2, false);
              g.strokePath();
              // Inward (Blue) / outward (Red) motes showing the field force.
              for (let i = 0; i < 6; i += 1) {
                const ang = (i / 6) * Math.PI * 2 + t * 1.5;
                const phase = (t * 0.7 + i / 6) % 1;
                const dist = proj.effect === 'blue-orb'
                  ? range * (1 - phase * 0.75) : r + phase * (range - r) * 0.8;
                g.fillStyle(color, 0.55 * (1 - phase));
                g.fillCircle(proj.x + Math.cos(ang) * dist,
                  proj.y + Math.sin(ang) * dist * 0.7, 4);
              }
            }
          }
          if (proj.state === 'fusion') {
            g.lineStyle(6, color, 0.65);
            g.beginPath();
            g.moveTo(proj.x - dir * 70, proj.y);
            g.lineTo(proj.x, proj.y);
            g.strokePath();
            g.fillStyle(0x9b30ff, 0.35);
            g.fillCircle(proj.x, proj.y, r * 1.5);
          }
          break;
        }
        default: {
          // Distinct silhouettes per character (not recolored orbs).
          const t = timeMs / 1000;
          const dir = proj.vx >= 0 ? 1 : -1;
          const r = proj.radius;
          if (proj.effect.startsWith('kashimo')) {
            this.drawKashimoBolt(g, proj, t);
          } else if (proj.effect === 'yuji-blood-edge') {
            this.drawBloodBlade(g, proj, t);
          } else if (proj.effect === 'yuji-black-flash-rush') {
            // H barrage: chain of afterimage fists + black-red lightning.
            for (let i = 0; i < 5; i += 1) {
              const gx = proj.x - dir * i * 34;
              const gy = proj.y + Math.sin(t * 26 + i * 1.9) * 26;
              const a = 0.9 - i * 0.16;
              g.fillStyle(0x1a050c, a * 0.8);
              g.fillCircle(gx, gy, r * (0.72 - i * 0.08));
              g.fillStyle(0xff2244, a);
              g.fillEllipse(gx + dir * r * 0.3, gy, r * 0.85, r * 0.62);
              g.fillStyle(0xffffff, a * 0.85);
              g.fillCircle(gx + dir * r * 0.55, gy - 4, r * 0.2);
            }
            g.lineStyle(4, 0xff2244, 0.9); g.beginPath();
            let lx = proj.x - dir * r * 2.2; let ly = proj.y;
            g.moveTo(lx, ly);
            for (let i = 1; i <= 5; i += 1) {
              lx = proj.x - dir * r * 2.2 + dir * (r * 3.4 * i) / 5;
              ly = proj.y + Math.sin(t * 40 + i * 2.8) * r * 0.7;
              g.lineTo(lx, ly);
            }
            g.strokePath();
          } else if (proj.effect.startsWith('yuji')) {
            // Fist shockwave rings.
            for (let i = 0; i < 3; i += 1) {
              g.lineStyle(5 - i, i ? 0xff3355 : 0xffffff, 0.85 - i * 0.2);
              g.strokeCircle(proj.x - dir * i * 16, proj.y, r * (0.5 + i * 0.35));
            }
          } else if (proj.effect === 'yuta-pure-love') {
            // Small dense purple orb with dark core + spiral trail.
            for (let i = 1; i <= 5; i += 1) {
              g.fillStyle(0x7a2bff, 0.32 - i * 0.05);
              g.fillCircle(proj.x - dir * i * 22, proj.y + Math.sin(t * 16 + i * 1.8) * 9, r * (1 - i * 0.13));
            }
            g.fillStyle(0x2a0a4a, 0.95); g.fillCircle(proj.x, proj.y, r * 1.15);
            g.fillStyle(0x9b4dff, 0.95); g.fillCircle(proj.x, proj.y, r * 0.82);
            g.fillStyle(0xe6ccff, 0.98); g.fillCircle(proj.x - dir * 4, proj.y - 5, r * 0.34);
            g.lineStyle(3, 0xc792ff, 0.9);
            g.beginPath(); g.arc(proj.x, proj.y, r * 1.35, t * 9, t * 9 + 4.2, false); g.strokePath();
            // 发射光柱: beam column + roar rings trailing the orb.
            const bdir = proj.vx >= 0 ? 1 : -1;
            g.fillStyle(0x9b4dff, 0.18);
            g.fillRect(proj.x - 24, 0, 48, ARENA.groundY);
            g.fillStyle(0xe6ccff, 0.3);
            g.fillRect(proj.x - 8, 0, 16, ARENA.groundY);
            for (let i = 1; i <= 3; i += 1) {
              const phase = (t * 1.5 + i / 3) % 1;
              g.lineStyle(4 - phase * 2, 0x9b4dff, (1 - phase) * 0.75);
              g.strokeEllipse(proj.x - bdir * i * 58, proj.y,
                60 + phase * 150, 84 + phase * 190);
            }
          } else if (proj.effect === 'yuta-cursed-wave') {
            this.drawCrescentWave(g, proj, t);
          } else if (proj.effect.startsWith('yuta')) {
            // Copied technique release: Rika's claw silhouette raking
            // forward with three purple claw streaks.
            g.fillStyle(0x1c1030, 0.85);
            g.fillEllipse(proj.x - dir * r * 0.7, proj.y, r * 1.3, r * 1.7);
            g.fillStyle(0xf0ede6, 0.95);
            g.fillEllipse(proj.x - dir * r * 0.55, proj.y - r * 0.55, r * 0.62, r * 0.95);
            for (let i = -1; i <= 1; i += 1) {
              g.lineStyle(5, 0x9b4dff, 0.9);
              g.lineBetween(proj.x - dir * r * 0.2, proj.y + i * r * 0.55 - r * 0.4,
                proj.x + dir * r * 1.5, proj.y + i * r * 0.55 + r * 0.45);
              g.lineStyle(2.2, 0xffffff, 0.95);
              g.lineBetween(proj.x - dir * r * 0.2, proj.y + i * r * 0.55 - r * 0.4,
                proj.x + dir * r * 1.5, proj.y + i * r * 0.55 + r * 0.45);
            }
          } else if (proj.effect.startsWith('mahito')) {
            this.drawMahitoProjectile(g, proj, t);
          } else if (proj.effect === 'jogo-maximum-meteor') {
            this.drawJogoMeteor(g, proj, t);
          } else if (proj.effect.startsWith('jogo')) {
            this.drawJogoEmber(g, proj, t);
          } else if (proj.effect.startsWith('kenjaku')) {
            this.drawKenjakuProjectile(g, proj, t);
          } else if (proj.effect === 'nobara-nails') {
            // Cursed nail: steel spike, orange head, cursed trail.
            g.lineStyle(3, 0xff8a4a, 0.55);
            g.lineBetween(proj.x - dir * 54, proj.y + 5, proj.x - dir * 12, proj.y + 1);
            g.lineStyle(4.6, 0xc8ccd4, 0.98);
            g.lineBetween(proj.x - dir * 16, proj.y, proj.x + dir * 20, proj.y);
            g.fillStyle(0xeaf6ff, 0.98);
            g.fillTriangle(proj.x + dir * 20, proj.y - 4, proj.x + dir * 34, proj.y,
              proj.x + dir * 20, proj.y + 4);
            g.fillStyle(0xff8a4a, 0.98);
            g.fillCircle(proj.x - dir * 18, proj.y, 5.4);
          } else if (proj.effect === 'yuki-garuda-cannon') {
            // Garuda cannonball: spinning sphere shikigami.
            const spin = t * 14;
            g.fillStyle(0xffd94d, 0.28); g.fillCircle(proj.x, proj.y, r * 1.25);
            g.fillStyle(0xd8cdb4, 0.98); g.fillCircle(proj.x, proj.y, r * 0.92);
            g.lineStyle(3.4, 0xa89a7a, 0.95);
            g.strokeEllipse(proj.x, proj.y, r * 1.84, r * 0.62);
            g.beginPath();
            g.arc(proj.x, proj.y, r * 0.8, spin, spin + 4.4, false); g.strokePath();
            g.fillStyle(0x2a2118, 0.98);
            g.fillCircle(proj.x + dir * r * 0.28, proj.y - r * 0.18, 3.6);
            g.fillCircle(proj.x + dir * r * 0.58, proj.y - r * 0.1, 3.6);
            g.lineStyle(5, 0xffd94d, 0.7);
            g.lineBetween(proj.x - dir * r * 2.4, proj.y + 8, proj.x - dir * r, proj.y + 2);
            g.lineBetween(proj.x - dir * r * 2.1, proj.y - 12, proj.x - dir * r, proj.y - 6);
          } else if (proj.effect === 'higuruma-evidence') {
            // Evidence bundle: fluttering charge papers with red seals.
            for (let i = 0; i < 4; i += 1) {
              const px = proj.x - dir * i * 17;
              const py = proj.y + Math.sin(t * 16 + i * 1.9) * 11 + (i - 1.5) * 7;
              const rot = Math.sin(t * 13 + i * 2.2) * 0.5;
              const c = Math.cos(rot); const sn = Math.sin(rot);
              const pts = [[-13, -17], [13, -17], [13, 17], [-13, 17]]
                .map(([lx, ly]) => ({ x: px + lx * c - ly * sn, y: py + lx * sn + ly * c }));
              g.fillStyle(0xf2ead8, 0.97 - i * 0.1);
              g.fillPoints(pts, true);
              g.lineStyle(2, 0x8a7a5a, 0.9 - i * 0.1);
              g.lineBetween(px - 8 * c, py - 6 - 8 * sn, px + 8 * c, py - 6 + 8 * sn);
              g.lineBetween(px - 8 * c, py + 1 - 8 * sn, px + 8 * c, py + 1 + 8 * sn);
              g.fillStyle(0xc2183a, 0.95 - i * 0.1);
              g.fillCircle(px + 6 * c, py + 9 + 6 * sn, 4.2);
            }
            g.lineStyle(3.4, 0xe8c85e, 0.65);
            g.lineBetween(proj.x - dir * 86, proj.y + 8, proj.x - dir * 30, proj.y + 2);
          } else if (proj.effect === 'megumi-max-elephant') {
            g.lineStyle(6, 0x57c8ff, 0.85);
            g.lineBetween(proj.x - dir * 90, proj.y, proj.x + dir * 40, proj.y);
          } else {
            g.fillStyle(0xffffff, 0.9);
            g.fillCircle(proj.x, proj.y, proj.radius * 0.6);
          }
          break;
        }
      }
    }
  }

  /**
   * Jogo U 火山弹: an irregular rotating magma chunk — dark rock
   * plates, glowing crack seams, a molten core showing through the
   * front fissure, mini eruption jets off its back and an ember trail.
   * Nothing like Sukuna's fire arrow (a smooth flame orb) or Yuta's
   * crescent.
   */
  drawJogoEmber(g, proj, t) {
    const dir = proj.vx >= 0 ? 1 : -1;
    const r = proj.radius;
    // Ember + smoke trail.
    for (let i = 1; i <= 5; i += 1) {
      const tx = proj.x - dir * i * 20;
      const ty = proj.y + Math.sin(t * 18 + i * 1.9) * 9;
      g.fillStyle(0x4a4250, 0.3 - i * 0.045);
      g.fillCircle(tx, ty - i * 3, r * (0.34 - i * 0.03));
      g.fillStyle(i % 2 ? 0xffb03c : 0xff7a1f, 0.85 - i * 0.13);
      g.fillCircle(tx, ty + 5, 4.6 - i * 0.55);
    }
    // Mini eruption jets spraying off the trailing side.
    for (let i = -1; i <= 1; i += 1) {
      const flick = 0.75 + 0.25 * Math.sin(t * 26 + i * 2.4);
      g.fillStyle(0xff7a1f, 0.75);
      g.beginPath();
      g.moveTo(proj.x - dir * r * 0.7, proj.y + i * r * 0.42);
      g.lineTo(proj.x - dir * r * (1.7 * flick), proj.y + i * r * 0.62);
      g.lineTo(proj.x - dir * r * 0.55, proj.y + i * r * 0.42 + 8);
      g.closePath();
      g.fillPath();
    }
    // Irregular rock body, rotating; radius jitter is fixed per vertex
    // so the silhouette is stable while it spins.
    const spin = t * 7 * dir;
    const pts = [];
    for (let i = 0; i < 9; i += 1) {
      const a = spin + (i / 9) * Math.PI * 2;
      const rr = r * (0.78 + 0.3 * Math.abs(Math.sin(i * 2.39)));
      pts.push({ x: proj.x + Math.cos(a) * rr, y: proj.y + Math.sin(a) * rr * 0.92 });
    }
    g.fillStyle(0x3a2418, 0.98);
    g.fillPoints(pts, true);
    g.fillStyle(0x65452e, 0.95);
    g.fillPoints(pts.slice(0, 5).concat([{ x: proj.x, y: proj.y }]), true);
    // Glowing crack seams across the plates.
    for (let i = 0; i < 3; i += 1) {
      const a = spin * 0.9 + i * 2.1;
      g.lineStyle(3.4 - i * 0.6, i ? 0xff7a1f : 0xffd23c, 0.95);
      g.beginPath();
      g.moveTo(proj.x + Math.cos(a) * r * 0.82, proj.y + Math.sin(a) * r * 0.75);
      g.lineTo(proj.x + Math.cos(a + 0.7) * r * 0.3, proj.y + Math.sin(a + 0.7) * r * 0.28);
      g.lineTo(proj.x + Math.cos(a + 1.5) * r * 0.7, proj.y + Math.sin(a + 1.5) * r * 0.62);
      g.strokePath();
    }
    // Molten core glaring through the front fissure.
    const pulse = 0.85 + 0.15 * Math.sin(t * 22);
    g.fillStyle(0xff8a2a, 0.95);
    g.fillEllipse(proj.x + dir * r * 0.42, proj.y, r * 0.72 * pulse, r * 0.5 * pulse);
    g.fillStyle(0xffe45e, 0.98);
    g.fillEllipse(proj.x + dir * r * 0.5, proj.y, r * 0.4 * pulse, r * 0.27 * pulse);
  }

  /**
   * Jogo H 陨石降临: a giant cracked meteor — layered rock plates over
   * a white-hot core, flame cone streaming behind, shedding debris,
   * heat-shimmer rings. The pixelfx big-explosion accents the impact;
   * this body is the travelling model.
   */
  drawJogoMeteor(g, proj, t) {
    const dir = proj.vx >= 0 ? 1 : -1;
    const r = proj.radius;
    // Flame cone + smoke wake.
    for (let layer = 0; layer < 3; layer += 1) {
      const len = r * (3.4 - layer * 0.8) * (0.9 + 0.1 * Math.sin(t * 20 + layer * 2));
      const w = r * (0.95 - layer * 0.26);
      g.fillStyle([0xc93a08, 0xff7a1f, 0xffd23c][layer], 0.5 + layer * 0.17);
      g.beginPath();
      g.moveTo(proj.x - dir * r * 0.4, proj.y - w);
      g.lineTo(proj.x - dir * (r * 0.4 + len), proj.y + Math.sin(t * 16 + layer) * 7);
      g.lineTo(proj.x - dir * r * 0.4, proj.y + w);
      g.closePath();
      g.fillPath();
    }
    for (let i = 1; i <= 4; i += 1) {
      g.fillStyle(0x4a4250, 0.34 - i * 0.06);
      g.fillCircle(proj.x - dir * (r + i * 44),
        proj.y - i * 12 + Math.sin(t * 9 + i * 2) * 10, r * (0.4 + i * 0.09));
    }
    // Shed debris chunks tumbling behind.
    for (let i = 0; i < 6; i += 1) {
      const phase = (t * 1.3 + i * 0.23) % 1;
      const dx = proj.x - dir * (r * 0.8 + phase * r * 2.6);
      const dy = proj.y + Math.sin(i * 3.7) * r * 0.7 + phase * 36;
      const s2 = (1 - phase) * 11 + 3;
      g.fillStyle(0x3a2418, 0.95 * (1 - phase * 0.6));
      g.fillTriangle(dx - s2, dy + s2 * 0.6, dx + s2 * 0.4, dy - s2,
        dx + s2, dy + s2 * 0.7);
      g.fillStyle(0xff8a2a, 0.9 * (1 - phase));
      g.fillCircle(dx, dy, s2 * 0.32);
    }
    // Heat glow + shimmer rings.
    g.fillStyle(0xff6a1f, 0.2 + 0.06 * Math.sin(t * 14));
    g.fillCircle(proj.x, proj.y, r * 1.55);
    for (let i = 0; i < 2; i += 1) {
      const phase = (t * 1.1 + i / 2) % 1;
      g.lineStyle(3, 0xffb03c, 0.5 * (1 - phase));
      g.strokeCircle(proj.x, proj.y, r * (1.15 + phase * 0.9));
    }
    // Rock body: two plate layers over the core.
    const spin = t * 2.6 * dir;
    const plate = (scale, color, alpha, rot) => {
      const pts = [];
      for (let i = 0; i < 10; i += 1) {
        const a = rot + (i / 10) * Math.PI * 2;
        const rr = r * scale * (0.82 + 0.24 * Math.abs(Math.sin(i * 2.17 + scale * 5)));
        pts.push({ x: proj.x + Math.cos(a) * rr, y: proj.y + Math.sin(a) * rr * 0.94 });
      }
      g.fillStyle(color, alpha);
      g.fillPoints(pts, true);
    };
    plate(1.02, 0x2e1c12, 0.98, spin);
    plate(0.88, 0x4a3226, 0.98, spin * 1.15 + 0.4);
    plate(0.66, 0x65452e, 0.95, spin * 0.8 + 1.1);
    // Crack network glowing through the plates.
    for (let i = 0; i < 5; i += 1) {
      const a = spin + i * 1.31;
      g.lineStyle(4.2 - (i % 3), i % 2 ? 0xff7a1f : 0xffd23c, 0.95);
      g.beginPath();
      g.moveTo(proj.x + Math.cos(a) * r * 0.95, proj.y + Math.sin(a) * r * 0.88);
      g.lineTo(proj.x + Math.cos(a + 0.55) * r * 0.45, proj.y + Math.sin(a + 0.55) * r * 0.42);
      g.lineTo(proj.x + Math.cos(a + 1.15) * r * 0.8, proj.y + Math.sin(a + 1.15) * r * 0.74);
      g.strokePath();
    }
    // White-hot leading core.
    const pulse = 0.88 + 0.12 * Math.sin(t * 18);
    g.fillStyle(0xff8a2a, 0.97);
    g.fillEllipse(proj.x + dir * r * 0.38, proj.y, r * 0.95 * pulse, r * 0.72 * pulse);
    g.fillStyle(0xffe45e, 0.98);
    g.fillEllipse(proj.x + dir * r * 0.52, proj.y, r * 0.58 * pulse, r * 0.42 * pulse);
    g.fillStyle(0xffffff, 0.95);
    g.fillEllipse(proj.x + dir * r * 0.62, proj.y, r * 0.3 * pulse, r * 0.21 * pulse);
  }

  /**
   * Kashimo I 雷电贯穿 / H 落雷 projectile models. I is a narrow
   * piercing bolt: white-hot core thread, yellow sheath, cyan
   * branches and a binding ring at the head. H is the sky bolt he
   * called down: three times thicker, layered core, forked
   * branches, storm glow and falling sparks. Neither resembles
   * Gojo's orbs or Sukuna's slash arcs.
   */
  drawKashimoBolt(g, proj, t) {
    const dir = proj.vx >= 0 ? 1 : -1;
    const r = proj.radius;
    const sky = proj.effect === 'kashimo-lightning-strike';
    const len = sky ? r * 4.6 : r * 4.2;
    const amp = sky ? r * 0.62 : r * 0.4;
    // Glow sheath + forked branches.
    g.fillStyle(0xffe14d, sky ? 0.16 : 0.1);
    g.fillEllipse(proj.x, proj.y, len * 1.05, r * (sky ? 2.5 : 1.7));
    const bolt = (width, color, alpha, phase) => {
      g.lineStyle(width, color, alpha);
      g.beginPath();
      const segs = 7;
      for (let i = 0; i <= segs; i += 1) {
        const px = proj.x - dir * len / 2 + dir * len * (i / segs);
        const py = proj.y + Math.sin(t * 44 + i * 2.5 + phase) * amp
          * Math.sin((i / segs) * Math.PI);
        if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.strokePath();
    };
    bolt(sky ? 15 : 8, 0x2e9fd8, 0.5, 0);
    bolt(sky ? 9 : 5, 0xffe14d, 0.9, 1.3);
    bolt(sky ? 4.4 : 2.6, 0xffffff, 0.98, 2.6);
    // Branches forking off the main channel.
    const branches = sky ? 5 : 3;
    for (let i = 0; i < branches; i += 1) {
      const bx = proj.x - dir * len * 0.32 + dir * i * len * 0.17;
      const by = proj.y + Math.sin(t * 44 + i * 2.5) * amp * 0.7;
      const side = i % 2 ? 1 : -1;
      g.lineStyle(sky ? 3.4 : 2.2, i % 2 ? 0x9fe8ff : 0xffe14d, 0.85);
      g.beginPath();
      g.moveTo(bx, by);
      g.lineTo(bx + dir * r * 0.7, by + side * r * (sky ? 1.15 : 0.85));
      g.lineTo(bx + dir * r * 0.45, by + side * r * (sky ? 1.5 : 1.1));
      g.lineTo(bx + dir * r * 1.1, by + side * r * (sky ? 1.9 : 1.35));
      g.strokePath();
    }
    // Head: binding ring (I) / storm core (H) + sparks.
    const hx = proj.x + dir * len * 0.42;
    if (sky) {
      // 天雷柱: the bolt is called DOWN from the storm — a vertical
      // lightning pillar rides the projectile head to the ground.
      for (const [w, color, a] of [[17, 0x2e9fd8, 0.4],
        [10, 0xffe14d, 0.75], [4.4, 0xffffff, 0.97]]) {
        g.lineStyle(w, color, a);
        g.beginPath();
        const segs2 = 7;
        for (let i = 0; i <= segs2; i += 1) {
          const k = i / segs2;
          const px = hx + Math.sin(t * 47 + i * 2.6) * 17 * Math.sin(k * Math.PI);
          const py = 30 + (ARENA.groundY - 30) * k;
          if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.strokePath();
      }
      g.fillStyle(0xffe14d, 0.3);
      g.fillEllipse(hx, ARENA.groundY + 5, 190, 30);
      g.lineStyle(3, 0x9fe8ff, 0.8);
      g.strokeEllipse(hx, ARENA.groundY + 5, 240, 38);
      g.fillStyle(0xffe14d, 0.5);
      g.fillCircle(hx, proj.y, r * 0.95);
      g.fillStyle(0xffffff, 0.95);
      g.fillCircle(hx, proj.y, r * 0.5);
      for (let i = 0; i < 7; i += 1) {
        const phase = (t * 1.8 + i * 0.23) % 1;
        g.fillStyle(i % 2 ? 0x9fe8ff : 0xffe14d, 0.9 * (1 - phase));
        g.fillCircle(hx - dir * phase * 90 + Math.sin(i * 4.1) * 16,
          proj.y + Math.cos(i * 3.3) * 30 + phase * 44, 3.2 - phase * 1.5);
      }
    } else {
      g.lineStyle(3, 0x9fe8ff, 0.9);
      g.strokeCircle(hx, proj.y, r * 0.72 + Math.sin(t * 20) * 2.4);
      g.fillStyle(0xffffff, 0.95);
      g.fillCircle(hx, proj.y, r * 0.3);
    }
  }

  /**
   * Mahito projectile models. I 多臂乱舞 is a transfigured soul mass:
   * a stitched flesh lump sprouting arms that flail at irregular
   * rhythms, bulging faces under the membrane, soul bubbles shed
   * behind it. H 遍杀即灵体 is the perfected form in flight: an
   * elongated soul body with burning stitch seams, trailing arms and
   * a bright core. Neither is a recolored orb or slash arc.
   */
  drawMahitoProjectile(g, proj, t) {
    const dir = proj.vx >= 0 ? 1 : -1;
    const r = proj.radius;
    const ultimate = proj.effect === 'mahito-instant-spirit';
    const wobble = Math.sin(t * (ultimate ? 15 : 11)) * r * 0.07;
    // Soul-bubble trail with tiny faces.
    for (let i = 1; i <= 5; i += 1) {
      const tx = proj.x - dir * i * (ultimate ? 34 : 26);
      const ty = proj.y + Math.sin(t * 10 + i * 1.8) * r * 0.42;
      const br = r * (0.34 - i * 0.035);
      g.fillStyle(0x8fd8d2, 0.34 - i * 0.05);
      g.fillCircle(tx, ty, br);
      g.lineStyle(1.8, 0xeafffb, 0.55 - i * 0.08);
      g.strokeCircle(tx, ty, br);
      g.fillStyle(0xeafffb, 0.7 - i * 0.1);
      g.fillCircle(tx - br * 0.32, ty - br * 0.15, 1.7);
      g.fillCircle(tx + br * 0.32, ty - br * 0.15, 1.7);
    }
    if (ultimate) {
      // Elongated perfected body: tapered soul silhouette streaming
      // behind a bright stitched core, arms trailing like ribbons.
      for (let layer = 0; layer < 3; layer += 1) {
        const len = r * (3.6 - layer * 0.75);
        const w = r * (0.92 - layer * 0.24);
        g.fillStyle([0x31556b, 0x5d93a8, 0x8fd8d2][layer],
          0.42 + layer * 0.2);
        g.beginPath();
        g.moveTo(proj.x + dir * r * 0.55, proj.y - w + wobble);
        g.lineTo(proj.x - dir * len,
          proj.y + Math.sin(t * 13 + layer * 2) * r * 0.24);
        g.lineTo(proj.x + dir * r * 0.55, proj.y + w + wobble);
        g.lineTo(proj.x + dir * r * 1.05, proj.y);
        g.closePath();
        g.fillPath();
      }
      for (let i = 0; i < 4; i += 1) {
        const side = i % 2 ? 1 : -1;
        const sx = proj.x - dir * r * (0.2 + i * 0.42);
        const sy = proj.y + side * r * 0.52;
        const hx = sx - dir * r * 1.25;
        const hy = sy + side * r * (0.72 + 0.2 * Math.sin(t * 17 + i * 2.3));
        g.lineStyle(9 - i, 0xd8bda6, 0.92);
        g.beginPath();
        g.moveTo(sx, sy);
        g.lineTo((sx + hx) / 2, sy + side * r * 0.62);
        g.lineTo(hx, hy);
        g.strokePath();
        g.fillStyle(0xf2e0cc, 0.95);
        g.fillEllipse(hx, hy, 17, 13);
        for (let fgr = -1; fgr <= 1; fgr += 1) {
          g.lineStyle(2.8, 0xf2e0cc, 0.95);
          g.lineBetween(hx, hy + fgr * 4,
            hx - dir * 13, hy + fgr * 8 + side * 5);
        }
      }
      // Core: pale flesh sphere, burning stitch cross, soul heart.
      g.fillStyle(0x8fd8d2, 0.24);
      g.fillCircle(proj.x + dir * r * 0.35, proj.y, r * 1.28);
      g.fillStyle(0xf2e0cc, 0.98);
      g.fillEllipse(proj.x + dir * r * 0.35, proj.y, r * 1.5, r * 1.28);
      g.fillStyle(0xd8bda6, 0.9);
      g.fillEllipse(proj.x + dir * r * 0.05, proj.y + r * 0.24,
        r * 1.05, r * 0.8);
      g.lineStyle(3.6, 0xeafffb, 0.95);
      g.beginPath();
      g.moveTo(proj.x - dir * r * 0.28, proj.y - r * 0.42);
      g.lineTo(proj.x + dir * r * 0.95, proj.y + r * 0.38);
      g.strokePath();
      for (let i = 0; i < 5; i += 1) {
        const sx = proj.x - dir * r * 0.1 + dir * i * r * 0.24;
        const sy = proj.y - r * 0.3 + i * r * 0.16;
        g.lineStyle(2.4, 0x6a5548, 0.9);
        g.lineBetween(sx, sy - 7, sx, sy + 7);
      }
      g.fillStyle(0xeafffb, 0.98);
      g.fillCircle(proj.x + dir * r * 0.58, proj.y - r * 0.08, r * 0.3);
      g.fillStyle(0x31556b, 0.95);
      g.fillCircle(proj.x + dir * r * 0.72, proj.y - r * 0.24, 3);
      g.fillCircle(proj.x + dir * r * 0.86, proj.y + r * 0.12, 2.6);
      return;
    }
    // I: transfigured mass — irregular stitched lump, arms flailing
    // at mismatched rhythms, faces bulging under the membrane.
    const pts = [];
    for (let i = 0; i < 11; i += 1) {
      const a = (i / 11) * Math.PI * 2 + t * 2.2;
      const rr = r * (0.82 + 0.26 * Math.abs(Math.sin(i * 2.31 + t * 3)));
      pts.push({ x: proj.x + Math.cos(a) * rr * 1.12,
        y: proj.y + Math.sin(a) * rr * 0.9 + wobble });
    }
    g.fillStyle(0x31556b, 0.55);
    g.fillEllipse(proj.x, proj.y, r * 2.7, r * 2.2);
    g.fillStyle(0xd8bda6, 0.98);
    g.fillPoints(pts, true);
    g.fillStyle(0xf2e0cc, 0.95);
    g.fillEllipse(proj.x + dir * r * 0.28, proj.y - r * 0.18,
      r * 1.35, r * 1.05);
    // Bulging faces: eye pairs + mouths pressed through the skin.
    for (const [ox, oy, sc] of [[0.42, -0.28, 1], [-0.3, 0.34, 0.78],
      [0.05, 0.48, 0.62]]) {
      const fx = proj.x + dir * r * ox;
      const fy = proj.y + r * oy + wobble;
      g.fillStyle(0x31556b, 0.9);
      g.fillCircle(fx - r * 0.14 * sc, fy, 2.8 * sc);
      g.fillCircle(fx + r * 0.14 * sc, fy, 2.8 * sc);
      g.lineStyle(2.2, 0x6a5548, 0.85);
      g.beginPath();
      g.arc(fx, fy + r * 0.14 * sc, r * 0.16 * sc, 0.3, Math.PI - 0.3, false);
      g.strokePath();
    }
    // Stitch seams wandering over the mass.
    for (let i = 0; i < 3; i += 1) {
      g.lineStyle(2.6, 0x8fd8d2, 0.75);
      g.beginPath();
      g.moveTo(proj.x - dir * r * 0.8, proj.y - r * (0.5 - i * 0.42));
      g.lineTo(proj.x, proj.y - r * (0.2 - i * 0.4) + wobble);
      g.lineTo(proj.x + dir * r * 0.85, proj.y - r * (0.42 - i * 0.44));
      g.strokePath();
      for (let k = 0; k < 4; k += 1) {
        const sx = proj.x - dir * r * 0.55 + dir * k * r * 0.38;
        const sy = proj.y - r * (0.36 - i * 0.42);
        g.lineStyle(1.9, 0x6a5548, 0.85);
        g.lineBetween(sx, sy - 5, sx, sy + 5);
      }
    }
    // Sprouted arms flailing at irregular rhythms.
    for (let i = 0; i < 5; i += 1) {
      const side = i % 2 ? 1 : -1;
      const flail = Math.sin(t * (9 + i * 2.7) + i * 2.1);
      const sx = proj.x - dir * r * (0.15 + (i % 3) * 0.3);
      const sy = proj.y + side * r * 0.55;
      const hx = sx - dir * r * (0.85 + 0.25 * flail)
        + dir * (i === 4 ? r * 1.5 : 0);
      const hy = sy + side * r * (0.85 + 0.3 * Math.cos(t * (7 + i * 3.1)));
      g.lineStyle(8.5 - i * 0.7, 0xd8bda6, 0.95);
      g.beginPath();
      g.moveTo(sx, sy);
      g.lineTo((sx + hx) / 2 + flail * 9, (sy + hy) / 2 + side * r * 0.3);
      g.lineTo(hx, hy);
      g.strokePath();
      g.fillStyle(0xf2e0cc, 0.96);
      g.fillEllipse(hx, hy, 15, 12);
      for (let fgr = -1; fgr <= 1; fgr += 1) {
        g.lineStyle(2.6, 0xf2e0cc, 0.95);
        g.lineBetween(hx, hy + fgr * 4,
          hx + (i === 4 ? dir : -dir) * 12, hy + fgr * 8 + side * 4);
      }
    }
  }

  /**
   * Mahito cast presentation, driven by authoritative stateTick:
   * U curved spear-arm growing to the hitbox, I arms sprouting
   * before the throw, L compressed knot bursting into stretched
   * soul bodies, H perfected-form aura, G giant hands closing with
   * the interlaced-finger sign, R stitches knitting him whole.
   * Soul-form stacks brighten every seam. Pure presentation.
   */
  drawMahitoCast(g, fighters, timeMs) {
    const t = timeMs / 1000;
    for (const fighter of fighters || []) {
      if (fighter.characterId !== 'mahito') continue;
      const f = fighter.facing;
      const groundY = ARENA.groundY;
      const soul = (fighter.buffs?.statuses || [])
        .find((st) => st.statusId === 'soul-form')?.stackCount || 0;
      if (fighter.state !== 'skill') continue;
      const tick = fighter.stateTick;
      const seam = 0.45 + soul * 0.11;
      if (fighter.skillId === 'mahito-soul-hand' && tick < 34) {
        // U: the arm stretches along a curve to the melee hitbox,
        // growing through startup and snapping out on release.
        const grow = tick < 11 ? 0.25 + (tick / 11) * 0.45
          : Math.min(1, 0.7 + (tick - 11) / 3 * 0.3);
        const fade = tick > 24 ? 1 - (tick - 24) / 10 : 1;
        const sx = fighter.x + f * 30;
        const sy = fighter.y - 108;
        const ex = fighter.x + f * (40 + 150 * grow);
        const ey = fighter.y - 104 + Math.sin(t * 16) * 4;
        for (const [width, color, a] of [
          [17, 0xd8bda6, 0.95], [10, 0xf2e0cc, 0.98],
        ]) {
          g.lineStyle(width, color, a * fade);
          g.beginPath();
          const segs = 9;
          for (let i = 0; i <= segs; i += 1) {
            const px = sx + (ex - sx) * (i / segs);
            const py = sy + (ey - sy) * (i / segs)
              + Math.sin(t * 13 + i * 1.5) * 13
              * Math.sin((i / segs) * Math.PI);
            if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
          }
          g.strokePath();
        }
        g.lineStyle(2.6, 0x8fd8d2, seam * fade);
        g.beginPath();
        g.moveTo(sx, sy + 5);
        g.lineTo((sx + ex) / 2, (sy + ey) / 2 + 12);
        g.lineTo(ex, ey + 4);
        g.strokePath();
        // Spear-hand at the tip, fingers splayed to grab the soul.
        g.fillStyle(0xf2e0cc, fade);
        g.fillEllipse(ex, ey, 24, 19);
        for (let i = -2; i <= 2; i += 1) {
          g.lineStyle(3.6, 0xf2e0cc, fade);
          g.lineBetween(ex + f * 7, ey + i * 4.4,
            ex + f * (30 - Math.abs(i) * 3), ey + i * 10);
          g.lineStyle(1.8, 0x6a5548, 0.85 * fade);
          g.lineBetween(ex + f * 16, ey + i * 7 - 4,
            ex + f * 16, ey + i * 7 + 4);
        }
        if (tick >= 11 && tick < 20) {
          g.lineStyle(3.4, 0xeafffb, 0.85 * fade);
          g.strokeCircle(ex + f * 22, ey, 24 + (tick - 11) * 5);
        }
      } else if (fighter.skillId === 'mahito-transfigured-human'
        && tick < 16) {
        // I: soul mass condenses in his hands while extra arms
        // sprout and flail around him before the throw.
        const p = Math.min(1, tick / 13);
        const cx = fighter.x + f * (10 + p * 34);
        const cy = fighter.y - 122 + Math.sin(t * 15) * 4;
        g.fillStyle(0x8fd8d2, 0.12 + p * 0.16);
        g.fillCircle(cx, cy, 18 + p * 30);
        g.fillStyle(0xd8bda6, 0.96);
        g.fillEllipse(cx, cy, 26 + p * 34, 22 + p * 28);
        g.fillStyle(0xf2e0cc, 0.96);
        g.fillEllipse(cx + f * 6, cy - 5, 18 + p * 22, 15 + p * 18);
        g.fillStyle(0x31556b, 0.9);
        g.fillCircle(cx + f * 2, cy - 4, 2.8);
        g.fillCircle(cx + f * 12, cy - 4, 2.8);
        for (let i = 0; i < 5; i += 1) {
          const side = i % 2 ? 1 : -1;
          const flail = Math.sin(t * (10 + i * 2.9) + i * 2.2);
          const hx = fighter.x - f * (44 + i * 9) + flail * 10;
          const hy = fighter.y - 96 + side * (34 + i * 9)
            + Math.cos(t * (8 + i * 3.3)) * 12;
          g.lineStyle(8, 0xd8bda6, 0.92);
          g.beginPath();
          g.moveTo(fighter.x - f * 8, fighter.y - 104 + i * 10);
          g.lineTo((fighter.x + hx) / 2, hy - side * 20);
          g.lineTo(hx, hy);
          g.strokePath();
          g.fillStyle(0xf2e0cc, 0.95);
          g.fillEllipse(hx, hy, 15, 12);
          for (let fgr = -1; fgr <= 1; fgr += 1) {
            g.lineStyle(2.6, 0xf2e0cc, 0.95);
            g.lineBetween(hx, hy + fgr * 4,
              hx - f * 12, hy + fgr * 8 + side * 4);
          }
        }
      } else if (fighter.skillId === 'mahito-soul-multiplicity') {
        // L: compressed knot of soul bodies bursts outward into
        // stretched copies raking through the AoE zone.
        if (tick < 15) {
          const p = tick / 15;
          g.fillStyle(0x31556b, 0.2 + p * 0.22);
          g.fillEllipse(fighter.x, fighter.y - 62,
            92 - p * 26, 118 - p * 34);
          for (let i = 0; i < 4; i += 1) {
            const ang = t * (3 + p * 5) + i * 1.57;
            g.lineStyle(3, 0x8fd8d2, seam);
            g.beginPath();
            g.arc(fighter.x, fighter.y - 66, 42 - p * 13,
              ang, ang + 2.4, false);
            g.strokePath();
          }
        } else if (tick < 52) {
          const p = Math.min(1, (tick - 15) / 8);
          const fade = tick > 40 ? 1 - (tick - 40) / 12 : 1;
          for (let i = 0; i < 4; i += 1) {
            const side = i % 2 ? 1 : -1;
            const reach = (78 + i * 27) * p;
            const sx = fighter.x + f * 12;
            const sy = fighter.y - 92 + i * 17;
            const ex = fighter.x + f * reach;
            const ey = sy + side * (20 + i * 8) + Math.sin(t * 18 + i * 2) * 7;
            for (const [width, color, a] of [
              [15, 0x31556b, 0.4], [9, 0xd8bda6, 0.9], [4.5, 0xf2e0cc, 0.95],
            ]) {
              g.lineStyle(width, color, a * fade);
              g.beginPath();
              g.moveTo(sx, sy);
              g.lineTo((sx + ex) / 2, (sy + ey) / 2 + side * 24);
              g.lineTo(ex, ey);
              g.strokePath();
            }
            g.fillStyle(0xf2e0cc, 0.96 * fade);
            g.fillEllipse(ex, ey, 21, 17);
            for (let fgr = -1; fgr <= 1; fgr += 1) {
              g.lineStyle(3.2, 0xf2e0cc, 0.96 * fade);
              g.lineBetween(ex + f * 6, ey + fgr * 4.6,
                ex + f * 24, ey + fgr * 10);
            }
            // A face on each stretched copy.
            g.fillStyle(0x31556b, 0.9 * fade);
            g.fillCircle((sx + ex) / 2 - 4, (sy + ey) / 2 - 3, 2.6);
            g.fillCircle((sx + ex) / 2 + 5, (sy + ey) / 2 - 3, 2.6);
          }
          g.lineStyle(5, 0x8fd8d2, 0.7 * fade);
          g.strokeEllipse(fighter.x + f * 70, groundY + 5,
            110 + p * 205, 16 + p * 26);
          g.lineStyle(2.6, 0xeafffb, 0.8 * fade);
          g.strokeEllipse(fighter.x + f * 70, groundY + 5,
            80 + p * 150, 12 + p * 19);
        }
      } else if (fighter.skillId === 'mahito-instant-spirit'
        && tick < 48) {
        // H: the perfected form gathers — membrane dome, stitch
        // seams burning brighter, soul bubbles spiralling in.
        const p = Math.min(1, tick / 29);
        const fade = tick > 38 ? 1 - (tick - 38) / 10 : 1;
        g.fillStyle(0x8fd8d2, (0.05 + p * 0.1) * fade);
        g.fillEllipse(fighter.x, fighter.y - 92,
          110 + p * 70, 200 + p * 50);
        for (let ring = 0; ring < 3; ring += 1) {
          g.lineStyle(3.2 - ring * 0.6, ring ? 0x8fd8d2 : 0xeafffb,
            (0.75 - ring * 0.16) * fade);
          g.beginPath();
          const start = t * (2.6 + ring * 1.5) * (ring % 2 ? -1 : 1);
          g.ellipse(fighter.x, fighter.y - 92,
            52 + p * 30 + ring * 13, 104 + p * 24 + ring * 16,
            0, start, start + 4.3);
          g.strokePath();
        }
        for (let i = 0; i < 14; i += 1) {
          const phase = (t * (0.55 + p * 0.8) + i / 14) % 1;
          const ang = i * 2.4 + t * (2 + p * 4) + phase * 3;
          const dist = (1 - phase) * 190 + 34;
          const bx = fighter.x + Math.cos(ang) * dist;
          const by = fighter.y - 96 + Math.sin(ang) * dist * 0.66;
          g.fillStyle(0x8fd8d2, Math.sin(phase * Math.PI) * 0.55 * fade);
          g.fillCircle(bx, by, 3 + phase * 3.4);
          g.fillStyle(0xeafffb, Math.sin(phase * Math.PI) * 0.8 * fade);
          g.fillCircle(bx - 1.4, by - 1, 1.2);
          g.fillCircle(bx + 1.4, by - 1, 1.2);
        }
        if (tick >= 27 && tick < 38) {
          g.lineStyle(6, 0xeafffb, 0.9 * fade);
          g.strokeCircle(fighter.x + f * 44, fighter.y - 104,
            34 + (tick - 27) * 15);
        }
      } else if (fighter.skillId === 'mahito-self-embodiment'
        && tick < 52) {
        // G: two giant hands rise and close around the arena while
        // his interlaced fingers glow at the sign.
        const p = Math.min(1, tick / 38);
        const fade = tick > 46 ? 1 - (tick - 46) / 6 : 1;
        for (const side of [-1, 1]) {
          const hx = fighter.x + side * (126 - p * 46);
          const hy = groundY - 30 - p * 118;
          g.fillStyle(0x24304a, 0.5 * fade);
          g.fillEllipse(hx, hy + 30, 74, 98);
          g.fillStyle(0xd8bda6, 0.92 * fade);
          g.fillEllipse(hx, hy + 24, 60, 80);
          g.fillStyle(0xf2e0cc, 0.95 * fade);
          g.fillEllipse(hx - side * 7, hy + 13, 46, 64);
          for (let i = 0; i < 4; i += 1) {
            const fx = hx + side * (i * 15 - 22);
            const fy = hy - 34 - Math.sin(p * Math.PI) * 16 + i * 5;
            g.lineStyle(13 - i, 0xf2e0cc, 0.95 * fade);
            g.beginPath();
            g.moveTo(hx + side * (i * 13 - 20), hy - 4);
            g.lineTo(fx, fy + 22);
            g.lineTo(fx - side * (10 + p * 20), fy);
            g.strokePath();
            g.lineStyle(2, 0x6a5548, 0.8 * fade);
            g.lineBetween(fx - 5, fy + 12, fx + 5, fy + 12);
          }
          // Palm eye opening as the domain takes hold.
          g.fillStyle(0xffffff, 0.92 * fade);
          g.fillEllipse(hx, hy + 24, 30, 20);
          g.fillStyle(0x31556b, 0.95 * fade);
          g.fillCircle(hx - side * 4, hy + 24, 6.5);
          g.fillStyle(0x8fd8d2, 0.95 * fade);
          g.fillCircle(hx - side * 4, hy + 24, 3.4);
        }
        // Interlaced-finger sign glow at his hands.
        const gx = fighter.x + f * 42;
        const gy = fighter.y - 132;
        g.fillStyle(0x8fd8d2, (0.16 + p * 0.24) * fade);
        g.fillCircle(gx, gy, 20 + p * 24);
        for (let i = -2; i <= 2; i += 1) {
          g.lineStyle(3, 0xeafffb, (0.55 + p * 0.4) * fade);
          g.lineBetween(gx - 10 + i * 5, gy - 14,
            gx + 8 + i * 4, gy + 14);
          g.lineBetween(gx + 10 - i * 5, gy - 14,
            gx - 8 - i * 4, gy + 14);
        }
        g.lineStyle(4.6, 0x8fd8d2, 0.75 * fade);
        g.strokeEllipse(fighter.x, groundY + 5,
          100 + p * 280, 18 + p * 38);
      } else if (fighter.skillId === 'mahito-rct' && tick < 46) {
        // R: stitch threads knit across his body, soul bubbles
        // rising as the shape restores itself.
        const p = Math.min(1, tick / 24);
        const fade = tick > 38 ? 1 - (tick - 38) / 8 : 1;
        for (let i = 0; i < 5; i += 1) {
          const wy = fighter.y - 138 + i * 27;
          g.lineStyle(2.8, 0xeafffb, (0.35 + p * 0.55) * fade);
          g.beginPath();
          g.moveTo(fighter.x - 26, wy);
          g.lineTo(fighter.x + Math.sin(t * 12 + i * 2) * 8, wy + 6);
          g.lineTo(fighter.x + 26, wy + 2);
          g.strokePath();
          for (let k = -1; k <= 1; k += 1) {
            g.lineStyle(2, 0x6a5548, 0.85 * fade);
            g.lineBetween(fighter.x + k * 14, wy - 3,
              fighter.x + k * 14, wy + 8);
          }
        }
        for (let i = 0; i < 9; i += 1) {
          const phase = (t * 0.8 + i / 9) % 1;
          g.fillStyle(0x8fd8d2, 0.6 * (1 - phase) * fade);
          g.fillCircle(fighter.x + Math.sin(i * 2.7 + t * 2) * 38,
            fighter.y - 16 - phase * 138, 3.6 - phase * 1.4);
        }
      }
    }
  }

  /**
   * Kenjaku projectile models. U 咒灵召唤 is an independent spirit
   * ENTITY — horned body, one big eye, snapping jaw, clawed arms
   * swimming through the air, wispy tail — not an energy ball.
   * H 极之番・漩涡 is the compressed black-purple vortex: spiral
   * arms, spirit faces stretched around the rim, dark core.
   */
  drawKenjakuProjectile(g, proj, t) {
    const dir = proj.vx >= 0 ? 1 : -1;
    const r = proj.radius;
    if (proj.effect === 'kenjaku-gravity-collapse') {
      // Maximum Uzumaki: rotating vortex of fused spirits.
      const spin = t * 11;
      g.fillStyle(0x2a0f4a, 0.3);
      g.fillCircle(proj.x, proj.y, r * 1.85);
      // Spiral arms winding into the core.
      for (let arm = 0; arm < 4; arm += 1) {
        for (const [width, color, a] of [
          [13, 0x3a1c66, 0.85], [7, 0x7a3fd8, 0.9], [3, 0xe9dcff, 0.95],
        ]) {
          g.lineStyle(width, color, a);
          g.beginPath();
          for (let i = 0; i <= 16; i += 1) {
            const fr = i / 16;
            const ang = spin + arm * (Math.PI / 2) + fr * 4.4;
            const rr = r * 1.55 * (1 - fr * 0.82);
            const px = proj.x + Math.cos(ang) * rr;
            const py = proj.y + Math.sin(ang) * rr * 0.82;
            if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
          }
          g.strokePath();
        }
      }
      // Spirit faces stretched around the rim, mouths open.
      for (let i = 0; i < 5; i += 1) {
        const ang = spin * 0.85 + (i / 5) * Math.PI * 2;
        const fx = proj.x + Math.cos(ang) * r * 1.28;
        const fy = proj.y + Math.sin(ang) * r * 1.02;
        g.fillStyle(0x1c1633, 0.94);
        g.fillEllipse(fx, fy, r * 0.62, r * 0.72);
        g.fillStyle(0xc792ff, 0.95);
        g.fillCircle(fx - r * 0.12, fy - r * 0.14, r * 0.09);
        g.fillCircle(fx + r * 0.14, fy - r * 0.14, r * 0.09);
        g.fillStyle(0x120a24, 0.95);
        g.fillEllipse(fx, fy + r * 0.16, r * 0.34, r * 0.3);
        g.fillStyle(0xe9dcff, 0.9);
        g.fillTriangle(fx - r * 0.13, fy + r * 0.05,
          fx - r * 0.04, fy + r * 0.2, fx + r * 0.04, fy + r * 0.05);
        g.fillTriangle(fx + r * 0.05, fy + r * 0.05,
          fx + r * 0.13, fy + r * 0.2, fx + r * 0.2, fy + r * 0.05);
      }
      // Dark compressed core with a bright rim.
      g.fillStyle(0x0d0518, 0.98);
      g.fillCircle(proj.x, proj.y, r * 0.72);
      g.fillStyle(0x3a1c66, 0.95);
      g.fillCircle(proj.x - dir * r * 0.14, proj.y - r * 0.1, r * 0.46);
      g.lineStyle(3.4, 0xe9dcff, 0.9);
      g.beginPath();
      g.arc(proj.x, proj.y, r * 0.78, spin * 1.4, spin * 1.4 + 4.4, false);
      g.strokePath();
      // Debris and spirit wisps being pulled in behind it.
      for (let i = 0; i < 7; i += 1) {
        const phase = (t * 1.6 + i / 7) % 1;
        const ang = i * 2.7 + spin * 0.6;
        const dist = r * (2.6 - phase * 1.7);
        g.fillStyle(i % 2 ? 0xc792ff : 0x4a3a6e, 0.8 * (1 - phase));
        g.fillCircle(proj.x + Math.cos(ang) * dist - dir * phase * 30,
          proj.y + Math.sin(ang) * dist * 0.7, 3.6 - phase * 1.6);
      }
      return;
    }
    // U: summoned spirit entity swimming at its prey.
    const swim = Math.sin(t * 13) * 5;
    const jaw = Math.abs(Math.sin(t * 9)) * r * 0.34;
    // Afterimage trail of the body.
    for (let i = 1; i <= 3; i += 1) {
      g.fillStyle(0x2a1c4a, 0.4 - i * 0.11);
      g.fillEllipse(proj.x - dir * i * 34,
        proj.y + Math.sin(t * 13 - i * 1.4) * 6,
        r * (1.9 - i * 0.28), r * (1.5 - i * 0.22));
    }
    // Wispy tail streaming behind.
    g.fillStyle(0x2a1c4a, 0.85);
    g.fillTriangle(proj.x - dir * r * 0.7, proj.y - r * 0.42 + swim * 0.4,
      proj.x - dir * r * 0.7, proj.y + r * 0.42 + swim * 0.4,
      proj.x - dir * r * 1.9, proj.y + swim);
    g.fillStyle(0x3a2a66, 0.7);
    g.fillTriangle(proj.x - dir * r * 0.7, proj.y - r * 0.24 + swim * 0.4,
      proj.x - dir * r * 0.7, proj.y + r * 0.24 + swim * 0.4,
      proj.x - dir * r * 1.55, proj.y + swim);
    // Horned body.
    g.fillStyle(0x1c1633, 0.96);
    g.fillEllipse(proj.x, proj.y + swim * 0.3, r * 2.05, r * 1.62);
    g.fillStyle(0x2e2154, 0.95);
    g.fillEllipse(proj.x + dir * r * 0.18, proj.y - r * 0.16 + swim * 0.3,
      r * 1.55, r * 1.2);
    g.fillTriangle(proj.x - dir * r * 0.42, proj.y - r * 0.62,
      proj.x - dir * r * 0.78, proj.y - r * 1.24,
      proj.x - dir * r * 0.1, proj.y - r * 0.7);
    g.fillTriangle(proj.x + dir * r * 0.34, proj.y - r * 0.68,
      proj.x + dir * r * 0.52, proj.y - r * 1.3,
      proj.x + dir * r * 0.66, proj.y - r * 0.58);
    // Clawed arms paddling.
    for (const side of [-1, 1]) {
      const paddle = Math.sin(t * 13 + side * 2.2) * r * 0.3;
      g.lineStyle(r * 0.3, 0x1c1633, 0.95);
      g.beginPath();
      g.moveTo(proj.x + dir * r * 0.3, proj.y + side * r * 0.5);
      g.lineTo(proj.x + dir * r * 0.86,
        proj.y + side * (r * 0.86) + paddle);
      g.strokePath();
      for (let claw = -1; claw <= 1; claw += 1) {
        g.lineStyle(3, 0xe9dcff, 0.95);
        g.lineBetween(proj.x + dir * r * 0.86,
          proj.y + side * r * 0.86 + paddle + claw * 4,
          proj.x + dir * r * 1.18,
          proj.y + side * r * 0.86 + paddle + claw * 9);
      }
    }
    // One big eye locked on the prey.
    g.fillStyle(0xe9dcff, 0.98);
    g.fillEllipse(proj.x + dir * r * 0.42, proj.y - r * 0.3 + swim * 0.3,
      r * 0.66, r * 0.54);
    g.fillStyle(0x9b5ee8, 0.98);
    g.fillCircle(proj.x + dir * r * 0.52, proj.y - r * 0.3 + swim * 0.3,
      r * 0.2);
    g.fillStyle(0x1c0f33, 0.98);
    g.fillCircle(proj.x + dir * r * 0.56, proj.y - r * 0.3 + swim * 0.3,
      r * 0.1);
    g.fillStyle(0xffffff, 0.95);
    g.fillCircle(proj.x + dir * r * 0.6, proj.y - r * 0.38 + swim * 0.3,
      r * 0.055);
    // Snapping jaw with teeth.
    g.fillStyle(0x120a24, 0.97);
    g.fillTriangle(proj.x + dir * r * 0.44, proj.y + r * 0.08 - jaw * 0.4,
      proj.x + dir * r * 1.22, proj.y + r * 0.22,
      proj.x + dir * r * 0.4, proj.y + r * 0.34);
    g.fillTriangle(proj.x + dir * r * 0.44, proj.y + r * 0.52 + jaw,
      proj.x + dir * r * 1.16, proj.y + r * 0.3,
      proj.x + dir * r * 0.38, proj.y + r * 0.66);
    for (let i = 0; i < 4; i += 1) {
      const tx = proj.x + dir * r * (0.62 + i * 0.16);
      g.fillStyle(0xe9dcff, 0.95);
      g.fillTriangle(tx, proj.y + r * 0.16 - jaw * 0.3,
        tx + dir * r * 0.07, proj.y + r * 0.38,
        tx + dir * r * 0.14, proj.y + r * 0.16 - jaw * 0.3);
    }
    // Purple command ripple trailing from Kenjaku's hand.
    g.lineStyle(2.6, 0xc792ff, 0.55);
    g.strokeEllipse(proj.x - dir * r * 1.5, proj.y + swim, r * 0.9, r * 1.25);
  }

  /**
   * Kenjaku cast presentation, driven by authoritative stateTick:
   * U summoning ripple + spirit emerging, I multi-form spirit swarm
   * on separate trajectories, L anti-gravity field (rings, rising
   * debris, distortion), H spirits spiralling into the vortex
   * (bigger with 咒灵储备), G womb membrane closing, R stitch glow.
   * Pure presentation; pixelfx magic-circle accent stays in PixelFx.
   */
  drawKenjakuCast(g, fighters, timeMs) {
    const t = timeMs / 1000;
    for (const fighter of fighters || []) {
      if (fighter.characterId !== 'kenjaku') continue;
      if (fighter.state !== 'skill') continue;
      const f = fighter.facing;
      const groundY = ARENA.groundY;
      const tick = fighter.stateTick;
      const stock = (fighter.buffs?.statuses || [])
        .find((st) => st.statusId === 'spirit-stock')?.stackCount || 0;
      if (fighter.skillId === 'kenjaku-gravity-wave' && tick < 30) {
        // U: summoning ripple opens beside his raised hand and the
        // spirit claws its way out before the projectile takes over.
        const p = Math.min(1, tick / 12);
        const fade = tick > 20 ? 1 - (tick - 20) / 10 : 1;
        const cx = fighter.x + f * (52 + p * 44);
        const cy = fighter.y - 112 + Math.sin(t * 9) * 4;
        for (let ring = 0; ring < 3; ring += 1) {
          g.lineStyle(3.6 - ring, ring ? 0x9b5ee8 : 0xe9dcff,
            (0.9 - ring * 0.22) * fade);
          g.strokeEllipse(cx, cy, (30 + p * 66 + ring * 20) * 0.72,
            44 + p * 88 + ring * 26);
        }
        const emerge = Math.max(0, Math.min(1, (tick - 4) / 9));
        if (emerge > 0) {
          const ex = cx + f * emerge * 30;
          g.fillStyle(0x1c1633, 0.96 * fade);
          g.fillEllipse(ex, cy, 30 + emerge * 42, 26 + emerge * 34);
          g.fillTriangle(ex - f * 12, cy - 20 * emerge,
            ex - f * 24, cy - 40 * emerge, ex + f * 2, cy - 22 * emerge);
          g.fillStyle(0xe9dcff, fade);
          g.fillEllipse(ex + f * 12 * emerge, cy - 8,
            10 + emerge * 14, 8 + emerge * 11);
          g.fillStyle(0x9b5ee8, fade);
          g.fillCircle(ex + f * 15 * emerge, cy - 8, 2 + emerge * 4.4);
          g.lineStyle(4, 0x1c1633, 0.95 * fade);
          g.lineBetween(ex + f * 10, cy + 14, ex + f * 34, cy + 26);
          g.lineBetween(ex + f * 10, cy - 14, ex + f * 34, cy - 26);
          for (const side of [-1, 1]) {
            for (let claw = -1; claw <= 1; claw += 1) {
              g.lineStyle(2.6, 0xe9dcff, 0.95 * fade);
              g.lineBetween(ex + f * 34, cy + side * 26 + claw * 4,
                ex + f * 46, cy + side * 26 + claw * 9);
            }
          }
        }
        // Command threads from his fingertips to the ripple.
        for (let i = -1; i <= 1; i += 1) {
          g.lineStyle(2, 0xc792ff, 0.65 * fade);
          g.beginPath();
          g.moveTo(fighter.x + f * 40, fighter.y - 132 + i * 7);
          g.lineTo((fighter.x + cx) / 2 + f * 16,
            (fighter.y - 132 + cy) / 2 + i * 13 + Math.sin(t * 14 + i) * 5);
          g.lineTo(cx - f * 22, cy + i * 15);
          g.strokePath();
        }
      } else if (fighter.skillId === 'kenjaku-cursed-spirit'
        && tick >= 6 && tick < 44) {
        // I: swarm — five spirits of different forms converging on
        // separate curved trajectories into the melee zone, jaws
        // snapping. Count grows a little with stock.
        const p = Math.min(1, (tick - 6) / 9);
        const fade = tick > 34 ? 1 - (tick - 34) / 10 : 1;
        const count = 5 + Math.min(2, stock);
        for (let i = 0; i < count; i += 1) {
          const lane = i - (count - 1) / 2;
          const travel = Math.min(1, p * (0.82 + (i % 3) * 0.14));
          const sx = fighter.x - f * (30 + (i % 3) * 26);
          const sy = fighter.y - 92 + lane * 30;
          const ex = fighter.x + f * (118 + (i % 2) * 42);
          const ey = fighter.y - 100 + lane * 24
            + Math.sin(t * 17 + i * 2.3) * 8;
          const cx = sx + (ex - sx) * travel;
          const cy = sy + (ey - sy) * travel
            + Math.sin(travel * Math.PI) * lane * -17
            + Math.sin(t * 15 + i * 2.7) * 5;
          const scale = 0.62 + (i % 3) * 0.17;
          // Curved trail.
          g.lineStyle(5, 0x2a1c4a, 0.5 * fade);
          g.beginPath();
          for (let k = 0; k <= 7; k += 1) {
            const fr = (k / 7) * travel;
            const px = sx + (ex - sx) * fr;
            const py = sy + (ey - sy) * fr
              + Math.sin(fr * Math.PI) * lane * -17;
            if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
          }
          g.strokePath();
          // Body by form: blob / eel / mask / eyeball cycling.
          const form = i % 4;
          if (form === 1) { // eel
            g.lineStyle(11 * scale, 0x1c1633, 0.95 * fade);
            g.beginPath();
            for (let k = 0; k <= 7; k += 1) {
              const px = cx - f * (k / 7) * 52 * scale;
              const py = cy + Math.sin(t * 12 + k * 1.3 + i) * 8 * scale;
              if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
            }
            g.strokePath();
            g.fillStyle(0x2e2154, 0.96 * fade);
            g.fillEllipse(cx + f * 6, cy, 27 * scale, 21 * scale);
          } else if (form === 2) { // winged mask
            const flap = Math.sin(t * 16 + i * 2) * 8 * scale;
            g.fillStyle(0x2a1c4a, 0.92 * fade);
            g.fillTriangle(cx, cy, cx - 36 * scale, cy - 18 * scale - flap,
              cx - 27 * scale, cy + 10 * scale);
            g.fillTriangle(cx, cy, cx + 36 * scale, cy - 18 * scale - flap,
              cx + 27 * scale, cy + 10 * scale);
            g.fillStyle(0xe6ddf2, 0.97 * fade);
            g.fillEllipse(cx, cy, 25 * scale, 31 * scale);
            g.fillStyle(0x1c1633, 0.97 * fade);
            g.fillEllipse(cx - 5 * scale, cy - 3 * scale, 6 * scale, 9 * scale);
            g.fillEllipse(cx + 5 * scale, cy - 3 * scale, 6 * scale, 9 * scale);
          } else { // horned blob / eyeball
            g.fillStyle(form === 3 ? 0x241a42 : 0x1c1633, 0.96 * fade);
            g.fillEllipse(cx, cy, 42 * scale, 36 * scale);
            g.fillTriangle(cx - 13 * scale, cy - 12 * scale,
              cx - 21 * scale, cy - 29 * scale, cx - 4 * scale, cy - 15 * scale);
            g.fillTriangle(cx + 13 * scale, cy - 12 * scale,
              cx + 21 * scale, cy - 29 * scale, cx + 4 * scale, cy - 15 * scale);
            if (form === 3) {
              g.fillStyle(0xe9dcff, 0.97 * fade);
              g.fillEllipse(cx + f * 5 * scale, cy - 4 * scale,
                20 * scale, 16 * scale);
              g.fillStyle(0x9b5ee8, 0.97 * fade);
              g.fillCircle(cx + f * 8 * scale, cy - 4 * scale, 5.4 * scale);
            } else {
              g.fillStyle(0xc792ff, 0.97 * fade);
              g.fillCircle(cx - 6 * scale, cy - 4 * scale, 3.6 * scale);
              g.fillCircle(cx + 7 * scale, cy - 4 * scale, 3.6 * scale);
            }
          }
          // Snapping jaw at the front of every spirit.
          const jaw = Math.abs(Math.sin(t * 13 + i * 1.9)) * 8 * scale;
          g.fillStyle(0x120a24, 0.96 * fade);
          g.fillTriangle(cx + f * 13 * scale, cy + 3 * scale - jaw * 0.4,
            cx + f * 36 * scale, cy + 8 * scale,
            cx + f * 12 * scale, cy + 13 * scale);
          g.fillTriangle(cx + f * 13 * scale, cy + 15 * scale + jaw,
            cx + f * 34 * scale, cy + 10 * scale,
            cx + f * 11 * scale, cy + 20 * scale);
          for (let k = 0; k < 3; k += 1) {
            g.fillStyle(0xe9dcff, 0.95 * fade);
            const tx = cx + f * (19 + k * 6) * scale;
            g.fillTriangle(tx, cy + 6 * scale - jaw * 0.3,
              tx + f * 3 * scale, cy + 13 * scale,
              tx + f * 6 * scale, cy + 6 * scale - jaw * 0.3);
          }
        }
      } else if (fighter.skillId === 'kenjaku-uzumaki'
        && tick >= 8 && tick < 58) {
        // L: anti-gravity field — ground rings expand, debris and
        // dust rise and hang, distortion arcs bend upward. The
        // field is centred on him (AoE hitbox), so rings are his.
        const p = Math.min(1, (tick - 8) / 10);
        const fade = tick > 46 ? 1 - (tick - 46) / 12 : 1;
        for (let ring = 0; ring < 4; ring += 1) {
          const phase = (t * 0.85 + ring / 4) % 1;
          const rw = 36 + phase * 190;
          g.lineStyle(4.6 - ring * 0.7, ring % 2 ? 0x9b5ee8 : 0xe9dcff,
            (0.85 - phase * 0.55) * fade * p);
          g.strokeEllipse(fighter.x, groundY + 5 - phase * 26,
            rw * 2, rw * 0.36);
        }
        // Rising debris hanging in the field.
        for (let i = 0; i < 14; i += 1) {
          const phase = (t * (0.4 + (i % 3) * 0.13) + i / 14) % 1;
          const dx = fighter.x + Math.sin(i * 2.9) * (44 + (i % 4) * 38)
            + Math.sin(t * 3 + i * 1.7) * 8;
          const dy = groundY - 8 - phase * 168;
          const size = 4 + (i % 3) * 2.6;
          g.fillStyle(i % 3 === 0 ? 0xc792ff : 0x4a3a6e,
            (0.9 - phase * 0.55) * fade * p);
          g.fillTriangle(dx - size, dy + size * 0.7,
            dx + size * 0.4, dy - size, dx + size, dy + size * 0.8);
        }
        // Upward distortion columns at the field edge.
        for (const side of [-1, 1]) {
          for (let i = 0; i < 3; i += 1) {
            const bx = fighter.x + side * (86 + i * 42);
            g.lineStyle(3 - i * 0.6, 0xc792ff, (0.7 - i * 0.16) * fade * p);
            g.beginPath();
            for (let k = 0; k <= 8; k += 1) {
              const fr = k / 8;
              const px = bx + Math.sin(t * 9 + fr * 7 + i * 2 + side) * 9;
              const py = groundY - fr * (150 + i * 22);
              if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
            }
            g.strokePath();
          }
        }
        // Gravity core glow above his raised palm.
        const gx = fighter.x + f * 52;
        const gy = fighter.y - 168;
        g.fillStyle(0x9b5ee8, 0.16 * fade * p);
        g.fillCircle(gx, gy, 34 + Math.sin(t * 12) * 5);
        g.fillStyle(0xe9dcff, 0.85 * fade * p);
        g.fillCircle(gx, gy, 7);
        g.lineStyle(2.8, 0xc792ff, 0.8 * fade * p);
        g.beginPath();
        g.arc(gx, gy, 20, t * 7, t * 7 + 4.4, false);
        g.strokePath();
      } else if (fighter.skillId === 'kenjaku-gravity-collapse'
        && tick < 52) {
        // H: spirits spiral in from all around and compress into
        // the vortex between his palms; size follows 咒灵储备.
        const p = Math.min(1, tick / 30);
        const fade = tick > 42 ? 1 - (tick - 42) / 10 : 1;
        const cx = fighter.x + f * 62;
        const cy = fighter.y - 128;
        const coreR = (16 + p * 34) * (0.82 + stock * 0.11);
        // Inward spiral streams.
        for (let arm = 0; arm < 4; arm += 1) {
          g.lineStyle(5, 0x7a3fd8, 0.65 * fade);
          g.beginPath();
          for (let i = 0; i <= 18; i += 1) {
            const fr = i / 18;
            const ang = t * (3 + p * 6) + arm * (Math.PI / 2) + fr * 5.2;
            const rr = (1 - fr) * (190 - p * 70) + coreR;
            const px = cx + Math.cos(ang) * rr;
            const py = cy + Math.sin(ang) * rr * 0.78;
            if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
          }
          g.strokePath();
        }
        // Spirit faces riding the spiral inward.
        const faces = 5 + Math.min(3, stock);
        for (let i = 0; i < faces; i += 1) {
          const phase = (t * (0.5 + p * 0.7) + i / faces) % 1;
          const ang = i * 2.5 + t * (2.4 + p * 4) + phase * 4.6;
          const dist = (1 - phase) * 210 + coreR + 12;
          const fx = cx + Math.cos(ang) * dist;
          const fy = cy + Math.sin(ang) * dist * 0.74;
          const fs = 0.55 + phase * 0.5;
          g.fillStyle(0x1c1633, Math.sin(phase * Math.PI) * 0.95 * fade);
          g.fillEllipse(fx, fy, 34 * fs, 38 * fs);
          g.fillStyle(0xc792ff, Math.sin(phase * Math.PI) * fade);
          g.fillCircle(fx - 6 * fs, fy - 5 * fs, 3.4 * fs);
          g.fillCircle(fx + 6 * fs, fy - 5 * fs, 3.4 * fs);
          g.fillStyle(0x120a24, Math.sin(phase * Math.PI) * fade);
          g.fillEllipse(fx, fy + 8 * fs, 15 * fs, 11 * fs);
        }
        // Compressing core.
        g.fillStyle(0x2a0f4a, 0.34 * fade);
        g.fillCircle(cx, cy, coreR * 1.8);
        g.fillStyle(0x0d0518, 0.98 * fade);
        g.fillCircle(cx, cy, coreR);
        g.fillStyle(0x3a1c66, 0.95 * fade);
        g.fillCircle(cx - coreR * 0.18, cy - coreR * 0.14, coreR * 0.62);
        for (let ring = 0; ring < 3; ring += 1) {
          g.lineStyle(3.4 - ring * 0.7, ring ? 0x9b5ee8 : 0xe9dcff,
            (0.9 - ring * 0.2) * fade);
          g.beginPath();
          const start = t * (6 + ring * 2.6) * (ring % 2 ? -1 : 1);
          g.arc(cx, cy, coreR * (1.12 + ring * 0.24),
            start, start + 4.3, false);
          g.strokePath();
        }
        if (tick >= 28 && tick < 40) {
          g.lineStyle(5.5, 0xe9dcff, 0.9 * fade);
          g.strokeCircle(cx, cy, coreR + (tick - 28) * 17);
        }
        // Ground ring pulled toward him.
        g.lineStyle(4.4, 0x9b5ee8, 0.65 * fade);
        g.strokeEllipse(fighter.x, groundY + 5,
          110 + p * 190, 18 + p * 30);
      } else if (fighter.skillId === 'kenjaku-womb-profusion'
        && tick < 58) {
        // G: womb membrane sac swells behind him, umbilical spiral
        // winds out, spirit silhouettes press against the membrane
        // as the domain background takes over.
        const p = Math.min(1, tick / 38);
        const fade = tick > 50 ? 1 - (tick - 50) / 8 : 1;
        const cx = fighter.x - f * 16;
        const cy = fighter.y - 104;
        g.fillStyle(0x3a1c4e, (0.16 + p * 0.3) * fade);
        g.fillEllipse(cx, cy, 120 + p * 190, 170 + p * 150);
        g.fillStyle(0x5e2a72, (0.14 + p * 0.24) * fade);
        g.fillEllipse(cx, cy - 8, 88 + p * 138, 132 + p * 112);
        // Curled silhouette inside the sac, heartbeat pulse.
        const pulse = 1 + Math.sin(t * 6.4) * 0.07;
        g.fillStyle(0x1c0f2e, (0.5 + p * 0.4) * fade);
        g.fillEllipse(cx, cy + 6, (54 + p * 44) * pulse,
          (72 + p * 52) * pulse);
        g.fillCircle(cx + f * 16, cy - 26 - p * 18, (15 + p * 9) * pulse);
        // Umbilical spiral from the sac to his sign.
        g.lineStyle(5, 0xc792ff, 0.75 * fade);
        g.beginPath();
        for (let i = 0; i <= 20; i += 1) {
          const fr = i / 20;
          const px = cx + (fighter.x + f * 40 - cx) * fr
            + Math.sin(fr * 12 + t * 5) * 13 * Math.sin(fr * Math.PI);
          const py = cy + 30 + (fighter.y - 124 - cy - 30) * fr
            + Math.cos(fr * 12 + t * 5) * 9 * Math.sin(fr * Math.PI);
          if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.strokePath();
        // Spirit silhouettes orbiting the membrane.
        for (let i = 0; i < 6; i += 1) {
          const ang = t * 1.7 + (i / 6) * Math.PI * 2;
          const sx = cx + Math.cos(ang) * (78 + p * 96);
          const sy = cy + Math.sin(ang) * (96 + p * 82);
          g.fillStyle(0x1c1633, (0.55 + p * 0.4) * fade);
          g.fillEllipse(sx, sy, 34, 40);
          g.fillStyle(0xc792ff, 0.9 * fade);
          g.fillCircle(sx - 5, sy - 6, 3.2);
          g.fillCircle(sx + 6, sy - 6, 3.2);
          g.fillTriangle(sx - 8, sy + 16, sx + 8, sy + 16, sx, sy + 34);
        }
        // Steepled sign glow.
        const gx = fighter.x + f * 40;
        const gy = fighter.y - 124;
        g.fillStyle(0xc792ff, (0.16 + p * 0.26) * fade);
        g.fillCircle(gx, gy, 20 + p * 26);
        for (let i = -2; i <= 2; i += 1) {
          g.lineStyle(2.8, 0xe9dcff, (0.55 + p * 0.4) * fade);
          g.lineBetween(gx - 9 + i * 4.6, gy - 15, gx + 7 + i * 3.6, gy + 14);
          g.lineBetween(gx + 9 - i * 4.6, gy - 15, gx - 7 - i * 3.6, gy + 14);
        }
        g.lineStyle(4.6, 0x9b5ee8, 0.75 * fade);
        g.strokeEllipse(fighter.x, groundY + 5,
          100 + p * 300, 18 + p * 40);
      } else if (fighter.skillId === 'kenjaku-rct' && tick < 48) {
        // R: stitch line glows, spirit wisps knit him back together.
        const p = Math.min(1, tick / 24);
        const fade = tick > 40 ? 1 - (tick - 40) / 8 : 1;
        g.lineStyle(4.4, 0xc792ff, (0.4 + p * 0.55) * fade);
        g.lineBetween(fighter.x - 15, fighter.y - 158,
          fighter.x + 15, fighter.y - 158);
        for (let i = 0; i < 8; i += 1) {
          const phase = (t * 0.75 + i / 8) % 1;
          const wx = fighter.x + Math.sin(i * 2.8 + t * 2.2) * 42;
          const wy = fighter.y - 14 - phase * 140;
          g.fillStyle(0x2a1c4a, 0.75 * (1 - phase) * fade);
          g.fillEllipse(wx, wy, 22, 27);
          g.fillStyle(0xc792ff, 0.9 * (1 - phase) * fade);
          g.fillCircle(wx - 4, wy - 4, 2.8);
          g.fillCircle(wx + 4, wy - 4, 2.8);
        }
        g.lineStyle(3.6, 0xe9dcff, 0.7 * fade);
        g.strokeEllipse(fighter.x, groundY + 5,
          84 + p * 60, 16 + p * 12);
      }
    }
  }

  /**
   * Kashimo cast presentation, driven by authoritative stateTick:
   * U branching mark lightning from the staff tip, I charge orb
   * gathering at the tip, L crossing charge-release burst scaled by
   * stored stacks, H storm gathering overhead then the called bolt,
   * G Mythical Beast ignition burst. Pure presentation.
   */
  drawKashimoCast(g, fighters, timeMs) {
    const t = timeMs / 1000;
    for (const fighter of fighters || []) {
      if (fighter.characterId !== 'kashimo') continue;
      const f = fighter.facing;
      const groundY = ARENA.groundY;
      const charge = (fighter.buffs?.statuses || [])
        .find((s) => s.statusId === 'charge')?.stackCount || 0;
      // Passive charge visualisation: arcs orbiting him, count and
      // brightness follow the stack count (always on, any state).
      if (charge > 0 && fighter.state !== 'down' && fighter.state !== 'ko') {
        for (let i = 0; i < charge; i += 1) {
          const ang = t * 3.4 + (i / Math.max(1, charge)) * Math.PI * 2;
          const ox = fighter.x + Math.cos(ang) * 42;
          const oy = fighter.y - 84 + Math.sin(ang) * 62;
          g.fillStyle(0xffe14d, 0.3);
          g.fillCircle(ox, oy, 9);
          g.fillStyle(0xffffff, 0.9);
          g.fillCircle(ox, oy, 3);
          g.lineStyle(1.8, 0x9fe8ff, 0.65);
          g.beginPath();
          g.moveTo(ox, oy);
          g.lineTo(ox + Math.sin(t * 30 + i * 4) * 10, oy - 11);
          g.lineTo(ox + Math.cos(t * 26 + i * 3) * 8, oy - 19);
          g.strokePath();
        }
      }
      // Beast form skill overlay: while transformed, every other
      // skill cast crackles with a second layer of amber arcs and a
      // claw-rake flash — same hitboxes, louder presentation.
      const amber = amberForm(fighter);
      if (amber.amount > 0.5 && fighter.state === 'skill'
        && fighter.skillId !== 'kashimo-mythical-beast') {
        for (let i = 0; i < 8; i += 1) {
          const ang = t * 6 + (i / 8) * Math.PI * 2;
          const bx = fighter.x + Math.cos(ang) * 52;
          const by = fighter.y - 92 + Math.sin(ang) * 74;
          g.lineStyle(2.6, i % 2 ? 0xffb03c : 0xffe14d,
            0.75 * amber.amount);
          g.beginPath();
          g.moveTo(bx, by);
          g.lineTo(bx + Math.cos(ang) * 24, by + Math.sin(ang) * 20 - 8);
          g.lineTo(bx + Math.cos(ang) * 14, by + Math.sin(ang) * 12 + 5);
          g.lineTo(bx + Math.cos(ang) * 34, by + Math.sin(ang) * 28);
          g.strokePath();
        }
        g.fillStyle(0xffe14d, 0.1 * amber.amount);
        g.fillEllipse(fighter.x, fighter.y - 92, 132, 196);
      }
      if (fighter.state !== 'skill') continue;
      const tick = fighter.stateTick;
      if (fighter.skillId === 'kashimo-lightning-staff' && tick >= 6 && tick < 27) {
        // U: branching lightning leaps from the staff tip to brand
        // the enemy — main channel + forks, fading after the mark.
        const fade = tick > 18 ? 1 - (tick - 18) / 8 : 1;
        const sx = fighter.x + f * 128;
        const sy = fighter.y - 112;
        const ex = fighter.x + f * 196;
        const ey = fighter.y - 96;
        for (const [width, color, a] of [
          [9, 0x2e9fd8, 0.45], [5, 0xffe14d, 0.9], [2.4, 0xffffff, 0.98],
        ]) {
          g.lineStyle(width, color, a * fade);
          g.beginPath();
          const segs = 6;
          for (let i = 0; i <= segs; i += 1) {
            const px = sx + (ex - sx) * (i / segs);
            const py = sy + (ey - sy) * (i / segs)
              + Math.sin(t * 48 + i * 2.7) * 13 * Math.sin((i / segs) * Math.PI);
            if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
          }
          g.strokePath();
        }
        for (let i = 0; i < 4; i += 1) {
          const bx = sx + (ex - sx) * (0.3 + i * 0.18);
          const by = sy + (ey - sy) * (0.3 + i * 0.18);
          const side = i % 2 ? 1 : -1;
          g.lineStyle(2.4, i % 2 ? 0x9fe8ff : 0xffe14d, 0.85 * fade);
          g.beginPath();
          g.moveTo(bx, by);
          g.lineTo(bx + f * 22, by + side * 26);
          g.lineTo(bx + f * 14, by + side * 40);
          g.lineTo(bx + f * 30, by + side * 54);
          g.strokePath();
        }
        // Brand ring at the mark point.
        g.lineStyle(3.4, 0xffe14d, 0.9 * fade);
        g.strokeCircle(ex, ey, 17 + Math.sin(t * 22) * 3);
        g.fillStyle(0xffffff, 0.9 * fade);
        g.fillCircle(ex, ey, 4.4);
      } else if (fighter.skillId === 'kashimo-electric-discharge' && tick < 14) {
        // I: charge orb gathering at the staff tip before the whip.
        const p = Math.min(1, tick / 12);
        const cx = fighter.x - f * 52;
        const cy = fighter.y - 66;
        g.fillStyle(0xffe14d, 0.14 + p * 0.2);
        g.fillCircle(cx, cy, 16 + p * 26);
        g.fillStyle(0xffffff, 0.55 + p * 0.45);
        g.fillCircle(cx, cy, 5 + p * 9);
        for (let i = 0; i < 6; i += 1) {
          const ang = t * 9 + i * 1.05;
          const rr = 30 + p * 22;
          g.lineStyle(2.2, i % 2 ? 0x9fe8ff : 0xffe14d, 0.8);
          g.beginPath();
          g.moveTo(cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr * 0.8);
          g.lineTo(cx + Math.cos(ang) * rr * 0.45, cy + Math.sin(ang) * rr * 0.36);
          g.strokePath();
        }
      } else if (fighter.skillId === 'kashimo-thunder-dash' && tick >= 9 && tick < 42) {
        // L: stored charge erupts — crossing lightning burst whose
        // size follows the stacks he had banked (read before the
        // server consumes them on hit; min size at zero stacks).
        const p = Math.min(1, (tick - 9) / 8);
        const fade = tick > 30 ? 1 - (tick - 30) / 12 : 1;
        const scale = 0.75 + Math.max(charge, 1) * 0.16;
        const cx = fighter.x + f * 120;
        const cy = fighter.y - 84;
        g.fillStyle(0xffe14d, 0.07 * fade);
        g.fillEllipse(cx, cy, 275 * scale * p, 118 * scale * p);
        for (let i = 0; i < 5; i += 1) {
          const off = (i - 2) * 30 * scale;
          for (const [width, color, a] of [
            [8, 0x2e9fd8, 0.4], [4.4, 0xffe14d, 0.85], [2, 0xffffff, 0.95],
          ]) {
            g.lineStyle(width, color, a * fade);
            g.beginPath();
            const segs = 7;
            for (let s = 0; s <= segs; s += 1) {
              const px = fighter.x + f * (16 + 250 * scale * p * (s / segs));
              const py = cy + off * (1 - (s / segs) * 0.55)
                + Math.sin(t * 50 + s * 2.4 + i * 1.9) * 15
                * Math.sin((s / segs) * Math.PI);
              if (s === 0) g.moveTo(px, py); else g.lineTo(px, py);
            }
            g.strokePath();
          }
        }
        // Crossing vertical arcs through the burst centre.
        for (let i = 0; i < 3; i += 1) {
          const vx = cx + f * (i - 1) * 74 * scale;
          g.lineStyle(3.4, i % 2 ? 0x9fe8ff : 0xffe14d, 0.8 * fade);
          g.beginPath();
          const segs = 6;
          for (let s = 0; s <= segs; s += 1) {
            const py = cy - 78 * scale * p + 156 * scale * p * (s / segs);
            const px = vx + Math.sin(t * 46 + s * 2.8 + i * 2.2) * 13;
            if (s === 0) g.moveTo(px, py); else g.lineTo(px, py);
          }
          g.strokePath();
        }
        for (let i = 1; i <= 4; i += 1) {
          g.fillStyle(0xffe14d, 0.13 * fade / i);
          g.fillEllipse(fighter.x - f * i * 34, fighter.y - 84,
            54, 150 - i * 14);
        }
        g.lineStyle(4, 0xffe14d, 0.65 * fade);
        g.strokeEllipse(fighter.x + f * 60, groundY + 5,
          (140 + p * 300) * scale, 18 + p * 30);
      } else if (fighter.skillId === 'kashimo-lightning-strike' && tick < 34) {
        // H: storm gathering overhead — dark cloud band, arcs
        // converging on the raised staff tip, target ring ahead.
        const p = Math.min(1, tick / 28);
        const cx = fighter.x + f * 40;
        const cy = fighter.y - 252;
        g.fillStyle(0x23273a, 0.34 * p);
        g.fillEllipse(cx, cy - 26, 300 + p * 160, 54);
        g.fillStyle(0x171b2c, 0.4 * p);
        g.fillEllipse(cx - f * 60, cy - 14, 210 + p * 110, 42);
        g.fillEllipse(cx + f * 80, cy - 18, 190 + p * 100, 38);
        for (let i = 0; i < 8; i += 1) {
          const phase = (t * (1.1 + p) + i * 0.17) % 1;
          const sx = cx + Math.sin(i * 3.9) * (70 + p * 90);
          g.lineStyle(2.6, i % 2 ? 0x9fe8ff : 0xffe14d,
            0.85 * p * (1 - phase * 0.5));
          g.beginPath();
          g.moveTo(sx, cy - 8);
          g.lineTo(sx + Math.sin(t * 40 + i * 5) * 14, cy + 34 + phase * 60);
          g.lineTo(fighter.x + f * 58, fighter.y - 196 + phase * 30);
          g.strokePath();
        }
        g.fillStyle(0xffe14d, 0.16 + p * 0.24);
        g.fillCircle(fighter.x + f * 58, fighter.y - 198, 18 + p * 30);
        g.fillStyle(0xffffff, 0.5 + p * 0.5);
        g.fillCircle(fighter.x + f * 58, fighter.y - 198, 6 + p * 10);
        if (tick >= 26) {
          g.lineStyle(5, 0xffffff, 0.9);
          g.strokeCircle(fighter.x + f * 58, fighter.y - 198,
            30 + (tick - 26) * 18);
        }
      } else if (fighter.skillId === 'kashimo-mythical-beast' && tick >= 10) {
        // G transformation: charge gathers while the beast parts
        // sprout (horns -> mane -> shell -> claws -> wings -> tail,
        // see AmberForm), then at buff ignition (tick 24) the pillar
        // erupts with a roar shockwave ring.
        const p = Math.min(1, (tick - 10) / 14);
        const fade = tick > 40 ? Math.max(0, 1 - (tick - 40) / 8) : 1;
        if (tick >= 24 && tick < 42) {
          const rp = (tick - 24) / 18;
          g.lineStyle(7 * (1 - rp) + 2, 0xffe14d, 0.85 * (1 - rp));
          g.strokeEllipse(fighter.x, fighter.y - 92,
            70 + rp * 340, 60 + rp * 250);
          g.lineStyle(3.4, 0xffffff, 0.8 * (1 - rp));
          g.strokeEllipse(fighter.x, fighter.y - 92,
            46 + rp * 260, 40 + rp * 190);
          g.lineStyle(5, 0xffb03c, 0.7 * (1 - rp));
          g.strokeEllipse(fighter.x, groundY + 5,
            110 + rp * 420, 20 + rp * 52);
        }
        for (let layer = 0; layer < 3; layer += 1) {
          const w = 40 - layer * 11;
          const h = (150 + p * 130) * (0.92 + 0.08 * Math.sin(t * 19 + layer * 2));
          g.fillStyle([0x2e9fd8, 0xffe14d, 0xffffff][layer],
            (0.2 + layer * 0.13) * fade);
          g.beginPath();
          g.moveTo(fighter.x - w, groundY + 4);
          g.lineTo(fighter.x - w * 0.4, groundY - h * 0.6);
          g.lineTo(fighter.x + Math.sin(t * 16 + layer * 2) * 9, groundY - h);
          g.lineTo(fighter.x + w * 0.45, groundY - h * 0.6);
          g.lineTo(fighter.x + w, groundY + 4);
          g.closePath();
          g.fillPath();
        }
        g.lineStyle(5, 0xffe14d, 0.8 * fade);
        g.strokeEllipse(fighter.x, groundY + 5, 90 + p * 260, 18 + p * 36);
        g.lineStyle(2.6, 0x9fe8ff, 0.85 * fade);
        g.strokeEllipse(fighter.x, groundY + 5, 60 + p * 190, 13 + p * 26);
        for (let i = 0; i < 9; i += 1) {
          const ang = (i / 9) * Math.PI * 2 + t * 2.4;
          const rr = 34 + p * 86;
          const bx = fighter.x + Math.cos(ang) * rr;
          const by = fighter.y - 88 + Math.sin(ang) * rr * 0.82;
          g.lineStyle(2.4, i % 2 ? 0x9fe8ff : 0xffe14d, 0.9 * fade);
          g.beginPath();
          g.moveTo(bx, by);
          g.lineTo(bx + Math.cos(ang) * 20, by + Math.sin(ang) * 16 - 8);
          g.lineTo(bx + Math.cos(ang) * 12, by + Math.sin(ang) * 10 + 4);
          g.lineTo(bx + Math.cos(ang) * 32, by + Math.sin(ang) * 26);
          g.strokePath();
        }
      }
    }
  }

  /**
   * Jogo cast presentation, driven by authoritative stateTick:
   * U crater charge glow, I ground-crack warning then lava pillars,
   * L expanding multi-ring fire ring with lava traces, H summoning
   * ring overhead, G eruption column at the sign. Pure presentation;
   * hitboxes/damage are the server's, unchanged.
   */
  drawJogoCast(g, fighters, timeMs) {
    const t = timeMs / 1000;
    for (const fighter of fighters || []) {
      if (fighter.characterId !== 'jogo' || fighter.state !== 'skill') continue;
      const f = fighter.facing;
      const tick = fighter.stateTick;
      const groundY = ARENA.groundY;
      if (fighter.skillId === 'jogo-ember-insects' && tick < 14) {
        // Magma gathering in the crater before the launch thrust.
        const p = Math.min(1, tick / 12);
        const cx = fighter.x + f * (tick < 12 ? -6 : 16);
        const cy = fighter.y - 152;
        g.fillStyle(0xff6a1f, 0.1 + p * 0.16);
        g.fillCircle(cx, cy, 14 + p * 20);
        g.fillStyle(0xffd23c, 0.5 + p * 0.45);
        g.fillEllipse(cx, cy, (16 + p * 22) * (0.9 + 0.1 * Math.sin(t * 24)),
          8 + p * 10);
        for (let i = 0; i < 8; i += 1) {
          const phase = (t * 1.6 + i * 0.31) % 1;
          g.fillStyle(i % 2 ? 0xffb03c : 0xff7a1f, 0.95 * (1 - phase));
          g.fillCircle(cx + Math.sin(i * 4.3) * (8 + phase * 26),
            cy - phase * (34 + p * 30) + phase * phase * 18, 3 - phase * 1.4);
        }
      } else if (fighter.skillId === 'jogo-magma-fist') {
        // I 地底喷发: cracks race across the hit zone during startup,
        // then three lava pillars erupt through it.
        const zx = fighter.x + f * 126; // centre of the melee hitbox
        if (tick < 11) {
          const p = tick / 11;
          for (let i = -2; i <= 2; i += 1) {
            g.lineStyle(4.2, 0xff7a1f, 0.45 + p * 0.55);
            g.beginPath();
            g.moveTo(fighter.x + f * 40, groundY + 4);
            g.lineTo(zx + i * 30 * p, groundY + 6 + Math.abs(i) * 2);
            g.lineTo(zx + f * (30 + i * 22) * p, groundY + 10);
            g.strokePath();
          }
          g.fillStyle(0xff6a1f, 0.14 + p * 0.2);
          g.fillEllipse(zx, groundY + 6, 70 + p * 100, 14 + p * 9);
        } else if (tick < 34) {
          const p = Math.min(1, (tick - 11) / 5);
          const fade = tick > 26 ? 1 - (tick - 26) / 8 : 1;
          for (let i = -1; i <= 1; i += 1) {
            const px = zx + i * 52;
            const h = (150 - Math.abs(i) * 34) * p
              * (0.92 + 0.08 * Math.sin(t * 21 + i * 2.2));
            for (let layer = 0; layer < 3; layer += 1) {
              const w = (30 - Math.abs(i) * 6) - layer * 8;
              g.fillStyle([0xc93a08, 0xff7a1f, 0xffd23c][layer],
                (0.55 + layer * 0.18) * fade);
              g.beginPath();
              g.moveTo(px - w, groundY + 6);
              g.lineTo(px - w * 0.45, groundY - h * 0.62);
              g.lineTo(px + Math.sin(t * 15 + i * 3 + layer) * 6, groundY - h);
              g.lineTo(px + w * 0.5, groundY - h * 0.6);
              g.lineTo(px + w, groundY + 6);
              g.closePath();
              g.fillPath();
            }
            for (let d = 0; d < 4; d += 1) {
              const phase = (t * 1.9 + d * 0.27 + i * 0.4) % 1;
              g.fillStyle(0xffb03c, 0.9 * fade * (1 - phase));
              g.fillCircle(px + Math.sin(d * 4.1 + i) * 22,
                groundY - h * phase - phase * phase * -30, 3.4 - phase * 1.6);
            }
          }
          g.fillStyle(0xff6a1f, 0.3 * fade);
          g.fillEllipse(zx, groundY + 7, 190, 20);
        }
      } else if (fighter.skillId === 'jogo-volcano-eruption') {
        // L 火山环: layered rings expand from his feet while lava
        // traces keep burning on the ground after the burst.
        if (tick >= 13 && tick < 52) {
          const p = Math.min(1, (tick - 13) / 16);
          const fade = tick > 40 ? 1 - (tick - 40) / 12 : 1;
          for (let ring = 0; ring < 3; ring += 1) {
            const rp = Math.max(0, Math.min(1, p * 1.25 - ring * 0.16));
            if (rp <= 0) continue;
            g.lineStyle(11 - ring * 3, [0xc93a08, 0xff7a1f, 0xffd23c][ring],
              (0.75 - ring * 0.14) * fade * (1 - rp * 0.45));
            g.strokeEllipse(fighter.x, groundY + 4,
              90 + rp * 330, 20 + rp * 54);
          }
          // Flame tongues standing on the ring.
          for (let i = 0; i < 10; i += 1) {
            const ang = (i / 10) * Math.PI * 2 + t * 0.7;
            const rx = fighter.x + Math.cos(ang) * (50 + p * 158);
            const ry = groundY + 4 + Math.sin(ang) * (12 + p * 26);
            const h = (34 + 16 * Math.sin(t * 13 + i * 2.3)) * fade;
            g.fillStyle(i % 2 ? 0xff7a1f : 0xffb03c, 0.8 * fade);
            g.beginPath();
            g.moveTo(rx - 9, ry);
            g.lineTo(rx + Math.sin(t * 11 + i) * 5, ry - h);
            g.lineTo(rx + 9, ry);
            g.closePath();
            g.fillPath();
          }
        }
        if (tick >= 20 && tick < 75) {
          const fade = tick > 58 ? 1 - (tick - 58) / 17 : 1;
          for (let i = -3; i <= 3; i += 1) {
            g.fillStyle(0xff6a1f, 0.28 * fade * (0.7 + 0.3 * Math.sin(t * 6 + i * 1.8)));
            g.fillEllipse(fighter.x + i * 52, groundY + 8 + Math.abs(i) * 1.5,
              54 - Math.abs(i) * 5, 9);
            g.lineStyle(2.4, 0xffd23c, 0.55 * fade);
            g.beginPath();
            g.moveTo(fighter.x + i * 52 - 20, groundY + 8);
            g.lineTo(fighter.x + i * 52 + 4, groundY + 5);
            g.lineTo(fighter.x + i * 52 + 22, groundY + 9);
            g.strokePath();
          }
        }
      } else if (fighter.skillId === 'jogo-maximum-meteor' && tick < 36) {
        // H summoning: burning ring + falling embers overhead while he
        // holds his claws to the sky; the meteor itself is the
        // projectile model once launched.
        const p = Math.min(1, tick / 32);
        const cx = fighter.x + f * 30;
        const cy = fighter.y - 228;
        g.fillStyle(0xff6a1f, 0.07 + p * 0.11);
        g.fillCircle(cx, cy, 34 + p * 42);
        for (let ring = 0; ring < 2; ring += 1) {
          g.lineStyle(4 - ring, ring ? 0xffd23c : 0xff7a1f,
            0.55 + p * 0.4);
          g.beginPath();
          const start = t * (2.2 + ring * 1.4) * (ring ? -1 : 1);
          g.arc(cx, cy, 28 + p * 34 + ring * 13, start, start + 4.4, ring === 1);
          g.strokePath();
        }
        for (let i = 0; i < 12; i += 1) {
          const phase = (t * (0.7 + p) + i * 0.19) % 1;
          const ang = i * 2.4 + t * 1.8;
          const rr = (30 + p * 46) * (1 - phase * 0.55);
          g.fillStyle(i % 2 ? 0xffb03c : 0xff7a1f, 0.9 * (1 - phase * 0.5));
          g.fillCircle(cx + Math.cos(ang) * rr,
            cy + Math.sin(ang) * rr * 0.62 + phase * 66, 3.4 - phase * 1.5);
        }
        if (tick >= 30) {
          g.lineStyle(6, 0xffe45e, 0.9);
          g.strokeCircle(cx, cy, 52 + (tick - 30) * 16);
        }
      } else if (fighter.skillId === 'jogo-coffin-iron-mountain' && tick < 46) {
        // G sign: eruption column behind him + lava ring at his feet
        // as the domain space takes over the background.
        const p = Math.min(1, tick / 38);
        const fade = tick > 40 ? 1 - (tick - 40) / 6 : 1;
        for (let layer = 0; layer < 3; layer += 1) {
          const w = 34 - layer * 9;
          const h = (120 + p * 130) * (0.92 + 0.08 * Math.sin(t * 15 + layer * 2));
          g.fillStyle([0xc93a08, 0xff7a1f, 0xffd23c][layer],
            (0.26 + layer * 0.12) * fade);
          g.beginPath();
          g.moveTo(fighter.x - f * 26 - w, groundY + 4);
          g.lineTo(fighter.x - f * 26 - w * 0.4, groundY - h * 0.62);
          g.lineTo(fighter.x - f * 26 + Math.sin(t * 12 + layer) * 8, groundY - h);
          g.lineTo(fighter.x - f * 26 + w * 0.45, groundY - h * 0.6);
          g.lineTo(fighter.x - f * 26 + w, groundY + 4);
          g.closePath();
          g.fillPath();
        }
        g.lineStyle(5, 0xff7a1f, 0.8 * fade);
        g.strokeEllipse(fighter.x, groundY + 5, 90 + p * 230, 18 + p * 34);
        g.lineStyle(2.6, 0xffd23c, 0.85 * fade);
        g.strokeEllipse(fighter.x, groundY + 5, 60 + p * 170, 13 + p * 24);
      }
    }
  }

  /**
   * Yuta I 咒力冲击: a true blue-white crescent blade-wave model —
   * layered body (deep-blue glow rim, blue-white blade, white-hot
   * leading edge), pointed top/bottom horns, afterimage trail and
   * energy streaks. Flies edge-first; unlike Sukuna's red/black slash
   * arcs and Yuji's spinning blood blade it never rotates.
   */
  drawCrescentWave(g, proj, t) {
    const dir = proj.vx >= 0 ? 1 : -1;
    const r = proj.radius || 36;
    const pulse = 1 + Math.sin(t * 22) * 0.045;
    const R = r * 1.9 * pulse;
    // Crescent polygon: outer arc + offset inner arc meeting at horns.
    const pts = (cx, cy, rad) => {
      const out = [];
      const A = 1.35;
      for (let i = 0; i <= 22; i += 1) {
        const a = -A + (i / 22) * A * 2;
        out.push({ x: cx + dir * Math.cos(a) * rad, y: cy + Math.sin(a) * rad });
      }
      const cOff = -0.55 * rad;
      const r2 = 1.243 * rad;
      const B = Math.atan2(Math.sin(A), Math.cos(A) + 0.55);
      for (let i = 1; i < 22; i += 1) {
        const a = B - (i / 22) * B * 2;
        out.push({
          x: cx + dir * (cOff + Math.cos(a) * r2),
          y: cy + Math.sin(a) * r2,
        });
      }
      return out;
    };
    // Afterimage trail: shrinking ghost crescents behind the blade.
    for (let i = 8; i >= 1; i -= 1) {
      const gx = proj.x - dir * i * 27;
      const gy = proj.y + Math.sin(t * 16 + i * 1.4) * 4;
      g.fillStyle(i % 2 ? 0x3fa9f5 : 0x9fdcff, Math.max(0.05, 0.34 - i * 0.038));
      g.fillPoints(pts(gx, gy, R * (1 - i * 0.07)), true);
    }
    // Energy streaks streaming off the horns and the spine.
    for (const [oy, len, w] of [[-0.92, 96, 3.4], [0.92, 96, 3.4], [0, 130, 4.6]]) {
      const sy = proj.y + oy * R;
      const sx = proj.x + dir * R * (oy === 0 ? 0.55 : 0.1);
      g.lineStyle(w, 0x9fdcff, 0.65);
      g.beginPath();
      g.moveTo(sx, sy);
      g.lineTo(sx - dir * len, sy + Math.sin(t * 24 + oy * 5) * 5);
      g.strokePath();
      g.lineStyle(w * 0.45, 0xffffff, 0.85);
      g.beginPath();
      g.moveTo(sx, sy);
      g.lineTo(sx - dir * len * 0.62, sy);
      g.strokePath();
    }
    // Layered blade body: glow rim -> blue-white body -> pale core.
    g.fillStyle(0x1e6bff, 0.34);
    g.fillPoints(pts(proj.x, proj.y, R * 1.16), true);
    g.fillStyle(0x5db9f7, 0.92);
    g.fillPoints(pts(proj.x, proj.y, R), true);
    g.fillStyle(0xa8ddff, 0.95);
    g.fillPoints(pts(proj.x + dir * R * 0.10, proj.y, R * 0.84), true);
    g.fillStyle(0xeaf7ff, 0.97);
    g.fillPoints(pts(proj.x + dir * R * 0.22, proj.y, R * 0.62), true);
    // White-hot leading edge + horn glints.
    g.lineStyle(5, 0xffffff, 0.98);
    g.beginPath();
    g.arc(proj.x, proj.y, R, dir > 0 ? -1.35 : Math.PI - 1.35,
      dir > 0 ? 1.35 : Math.PI + 1.35, dir < 0);
    g.strokePath();
    g.lineStyle(2, 0xbfe9ff, 0.9);
    g.beginPath();
    g.arc(proj.x, proj.y, R * 0.8, dir > 0 ? -1.15 : Math.PI - 1.15,
      dir > 0 ? 1.15 : Math.PI + 1.15, dir < 0);
    g.strokePath();
    for (const s of [-1, 1]) {
      const hx = proj.x + dir * Math.cos(1.35) * R;
      const hy = proj.y + s * Math.sin(1.35) * R;
      g.fillStyle(0xffffff, 0.95);
      g.fillCircle(hx, hy, 3.6 + Math.sin(t * 26 + s) * 1.1);
      g.lineStyle(2, 0xd8f4ff, 0.8);
      g.lineBetween(hx - dir * 10, hy, hx + dir * 10, hy);
      g.lineBetween(hx, hy - 8, hx, hy + 8);
    }
    // Bright spine core where the cursed energy is densest.
    g.fillStyle(0xffffff, 0.9);
    g.fillEllipse(proj.x + dir * R * 0.66, proj.y, R * 0.34, R * 0.78);
  }

  /**
   * Yuji I 血刃 model: an organic spinning blood crescent — dark clotted
   * rim, deep-red body, fresh-blood edge, vein texture flowing through
   * the blade, droplet bumps on the rim and blood flung off the spin.
   * Deliberately unlike Yuta's clean blue-white crescent (which flies
   * edge-first and never rotates) and Sukuna's slash arcs.
   */
  #bloodCrescentPts(R) {
    const A = 1.45;
    const out = [];
    for (let i = 0; i <= 24; i += 1) {
      const a = -A + (i / 24) * A * 2;
      out.push({ x: Math.cos(a) * R, y: Math.sin(a) * R });
    }
    const cOff = -0.52 * R;
    const r2 = 1.225 * R;
    const B = Math.atan2(Math.sin(A), Math.cos(A) + 0.52);
    for (let i = 1; i < 24; i += 1) {
      const a = B - (i / 24) * B * 2;
      out.push({ x: cOff + Math.cos(a) * r2, y: Math.sin(a) * r2 });
    }
    return out;
  }

  /** One blood-blade body at (cx, cy), spun by `angle`, radius R. */
  #bloodBladeBody(g, cx, cy, R, angle, alpha, t) {
    g.save();
    g.translateCanvas(cx, cy);
    g.rotateCanvas(angle);
    // Layered body: clotted rim -> deep red -> fresh blood -> bright core.
    g.fillStyle(0x4d0614, alpha * 0.55);
    g.fillPoints(this.#bloodCrescentPts(R * 1.18), true);
    g.fillStyle(0x7d0d22, alpha * 0.97);
    g.fillPoints(this.#bloodCrescentPts(R), true);
    g.fillStyle(0xc2183a, alpha * 0.97);
    g.fillPoints(this.#bloodCrescentPts(R * 0.84).map(
      (p) => ({ x: p.x + R * 0.10, y: p.y })), true);
    g.fillStyle(0xe83a52, alpha * 0.95);
    g.fillPoints(this.#bloodCrescentPts(R * 0.60).map(
      (p) => ({ x: p.x + R * 0.24, y: p.y })), true);
    // Vein texture: dark vessels branching from the spine to the edge,
    // pulsing as blood flows through the blade.
    for (let i = 0; i < 5; i += 1) {
      const a = -1.05 + i * 0.52;
      const pulse = 0.55 + 0.35 * Math.sin(t * 13 + i * 1.9);
      g.lineStyle(2.6, 0x5e0a18, alpha * pulse);
      g.beginPath();
      g.moveTo(R * 0.18, Math.sin(a) * R * 0.24);
      g.lineTo(Math.cos(a) * R * 0.58, Math.sin(a) * R * 0.62);
      g.lineTo(Math.cos(a) * R * 0.88, Math.sin(a) * R * 0.9);
      g.strokePath();
      g.lineStyle(1.5, 0xff8a9a, alpha * pulse * 0.8);
      g.beginPath();
      g.moveTo(Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.54);
      g.lineTo(Math.cos(a + 0.24) * R * 0.8, Math.sin(a + 0.24) * R * 0.82);
      g.strokePath();
    }
    // Bright cutting edge + wet highlight.
    g.lineStyle(4.6, 0xff5a6e, alpha * 0.98);
    g.beginPath();
    g.arc(0, 0, R, -1.45, 1.45, false);
    g.strokePath();
    g.lineStyle(2, 0xffd3da, alpha * 0.95);
    g.beginPath();
    g.arc(0, 0, R * 0.97, -0.85, 0.35, false);
    g.strokePath();
    // Droplet bumps clinging to the rim, stretching with the spin.
    for (let i = 0; i < 6; i += 1) {
      const a = -1.3 + i * 0.52 + Math.sin(t * 17 + i * 2.3) * 0.05;
      const rr = R * (1.02 + 0.05 * Math.sin(t * 15 + i * 3.1));
      g.fillStyle(0xa8122e, alpha * 0.95);
      g.fillEllipse(Math.cos(a) * rr, Math.sin(a) * rr,
        R * 0.17, R * 0.11);
    }
    // Horn glints at the pointed tips.
    for (const s of [-1, 1]) {
      g.fillStyle(0xffe3e8, alpha * 0.95);
      g.fillCircle(Math.cos(1.45) * R, s * Math.sin(1.45) * R,
        3 + Math.sin(t * 24 + s) * 0.9);
    }
    g.restore();
  }

  drawBloodBlade(g, proj, t) {
    const dir = proj.vx >= 0 ? 1 : -1;
    const r = proj.radius || 28;
    const R = r * 1.75;
    const spin = t * 21 * dir;
    // Blood trail: droplets + pulsing detonate hint ring.
    for (let i = 1; i <= 7; i += 1) {
      const phase = (t * 2.2 + i / 7) % 1;
      g.fillStyle(i % 2 ? 0xd81f3e : 0x7d0d22, 0.85 * (1 - phase));
      g.fillCircle(proj.x - dir * phase * 190,
        proj.y + Math.sin(i * 2.7 + t * 12) * 16 + phase * 26,
        5.5 - phase * 3.5);
    }
    g.lineStyle(2.6, 0xff7a8a, 0.45 + 0.3 * Math.sin(t * 14));
    g.strokeCircle(proj.x, proj.y, R * 1.12);
    // Ghost crescents trailing behind, each rotated a step further back.
    for (let i = 5; i >= 1; i -= 1) {
      const gx = proj.x - dir * i * 27;
      const gy = proj.y + Math.sin(t * 16 + i * 1.5) * 4;
      g.save();
      g.translateCanvas(gx, gy);
      g.rotateCanvas(spin - dir * i * 0.85);
      g.fillStyle(0xa8122e, 0.30 - i * 0.05);
      g.fillPoints(this.#bloodCrescentPts(R * (1 - i * 0.07)), true);
      g.restore();
      // Blood droplets shed along the flight path.
      const drip = (t * 2.2 + i * 0.37) % 1;
      g.fillStyle(0xc2183a, 0.75 * (1 - drip));
      g.fillEllipse(gx - dir * 8, gy + 14 + drip * 34, 5, 8);
    }
    // Droplets flung off the spinning rim.
    for (let i = 0; i < 7; i += 1) {
      const phase = (t * 1.9 + i / 7) % 1;
      const a = spin + i * 2.4;
      const dist = R * (1.05 + phase * 0.85);
      g.fillStyle(0xd81f3e, 0.85 * (1 - phase));
      g.fillCircle(proj.x + Math.cos(a) * dist,
        proj.y + Math.sin(a) * dist + phase * 16, 3.2 - phase * 1.6);
    }
    this.#bloodBladeBody(g, proj.x, proj.y, R, spin, 1, t);
  }

  /**
   * Yuji I 凝血 (0.45s): blood seeps from the palm, threads of blood link
   * hand to blade, droplets stream in and the crescent grows at his
   * hand while spinning faster — interruptible, no armor. Anchored to
   * the same hand keyframes as the body pose.
   */
  /** 虎杖L吸附升龙: 拳压吸附线+锁定环（蓄力/飞行），飞行残影拖尾。 */
  drawYujiUppercutHoming(g, fighters, timeMs) {
    const t = timeMs / 1000;
    for (const fighter of fighters || []) {
      const homing = fighter.uppercutHoming;
      if (fighter.characterId !== 'yuji' || fighter.state !== 'skill'
        || fighter.skillId !== 'yuji-soul-punch' || !homing
        || homing.phase === 'rise') continue;
      const f = fighter.facing;
      const fistX = fighter.x + f * (homing.phase === 'fly' ? 62 : 18);
      const fistY = fighter.y - (homing.phase === 'fly' ? 92 : 58);
      const target = homing.targetSlot
        ? (fighters || []).find((x) => x.slot === homing.targetSlot) : null;
      const tx = target && homing.locked ? target.x : homing.aimX;
      const ty = (target && homing.locked ? target.y : homing.aimY) - 78;
      // Adsorption line: sagging dashed pressure thread fist -> target.
      const segs = 22;
      for (let i = 0; i < segs; i += 1) {
        if ((i + Math.floor(t * 18)) % 3 === 2) continue; // flowing dashes
        const k0 = i / segs; const k1 = (i + 0.72) / segs;
        const sag = Math.sin(k0 * Math.PI) * 26;
        const sag1 = Math.sin(k1 * Math.PI) * 26;
        g.lineStyle(i % 2 ? 2.2 : 3.4, i % 2 ? 0xffb03c : 0x33c8ff,
          homing.locked ? 0.85 : 0.4);
        g.lineBetween(
          fistX + (tx - fistX) * k0, fistY + (ty - fistY) * k0 + sag,
          fistX + (tx - fistX) * k1, fistY + (ty - fistY) * k1 + sag1);
      }
      // Lock ring + crosshair on the target (spins, pulses).
      if (homing.locked) {
        const R = 52 + Math.sin(t * 14) * 6;
        g.lineStyle(3, 0xffb03c, 0.9);
        g.strokeCircle(tx, ty, R);
        g.lineStyle(2.4, 0x33c8ff, 0.85);
        for (let i = 0; i < 4; i += 1) {
          const a = t * 3.2 + i * Math.PI / 2;
          g.lineBetween(tx + Math.cos(a) * (R - 12), ty + Math.sin(a) * (R - 12),
            tx + Math.cos(a) * (R + 10), ty + Math.sin(a) * (R + 10));
        }
      }
      // Fist pressure glow.
      g.fillStyle(0x33c8ff, 0.22);
      g.fillCircle(fistX, fistY, homing.phase === 'fly' ? 30 : 20);
      g.fillStyle(0xffffff, 0.75);
      g.fillCircle(fistX, fistY, 7);
      // Flight afterimages: fading body streaks opposite velocity.
      if (homing.phase === 'fly') {
        const vx = fighter.vx || f * 14; const vy = fighter.vy || 0;
        for (let i = 1; i <= 4; i += 1) {
          const ax = fighter.x - vx * i * 1.6;
          const ay = fighter.y - vy * i * 1.6;
          g.fillStyle(i % 2 ? 0x33c8ff : 0xffb03c, 0.20 - i * 0.04);
          g.fillEllipse(ax, ay - 72, 44 - i * 6, 104 - i * 14);
          g.lineStyle(3, 0xbdf3ff, 0.5 - i * 0.1);
          g.lineBetween(ax - vx * 1.4, ay - 96, ax, ay - 96);
          g.lineBetween(ax - vx * 1.4, ay - 52, ax, ay - 52);
        }
      }
    }
  }

  drawYujiBloodCharge(g, fighters, timeMs) {
    const t = timeMs / 1000;
    for (const fighter of fighters || []) {
      if (fighter.characterId !== 'yuji' || fighter.state !== 'skill'
        || fighter.skillId !== 'yuji-blood-edge' || fighter.stateTick >= 27) {
        continue;
      }
      const f = fighter.facing;
      const tick = fighter.stateTick;
      const p = tick / 27;
      const hand = yujiBloodHand(tick);
      const flingAt = 52 * (27 / 60); // authored fling key, compressed
      const lean = tick < flingAt ? -13
        : -13 + ((tick - flingAt) / (27 - flingAt)) * 37;
      const shoulderX = fighter.x + f * (lean + 6);
      const shoulderY = fighter.y - 96;
      const hx = shoulderX + f * hand[0] * 0.95;
      const hy = shoulderY + hand[1] * 0.95;
      // Blade condenses beside the palm, offset along the throw side.
      const bx = hx - f * 14 + f * p * 6;
      const by = hy - 14 - p * 16;
      const R = 7 + Math.pow(p, 0.8) * 35;
      // Red pressure glow + ground blood pool creeping out.
      g.fillStyle(0xc2183a, 0.04 + p * 0.07);
      g.fillCircle(bx, by, R * 1.3);
      g.fillStyle(0x5e0a18, 0.35 + p * 0.3);
      g.fillEllipse(fighter.x + f * 8, fighter.y + 6, 56 + p * 96, 11 + p * 7);
      // Blood threads linking palm to blade, writhing as it forms.
      for (let i = 0; i < 3; i += 1) {
        g.lineStyle(2.6 - i * 0.5, i ? 0xa8122e : 0xe83a52, 0.85);
        g.beginPath();
        g.moveTo(hx, hy + (i - 1) * 5);
        g.lineTo((hx + bx) / 2 + Math.sin(t * 19 + i * 2.2) * 7,
          (hy + by) / 2 + (i - 1) * 9);
        g.lineTo(bx - f * R * 0.35, by + (i - 1) * R * 0.3);
        g.strokePath();
      }
      // Droplets streaming from the forearm/palm into the blade.
      for (let i = 0; i < 12; i += 1) {
        const phase = (t * (0.7 + p * 1.1) + i / 12) % 1;
        const sx = hx - f * (14 + (i % 4) * 11);
        const sy = hy + ((i * 29) % 25) - 12;
        const mx = sx + (bx - sx) * phase;
        const my = sy + (by - sy) * phase - Math.sin(phase * Math.PI) * 13;
        g.fillStyle(i % 3 ? 0xd81f3e : 0xff7a8a,
          Math.sin(phase * Math.PI) * 0.9);
        g.fillCircle(mx, my, 1.8 + phase * 2.4);
      }
      // Drips falling from the forming blade.
      for (let i = 0; i < 4; i += 1) {
        const phase = (t * 1.15 + i * 0.29) % 1;
        g.fillStyle(0xa8122e, 0.8 * (1 - phase));
        g.fillEllipse(bx + Math.sin(i * 2.7) * R * 0.6,
          by + R * 0.75 + phase * 52, 4.6, 7.5);
      }
      // The blade itself, spinning up as it condenses.
      const spin = t * (5 + p * 16) * f;
      this.#bloodBladeBody(g, bx, by, R, spin, 0.55 + p * 0.45, t);
      // Condense progress arc above the blade (reads at a glance).
      g.lineStyle(4, 0x4d0614, 0.8);
      g.beginPath();
      g.arc(bx, by - R - 12, 11, -Math.PI / 2, Math.PI * 1.5, false);
      g.strokePath();
      g.lineStyle(4, p >= 0.97 ? 0xffffff : 0xff5a6e, 0.98);
      g.beginPath();
      g.arc(bx, by - R - 12, 11, -Math.PI / 2,
        -Math.PI / 2 + p * Math.PI * 2, false);
      g.strokePath();
    }
  }

  /**
   * Yuta H「全部都是借口」charge: 2.5s of energy visibly gathering —
   * the purple orb grows at the blade tip, motes stream inward along
   * spiral paths, rings spin faster, ground pressure waves roll out
   * and a vignette deepens as the charge completes. Driven by the
   * authoritative stateTick, identical on both screens.
   */
  drawYutaCharge(g, fighters, timeMs) {
    const t = timeMs / 1000;
    for (const fighter of fighters || []) {
      if (fighter.characterId !== 'yuta' || fighter.state !== 'skill'
        || fighter.skillId !== 'yuta-pure-love' || fighter.stateTick >= 150) {
        continue;
      }
      const f = fighter.facing;
      const p = Math.min(1, fighter.stateTick / 150);
      const ease = Math.pow(p, 0.75);
      const ox = fighter.x + f * 46;
      const oy = fighter.y - 104;
      const orbR = 7 + ease * 29 + Math.sin(t * (10 + p * 22)) * (1 + p * 2.4);
      // Deepening vignette + purple wash as the charge builds.
      g.fillStyle(0x12041f, 0.06 + p * 0.20);
      g.fillRect(0, 0, ARENA.width, 40 + p * 72);
      g.fillRect(0, ARENA.height - 40 - p * 72, ARENA.width, 40 + p * 72);
      g.fillStyle(0x7a2bff, p * 0.07);
      g.fillRect(0, 0, ARENA.width, ARENA.height);
      // Ground pressure: expanding rings + dust lifted toward the orb.
      for (let i = 0; i < 3; i += 1) {
        const phase = (t * (0.55 + p * 0.9) + i / 3) % 1;
        g.lineStyle(3.4, 0x9b4dff, (0.55 - phase * 0.5) * (0.35 + p));
        g.strokeEllipse(fighter.x, fighter.y + 8,
          70 + phase * (200 + p * 190), 15 + phase * 34);
      }
      g.fillStyle(0x2a0a4a, 0.30 + p * 0.3);
      g.fillEllipse(fighter.x, fighter.y + 9, 130 + p * 130, 22 + p * 12);
      // Inward streaming motes on spiral paths (always gathering).
      const motes = 26;
      for (let i = 0; i < motes; i += 1) {
        const speed = 0.32 + p * 0.85;
        const phase = (t * speed + i / motes) % 1;
        const ang = i * 2.399 + t * (1.6 + p * 4.2) + phase * 3.4;
        const dist = (1 - phase) * (270 + (i % 5) * 34) + orbR * 0.8;
        const mx = ox + Math.cos(ang) * dist;
        const my = oy + Math.sin(ang) * dist * 0.72;
        const a = Math.sin(phase * Math.PI) * (0.35 + p * 0.6);
        g.fillStyle(i % 3 ? 0xc792ff : 0xffffff, a);
        g.fillCircle(mx, my, 1.8 + phase * 3.2);
        // Short streak pointing at the orb.
        g.lineStyle(2, 0x9b4dff, a * 0.8);
        g.lineBetween(mx, my,
          mx + (ox - mx) * 0.10, my + (oy - my) * 0.10);
      }
      // Energy streams from Rika / the ground into the orb.
      for (let i = 0; i < 4; i += 1) {
        const sx = fighter.x - f * (30 + i * 26);
        const sy = fighter.y - 40 - i * 34;
        g.lineStyle(2.6, 0xb26bff, 0.30 + p * 0.45);
        g.beginPath();
        g.moveTo(sx, sy);
        const midX = (sx + ox) / 2 + Math.sin(t * 9 + i * 2.1) * 22;
        const midY = (sy + oy) / 2 - 26 - p * 22;
        g.lineTo(midX, midY);
        g.lineTo(ox, oy);
        g.strokePath();
      }
      // Spinning containment rings, accelerating with the charge.
      for (let i = 0; i < 3; i += 1) {
        const rr = orbR * (1.45 + i * 0.34);
        const start = t * (3 + p * 11) * (i % 2 ? -1 : 1) + i * 2.1;
        g.lineStyle(3.6 - i * 0.7, i ? 0x9b4dff : 0xe6ccff, 0.85 - i * 0.18);
        g.beginPath();
        g.arc(ox, oy, rr, start, start + 3.9, false);
        g.strokePath();
      }
      // The orb itself: dark core, violet body, white-hot heart.
      g.fillStyle(0x7a2bff, 0.20 + p * 0.22);
      g.fillCircle(ox, oy, orbR * 1.85);
      g.fillStyle(0x2a0a4a, 0.97);
      g.fillCircle(ox, oy, orbR * 1.08);
      g.fillStyle(0x9b4dff, 0.96);
      g.fillCircle(ox, oy, orbR * 0.82);
      g.fillStyle(0xc792ff, 0.95);
      g.fillCircle(ox - f * orbR * 0.18, oy - orbR * 0.16, orbR * 0.52);
      g.fillStyle(0xffffff, 0.98);
      g.fillCircle(ox, oy, orbR * (0.20 + p * 0.16));
      // Crackling arcs on the orb surface late in the charge.
      if (p > 0.45) {
        for (let i = 0; i < 5; i += 1) {
          const a0 = t * 17 + i * 1.72;
          g.lineStyle(2.2, 0xe6ccff, 0.85);
          g.beginPath();
          g.moveTo(ox + Math.cos(a0) * orbR * 0.7, oy + Math.sin(a0) * orbR * 0.7);
          g.lineTo(ox + Math.cos(a0 + 0.7) * orbR * 1.24,
            oy + Math.sin(a0 + 0.7) * orbR * 1.24);
          g.lineTo(ox + Math.cos(a0 + 1.25) * orbR * 0.78,
            oy + Math.sin(a0 + 1.25) * orbR * 0.78);
          g.strokePath();
        }
      }
      // Charge progress arc above Yuta (reads at a glance).
      g.lineStyle(5, 0x2a0a4a, 0.75);
      g.beginPath();
      g.arc(fighter.x, fighter.y - 196, 30, -Math.PI / 2, Math.PI * 1.5, false);
      g.strokePath();
      g.lineStyle(5, p >= 0.98 ? 0xffffff : 0xc792ff, 0.98);
      g.beginPath();
      g.arc(fighter.x, fighter.y - 196, 30, -Math.PI / 2,
        -Math.PI / 2 + p * Math.PI * 2, false);
      g.strokePath();
    }
  }

  drawRika(g, fighter, timeMs, swingAt = 0) {
    // H「全部都是借口」: Rika fully manifests behind Yuta even without
    // the U summon active, a little larger than the follow form.
    const pureLove = fighter.characterId === 'yuta'
      && fighter.state === 'skill' && fighter.skillId === 'yuta-pure-love';
    const rika = fighter.buffs?.rika || (pureLove
      ? { x: fighter.x - fighter.facing * 58, y: fighter.y, ticks: 720 }
      : null);
    if (!rika) return;
    const t = timeMs / 1000;
    const bob = Math.sin(t * 3.2) * 4;
    const appear = pureLove && !fighter.buffs?.rika
      ? Math.min(1, (fighter.stateTick || 0) / 22)
      : Math.min(1, (720 - rika.ticks) / 26, rika.ticks / 40);
    // Sized to ~1.1x Yuta's height (was ~2.4x and blocked the screen);
    // H full manifestation ~1.2x. Server hit range is unchanged.
    const targetSc = pureLove ? 0.72 : 0.66;
    const sc = targetSc * (0.45 + appear * 0.55);
    const x = rika.x + fighter.facing * 16; const y = rika.y + bob;
    const f = fighter.facing;
    const swingAge = swingAt ? (timeMs - swingAt) / 1000 : 9;
    const swing = swingAge < 0.42 ? Math.sin((swingAge / 0.42) * Math.PI) : 0;
    g.fillStyle(0x7a2bff, 0.2 + Math.sin(t * 5) * 0.06);
    g.fillEllipse(x, y - 125 * sc, 255 * sc, 340 * sc);
    g.lineStyle(3, 0x9b4dff, 0.5 + 0.25 * Math.sin(t * 7));
    g.strokeEllipse(x, y - 125 * sc, 245 * sc, 330 * sc);
    // Black lower body tapering into a curling tail.
    g.fillStyle(0x0d0d14, 0.97);
    g.fillPoints([
      { x: x - 44 * sc, y: y - 118 * sc }, { x: x + 44 * sc, y: y - 118 * sc },
      { x: x + 30 * sc, y: y - 6 * sc }, { x: x - 6 * sc, y: y + 4 * sc },
      { x: x - 38 * sc, y: y - 30 * sc },
    ], true);
    g.lineStyle(9 * sc, 0x0d0d14, 0.95);
    g.beginPath();
    g.arc(x - f * 78 * sc, y - 46 * sc, 44 * sc,
      f > 0 ? 0.4 : Math.PI - 0.4, f > 0 ? 4.6 : Math.PI + 4.6, f < 0);
    g.strokePath();
    // White muscular torso, hunched forward.
    g.fillStyle(0xe9e6df, 0.98);
    g.fillPoints([
      { x: x - 52 * sc, y: y - 196 * sc }, { x: x + 54 * sc, y: y - 200 * sc },
      { x: x + 42 * sc, y: y - 112 * sc }, { x: x - 40 * sc, y: y - 110 * sc },
    ], true);
    g.fillStyle(0xcac4b8, 0.9);
    g.fillEllipse(x - 24 * sc, y - 176 * sc, 42 * sc, 30 * sc);
    g.fillEllipse(x + 26 * sc, y - 178 * sc, 42 * sc, 30 * sc);
    g.lineStyle(2.4, 0x9a948a, 0.85);
    g.lineBetween(x, y - 192 * sc, x, y - 122 * sc);
    g.lineBetween(x - 30 * sc, y - 150 * sc, x + 30 * sc, y - 150 * sc);
    g.lineBetween(x - 27 * sc, y - 132 * sc, x + 27 * sc, y - 132 * sc);
    // Long white arms with claws; front arm raises and claws on attack.
    const armSwing = (Math.sin(t * 4.4) * 12 + swing * 92) * (sc / 0.72);
    for (const s of [-1, 1]) {
      const lift = s === f ? armSwing : Math.sin(t * 4.4 + 2) * 9 * (sc / 0.72);
      const sx = x + s * 50 * sc; const sy = y - 188 * sc;
      const ex = x + s * 104 * sc; const ey = y - 118 * sc - lift * 0.5;
      const hx = x + s * 116 * sc; const hy = y - 34 * sc - lift;
      g.lineStyle(25 * sc, 0xe9e6df, 0.98);
      g.lineBetween(sx, sy, ex, ey);
      g.lineStyle(18 * sc, 0xded9cf, 0.98);
      g.lineBetween(ex, ey, hx, hy);
      g.fillStyle(0xe9e6df, 0.98);
      g.fillCircle(hx, hy, 15 * sc);
      g.fillStyle(0xf4f1ea, 0.98);
      for (let i = 0; i < 4; i += 1) {
        const cx = hx + (i - 1.5) * 10 * sc;
        g.fillTriangle(cx - 5 * sc, hy + 8 * sc, cx + 5 * sc, hy + 8 * sc,
          cx + s * 6 * sc, hy + 50 * sc);
        g.lineStyle(2.4, 0x9b4dff, 0.85);
        g.lineBetween(cx, hy + 10 * sc, cx + s * 6 * sc, hy + 50 * sc);
      }
    }
    // Elongated white mask head, no eyes, center seam.
    const hx2 = x + f * 8 * sc; const hy2 = y - 238 * sc;
    g.fillStyle(0xf0ede6, 0.99);
    g.fillEllipse(hx2, hy2, 62 * sc, 108 * sc);
    g.fillStyle(0xd8d3c8, 0.9);
    g.fillEllipse(hx2 + f * 14 * sc, hy2 + 8 * sc, 30 * sc, 88 * sc);
    g.lineStyle(2.6, 0x8f8a80, 0.9);
    g.lineBetween(hx2, hy2 - 50 * sc, hx2, hy2 + 48 * sc);
    // Wild white hair: wavy tentacle strands radiating out.
    for (let i = 0; i < 22; i += 1) {
      const ang = -Math.PI * 0.92 + (i / 21) * Math.PI * 1.05;
      const len = (86 + ((i * 37) % 52)) * sc;
      const sway = Math.sin(t * 3.6 + i * 1.35) * 13 * sc;
      const bx = hx2 + Math.cos(ang) * 26 * sc;
      const by = hy2 - 34 * sc + Math.sin(ang) * 30 * sc;
      const mx = bx + Math.cos(ang) * len * 0.55 + sway;
      const my = by + Math.sin(ang) * len * 0.55 - 16 * sc;
      const tx2 = bx + Math.cos(ang) * len + sway * 1.7;
      const ty2 = by + Math.sin(ang) * len + 22 * sc;
      g.lineStyle((7 - (i % 3)) * sc, i % 2 ? 0xf2efe8 : 0xdcd7cc, 0.97);
      g.beginPath();
      g.moveTo(bx, by);
      g.lineTo(mx, my);
      g.lineTo(tx2, ty2);
      g.strokePath();
    }
  }

  drawTojiCast(g, fighters, timeMs) {
    const t = timeMs / 1000;
    for (const fighter of fighters || []) {
      if (fighter.characterId !== 'toji') continue;
      if (fighter.state !== 'skill') continue;
      const f = fighter.facing;
      const tick = fighter.stateTick;
      const x = fighter.x; const y = fighter.y;
      if (fighter.skillId === 'toji-inverted-spear' && tick < 25) {
        // Dash streaks + spear glint along the lunge line.
        const p = Math.min(1, tick / 11);
        for (const [off, w, color, a] of [
          [-26, 8, 0x5a8ab0, 0.4], [-8, 5, 0xd7dde6, 0.85],
          [10, 3, 0xffffff, 0.95], [26, 6, 0x8fb8d8, 0.45],
        ]) {
          g.lineStyle(w, color, a * (1 - p * 0.5));
          g.lineBetween(x - f * (60 + p * 120), y - 96 + off,
            x + f * (90 + p * 60), y - 100 + off * 0.5);
        }
      } else if (fighter.skillId === 'toji-soul-split' && tick < 30) {
        // Iaido crescent + soul-crack ticks.
        const p = Math.min(1, Math.max(0, (tick - 8) / 8));
        if (p > 0) {
          for (const [radius, w, color, a] of [
            [150, 14, 0x3f6d94, 0.42], [141, 8, 0x9fd4ff, 0.78],
            [134, 3.2, 0xffffff, 0.97],
          ]) {
            g.lineStyle(w, color, a * (1 - p * 0.55));
            g.beginPath();
            const a0 = -0.85 + p * 1.0;
            if (f > 0) g.arc(x + f * 30, y - 94, radius, a0, a0 + 1.15, false);
            else g.arc(x - f * 30, y - 94, radius, Math.PI - a0, Math.PI - a0 - 1.15, true);
            g.strokePath();
          }
          for (let i = 0; i < 5; i += 1) {
            const sx = x + f * (70 + i * 26 + p * 30);
            g.lineStyle(2.4, 0x9fd4ff, 0.9 * (1 - p * 0.5));
            g.lineBetween(sx, y - 128 + i * 16, sx + f * 13, y - 112 + i * 16);
            g.lineBetween(sx + f * 13, y - 112 + i * 16, sx + f * 5, y - 98 + i * 16);
          }
        }
      } else if (fighter.skillId === 'toji-chain' && tick < 39) {
        // Chain links whipping across the full sweep width.
        const p = Math.min(1, Math.max(0, (tick - 10) / 10));
        if (p > 0) {
          for (let i = 0; i < 13; i += 1) {
            const k = i / 12;
            const lx = x + f * (36 + 310 * k * (0.3 + p * 0.7));
            const ly = y - 132 + k * 74 + Math.sin(t * 20 - i * 0.9) * 7;
            g.lineStyle(3.8, i % 2 ? 0x8a94a6 : 0xd7dde6,
              (0.95 - k * 0.25) * (1 - p * 0.35));
            g.strokeEllipse(lx, ly, 19, 11);
          }
          g.lineStyle(2.4, 0x5a8ab0, 0.55);
          g.lineBetween(x + f * 36, y - 126, x + f * 346, y - 62);
        }
      } else if (fighter.skillId === 'toji-hunt' && tick < 36) {
        // Muscles tense: pressure rings + steel-blue aura column.
        const p = Math.min(1, tick / 18);
        g.fillStyle(0x8fb8d8, 0.13 + p * 0.1);
        g.fillEllipse(x, y - 84, 130 + p * 50, 196 + p * 40);
        g.lineStyle(3.6, 0x8fb8d8, 0.75);
        g.strokeEllipse(x, y + 5, 120 + p * 150, 24 + p * 18);
        g.lineStyle(2.2, 0xeaf3fb, 0.8);
        g.strokeEllipse(x, y + 5, 84 + p * 100, 17 + p * 12);
        for (let i = 0; i < 7; i += 1) {
          const phase = (t * 1.4 + i / 7) % 1;
          g.fillStyle(0xd7dde6, 0.8 * (1 - phase));
          g.fillCircle(x + Math.sin(i * 3.1) * (44 + phase * 30),
            y - 8 - phase * 160, 3.2 - phase * 1.4);
        }
      } else if (fighter.skillId === 'toji-body' && tick < 38) {
        // 超常肉体: warm steel-blue recovery motes (not RCT green).
        for (let i = 0; i < 9; i += 1) {
          const phase = (t * 0.9 + i / 9) % 1;
          g.fillStyle(i % 3 ? 0x8fb8d8 : 0xffffff, 0.85 * (1 - phase));
          g.fillCircle(x + Math.sin(i * 2.7 + t * 2) * 42,
            y - 10 - phase * 150, 3.4 - phase * 1.6);
        }
        g.lineStyle(2.6, 0x8fb8d8, 0.6);
        g.strokeEllipse(x, y + 5, 112, 22);
      }
    }
  }

  drawNewcomerCast(g, fighters, timeMs) {
    const t = timeMs / 1000;
    for (const fighter of fighters || []) {
      if (!['nanami', 'maki', 'megumi', 'nobara', 'yuki', 'higuruma'].includes(fighter.characterId)) continue;
      if (fighter.state !== 'skill') continue;
      const f = fighter.facing;
      const tick = fighter.stateTick;
      const x = fighter.x; const y = fighter.y;
      const id = fighter.skillId;
      const arc = (radius, color, width, a0, a1, alpha) => {
        g.lineStyle(width, color, alpha);
        g.beginPath();
        if (f > 0) g.arc(x + f * 34, y - 94, radius, a0, a1, a1 < a0);
        else g.arc(x - f * 34, y - 94, radius, Math.PI - a0, Math.PI - a1, a1 > a0);
        g.strokePath();
      };
      if (id === 'nanami-blunt-sweep' && tick >= 9 && tick < 30) {
        const p = Math.min(1, (tick - 9) / 7);
        arc(196, 0x0a6e64, 16, -1.2 + p * 1.5, -0.2 + p * 1.5, 0.4);
        arc(186, 0x2fd4c4, 9, -1.2 + p * 1.5, -0.2 + p * 1.5, 0.8);
        arc(178, 0xeafffb, 3.4, -1.2 + p * 1.5, -0.2 + p * 1.5, 0.95);
      } else if (id === 'nanami-rubble' && tick < 34) {
        g.lineStyle(4, 0x2fd4c4, 0.75);
        g.lineBetween(x + f * 30, y - 60, x + f * 150, y + 4);
        g.lineStyle(3, 0xb89b6e, 0.8);
        g.strokeEllipse(x + f * 170, y + 6, 190, 30);
      } else if (id === 'nanami-tie-bind' && tick >= 11 && tick < 36) {
        const p = Math.min(1, (tick - 11) / 7);
        for (let i = 0; i < 7; i += 1) {
          const k = i / 6;
          const lx = x + f * (40 + 300 * k * p);
          const ly = y - 112 + Math.sin(k * 5.2 - t * 18) * 16;
          g.lineStyle(6, 0xa8b83a, 0.95);
          g.lineBetween(lx, ly, lx + f * 34 * p, ly + Math.sin(k * 5.2 + 1 - t * 18) * 10);
          g.fillStyle(0x5e6e1e, 0.95); g.fillCircle(lx, ly, 3);
        }
      } else if (['nanami-overtime-form', 'maki-asura', 'nobara-array', 'yuki-star-limit'].includes(id) && tick < 34) {
        const color = { 'nanami-overtime-form': 0x2fd4c4, 'maki-asura': 0x3fae6a,
          'nobara-array': 0xff8a4a, 'yuki-star-limit': 0xffd94d }[id];
        const p = Math.min(1, tick / 16);
        g.fillStyle(color, 0.12 + p * 0.1);
        g.fillEllipse(x, y - 86, 138 + p * 56, 202 + p * 42);
        g.lineStyle(3.8, color, 0.8);
        g.strokeEllipse(x, y + 5, 126 + p * 168, 25 + p * 19);
        for (let i = 0; i < 8; i += 1) {
          const phase = (t * 1.5 + i / 8) % 1;
          g.fillStyle(color, 0.85 * (1 - phase));
          g.fillCircle(x + Math.sin(i * 2.9) * (48 + phase * 34),
            y - 8 - phase * 168, 3.4 - phase * 1.5);
        }
      } else if (id === 'maki-soul-flash' && tick >= 6 && tick < 26) {
        const p = Math.min(1, (tick - 6) / 6);
        arc(168, 0x14532e, 14, -1 + p * 1.3, 0 + p * 1.3, 0.42);
        arc(158, 0x3fae6a, 8, -1 + p * 1.3, 0 + p * 1.3, 0.82);
        arc(150, 0xeafff2, 3.2, -1 + p * 1.3, 0 + p * 1.3, 0.96);
        g.lineStyle(4, 0xa8ffc8, 0.7);
        g.lineBetween(x - f * 150, y - 100, x + f * 150, y - 92);
      } else if (id === 'maki-playful-cloud' && tick >= 9 && tick < 62) {
        const phase = Math.floor((tick - 9) / 12);
        const p = ((tick - 9) % 12) / 12;
        arc(150 + phase * 14, 0x8a3324, 13, -2.2 + p * 3.2, -0.8 + p * 3.2, 0.45);
        arc(140 + phase * 14, 0xc65a3a, 7, -2.2 + p * 3.2, -0.8 + p * 3.2, 0.8);
        arc(132 + phase * 14, 0xffd9b0, 3, -2.2 + p * 3.2, -0.8 + p * 3.2, 0.95);
      } else if (id === 'maki-sky-step' && tick < 42) {
        for (let i = 1; i <= 4; i += 1) {
          g.fillStyle(0x3fae6a, 0.16 / i);
          g.fillEllipse(x - f * i * 30, y - 82 + i * 9, 54, 164);
        }
        g.lineStyle(3.4, 0xa8ffc8, 0.8);
        g.lineBetween(x - f * 90, y - 40, x + f * 80, y - 130);
      } else if (['megumi-divine-dog', 'megumi-nue', 'megumi-mahoraga',
        'megumi-shadow-garden', 'megumi-round-deer'].includes(id) && tick < 52) {
        const p = Math.min(1, tick / 20);
        g.fillStyle(0x0e1428, 0.55 + p * 0.3);
        g.fillEllipse(x + f * 70, y + 6, 170 + p * 170, 36);
        g.lineStyle(3.6, 0x5a7aff, 0.85);
        g.strokeEllipse(x + f * 70, y + 6, 196 + p * 190, 42);
        for (let i = 0; i < 8; i += 1) {
          const phase = (t * 1.2 + i / 8) % 1;
          g.fillStyle(0x5a7aff, 0.8 * (1 - phase));
          g.fillCircle(x + f * 70 + Math.sin(i * 3.3) * (60 + phase * 70),
            y - phase * 120, 3.6 - phase * 1.6);
        }
      } else if (id === 'megumi-max-elephant' && tick >= 13 && tick < 42) {
        for (let i = 0; i < 7; i += 1) {
          g.lineStyle(6 - (i % 3), i % 2 ? 0x57c8ff : 0xbfe9ff, 0.82);
          g.lineBetween(x + f * 70, y - 92 + (i - 3) * 17,
            x + f * (330 + (i % 3) * 46), y - 84 + (i - 3) * 30);
        }
        g.fillStyle(0xbfe9ff, 0.5);
        g.fillEllipse(x + f * 330, y - 84, 150, 190);
      } else if (id === 'nobara-nails' && tick >= 9 && tick < 28) {
        arc(128, 0xa83a1e, 12, -1.4, -0.2, 0.42);
        arc(119, 0xff8a4a, 7, -1.4, -0.2, 0.8);
      } else if (['nobara-hairpin', 'nobara-resonance', 'nobara-ult-resonance'].includes(id) && tick < 40) {
        const p = Math.min(1, tick / 15);
        g.fillStyle(0xd8b878, 0.95);
        g.fillCircle(x + f * 58, y - 122, 17);
        g.lineStyle(8, 0xb8944e, 0.95);
        g.lineBetween(x + f * 58, y - 106, x + f * 58, y - 52);
        g.lineBetween(x + f * 58 - 30, y - 88, x + f * 58 + 30, y - 88);
        g.lineStyle(3.4, 0xc8ccd4, 0.98);
        g.lineBetween(x + f * 66, y - 156, x + f * 58, y - 120);
        g.fillStyle(0xff8a4a, 0.95); g.fillCircle(x + f * 66, y - 158, 4.6);
        g.lineStyle(3.6, 0xff8a4a, 0.55 + p * 0.4);
        g.strokeEllipse(x + f * 58, y - 92, 90 + p * 130, 120 + p * 120);
      } else if (id === 'yuki-star-punch' && tick >= 8 && tick < 30) {
        for (const [off, w, color, a] of [[-24, 9, 0xa87a1e, 0.42],
          [0, 6, 0xffd94d, 0.88], [24, 4, 0xffffff, 0.95]]) {
          g.lineStyle(w, color, a);
          g.lineBetween(x - f * 130, y - 94 + off, x + f * 150, y - 90 + off * 0.4);
        }
        g.fillStyle(0xffd94d, 0.4); g.fillCircle(x + f * 92, y - 92, 34);
      } else if (id === 'yuki-garuda-bind' && tick >= 12 && tick < 38) {
        const p = Math.min(1, (tick - 12) / 8);
        for (let i = 0; i < 5; i += 1) {
          const k = i / 4;
          g.lineStyle(7, 0xd8cdb4, 0.92);
          g.strokeEllipse(x + f * (60 + 260 * k * p), y - 92 + Math.sin(k * 6 - t * 16) * 18,
            54, 30);
        }
      } else if (id === 'higuruma-gavel' && tick >= 10 && tick < 34) {
        // Giant gavel slam: gold shockwave rings + ground cracks.
        const p = Math.min(1, (tick - 10) / 6);
        g.lineStyle(6, 0xe8c85e, 0.85 * (1 - p * 0.4));
        g.strokeEllipse(x + f * 150, y + 6, 120 + p * 300, 24 + p * 34);
        g.lineStyle(3.4, 0xffffff, 0.9 * (1 - p * 0.4));
        g.strokeEllipse(x + f * 150, y + 6, 80 + p * 220, 17 + p * 24);
        for (let i = -2; i <= 2; i += 1) {
          if (!i) continue;
          g.lineStyle(3.2 - Math.abs(i) * 0.6, 0xe8c85e, 0.8);
          g.lineBetween(x + f * 150, y + 4,
            x + f * (150 + i * 62 * p), y + 10 + Math.abs(i) * 3);
        }
        arc(210, 0x8a6a1e, 14, -1.5 + p * 1.9, -0.5 + p * 1.9, 0.42);
        arc(198, 0xe8c85e, 8, -1.5 + p * 1.9, -0.5 + p * 1.9, 0.82);
      } else if (id === 'higuruma-evidence' && tick >= 8 && tick < 30) {
        arc(140, 0x8a6a1e, 11, -1.3, -0.2, 0.42);
        arc(131, 0xe8c85e, 6.4, -1.3, -0.2, 0.8);
        for (let i = 0; i < 5; i += 1) {
          const phase = (t * 1.6 + i / 5) % 1;
          g.fillStyle(0xf2ead8, 0.9 * (1 - phase));
          g.fillRect(x + f * (50 + phase * 90) - 8,
            y - 116 + Math.sin(i * 2.6 + t * 9) * 20 - 11, 16, 22);
        }
      } else if (id === 'higuruma-adjourn' && tick < 38) {
        const p = Math.min(1, tick / 14);
        g.lineStyle(4.4, 0xe8c85e, 0.85);
        g.strokeEllipse(x, y - 88, 120 + p * 150, 196 + p * 60);
        g.lineStyle(3, 0xffffff, 0.8);
        g.strokeEllipse(x, y + 5, 130 + p * 260, 26 + p * 26);
        for (let i = 0; i < 8; i += 1) {
          const phase = (t * 1.2 + i / 8) % 1;
          g.fillStyle(0xf2ead8, 0.85 * (1 - phase));
          g.fillRect(x + Math.sin(i * 2.8) * (52 + phase * 60) - 7,
            y - 16 - phase * 160 - 10, 14, 20);
        }
      } else if (id === 'higuruma-deadly-sentencing' && tick < 40) {
        // Pre-cinematic seal: scales beam + court ring closing in.
        const p = Math.min(1, tick / 22);
        g.lineStyle(4, 0xe8c85e, 0.9);
        g.lineBetween(x - 120 * p, y - 216, x + 120 * p, y - 216 + Math.sin(t * 6) * 12);
        for (const side of [-1, 1]) {
          g.fillStyle(0xc9a24d, 0.95);
          g.fillEllipse(x + side * 120 * p, y - 188, 52, 15);
        }
        g.lineStyle(3.6, 0xe8c85e, 0.7);
        g.strokeEllipse(x, y + 6, 180 + p * 320, 34 + p * 30);
      } else if (['maki-limit', 'yuki-rct', 'nanami-rct', 'higuruma-rct'].includes(id) && tick < 40) {
        const color = id === 'maki-limit' ? 0xa8ffc8 : 0x51ff9e;
        for (let i = 0; i < 9; i += 1) {
          const phase = (t * 0.95 + i / 9) % 1;
          g.fillStyle(color, 0.85 * (1 - phase));
          g.fillCircle(x + Math.sin(i * 2.7 + t * 2) * 44,
            y - 10 - phase * 156, 3.5 - phase * 1.6);
        }
        g.lineStyle(2.8, color, 0.65);
        g.strokeEllipse(x, y + 5, 118, 23);
      }
    }
  }

  drawBuffs(g, fighters, timeMs) {
    const t = timeMs / 1000;
    for (const fighter of fighters) {
      // Passives (always on): Gojo Six Eyes blue glow / Sukuna curse marks.
      if (fighter.characterId === 'gojo') {
        const pulse = 1 + Math.sin(t * 3.2) * 0.06;
        g.lineStyle(2, 0x57c8ff, 0.4);
        g.strokeEllipse(fighter.x, fighter.y - 6, 96 * pulse, 20 * pulse);
        g.fillStyle(0x9fdcff, 0.55 + Math.sin(t * 5) * 0.2);
        g.fillCircle(fighter.x + fighter.facing * 14, fighter.y - 138, 3.2);
      } else if (fighter.characterId === 'jogo') {
        // Jogo passive: lava cracks smouldering under his feet and
        // embers drifting up; both burn harder as heat stacks build.
        const heat = (fighter.buffs?.statuses || [])
          .find((st) => st.statusId === 'heat')?.stackCount || 0;
        const pulse = 1 + Math.sin(t * 3.4) * 0.06;
        g.lineStyle(2.6, 0xff7a1f, 0.34 + heat * 0.09);
        g.strokeEllipse(fighter.x, fighter.y + 5, 104 * pulse, 21 * pulse);
        for (let i = -2; i <= 2; i += 1) {
          g.lineStyle(2.2, 0xffb03c, 0.3 + heat * 0.1
            + 0.14 * Math.sin(t * 5 + i * 1.7));
          g.beginPath();
          g.moveTo(fighter.x + i * 9, fighter.y + 6);
          g.lineTo(fighter.x + i * 26, fighter.y + 9 + Math.abs(i));
          g.strokePath();
        }
        for (let i = 0; i < 4 + heat; i += 1) {
          const phase = (t * 0.42 + i / 7) % 1;
          g.fillStyle(i % 2 ? 0xffb03c : 0xff7a1f,
            (0.5 + heat * 0.08) * (1 - phase));
          g.fillCircle(fighter.x + Math.sin(i * 2.9 + t * 1.3) * 36,
            fighter.y - 12 - phase * 128, 2.7 - phase * 1.1);
        }
      } else if (fighter.characterId === 'kashimo') {
        // Kashimo passive: electric arcs skittering around his feet,
        // brighter with charge stacks, crackling in beast form.
        const charge = (fighter.buffs?.statuses || [])
          .find((st) => st.statusId === 'charge')?.stackCount || 0;
        const amber = amberForm(fighter);
        const beast = amber.amount > 0.3;
        const pulse = 1 + Math.sin(t * 4.2) * 0.06;
        g.lineStyle(beast ? 3.6 : 2.6, 0xffe14d,
          (beast ? 0.75 : 0.32) + charge * 0.09);
        g.strokeEllipse(fighter.x, fighter.y + 5,
          (100 + amber.amount * 34) * pulse, 20 * pulse);
        if (beast) {
          g.lineStyle(2, 0xffb03c, 0.55 * amber.amount);
          g.strokeEllipse(fighter.x, fighter.y + 5,
            76 * pulse, 15 * pulse);
        }
        // Dissolving: amber sparks shed off the shrinking form.
        if (amber.phase === 'dissolving') {
          for (let i = 0; i < 10; i += 1) {
            const phase = (t * 0.9 + i / 10) % 1;
            g.fillStyle(i % 2 ? 0xffb03c : 0xffe14d,
              0.85 * (1 - phase) * amber.amount);
            g.fillCircle(
              fighter.x + Math.sin(i * 3.7 + t * 2.2) * (26 + phase * 44),
              fighter.y - 30 - phase * 130, 3.2 - phase * 1.6);
          }
        }
        for (let i = -2; i <= 2; i += 1) {
          g.lineStyle(2.2, i % 2 ? 0x9fe8ff : 0xffe14d,
            (beast ? 0.8 : 0.3) + charge * 0.1
            + 0.16 * Math.sin(t * 9 + i * 2.1));
          g.beginPath();
          g.moveTo(fighter.x + i * 8, fighter.y + 5);
          g.lineTo(fighter.x + i * 22, fighter.y + 8);
          g.lineTo(fighter.x + i * 34, fighter.y + 5 + Math.abs(i));
          g.strokePath();
        }
      } else if (fighter.characterId === 'mahito') {
        // Mahito passive: soul membrane ring + stitch seams under
        // his feet, soul bubbles rising — all brighter as soul-form
        // stacks build and his body deforms further.
        const soul = (fighter.buffs?.statuses || [])
          .find((st) => st.statusId === 'soul-form')?.stackCount || 0;
        const pulse = 1 + Math.sin(t * 3.1) * 0.06;
        g.lineStyle(2.6, 0x8fd8d2, 0.34 + soul * 0.11);
        g.strokeEllipse(fighter.x, fighter.y + 5, 104 * pulse, 21 * pulse);
        g.lineStyle(1.8, 0xeafffb, 0.28 + soul * 0.09);
        g.strokeEllipse(fighter.x, fighter.y + 5, 78 * pulse, 16 * pulse);
        for (let i = -2; i <= 2; i += 1) {
          g.lineStyle(2.1, 0x8fd8d2,
            0.3 + soul * 0.1 + 0.12 * Math.sin(t * 6 + i * 1.8));
          g.beginPath();
          g.moveTo(fighter.x + i * 10, fighter.y + 3);
          g.lineTo(fighter.x + i * 27, fighter.y + 8 + Math.abs(i));
          g.strokePath();
          g.lineStyle(1.6, 0x6a5548, 0.7);
          g.lineBetween(fighter.x + i * 18 - 3, fighter.y + 2,
            fighter.x + i * 18 + 3, fighter.y + 9);
        }
        for (let i = 0; i < 3 + soul; i += 1) {
          const phase = (t * (0.36 + soul * 0.04) + i / 8) % 1;
          const bx = fighter.x + Math.sin(i * 2.9 + t * 1.4) * 38;
          const by = fighter.y - 14 - phase * 134;
          g.fillStyle(0x8fd8d2, (0.34 + soul * 0.07) * (1 - phase));
          g.fillCircle(bx, by, 3.4 + soul * 0.5);
          g.fillStyle(0xeafffb, 0.55 * (1 - phase));
          g.fillCircle(bx - 1.2, by - 0.8, 1);
          g.fillCircle(bx + 1.2, by - 0.8, 1);
        }
      } else if (fighter.characterId === 'kenjaku') {
        // Kenjaku passive: gravity ring under his feet and purple
        // motes drifting UP against gravity, brighter and denser
        // as 咒灵储备 stacks build (resident spirits orbit in the
        // character layer).
        const stock = (fighter.buffs?.statuses || [])
          .find((st) => st.statusId === 'spirit-stock')?.stackCount || 0;
        const pulse = 1 + Math.sin(t * 2.8) * 0.06;
        g.lineStyle(2.6, 0x9b5ee8, 0.36 + stock * 0.1);
        g.strokeEllipse(fighter.x, fighter.y + 5, 104 * pulse, 21 * pulse);
        g.lineStyle(1.8, 0xe9dcff, 0.3 + stock * 0.09);
        g.strokeEllipse(fighter.x, fighter.y + 5, 76 * pulse, 15 * pulse);
        for (let i = -2; i <= 2; i += 1) {
          g.lineStyle(2.1, 0xc792ff,
            0.32 + stock * 0.1 + 0.12 * Math.sin(t * 6 + i * 1.9));
          g.beginPath();
          g.moveTo(fighter.x + i * 10, fighter.y + 5);
          g.lineTo(fighter.x + i * 20, fighter.y - 12 - Math.abs(i) * 3);
          g.strokePath();
        }
        for (let i = 0; i < 3 + stock; i += 1) {
          const phase = (t * (0.36 + stock * 0.04) + i / 8) % 1;
          g.fillStyle(0xc792ff, (0.42 + stock * 0.08) * (1 - phase));
          g.fillCircle(fighter.x + Math.sin(i * 2.9 + t * 1.5) * 40,
            fighter.y - 12 - phase * 136, 3 + stock * 0.4);
        }
      } else if (fighter.characterId === 'toji') {
        // 天与咒缚 passive: quiet steel-blue ring; 狩猎 burns brighter
        // with speed streaks. No cursed energy — just pressure.
        const hunt = (fighter.buffs?.statuses || [])
          .some((s) => s.statusId === 'toji-hunt');
        const pulse = 1 + Math.sin(t * (hunt ? 7 : 3.4)) * 0.06;
        g.lineStyle(hunt ? 3.6 : 2.4, 0x8fb8d8, hunt ? 0.8 : 0.4);
        g.strokeEllipse(fighter.x, fighter.y + 5,
          (hunt ? 122 : 102) * pulse, 21 * pulse);
        g.lineStyle(1.8, 0xeaf3fb, hunt ? 0.65 : 0.3);
        g.strokeEllipse(fighter.x, fighter.y + 5, 76 * pulse, 15 * pulse);
        if (hunt) {
          for (let i = 0; i < 4; i += 1) {
            const ly = fighter.y - 34 - i * 30;
            g.lineStyle(2.6, 0x8fb8d8, 0.5 + 0.3 * Math.sin(t * 15 + i * 2));
            g.lineBetween(fighter.x - fighter.facing * (52 + i * 14), ly,
              fighter.x - fighter.facing * (96 + i * 18), ly + 4);
          }
        }
        if (fighter.buffs?.domainImmune) {
          // Domain cannot see him: dashed ward ring around the body.
          g.lineStyle(2.6, 0xeaf3fb, 0.75 + 0.25 * Math.sin(t * 8));
          for (let i = 0; i < 8; i += 1) {
            const a0 = (i / 8) * Math.PI * 2 + t * 1.6;
            g.beginPath();
            g.arc(fighter.x, fighter.y - 82, 74, a0, a0 + 0.42, false);
            g.strokePath();
          }
        }
      } else if (fighter.characterId === 'sukuna') {
        const pulse = 1 + Math.sin(t * 2.6) * 0.07;
        g.lineStyle(2.4, 0xff3355, 0.42);
        g.strokeEllipse(fighter.x, fighter.y - 6, 100 * pulse, 21 * pulse);
        g.lineStyle(1.6, 0x1a050c, 0.6);
        g.strokeEllipse(fighter.x, fighter.y - 6, 76 * pulse, 15 * pulse);
      }
      const statuses = fighter.buffs?.statuses || [];
      if (statuses.some((s) => s.statusId === 'cursed-fist')) {
        // Blue flame enchant: layered animated flame tongues on both
        // fists (not a circle), rising sparks, follows the fighter.
        const tt = timeMs / 1000;
        // Hand anchors per state so flames stay on the fists while
        // moving, jumping and attacking — not fixed to the body.
        const swing = fighter.state === 'run' ? Math.sin(tt * 13) * 30 : 0;
        const hands = fighter.state === 'skill'
          && fighter.skillId === 'yuji-cursed-fist'
          ? [[46, -104], [36, -96]] // knuckles clashed, flames ignite there
          : fighter.state === 'attack'
          ? [[64, -92], [10, -78]]
          : fighter.state === 'jump' || !fighter.grounded
            ? [[34, -122], [-20, -104]]
            : fighter.state === 'run'
              ? [[26 + swing * 0.6, -92], [-16 - swing * 0.6, -88]]
              : [[30, -94], [-14, -86]];
        for (const side of [-1, 1]) {
          const hand = hands[side === 1 ? 0 : 1];
          const hx = fighter.x + fighter.facing * hand[0];
          const hy = fighter.y + hand[1] + Math.sin(tt * 9 + side) * 4;
          for (let layer = 0; layer < 3; layer += 1) {
            const w = 13 - layer * 3.5;
            const h = 42 - layer * 9;
            const sway = Math.sin(tt * 14 + side * 2 + layer * 1.7) * 6;
            const color = [0x1e6bff, 0x33c8ff, 0xbdf3ff][layer];
            g.fillStyle(color, 0.55 + layer * 0.18);
            g.beginPath();
            g.moveTo(hx - w, hy + 8);
            g.lineTo(hx - w * 0.45 + sway * 0.4, hy - h * 0.55);
            g.lineTo(hx + sway, hy - h - Math.abs(Math.sin(tt * 11 + layer)) * 8);
            g.lineTo(hx + w * 0.5 + sway * 0.4, hy - h * 0.5);
            g.lineTo(hx + w, hy + 8);
            g.lineTo(hx, hy + 13);
            g.closePath();
            g.fillPath();
          }
          // Rising blue sparks (capped, deterministic positions).
          for (let i = 0; i < 4; i += 1) {
            const rise = (tt * 46 + i * 13 + side * 7) % 42;
            g.fillStyle(0x7fe3ff, 0.85 * (1 - rise / 42));
            g.fillCircle(hx + Math.sin(tt * 6 + i * 2.4) * 13, hy - 12 - rise, 2.6);
          }
        }
      }
      if (statuses.some((s) => s.statusId === 'bleed')) {
        // 流血: red droplets dripping off the body.
        for (let i = 0; i < 6; i += 1) {
          const dx = Math.sin(i * 2.7 + fighter.slot * 3) * 26;
          const drop = ((timeMs / 1000 * 90 + i * 23) % 70);
          g.fillStyle(0xd81f3e, 0.9 * (1 - drop / 70));
          g.fillCircle(fighter.x + dx, fighter.y - 120 + drop, 3.2);
          g.fillTriangle(fighter.x + dx - 2.4, fighter.y - 122 + drop,
            fighter.x + dx + 2.4, fighter.y - 122 + drop,
            fighter.x + dx, fighter.y - 132 + drop);
        }
      }
      if (statuses.some((s) => s.statusId === 'soul-wound')) {
        // 灵魂创伤: pale soul cracks crawling over the body.
        const flick = 0.65 + 0.35 * Math.sin(t * 13 + fighter.slot);
        for (let i = 0; i < 4; i += 1) {
          const cx = fighter.x + Math.sin(i * 2.4 + fighter.slot) * 24;
          const cy = fighter.y - 128 + i * 30;
          g.lineStyle(2.6, 0x9fd4ff, 0.9 * flick);
          g.lineBetween(cx, cy, cx + 13, cy + 15);
          g.lineBetween(cx + 13, cy + 15, cx + 4, cy + 29);
          g.lineStyle(1.8, 0xeaf3fb, 0.8 * flick);
          g.lineBetween(cx + 13, cy + 15, cx + 24, cy + 21);
        }
      }
      if (fighter.buffs?.infinity) {
        const pulse = 1 + Math.sin(t * 7) * 0.05;
        g.lineStyle(3, 0x66ccff, 0.8);
        g.strokeCircle(fighter.x, fighter.y - 70, 76 * pulse);
        g.lineStyle(1.5, 0xbfe9ff, 0.5);
        g.strokeCircle(fighter.x, fighter.y - 70, 64 * pulse);
        g.fillStyle(0x33aaff, 0.07);
        g.fillCircle(fighter.x, fighter.y - 70, 76 * pulse);
      }
      if (fighter.buffs?.passiveRegen) {
        // Sukuna passive RCT: very faint red motes drifting upward.
        for (let i = 0; i < 5; i += 1) {
          const phase = (t * 0.35 + i / 5) % 1;
          const x = fighter.x + Math.sin(i * 2.4 + t * 0.8) * 34;
          const y = fighter.y - phase * 130;
          g.fillStyle(0xff5577, 0.28 * (1 - phase));
          g.fillCircle(x, y, 2.6);
        }
      }
      if (fighter.buffs?.rctFx) {
        const pulse = 1 + Math.sin(t * 10) * 0.08;
        g.lineStyle(4, 0x51ff9e, 0.85);
        g.strokeCircle(fighter.x, fighter.y - 72, 72 * pulse);
        g.lineStyle(2, 0xffffff, 0.6);
        g.strokeCircle(fighter.x, fighter.y - 72, 56 * pulse);
        g.fillStyle(0x51ff9e, 0.1);
        g.fillCircle(fighter.x, fighter.y - 72, 72 * pulse);
        for (let i = 0; i < 8; i += 1) {
          const ang = (i / 8) * Math.PI * 2 + t * 3;
          g.fillStyle(0xa8ffc9, 0.8);
          g.fillCircle(fighter.x + Math.cos(ang) * 66 * pulse,
            fighter.y - 72 + Math.sin(ang) * 66 * pulse, 4);
        }
      }
      if (fighter.buffs?.awakening) {
        const color = fighter.characterId === 'sukuna' ? 0xff2244 : 0x33ccff;
        // Flame-like aura spikes
        g.fillStyle(color, 0.2);
        const points = [];
        for (let i = 0; i <= 12; i += 1) {
          const angle = (i / 12) * Math.PI;
          const radius = 62 + Math.sin(t * 13 + i * 1.7) * 20;
          points.push({
            x: fighter.x + Math.cos(angle) * radius,
            y: fighter.y - Math.sin(angle) * (radius + 52),
          });
        }
        points.push({ x: fighter.x + 58, y: fighter.y });
        points.push({ x: fighter.x - 58, y: fighter.y });
        g.fillPoints(points, true);
        if (fighter.characterId === 'gojo') {
          // Six Eyes: orbiting perception rings + glowing eyes.
          for (let i = 0; i < 3; i += 1) {
            const a = t * 2.4 + (i / 3) * Math.PI * 2;
            const ox = fighter.x + Math.cos(a) * 64;
            const oy = fighter.y - 86 + Math.sin(a) * 30;
            g.lineStyle(2.6, 0x9fe8ff, 0.85);
            g.strokeCircle(ox, oy, 11);
            g.fillStyle(0xffffff, 0.95);
            g.fillCircle(ox, oy, 3.4);
          }
          g.fillStyle(0x66d9ff, 0.85);
          g.fillCircle(fighter.x + fighter.facing * 8, fighter.y - 148, 5);
        } else {
          // True Form: red-black curse rings + ground crack glow.
          for (let i = 0; i < 2; i += 1) {
            const rr = 52 + ((t * 46 + i * 34) % 68);
            g.lineStyle(3.4, i ? 0x1a050c : 0xff2244, 0.75 * (1 - rr / 130));
            g.strokeEllipse(fighter.x, fighter.y + 4, rr * 2, rr * 0.42);
          }
          g.fillStyle(0xff3355, 0.5 + Math.sin(t * 9) * 0.25);
          g.fillCircle(fighter.x + fighter.facing * 8, fighter.y - 148, 4.6);
          g.fillCircle(fighter.x + fighter.facing * 2, fighter.y - 138, 3.4);
        }
      }
    }
  }

  drawDomain(g, domain, timeMs) {
    if (!domain) return;
    if (domain.skillId === 'yuta-true-love') {
      this.drawYutaDomain(g, domain, timeMs);
      return;
    }
    // Manga domain texture: halftone dots + converging ink lines.
    const voidDomain = domain.skillId === 'gojo-unlimited-void';
    g.fillStyle(voidDomain ? 0xffffff : 0xff3355, 0.10);
    for (let y = 30; y < 620; y += 34) {
      for (let x = (y % 68 === 30 ? 24 : 58); x < ARENA.width; x += 68) g.fillCircle(x, y, 2.6);
    }
    g.lineStyle(2, voidDomain ? 0xbfe9ff : 0xff3355, 0.22);
    for (let i = 0; i < 24; i += 1) {
      const ang = (i / 24) * Math.PI * 2 + timeMs / 9000;
      g.lineBetween(640 + Math.cos(ang) * 210, 330 + Math.sin(ang) * 150,
        640 + Math.cos(ang) * 760, 330 + Math.sin(ang) * 520);
    }
    const t = timeMs / 1000;
    if (domain.skillId === 'sukuna-malevolent-shrine') {
      g.fillStyle(0x2a0208, 0.42);
      g.fillRect(0, 0, ARENA.width, ARENA.height);
      // Shrine silhouette
      const cx = ARENA.width / 2;
      g.fillStyle(0x12040a, 0.88);
      g.fillPoints([
        { x: cx - 300, y: 300 }, { x: cx, y: 196 }, { x: cx + 300, y: 300 },
        { x: cx + 240, y: 300 }, { x: cx, y: 238 }, { x: cx - 240, y: 300 },
      ], true);
      g.fillRect(cx - 210, 300, 26, 250);
      g.fillRect(cx + 184, 300, 26, 250);
      g.fillRect(cx - 90, 320, 180, 230);
      g.fillStyle(0xff3355, 0.5 + Math.sin(t * 5) * 0.2);
      g.fillCircle(cx - 34, 392, 11);
      g.fillCircle(cx + 34, 392, 11);
      // Random slash lines
      g.lineStyle(2.5, 0xffffff, 0.5);
      for (let i = 0; i < 7; i += 1) {
        const seed = Math.floor(t * 9) * 31 + i * 137;
        const x = (seed * 73) % ARENA.width;
        const y = 120 + ((seed * 41) % 420);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + 90, y + 46);
        g.strokePath();
      }
    } else if (domain.skillId === 'gojo-unlimited-void') {
      g.fillStyle(0x02021c, 0.55);
      g.fillRect(0, 0, ARENA.width, ARENA.height);
      // Stars
      for (let i = 0; i < 90; i += 1) {
        const x = (i * 173) % ARENA.width;
        const y = (i * 97) % 560;
        const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.4 + i));
        g.fillStyle(0xcfe9ff, twinkle);
        g.fillCircle(x, y, i % 7 === 0 ? 2.6 : 1.4);
      }
      // Concentric rings + great eye
      const cx = ARENA.width / 2;
      const cy = 300;
      for (let i = 0; i < 4; i += 1) {
        g.lineStyle(2, 0x66ccff, 0.34 - i * 0.06);
        g.strokeCircle(cx, cy, 90 + i * 62 + Math.sin(t * 2 + i) * 8);
      }
      g.fillStyle(0xeaf7ff, 0.92);
      g.fillEllipse(cx, cy, 190, 96);
      g.fillStyle(0x2288ff, 1);
      g.fillCircle(cx, cy, 40);
      g.fillStyle(0x02021c, 1);
      g.fillCircle(cx, cy, 17);
    }
  }
  // ---- Yuta domain: Authentic Mutual Love -------------------------------
  // An endless plain of planted katana under a cracked violet sky —
  // same grandeur tier as Unlimited Void, entirely Yuta's own imagery
  // (no starfield, no eye). Everything sits behind the fighters except
  // a few foreground blades at the screen edges. Layouts are seeded
  // constants computed once, so per-frame cost stays flat.

  #seed(i) {
    const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  /** One planted katana, hilt up. detail: 0 silhouette, 1 mid, 2 near. */
  #plantedKatana(g, x, groundY, h, tilt, detail, alpha, glint) {
    const bladeH = h * 0.72;
    const topX = x + tilt;
    const tsubaY = groundY - bladeH;
    const pommelY = groundY - h;
    const w = Math.max(1.6, h * 0.035);
    if (detail === 0) {
      g.lineStyle(w * 1.5, 0x39466b, alpha);
      g.lineBetween(x, groundY, topX, tsubaY);
      g.fillStyle(0x8a6d2f, alpha);
      g.fillEllipse(topX, tsubaY, w * 4.4, w * 1.7);
      g.lineStyle(w * 1.9, 0x1c2440, alpha);
      g.lineBetween(topX, tsubaY, topX + tilt * 0.25, pommelY);
      return;
    }
    // Tapered blade with bright edge and fuller (blood groove).
    g.fillStyle(detail === 2 ? 0xdfeaf6 : 0xb9cadd, alpha);
    g.fillPoints([
      { x: x - w, y: groundY }, { x: x + w, y: groundY },
      { x: topX + w * 0.82, y: tsubaY }, { x: topX - w * 0.82, y: tsubaY },
    ], true);
    g.fillStyle(0x8fb0cc, alpha * 0.85);
    g.fillPoints([
      { x: x - w, y: groundY }, { x: x - w * 0.15, y: groundY },
      { x: topX - w * 0.1, y: tsubaY }, { x: topX - w * 0.82, y: tsubaY },
    ], true);
    g.lineStyle(Math.max(1.2, w * 0.5), 0xffffff, alpha * glint);
    g.lineBetween(x + w * 0.55, groundY - 3, topX + w * 0.5, tsubaY + 3);
    g.lineStyle(Math.max(0.9, w * 0.32), 0x7e97b5, alpha * 0.9);
    g.lineBetween(x, groundY - 4, topX, tsubaY + 5);
    // Gold tsuba, wrapped handle with diamond cross-wrap, pommel cap.
    g.fillStyle(0xc9a24d, alpha);
    g.fillEllipse(topX, tsubaY - 2, w * 5.6, w * 2.1);
    g.fillStyle(0x8a6d2f, alpha);
    g.fillEllipse(topX, tsubaY - 1, w * 4.2, w * 1.4);
    const hx = topX + tilt * 0.25;
    g.lineStyle(w * 2.3, 0x232c47, alpha);
    g.lineBetween(topX, tsubaY - 3, hx, pommelY + 3);
    if (detail === 2) {
      g.lineStyle(Math.max(1, w * 0.42), 0x9fd4ff, alpha * 0.9);
      const wraps = 5;
      for (let i = 0; i < wraps; i += 1) {
        const k0 = i / wraps;
        const k1 = (i + 0.72) / wraps;
        const wx0 = topX + (hx - topX) * k0;
        const wy0 = (tsubaY - 5) + (pommelY + 5 - tsubaY) * k0;
        const wx1 = topX + (hx - topX) * k1;
        const wy1 = (tsubaY - 5) + (pommelY + 5 - tsubaY) * k1;
        g.lineBetween(wx0 - w * 1.05, wy0, wx1 + w * 1.05, wy1);
        g.lineBetween(wx0 + w * 1.05, wy0, wx1 - w * 1.05, wy1);
      }
    }
    g.fillStyle(0xc9a24d, alpha);
    g.fillCircle(hx, pommelY, w * 1.25);
    // Insertion crack + faint glow.
    g.lineStyle(1.6, 0x05070f, alpha * 0.85);
    g.lineBetween(x - w * 4.4, groundY + 2.5, x + w * 4.4, groundY + 2.5);
    g.lineBetween(x - w * 2.6, groundY + 5, x + w * 1.8, groundY + 4);
    g.fillStyle(0xbfe0ff, alpha * 0.30 * glint);
    g.fillEllipse(x, groundY - 1, w * 7, w * 2.4);
  }

  /** A katana floating in the sky, slowly turning. */
  #floatingKatana(g, x, y, len, ang, alpha, glint) {
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    const nx = -dy;
    const ny = dx;
    const tipX = x + dx * len * 0.62;
    const tipY = y + dy * len * 0.62;
    const tsubaX = x - dx * len * 0.18;
    const tsubaY = y - dy * len * 0.18;
    const pomX = x - dx * len * 0.46;
    const pomY = y - dy * len * 0.46;
    const w = len * 0.030;
    g.fillStyle(0xd7e6f5, alpha);
    g.fillPoints([
      { x: tsubaX + nx * w, y: tsubaY + ny * w },
      { x: tsubaX - nx * w, y: tsubaY - ny * w },
      { x: tipX, y: tipY },
    ], true);
    g.lineStyle(1.6, 0xffffff, alpha * glint);
    g.lineBetween(tsubaX + nx * w * 0.5, tsubaY + ny * w * 0.5,
      tipX - dx * 4, tipY - dy * 4);
    g.fillStyle(0xc9a24d, alpha);
    g.fillEllipse(tsubaX, tsubaY, w * 5.4, w * 2.2);
    g.lineStyle(w * 2.2, 0x232c47, alpha);
    g.lineBetween(tsubaX, tsubaY, pomX, pomY);
    g.fillStyle(0xc9a24d, alpha);
    g.fillCircle(pomX, pomY, w * 1.2);
    g.fillStyle(0xbfe0ff, alpha * 0.35 * glint);
    g.fillCircle(tipX, tipY, 4.5);
  }

  drawYutaDomain(g, domain, timeMs, cover = null) {
    const t = timeMs / 1000;
    const remaining = domain.remainingTicks ?? 480;
    const age = domain.ageTicks ?? Math.max(0, 480 - remaining);
    // Full-background mode: BattleScene drives the transition cover
    // and hides the map underneath, so the sky/floor are opaque.
    const a = cover === null
      ? Math.min(1, age / 42) * Math.min(1, remaining / 34)
      : Math.max(0, Math.min(1, cover));
    if (a <= 0.01) return;
    const W = ARENA.width;
    const H = ARENA.height;
    const gy = ARENA.groundY;

    // --- Sky: deep violet gradient bands, brighter at the horizon.
    const skyBands = [
      [0x07040f, 0], [0x0d0720, 90], [0x160b33, 190], [0x22104a, 300],
      [0x2e1660, 410], [0x3d1e78, 505], [0x4a268c, 570],
    ];
    for (let i = 0; i < skyBands.length; i += 1) {
      const [color, y0] = skyBands[i];
      const y1 = i + 1 < skyBands.length ? skyBands[i + 1][1] : gy;
      g.fillStyle(color, a);
      // v2.32.3 overscan: no black bars on zoom-out/ultrawide.
      g.fillRect(-1800, i === 0 ? -1000 : y0, W + 3600,
        (i === 0 ? y1 + 1000 : y1 - y0) + 1);
    }
    // Pale dawn-glow low on the horizon behind the sword plain.
    g.fillStyle(0xd9c8ff, 0.09 * a);
    g.fillEllipse(640, 520, 900, 330);
    g.fillStyle(0xe9defc, 0.10 * a);
    g.fillEllipse(640, 545, 620, 210);
    // Stars / light dust in the upper sky.
    for (let i = 0; i < 80; i += 1) {
      const x = this.#seed(i * 3 + 1) * W;
      const y = this.#seed(i * 3 + 2) * 430;
      const tw = 0.25 + 0.75 * Math.abs(Math.sin(t * 1.8 + i * 1.37));
      g.fillStyle(i % 5 ? 0xcdbcf5 : 0xffffff, a * tw * 0.8);
      g.fillCircle(x, y, i % 9 === 0 ? 2.3 : 1.25);
    }
    // Cracked light canopy: a jagged white rift across the sky with
    // branching fractures, slowly breathing.
    const riftPulse = 0.72 + Math.sin(t * 2.2) * 0.28;
    const rift = [];
    for (let i = 0; i <= 16; i += 1) {
      rift.push([
        (i / 16) * W,
        92 + Math.sin(i * 1.9) * 34 + (this.#seed(i + 400) - 0.5) * 44,
      ]);
    }
    for (const [w, color, alpha] of [
      [13, 0x7a4de0, 0.20], [6, 0xb79aff, 0.42], [2.6, 0xffffff, 0.9],
    ]) {
      g.lineStyle(w, color, alpha * a * riftPulse);
      g.beginPath();
      g.moveTo(rift[0][0], rift[0][1]);
      for (let i = 1; i < rift.length; i += 1) g.lineTo(rift[i][0], rift[i][1]);
      g.strokePath();
    }
    for (let i = 1; i < 16; i += 2) {
      const [x, y] = rift[i];
      const dirY = i % 4 === 1 ? 1 : -1;
      g.lineStyle(2, 0xd9c8ff, 0.55 * a * riftPulse);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (this.#seed(i + 500) - 0.5) * 90, y + dirY * (46 + this.#seed(i + 600) * 60));
      g.lineTo(x + (this.#seed(i + 700) - 0.5) * 150, y + dirY * (96 + this.#seed(i + 800) * 70));
      g.strokePath();
    }
    // Light pillars rising from the plain.
    for (const px of [215, 640, 1065]) {
      const sway = Math.sin(t * 0.9 + px) * 9;
      g.fillStyle(0xb79aff, 0.055 * a);
      g.fillPoints([
        { x: px - 46, y: gy }, { x: px + 46, y: gy },
        { x: px + 15 + sway, y: 120 }, { x: px - 15 + sway, y: 120 },
      ], true);
      g.fillStyle(0xe9defc, 0.07 * a);
      g.fillPoints([
        { x: px - 17, y: gy }, { x: px + 17, y: gy },
        { x: px + 5 + sway, y: 150 }, { x: px - 5 + sway, y: 150 },
      ], true);
    }
    // --- Colossal background katana silhouettes on the horizon.
    const giants = [
      [96, 470, -16], [318, 545, 10], [640, 610, -5], [958, 530, 14], [1188, 455, -12],
    ];
    for (const [x, h, tilt] of giants) {
      const topX = x + tilt;
      const tsubaY = gy - h * 0.74;
      g.fillStyle(0x140b2c, 0.92 * a);
      g.fillPoints([
        { x: x - h * 0.030, y: gy }, { x: x + h * 0.030, y: gy },
        { x: topX + h * 0.022, y: tsubaY }, { x: topX - h * 0.022, y: tsubaY },
      ], true);
      g.fillStyle(0x241447, 0.95 * a);
      g.fillEllipse(topX, tsubaY - 4, h * 0.17, h * 0.045);
      g.lineStyle(h * 0.052, 0x140b2c, 0.95 * a);
      g.lineBetween(topX, tsubaY - 6, topX + tilt * 0.3, gy - h);
      // Violet rim light down one edge.
      g.lineStyle(3, 0x9b6bff, 0.55 * a);
      g.lineBetween(x + h * 0.030, gy, topX + h * 0.022, tsubaY);
      g.lineStyle(2.2, 0xd9c8ff, 0.4 * a);
      g.lineBetween(topX + h * 0.02, tsubaY - 8, topX + tilt * 0.3 + h * 0.018, gy - h);
    }
    // Horizon glow band.
    g.fillStyle(0x8a5cf0, 0.20 * a);
    g.fillEllipse(640, gy - 6, 1420, 74);
    g.fillStyle(0xd9c8ff, 0.22 * a);
    g.fillEllipse(ARENA.width / 2, gy - 3, ARENA.width, 30);
    // --- Mirror ground below the fighting plane.
    g.fillStyle(0x0a0618, a);
    g.fillRect(-1800, gy, W + 3600, H - gy + 900);
    g.fillStyle(0x2e1660, 0.55 * a);
    g.fillRect(-1800, gy, W + 3600, 12);
    g.lineStyle(2.4, 0xd9c8ff, 0.65 * a);
    g.lineBetween(0, gy, W, gy);
    // Reflection streaks shimmering on the mirror.
    for (let i = 0; i < 46; i += 1) {
      const x = this.#seed(i * 7 + 11) * W;
      const len = 14 + this.#seed(i * 7 + 12) * 62;
      const y = gy + 8 + this.#seed(i * 7 + 13) * (H - gy - 20);
      const shimmer = 0.16 + 0.30 * Math.abs(Math.sin(t * 2.6 + i * 2.2));
      g.lineStyle(2.2, i % 4 ? 0x9b6bff : 0xe9defc, a * shimmer);
      g.lineBetween(x - len / 2, y, x + len / 2, y);
    }
    // --- The sword sea: far rows, mid rows, near row (seeded layout).
    const farA = a * Math.min(1, Math.max(0, (age - 6) / 30));
    for (let i = 0; i < 130; i += 1) {
      const x = 8 + this.#seed(i * 5 + 21) * (W - 16);
      const rowY = 548 + this.#seed(i * 5 + 22) * 52;
      const h = 30 + this.#seed(i * 5 + 23) * 46 + (rowY - 548) * 0.55;
      const tilt = (this.#seed(i * 5 + 24) - 0.5) * 13;
      this.#plantedKatana(g, x, rowY, h, tilt, 0, 0.75 * farA, 0.6);
    }
    const midA = a * Math.min(1, Math.max(0, (age - 14) / 30));
    for (let i = 0; i < 48; i += 1) {
      const x = 16 + this.#seed(i * 9 + 31) * (W - 32);
      const rowY = 596 + this.#seed(i * 9 + 32) * 26;
      const h = 74 + this.#seed(i * 9 + 33) * 74;
      const tilt = (this.#seed(i * 9 + 34) - 0.5) * 17;
      const glint = 0.45 + 0.55 * Math.abs(Math.sin(t * 3 + i * 1.71));
      this.#plantedKatana(g, x, rowY, h, tilt, 1, 0.92 * midA, glint);
    }
    const nearA = a * Math.min(1, Math.max(0, (age - 22) / 30));
    for (let i = 0; i < 20; i += 1) {
      const x = 26 + this.#seed(i * 13 + 41) * (W - 52);
      const h = 96 + this.#seed(i * 13 + 42) * 72;
      const tilt = (this.#seed(i * 13 + 43) - 0.5) * 20;
      const glint = 0.4 + 0.6 * Math.abs(Math.sin(t * 3.6 + i * 2.33));
      this.#plantedKatana(g, x, gy + 4, h, tilt, 2, 0.96 * nearA, glint);
    }
    // --- Floating katana slowly turning in the sky.
    for (let i = 0; i < 9; i += 1) {
      const x = 110 + this.#seed(i * 17 + 51) * (W - 220);
      const y = 168 + this.#seed(i * 17 + 52) * 270
        + Math.sin(t * 0.8 + i * 1.9) * 13;
      const len = 86 + this.#seed(i * 17 + 53) * 76;
      const ang = -0.9 + this.#seed(i * 17 + 54) * 1.8
        + Math.sin(t * 0.45 + i * 2.4) * 0.30;
      const glint = 0.45 + 0.55 * Math.abs(Math.sin(t * 2.8 + i * 2.9));
      this.#floatingKatana(g, x, y, len, ang, 0.9 * a, glint);
    }
    // --- Falling white petals / light dust.
    for (let i = 0; i < 42; i += 1) {
      const speed = 17 + this.#seed(i * 19 + 61) * 26;
      const y = ((this.#seed(i * 19 + 62) * 760 + t * speed) % 760) - 20;
      const x = this.#seed(i * 19 + 63) * W + Math.sin(t * 1.4 + i * 2.7) * 26;
      const rot = t * (1.2 + this.#seed(i * 19 + 64)) + i;
      const s = 3.4 + this.#seed(i * 19 + 65) * 4.6;
      g.fillStyle(i % 3 ? 0xf4efff : 0xcdbcf5, a * 0.75);
      g.fillEllipse(x, y, s * 2, s * (0.55 + 0.45 * Math.abs(Math.sin(rot))));
    }
    // --- Barrier shell: a vast violet dome rim.
    g.lineStyle(3, 0x9b6bff, 0.34 * a * (0.8 + Math.sin(t * 2.4) * 0.2));
    g.beginPath();
    g.arc(640, 660, 655, Math.PI * 1.04, Math.PI * 1.96, false);
    g.strokePath();
    g.lineStyle(1.6, 0xd9c8ff, 0.30 * a);
    g.beginPath();
    g.arc(640, 660, 628, Math.PI * 1.05, Math.PI * 1.95, false);
    g.strokePath();
    // --- Expansion shockwave while the domain unfolds.
    if (age < 52) {
      const k = age / 52;
      g.lineStyle(6 * (1 - k) + 1.5, 0xe9defc, (1 - k) * 0.85);
      g.strokeEllipse(640, gy - 40, 180 + k * 1240, 90 + k * 560);
      g.lineStyle(3.4, 0x9b6bff, (1 - k) * 0.8);
      g.strokeEllipse(640, gy - 40, 120 + k * 980, 60 + k * 440);
    }
  }

  /** Foreground edge blades for Yuta's domain (never cover fighters). */
  drawYutaDomainForeground(g, domain, timeMs, cover = null) {
    if (!domain || domain.skillId !== 'yuta-true-love') return;
    const t = timeMs / 1000;
    const remaining = domain.remainingTicks ?? 480;
    const age = domain.ageTicks ?? Math.max(0, 480 - remaining);
    const a = (cover === null
      ? Math.min(1, remaining / 34)
      : Math.max(0, Math.min(1, cover)))
      * Math.min(1, Math.max(0, (age - 26) / 34));
    if (a <= 0.01) return;
    const blades = [
      [26, 300, -14], [88, 216, 9], [150, 148, -7],
      [1254, 306, 13], [1192, 222, -9], [1130, 152, 7],
    ];
    blades.forEach(([x, h, tilt], i) => {
      const glint = 0.45 + 0.55 * Math.abs(Math.sin(t * 3.2 + i * 2.1));
      this.#plantedKatana(g, x, ARENA.height + 6, h, tilt, 2, 0.97 * a, glint);
    });
    // A few near petals drifting past the camera.
    for (let i = 0; i < 10; i += 1) {
      const speed = 30 + this.#seed(i * 23 + 71) * 34;
      const y = ((this.#seed(i * 23 + 72) * 780 + t * speed) % 780) - 30;
      const x = this.#seed(i * 23 + 73) * ARENA.width
        + Math.sin(t * 1.8 + i * 3.1) * 34;
      const s = 6 + this.#seed(i * 23 + 74) * 6;
      g.fillStyle(0xf4efff, a * 0.5);
      g.fillEllipse(x, y, s * 2, s * 0.62);
    }
  }
}
