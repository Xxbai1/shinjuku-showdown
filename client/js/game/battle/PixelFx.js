/**
 * PixelFx — restrained pixelfx (244-effect library) overlay accents.
 *
 * The game is detailed vector manga style, so pixel effects are used
 * ONLY as additive hit/cast accents on top of the vector presentation:
 * never replacing models, crescents, blood blades or domain art.
 *
 * Placement rules (Le: 合理 / 位置要对 / 不要太突兀 / 看情况):
 * - Anchored to the server event's real impact point, using each
 *   sheet's pivot plus a per-effect offset so the visual centre of the
 *   effect lands on the hit, not the sheet corner.
 * - Sized by tier: skill hits ~150-200px wide (fighter is ~175px),
 *   ultimates up to ~320px. Normal hits and domain/field ticks get
 *   NO pixel accent — the vector sparks/rings already read well.
 * - Alpha < 1, additive blend, depth below the manga layer, capped
 *   concurrency, and sprites follow the battle camera transform so
 *   they stay glued to the world point while the camera moves.
 * - Every character has a DIFFERENT source effect (no recolor reuse).
 * - Missing texture => silently skip (vector FX remain as fallback).
 */

// Sheet metadata: frame size, pivot (effect origin inside a frame),
// frame range worth playing (long tails trimmed), playback rate.
export const PIXEL_FX_SHEETS = {
  'fx-plasma': { file: 'assets/pixelfx/plasma-explosion.png', fw: 224, fh: 200, pivot: [112, 100], frames: [0, 19], fps: 40 },
  'fx-cleave': { file: 'assets/pixelfx/heavy-cleave.png', fw: 208, fh: 116, pivot: [68, 96], frames: [6, 27], fps: 42 },
  'fx-double': { file: 'assets/pixelfx/double-slash.png', fw: 164, fh: 108, pivot: [44, 92], frames: [0, 19], fps: 40 },
  'fx-slash': { file: 'assets/pixelfx/sword-slash.png', fw: 136, fh: 104, pivot: [44, 92], frames: [0, 15], fps: 36 },
  'fx-zap': { file: 'assets/pixelfx/zap-hit.png', fw: 144, fh: 112, pivot: [76, 56], frames: [0, 17], fps: 38 },
  'fx-spin': { file: 'assets/pixelfx/spin-slash.png', fw: 208, fh: 104, pivot: [104, 84], frames: [0, 19], fps: 40 },
  'fx-spark': { file: 'assets/pixelfx/hit-spark.png', fw: 136, fh: 80, pivot: [44, 64], frames: [0, 13], fps: 34 },
  'fx-mana': { file: 'assets/pixelfx/mana-burst.png', fw: 208, fh: 150, pivot: [104, 124], frames: [2, 27], fps: 42 },
  'fx-bigboom': { file: 'assets/pixelfx/big-explosion.png', fw: 360, fh: 300, pivot: [180, 262], frames: [0, 39], fps: 48 },
  'fx-strike': { file: 'assets/pixelfx/lightning-strike.png', fw: 240, fh: 264, pivot: [120, 228], frames: [22, 57], fps: 46 },
  'fx-firering': { file: 'assets/pixelfx/fire-ring.png', fw: 224, fh: 128, pivot: [112, 92], frames: [8, 49], fps: 46 },
  'fx-circle': { file: 'assets/pixelfx/magic-circle-cast.png', fw: 200, fh: 220, pivot: [100, 192], frames: [30, 73], fps: 48 },
};

/**
 * Per-character skill-hit accent. `dx/dy` shift the sheet pivot away
 * from the impact point (frame px, scaled with the sprite; dx flips
 * with facing) so the effect's visual centre sits on the hit.
 * `dir` effects mirror with attacker facing.
 */
