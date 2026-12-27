/**
 * MangaFX — shonen manga presentation layer (client-only).
 * Speed lines, halftone dots, ink bursts, B/W impact frames and
 * eye cut-in panels for ultimates/domains/awakenings. Event-driven,
 * pooled arrays, no gameplay effect; server stays authoritative.
 */
export class MangaFX {
  constructor() {
    this.items = []; // {kind, x,y,dir,color,life,decay,intensity,seed}
    this.cutIn = null; // {characterId,label,until,started}
    this.enabled = true;
  }

  #push(item) {
    if (!this.enabled) return;
    if (this.items.length > 90) this.items.splice(0, this.items.length - 90);
    if (this.items.length > 400) this.items.splice(0, this.items.length - 400); this.items.push({ life: 1, seed: Math.random() * 1000, ...item });
  }

  /** Radial manga speed lines converging on / bursting from a point. */
  speedLines(x, y, { color = 0xffffff, intensity = 1, inward = false } = {}) {
    this.#push({ kind: 'speed', x, y, color, intensity, inward, decay: 0.055 });
  }

  /** Black ink splatter burst (manga impact). */
  inkBurst(x, y, { intensity = 1 } = {}) {
    this.#push({ kind: 'ink', x, y, intensity, decay: 0.045 });
  }

  /** Brief black-and-white impact frame: white flash + black radial lines. */
  impactFrame(x, y, { intensity = 1 } = {}) {
    this.#push({ kind: 'impact', x, y, intensity, decay: 0.09 });
  }

  /** Diagonal panel split flash (heavy finisher / clash). */
  panelSplit(color = 0xffffff) {
    this.#push({ kind: 'split', x: 640, y: 360, color, decay: 0.05 });
  }

  /** Black Flash: red/black lightning + impact, scales with chain. */
  blackFlash(x, y, chain = 1, perfect = true) {
    if (!this.enabled) return;
    const power = Math.min(2.2, 0.9 + chain * 0.28) * (perfect ? 1.15 : 0.85);
    this.impactFrame(x, y, { intensity: power });
    this.inkBurst(x, y, { intensity: power });
    this.speedLines(x, y, { intensity: power, color: 0xff2244 });
    if (chain >= 3) this.panelSplit(0xff2244);
    if (chain >= 5) this.impactFrame(640, 360, { intensity: 1.6 });
    // Lightning bolts stored as short-lived items.
    for (let i = 0; i < Math.min(18, 8 + chain * 3); i += 1) {
      const angle = (i / Math.min(18, 8 + chain * 3)) * Math.PI * 2 + Math.random() * 0.6;
      this.#push({
        kind: 'bolt', x, y, angle, decay: 0.07,
        len: (90 + Math.random() * 130) * power,
        color: i % 2 ? 0xff2244 : 0x0a0a12,
      });
    }
    this.items = this.items.slice(-110);
  }

  /** Domain panel after the manga reference: diagonal split + bubble. */
  domainPanel(characterId) {
    if (!this.enabled) return;
    this.domainPanelState = { characterId, started: performance.now(), until: performance.now() + 1100 };
  }

  /** Eye close-up cut-in panel, manga style. ~0.85s, non-blocking. */
  showCutIn(characterId, label) {
    if (!this.enabled) return;
    this.cutIn = { characterId, label, started: performance.now(), until: performance.now() + 850 };
  }

  update() {
    for (const it of this.items) it.life -= it.decay;
    this.items = this.items.filter((it) => it.life > 0);
    if (this.cutIn && performance.now() > this.cutIn.until) this.cutIn = null;
  }

  draw(g, timeMs) {
    if (!this.enabled) return;
    for (const it of this.items) this.#drawItem(g, it, timeMs);
    if (this.cutIn) this.#drawCutIn(g, timeMs);
    if (this.domainPanelState) {
      if (performance.now() > this.domainPanelState.until) this.domainPanelState = null;
      else this.drawDomainPanelImpl(g);
    }
  }

  #drawItem(g, it, timeMs) {
    const a = Math.max(0, it.life);
    if (it.kind === 'speed') {
      const n = Math.round(26 * it.intensity);
      for (let i = 0; i < n; i += 1) {
        const ang = (i / n) * Math.PI * 2 + (it.seed % 1);
        const r0 = it.inward ? 300 - (1 - a) * 190 : 46 + (1 - a) * 130;
        const len = (60 + ((i * 37 + it.seed) % 90)) * it.intensity;
        const r1 = it.inward ? r0 - len : r0 + len;
        g.lineStyle(i % 4 === 0 ? 3.4 : 1.8, i % 5 === 0 ? 0x111111 : it.color, a * 0.85);
        g.lineBetween(it.x + Math.cos(ang) * r0, it.y + Math.sin(ang) * r0 * 0.72,
          it.x + Math.cos(ang) * r1, it.y + Math.sin(ang) * r1 * 0.72);
      }
    } else if (it.kind === 'ink') {
      const spread = (1 - a) * 120 * it.intensity + 24;
      for (let i = 0; i < 22; i += 1) {
        const ang = (i / 22) * Math.PI * 2 + it.seed;
        const d = spread * (0.45 + ((i * 53) % 10) / 14);
        g.fillStyle(0x0a0a12, a * 0.9);
        g.fillCircle(it.x + Math.cos(ang) * d, it.y + Math.sin(ang) * d * 0.75,
          (2 + (i % 4)) * a * it.intensity);
        g.lineStyle(2.4, 0x0a0a12, a * 0.8);
        g.lineBetween(it.x, it.y, it.x + Math.cos(ang) * d * 1.25, it.y + Math.sin(ang) * d * 0.94);
      }
    } else if (it.kind === 'impact') {
      // B/W manga impact: white burst disc + black radiating wedges.
      g.fillStyle(0xffffff, a * 0.55);
      g.fillCircle(it.x, it.y, 150 * it.intensity * (1.15 - a * 0.4));
      for (let i = 0; i < 18; i += 1) {
        const ang = (i / 18) * Math.PI * 2 + it.seed;
        const r = (170 + (i % 3) * 70) * it.intensity;
        g.fillStyle(0x0a0a12, a * 0.75);
        g.fillTriangle(it.x + Math.cos(ang) * 30, it.y + Math.sin(ang) * 22,
          it.x + Math.cos(ang + 0.07) * r, it.y + Math.sin(ang + 0.07) * r * 0.74,
          it.x + Math.cos(ang - 0.07) * r, it.y + Math.sin(ang - 0.07) * r * 0.74);
      }
    } else if (it.kind === 'bolt') {
      // Jagged lightning bolt radiating from impact.
      let px = it.x; let py = it.y;
      g.lineStyle(4.5, it.color, a);
      g.beginPath(); g.moveTo(px, py);
      for (let s = 1; s <= 4; s += 1) {
        const d = (it.len * s) / 4;
        const jitter = ((s * 37 + it.seed) % 41) - 20;
        px = it.x + Math.cos(it.angle) * d + Math.cos(it.angle + 1.57) * jitter;
        py = it.y + Math.sin(it.angle) * d * 0.8 + Math.sin(it.angle + 1.57) * jitter;
        g.lineTo(px, py);
      }
      g.strokePath();
      g.lineStyle(1.8, 0xffffff, a * 0.8);
      g.lineBetween(it.x, it.y, px, py);
    } else if (it.kind === 'split') {
      g.fillStyle(0x0a0a12, a * 0.5);
      g.fillTriangle(0, 0, 1280, 0, 1280, 180 + (1 - a) * 120);
      g.fillTriangle(0, 720, 0, 540 - (1 - a) * 120, 1280, 720);
      g.lineStyle(5, it.color, a);
      g.lineBetween(0, 560 - (1 - a) * 120, 1280, 160 + (1 - a) * 120);
      // Halftone dots along the split band.
      g.fillStyle(0xffffff, a * 0.5);
      for (let x = 40; x < 1280; x += 34) {
        const y = 560 - (x / 1280) * 400;
        g.fillCircle(x, y + 26, 3.2); g.fillCircle(x + 17, y + 44, 2.4);
      }
    }
  }

  #drawCutIn(g, timeMs) {
    const { characterId, label, started } = this.cutIn;
    const t = (performance.now() - started) / 850;
    const slide = Math.min(1, t * 4) * Math.min(1, (1 - t) * 5 + 0.2);
    // Per-character eye close-up: accent, iris, side, signature mark.
    const EYES = {
      gojo: { accent: 0x57c8ff, iris: 0x2e9bff, inner: 0x9fdcff, left: true },
      sukuna: { accent: 0xff3355, iris: 0xd81f3c, inner: 0xff7a90, second: true },
      yuji: { accent: 0xff7a59, iris: 0x6b3a1e, inner: 0xc98a4a, left: true },
      yuta: { accent: 0x9fe0ff, iris: 0x2a3a44, inner: 0x7fd4ff, left: true, tired: true },
      kashimo: { accent: 0xffe14d, iris: 0xd98a1f, inner: 0xffe14d, slit: true },
      mahito: { accent: 0x8fd8d2, iris: 0x718ca3, inner: 0xc99a3c, stitch: true },
      jogo: { accent: 0xff7a1f, iris: 0xff7a1f, inner: 0xffe45e, oneEye: true },
      kenjaku: { accent: 0xc792ff, iris: 0x2a2138, inner: 0x9b5ee8, stitchBrow: true },
      toji: { accent: 0x8fb8d8, iris: 0x2a2e38, inner: 0x5a8ab0, scar: true },
      nanami: { accent: 0x2fd4c4, iris: 0x1c2733, inner: 0xc9a24d, goggles: true },
      maki: { accent: 0x3fae6a, iris: 0x1e5e3a, inner: 0x7affb0 },
      megumi: { accent: 0x5a7aff, iris: 0x1c2a4a, inner: 0x8aa8ff },
      nobara: { accent: 0xff8a4a, iris: 0x7a3a1e, inner: 0xffc98a },
      yuki: { accent: 0xffd94d, iris: 0x5e4a1e, inner: 0xffe89a },
      higuruma: { accent: 0xe8c85e, iris: 0x2a2e38, inner: 0x8a7a8e, tired: true },
    };
    const cfg = EYES[characterId] || EYES.sukuna;
    const accent = cfg.accent;
    const w = 560 * slide; const h = 168;
    const x = cfg.left ? 40 : 1280 - 40 - w; const y = 92;
    g.fillStyle(0x0a0a16, 0.92); g.fillRect(x, y, w, h);
    g.fillStyle(accent, 0.16); g.fillRect(x, y, w, h);
    g.fillStyle(0xffffff, 0.14);
    for (let dx = 14; dx < w - 8; dx += 22) {
      for (let dy = 12; dy < h - 8; dy += 22) {
        if ((dx + dy) % 44 === 0) g.fillCircle(x + dx, y + dy, 2.6);
      }
    }
    g.lineStyle(6, 0xffffff, 0.95); g.strokeRect(x, y, w, h);
    g.lineStyle(2.5, accent, 1); g.strokeRect(x + 7, y + 7, w - 14, h - 14);
    if (w < 300) return;
    const ex = x + (cfg.left ? 150 : w - 150); const ey = y + h / 2;
    const eyeW = cfg.oneEye ? 150 : 196;
    const eyeH = cfg.oneEye ? 118 : cfg.tired ? 62 : 82;
    g.fillStyle(0xffffff, 1);
    g.fillEllipse(ex, ey, eyeW, eyeH);
    g.lineStyle(7, 0x0a0a12, 1); g.strokeEllipse(ex, ey, eyeW, eyeH);
    for (let i = -3; i <= 3; i += 1) {
      g.lineStyle(4.5, 0x0a0a12, 1);
      g.lineBetween(ex + i * 26, ey - eyeH / 2 + 5 + Math.abs(i) * 4,
        ex + i * 31, ey - eyeH / 2 - 17 + Math.abs(i) * 5);
    }
    g.fillStyle(cfg.iris, 1); g.fillCircle(ex, ey, cfg.oneEye ? 42 : 33);
    g.fillStyle(cfg.inner, 1); g.fillCircle(ex, ey, cfg.oneEye ? 27 : 20);
    if (cfg.slit) {
      g.fillStyle(0x2a1a04, 1); g.fillEllipse(ex, ey, 13, 52);
    } else {
      g.fillStyle(0x0a0a12, 1); g.fillCircle(ex, ey, characterId === 'gojo' ? 9 : 7);
    }
    if (cfg.second) { // Sukuna second eye hint
      g.fillStyle(0xffffff, 1); g.fillEllipse(ex, ey + 52, 74, 30);
      g.lineStyle(4, 0x0a0a12, 1); g.strokeEllipse(ex, ey + 52, 74, 30);
      g.fillStyle(0xd81f3c, 1); g.fillCircle(ex, ey + 52, 11);
      g.fillStyle(0x0a0a12, 1); g.fillCircle(ex, ey + 52, 4.5);
    }
    if (cfg.stitch) { // Mahito seam across the panel eye
      g.lineStyle(4, 0x6a5548, 0.95);
      g.lineBetween(ex - 92, ey + 16, ex + 92, ey + 26);
      for (let i = -3; i <= 3; i += 1) {
        g.lineStyle(2.6, 0x6a5548, 0.95);
        g.lineBetween(ex + i * 26, ey + 12 + i, ex + i * 26, ey + 30 + i);
      }
    }
    if (cfg.stitchBrow) { // Kenjaku forehead stitch line
      g.lineStyle(4, 0x6e5a6e, 0.95);
      g.lineBetween(ex - 92, ey - 62, ex + 92, ey - 62);
      for (let i = -4; i <= 4; i += 1) {
        g.lineStyle(2.6, 0x6e5a6e, 0.95);
        g.lineBetween(ex + i * 22, ey - 72, ex + i * 22, ey - 52);
      }
    }
    if (cfg.scar) { // Toji mouth-corner scar + cocky grin hint
      g.lineStyle(5, 0xb07a52, 0.95);
      g.lineBetween(ex + 62, ey + 58, ex + 96, ey + 42);
      g.lineBetween(ex + 66, ey + 68, ex + 94, ey + 66);
      g.lineStyle(6, 0x5e2436, 0.95);
      g.beginPath();
      g.arc(ex + 18, ey + 44, 52, 0.25, 2.35, false);
      g.strokePath();
      g.lineStyle(7, 0x14161c, 1); // heavy brow slanted down
      g.lineBetween(ex - 88, ey - 66, ex + 84, ey - 48);
    }
    if (cfg.tired) { // Yuta dark circle
      g.lineStyle(5, 0x8a7a72, 0.8);
      g.beginPath();
      g.arc(ex, ey + 16, 62, 0.3, Math.PI - 0.3, false);
      g.strokePath();
    }
    g.fillStyle(0xffffff, 0.95); g.fillCircle(ex - 11, ey - 13, 7);
    g.fillCircle(ex + 13, ey + 12, 3.6);
    g.lineStyle(2, 0xffffff, 0.5);
    for (let i = 0; i < 9; i += 1) {
      const ly = y + 16 + i * 17;
      const lx = cfg.left ? x + w - 190 : x + 24;
      g.lineBetween(lx, ly, lx + 150, ly - 8);
    }
    this.cutInLabel = { text: label, x: x + (cfg.left ? 300 : w - 300), y: ey, accent, alpha: slide };
  }
}

