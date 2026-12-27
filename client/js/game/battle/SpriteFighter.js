/**
 * SpriteFighter — sprite-sheet presentation layer (phase 1: Gojo sample).
 * Server state drives animation selection; client only presents.
 * Vector AnimationController remains the fallback for missing actions.
 */
export const SPRITE_ANIMS = {
  gojo: {
    texture: 'gojo-atlas', cell: 512,
    animations: {
      idle: { frames: [0, 1, 2, 3, 4, 5], frameRate: 8, repeat: -1 },
      walk: { frames: [6, 7, 8, 9, 10, 11, 12, 13], frameRate: 10, repeat: -1 },
      run: { frames: [14, 15, 16, 17, 18, 19, 20, 21], frameRate: 14, repeat: -1 },
      jump: { frames: [22, 23, 24, 25], frameRate: 8, repeat: 0 },
      attack1: { frames: [26, 27, 28, 29, 30], frameRate: 16, repeat: 0 },
      attack2: { frames: [31, 32, 33, 34, 35], frameRate: 16, repeat: 0 },
      attack3: { frames: [36, 37, 38, 39, 40], frameRate: 16, repeat: 0 },
      attack4: { frames: [41, 42, 43, 44, 45], frameRate: 14, repeat: 0 },
      hurt: { frames: [46, 47, 48], frameRate: 10, repeat: 0 },
      blue: { frames: [49, 50, 51, 52, 53], frameRate: 12, repeat: 0 },
      red: { frames: [54, 55, 56, 57, 58], frameRate: 12, repeat: 0 },
      purple: { frames: [59, 60, 61, 62, 63, 64], frameRate: 12, repeat: 0 },
      domain: { frames: [65, 66, 67, 68, 69], frameRate: 10, repeat: 0 },
      guard: { frames: [70, 71, 72, 73], frameRate: 10, repeat: 0 },
      down: { frames: [74, 75, 76, 77], frameRate: 8, repeat: 0 },
      victory: { frames: [78, 79, 80, 81, 82, 83], frameRate: 8, repeat: -1 },
      infinity: { frames: [84, 85, 86, 87, 88], frameRate: 10, repeat: 0 },
      rct: { frames: [89, 90, 91, 92, 93], frameRate: 10, repeat: 0 },
    },
  },
};

export class SpriteFighter {
  constructor(scene) { this.scene = scene; this.sprites = {}; }

  animName(fighter) {
    if (fighter.state === 'attack') {
      return { ground1: 'attack1', ground2: 'attack2', ground3: 'attack3',
        ground4: 'attack4' }[fighter.attackId] || 'attack1';
    }
    if (['hitstun', 'launched'].includes(fighter.state)) return 'hurt';
    if (['down', 'ko'].includes(fighter.state)) return 'down';
    if (fighter.state === 'dash') return 'run';
    if (fighter.state === 'skill') {
      return { 'gojo-blue': 'blue', 'gojo-red': 'red',
        'gojo-hollow-purple': 'purple', 'gojo-unlimited-void': 'domain',
        'gojo-infinity': 'infinity', 'gojo-rct': 'rct',
      }[fighter.skillId] || fighter.state;
    }
    return SPRITE_ANIMS[fighter.characterId]?.animations[fighter.state]
      ? fighter.state : 'idle';
  }

  supports(fighter) {
    const cfg = SPRITE_ANIMS[fighter.characterId];
    return Boolean(cfg && cfg.animations[this.animName(fighter)]
      && this.scene.textures.exists(cfg.texture));
  }

  draw(fighter, offsetX, offsetY, viewScale) {
    const cfg = SPRITE_ANIMS[fighter.characterId];
    const scene = this.scene;
    let spr = this.sprites[fighter.slot];
    if (!spr || spr.texture.key !== cfg.texture) {
      if (spr) spr.destroy();
      spr = scene.add.sprite(0, 0, cfg.texture).setDepth(2).setOrigin(0.5, 470 / 512);
      this.sprites[fighter.slot] = spr;
    }
    const animName = this.animName(fighter);
    const animKey = `${fighter.characterId}-${animName}`;
    if (!scene.anims.exists(animKey)) {
      const def = cfg.animations[animName];
      scene.anims.create({
        key: animKey,
        frames: def.frames.map((frame) => ({ key: cfg.texture, frame })),
        frameRate: def.frameRate, repeat: def.repeat,
      });
    }
    if (spr.anims.currentAnim?.key !== animKey) spr.play(animKey);
    spr.setPosition(offsetX + fighter.x * viewScale, offsetY + fighter.y * viewScale);
    spr.setScale(0.5 * viewScale);
    spr.setFlipX(fighter.facing < 0);
    spr.setVisible(true);
  }

  hide(slot) { if (this.sprites[slot]) this.sprites[slot].setVisible(false); }
}