export const CHAR_HIT_FX = {
  // Blue/Red/Purple impact: blue-violet plasma shell + arcs.
  gojo: { key: 'fx-plasma', width: 190, alpha: 0.85, tint: 0x9fdcff, dx: 0, dy: 0 },
  // Dismantle/Cleave: ember cleave arc slamming into the target.
  sukuna: { key: 'fx-cleave', width: 205, alpha: 0.88, tint: 0xff7a96, dx: -47, dy: 41, dir: true },
  // Fist skills: crossing X slash burst (blood blade excluded below).
  yuji: { key: 'fx-double', width: 175, alpha: 0.85, tint: 0xffb08a, dx: -26, dy: 37, dir: true },
  // Katana skills: small blue crescent accent, kept subtle because
  // the vector crescent/claw marks already carry the read.
  yuta: { key: 'fx-slash', width: 150, alpha: 0.6, tint: 0xbfe9ff, dx: -44, dy: 47, dir: true },
  // Contact zap knot with branching arcs (volt palette baked in).
  kashimo: { key: 'fx-zap', width: 165, alpha: 0.9, tint: 0xffffff, dx: 0, dy: 0, dir: true },
  // Soul spin ring around the victim's waist height.
  mahito: { key: 'fx-spin', width: 195, alpha: 0.8, tint: 0x9fb4ff, dx: 0, dy: 24 },
  // Ember hits: lava hit-spark; the meteor ultimate swaps to the
  // big ground explosion (see ULT_FX).
  jogo: { key: 'fx-spark', width: 175, alpha: 0.9, tint: 0xffffff, dx: -6, dy: 24, dir: true },
  // Cursed-spirit hits: purple rune mana burst.
  kenjaku: { key: 'fx-mana', width: 190, alpha: 0.85, tint: 0xffffff, dx: 0, dy: 18 },
  // Weapon hits: steel-blue slash crescent.
  toji: { key: 'fx-slash', width: 175, alpha: 0.85, tint: 0xbfe0f5, dx: -40, dy: 40, dir: true },
  nanami: { key: 'fx-slash', width: 165, alpha: 0.8, tint: 0x9ff5ea, dx: -40, dy: 40, dir: true },
  maki: { key: 'fx-slash', width: 170, alpha: 0.85, tint: 0xa8ffc8, dx: -40, dy: 40, dir: true },
  megumi: { key: 'fx-circle', width: 150, alpha: 0.7, tint: 0x8aa8ff, dy: 20 },
  nobara: { key: 'fx-hit', width: 130, alpha: 0.85, tint: 0xffc98a, dx: -30, dy: 30, dir: true },
  yuki: { key: 'fx-hit', width: 180, alpha: 0.85, tint: 0xffe89a, dx: -40, dy: 40, dir: true },
  // Gavel hits: restrained gold slash accent, never over the courtroom.
  higuruma: { key: 'fx-slash', width: 160, alpha: 0.75, tint: 0xffe89a, dx: -40, dy: 40, dir: true },
};

/** Ultimate-tier swaps (damage >= 300): only where a bigger source fits. */
export const ULT_FX = {
  jogo: { key: 'fx-bigboom', width: 320, alpha: 0.95, tint: 0xffc9a0, dx: 0, dy: 112 },
};

/**
 * Skill hits that deliberately get NO pixel accent: their vector
 * presentation is already the star (crescent shatter, blood-blade
 * burst, black-flash manga barrage, Rika claw marks, pure-love
 * explosion) and stacking pixel FX would just muddy it.
 */
export const NO_PIXEL_FX_SKILLS = new Set([
  'yuta-cursed-wave', 'yuta-rika-summon', 'yuta-pure-love',
  'yuji-blood-edge', 'yuji-black-flash-rush',
]);

/**
 * Cast accents on skill-start, ground-anchored at the caster's feet.
 * Only three: a bolt for Kashimo's amber, a fire ring for Jogo's
 * eruption, a rune circle for Kenjaku's womb/vortex. Everything else
 * already has a cast read (hand sign, charge gather, domain bg...).
 */
export const CAST_FX = {
  'kashimo-lightning-strike': { key: 'fx-strike', width: 215, alpha: 0.85, tint: 0xffe9a0 },
  'kashimo-mythical-beast': { key: 'fx-strike', width: 215, alpha: 0.85, tint: 0xffe9a0 },
  'jogo-volcano-eruption': { key: 'fx-firering', width: 275, alpha: 0.8, tint: 0xffffff },
  'kenjaku-womb-profusion': { key: 'fx-circle', width: 205, alpha: 0.65, tint: 0xc792ff },
  'kenjaku-gravity-collapse': { key: 'fx-circle', width: 205, alpha: 0.65, tint: 0xc792ff },
  'toji-hunt': { key: 'fx-circle', width: 195, alpha: 0.6, tint: 0x8fb8d8 },
  'nanami-overtime-form': { key: 'fx-circle', width: 185, alpha: 0.6, tint: 0x2fd4c4 },
  'maki-asura': { key: 'fx-circle', width: 185, alpha: 0.6, tint: 0x3fae6a },
  'nobara-array': { key: 'fx-circle', width: 185, alpha: 0.6, tint: 0xff8a4a },
  'yuki-star-limit': { key: 'fx-circle', width: 200, alpha: 0.65, tint: 0xffd94d },
  'megumi-shadow-garden': { key: 'fx-circle', width: 210, alpha: 0.6, tint: 0x2a3a8a },
  'higuruma-adjourn': { key: 'fx-circle', width: 185, alpha: 0.55, tint: 0xe8c85e },
};

