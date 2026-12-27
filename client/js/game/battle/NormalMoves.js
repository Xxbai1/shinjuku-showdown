/**
 * NormalMoves v2.30 — every fighter owns a brand-new, fully distinct
 * four-hit normal module (plus air1/air2/dashAttack): anticipation /
 * strike / recovery keyframes, footwork, lean profile and an effect
 * language that belongs to that character alone. No reskins: Gojo's
 * palm + teleport-step, Sukuna's fingertip slashes, Yuji's fist /
 * elbow / knee, Yuta's iaido, Kashimo's staff forms, Mahito's morph
 * limbs, Jogo's flame claws, Kenjaku conducting spirits, Toji's four
 * weapons in rotation, Nanami's ratio blunt-blade, Maki's dual
 * blades, Megumi's shadow fist + shikigami assist, Nobara's hammer
 * and nails, Yuki's virtual-mass fists + Garuda, Higuruma's gavel.
 *
 * Presentation only: frame data / hitboxes / damage stay in
 * shared/combat.mjs (attackFor). Strike keyframes put the fist or
 * weapon at the hitbox front; the FX reach is derived from the real
 * hitbox so arcs always land where the判定 lands.
 */

// Pose shorthand: fh/bh = front/back hand, ff/bf = front/back foot,
// fe/be = pinned elbows. Extra fields ride through interpolation:
// blade/blade2 (deg), staff (deg), weapon/weaponAngle (Toji),
// morph* (Mahito deformation amounts).
const P = (fh, bh, ff, bf, extra = {}) => ({
  frontHand: fh, backHand: bh, frontFoot: ff, backFoot: bf, ...extra,
});
const M = (name, lean, crouch, wind, strike, rec) => ({
  name, lean, crouch, wind, strike, rec,
});