// Domain panel drawing appended as prototype method to keep class tidy.
MangaFX.prototype.drawDomainPanelImpl = function drawDomainPanelImpl(g) {
  const { characterId, started } = this.domainPanelState;
  const t = (performance.now() - started) / 1100;
  const a = Math.min(1, t * 5) * Math.min(1, (1 - t) * 4 + 0.25);
  const gojo = characterId === 'gojo';
  const accent = gojo ? 0x57c8ff : 0xff3355;
  // Diagonal split: caster half dark ink, other half halftone white.
  g.fillStyle(0xffffff, a * 0.88);
  g.fillTriangle(0, 0, 1280, 0, 1280, 720);
  g.fillStyle(0x0a0a12, a * 0.92);
  g.fillTriangle(0, 0, 0, 720, 1280, 720);
  g.fillStyle(accent, a * 0.22);
  if (gojo) g.fillTriangle(0, 0, 1280, 0, 1280, 720);
  else g.fillTriangle(0, 0, 0, 720, 1280, 720);
  // Halftone dots on the white half.
  g.fillStyle(0x0a0a12, a * 0.35);
  for (let y = 24; y < 700; y += 30) {
    for (let x = 24; x < 1260; x += 30) {
      if (x + y > 760 && (x + y) % 60 === 24) g.fillCircle(x, y, 3);
    }
  }
  // Thick diagonal panel border.
  g.lineStyle(14, 0xffffff, a);
  g.lineBetween(0, 0, 1280, 720);
  g.lineStyle(4, 0x0a0a12, a);
  g.lineBetween(0, 14, 1280, 734);
  // Speech bubble (bottom-right like the reference).
  const bx = 1035; const by = 545;
  g.fillStyle(0xffffff, a);
  g.fillEllipse(bx, by, 250, 300);
  g.lineStyle(5, 0x0a0a12, a);
  g.strokeEllipse(bx, by, 250, 300);
  g.fillStyle(0xffffff, a);
  g.fillTriangle(bx - 70, by + 120, bx - 150, by + 190, bx - 10, by + 138);
  this.domainBubble = { x: bx, y: by, alpha: a, accent };
};