const MAX_CONCURRENT = 6;

export class PixelFx {
  constructor(scene) {
    this.scene = scene;
    this.live = []; // { spr, wx, wy, scale }
  }

  preload() {
    for (const [key, s] of Object.entries(PIXEL_FX_SHEETS)) {
      this.scene.load.spritesheet(key, s.file, { frameWidth: s.fw, frameHeight: s.fh });
    }
  }

  /**
   * Play one accent with its visual centre on world point (x, y).
   * cfg: { key, width (world px), alpha, tint, dx, dy, dir }
   * facing: attacker facing (+1 right / -1 left) for directional FX.
   */
  play(cfg, x, y, facing = 1) {
    const scene = this.scene;
    const sheet = PIXEL_FX_SHEETS[cfg.key];
    if (!sheet || !scene.textures.exists(cfg.key)) return; // fallback: vector FX only
    while (this.live.length >= MAX_CONCURRENT) {
      const old = this.live.shift();
      if (old.spr.active) old.spr.destroy();
    }
    const animKey = `${cfg.key}-px`;
    if (!scene.anims.exists(animKey)) {
      scene.anims.create({
        key: animKey,
        frames: scene.anims.generateFrameNumbers(cfg.key,
          { start: sheet.frames[0], end: sheet.frames[1] }),
        frameRate: sheet.fps, repeat: 0,
      });
    }
    const scale = cfg.width / sheet.fw;
    const flip = Boolean(cfg.dir) && facing < 0;
    // Pivot world position: impact point shifted by the (scaled,
    // facing-aware) offset so the effect centre lands on the hit.
    const wx = x + (cfg.dx || 0) * scale * (flip ? -1 : 1);
    const wy = y + (cfg.dy || 0) * scale;
    const spr = scene.add.sprite(0, 0, cfg.key)
      .setOrigin(sheet.pivot[0] / sheet.fw, sheet.pivot[1] / sheet.fh)
      .setDepth(3.5) // above fighters/fxG, below manga layer + HUD text
      .setAlpha(cfg.alpha ?? 0.85)
      .setTint(cfg.tint ?? 0xffffff)
      .setFlipX(flip)
      .setBlendMode(window.Phaser.BlendModes.ADD);
    const entry = { spr, wx, wy, scale };
    this.live.push(entry);
    this.#place(entry);
    spr.play(animKey);
    spr.once('animationcomplete', () => {
      this.live = this.live.filter((e) => e !== entry);
      spr.destroy();
    });
  }

  /** Skill-hit accent for a server 'hit' event (tiered, see header). */
  hitAccent(event, attackerCharId, facing) {
    if (!event.skillId) return; // normals: vector FX only
    if (NO_PIXEL_FX_SKILLS.has(event.skillId)) return;
    if (event.damage < 40) return; // domain/field ticks: too frequent
    // Copied techniques keep the original owner's effect (the skill
    // prefix), which is exactly what Yuta's copy should look like.
    const owner = event.skillId.split('-')[0];
    const charId = CHAR_HIT_FX[owner] ? owner : attackerCharId;
    let cfg = CHAR_HIT_FX[charId];
    if (!cfg) return;
    if (event.damage >= 300) {
      cfg = ULT_FX[charId] || { ...cfg, width: Math.min(320, cfg.width * 1.45), alpha: 0.95 };
    } else if (event.launched || event.damage >= 150) {
      cfg = { ...cfg, width: cfg.width * 1.18 };
    }
    this.play(cfg, event.x, event.y, facing);
  }

  /** Ground cast accent at the caster's feet, if this skill has one. */
  castAccent(event, groundY) {
    const cfg = CAST_FX[event.skillId];
    if (!cfg) return;
    this.play(cfg, event.x, groundY + 4, event.facing || 1);
  }

  #place(entry) {
    const s = this.scene;
    const ox = s.camOx ?? s.offsetX ?? 0;
    const oy = s.camOy ?? s.offsetY ?? 0;
    const cs = s.camScale ?? s.viewScale ?? 1;
    entry.spr.setPosition(ox + entry.wx * cs, oy + entry.wy * cs);
    entry.spr.setScale(entry.scale * cs);
  }

  /** Keep live sprites glued to their world point as the camera moves. */
  update() {
    this.live = this.live.filter((e) => e.spr.active);
    for (const entry of this.live) this.#place(entry);
  }

  clear() {
    for (const e of this.live) if (e.spr.active) e.spr.destroy();
    this.live = [];
  }
}