export const NORMAL_MOVES = {
  // 五条悟 — open-palm strikes + teleport footwork. He never punches:
  // flick palm, backhand palm sweep, blink-step rib palm, double
  // palm Infinity push. Blue ripple rings, ghost afterimages.
  gojo: {
    fx: 'ripple', main: 0x33aaff, deep: 0x1450c8,
    idle: P([24, 6], [-18, 22], [24, 0], [-26, 0]),
    moves: {
      ground1: M('弹指掌', [-8, 14], 3,
        P([6, -14], [-22, 26], [22, 0], [-26, 0]),
        P([82, -10], [-34, 30], [40, 0], [-30, 0]),
        P([48, 2], [-24, 26], [32, 0], [-27, 0])),
      ground2: M('反手掌扫', [-14, 18], 5,
        P([38, 18], [-30, -20], [24, 0], [-27, 0]),
        P([-28, 26], [86, -16], [42, 0], [-34, -4]),
        P([2, 22], [50, -2], [32, 0], [-28, 0])),
      ground3: M('瞬移步肋掌', [-6, 22], 9,
        P([14, 30], [-26, 10], [10, -6], [-34, 0]),
        P([78, 30], [-40, 2], [52, 0], [-18, -8]),
        P([44, 26], [-28, 12], [36, 0], [-26, 0])),
      ground4: M('双掌无下限推', [-16, 24], 7,
        P([-16, -30], [-38, -18], [22, 0], [-29, 0]),
        P([80, -4], [72, 20], [48, 0], [-38, -6]),
        P([46, 8], [30, 24], [34, 0], [-29, 0])),
      air1: M('空掌劈', [-10, 16], 2,
        P([2, -48], [-30, -16], [24, -24], [-16, -42]),
        P([76, 18], [-38, 16], [32, -14], [-22, -34]),
        P([44, 14], [-26, 18], [27, -20], [-19, -38])),
      air2: M('双掌下压', [-12, 20], 2,
        P([-14, -54], [-36, -40], [22, -28], [-18, -44]),
        P([70, 44], [54, 52], [36, -12], [-26, -28]),
        P([42, 32], [24, 38], [29, -20], [-22, -36])),
      dashAttack: M('瞬身掌', [-4, 26], 10,
        P([-24, 16], [-42, 28], [34, -3], [-42, -10]),
        P([92, -6], [-44, 30], [54, 0], [-40, -6]),
        P([52, 6], [-30, 28], [40, 0], [-33, 0])),
    },
  },
  // 宿傩 — fingertip slashes only, contemptuous minimal motion:
  // two-finger flick, backhand finger rake, low rising finger sweep,
  // overhead finger chop. Thin red-black slash streaks, no arcs.
  sukuna: {
    fx: 'fingerSlash', main: 0xff3355, deep: 0x5e0a1e,
    idle: P([34, 2], [-26, 18], [30, 0], [-32, 0]),
    moves: {
      ground1: M('双指弹斩', [-6, 12], 4,
        P([18, -22], [-28, 22], [28, 0], [-32, 0]),
        P([88, -14], [-36, 26], [44, 0], [-34, 0]),
        P([52, -4], [-28, 24], [34, 0], [-32, 0])),
      ground2: M('反手指爪', [-12, 16], 6,
        P([36, 24], [-40, -30], [29, 0], [-32, 0]),
        P([-24, 30], [92, -26], [46, 0], [-38, -5]),
        P([6, 26], [54, -8], [35, 0], [-32, 0])),
      ground3: M('低身指扫', [-10, 18], 13,
        P([-20, 40], [-38, 24], [26, 0], [-34, 0]),
        P([84, -34], [-42, 28], [46, -6], [-36, 0]),
        P([48, -16], [-30, 26], [35, 0], [-32, 0])),
      ground4: M('指尖十字斩', [-15, 20], 8,
        P([-24, -52], [-44, -36], [28, 0], [-33, 0]),
        P([86, 30], [64, 44], [50, 0], [-40, -6]),
        P([50, 22], [28, 32], [38, 0], [-33, 0])),
      air1: M('空指斜斩', [-8, 14], 2,
        P([-8, -50], [-34, -24], [26, -24], [-18, -42]),
        P([82, 22], [-40, 20], [34, -14], [-24, -34]),
        P([48, 16], [-28, 22], [29, -20], [-21, -38])),
      air2: M('空指十字落', [-12, 18], 2,
        P([-20, -58], [-42, -42], [24, -28], [-20, -44]),
        P([78, 48], [56, 56], [38, -12], [-28, -28]),
        P([46, 34], [26, 40], [31, -20], [-24, -36])),
      dashAttack: M('滑步指刺', [-2, 24], 11,
        P([-16, 8], [-46, 24], [38, -3], [-46, -10]),
        P([98, -10], [-48, 28], [56, 0], [-42, -6]),
        P([56, 2], [-34, 26], [42, 0], [-35, 0])),
    },
  },
  // 虎杖悠仁 — fist / elbow / knee, full-body weight: step jab,
  // rotating cross, spinning elbow (tip foremost), flying knee.
  yuji: {
    fx: 'fistCone', main: 0xff7a59, deep: 0xc2183a,
    idle: P([27, 12], [6, 18], [26, 0], [-28, 0]),
    moves: {
      ground1: M('踏步刺拳', [-7, 16], 8,
        P([12, 0], [4, 18], [24, 0], [-28, 0]),
        P([84, -2], [2, 20], [42, 0], [-32, 0]),
        P([48, 6], [6, 18], [32, 0], [-28, 0])),
      ground2: M('转体后手拳', [-13, 19], 9,
        P([24, 16], [-34, 2], [25, 0], [-30, 0]),
        P([-16, 24], [92, -4], [44, 0], [-40, -7]),
        P([8, 20], [52, 6], [33, 0], [-30, 0])),
      ground3: M('旋身肘击', [-18, 26], 10,
        P([8, 10], [-30, 16], [20, 0], [-30, 0],
          { frontElbow: [-14, 30], backElbow: [-34, 34] }),
        P([18, -16], [2, -30], [26, 0], [12, -6],
          { frontElbow: [74, -8], backElbow: [-12, 8] }),
        P([20, 2], [-8, -10], [27, 0], [-16, 0],
          { frontElbow: [44, 6], backElbow: [-22, 20] })),
      ground4: M('飞膝冲顶', [-14, 22], 12,
        P([-12, 26], [-36, 14], [22, 0], [-30, 0]),
        P([-30, -34], [-48, -10], [86, -58], [-34, -14]),
        P([-6, -6], [-30, 10], [48, -18], [-30, 0])),
      air1: M('空肘下砸', [-9, 15], 2,
        P([0, -42], [-30, -18], [24, -24], [-16, -42],
          { frontElbow: [-12, -24] }),
        P([30, 22], [-36, 18], [32, -14], [-22, -34],
          { frontElbow: [72, 30] }),
        P([34, 18], [-24, 20], [27, -20], [-19, -38],
          { frontElbow: [46, 24] })),
      air2: M('双拳陨落', [-12, 20], 2,
        P([-16, -56], [-38, -42], [22, -28], [-18, -44]),
        P([72, 46], [52, 54], [36, -12], [-26, -28]),
        P([44, 32], [24, 38], [29, -20], [-22, -36])),
      dashAttack: M('冲刺重拳', [-3, 25], 11,
        P([-20, 14], [-42, 22], [36, -3], [-44, -10]),
        P([94, -4], [-46, 26], [56, 0], [-42, -6]),
        P([54, 6], [-32, 24], [42, 0], [-35, 0])),
    },
  },
  // 乙骨忧太 — katana iaido only: draw slash, overhead chop, lunge
  // thrust, rising moon slash. Blue-white crescents.
  yuta: {
    fx: 'crescent', main: 0xbfe9ff, deep: 0x3f8fd8,
    idle: P([20, 30], [-15, 25], [24, 0], [-27, 0], { blade: 64 }),
    moves: {
      ground1: M('居合拔刀', [-9, 15], 7,
        P([-14, 25], [-24, 16], [20, 0], [-28, 0], { blade: 176 }),
        P([78, -4], [-30, 22], [40, 0], [-30, 0], { blade: -6 }),
        P([42, 16], [-18, 24], [29, 0], [-27, 0], { blade: 38 })),
      ground2: M('过头斜劈', [-13, 18], 6,
        P([-18, -54], [-30, -40], [22, 0], [-29, 0], { blade: -126 }),
        P([76, 32], [54, 18], [42, 0], [-31, 0], { blade: 44 }),
        P([36, 30], [14, 26], [29, 0], [-27, 0], { blade: 70 })),
      ground3: M('弓步突刺', [-8, 21], 10,
        P([-2, 10], [-16, 20], [18, 0], [-26, 0], { blade: -4 }),
        P([88, -5], [-38, 14], [52, 0], [-44, 0], { blade: -1 }),
        P([48, 8], [-20, 22], [33, 0], [-30, 0], { blade: 26 })),
      ground4: M('回旋升月斩', [-14, 20], 12,
        P([-26, 38], [-34, 24], [18, 0], [-30, 0], { blade: 134 }),
        P([72, -60], [40, -44], [34, -16], [-26, 0], { blade: -74 }),
        P([30, -30], [6, 10], [26, 0], [-26, 0], { blade: -38 })),
      air1: M('空劈斩', [-10, 15], 2,
        P([-14, -48], [-26, -34], [22, -20], [-16, -38], { blade: -118 }),
        P([74, 34], [50, 20], [35, -15], [-22, -33], { blade: 48 }),
        P([36, 28], [12, 22], [25, -18], [-18, -34], { blade: 72 })),
      air2: M('升月空斩', [-11, 18], 2,
        P([-20, 34], [-30, 22], [20, -22], [-18, -36], { blade: 128 }),
        P([68, -58], [36, -42], [34, -30], [-22, -18], { blade: -70 }),
        P([28, -34], [4, 6], [25, -24], [-18, -34], { blade: -34 })),
      dashAttack: M('滑步居合', [-4, 24], 12,
        P([-12, 27], [-26, 16], [32, -3], [-40, -9], { blade: 174 }),
        P([72, 10], [-34, 24], [46, 0], [-38, 0], { blade: 12 }),
        P([44, 22], [-20, 26], [33, 0], [-30, 0], { blade: 52 })),
    },
  },
  // 鹿紫云一 — staff forms, fastest hands in the roster: staff poke,
  // spinning reverse sweep, rising scoop, overhead discharge slam.
  kashimo: {
    fx: 'staffArc', main: 0xffe14d, deep: 0x2e9fd8,
    idle: P([16, -22], [-20, 26], [30, 0], [-30, 0], { staff: -128 }),
    moves: {
      ground1: M('棍尖点刺', [-7, 16], 7,
        P([2, 14], [-32, 26], [28, 0], [-30, 0], { staff: 168 }),
        P([76, -6], [-38, 28], [44, 0], [-32, 0], { staff: -4 }),
        P([46, 8], [-26, 26], [34, 0], [-30, 0], { staff: 30 })),
      ground2: M('旋棍反扫', [-13, 18], 8,
        P([30, 32], [-24, -30], [28, 0], [-30, 0], { staff: 138 }),
        P([58, -36], [-44, 10], [46, -6], [-36, 0], { staff: -54 }),
        P([40, -14], [-30, 22], [34, 0], [-30, 0], { staff: -96 })),
      ground3: M('低身挑棍', [-11, 19], 14,
        P([-16, 42], [-38, 30], [24, 0], [-32, 0], { staff: 116 }),
        P([56, -60], [-40, 16], [42, -10], [-34, -4], { staff: -80 }),
        P([38, -36], [-28, 24], [32, 0], [-30, 0], { staff: -118 })),
      ground4: M('双手棍砸', [-15, 21], 9,
        P([-14, -62], [-30, -48], [28, 0], [-32, 0], { staff: -132 }),
        P([66, 44], [44, 36], [50, 0], [-40, -6], { staff: 58 }),
        P([50, 30], [20, 30], [40, 0], [-34, 0], { staff: 82 })),
      air1: M('空棍斜劈', [-9, 15], 2,
        P([-16, -52], [-32, -36], [26, -24], [-18, -42], { staff: -124 }),
        P([64, 32], [-36, 24], [35, -16], [-24, -34], { staff: 42 }),
        P([46, 26], [-24, 28], [29, -20], [-22, -38], { staff: 68 })),
      air2: M('旋棍陨砸', [-12, 19], 2,
        P([-24, -58], [-40, -40], [24, -28], [-20, -44], { staff: -140 }),
        P([62, 46], [40, 40], [39, -12], [-28, -28], { staff: 62 }),
        P([48, 34], [16, 34], [31, -20], [-24, -38], { staff: 88 })),
      dashAttack: M('长枪式棍刺', [-3, 25], 11,
        P([8, 10], [-36, 22], [38, -3], [-44, -10], { staff: 168 }),
        P([86, -4], [-42, 26], [54, 0], [-42, -4], { staff: -2 }),
        P([52, 14], [-28, 26], [40, 0], [-34, 0], { staff: 30 })),
    },
  },
  // 真人 — deformation only: spear-hand stretch, third-arm rake,
  // torso-warp sweep, hammer-fist slam. Wavy soul rings + bubbles.
  mahito: {
    fx: 'morphRing', main: 0x8fd8d2, deep: 0x31556b,
    idle: P([17, 40], [-15, 43], [25, 0], [-26, 0],
      { morphFront: 0, morphExtra: 0, morphTorso: 0, morphHammer: 0 }),
    moves: {
      ground1: M('伸长矛手', [-8, 15], 6,
        P([-28, 6], [-34, 34], [24, 0], [-28, 0],
          { morphFront: 0.15, morphExtra: 0, morphTorso: 0, morphHammer: 0 }),
        P([78, -2], [-44, 38], [46, 0], [-34, 0],
          { morphFront: 1, morphExtra: 0.1, morphTorso: 0, morphHammer: 0 }),
        P([46, 18], [-28, 36], [33, 0], [-28, 0],
          { morphFront: 0.35, morphExtra: 0, morphTorso: 0, morphHammer: 0 })),
      ground2: M('第三臂横扫', [-12, 17], 7,
        P([30, 34], [-30, -16], [25, 0], [-27, 0],
          { morphFront: 0, morphExtra: 0.25, morphTorso: 0, morphHammer: 0 }),
        P([2, 40], [64, -14], [44, 0], [-38, -5],
          { morphFront: 0, morphExtra: 1, morphTorso: 0.15, morphHammer: 0 }),
        P([20, 36], [36, 12], [33, 0], [-28, 0],
          { morphFront: 0, morphExtra: 0.4, morphTorso: 0, morphHammer: 0 })),
      ground3: M('躯干扭曲扫', [-14, 20], 9,
        P([-24, -24], [-40, 16], [23, 0], [-29, 0],
          { morphFront: 0, morphExtra: 0.2, morphTorso: 0.25, morphHammer: 0 }),
        P([72, 8], [42, 34], [46, 0], [-20, -8],
          { morphFront: 0.25, morphExtra: 0.4, morphTorso: 1, morphHammer: 0 }),
        P([44, 24], [12, 36], [33, 0], [-28, 0],
          { morphFront: 0, morphExtra: 0.15, morphTorso: 0.35, morphHammer: 0 })),
      ground4: M('锤拳陨砸', [-15, 21], 10,
        P([-16, -58], [-36, -34], [26, 0], [-30, 0],
          { morphFront: 0, morphExtra: 0.15, morphTorso: 0, morphHammer: 0.35 }),
        P([74, 44], [-46, 34], [50, 0], [-38, -5],
          { morphFront: 0, morphExtra: 0.3, morphTorso: 0.2, morphHammer: 1 }),
        P([52, 34], [-30, 36], [39, 0], [-32, 0],
          { morphFront: 0, morphExtra: 0.1, morphTorso: 0, morphHammer: 0.45 })),
      air1: M('俯冲矛手', [-9, 15], 2,
        P([-20, -42], [-38, -14], [24, -26], [-18, -44],
          { morphFront: 0.2, morphExtra: 0.2, morphTorso: 0, morphHammer: 0 }),
        P([70, 34], [-42, 20], [33, -16], [-24, -36],
          { morphFront: 1, morphExtra: 0.3, morphTorso: 0.1, morphHammer: 0 }),
        P([46, 28], [-28, 28], [28, -22], [-21, -40],
          { morphFront: 0.4, morphExtra: 0.1, morphTorso: 0, morphHammer: 0 })),
      air2: M('巨锤空砸', [-12, 19], 2,
        P([-26, -56], [-42, -30], [23, -30], [-20, -46],
          { morphFront: 0, morphExtra: 0.2, morphTorso: 0, morphHammer: 0.4 }),
        P([68, 52], [-44, 28], [37, -12], [-27, -28],
          { morphFront: 0, morphExtra: 0.35, morphTorso: 0.2, morphHammer: 1 }),
        P([48, 38], [-30, 32], [30, -20], [-23, -38],
          { morphFront: 0, morphExtra: 0.1, morphTorso: 0, morphHammer: 0.5 })),
      dashAttack: M('伸长突进', [-3, 24], 12,
        P([-18, 24], [-44, 12], [36, -3], [-44, -10],
          { morphFront: 0.2, morphExtra: 0.3, morphTorso: 0.4, morphHammer: 0 }),
        P([86, -4], [-50, 30], [54, 0], [-42, -5],
          { morphFront: 1, morphExtra: 0.4, morphTorso: 0.7, morphHammer: 0 }),
        P([50, 16], [-32, 32], [39, 0], [-33, 0],
          { morphFront: 0.35, morphExtra: 0.15, morphTorso: 0.25, morphHammer: 0 })),
    },
  },
  // 漏瑚 — flame claws, low heavy centre: rising rake, cross claw,
  // spinning double claw, double-claw ground slam.
  jogo: {
    fx: 'claw', main: 0xff7a1f, deep: 0xc93a08,
    idle: P([30, 26], [-24, 30], [30, 0], [-32, 0]),
    moves: {
      ground1: M('上挑炎爪', [-8, 15], 11,
        P([-14, 34], [-30, 28], [28, 0], [-32, 0]),
        P([76, -30], [-36, 34], [44, 0], [-34, 0]),
        P([48, -8], [-27, 31], [35, 0], [-32, 0])),
      ground2: M('交叉炎爪', [-12, 17], 12,
        P([34, 30], [-38, -24], [28, 0], [-32, 0]),
        P([70, -22], [78, 18], [46, 0], [-38, -5]),
        P([44, 2], [46, 16], [36, 0], [-33, 0])),
      ground3: M('旋身双爪', [-14, 19], 13,
        P([-30, -30], [-42, 18], [26, 0], [-31, 0]),
        P([78, -26], [70, 30], [44, 0], [-18, -8]),
        P([50, 4], [34, 34], [35, 0], [-31, 0])),
      ground4: M('双爪砸地', [-15, 20], 14,
        P([-12, -64], [-34, -52], [28, 0], [-32, 0]),
        P([74, 48], [54, 54], [50, 0], [-39, -4]),
        P([58, 36], [40, 40], [41, 0], [-34, 0])),
      air1: M('空爪下劈', [-9, 15], 2,
        P([-10, -48], [-34, -20], [26, -24], [-20, -42]),
        P([72, 30], [-30, 26], [35, -16], [-24, -34]),
        P([50, 26], [-24, 30], [29, -20], [-22, -38])),
      air2: M('旋爪陨落', [-12, 19], 2,
        P([-26, -56], [-44, -34], [24, -28], [-22, -44]),
        P([70, 42], [48, 50], [39, -12], [-27, -28]),
        P([52, 34], [32, 38], [31, -20], [-24, -38])),
      dashAttack: M('火山头槌', [-3, 26], 15,
        P([-22, 30], [-44, 20], [38, -3], [-44, -10]),
        P([62, -20], [-40, 36], [56, 0], [-41, -6]),
        P([46, 8], [-31, 32], [43, 0], [-36, 0])),
    },
  },
  // 羂索 — conductor, he barely travels: palm ripple, spirit bite,
  // anti-gravity lift, spirit + palm shock together.
  kenjaku: {
    fx: 'spirit', main: 0xc792ff, deep: 0x4a2a8a,
    idle: P([26, -6], [-14, 34], [23, 0], [-25, 0]),
    moves: {
      ground1: M('掌心波纹', [-5, 10], 4,
        P([2, 16], [-16, 34], [23, 0], [-25, 0]),
        P([62, -6], [-32, 36], [39, 0], [-30, 0]),
        P([42, 4], [-23, 34], [31, 0], [-27, 0])),
      ground2: M('咒灵扑咬', [-7, 12], 5,
        P([36, -36], [-14, 34], [23, 0], [-25, 0]),
        P([66, 14], [-36, 36], [41, 0], [-32, -4]),
        P([46, 4], [-25, 34], [32, 0], [-28, 0])),
      ground3: M('反重力托举', [-8, 13], 7,
        P([30, 40], [-12, 30], [26, 0], [-28, 0]),
        P([50, -54], [-38, 22], [39, -6], [-30, 0]),
        P([40, -26], [-25, 30], [31, 0], [-27, 0])),
      ground4: M('灵掌双震', [-11, 16], 8,
        P([-8, -46], [-40, -28], [24, 0], [-28, 0]),
        P([68, 10], [48, 34], [48, 0], [-38, -5]),
        P([48, 16], [12, 36], [35, 0], [-30, 0])),
      air1: M('空掌波纹', [-6, 11], 2,
        P([0, -32], [-30, 6], [22, -28], [-16, -46]),
        P([60, 22], [-44, 24], [31, -16], [-22, -38]),
        P([42, 14], [-29, 22], [26, -22], [-19, -42])),
      air2: M('重力空压', [-9, 15], 2,
        P([-6, -58], [-42, -40], [21, -30], [-18, -48]),
        P([56, 46], [34, 50], [35, -12], [-25, -28]),
        P([44, 34], [8, 40], [28, -20], [-21, -38])),
      dashAttack: M('滑行灵刺', [-2, 18], 8,
        P([8, -20], [-44, 24], [37, -3], [-43, -10]),
        P([76, -10], [-52, 32], [52, 0], [-41, -5]),
        P([50, 4], [-33, 32], [37, 0], [-31, 0])),
    },
  },
  // 甚尔 — four weapons in rotation: 天逆鉾 stab, 释魂刀 draw-cut,
  // 游云 whirl, 万里锁 chain sweep. Predator footwork.
  toji: {
    fx: 'weaponArc', main: 0x9fd4ff, deep: 0x3f6d94,
    idle: P([36, -16], [-26, 30], [30, 0], [-29, 0],
      { weapon: 'spear', weaponAngle: 2.35 }),
    moves: {
      ground1: M('天逆鉾反握刺', [-7, 17], 8,
        P([-22, -14], [-30, 22], [29, 0], [-29, 0],
          { weapon: 'spear', weaponAngle: 2.5 }),
        P([80, -6], [-38, 26], [48, 0], [-36, 0],
          { weapon: 'spear', weaponAngle: -0.08 }),
        P([50, 4], [-29, 25], [37, 0], [-31, 0],
          { weapon: 'spear', weaponAngle: 0.7 })),
      ground2: M('释魂刀横斩', [-13, 19], 8,
        P([-48, -68], [18, 18], [28, 0], [-30, 0],
          { weapon: 'soul', weaponAngle: 2.2 }),
        P([72, 10], [-44, 24], [50, 0], [-38, -4],
          { weapon: 'soul', weaponAngle: -0.12 }),
        P([44, 14], [-28, 26], [38, 0], [-32, 0],
          { weapon: 'soul', weaponAngle: 0.5 })),
      ground3: M('游云旋打', [-12, 20], 10,
        P([-20, -96], [-34, 14], [28, 0], [-31, 0],
          { weapon: 'staff', weaponAngle: -2.4 }),
        P([78, -26], [-42, 18], [50, -4], [-36, 0],
          { weapon: 'staff', weaponAngle: 0.9 }),
        P([42, -8], [-29, 22], [37, 0], [-31, 0],
          { weapon: 'staff', weaponAngle: 1.8 })),
      ground4: M('万里锁横扫', [-15, 22], 9,
        P([-56, -56], [30, 8], [30, 0], [-31, 0],
          { weapon: 'chain', weaponAngle: 2.6 }),
        P([84, 6], [-52, 14], [54, 0], [-40, -5],
          { weapon: 'chain', weaponAngle: -0.05 }),
        P([52, 12], [-30, 18], [40, 0], [-33, 0],
          { weapon: 'chain', weaponAngle: 0.6 })),
      air1: M('释魂刀落斩', [-9, 16], 2,
        P([-26, -52], [-38, 6], [29, -22], [-23, -40],
          { weapon: 'soul', weaponAngle: -2.0 }),
        P([72, 20], [-44, 18], [36, -14], [-26, -32],
          { weapon: 'soul', weaponAngle: 0.7 }),
        P([46, 18], [-30, 20], [30, -20], [-23, -36],
          { weapon: 'soul', weaponAngle: 1.0 })),
      air2: M('游云空旋砸', [-12, 20], 2,
        P([-20, -64], [-40, 2], [28, -26], [-24, -42],
          { weapon: 'staff', weaponAngle: -2.2 }),
        P([70, 34], [-46, 16], [38, -12], [-28, -28],
          { weapon: 'staff', weaponAngle: 1.1 }),
        P([46, 26], [-31, 20], [31, -20], [-24, -36],
          { weapon: 'staff', weaponAngle: 1.9 })),
      dashAttack: M('天逆鉾突刺', [-3, 26], 11,
        P([-34, -6], [-46, 24], [40, -3], [-47, -10],
          { weapon: 'spear', weaponAngle: 2.7 }),
        P([94, -6], [-50, 28], [58, 0], [-44, -6],
          { weapon: 'spear', weaponAngle: 0 }),
        P([56, 4], [-34, 26], [43, 0], [-35, 0],
          { weapon: 'spear', weaponAngle: 0.7 })),
    },
  },
  // 七海建人 — ratio blunt-blade, salaryman economy of motion:
  // horizontal ratio slash, overhead chop, rising backhand slash,
  // two-hand 7:3 smash. Cyan ratio line on every strike.
  nanami: {
    fx: 'ratio', main: 0x2fd4c4, deep: 0x0a6e64,
    idle: P([30, 18], [-14, 24], [24, 0], [-26, 0], { blade: 58 }),
    moves: {
      ground1: M('十划横斩', [-8, 15], 6,
        P([-24, -6], [-20, 26], [23, 0], [-26, 0], { blade: -118 }),
        P([64, 2], [-32, 28], [41, 0], [-31, 0], { blade: 8 }),
        P([42, 12], [-22, 26], [31, 0], [-27, 0], { blade: 42 })),
      ground2: M('钝刀劈砍', [-12, 17], 7,
        P([-16, -56], [-28, -34], [23, 0], [-27, 0], { blade: -112 }),
        P([62, 34], [38, 24], [42, 0], [-32, 0], { blade: 52 }),
        P([38, 30], [12, 26], [31, 0], [-27, 0], { blade: 74 })),
      ground3: M('反手上撩', [-11, 18], 10,
        P([-18, 42], [-34, 28], [22, 0], [-28, 0], { blade: 122 }),
        P([72, -52], [-38, 22], [44, -8], [-31, 0], { blade: -66 }),
        P([36, -28], [-25, 25], [30, 0], [-27, 0], { blade: -34 })),
      ground4: M('七三双手砸', [-14, 20], 9,
        P([-20, -60], [-36, -42], [23, 0], [-28, 0], { blade: -120 }),
        P([78, 40], [56, 34], [50, 0], [-36, -5], { blade: 64 }),
        P([44, 32], [18, 30], [35, 0], [-29, 0], { blade: 84 })),
      air1: M('空钝刀劈', [-9, 15], 2,
        P([-16, -50], [-30, -28], [23, -22], [-17, -40], { blade: -116 }),
        P([62, 30], [-34, 22], [33, -15], [-22, -33], { blade: 48 }),
        P([40, 26], [-22, 24], [27, -20], [-20, -37], { blade: 70 })),
      air2: M('空七三砸', [-12, 19], 2,
        P([-22, -58], [-38, -40], [22, -27], [-19, -43], { blade: -124 }),
        P([64, 46], [44, 40], [37, -12], [-27, -27], { blade: 68 }),
        P([42, 34], [16, 32], [30, -20], [-22, -36], { blade: 88 })),
      dashAttack: M('踏步钝刀斩', [-3, 24], 10,
        P([-28, 10], [-40, 24], [35, -3], [-43, -10], { blade: -108 }),
        P([78, 6], [-44, 28], [53, 0], [-41, -6], { blade: 16 }),
        P([50, 14], [-29, 26], [40, 0], [-33, 0], { blade: 48 })),
    },
  },
  // 禅院真希 — dual blades, fastest weapon hands: front slash,
  // back-blade reverse slash, cross X slash, spinning leap cross.
  maki: {
    fx: 'dual', main: 0x3fae6a, deep: 0x14532e,
    idle: P([34, 8], [-30, 16], [28, 0], [-30, 0],
      { blade: -18, blade2: 150 }),
    moves: {
      ground1: M('前刀横斩', [-7, 16], 8,
        P([-20, -16], [-36, 22], [27, 0], [-30, 0],
          { blade: -122, blade2: 140 }),
        P([68, 4], [-44, 26], [46, 0], [-34, 0],
          { blade: 6, blade2: 168 }),
        P([44, 12], [-32, 24], [35, 0], [-30, 0],
          { blade: 40, blade2: 156 })),
      ground2: M('后刀反斩', [-12, 18], 8,
        P([36, 26], [-52, -28], [27, 0], [-30, 0],
          { blade: 96, blade2: -140 }),
        P([-20, 30], [74, -18], [47, 0], [-36, -5],
          { blade: 150, blade2: -8 }),
        P([8, 26], [48, 0], [36, 0], [-31, 0],
          { blade: 128, blade2: 36 })),
      ground3: M('双刀十字斩', [-13, 20], 10,
        P([-30, -34], [-48, 30], [25, 0], [-31, 0],
          { blade: -128, blade2: 118 }),
        P([78, 26], [72, -30], [50, -6], [-34, 0],
          { blade: 48, blade2: -52 }),
        P([42, 10], [30, -6], [35, 0], [-30, 0],
          { blade: 20, blade2: -20 })),
      ground4: M('旋身双刀斩', [-15, 22], 11,
        P([-34, 36], [-52, -20], [24, 0], [-32, 0],
          { blade: 130, blade2: -118 }),
        P([76, -52], [82, 34], [46, -18], [-30, -8],
          { blade: -68, blade2: 62 }),
        P([40, -24], [42, 18], [34, -4], [-29, 0],
          { blade: -36, blade2: 34 })),
      air1: M('空双刀劈', [-9, 16], 2,
        P([-18, -50], [-42, -26], [26, -23], [-19, -41],
          { blade: -120, blade2: -96 }),
        P([66, 28], [52, 38], [34, -15], [-23, -33],
          { blade: 46, blade2: 64 }),
        P([42, 24], [28, 30], [28, -20], [-21, -37],
          { blade: 68, blade2: 84 })),
      air2: M('空十字落斩', [-12, 20], 2,
        P([-28, -56], [-50, -34], [24, -27], [-21, -43],
          { blade: -130, blade2: -104 }),
        P([68, 44], [62, 52], [38, -12], [-28, -27],
          { blade: 62, blade2: 78 }),
        P([44, 32], [34, 38], [31, -20], [-23, -36],
          { blade: 84, blade2: 98 })),
      dashAttack: M('疾风双斩', [-3, 25], 11,
        P([-26, 6], [-48, 22], [38, -3], [-45, -10],
          { blade: -116, blade2: 150 }),
        P([80, 2], [64, 24], [55, 0], [-42, -6],
          { blade: 10, blade2: 34 }),
        P([52, 12], [36, 22], [41, 0], [-34, 0],
          { blade: 42, blade2: 60 })),
    },
  },
  // 伏黑惠 — shadow fist + shikigami assist on every hit: dog-bite
  // jab, Nue-wing uppercut, shadow sweep + toad tongue, double
  // shadow fist + dog pounce.
  megumi: {
    fx: 'shadow', main: 0x5a7aff, deep: 0x141a30,
    idle: P([24, 22], [8, 28], [24, 0], [-26, 0]),
    moves: {
      ground1: M('影拳玉犬咬', [-7, 15], 7,
        P([8, 8], [2, 28], [23, 0], [-26, 0]),
        P([76, -2], [-16, 30], [41, 0], [-31, 0]),
        P([46, 8], [-4, 28], [31, 0], [-27, 0])),
      ground2: M('鵺翼上勾', [-12, 18], 10,
        P([-14, 38], [-24, 22], [23, 0], [-27, 0]),
        P([64, -48], [-34, 26], [42, -8], [-32, 0]),
        P([38, -24], [-22, 26], [31, 0], [-27, 0])),
      ground3: M('影扫腿', [-11, 18], 11,
        P([16, 24], [-20, 16], [20, 0], [-28, 0]),
        P([-24, 10], [-42, -8], [88, 26], [-30, 0]),
        P([-4, 16], [-28, 8], [52, 12], [-28, 0])),
      ground4: M('双影拳扑击', [-14, 21], 9,
        P([-18, -34], [-36, -20], [23, 0], [-28, 0]),
        P([74, 6], [62, 26], [48, 0], [-37, -5]),
        P([46, 14], [30, 26], [35, 0], [-29, 0])),
      air1: M('空影拳', [-9, 15], 2,
        P([-6, -44], [-28, -16], [23, -23], [-17, -41]),
        P([70, 22], [-36, 20], [33, -15], [-22, -33]),
        P([42, 16], [-23, 22], [27, -20], [-20, -37])),
      air2: M('影拳陨落', [-12, 19], 2,
        P([-20, -56], [-38, -40], [22, -27], [-19, -43]),
        P([68, 46], [48, 52], [37, -12], [-27, -27]),
        P([42, 32], [22, 38], [30, -20], [-22, -36])),
      dashAttack: M('影步突拳', [-3, 24], 10,
        P([-24, 14], [-40, 24], [35, -3], [-43, -10]),
        P([86, -2], [-44, 28], [53, 0], [-41, -6]),
        P([52, 8], [-29, 26], [40, 0], [-33, 0])),
    },
  },
  // 钉崎野蔷薇 — hammer + nails: side hammer swing, overhead nail
  // plant, rising hammer uppercut, jumping hammer slam + nail burst.
  nobara: {
    fx: 'hammer', main: 0xff8a4a, deep: 0xa83a1e,
    idle: P([32, -22], [-18, 18], [26, 0], [-27, 0], { blade: -52 }),
    moves: {
      ground1: M('锤侧挥', [-8, 15], 7,
        P([-26, -30], [-24, 20], [25, 0], [-27, 0], { blade: -126 }),
        P([62, 8], [-34, 24], [43, 0], [-32, 0], { blade: 14 }),
        P([42, 14], [-23, 22], [32, 0], [-28, 0], { blade: 48 })),
      ground2: M('钉锤砸入', [-12, 18], 8,
        P([-18, -58], [-30, -30], [25, 0], [-28, 0], { blade: -118 }),
        P([60, 38], [30, 16], [44, 0], [-33, 0], { blade: 58 }),
        P([38, 32], [8, 22], [32, 0], [-28, 0], { blade: 80 })),
      ground3: M('锤上勾', [-11, 19], 11,
        P([-20, 40], [-34, 26], [23, 0], [-29, 0], { blade: 124 }),
        P([56, -54], [-38, 20], [42, -9], [-32, 0], { blade: -70 }),
        P([34, -30], [-25, 23], [31, 0], [-28, 0], { blade: -38 })),
      ground4: M('跃锤陨砸', [-14, 21], 10,
        P([-22, -62], [-38, -40], [24, 0], [-29, 0], { blade: -128 }),
        P([64, 44], [40, 30], [48, -6], [-36, -8], { blade: 70 }),
        P([42, 34], [14, 28], [35, 0], [-29, 0], { blade: 90 })),
      air1: M('空锤劈', [-9, 15], 2,
        P([-18, -52], [-32, -26], [24, -23], [-18, -41], { blade: -120 }),
        P([60, 32], [-34, 22], [34, -15], [-23, -33], { blade: 52 }),
        P([39, 27], [-22, 23], [28, -20], [-20, -37], { blade: 74 })),
      air2: M('空锤陨落', [-12, 20], 2,
        P([-24, -60], [-40, -40], [23, -27], [-20, -43], { blade: -130 }),
        P([62, 48], [38, 40], [38, -12], [-28, -27], { blade: 74 }),
        P([41, 35], [12, 32], [30, -20], [-22, -36], { blade: 94 })),
      dashAttack: M('冲锤横扫', [-3, 24], 10,
        P([-30, 4], [-42, 22], [36, -3], [-44, -10], { blade: -112 }),
        P([76, 10], [-45, 26], [54, 0], [-42, -6], { blade: 20 }),
        P([50, 16], [-30, 24], [41, 0], [-34, 0], { blade: 54 })),
    },
  },
  // 九十九由基 — virtual-mass heavy fists + Garuda: mass straight,
  // Garuda-assisted hook, mass knee, double-fist overhead + Garuda dive.
  yuki: {
    fx: 'mass', main: 0xffd94d, deep: 0xa87a1e,
    idle: P([30, 10], [-22, 20], [27, 0], [-29, 0]),
    moves: {
      ground1: M('星怒直拳', [-8, 16], 7,
        P([10, 2], [-26, 22], [26, 0], [-29, 0]),
        P([82, -4], [-38, 26], [45, 0], [-34, 0]),
        P([48, 6], [-26, 23], [34, 0], [-30, 0])),
      ground2: M('凰轮勾拳', [-13, 19], 9,
        P([34, 24], [-40, -18], [26, 0], [-29, 0]),
        P([-18, 28], [88, -20], [46, 0], [-38, -6]),
        P([6, 24], [50, -4], [34, 0], [-30, 0])),
      ground3: M('星怒膝撞', [-12, 20], 11,
        P([-14, 26], [-38, 14], [24, 0], [-30, 0]),
        P([-28, -30], [-46, -6], [84, -52], [-33, -12]),
        P([-8, -4], [-30, 10], [47, -16], [-30, 0])),
      ground4: M('双拳凰轮砸', [-15, 22], 10,
        P([-20, -58], [-40, -42], [26, 0], [-30, 0]),
        P([72, 42], [54, 50], [49, 0], [-38, -6]),
        P([44, 32], [24, 38], [36, 0], [-30, 0])),
      air1: M('空星怒拳', [-9, 16], 2,
        P([-8, -46], [-32, -18], [25, -23], [-18, -41]),
        P([74, 24], [-38, 20], [34, -15], [-23, -33]),
        P([44, 18], [-25, 22], [28, -20], [-20, -37])),
      air2: M('双拳空陨', [-12, 20], 2,
        P([-22, -58], [-40, -42], [24, -27], [-20, -43]),
        P([70, 48], [52, 54], [38, -12], [-28, -27]),
        P([43, 34], [23, 39], [31, -20], [-23, -36])),
      dashAttack: M('冲星怒拳', [-3, 25], 10,
        P([-24, 12], [-43, 22], [37, -3], [-45, -10]),
        P([92, -4], [-47, 27], [55, 0], [-43, -6]),
        P([53, 7], [-31, 24], [41, 0], [-34, 0])),
    },
  },
  // 日车宽见 — gavel court strikes: horizontal gavel swing, overhead
  // knock, rising gavel uppercut (papers fly), double-hand slam.
  higuruma: {
    fx: 'gavel', main: 0xe8c85e, deep: 0x8a6a1e,
    idle: P([28, 16], [-18, 26], [24, 0], [-26, 0], { blade: 46 }),
    moves: {
      ground1: M('法槌横敲', [-8, 15], 6,
        P([-26, -18], [-22, 28], [23, 0], [-26, 0], { blade: -122 }),
        P([60, 6], [-33, 30], [41, 0], [-31, 0], { blade: 18 }),
        P([40, 14], [-23, 28], [31, 0], [-27, 0], { blade: 52 })),
      ground2: M('法槌重敲', [-12, 17], 7,
        P([-18, -56], [-29, -28], [23, 0], [-27, 0], { blade: -114 }),
        P([58, 36], [32, 20], [42, 0], [-32, 0], { blade: 56 }),
        P([37, 31], [10, 25], [31, 0], [-27, 0], { blade: 78 })),
      ground3: M('法槌上挑', [-11, 18], 10,
        P([-20, 42], [-33, 28], [22, 0], [-28, 0], { blade: 126 }),
        P([68, -52], [-37, 22], [44, -8], [-31, 0], { blade: -68 }),
        P([33, -28], [-24, 25], [30, 0], [-27, 0], { blade: -36 })),
      ground4: M('双手定槌', [-14, 20], 9,
        P([-22, -60], [-38, -40], [23, 0], [-28, 0], { blade: -124 }),
        P([74, 42], [54, 34], [50, 0], [-36, -5], { blade: 66 }),
        P([42, 33], [16, 29], [35, 0], [-29, 0], { blade: 86 })),
      air1: M('空法槌劈', [-9, 15], 2,
        P([-18, -50], [-31, -26], [23, -22], [-17, -40], { blade: -118 }),
        P([58, 30], [-33, 24], [33, -15], [-22, -33], { blade: 50 }),
        P([38, 26], [-21, 25], [27, -20], [-20, -37], { blade: 72 })),
      air2: M('空定槌落', [-12, 19], 2,
        P([-24, -58], [-39, -39], [22, -27], [-19, -43], { blade: -126 }),
        P([60, 46], [42, 39], [37, -12], [-27, -27], { blade: 70 }),
        P([40, 34], [14, 31], [30, -20], [-22, -36], { blade: 90 })),
      dashAttack: M('踏步法槌敲', [-3, 24], 10,
        P([-30, 6], [-41, 25], [35, -3], [-43, -10], { blade: -110 }),
        P([74, 8], [-44, 29], [53, 0], [-41, -6], { blade: 22 }),
        P([48, 15], [-29, 27], [40, 0], [-33, 0], { blade: 56 })),
    },
  },
};

