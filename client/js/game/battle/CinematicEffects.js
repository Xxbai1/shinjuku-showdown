/**
 * CinematicEffects — reusable particle / shockwave system for the intro.
 * Particles have varied size, alpha, rotation and trajectories (streaks,
 * shards, motes, rings); emission is presentation-only and driven by
 * server intro state/events, so both clients see the same beats.
 */
export class CinematicEffects {
  constructor() {
    this.particles = [];
    this.rings = [];
  }

  clear() {
    this.particles = [];
    this.rings = [];
  }

  burst(x, y, { count = 24, color = 0xc77dff, speed = 6, size = 4,
    life = 0.9, gravity = 0.05, streak = false } = {}) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.9);
      if (this.particles.length > 400) this.particles.splice(0, this.particles.length - 400); this.particles.push({
        x, y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - 1.2,
        size: size * (0.5 + Math.random()),
        color: Array.isArray(color)
          ? color[Math.floor(Math.random() * color.length)] : color,
        life: 1,
        decay: (0.012 + Math.random() * 0.02) / life,
        gravity,
        rot: Math.random() * Math.PI,
        rotSpeed: (Math.random() - 0.5) * 0.3,
        streak,
      });
    }
  }

  /** Particles sucked toward a point (Blue gravity / fusion vortex). */
  vortex(cx, cy, { count = 3, color = 0x33aaff, radius = 170 } = {}) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const r = radius * (0.7 + Math.random() * 0.5);
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r * 0.8;
      if (this.particles.length > 400) this.particles.splice(0, this.particles.length - 400); this.particles.push({
        x, y,
        vx: (cx - x) * 0.045 + Math.cos(angle + Math.PI / 2) * 2.6,
        vy: (cy - y) * 0.045 + Math.sin(angle + Math.PI / 2) * 2.6,
        size: 2.4 + Math.random() * 3.4,
        color, life: 1, decay: 0.016 + Math.random() * 0.012,
        gravity: 0, rot: angle, rotSpeed: 0.12, streak: true,
      });
    }
  }

  /** Expanding shockwave ring. */
  ring(x, y, { color = 0xc77dff, maxRadius = 220, width = 7, speed = 9 } = {}) {
    this.rings.push({
      x, y, radius: 12, maxRadius, width, speed, color, life: 1,
    });
  }

  /** Rising dust/debris from the ground. */
  dust(x, y, { count = 10, color = 0xcbbfa8, spread = 130 } = {}) {
    for (let i = 0; i < count; i += 1) {
      if (this.particles.length > 400) this.particles.splice(0, this.particles.length - 400); this.particles.push({
        x: x + (Math.random() - 0.5) * spread,
        y: y - Math.random() * 8,
        vx: (Math.random() - 0.5) * 3.4,
        vy: -0.8 - Math.random() * 2.6,
        size: 3 + Math.random() * 7,
        color, life: 1, decay: 0.008 + Math.random() * 0.012,
        gravity: 0.035, rot: Math.random() * Math.PI,
        rotSpeed: (Math.random() - 0.5) * 0.16, streak: false,
      });
    }
  }

  update(g, timeScale = 1) {
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const r of this.rings) {
      r.radius += r.speed * timeScale;
      r.life = Math.max(0, 1 - r.radius / r.maxRadius);
      g.lineStyle(r.width * r.life + 1, r.color, 0.75 * r.life);
      g.beginPath();
      g.arc(r.x, r.y, r.radius, 0, Math.PI * 2, false);
      g.strokePath();
      g.lineStyle(2, 0xffffff, 0.5 * r.life);
      g.beginPath();
      g.arc(r.x, r.y, r.radius * 0.92, 0, Math.PI * 2, false);
      g.strokePath();
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const p of this.particles) {
      p.x += p.vx * timeScale;
      p.y += p.vy * timeScale;
      p.vy += p.gravity * timeScale;
      p.rot += p.rotSpeed * timeScale;
      p.life -= p.decay * timeScale;
      const alpha = Math.max(0, Math.min(1, p.life));
      if (p.streak) {
        g.lineStyle(Math.max(1, p.size * 0.55), p.color, alpha * 0.85);
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(p.x - p.vx * 3.2, p.y - p.vy * 3.2);
        g.strokePath();
      } else {
        const s = p.size * (0.5 + alpha * 0.5);
        const cos = Math.cos(p.rot);
        const sin = Math.sin(p.rot);
        g.fillStyle(p.color, alpha * 0.9);
        g.fillPoints([
          { x: p.x + cos * s, y: p.y + sin * s },
          { x: p.x - sin * s * 0.6, y: p.y + cos * s * 0.6 },
          { x: p.x - cos * s, y: p.y - sin * s },
          { x: p.x + sin * s * 0.6, y: p.y - cos * s * 0.6 },
        ], true);
      }
    }
  }
}
