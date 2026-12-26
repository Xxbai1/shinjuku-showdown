import { ARENA } from '/shared/combat.mjs';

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
        case 'slash-wave': {
          g.lineStyle(10, 0x1a050c, 0.85);
          g.beginPath();
          g.arc(proj.x, proj.y, 38, dir === 1 ? -1.25 : Math.PI - 1.25, dir === 1 ? 1.25 : Math.PI + 1.25, dir !== 1);
          g.strokePath();
          g.lineStyle(7, 0xffffff, 0.9);
          g.beginPath();
          g.arc(proj.x, proj.y, 34, dir === 1 ? -1.2 : Math.PI - 1.2,
            dir === 1 ? 1.2 : Math.PI + 1.2, dir !== 1);
          g.strokePath();
          g.lineStyle(3, 0xff3355, 0.85);
          g.beginPath();
          g.arc(proj.x - dir * 12, proj.y, 26, dir === 1 ? -1.1 : Math.PI - 1.1,
            dir === 1 ? 1.1 : Math.PI + 1.1, dir !== 1);
          g.strokePath();
          break;
        }
        case 'homing-slash': {
          // Rotating cross slash aligned to flight direction + trail.
          const angle = Math.atan2(proj.vy || 0, proj.vx || dir);
          for (let i = 1; i <= 4; i += 1) {
            g.lineStyle(4, 0xff3355, 0.34 - i * 0.07);
            g.beginPath();
            g.moveTo(proj.x - Math.cos(angle) * i * 22,
              proj.y - Math.sin(angle) * i * 22);
            g.lineTo(proj.x - Math.cos(angle) * (i * 22 + 16),
              proj.y - Math.sin(angle) * (i * 22 + 16));
            g.strokePath();
          }
          const spin = t * 14;
          for (const off of [0, Math.PI / 2]) {
            const a = angle + spin + off;
            g.lineStyle(9, 0x1a050c, 0.9);
            g.beginPath();
            g.moveTo(proj.x - Math.cos(a) * 34, proj.y - Math.sin(a) * 34);
            g.lineTo(proj.x + Math.cos(a) * 34, proj.y + Math.sin(a) * 34);
            g.strokePath();
            g.lineStyle(4.5, 0xffffff, 0.95);
            g.beginPath();
            g.moveTo(proj.x - Math.cos(a) * 30, proj.y - Math.sin(a) * 30);
            g.lineTo(proj.x + Math.cos(a) * 30, proj.y + Math.sin(a) * 30);
            g.strokePath();
          }
          g.fillStyle(0xff3355, 0.9);
          g.fillCircle(proj.x, proj.y, 6);
          break;
        }
        case 'fire-arrow': {
          const big = true;
          const r = proj.radius * (1 + Math.sin(t * 26) * 0.12);
          g.fillStyle(0xff5a1e, 0.32);
          g.fillCircle(proj.x, proj.y, r * 1.7);
          g.fillStyle(0xff8a2a, 0.85);
          g.fillCircle(proj.x, proj.y, r);
          g.fillStyle(0xffe45e, 0.95);
          g.fillCircle(proj.x, proj.y, r * 0.55);
          // flame trail
          for (let i = 1; i <= 4; i += 1) {
            g.fillStyle(0xff5a1e, 0.34 - i * 0.07);
            g.fillCircle(proj.x - dir * i * (big ? 30 : 20),
              proj.y + Math.sin(t * 20 + i) * 6, r * (1 - i * 0.16));
          }
          if (big) {
            g.lineStyle(5, 0xfff3b0, 0.95);
            g.beginPath();
            g.moveTo(proj.x - dir * 90, proj.y);
            g.lineTo(proj.x + dir * 54, proj.y);
            g.strokePath();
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
            const range = proj.effect === 'blue-orb' ? 230 : 200;
            g.lineStyle(2, color, 0.22 + Math.sin(t * 6) * 0.08);
            g.strokeCircle(proj.x, proj.y, range);
            if (proj.state === 'linger') {
              const frac = Math.max(0, Math.min(1, (proj.lingerTicks || 0) / 360));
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
        default:
          g.fillStyle(0xffffff, 0.9);
          g.fillCircle(proj.x, proj.y, proj.radius * 0.6);
      }
    }
  }

  drawBuffs(g, fighters, timeMs) {
    const t = timeMs / 1000;
    for (const fighter of fighters) {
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
}
