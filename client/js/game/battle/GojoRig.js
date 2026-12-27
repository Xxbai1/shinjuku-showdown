/**
 * GojoRig — layered skeletal model sample (2.3).
 * Layers: backArm, backLeg, torso, head, hair, frontLeg, frontArm.
 * Joints rotate around pivots; poses come from keyframe curves sampled
 * by state + stateTick, so motion is continuous (60fps interpolation),
 * never single-frame texture swaps. Hit alignment: fist anchor follows
 * the same extension curve the combat frame data uses.
 */
const C = {
  hair: 0xf4f7ff, hairS: 0xb9c8e8, skin: 0xf6d8b8, skinS: 0xdfb48c,
  cloth: 0x1c2233, clothS: 0x10141f, trim: 0x57c8ff, eye: 0x2a9bff,
};
const ease = (t) => t * t * (3 - 2 * t);
const clamp01 = (v) => Math.max(0, Math.min(1, v));

function limb(g, x, y, len, angle, thick, color, shade) {
  const ex = x + Math.cos(angle) * len;
  const ey = y + Math.sin(angle) * len;
  g.lineStyle(thick, color, 1); g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.strokePath();
  g.lineStyle(thick * 0.4, shade, 1); g.beginPath();
  g.moveTo(x + 3, y + 2); g.lineTo(ex + 3, ey + 2); g.strokePath();
  return [ex, ey];
}

