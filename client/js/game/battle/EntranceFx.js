/**
 * EntranceFx — per-character entrance演出 (入场动画).
 * Each of the 9 fighters enters differently; drawn from the synced
 * server entrance phase (progress 0..1), so every client and
 * spectator sees the same thing. Fighter body itself is drawn by
 * AnimationController with an entrance offset (see offsetFor).
 */
export const ENTRANCE_LINES = {
  gojo: { name: '五条悟', line: '「久等了——我可是最强。」', color: '#57c8ff' },
  sukuna: { name: '两面宿傩', line: '「跪下。或者，死。」', color: '#ff3355' },
  yuji: { name: '虎杖悠仁', line: '「我来了！拳头已经热了！」', color: '#ff7a59' },
  yuta: { name: '乙骨忧太', line: '「里香，我们上。谁都不许分开我们。」', color: '#9fe0ff' },
  kashimo: { name: '鹿紫云一', line: '「哈哈！让我爽个够！」', color: '#ffe14d' },
  mahito: { name: '真人', line: '「哎呀，灵魂的形状真有趣。」', color: '#b8c7ff' },
  jogo: { name: '漏瑚', line: '「大地在咆哮，听见了吗！」', color: '#ff8a3c' },
  kenjaku: { name: '羂索', line: '「千年布局，从这一局开始。」', color: '#c792ff' },
  toji: { name: '伏黑甚尔', line: '「术师杀手——开工了。」', color: '#8fb8d8' },
};

const easeOut = (k) => 1 - (1 - k) ** 3;

/** Body offset during entrance (arena px). */
export function entranceOffset(characterId, k, facing) {
  const e = easeOut(Math.min(1, k));
  switch (characterId) {
    case 'gojo': return { dx: 0, dy: -190 * (1 - e) }; // 空中缓降
    case 'jogo': return { dx: 0, dy: 120 * (1 - e) }; // 岩浆中升起
    case 'yuji': return { dx: -facing * 300 * (1 - e), dy: 0 }; // 跑入急停
    case 'kenjaku': return { dx: -facing * 170 * (1 - e), dy: 0 }; // 缓步走出
    case 'toji': return { dx: -facing * 340 * (1 - e), dy: -60 * (1 - e) * e * 4 }; // 无影闪身突入
    case 'yuta': return { dx: -facing * 200 * (1 - e), dy: 0 }; // 提刀走入
    case 'sukuna': return { dx: facing * 60 * (1 - e), dy: 0 }; // 撕裂空间走出
    default: return { dx: 0, dy: 0 };
  }
}