const lerpPt = (a, b, m) => [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m];
const NUM_FIELDS = ['blade', 'blade2', 'staff', 'weaponAngle',
  'morphFront', 'morphExtra', 'morphTorso', 'morphHammer'];
function lerpPose(a, b, m) {
  const out = {
    frontHand: lerpPt(a.frontHand, b.frontHand, m),
    backHand: lerpPt(a.backHand, b.backHand, m),
    frontFoot: lerpPt(a.frontFoot, b.frontFoot, m),
    backFoot: lerpPt(a.backFoot, b.backFoot, m),
  };
  for (const k of ['frontElbow', 'backElbow']) {
    if (a[k] || b[k]) out[k] = lerpPt(a[k] || a.frontHand, b[k] || b.frontHand, m);
  }
  for (const k of NUM_FIELDS) {
    if (a[k] !== undefined || b[k] !== undefined) {
      out[k] = (a[k] ?? b[k]) + ((b[k] ?? a[k]) - (a[k] ?? b[k])) * m;
    }
  }
  if (b.weapon || a.weapon) out.weapon = m < 0.5 ? (a.weapon || b.weapon) : (b.weapon || a.weapon);
  return out;
}
const smooth = (m) => m * m * (3 - 2 * m);

/** Pose for a normal attack, or null if not a normal state. */
export function normalPose(fighter, attack) {
  const set = NORMAL_MOVES[fighter.characterId];
  if (!set || fighter.state !== 'attack' || !attack) return null;
  const move = set.moves[fighter.attackId];
  if (!move) return null;
  const tick = fighter.stateTick;
  const wind = Math.min(1, tick / Math.max(1, attack.startup));
  const strike = tick >= attack.startup
    ? Math.min(1, (tick - attack.startup + 1) / 3) : 0;
  const rec = tick > attack.startup + attack.active
    ? Math.min(1, (tick - attack.startup - attack.active)
      / Math.max(1, attack.recovery)) : 0;
  const windPose = lerpPose(set.idle, move.wind, wind);
  const strikePose = lerpPose(windPose, move.strike, smooth(strike));
  return lerpPose(strikePose, move.rec, rec);
}

