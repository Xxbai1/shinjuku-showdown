import { skillById } from '/shared/CharacterSkills.mjs';

/**
 * Yuji I 血刃凝血: throwing-hand (back hand) keyframes in forward-positive
 * local space, authored on a 60-tick condensation timeline and played
 * back compressed into the real 27-tick (0.45s) startup via
 * bloodAnimTick(). Shared by the body pose and the condensing-blade
 * effect so the blade forms exactly at his palm, sweeps with the arm,
 * and leaves the hand on the release frame.
 * 0 guard -> 14 twisted pull-back (other hand grips the wrist)
 * -> 34 blood gathering at the palm -> 52 blade formed, cocked high
 * -> 60 fling across the body (projectile spawns) -> 82 recovered guard.
 */
export const BLOOD_STARTUP_TICKS = 27; // 0.45s condensation
/** Map a real skill stateTick onto the authored 60-tick keyframe line. */
export function bloodAnimTick(tick) {
  if (tick <= BLOOD_STARTUP_TICKS) return tick * (60 / BLOOD_STARTUP_TICKS);
  return 60 + (tick - BLOOD_STARTUP_TICKS) * (22 / 18); // recovery 18t -> 22
}
const BLOOD_HAND_KEYS = [
  [0, -16, 22], [14, -46, 20], [34, -42, -14], [52, -38, -32],
  [60, 52, -12], [67, 58, 16], [82, 10, 20],
];
const BLOOD_FRONT_KEYS = [
  [0, 24, 10], [14, -28, 12], [34, -26, -4], [52, -16, -14],
  [60, 16, 8], [67, 12, 16], [82, 26, 12],
];
function keyAt(keys, tick) {
  if (tick <= keys[0][0]) return [keys[0][1], keys[0][2]];
  for (let i = 1; i < keys.length; i += 1) {
    if (tick <= keys[i][0]) {
      const [t0, x0, y0] = keys[i - 1];
      const [t1, x1, y1] = keys[i];
      let k = (tick - t0) / Math.max(1, t1 - t0);
      k = k * k * (3 - 2 * k); // smoothstep: ease into each keyframe
      return [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k];
    }
  }
  const last = keys[keys.length - 1];
  return [last[1], last[2]];
}
export function yujiBloodHand(tick) {
  return keyAt(BLOOD_HAND_KEYS, bloodAnimTick(tick));
}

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

  // ---- Yuta: fully dedicated katana skill poses (never Yuji/Sukuna
  // templates). frontHand = katana hand, blade = blade angle in degrees
  // (0 = forward, -90 = up, 90 = down, 180 = pointing back).
  if (fighter.characterId === 'yuta') {
    const mix = (a, b, k) => a + (b - a) * k;
    const mixPt = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k)];
    // windup pose -> release pose by `released`, then settle by recover.
    const seq = (wind, rel, rec) => {
      const k1 = released;
      const k2 = recover;
      const mid = {
        frontHand: mixPt(wind.frontHand, rel.frontHand, k1),
        backHand: mixPt(wind.backHand, rel.backHand, k1),
        blade: mix(wind.blade, rel.blade, k1),
      };
      return {
        frontHand: mixPt(mid.frontHand, rec.frontHand, k2),
        backHand: mixPt(mid.backHand, rec.backHand, k2),
        blade: mix(mid.blade, rec.blade, k2),
        frontFoot: rec.frontFoot || feet.frontFoot,
        backFoot: rec.backFoot || feet.backFoot,
      };
    };
    switch (fighter.skillId) {
      case 'yuta-rika-summon': // U 里香降临: blade lowered, free hand raised open, calling her
        return seq(
          { frontHand: [10, 36], backHand: [-16, 24], blade: 118 },
          { frontHand: [4, 40], backHand: [34, -52], blade: 128 },
          { frontHand: [16, 32], backHand: [22, -18], blade: 84, frontFoot: [26, 0], backFoot: [-28, 0] },
        );
      case 'yuta-cursed-wave': // I 咒力冲击: two hands raise the katana
        // high behind the head, then a full overhead chop — the crescent
        // leaves the blade exactly as the chop crosses chest height.
        return seq(
          { frontHand: [-14, -70], backHand: [-28, -54], blade: -138 },
          { frontHand: [66, 34], backHand: [46, 20], blade: 44 },
          { frontHand: [40, 28], backHand: [18, 24], blade: 68, frontFoot: [36, 0], backFoot: [-34, 0] },
        );
      case 'yuta-copy': // L 复制术式: blade held vertical before the face, free hand forms the sign then opens
        return seq(
          { frontHand: [24, 16], backHand: [10, -18], blade: -90 },
          { frontHand: [24, 16], backHand: [58, -24], blade: -90 },
          { frontHand: [22, 26], backHand: [26, 2], blade: -62, frontFoot: [24, 0], backFoot: [-26, 0] },
        );
      case 'yuta-pure-love': { // H 全部都是借口: 2.5s rooted charge, both
        // hands gripping the katana toward the gathering orb, trembling
        // harder as it fills; then a thrust that launches the orb.
        if (t < def.startup) {
          const phase = t / def.startup;
          const settle = Math.min(1, t / 16); // snap into the stance
          const tremble = Math.sin(t * (0.9 + phase * 1.6)) * (0.6 + phase * 2.6);
          const sink = phase * 5; // braced lower as power builds
          return {
            frontHand: mixPt([18, 30], [27 + tremble * 0.5, 25 + sink], settle),
            backHand: mixPt([-12, 24], [13 + tremble * 0.4, 33 + sink], settle),
            blade: mix(70, -7 + tremble * 0.8, settle),
            frontFoot: mixPt([20, 0], [33, 0], settle),
            backFoot: mixPt([-30, 0], [-38, 0], settle),
          };
        }
        const thrust = released;
        const settleBack = recover;
        return {
          frontHand: mixPt(
            mixPt([27, 30], [78, 8], thrust), [38, 26], settleBack),
          backHand: mixPt(
            mixPt([13, 38], [-34, 20], thrust), [16, 24], settleBack),
          blade: mix(mix(-7, -3, thrust), 58, settleBack),
          frontFoot: [33 + thrust * 14 - settleBack * 12, 0],
          backFoot: [-38 - thrust * 6 + settleBack * 10, 0],
        };
      }
      case 'yuta-true-love': // G 真赝相爱: katana planted point-down, both hands on the pommel, head bowed
        return seq(
          { frontHand: [30, 6], backHand: [22, -4], blade: 86 },
          { frontHand: [30, 14], backHand: [24, 4], blade: 90 },
          { frontHand: [28, 20], backHand: [20, 10], blade: 90, frontFoot: [22, 0], backFoot: [-24, 0] },
        );
      case 'yuta-rct': // R 反转术式: blade tip resting down, free hand pressed to his own chest
        return seq(
          { frontHand: [18, 38], backHand: [2, 2], blade: 96 },
          { frontHand: [16, 40], backHand: [6, -6], blade: 100 },
          { frontHand: [18, 34], backHand: [8, 6], blade: 84, frontFoot: [22, 0], backFoot: [-24, 0] },
        );
      default:
        break;
    }
  }

  // ---- Yuji: dedicated cast poses (U fist-clash ignition, I 0.45s blood
  // condensation, G clasped soul-domain sign). L/H/R keep their poses
  // in the generic switch below.
  if (fighter.characterId === 'yuji') {
    const mix = (a, b, k) => a + (b - a) * k;
    const mixPt = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k)];
    switch (fighter.skillId) {
      case 'yuji-cursed-fist': { // U: sink with fists at his waist, slam
        // knuckles together in front of his chest to ignite the blue
        // flames, then settle into an enchanted guard.
        const clash = released;
        const settle = recover;
        return {
          frontHand: mixPt(mixPt([6, 36], [32, -4], clash), [30, 6], settle),
          backHand: mixPt(mixPt([-36, 36], [22, 4], clash), [4, 18], settle),
          frontFoot: mixPt([20, 0], [30, 0], clash),
          backFoot: mixPt([-30, 0], [-32, 0], clash),
        };
      }
      case 'yuji-blood-edge': { // I: 0.45s condensation — twist back, grip
        // the throwing wrist while blood gathers, then fling across.
        const at = bloodAnimTick(t);
        const fling = Math.max(0, Math.min(1, (at - 52) / 8));
        return {
          backHand: yujiBloodHand(t),
          frontHand: keyAt(BLOOD_FRONT_KEYS, at),
          frontFoot: fighter.grounded
            ? mixPt([18, 0], [38, 0], fling) : feet.frontFoot,
          backFoot: fighter.grounded
            ? mixPt([-34, 0], [-30, -7], fling) : feet.backFoot,
        };
      }
      case 'yuji-soul-domain': { // G: palms pressed together, fingers
        // interlaced before his face, pressing down as the domain opens.
        const press = released;
        return {
          frontHand: mixPt([30, -28], [33, -16], press),
          backHand: mixPt([23, -16], [26, -6], press),
          frontFoot: [30, 0], backFoot: [-32, 0],
        };
      }
      default:
        break;
    }
  }

  // ---- Jogo: dedicated crater/claw cast poses. U launches from the
  // crater, I is a stomp, L throws both arms up as the ring erupts,
  // H summons with arms to the sky then slams them down, G is his
  // mountain-peak hand sign.
  if (fighter.characterId === 'jogo') {
    const mix = (a, b, k) => a + (b - a) * k;
    const mixPt = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k)];
    const seq = (wind, rel, rec) => {
      const mid = {
        frontHand: mixPt(wind.frontHand, rel.frontHand, released),
        backHand: mixPt(wind.backHand, rel.backHand, released),
        frontFoot: mixPt(wind.frontFoot || feet.frontFoot,
          rel.frontFoot || feet.frontFoot, released),
        backFoot: mixPt(wind.backFoot || feet.backFoot,
          rel.backFoot || feet.backFoot, released),
      };
      return {
        frontHand: mixPt(mid.frontHand, rec.frontHand, recover),
        backHand: mixPt(mid.backHand, rec.backHand, recover),
        frontFoot: mixPt(mid.frontFoot, rec.frontFoot || feet.frontFoot, recover),
        backFoot: mixPt(mid.backFoot, rec.backFoot || feet.backFoot, recover),
      };
    };
    switch (fighter.skillId) {
      case 'jogo-ember-insects': // U 火山弹: crouch, head back, crater
        // charges, then the whole upper body thrusts forward to launch
        return seq(
          { frontHand: [-30, 34], backHand: [-44, 26], frontFoot: [28, 0], backFoot: [-34, 0] },
          { frontHand: [44, 40], backHand: [-52, 38], frontFoot: [44, 0], backFoot: [-38, -6] },
          { frontHand: [34, 30], backHand: [-28, 32], frontFoot: [34, 0], backFoot: [-32, 0] },
        );
      case 'jogo-magma-fist': // I 地底喷发: front leg raised high,
        // both claws up, then a full-body stomp + claw slam
        return seq(
          { frontHand: [16, -58], backHand: [-30, -48], frontFoot: [42, -58], backFoot: [-30, 0] },
          { frontHand: [62, 44], backHand: [34, 50], frontFoot: [58, 0], backFoot: [-34, 0] },
          { frontHand: [44, 34], backHand: [10, 38], frontFoot: [42, 0], backFoot: [-32, 0] },
        );
      case 'jogo-volcano-eruption': // L 火山环: sink low, claws spread
        // wide scraping the ground, then throw both arms skyward
        return seq(
          { frontHand: [52, 52], backHand: [-56, 50], frontFoot: [36, 0], backFoot: [-38, 0] },
          { frontHand: [40, -66], backHand: [-44, -60], frontFoot: [34, 0], backFoot: [-36, 0] },
          { frontHand: [36, -20], backHand: [-34, -14], frontFoot: [32, 0], backFoot: [-34, 0] },
        );
      case 'jogo-maximum-meteor': { // H 陨石降临: arms raised to the
        // sky trembling while the meteor gathers, then slam down
        if (t < def.startup) {
          const phase = t / def.startup;
          const tremble = Math.sin(t * (0.8 + phase * 1.8)) * (0.6 + phase * 2.4);
          return {
            frontHand: mixPt([20, 30], [36 + tremble, -70], Math.min(1, t / 12)),
            backHand: mixPt([-24, 30], [-40 - tremble, -64], Math.min(1, t / 12)),
            frontFoot: [32, 0], backFoot: [-34, 0],
          };
        }
        return seq(
          { frontHand: [36, -70], backHand: [-40, -64], frontFoot: [32, 0], backFoot: [-34, 0] },
          { frontHand: [68, 48], backHand: [40, 54], frontFoot: [48, 0], backFoot: [-40, -6] },
          { frontHand: [46, 36], backHand: [12, 40], frontFoot: [40, 0], backFoot: [-34, 0] },
        );
      }
      case 'jogo-coffin-iron-mountain': // G 盖棺铁围山: palms pressed,
        // fingers pointing up like a peak before his eye, pressing down
        return seq(
          { frontHand: [30, -34], backHand: [22, -26], frontFoot: [30, 0], backFoot: [-32, 0] },
          { frontHand: [34, -18], backHand: [26, -10], frontFoot: [32, 0], backFoot: [-34, 0] },
          { frontHand: [32, -8], backHand: [24, 0], frontFoot: [30, 0], backFoot: [-32, 0] },
        );
      case 'jogo-rct': // R: claw pressed to his own chest, head bowed
        return seq(
          { frontHand: [10, 6], backHand: [-30, 34], frontFoot: [28, 0], backFoot: [-32, 0] },
          { frontHand: [6, -4], backHand: [-34, 38], frontFoot: [28, 0], backFoot: [-32, 0] },
          { frontHand: [24, 22], backHand: [-26, 32], frontFoot: [30, 0], backFoot: [-32, 0] },
        );
      default:
        break;
    }
  }

  // ---- Kashimo: dedicated staff cast poses. frontHand = staff hand,
  // staff = staff angle in degrees (0 forward, -90 up, 90 down,
  // 180 back). U points the tip to mark, I swings the discharge out,
  // L whirls the staff to release stored charge, H raises it to call
  // the sky bolt down, G crouches then bursts into Mythical Beast.
  if (fighter.characterId === 'kashimo') {
    const mix = (a, b, k) => a + (b - a) * k;
    const mixPt = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k)];
    const seq = (wind, rel, rec) => {
      const mid = {
        frontHand: mixPt(wind.frontHand, rel.frontHand, released),
        backHand: mixPt(wind.backHand, rel.backHand, released),
        staff: mix(wind.staff, rel.staff, released),
        frontFoot: mixPt(wind.frontFoot || feet.frontFoot,
          rel.frontFoot || feet.frontFoot, released),
        backFoot: mixPt(wind.backFoot || feet.backFoot,
          rel.backFoot || feet.backFoot, released),
      };
      return {
        frontHand: mixPt(mid.frontHand, rec.frontHand, recover),
        backHand: mixPt(mid.backHand, rec.backHand, recover),
        staff: mix(mid.staff, rec.staff, recover),
        frontFoot: mixPt(mid.frontFoot, rec.frontFoot || feet.frontFoot, recover),
        backFoot: mixPt(mid.backFoot, rec.backFoot || feet.backFoot, recover),
      };
    };
    switch (fighter.skillId) {
      case 'kashimo-lightning-staff': // U 电荷标记: staff cocked back
        // over the shoulder, then the tip darts out to brand the enemy
        return seq(
          { frontHand: [-24, -40], backHand: [26, 18], staff: -142, frontFoot: [26, 0], backFoot: [-30, 0] },
          { frontHand: [64, -14], backHand: [-40, 26], staff: -6, frontFoot: [44, 0], backFoot: [-36, -4] },
          { frontHand: [42, 8], backHand: [-26, 26], staff: 36, frontFoot: [34, 0], backFoot: [-30, 0] },
        );
      case 'kashimo-electric-discharge': // I 雷电贯穿: staff swept
        // low behind him gathering charge, whipped forward to fire
        return seq(
          { frontHand: [-34, 34], backHand: [20, -22], staff: 152, frontFoot: [24, 0], backFoot: [-32, 0] },
          { frontHand: [68, -18], backHand: [-44, 30], staff: -14, frontFoot: [46, 0], backFoot: [-38, -6] },
          { frontHand: [46, 6], backHand: [-28, 28], staff: 28, frontFoot: [36, 0], backFoot: [-32, 0] },
        );
      case 'kashimo-thunder-dash': { // L 电荷释放: staff whirls
        // around his body as stored charge erupts outward
        const whirl = t < def.startup
          ? -120 + (t / Math.max(1, def.startup)) * 200
          : 80 + Math.min(1, (t - def.startup) / 8) * 280;
        return {
          frontHand: [34, -6], backHand: [-36, 22],
          staff: whirl % 360 > 180 ? (whirl % 360) - 360 : whirl % 360,
          frontFoot: [38, 0], backFoot: [-36, 0],
        };
      }
      case 'kashimo-lightning-strike': { // H 落雷: staff raised to
        // the sky trembling while the storm gathers, then slammed
        // down to call the bolt onto the target
        if (t < def.startup) {
          const phase = t / def.startup;
          const tremble = Math.sin(t * (0.9 + phase * 2)) * (0.6 + phase * 2.6);
          return {
            frontHand: mixPt([16, -20], [26 + tremble, -72], Math.min(1, t / 12)),
            backHand: mixPt([-20, 26], [-42 - tremble, -30], Math.min(1, t / 12)),
            staff: mix(-120, -94 + tremble * 1.4, Math.min(1, t / 12)),
            frontFoot: [30, 0], backFoot: [-32, 0],
          };
        }
        return seq(
          { frontHand: [26, -72], backHand: [-42, -30], staff: -94, frontFoot: [30, 0], backFoot: [-32, 0] },
          { frontHand: [70, 40], backHand: [-48, 34], staff: 52, frontFoot: [50, 0], backFoot: [-42, -6] },
          { frontHand: [48, 26], backHand: [-30, 30], staff: 76, frontFoot: [40, 0], backFoot: [-34, 0] },
        );
      }
      case 'kashimo-mythical-beast': { // G 幻兽琥珀: crouches low
        // gripping the staff across his back, then bursts upright as
        // the electric shroud ignites (buff aura drawn separately)
        if (t < def.startup) {
          const sink = Math.min(1, t / 14);
          const tremble = Math.sin(t * 1.7) * sink * 2.2;
          return {
            frontHand: mixPt([16, -20], [8 + tremble, 34], sink),
            backHand: mixPt([-20, 26], [-30 - tremble, 38], sink),
            staff: mix(-120, 96, sink),
            frontFoot: mixPt([30, 0], [36, 0], sink),
            backFoot: mixPt([-32, 0], [-38, 0], sink),
          };
        }
        return seq(
          { frontHand: [8, 34], backHand: [-30, 38], staff: 96, frontFoot: [36, 0], backFoot: [-38, 0] },
          { frontHand: [36, -68], backHand: [-48, -44], staff: -102, frontFoot: [34, -8], backFoot: [-34, 0] },
          { frontHand: [24, -30], backHand: [-34, 20], staff: -128, frontFoot: [32, 0], backFoot: [-32, 0] },
        );
      }
      case 'kashimo-rct': // R: staff planted point-down, free hand to chest
        return seq(
          { frontHand: [26, 10], backHand: [4, 4], staff: 84, frontFoot: [26, 0], backFoot: [-28, 0] },
          { frontHand: [26, 18], backHand: [2, -6], staff: 88, frontFoot: [26, 0], backFoot: [-28, 0] },
          { frontHand: [24, 24], backHand: [-14, 22], staff: 66, frontFoot: [28, 0], backFoot: [-30, 0] },
        );
      default:
        break;
    }
  }

  // ---- Mahito: dedicated transfiguration cast poses. morph* fields
  // feed AnimationController's grown shapes (spear-hand / extra arms
  // / torso warp / hammer), so the deformation is continuous through
  // startup, release and recovery.
  if (fighter.characterId === 'mahito') {
    const mix = (a, b, k) => a + (b - a) * k;
    const mixPt = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k)];
    const seq = (wind, rel, rec) => {
      const mid = {
        frontHand: mixPt(wind.frontHand, rel.frontHand, released),
        backHand: mixPt(wind.backHand, rel.backHand, released),
        frontFoot: mixPt(wind.frontFoot || feet.frontFoot,
          rel.frontFoot || feet.frontFoot, released),
        backFoot: mixPt(wind.backFoot || feet.backFoot,
          rel.backFoot || feet.backFoot, released),
        morphFront: mix(wind.morphFront || 0, rel.morphFront || 0, released),
        morphExtra: mix(wind.morphExtra || 0, rel.morphExtra || 0, released),
        morphTorso: mix(wind.morphTorso || 0, rel.morphTorso || 0, released),
        morphHammer: mix(wind.morphHammer || 0, rel.morphHammer || 0, released),
      };
      return {
        frontHand: mixPt(mid.frontHand, rec.frontHand, recover),
        backHand: mixPt(mid.backHand, rec.backHand, recover),
        frontFoot: mixPt(mid.frontFoot, rec.frontFoot || feet.frontFoot, recover),
        backFoot: mixPt(mid.backFoot, rec.backFoot || feet.backFoot, recover),
        morphFront: mix(mid.morphFront, rec.morphFront || 0, recover),
        morphExtra: mix(mid.morphExtra, rec.morphExtra || 0, recover),
        morphTorso: mix(mid.morphTorso, rec.morphTorso || 0, recover),
        morphHammer: mix(mid.morphHammer, rec.morphHammer || 0, recover),
      };
    };
    switch (fighter.skillId) {
      case 'mahito-soul-hand': // U 延展之臂: arm coils and visibly
        // stretches during startup, then spears out to full length
        return seq(
          { frontHand: [-30, 2], backHand: [-36, 36], frontFoot: [24, 0], backFoot: [-28, 0], morphFront: 0.3, morphExtra: 0.15 },
          { frontHand: [78, -4], backHand: [-48, 40], frontFoot: [46, 0], backFoot: [-36, -5], morphFront: 1, morphExtra: 0.3, morphTorso: 0.25 },
          { frontHand: [46, 20], backHand: [-28, 38], frontFoot: [34, 0], backFoot: [-28, 0], morphFront: 0.4, morphExtra: 0.1 },
        );
      case 'mahito-transfigured-human': // I 多臂乱舞: arms sprout
        // from his back/side, then he hurls the transfigured mass
        return seq(
          { frontHand: [-26, -34], backHand: [-40, -18], frontFoot: [25, 0], backFoot: [-28, 0], morphExtra: 0.65 },
          { frontHand: [70, -18], backHand: [48, 22], frontFoot: [44, 0], backFoot: [-36, -5], morphExtra: 1, morphFront: 0.3 },
          { frontHand: [42, 8], backHand: [8, 34], frontFoot: [33, 0], backFoot: [-28, 0], morphExtra: 0.45 },
        );
      case 'mahito-soul-multiplicity': // L 灵魂变形突袭: body
        // compresses into a crouched knot, then elongates through
        return seq(
          { frontHand: [6, 42], backHand: [-24, 44], frontFoot: [30, 0], backFoot: [-34, 0], morphTorso: 0.35, morphExtra: 0.4 },
          { frontHand: [76, 2], backHand: [54, 30], frontFoot: [52, 0], backFoot: [-44, -8], morphTorso: 1, morphExtra: 0.8, morphFront: 0.5 },
          { frontHand: [46, 24], backHand: [12, 38], frontFoot: [36, 0], backFoot: [-30, 0], morphTorso: 0.4, morphExtra: 0.3 },
        );
      case 'mahito-instant-spirit': { // H 遍杀即灵体: rises tall
        // and elongated while the form perfects, trembling, then
        // thrusts the soul impact out
        if (t < def.startup) {
          const phase = t / def.startup;
          const rise = Math.min(1, t / 16);
          const tremble = Math.sin(t * (1 + phase * 1.8))
            * (0.6 + phase * 2.2);
          return {
            frontHand: mixPt([24, 34], [44 + tremble, -58], rise),
            backHand: mixPt([-22, 38], [-48 - tremble, -44], rise),
            frontFoot: mixPt([25, 0], [28, 0], rise),
            backFoot: mixPt([-26, 0], [-30, 0], rise),
            morphFront: phase * 0.45,
            morphExtra: 0.3 + phase * 0.7,
            morphTorso: phase * 0.55,
            morphHammer: phase * 0.35,
          };
        }
        return seq(
          { frontHand: [44, -58], backHand: [-48, -44], frontFoot: [28, 0], backFoot: [-30, 0], morphFront: 0.45, morphExtra: 1, morphTorso: 0.55, morphHammer: 0.35 },
          { frontHand: [82, -6], backHand: [-54, 30], frontFoot: [50, 0], backFoot: [-42, -6], morphFront: 1, morphExtra: 0.8, morphTorso: 0.8, morphHammer: 0.6 },
          { frontHand: [48, 22], backHand: [-28, 36], frontFoot: [36, 0], backFoot: [-30, 0], morphFront: 0.35, morphExtra: 0.4, morphTorso: 0.3, morphHammer: 0.15 },
        );
      }
      case 'mahito-self-embodiment': // G 自闭圆顿裹: fingers
        // interlaced before his face — his signature domain sign —
        // pressing together as the giant hands close around them
        return seq(
          { frontHand: [30, -30], backHand: [21, -19], frontFoot: [27, 0], backFoot: [-29, 0], morphExtra: 0.3 },
          { frontHand: [34, -22], backHand: [25, -12], frontFoot: [29, 0], backFoot: [-31, 0], morphExtra: 0.65 },
          { frontHand: [32, -14], backHand: [23, -5], frontFoot: [27, 0], backFoot: [-29, 0], morphExtra: 0.4 },
        );
      case 'mahito-rct': // R: palm pressed to his own chest, stitches
        // knitting the soul back together, head bowed then lifted
        return seq(
          { frontHand: [8, 4], backHand: [-28, 38], frontFoot: [25, 0], backFoot: [-27, 0], morphExtra: 0.2 },
          { frontHand: [4, -6], backHand: [-34, 42], frontFoot: [25, 0], backFoot: [-27, 0], morphExtra: 0.45 },
          { frontHand: [24, 26], backHand: [-24, 38], frontFoot: [26, 0], backFoot: [-27, 0], morphExtra: 0.15 },
        );
      default:
        break;
    }
  }

  // ---- Toji: weapon skill poses. weapon/weaponAngle ride the pose
  // so AnimationController draws the right armament in the hand.
  if (fighter.characterId === 'toji') {
    const mix = (a, b, k) => a + (b - a) * k;
    const mixPt = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k)];
    const seq = (wind, rel, rec, weapon, angWind, angRel) => {
      const mid = {
        frontHand: mixPt(wind.frontHand, rel.frontHand, released),
        backHand: mixPt(wind.backHand, rel.backHand, released),
        frontFoot: mixPt(wind.frontFoot || feet.frontFoot,
          rel.frontFoot || feet.frontFoot, released),
        backFoot: mixPt(wind.backFoot || feet.backFoot,
          rel.backFoot || feet.backFoot, released),
        weapon, weaponAngle: mix(angWind, angRel, released),
      };
      return {
        frontHand: mixPt(mid.frontHand, rec.frontHand, recover),
        backHand: mixPt(mid.backHand, rec.backHand, recover),
        frontFoot: mixPt(mid.frontFoot, rec.frontFoot || feet.frontFoot, recover),
        backFoot: mixPt(mid.backFoot, rec.backFoot || feet.backFoot, recover),
        weapon, weaponAngle: mid.weaponAngle,
      };
    };
    switch (fighter.skillId) {
      case 'toji-inverted-spear': // U: coil, then vanish-stab through
        return seq(
          { frontHand: [-24, -30], backHand: [30, -20], frontFoot: [24, 0], backFoot: [-34, 0] },
          { frontHand: [96, -16], backHand: [-52, 22], frontFoot: [52, 0], backFoot: [-44, -6] },
          { frontHand: [58, 2], backHand: [-34, 26], frontFoot: [40, 0], backFoot: [-34, 0] },
          'spear', 2.6, -0.05);
      case 'toji-soul-split': // I: iaido draw, blade flashes horizontal
        return seq(
          { frontHand: [-38, 26], backHand: [26, -6], frontFoot: [26, 0], backFoot: [-30, 0] },
          { frontHand: [88, -34], backHand: [-48, 6], frontFoot: [48, 0], backFoot: [-38, 0] },
          { frontHand: [52, -12], backHand: [-30, 20], frontFoot: [38, 0], backFoot: [-32, 0] },
          'soul', 2.9, -0.12);
      case 'toji-chain': // L: whole-body spin, chain whips out wide
        return seq(
          { frontHand: [-52, -58], backHand: [40, -34], frontFoot: [26, 0], backFoot: [-32, 0] },
          { frontHand: [94, -26], backHand: [-58, -8], frontFoot: [54, 0], backFoot: [-46, 0] },
          { frontHand: [60, -6], backHand: [-36, 18], frontFoot: [42, 0], backFoot: [-36, 0] },
          'chain', 2.7, -0.05);
      case 'toji-tyrant': { // H: three-weapon lethal combo cycle
        const phase = Math.floor(t / 9) % 3;
        const weapons = ['staff', 'soul', 'spear'];
        const strike = Math.sin(Math.min(1, (t % 9) / 9) * Math.PI);
        return {
          frontHand: [-30 + strike * 118, -64 + strike * 52],
          backHand: [34 - strike * 84, -18 + strike * 30],
          frontFoot: [30 + strike * 26, 0],
          backFoot: [-32 - strike * 14, -strike * 5],
          weapon: weapons[phase],
          weaponAngle: -2.2 + strike * 2.3,
        };
      }
      case 'toji-hunt': // G: crouch, muscles tense, head up grinning
        return seq(
          { frontHand: [30, 34], backHand: [-30, 38], frontFoot: [34, 0], backFoot: [-36, 0] },
          { frontHand: [44, -52], backHand: [-44, -38], frontFoot: [40, 0], backFoot: [-40, 0] },
          { frontHand: [40, -30], backHand: [-36, -12], frontFoot: [36, 0], backFoot: [-36, 0] },
          'staff', 1.8, -1.1);
      case 'toji-body': // R: spear planted, chest heaves, veins settle
        return seq(
          { frontHand: [30, 44], backHand: [-8, -6], frontFoot: [28, 0], backFoot: [-30, 0] },
          { frontHand: [34, 52], backHand: [2, -22], frontFoot: [28, 0], backFoot: [-30, 0] },
          { frontHand: [36, 20], backHand: [-20, 18], frontFoot: [30, 0], backFoot: [-30, 0] },
          'spear', 1.5, 1.55);
      default:
        break;
    }
  }

  // ---- Newcomers: dedicated skill poses (blade = weapon angle deg).
  if (['nanami', 'maki', 'megumi', 'nobara', 'yuki', 'higuruma'].includes(fighter.characterId)) {
    const mix = (a, b, k) => a + (b - a) * k;
    const mixPt = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k)];
    const seq = (wind, rel, rec) => {
      const mid = {
        frontHand: mixPt(wind.frontHand, rel.frontHand, released),
        backHand: mixPt(wind.backHand, rel.backHand, released),
        frontFoot: mixPt(wind.frontFoot || feet.frontFoot,
          rel.frontFoot || feet.frontFoot, released),
        backFoot: mixPt(wind.backFoot || feet.backFoot,
          rel.backFoot || feet.backFoot, released),
        blade: mix(wind.blade ?? 40, rel.blade ?? 40, released),
      };
      return {
        frontHand: mixPt(mid.frontHand, rec.frontHand, recover),
        backHand: mixPt(mid.backHand, rec.backHand, recover),
        frontFoot: mixPt(mid.frontFoot, rec.frontFoot || feet.frontFoot, recover),
        backFoot: mixPt(mid.backFoot, rec.backFoot || feet.backFoot, recover),
        blade: mix(mid.blade, rec.blade ?? 40, recover),
      };
    };
    const P = {
      // Nanami
      'nanami-blunt-sweep': [[-44, -40], [88, 10], [54, 16], -120, 30],
      'nanami-rubble': [[-20, -66], [58, 52], [40, 30], -140, 70],
      'nanami-tie-bind': [[-30, -18], [92, -24], [56, -8], 20, -10],
      'nanami-overtime-ult': [[-38, -58], [98, 6], [60, 12], -130, 24],
      'nanami-overtime-form': [[22, -44], [44, -66], [36, -30], 70, -40],
      'nanami-rct': [[16, 30], [30, -20], [26, 6], 80, 60],
      // Maki
      'maki-soul-flash': [[-36, -24], [98, -10], [58, 4], -110, 6],
      'maki-playful-cloud': [[-48, -52], [86, -20], [52, 0], -140, 20],
      'maki-sky-step': [[-30, 20], [84, 44], [50, 26], 60, 52],
      'maki-soul-annihilation': [[-44, -62], [96, -6], [58, 8], -140, 18],
      'maki-asura': [[30, 36], [48, -56], [42, -32], -60, -80],
      'maki-limit': [[28, 38], [46, -50], [40, -26], -40, -70],
      // Megumi hand-shadow gestures
      'megumi-divine-dog': [[18, 34], [36, 40], [26, 30], 40, 40],
      'megumi-nue': [[14, 26], [44, -34], [30, -8], 30, -20],
      'megumi-max-elephant': [[-16, 30], [74, 6], [46, 14], 20, 10],
      'megumi-mahoraga': [[20, 36], [52, -64], [38, -34], 40, -30],
      'megumi-shadow-garden': [[22, 38], [48, 44], [34, 34], 40, 40],
      'megumi-round-deer': [[16, 28], [38, -26], [28, 2], 40, 20],
      // Nobara hammer
      'nobara-nails': [[-40, -48], [86, -16], [52, 0], -130, -6],
      'nobara-hairpin': [[-24, -60], [64, 30], [44, 14], -120, 44],
      'nobara-resonance': [[-34, -70], [58, 44], [42, 22], -140, 62],
      'nobara-ult-resonance': [[-42, -76], [70, 52], [48, 28], -150, 70],
      'nobara-nail-array': [[26, -30], [48, -68], [40, -40], -70, -96],
      // Yuki
      'yuki-star-punch': [[-42, -20], [100, -6], [60, 6], 10, 4],
      'yuki-garuda-cannon': [[-20, 24], [52, -30], [38, -6], 30, -10],
      'yuki-garuda-bind': [[-28, -36], [84, -18], [52, -2], 20, -8],
      'yuki-black-hole': [[-30, -52], [78, -30], [54, -14], 20, -6],
      'yuki-star-limit': [[28, 34], [50, -60], [42, -34], 10, -40],
      'yuki-rct': [[16, 28], [34, -24], [28, 2], 30, 10],
      // Higuruma gavel / papers / adjourn / executioner / domain seal
      'higuruma-gavel': [[-30, -72], [64, 48], [44, 26], -130, 66],
      'higuruma-evidence': [[-42, -30], [88, -22], [54, -2], 30, -16],
      'higuruma-adjourn': [[24, -40], [38, -78], [34, -44], -60, -96],
      'higuruma-executioner': [[-46, -64], [96, -2], [58, 12], -140, 16],
      'higuruma-deadly-sentencing': [[20, 34], [46, -70], [38, -40], 60, -84],
      'higuruma-rct': [[16, 28], [32, -22], [27, 4], 70, 52],
    }[fighter.skillId];
    if (P) {
      const [windHand, relHand, recHand, bladeWind, bladeRel] = P;
      const kick = fighter.skillId === 'yuki-garuda-cannon';
      return seq(
        { frontHand: windHand, backHand: [-26, 22], blade: bladeWind,
          frontFoot: kick ? [18, 6] : feet.frontFoot, backFoot: feet.backFoot },
        { frontHand: relHand, backHand: [-48, 14], blade: bladeRel,
          frontFoot: kick ? [84, -58] : [48, fighter.grounded ? 0 : -18],
          backFoot: [-38, fighter.grounded ? 0 : -30] },
        { frontHand: recHand, backHand: [-30, 20], blade: bladeRel + 24,
          frontFoot: feet.frontFoot, backFoot: feet.backFoot },
      );
    }
  }

  // ---- Kenjaku: conductor cast poses. He raises a hand and the
  // spirits obey — U points a summon out, I conducts the swarm with
  // both hands, L presses gravity down then lifts it, H gathers the
  // vortex between his palms and pushes it out, G is a steepled
  // sign before his chest as the womb domain opens.
  if (fighter.characterId === 'kenjaku') {
    const mix = (a, b, k) => a + (b - a) * k;
    const mixPt = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k)];
    const seq = (wind, rel, rec) => {
      const mid = {
        frontHand: mixPt(wind.frontHand, rel.frontHand, released),
        backHand: mixPt(wind.backHand, rel.backHand, released),
        frontFoot: mixPt(wind.frontFoot || feet.frontFoot,
          rel.frontFoot || feet.frontFoot, released),
        backFoot: mixPt(wind.backFoot || feet.backFoot,
          rel.backFoot || feet.backFoot, released),
      };
      return {
        frontHand: mixPt(mid.frontHand, rec.frontHand, recover),
        backHand: mixPt(mid.backHand, rec.backHand, recover),
        frontFoot: mixPt(mid.frontFoot, rec.frontFoot || feet.frontFoot, recover),
        backFoot: mixPt(mid.backFoot, rec.backFoot || feet.backFoot, recover),
      };
    };
    switch (fighter.skillId) {
      case 'kenjaku-gravity-wave': // U 咒灵召唤: sleeve raised, palm
        // opens a summoning ripple, then two fingers point the
        // spirit at its prey
        return seq(
          { frontHand: [18, -46], backHand: [-16, 34], frontFoot: [23, 0], backFoot: [-25, 0] },
          { frontHand: [66, -12], backHand: [-34, 36], frontFoot: [38, 0], backFoot: [-30, 0] },
          { frontHand: [44, 2], backHand: [-24, 34], frontFoot: [30, 0], backFoot: [-27, 0] },
        );
      case 'kenjaku-cursed-spirit': // I 咒灵群袭: both hands rise
        // and sweep apart, conducting the swarm in from both sides
        return seq(
          { frontHand: [30, -52], backHand: [-36, -40], frontFoot: [24, 0], backFoot: [-26, 0] },
          { frontHand: [64, 18], backHand: [40, 38], frontFoot: [42, 0], backFoot: [-34, -4] },
          { frontHand: [44, 10], backHand: [6, 34], frontFoot: [32, 0], backFoot: [-28, 0] },
        );
      case 'kenjaku-uzumaki': // L 反重力术式: palm presses the field
        // down, then fingers lift and the ground lets go
        return seq(
          { frontHand: [36, 44], backHand: [-14, 30], frontFoot: [28, 0], backFoot: [-30, 0] },
          { frontHand: [48, -58], backHand: [-40, -34], frontFoot: [36, -8], backFoot: [-32, 0] },
          { frontHand: [40, -28], backHand: [-26, 18], frontFoot: [30, 0], backFoot: [-28, 0] },
        );
      case 'kenjaku-gravity-collapse': { // H 极之番・漩涡: palms
        // circle each other gathering spirits into the vortex,
        // trembling as it compresses, then both hands push it out
        if (t < def.startup) {
          const phase = t / def.startup;
          const settle = Math.min(1, t / 14);
          const tremble = Math.sin(t * (0.9 + phase * 1.9))
            * (0.6 + phase * 2.6);
          const orbit = Math.sin(t * 0.55) * 7;
          return {
            frontHand: mixPt([24, -6],
              [40 + orbit + tremble, -34 - phase * 8], settle),
            backHand: mixPt([-14, 34],
              [24 - orbit - tremble, -14 - phase * 6], settle),
            frontFoot: mixPt([23, 0], [32, 0], settle),
            backFoot: mixPt([-25, 0], [-34, 0], settle),
          };
        }
        return seq(
          { frontHand: [42, -42], backHand: [22, -20], frontFoot: [32, 0], backFoot: [-34, 0] },
          { frontHand: [78, -8], backHand: [58, 16], frontFoot: [48, 0], backFoot: [-40, -5] },
          { frontHand: [48, 10], backHand: [8, 34], frontFoot: [36, 0], backFoot: [-30, 0] },
        );
      }
      case 'kenjaku-womb-profusion': // G 胎藏遍野: fingertips
        // steepled before his chest, head bowed, pressing the sign
        // together as the womb membrane closes over the arena
        return seq(
          { frontHand: [30, -24], backHand: [20, -12], frontFoot: [26, 0], backFoot: [-28, 0] },
          { frontHand: [34, -14], backHand: [24, -3], frontFoot: [28, 0], backFoot: [-30, 0] },
          { frontHand: [32, -6], backHand: [22, 5], frontFoot: [26, 0], backFoot: [-28, 0] },
        );
      case 'kenjaku-rct': // R: fingertips to the forehead stitch,
        // then palm pressed over his heart
        return seq(
          { frontHand: [16, -52], backHand: [-18, 34], frontFoot: [23, 0], backFoot: [-25, 0] },
          { frontHand: [8, -8], backHand: [-24, 36], frontFoot: [23, 0], backFoot: [-25, 0] },
          { frontHand: [26, 8], backHand: [-20, 34], frontFoot: [24, 0], backFoot: [-26, 0] },
        );
      default:
        break;
    }
  }

  if (fighter.skillId === 'yuji-black-flash-rush') {
    // 黑闪连击 independent keyframes on the 57-tick skill timeline:
    // 蓄势 sink + fists pulled to waist (0-28) -> 连打 alternating
    // full-extension punches (28-50) -> 终结蓄力 slow pull-back
    // (50-54) -> 终结拳 full-body drive (54-57, recovery tail).
    const mix = (a, b, k) => a + (b - a) * k;
    const mixPt = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k)];
    if (t < 28) {
      const k = t / 28;
      const e = k * k * (3 - 2 * k);
      const tremble = Math.sin(t * 1.7) * (0.6 + k * 2.2);
      return {
        frontHand: mixPt([27, 14], [2 + tremble, 34], e),
        backHand: mixPt([-17, 21], [-30 - tremble, 30], e),
        frontFoot: mixPt([25, 0], [34, 0], e),
        backFoot: mixPt([-27, 0], [-38, 0], e),
      };
    }
    if (t < 50) {
      const swing = Math.sin(((t - 28) / 5.5) * Math.PI);
      const drive = Math.min(1, (t - 28) / 6);
      return {
        frontHand: [26 + Math.max(0, swing) * 76 * drive,
          -12 + swing * 24],
        backHand: [22 + Math.max(0, -swing) * 80 * drive,
          8 - swing * 24],
        frontFoot: [34 + Math.max(0, swing) * 10, 0],
        backFoot: [-38 + Math.max(0, -swing) * 8, -Math.max(0, -swing) * 5],
      };
    }
    if (t < 54) { // slow-motion wind-back for the finisher
      const k = (t - 50) / 4;
      const e = k * k;
      return {
        frontHand: mixPt([70, -6], [-24, 26], e),
        backHand: mixPt([-6, 30], [16, -26], e),
        frontFoot: [36, 0], backFoot: [-42, 0],
      };
    }
    const k = Math.min(1, (t - 54) / 3);
    const e = 1 - (1 - k) * (1 - k);
    return {
      frontHand: mixPt([-24, 26], [104, -8], e),
      backHand: mixPt([16, -26], [-44, 34], e),
      frontFoot: mixPt([36, 0], [52, 0], e),
      backFoot: mixPt([-42, 0], [-48, -7], e),
    };
  }

  switch (def.animation) {
    case 'dismantle-cross': { // 解十字围杀: four finger-flick cuts,
      // one per incoming slash (top -> bottom -> left -> right),
      // timed to the 9-tick stagger after the 9-tick startup.
      const keys = [
        [0, 18, 8, -14, 26], [9, 34, -58, -20, 30], // raise, flick down (top slash)
        [14, 46, 30, -16, 24], [18, 30, 52, -22, 18], // sweep up (bottom slash)
        [23, -6, -20, -30, 30], [27, 62, -16, -18, 26], // cut right (left slash)
        [32, 66, 14, -14, 22], [36, 2, 6, -26, 30], // cut back left (right slash)
        [41, 24, 14, -16, 24],
      ];
      let a = keys[0]; let b = keys[keys.length - 1];
      for (let i = 1; i < keys.length; i += 1) {
        if (t <= keys[i][0]) { a = keys[i - 1]; b = keys[i]; break; }
      }
      const k = Math.max(0, Math.min(1, (t - a[0]) / Math.max(1, b[0] - a[0])));
      const e = k * k * (3 - 2 * k);
      const mix = (x, y) => x + (y - x) * e;
      return {
        frontHand: [mix(a[1], b[1]), mix(a[2], b[2])],
        backHand: [mix(a[3], b[3]), mix(a[4], b[4])],
        ...feet,
      };
    }
    case 'point': // Blue: two-finger point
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
    case 'slam': // 蜘蛛之网: 双掌高举蓄斩 -> 猛砸地面裂网 -> 按地收拢
      return {
        frontHand: [24 - pull * 16 + extend * 22, -88 * pull + extend * 122],
        backHand: [2 - pull * 14 + extend * 10, -80 * pull + extend * 114],
        frontFoot: [34, 0], backFoot: [-34, 0],
      };
    case 'bow': { // Fire Arrow: full draw to the cheek, trembling
      // at full tension, then the string hand snaps through.
      const tremble = pull > 0.85 ? Math.sin(t * 2.1) * 1.8 : 0;
      return {
        frontHand: [66, -18],
        backHand: [66 - pull * 74 + extend * 52, -18 + tremble],
        frontFoot: [34, 0], backFoot: [-36, 0],
      };
    }
    case 'palm': // Red: open palm thrust
      return {
        frontHand: [24 - pull * 30 + extend * 66, -4],
        backHand: [-22, 26], ...feet,
      };
    case 'infinity': // arms spread, barrier up
      return {
        frontHand: [52, -6], backHand: [-52, -6], ...feet,
      };
    case 'purple': { // Hollow Purple: palms orbit the fusing core,
      // then both hands drive it forward together.
      const orbit = Math.sin(t * 0.55) * (1 - extend) * 15;
      return {
        frontHand: [34 - pull * 10 + extend * 52, -30 + orbit + extend * 16],
        backHand: [30 - pull * 8 + extend * 48, -6 - orbit + extend * 4],
        frontFoot: [30, 0], backFoot: [-32, 0],
      };
    }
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
    case 'uppercut': { // 虎杖吸附升龙: 蓄力下沉 -> 飞扑前冲 -> 升龙冲天
      const phase = fighter.uppercutHoming?.phase;
      if (phase === 'fly') {
        // Streamlined dive: lead fist spears toward the lock point,
        // body trailing, legs kicked back by the slipstream.
        return {
          frontHand: [66, -10], backHand: [-34, 26],
          frontFoot: [-30, 16], backFoot: [-46, 30],
        };
      }
      if (phase === 'rise') {
        return {
          frontHand: [38, -118], backHand: [2, 18],
          frontFoot: [26, -18], backFoot: [-24, -6],
        };
      }
      // charge: deep crouch sink, fist cocked low at the hip.
      const sink = Math.min(1, t / 11);
      return {
        frontHand: [16 - sink * 14, 30 + sink * 8],
        backHand: [30, 6 - sink * 4],
        frontFoot: [34, 0], backFoot: [-34, 0],
      };
    }
    case 'barrage': { // Yuji H: alternating afterimage punches
      const swing = Math.sin((t / 5) * Math.PI);
      return {
        frontHand: [30 + Math.max(0, swing) * 66, -14 + swing * 22],
        backHand: [30 + Math.max(0, -swing) * 66, 6 - swing * 22],
        frontFoot: [30, 0], backFoot: [-30, 0],
      };
    }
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
