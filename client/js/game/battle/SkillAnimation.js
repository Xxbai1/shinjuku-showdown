import { skillById } from '/shared/CharacterSkills.mjs';

/**
 * SkillAnimation — per-skill body poses, driven by the authoritative
 * stateTick so windup/release/recovery read clearly on both screens.
 * Returns hand/foot targets in forward-positive local space, or null.
 */
export function poseForSkill(fighter) {
  if (fighter.state !== 'skill' || !fighter.skillId) return null;
  const def = skillById(fighter.skillId);
  if (!def) return null;
  const t = fighter.stateTick;
  const windup = Math.min(1, t / Math.max(1, def.startup));
  const released = t >= def.startup ? Math.min(1, (t - def.startup + 1) / 4) : 0;
  const recover = t > def.startup + def.active
    ? Math.min(1, (t - def.startup - def.active) / Math.max(1, def.recovery))
    : 0;
  const extend = released * (1 - recover * 0.8);
  const pull = (1 - released) * windup;
  const feet = fighter.grounded
    ? { frontFoot: [26, 0], backFoot: [-28, 0] }
    : { frontFoot: [20, -18], backFoot: [-18, -34] };

  switch (def.animation) {
    case 'point': // Dismantle / Blue: two-finger point
      return {
        frontHand: [30 - pull * 22 + extend * 58, -8 - pull * 6],
        backHand: [-18, 24], ...feet,
      };
    case 'cleave': { // alternating slashes
      const swing = Math.sin((t / 8) * Math.PI);
      return {
        frontHand: [34 + swing * 44, -26 + Math.abs(swing) * 52],
        backHand: [10 - swing * 38, 6 + Math.abs(swing) * 30], ...feet,
      };
    }
    case 'slam': // Spiderweb: both palms slam down
      return {
        frontHand: [26 - pull * 10, -64 + extend * 96],
        backHand: [6 - pull * 8, -58 + extend * 92],
        frontFoot: [30, 0], backFoot: [-30, 0],
      };
    case 'bow': // Fire Arrow: draw a bow
      return {
        frontHand: [64, -16],
        backHand: [64 - pull * 56 + extend * 40, -16], ...feet,
      };
    case 'palm': // Red: open palm thrust
      return {
        frontHand: [24 - pull * 30 + extend * 66, -4],
        backHand: [-22, 26], ...feet,
      };
    case 'infinity': // arms spread, barrier up
      return {
        frontHand: [52, -6], backHand: [-52, -6], ...feet,
      };
    case 'purple': // Hollow Purple: gather then push
      return {
        frontHand: [20 - pull * 14 + extend * 58, -22 + extend * 8],
        backHand: [14 - pull * 10 + extend * 50, -8 + extend * 6], ...feet,
      };
    case 'rct': // Reverse Cursed Technique: hands clasped at chest, head raised
      return {
        frontHand: [14 - pull * 6, -34 - extend * 10],
        backHand: [8 - pull * 4, -26 - extend * 8],
        frontFoot: [22, 0], backFoot: [-22, 0],
      };
    case 'domain-sign': // hand sign held at chest/face
      return {
        frontHand: [18, -34], backHand: [18, -22],
        frontFoot: [22, 0], backFoot: [-22, 0],
      };
    case 'awaken': // arms spread wide, head back
      return {
        frontHand: [58, -44], backHand: [-58, -44],
        frontFoot: [28, 0], backFoot: [-28, 0],
      };
    default:
      return null;
  }
}

/** Sukuna's true form: a second pair of arms while awakening is active. */
export function drawExtraArms(g, fighter, shoulderX, shoulderY, alpha) {
  if (fighter.characterId !== 'sukuna' || !fighter.buffs?.awakening) return;
  const f = fighter.facing;
  const t = performance.now() / 1000;
  const sway = Math.sin(t * 6) * 8;
  for (const side of [1, -1]) {
    const elbowX = shoulderX + f * side * 32;
    const elbowY = shoulderY + 32 + sway * side * 0.5;
    const handX = shoulderX + f * side * 52;
    const handY = shoulderY + 40 + sway * side;
    // Tapered bare arms with wrist markings, matching the main limbs.
    g.lineStyle(13, 0xd9a276, alpha);
    g.beginPath();
    g.moveTo(shoulderX, shoulderY + 12);
    g.lineTo(elbowX, elbowY);
    g.strokePath();
    g.lineStyle(10, 0xf2c9a4, alpha);
    g.beginPath();
    g.moveTo(elbowX, elbowY);
    g.lineTo(handX, handY);
    g.strokePath();
    g.lineStyle(3, 0x241a30, alpha * 0.85);
    g.beginPath();
    g.moveTo(handX - f * side * 8 - 3, handY - 5);
    g.lineTo(handX - f * side * 8 + 3, handY + 3);
    g.strokePath();
    g.fillStyle(0xf2c9a4, alpha);
    g.fillEllipse(handX, handY, 14, 12);
  }
}