/** Lean/crouch profile for a normal attack (body language). */
export function normalLean(fighter, attack) {
  const set = NORMAL_MOVES[fighter.characterId];
  const move = set?.moves[fighter.attackId];
  if (!move || !attack) return null;
  const tick = fighter.stateTick;
  if (tick < attack.startup) {
    return { lean: move.lean[0] * (tick / Math.max(1, attack.startup)), crouch: move.crouch };
  }
  if (tick < attack.startup + attack.active) {
    return { lean: move.lean[1], crouch: Math.max(1, move.crouch - 5) };
  }
  const r = Math.min(1, (tick - attack.startup - attack.active)
    / Math.max(1, attack.recovery));
  return { lean: move.lean[1] * (1 - r) - 4 * r, crouch: move.crouch * (1 - r) + 3 * r };
}

// ---- FX -----------------------------------------------------------------
function arcBand(g, cx, cy, radius, width, color, alpha, f, a0, a1) {
  g.lineStyle(width, color, alpha);
  g.beginPath();
  if (f > 0) g.arc(cx, cy, radius, a0, a1, a1 < a0);
  else g.arc(cx, cy, radius, Math.PI - a0, Math.PI - a1, a1 > a0);
  g.strokePath();
}
function streak(g, x1, y1, x2, y2, width, color, alpha) {
  g.lineStyle(width, color, alpha);
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.strokePath();
}

