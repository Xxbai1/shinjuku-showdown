/**
 * Phaser 3 backdrop scene: a stylized Shinjuku skyline at night with
 * drifting cursed-energy particles (red left / blue right).
 *
 * This is intentionally a real Phaser scene, not a CSS effect — Phase 2
 * adds BattleScene next to it and reuses the same game instance, scale
 * manager and asset pipeline for the 2D side-view arena.
 */
import { BattleScene } from './battle/BattleScene.js';

const PhaserScene = window.Phaser?.Scene ?? class {}; // CDN-fail safe

export class BackdropScene extends PhaserScene {
  constructor() {
    super('BackdropScene');
  }

  create() {
    const { width, height } = this.scale;
    this.drawSkyline(width, height);
    this.spawnParticles(width, height);
    if (this.resizeHandler) this.scale.off('resize', this.resizeHandler);
    this.resizeHandler = (size) => {
      if (!this.scene.isActive()) return;
      this.children.removeAll(true);
      this.drawSkyline(size.width, size.height);
      this.spawnParticles(size.width, size.height);
    };
    this.scale.on('resize', this.resizeHandler);
  }

  drawSkyline(width, height) {
    const g = this.add.graphics();
    // Night gradient bands
    const bands = [0x05060f, 0x0a0d24, 0x111636, 0x1a1440];
    bands.forEach((color, i) => {
      g.fillStyle(color, 1);
      g.fillRect(0, (height / bands.length) * i, width, height / bands.length + 1);
    });
    // Moon
    g.fillStyle(0xf4f1e6, 0.9);
    g.fillCircle(width * 0.82, height * 0.16, 34);
    g.fillStyle(0x0a0d24, 0.85);
    g.fillCircle(width * 0.82 + 16, height * 0.16 - 8, 30);

    // Deterministic pseudo-random skyline (stable across resizes)
    let seed = 42;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let layer = 0; layer < 2; layer += 1) {
      const base = height * (0.98 - layer * 0.06);
      const color = layer === 0 ? 0x070912 : 0x0d1026;
      let x = -20;
      while (x < width + 20) {
        const w = 40 + rand() * 90;
        const h = height * (0.18 + rand() * 0.42) * (layer === 0 ? 1 : 0.72);
        g.fillStyle(color, 1);
        g.fillRect(x, base - h, w, h);
        // Lit windows: warm on the Sukuna side, cold on the Gojo side
        for (let wy = base - h + 12; wy < base - 14; wy += 16) {
          for (let wx = x + 8; wx < x + w - 8; wx += 14) {
            if (rand() > 0.62) {
              const warm = wx < width / 2;
              g.fillStyle(warm ? 0xff5a3c : 0x4fc3ff, 0.25 + rand() * 0.6);
              g.fillRect(wx, wy, 5, 7);
            }
          }
        }
        x += w + 4 + rand() * 18;
      }
    }
    // Street glow line
    g.fillStyle(0xff3355, 0.35);
    g.fillRect(0, height - 4, width / 2, 4);
    g.fillStyle(0x33aaff, 0.35);
    g.fillRect(width / 2, height - 4, width / 2, 4);
  }

  spawnParticles(width, height) {
    const make = (xRange, tint) => {
      const emitter = this.add.particles(0, 0, this.dotTexture(), {
        x: { min: xRange[0], max: xRange[1] },
        y: height + 10,
        lifespan: { min: 4000, max: 9000 },
        speedY: { min: -46, max: -18 },
        speedX: { min: -12, max: 12 },
        scale: { start: 0.55, end: 0 },
        alpha: { start: 0.75, end: 0 },
        tint,
        frequency: 160,
        blendMode: 'ADD',
      });
      emitter.setDepth(2);
    };
    make([0, width / 2], 0xff4466); // Sukuna side
    make([width / 2, width], 0x44bbff); // Gojo side
  }

  dotTexture() {
    if (!this.textures.exists('energy-dot')) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(6, 6, 6);
      g.generateTexture('energy-dot', 12, 12);
      g.destroy();
    }
    return 'energy-dot';
  }
}

export function startBackdrop() {
  if (!window.Phaser) return null; // CDN unreachable: UI still works on CSS bg
  return new window.Phaser.Game({
    type: window.Phaser.AUTO,
    parent: 'game-canvas',
    transparent: false,
    backgroundColor: '#05060f',
    scale: {
      mode: window.Phaser.Scale.RESIZE,
      width: window.innerWidth,
      height: window.innerHeight,
    },
    scene: [BackdropScene, BattleScene],
    // Battle physics is simulated authoritatively on the server (60Hz);
    // Phaser here is the rendering / animation / FX layer.
  });
}