export function drawEntrance(g, fighter, k, timeMs) {
  const t = timeMs / 1000;
  const { x, y, facing } = fighter;
  const e = easeOut(Math.min(1, k));
  const fade = Math.min(1, k * 3) * (k > 0.92 ? (1 - k) / 0.08 : 1);
  switch (fighter.characterId) {
    case 'gojo': {
      // 苍/赫双球环绕 + 六眼光环
      for (const [color, phase] of [[0x2288ff, 0], [0xff2244, Math.PI]]) {
        const a = t * 4.2 + phase;
        const ox = x + Math.cos(a) * 86;
        const oy = y - 96 + Math.sin(a) * 40;
        g.fillStyle(color, 0.3 * fade); g.fillCircle(ox, oy, 30);
        g.fillStyle(color, 0.92 * fade); g.fillCircle(ox, oy, 17);
        g.fillStyle(0xffffff, 0.95 * fade); g.fillCircle(ox, oy, 7);
      }
      g.lineStyle(3, 0x57c8ff, 0.7 * fade);
      g.strokeEllipse(x, y + 8, 190 * e + 40, 30);
      // 眼罩摘下: white band flying off
      g.lineStyle(7, 0x11131f, 0.9 * fade);
      g.lineBetween(x + facing * (30 + e * 120), y - 168 - e * 60,
        x + facing * (86 + e * 150), y - 150 - e * 84);
      break;
    }
    case 'sukuna': {
      // 空间撕裂裂缝 + 四臂影
      g.fillStyle(0x12020a, 0.85 * fade);
      g.fillEllipse(x - facing * 30, y - 96, 120 * (1 - e * 0.4), 230);
      g.lineStyle(4, 0xff3355, 0.95 * fade);
      for (let i = 0; i < 5; i += 1) {
        const yy = y - 190 + i * 44;
        g.lineBetween(x - facing * 30 - 46 + (i % 2) * 18, yy,
          x - facing * 30 + 46 - (i % 2) * 18, yy + 22);
      }
      g.lineStyle(9, 0x1a050c, 0.55 * fade);
      for (const s of [-1, 1]) {
        g.lineBetween(x, y - 130, x + s * 92, y - 176 - Math.sin(t * 3) * 8);
        g.lineBetween(x, y - 96, x + s * 104, y - 66);
      }
      break;
    }
    case 'yuji': {
      // 急停尘土 + 双拳对撞蓝焰
      g.fillStyle(0xd8c9a8, 0.35 * fade);
      g.fillEllipse(x - facing * 60, y + 6, 220 * e, 30);
      if (k > 0.55) {
        const fx = x + facing * 44; const fy = y - 104;
        g.fillStyle(0x33c8ff, 0.35 * fade); g.fillCircle(fx, fy, 52);
        g.fillStyle(0x1e6bff, 0.85 * fade); g.fillCircle(fx, fy, 28);
        g.fillStyle(0xbdf3ff, 0.98 * fade); g.fillCircle(fx, fy, 13);
        g.lineStyle(4, 0x33c8ff, 0.8 * fade); g.strokeCircle(fx, fy, 30 + (k - 0.55) * 130);
      }
      break;
    }
    case 'yuta': {
      // 里香影子在身后展开
      const bx = x - facing * 66;
      g.fillStyle(0x14102a, 0.62 * fade);
      g.fillEllipse(bx, y - 118 * e, 150 * e + 30, 250 * e + 40);
      g.fillStyle(0xf0ede6, 0.85 * fade);
      g.fillEllipse(bx, y - 208 * e, 44, 66 * e + 10); // mask head
      g.lineStyle(5, 0x14102a, 0.8 * fade);
      for (let i = 0; i < 7; i += 1) {
        const a = -0.4 + i * 0.32 + Math.sin(t * 5 + i) * 0.14;
        g.lineBetween(bx, y - 226 * e,
          bx + Math.sin(a) * 86 * e, y - 226 * e - Math.cos(a) * 62 * e);
      }
      g.lineStyle(3, 0x9b4dff, 0.65 * fade);
      g.strokeEllipse(x, y + 8, 170, 28);
      break;
    }
    case 'kashimo': {
      // 雷电劈落现身
      if (k < 0.45) {
        g.lineStyle(7, 0xffffff, 0.95);
        g.beginPath();
        let lx = x + 40; let ly = 0;
        g.moveTo(lx, ly);
        for (let i = 1; i <= 6; i += 1) {
          lx = x + Math.sin(i * 2.7) * 44 * (1 - i / 7);
          ly = (y * i) / 6;
          g.lineTo(lx, ly);
        }
        g.strokePath();
        g.lineStyle(3, 0xffe14d, 0.9);
        g.strokePath();
      }
      g.lineStyle(3.4, 0xffe14d, 0.85 * fade);
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2 + t * 7;
        g.lineBetween(x + Math.cos(a) * 34, y - 80 + Math.sin(a) * 58,
          x + Math.cos(a) * 76, y - 80 + Math.sin(a) * 96);
      }
      g.lineStyle(4, 0xffe14d, 0.7 * fade);
      g.strokeEllipse(x, y + 8, 180 * e + 30, 30);
      break;
    }
    case 'mahito': {
      // 灵魂泡泡汇聚变形
      for (let i = 0; i < 16; i += 1) {
        const a = (i / 16) * Math.PI * 2 + t * 1.6;
        const dist = (1 - e) * 210 + 34;
        const bx = x + Math.cos(a) * dist;
        const by = y - 92 + Math.sin(a) * dist * 0.72;
        g.fillStyle(0x9fd8e8, 0.32 * fade); g.fillCircle(bx, by, 15);
        g.lineStyle(2, 0xd8f4ff, 0.75 * fade); g.strokeCircle(bx, by, 15);
        g.fillStyle(0x1c2a3a, 0.8 * fade);
        g.fillCircle(bx - 4, by - 2, 2.4); g.fillCircle(bx + 4, by - 2, 2.4);
      }
      g.lineStyle(3, 0x9fd8e8, 0.6 * fade);
      g.strokeEllipse(x, y + 8, 160, 28);
      break;
    }
    case 'jogo': {
      // 岩浆喷发 + 火山冒烟
      g.fillStyle(0xc93a08, 0.85 * fade);
      g.fillEllipse(x, y + 8, 230 * e + 40, 40);
      g.fillStyle(0xff7a1f, 0.9 * fade);
      g.fillEllipse(x, y + 4, 160 * e + 24, 28);
      g.fillStyle(0xffd23c, 0.95 * fade);
      g.fillEllipse(x, y + 2, 90 * e + 12, 18);
      for (let i = 0; i < 9; i += 1) {
        const px = x + Math.sin(i * 2.4 + t * 6) * 70 * e;
        const py = y - ((t * 130 + i * 37) % 170) * e;
        g.fillStyle(i % 2 ? 0xff7a1f : 0x555560, 0.65 * fade);
        g.fillCircle(px, py, 6 - (i % 3));
      }
      break;
    }
    case 'kenjaku': {
      // 咒灵群散开
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        const dist = 36 + e * 190;
        const sx = x + Math.cos(a) * dist;
        const sy = y - 92 + Math.sin(a) * dist * 0.62;
        g.fillStyle(0x241436, 0.78 * fade * (1 - e * 0.55));
        g.fillEllipse(sx, sy, 44, 34);
        g.fillStyle(0xc792ff, 0.95 * fade);
        g.fillCircle(sx - 7, sy - 3, 3.4); g.fillCircle(sx + 7, sy - 3, 3.4);
      }
      g.lineStyle(3, 0xc792ff, 0.65 * fade);
      g.strokeEllipse(x, y + 8, 170, 28);
      // 抚额缝合线光
      g.lineStyle(3, 0xe6ccff, 0.9 * fade);
      g.lineBetween(x - 17, y - 158, x + 17, y - 158);
      break;
    }
    case 'toji': {
      // 无影闪身残影 + 万里锁链环绕 + 天逆鉾寒光
      for (let i = 1; i <= 3; i += 1) {
        g.fillStyle(0x8fb8d8, 0.16 * fade / i);
        g.fillEllipse(x - facing * i * 34 * (1 - e + 0.3), y - 82, 62, 168);
      }
      for (let i = 0; i < 9; i += 1) {
        const a = t * 3.4 + (i / 9) * Math.PI * 2;
        const lx = x + Math.cos(a) * (64 + Math.sin(t * 5 + i) * 8) * e;
        const ly = y - 88 + Math.sin(a) * 62 * e;
        g.lineStyle(3, 0x8a94a6, 0.9 * fade);
        g.strokeEllipse(lx, ly, 13, 19);
      }
      g.lineStyle(3.4, 0xeaf3fb, 0.95 * fade);
      g.lineBetween(x + facing * 30, y - 104, x + facing * (30 + 74 * e), y - 118);
      g.lineStyle(4, 0x8fb8d8, 0.7 * fade);
      g.strokeEllipse(x, y + 8, 180 * e + 30, 30);
      break;
    }
    default:
      break;
  }
}