export class GojoRig {
  draw(g, fighter, timeMs) {
    const f = fighter.facing;
    const t = timeMs / 1000;
    const tick = fighter.stateTick || 0;
    const state = fighter.state;
    // Keyframe curves per state.
    let hipBob = Math.sin(t * 3.2) * 3;      // idle breathing
    let lean = 0.04;
    let armF = 0.5; let armB = 2.6;          // shoulder angles (rad, facing space)
    let legF = 0.35; let legB = 2.75;
    let elbowF = 0.7; let kneeF = 0.25;
    if (state === 'run') {
      const s = Math.sin(t * 13);
      hipBob = Math.abs(Math.cos(t * 13)) * -6; lean = 0.22;
      legF = 1.57 + s * 0.85; legB = 1.57 - s * 0.85;
      armF = 1.57 - s * 0.7; armB = 1.57 + s * 0.7; kneeF = 0.5 + Math.max(0, -s) * 0.7;
    } else if (state === 'jump' || !fighter.grounded) {
      hipBob = 0; lean = 0.12; legF = 2.0; legB = 1.15; kneeF = 0.9;
      armF = 0.9; armB = 2.3;
    } else if (state === 'guard' || state === 'blockstun') {
      hipBob = 10; lean = 0.16; armF = 1.1; elbowF = 1.9; armB = 1.3;
    } else if (state === 'attack') {
      const ext = ease(clamp01((tick - 3) / 5));
      const retract = ease(clamp01((tick - 11) / 8));
      const punch = ext * (1 - retract);
      lean = 0.1 + punch * 0.34;
      armF = 1.35 - punch * 1.3; elbowF = 1.6 * (1 - punch);
      armB = 2.7; hipBob = 4 - punch * 2;
      if (fighter.attackId === 'ground4') { armF = 0.6 - punch * 1.5; lean = punch * 0.5; }
    } else if (state === 'skill') {
      const ext = ease(clamp01(tick / 10));
      armF = 1.2 - ext * 1.15; elbowF = 0.4 * (1 - ext); lean = ext * 0.28;
    } else if (state === 'hitstun' || state === 'launched') {
      lean = -0.42; armF = 2.9; armB = 0.3; hipBob = -4;
    } else if (state === 'down' || state === 'ko') {
      lean = -1.25; hipBob = 46; armF = 3.0; legF = 1.2; legB = 1.9;
    }
    const hipX = fighter.x; const hipY = fighter.y - 92 + hipBob;
    const shX = hipX + Math.sin(lean) * 62 * f;
    const shY = hipY - Math.cos(lean) * 62;
    const headX = shX + Math.sin(lean) * 30 * f;
    const headY = shY - 34;
    const A = (a) => (f > 0 ? a : Math.PI - a);
    // Back leg + back arm (darkest layer).
    const [bkx, bky] = limb(g, hipX, hipY, 48, A(legB), 19, C.clothS, 0x0a0d16);
    limb(g, bkx, bky, 46, A(legB - 0.3), 15, C.clothS, 0x0a0d16);
    const [bex, bey] = limb(g, shX, shY + 6, 40, A(armB), 16, C.clothS, 0x0a0d16);
    limb(g, bex, bey, 36, A(armB + 0.6), 13, C.clothS, 0x0a0d16);
    // Torso with gradient + trim + coat tail.
    g.fillStyle(C.cloth, 1);
    g.fillTriangle(hipX - 24, hipY + 8, hipX + 24, hipY + 8, shX + 20 * f, shY);
    g.fillTriangle(hipX - 24, hipY + 8, shX - 20 * f, shY, shX + 20 * f, shY);
    g.fillStyle(C.clothS, 1);
    g.fillTriangle(hipX, hipY + 8, hipX + 24, hipY + 8, shX + 20 * f, shY);
    g.lineStyle(3, C.trim, 0.8);
    g.beginPath(); g.moveTo(shX, shY + 4); g.lineTo(hipX + 4 * f, hipY); g.strokePath();
    g.fillStyle(C.clothS, 0.95);
    const tailSway = Math.sin(t * 5) * 8;
    g.fillTriangle(hipX - 20 * f, hipY, hipX - (58 + tailSway) * f, hipY + 74,
      hipX - 6 * f, hipY + 30);
    // Front leg.
    const [fkx, fky] = limb(g, hipX, hipY, 48, A(legF), 20, C.cloth, C.clothS);
    const [ffx, ffy] = limb(g, fkx, fky, 46, A(legF - kneeF), 16, C.cloth, C.clothS);
    g.fillStyle(0x14161f, 1); g.fillEllipse(ffx + 8 * f, ffy + 3, 30, 11);
    // Head: face, eye with highlight, brow, mouth.
    g.fillStyle(C.skin, 1); g.fillEllipse(headX, headY, 40, 48);
    g.fillStyle(C.skinS, 1); g.fillEllipse(headX + 11 * f, headY + 3, 18, 42);
    g.fillStyle(0xffffff, 1); g.fillEllipse(headX + 8 * f, headY - 2, 12, 8);
    g.fillStyle(C.eye, 1); g.fillCircle(headX + 9 * f, headY - 2, 4.2);
    g.fillStyle(0x10131f, 1); g.fillCircle(headX + 9.5 * f, headY - 2, 2);
    g.fillStyle(0xffffff, 1); g.fillCircle(headX + 10.5 * f, headY - 3.5, 1.3);
    g.lineStyle(3, 0xdfe6f5, 1);
    g.beginPath(); g.moveTo(headX + 2 * f, headY - 10); g.lineTo(headX + 15 * f, headY - 9); g.strokePath();
    g.lineStyle(2.4, 0x8a4a56, 1);
    g.beginPath(); g.moveTo(headX + 3 * f, headY + 13); g.lineTo(headX + 12 * f, headY + 12); g.strokePath();
    // Hair layer: strand spikes with sway.
    for (let i = 0; i < 9; i += 1) {
      const hx = headX - 24 + i * 6;
      const sway = Math.sin(t * 4.5 + i * 0.9) * 3;
      const hh = 30 + ((i * 17) % 22);
      g.fillStyle(i % 2 ? C.hair : C.hairS, 1);
      g.fillTriangle(hx, headY - 14, hx + 11, headY - 14,
        hx + 5 + sway - (i - 4) * 2.2, headY - 14 - hh);
    }
    g.fillStyle(C.hair, 1); g.fillEllipse(headX, headY - 16, 46, 24);
    // Front arm last (top layer), fist anchor = hit alignment.
    const [fex, fey] = limb(g, shX, shY + 6, 42, A(armF), 17, C.cloth, C.clothS);
    const [fhx, fhy] = limb(g, fex, fey, 38, A(armF - elbowF), 14, C.cloth, C.clothS);
    g.fillStyle(C.skin, 1); g.fillCircle(fhx, fhy, 10);
    g.fillStyle(C.skinS, 1); g.fillCircle(fhx + 3 * f, fhy + 2, 6);
    fighter._fistAnchor = { x: fhx, y: fhy };
  }
}
