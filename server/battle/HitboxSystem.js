'use strict';

const { FIGHTER } = require('../../shared/combat.mjs');

/**
 * Independent attack boxes (hitbox) and body boxes (hurtbox).
 * Fighter origin is at the feet, x centered. Boxes are AABBs in arena space.
 */
function hurtbox(fighter) {
  const { w, h } = FIGHTER.hurtbox;
  const crouching = fighter.fsm.state === 'guard' || fighter.fsm.state === 'down';
  const height = crouching ? h * 0.78 : h;
  return { x: fighter.x - w / 2, y: fighter.y - height, w, h: height };
}

function hitbox(fighter, attack) {
  const box = attack.hitbox;
  const centerX = fighter.x + fighter.facing * box.x;
  return {
    x: centerX - box.w / 2,
    y: fighter.y + box.y - box.h / 2,
    w: box.w,
    h: box.h,
  };
}

function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

module.exports = { hurtbox, hitbox, overlaps };