/**
 * Draw the character's normal-attack effect. progress 0..1 across
 * active+3 ticks. Reach comes from the real hitbox front so the
 * visual strike point matches判定. Returns true when drawn.
 */
export function drawNormalFx(g, fighter, x, groundY, alpha, t, progress, attack) {
  const set = NORMAL_MOVES[fighter.characterId];
  if (!set || !attack) return false;
  const f = fighter.facing;
  const stageNo = { ground1: 1, ground2: 2, ground3: 3, ground4: 4,
    air1: 2, air2: 4, dashAttack: 3 }[fighter.attackId] || 1;
  const reach = attack.hitbox.x + attack.hitbox.w / 2;
  const cy = groundY + attack.hitbox.y + 6;
  const fade = 1 - progress;
  const { main, deep } = set;
  const down = stageNo === 4 || fighter.attackId === 'air2';
  const up = stageNo === 3 && !down;
  const sweep = down ? [-1.75, 0.55] : up ? [0.75, -1.35]
    : stageNo === 2 ? [0.65, -0.95] : [-0.95, 0.65];
  const a0 = sweep[0] + (sweep[1] - sweep[0]) * Math.max(0, progress - 0.5);
  const a1 = sweep[0] + (sweep[1] - sweep[0]) * Math.min(1, progress + 0.3);
  const cx = x + f * 30;
  const groundShock = (color) => {
    if (!fighter.grounded || !down) return;
    g.lineStyle(5.5, color, alpha * 0.8 * fade);
    g.strokeEllipse(x + f * (reach * 0.55), groundY + 5,
      90 + progress * 200, 15 + progress * 22);
    g.lineStyle(2.6, 0xffffff, alpha * 0.8 * fade);
    g.strokeEllipse(x + f * (reach * 0.55), groundY + 5,
      58 + progress * 140, 10 + progress * 15);
  };
  const tipGlint = (color = 0xffffff) => {
    g.fillStyle(color, alpha * 0.95 * fade);
    g.fillCircle(x + f * reach, cy + (down ? 34 : up ? -30 : 4),
      4.6 * fade + 1);
  };

  switch (set.fx) {
    case 'ripple': { // Gojo: palm ripple rings + blink ghosts
      for (let ring = 0; ring < 3; ring += 1) {
        const rr = 16 + progress * 46 + ring * 16;
        g.lineStyle(4.6 - ring, ring ? main : 0xeaf6ff,
          alpha * (0.9 - ring * 0.22) * fade);
        g.beginPath();
        g.ellipse(x + f * (reach - 26), cy, rr * 0.6, rr, 0,
          f > 0 ? -1.35 : Math.PI - 1.35, f > 0 ? 1.35 : Math.PI + 1.35, f < 0);
        g.strokePath();
      }
      for (let i = 1; i <= 3; i += 1) {
        g.fillStyle(main, alpha * 0.16 * fade / i);
        g.fillEllipse(x - f * i * 30, groundY - 82, 74, 158);
      }
      tipGlint(0xbfe9ff); groundShock(main);
      return true;
    }
    case 'fingerSlash': { // Sukuna: thin straight slash streaks
      const dirY = down ? 52 : up ? -52 : stageNo === 2 ? -34 : 26;
      for (const [off, width, color, al] of [
        [-16, 9, deep, 0.55], [0, 5.5, main, 0.9], [0, 2.2, 0xffffff, 0.95],
        [17, 6, deep, 0.45],
      ]) {
        streak(g, x + f * 36, cy + off - dirY * 0.55,
          x + f * (36 + (reach - 36) * (0.35 + progress * 0.65)),
          cy + off * 0.5 + dirY * (0.2 + progress * 0.6),
          width, color, alpha * al * fade);
      }
      // Space-tear ticks along the cut.
      for (let i = 0; i < 4; i += 1) {
        const sx = x + f * (58 + i * (reach - 58) / 4 + progress * 16);
        const sy = cy - dirY * 0.3 + i * dirY * 0.22;
        streak(g, sx, sy - 11, sx + f * 8, sy + 11, 2.2, 0xff8aa0,
          alpha * 0.85 * fade);
      }
      tipGlint(); groundShock(main);
      return true;
    }
    case 'fistCone': { // Yuji: fist-wind cone (elbow arc on stage 3)
      if (stageNo === 3 && fighter.attackId === 'ground3') {
        for (const [radius, width, color, al] of [
          [reach - 42, 13, deep, 0.4], [reach - 48, 8, main, 0.75],
          [reach - 54, 3.2, 0xffffff, 0.95],
        ]) arcBand(g, x + f * 44, cy, radius, width, color, alpha * al * fade, f, a0, a1);
      } else {
        for (const [off, width, color, al] of [
          [14, 5, deep, 0.55], [0, 7.5, main, 0.85], [-14, 5, deep, 0.55],
        ]) {
          streak(g, x + f * 34, cy + off,
            x + f * (34 + (reach - 34) * (0.45 + progress * 0.55)),
            cy + off * (1 - progress * 0.7) + (down ? 26 * progress : up ? -30 * progress : 0),
            width, color, alpha * al * fade);
        }
        arcBand(g, x + f * (reach - 34), cy + (down ? 20 : up ? -24 : 0),
          21 + progress * 14, 3.2, 0xffffff, alpha * 0.95 * fade, f, -1.25, 1.25);
      }
      tipGlint(); groundShock(main);
      return true;
    }
    case 'crescent': { // Yuta: blue-white katana crescent
      for (const [radius, width, color, al] of [
        [reach - 30, 13, deep, 0.36], [reach - 37, 8, main, 0.66],
        [reach - 43, 3.4, 0xffffff, 0.92],
      ]) arcBand(g, cx, cy, radius, width, color, alpha * al * fade, f, a0, a1);
      tipGlint(); groundShock(main);
      return true;
    }
    case 'staffArc': { // Kashimo: crackling electric staff arc
      const sweepY = down ? progress * 52 : up ? -progress * 46
        : Math.sin(progress * Math.PI) * 14;
      for (const [width, color, al] of [
        [10, deep, 0.4], [6, main, 0.82], [2.6, 0xffffff, 0.95],
      ]) {
        g.lineStyle(width, color, alpha * al * fade);
        g.beginPath();
        for (let i = 0; i <= 6; i += 1) {
          const px = x + f * (30 + (reach - 30) * progress * (i / 6)
            + (reach - 30) * 0.35 * (i / 6));
          const py = cy + sweepY * (i / 6) + Math.sin(t * 46 + i * 2.6) * 7 * (i / 6);
          if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.strokePath();
      }
      for (let i = 0; i < 5; i += 1) {
        const bx = x + f * (44 + progress * (reach - 44) * 0.85 + Math.sin(i * 3.3) * 20);
        const by = cy + sweepY + Math.cos(i * 2.9) * 28;
        streak(g, bx, by, bx + f * 14, by - 9, 2.2,
          i % 2 ? 0x9fe8ff : main, alpha * 0.9 * fade);
        streak(g, bx + f * 14, by - 9, bx + f * 8, by + 2, 2.2,
          i % 2 ? main : 0x9fe8ff, alpha * 0.9 * fade);
      }
      tipGlint(); groundShock(main);
      return true;
    }
    case 'morphRing': { // Mahito: wavy soul ring + stitch crosses + bubbles
      const mx = x + f * (44 + (reach - 44) * (0.35 + progress * 0.55));
      for (const [radius, width, color, al] of [
        [46, 11, deep, 0.42], [39, 7, main, 0.72], [32, 3, 0xeafffb, 0.95],
      ]) {
        g.lineStyle(width, color, alpha * al * fade);
        g.beginPath();
        for (let i = 0; i <= 14; i += 1) {
          const ang = -1.25 + (i / 14) * 2.5;
          const rr = radius * (0.72 + progress * 0.55) + Math.sin(t * 24 + i * 1.8) * 5;
          const px = mx + f * Math.cos(ang) * rr * 0.72;
          const py = cy + Math.sin(ang) * rr;
          if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.strokePath();
      }
      for (let i = -2; i <= 2; i += 1) {
        const sx = mx + f * i * 7; const sy = cy + i * 19;
        streak(g, sx - 7, sy - 6, sx + 7, sy + 6, 2.6, 0xeafffb, alpha * 0.9 * fade);
        streak(g, sx - 7, sy + 6, sx + 7, sy - 6, 2.6, 0xeafffb, alpha * 0.9 * fade);
      }
      for (let i = 0; i < 6; i += 1) {
        const bx = mx + Math.sin(i * 2.6 + t * 7) * 34;
        const by = cy - progress * 42 + Math.cos(i * 3.1) * 28;
        const br = 5.5 - i * 0.45 + progress * 3;
        g.fillStyle(main, alpha * 0.32 * fade); g.fillCircle(bx, by, br);
        g.lineStyle(1.7, 0xeafffb, alpha * 0.8 * fade); g.strokeCircle(bx, by, br);
      }
      groundShock(main);
      return true;
    }
    case 'claw': { // Jogo: three flame-claw streaks + embers
      for (let claw = -1; claw <= 1; claw += 1) {
        const off = claw * 17;
        const drop = down ? 46 * progress : up ? -42 * progress : claw * 10 * progress;
        for (const [width, color, al] of [
          [9, deep, 0.5], [5.5, main, 0.85], [2.4, 0xffe45e, 0.95],
        ]) {
          g.lineStyle(width, color, alpha * al * fade);
          g.beginPath();
          g.moveTo(x + f * 52, cy + off - drop * 0.4);
          g.lineTo(x + f * (52 + (reach - 52) * (0.25 + progress * 0.35)),
            cy + off - 7 - drop * 0.2);
          g.lineTo(x + f * (52 + (reach - 52) * (0.4 + progress * 0.6)),
            cy + off * (1 - progress * 0.5) + drop);
          g.strokePath();
        }
      }
      for (let i = 0; i < 6; i += 1) {
        const ex = x + f * (56 + progress * (reach - 56) * 0.75 + Math.sin(i * 2.7) * 14);
        const ey = cy + Math.cos(i * 3.1) * 30 - progress * 18;
        g.fillStyle(i % 2 ? 0xffb03c : main, alpha * 0.9 * fade);
        g.fillCircle(ex, ey, 3.4 - i * 0.3);
      }
      tipGlint(0xffe45e); groundShock(main);
      return true;
    }
    case 'spirit': { // Kenjaku: palm rings + biting spirit silhouette
      if (stageNo !== 3) {
        for (let ring = 0; ring < 3; ring += 1) {
          const rr = 14 + progress * 40 + ring * 15;
          g.lineStyle(4.4 - ring, ring ? 0x9b5ee8 : 0xe9dcff,
            alpha * (0.9 - ring * 0.22) * fade);
          g.beginPath();
          g.ellipse(x + f * (46 + progress * 58), cy, rr * 0.62, rr, 0,
            f > 0 ? -1.35 : Math.PI - 1.35, f > 0 ? 1.35 : Math.PI + 1.35, f < 0);
          g.strokePath();
        }
      }
      if (stageNo === 2 || stageNo === 4 || fighter.attackId === 'dashAttack') {
        const sx = x + f * (reach - 38); const sy = cy - (stageNo === 4 ? 18 : 0);
        const jaw = Math.sin(progress * Math.PI) * 13;
        g.fillStyle(0x1c1633, alpha * 0.94 * fade);
        g.fillEllipse(sx, sy, 56, 44);
        g.fillTriangle(sx + f * 20, sy - 6 - jaw, sx + f * 52, sy - 2, sx + f * 18, sy + 6);
        g.fillTriangle(sx + f * 20, sy + 8 + jaw, sx + f * 50, sy + 10, sx + f * 16, sy + 16);
        for (let i = 0; i < 3; i += 1) {
          g.fillStyle(0xe9dcff, alpha * 0.95 * fade);
          g.fillTriangle(sx + f * (28 + i * 8), sy - 3 - jaw * 0.6,
            sx + f * (32 + i * 8), sy + 5, sx + f * (36 + i * 8), sy - 3 - jaw * 0.6);
        }
        g.fillStyle(main, alpha * fade); g.fillCircle(sx + f * 8, sy - 12, 5);
        for (let i = 1; i <= 3; i += 1) {
          g.fillStyle(0x2a1c4a, alpha * (0.5 - i * 0.13) * fade);
          g.fillEllipse(sx - f * i * 30, sy + Math.sin(t * 16 + i * 2) * 7,
            44 - i * 7, 34 - i * 5);
        }
      }
      if (stageNo === 3 && fighter.attackId === 'ground3') {
        for (let ring = 0; ring < 3; ring += 1) {
          const ry = groundY - 8 - progress * 86 - ring * 26;
          const rw = 52 + progress * 92 - ring * 16;
          g.lineStyle(4.6 - ring, ring ? 0x9b5ee8 : 0xe9dcff,
            alpha * (0.85 - ring * 0.2) * fade);
          g.strokeEllipse(x + f * 74, ry, rw * 2, rw * 0.34);
        }
        for (let i = 0; i < 8; i += 1) {
          const dx = x + f * (34 + (i % 4) * 30) + Math.sin(t * 7 + i * 2.4) * 7;
          const dy = groundY - 12 - ((progress * 130 + i * 23) % 128);
          g.fillStyle(i % 2 ? 0x4a3a6e : main, alpha * 0.85 * fade);
          g.fillRect(dx - 3, dy - 3, 6.5, 6.5);
        }
      }
      groundShock(0x9b5ee8);
      return true;
    }
    case 'weaponArc': { // Toji: per-weapon arc language
      const colors = [null, [0xd7dde6, 0x5a8ab0], [0x9fd4ff, 0x3f6d94],
        [0xc65a3a, 0x8a3324], [0xd7dde6, 0x5a8ab0]][stageNo];
      if (stageNo === 1) {
        for (const [off, width, color, al] of [
          [-9, 7, colors[1], 0.45], [0, 4.4, colors[0], 0.9], [9, 2.4, 0xffffff, 0.95],
        ]) streak(g, x + f * 44, cy + off,
          x + f * (44 + (reach - 44) * (0.4 + progress * 0.6)), cy + off * 0.4,
          width, color, alpha * al * fade);
      } else if (stageNo === 4) {
        for (let i = 0; i < 9; i += 1) {
          const k = i / 8;
          const lx = x + f * (40 + (reach - 40) * k * (0.35 + progress * 0.65));
          const ly = cy - 34 + k * 62 + Math.sin(t * 20 - i) * 5;
          g.lineStyle(3.6, i % 2 ? 0x8a94a6 : colors[0],
            alpha * (0.95 - k * 0.3) * fade);
          g.strokeEllipse(lx, ly, 17, 10);
        }
      } else {
        for (const [radius, width, color, al] of [
          [reach - 28, 12, colors[1], 0.4], [reach - 35, 7, colors[0], 0.72],
          [reach - 41, 3, 0xffffff, 0.95],
        ]) arcBand(g, cx, cy, radius, width, color, alpha * al * fade, f, a0, a1);
      }
      tipGlint(); groundShock(colors[0]);
      return true;
    }
    case 'ratio': { // Nanami: blunt crescent + 7:3 ratio line
      for (const [radius, width, color, al] of [
        [reach - 28, 13, deep, 0.42], [reach - 35, 8, main, 0.78],
        [reach - 41, 3.2, 0xffffff, 0.95],
      ]) arcBand(g, cx, cy, radius, width, color, alpha * al * fade, f, a0, a1);
      // The 7:3 division line flashing across the strike point.
      const rx = x + f * (reach - 18);
      streak(g, rx - f * 52, cy - 62, rx + f * 22, cy + 58, 3.4,
        0xeafffb, alpha * 0.9 * fade);
      const px = rx - f * 52 + f * 74 * 0.7;
      const py = cy - 62 + 120 * 0.7;
      g.fillStyle(0xffffff, alpha * 0.98 * fade);
      g.fillCircle(px, py, 5.2 * fade + 1.6);
      g.lineStyle(2.4, main, alpha * 0.95 * fade);
      g.strokeCircle(px, py, 10 + progress * 12);
      tipGlint(0xeafffb); groundShock(main);
      return true;
    }
    case 'dual': { // Maki: two opposing blade crescents
      for (const [radius, width, color, al] of [
        [reach - 28, 11, deep, 0.42], [reach - 35, 7, main, 0.78],
        [reach - 41, 3, 0xffffff, 0.95],
      ]) arcBand(g, cx, cy, radius, width, color, alpha * al * fade, f, a0, a1);
      if (stageNo >= 3) {
        for (const [radius, width, color, al] of [
          [reach - 40, 9, deep, 0.36], [reach - 46, 5.5, 0xa8ffc8, 0.7],
        ]) arcBand(g, cx, cy + 10, radius, width, color, alpha * al * fade, f, -a0, -a1);
      }
      tipGlint(0xa8ffc8); groundShock(main);
      return true;
    }
    case 'shadow': { // Megumi: shadow claw + shikigami assist silhouette
      for (let claw = -1; claw <= 1; claw += 1) {
        const off = claw * 15;
        const drop = down ? 44 * progress : up ? -40 * progress : claw * 8 * progress;
        for (const [width, color, al] of [
          [10, deep, 0.72], [5.5, 0x2a3a8a, 0.85], [2.4, main, 0.95],
        ]) {
          g.lineStyle(width, color, alpha * al * fade);
          g.beginPath();
          g.moveTo(x + f * 40, cy + off - drop * 0.4);
          g.lineTo(x + f * (40 + (reach - 40) * (0.3 + progress * 0.4)),
            cy + off - 6 - drop * 0.2);
          g.lineTo(x + f * (40 + (reach - 40) * (0.45 + progress * 0.55)),
            cy + off * 0.6 + drop);
          g.strokePath();
        }
      }
      // Assist: dog head (1/4), Nue wing (2), toad tongue (3).
      const ax = x + f * (reach - 30); const ay = cy + (down ? 26 : up ? -26 : 18);
      g.fillStyle(0x0e1428, alpha * 0.92 * fade);
      if (stageNo === 2) {
        g.fillTriangle(ax - f * 44, ay + 26, ax + f * 30, ay - 34, ax + f * 8, ay + 30);
        g.fillTriangle(ax - f * 20, ay + 30, ax + f * 44, ay - 12, ax + f * 18, ay + 34);
        streak(g, ax - f * 30, ay + 20, ax + f * 34, ay - 22, 2.6, main, alpha * 0.9 * fade);
      } else if (stageNo === 3 && fighter.attackId === 'ground3') {
        streak(g, x + f * 30, groundY - 46, ax + f * 26, ay + 8, 7,
          0x2a3a8a, alpha * 0.9 * fade);
        g.fillEllipse(ax + f * 30, ay + 8, 26, 16);
      } else {
        g.fillEllipse(ax, ay, 58, 40);
        g.fillTriangle(ax - f * 16, ay - 16, ax - f * 4, ay - 40, ax + f * 8, ay - 14);
        g.fillTriangle(ax + f * 18, ay - 4, ax + f * 52, ay + 4, ax + f * 16, ay + 14);
        g.fillStyle(main, alpha * fade);
        g.fillCircle(ax + f * 10, ay - 8, 3.6);
        for (let i = 0; i < 3; i += 1) {
          g.fillStyle(0xeaf6ff, alpha * 0.95 * fade);
          g.fillTriangle(ax + f * (30 + i * 8), ay + 6,
            ax + f * (34 + i * 8), ay + 15, ax + f * (38 + i * 8), ay + 6);
        }
      }
      // Shadow pool boiling under the strike.
      g.fillStyle(0x0e1428, alpha * 0.5 * fade);
      g.fillEllipse(x + f * reach * 0.5, groundY + 5, 110 + progress * 90, 20);
      tipGlint(main); groundShock(0x2a3a8a);
      return true;
    }
    case 'hammer': { // Nobara: hammer shock ring + flying nails
      arcBand(g, cx, cy, reach - 34, 13, deep, alpha * 0.42 * fade, f, a0, a1);
      arcBand(g, cx, cy, reach - 41, 8, main, alpha * 0.8 * fade, f, a0, a1);
      arcBand(g, cx, cy, reach - 47, 3.2, 0xffffff, alpha * 0.95 * fade, f, a0, a1);
      for (let i = -1; i <= 1; i += 1) {
        const nx = x + f * (52 + (reach - 52) * (0.3 + progress * 0.7));
        const ny = cy + i * 24 + (down ? 30 * progress : up ? -28 * progress : 0);
        streak(g, nx - f * 26, ny - i * 6, nx, ny, 3.4, 0xc8ccd4, alpha * 0.95 * fade);
        g.fillStyle(main, alpha * fade); g.fillCircle(nx - f * 26, ny - i * 6, 3.4);
      }
      g.lineStyle(3.4, main, alpha * 0.75 * fade);
      g.strokeCircle(x + f * (reach - 16), cy + (down ? 30 : 0), 12 + progress * 26);
      tipGlint(); groundShock(main);
      return true;
    }
    case 'mass': { // Yuki: virtual-mass cone + Garuda dive orb
      for (const [off, width, color, al] of [
        [16, 7, deep, 0.5], [0, 10, main, 0.85], [-16, 7, deep, 0.5],
      ]) {
        streak(g, x + f * 36, cy + off,
          x + f * (36 + (reach - 36) * (0.45 + progress * 0.55)),
          cy + off * (1 - progress * 0.65) + (down ? 28 * progress : up ? -32 * progress : 0),
          width, color, alpha * al * fade);
      }
      const gx = x + f * (reach - 24);
      const gy = cy - 66 + progress * (down ? 96 : 58);
      g.fillStyle(0xd8cdb4, alpha * 0.96 * fade); g.fillCircle(gx, gy, 17);
      g.lineStyle(2.4, 0xa89a7a, alpha * 0.9 * fade);
      g.strokeEllipse(gx, gy, 34, 12);
      g.fillStyle(0x2a2118, alpha * fade);
      g.fillCircle(gx - 5 + f * 3, gy - 2, 2.4);
      g.fillCircle(gx + 5 + f * 3, gy - 2, 2.4);
      g.lineStyle(3, main, alpha * 0.8 * fade);
      g.strokeCircle(x + f * (reach - 18), cy + (down ? 26 : up ? -26 : 0),
        14 + progress * 30);
      tipGlint(0xffe89a); groundShock(main);
      return true;
    }
    case 'gavel': { // Higuruma: gold shock rings + flying papers
      arcBand(g, cx, cy, reach - 32, 13, deep, alpha * 0.42 * fade, f, a0, a1);
      arcBand(g, cx, cy, reach - 39, 8, main, alpha * 0.8 * fade, f, a0, a1);
      arcBand(g, cx, cy, reach - 45, 3.2, 0xffffff, alpha * 0.95 * fade, f, a0, a1);
      for (let ring = 0; ring < 2; ring += 1) {
        g.lineStyle(3.6 - ring, ring ? main : 0xffe89a,
          alpha * (0.85 - ring * 0.25) * fade);
        g.strokeCircle(x + f * (reach - 18), cy + (down ? 28 : up ? -24 : 2),
          13 + progress * 30 + ring * 13);
      }
      for (let i = 0; i < 5; i += 1) {
        const px = x + f * (44 + progress * (reach - 44) * 0.8 + Math.sin(i * 2.9 + t * 6) * 18);
        const py = cy - 30 + i * 15 - progress * 34 + Math.cos(i * 3.4) * 10;
        g.fillStyle(0xf2ead8, alpha * 0.92 * fade);
        g.fillRect(px - 7, py - 9, 14, 18);
        streak(g, px - 4, py - 3, px + 4, py - 3, 1.8, 0x8a7a5a, alpha * 0.9 * fade);
        streak(g, px - 4, py + 2, px + 4, py + 2, 1.8, 0x8a7a5a, alpha * 0.9 * fade);
      }
      tipGlint(0xffe89a); groundShock(main);
      return true;
    }
    default:
      return false;
  }
}
