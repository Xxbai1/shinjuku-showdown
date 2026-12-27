import { ARENA } from '/shared/combat.mjs';

/**
 * SHINJUKU SHOWDOWN — main battle stage.
 *
 * Layered anime city environment (far skyline / mid commercial street /
 * near wreckage / cracked asphalt) with dynamic smoke, dust, drifting
 * paper, distant fire glow and flickering signs. Pure presentation:
 * arena bounds and ground height are unchanged, so combat, collision
 * and networking are untouched. Static layers are drawn once per layout;
 * only the atmosphere layer redraws per frame.
 */
function seededRand(seedStart) {
  let seed = seedStart;
  return () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
}

function poly(g, pts, color, alpha = 1) {
  g.fillStyle(color, alpha);
  g.fillPoints(pts.map(([x, y]) => ({ x, y })), true);
}

function line(g, pts, width, color, alpha = 1) {
  g.lineStyle(width, color, alpha);
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) g.lineTo(pts[i][0], pts[i][1]);
  g.strokePath();
}

export class ShinjukuStage {
  constructor(scene) {
    this.scene = scene;
    this.staticG = scene.add.graphics().setDepth(0);
    this.destG = scene.add.graphics().setDepth(0.3);
    this.mapG = scene.add.graphics().setDepth(0.4);
    this.mapId = 'shinjuku-street';
    this.dynG = scene.add.graphics().setDepth(0.5);
    this.destructionStage = 0;
    this.propStates = {};
    this.destAlpha = 1;
    this.domainCover = 0; // 1 = a domain interior fully replaces the map
    this.signDim = 1;
    this.frontG = scene.add.graphics().setDepth(2.5);
    this.propG = scene.add.graphics().setDepth(0.65); // platforms + interactives
    this.stageProps = null;
    this._propsKey = '';
    this.signs = [];
    const sign = (x, y, text, size, color, alpha = 0.9) => {
      const obj = scene.add.text(x, y, text, {
        fontFamily: '"Hiragino Sans", "Noto Sans JP", sans-serif',
        fontSize: `${size}px`, fontStyle: 'bold', color,
      }).setOrigin(0.5).setAlpha(alpha).setDepth(0.2);
      obj.baseAlpha = alpha;
      this.signs.push(obj);
      return obj;
    };
    // Neon signage of the Shinjuku commercial street.
    this.flickerSign = sign(150, 300, '新\n宿', 34, '#ff5a7a', 0.95);
    sign(150, 300, '新\n宿', 34, '#ffd7de', 0.35);
    sign(2060, 288, 'カ\nラ\nオ\nケ', 24, '#57c8ff', 0.9);
    sign(430, 402, 'ラーメン', 22, '#ffb020', 0.85);
    sign(1680, 396, '24H', 26, '#7dffb0', 0.8);
    sign(2340, 310, '酒\n場', 30, '#ffb020', 0.9);
    sign(820, 300, '薬', 30, '#7dffb0', 0.85);
    sign(1280, 118, 'SHINJUKU SHOWDOWN', 30, '#ffffff', 0.13);
    this.papers = Array.from({ length: 14 }, (_, i) => ({
      seed: i * 137.5, speed: 22 + (i % 5) * 9, sway: 18 + (i % 4) * 12,
      size: 5 + (i % 3) * 3,
    }));
    this.dust = Array.from({ length: 46 }, (_, i) => ({
      seed: i * 89.3, speed: 12 + (i % 6) * 7, size: 1 + (i % 3),
    }));
  }

  /** Camera transform without redrawing static layers. */
  applyTransform(offsetX, offsetY, scale) {
    for (const g of [this.staticG, this.destG, this.mapG, this.dynG, this.frontG, this.propG]) {
      g.setPosition(offsetX, offsetY);
      g.setScale(scale);
    }
    for (const obj of this.signs) {
      if (obj.homeX === undefined) continue;
      obj.setPosition(offsetX + obj.homeX * scale, offsetY + obj.homeY * scale);
      obj.setScale(scale);
    }
  }

  layout(offsetX, offsetY, scale) {
    for (const g of [this.staticG, this.destG, this.mapG, this.dynG, this.frontG, this.propG]) {
      g.setPosition(offsetX, offsetY);
      g.setScale(scale);
    }
    for (const obj of this.signs) {
      if (obj.homeX === undefined) { obj.homeX = obj.x; obj.homeY = obj.y; }
      obj.setPosition(offsetX + obj.homeX * scale, offsetY + obj.homeY * scale);
      obj.setScale(scale);
    }
    this.drawStatic();
    this.drawDestruction();
    this.drawMapOverlay();
    this.drawFront();
  }

  /** Server-synced destruction stage 0..4; fades in, never pops. */
  setDestruction(stage) {
    const next = Math.max(0, Math.min(4, stage || 0));
    if (next === this.destructionStage) return;
    this.destructionStage = next;
    this.destAlpha = 0;
    this.drawDestruction();
    // Neon signs die as the street is wrecked.
    this.signDim = next >= 4 ? 0.25 : next >= 3 ? 0.5 : 1;
    this.#applyDomainCover();
  }

  /** Switch map presentation (server-synced mapId). */
  setMap(mapId) {
    if (!mapId || mapId === this.mapId) return;
    this.mapId = mapId;
    this.drawMapOverlay();
    this.signDim = mapId === 'underground' ? 0.15 : mapId === 'rooftop' ? 0.35 : 1;
    this.#applyDomainCover();
  }

  /**
   * Domain cover 0..1: while a domain is active its interior is the
   * whole background, so every map layer (city, destruction, map
   * overlay, atmosphere, foreground silhouettes, neon signs) fades
   * out and hides. Map/destruction state keeps updating underneath,
   * so when the domain ends the exact same map reappears.
   */
  setDomainCover(cover) {
    const next = Math.max(0, Math.min(1, cover || 0));
    if (Math.abs(next - this.domainCover) < 0.004
      && (next === 0 || next === 1)) return;
    this.domainCover = next;
    this.#applyDomainCover();
    this._propsKey = '';
    if (this.stageProps) this.drawStageProps();
  }

  #applyDomainCover() {
    const alpha = 1 - this.domainCover;
    const visible = alpha > 0.01;
    for (const g of [this.staticG, this.mapG, this.dynG, this.frontG]) {
      g.setAlpha(alpha);
      g.setVisible(visible);
    }
    // Destruction layer keeps its own fade-in on top of the cover.
    this.destG.setAlpha(alpha * this.destAlpha);
    this.destG.setVisible(visible);
    for (const obj of this.signs) {
      obj.setAlpha((obj.baseAlpha || 0.9) * this.signDim * alpha);
      obj.setVisible(visible);
    }
  }


  /** Server-synced platforms + interactives (v2.20). */
  setStageProps(props) {
    const key = JSON.stringify(props) + '|' + this.destructionStage
      + '|' + Math.round(this.domainCover * 4);
    if (key === this._propsKey) return;
    this._propsKey = key;
    this.stageProps = props;
    this.drawStageProps();
  }

  drawStageProps() {
    const g = this.propG;
    if (!g) return;
    g.clear();
    const props = this.stageProps;
    if (!props) return;
    const GY = ARENA.groundY;
    const inDomain = this.domainCover > 0.5;
    // Platforms: solid in domains too, drawn domain-styled there.
    for (const pl of props.platforms || []) {
      const w = pl.x2 - pl.x1;
      if (!pl.alive) { // rubble where it broke
        g.fillStyle(0x2c2a40, 0.8);
        for (let i = 0; i < 6; i += 1) {
          const rx = pl.x1 + (i * 67) % w;
          poly(g, [[rx, GY + 4], [rx + 26, GY - 12 - (i % 3) * 6], [rx + 48, GY + 6]], 0x35324a, 0.9);
        }
        continue;
      }
      const cracked = pl.hp < pl.maxHp * 0.5 || this.destructionStage >= 3;
      const body = inDomain ? 0x2a1a4a : 0x23263e;
      const top = inDomain ? 0x9b30ff : 0xffcc44;
      // Supports down to the street (scaffold legs / pipes / slab edge).
      g.lineStyle(7, body, 0.95);
      g.lineBetween(pl.x1 + 18, pl.y + 14, pl.x1 + 34, GY);
      g.lineBetween(pl.x2 - 18, pl.y + 14, pl.x2 - 34, GY);
      if (w > 300) g.lineBetween((pl.x1 + pl.x2) / 2, pl.y + 14, (pl.x1 + pl.x2) / 2, GY);
      g.lineStyle(3, body, 0.7);
      g.lineBetween(pl.x1 + 18, pl.y + 60, pl.x2 - 18, GY - 40);
      // Deck.
      g.fillStyle(body, 1);
      g.fillRect(pl.x1, pl.y, w, 16);
      g.fillStyle(0x3d4266, 1);
      g.fillRect(pl.x1, pl.y, w, 6);
      g.lineStyle(3, top, inDomain ? 0.9 : 0.75); // standable edge glow
      g.lineBetween(pl.x1, pl.y + 1, pl.x2, pl.y + 1);
      // Kind dressing.
      if (pl.kind === 'car') {
        g.fillStyle(0x5e1a2a, 1); g.fillRect(pl.x1 + 8, pl.y + 16, w - 16, GY - pl.y - 16);
        g.fillStyle(0x9fd8ff, 0.55); g.fillRect(pl.x1 + 40, pl.y + 22, 70, 34);
        g.fillRect(pl.x2 - 110, pl.y + 22, 70, 34);
        g.fillStyle(0x0a0a12, 1);
        g.fillCircle(pl.x1 + 52, GY - 6, 24); g.fillCircle(pl.x2 - 52, GY - 6, 24);
        g.fillStyle(0x8a8fa8, 1);
        g.fillCircle(pl.x1 + 52, GY - 6, 10); g.fillCircle(pl.x2 - 52, GY - 6, 10);
      } else if (pl.kind === 'pipe') {
        g.fillStyle(0x1d4a36, 1); g.fillRoundedRect(pl.x1, pl.y - 4, w, 26, 12);
        g.lineStyle(3, 0x51ff9e, 0.5); g.lineBetween(pl.x1 + 6, pl.y + 2, pl.x2 - 6, pl.y + 2);
      } else if (pl.kind === 'tower') {
        g.fillStyle(0x3a2c4a, 1); g.fillRect(pl.x1 + 30, pl.y - 92, w - 60, 92);
        poly(g, [[pl.x1 + 16, pl.y - 92], [(pl.x1 + pl.x2) / 2, pl.y - 140], [pl.x2 - 16, pl.y - 92]], 0x241243);
      } else if (pl.kind === 'antenna') {
        g.lineStyle(4, 0x8a8fa8, 0.9);
        g.lineBetween((pl.x1 + pl.x2) / 2, pl.y, (pl.x1 + pl.x2) / 2, pl.y - 120);
        g.lineBetween((pl.x1 + pl.x2) / 2 - 44, pl.y - 92, (pl.x1 + pl.x2) / 2 + 44, pl.y - 92);
        g.fillStyle(0xff2244, 0.95); g.fillCircle((pl.x1 + pl.x2) / 2, pl.y - 126, 6);
      }
      if (cracked) {
        g.lineStyle(2.4, 0x05040a, 0.9);
        for (let i = 0; i < 4; i += 1) {
          const cx = pl.x1 + 40 + i * (w - 80) / 3;
          line(g, [[cx, pl.y + 2], [cx + 14, pl.y + 16], [cx + 4, pl.y + 34]], 2.4, 0x05040a, 0.9);
        }
      }
      if (pl.hp < pl.maxHp) { // hp bar
        g.fillStyle(0x000000, 0.55); g.fillRect(pl.x1, pl.y - 14, w, 6);
        g.fillStyle(0xffcc44, 0.95); g.fillRect(pl.x1, pl.y - 14, w * pl.hp / pl.maxHp, 6);
      }
    }
    // Interactives hide inside a domain (paused server-side too).
    if (inDomain) return;
    for (const it of props.interactives || []) {
      if (!it.alive && !it.falling) {
        if (it.respawnTicks > 0) { // respawn ghost + countdown arc
          g.lineStyle(2, 0xffffff, 0.25);
          g.strokeCircle(it.x, GY - 34, 24);
          g.fillStyle(0xffffff, 0.35);
          g.fillRect(it.x - 24, GY - 66, 48 * (1 - it.respawnTicks / 720), 4);
        }
        continue;
      }
      if (it.kind === 'sign') {
        if (!it.falling) { // chains
          g.lineStyle(2.4, 0x8a8fa8, 0.8);
          g.lineBetween(it.x - 44, it.y - 30, it.x - 44, it.y - 110);
          g.lineBetween(it.x + 44, it.y - 30, it.x + 44, it.y - 110);
        }
        g.fillStyle(0x241243, 0.97); g.fillRect(it.x - 58, it.y - 30, 116, 60);
        g.lineStyle(3, 0xff5a7a, 0.9); g.strokeRect(it.x - 58, it.y - 30, 116, 60);
        g.fillStyle(0xffd7de, 0.9); g.fillRect(it.x - 40, it.y - 8, 80, 7);
        g.fillRect(it.x - 28, it.y + 8, 56, 6);
      } else if (it.kind === 'car') {
        // Body drawn with its roof platform; here only the warning stripe.
        g.fillStyle(0xffcc44, 0.85);
        for (let x = it.x - 110; x < it.x + 100; x += 36) {
          poly(g, [[x, GY - 26], [x + 18, GY - 26], [x + 8, GY - 12], [x - 10, GY - 12]], 0xffcc44, 0.8);
        }
      } else { // barrel / tank
        const tank = it.kind === 'tank';
        g.fillStyle(tank ? 0x14425e : 0x7a2a12, 1);
        g.fillRoundedRect(it.x - 26, it.y - 66, 52, 66, 8);
        g.lineStyle(3, tank ? 0x57c8ff : 0xff8a3c, 0.95);
        g.strokeRoundedRect(it.x - 26, it.y - 66, 52, 66, 8);
        g.lineBetween(it.x - 26, it.y - 44, it.x + 26, it.y - 44);
        g.lineBetween(it.x - 26, it.y - 22, it.x + 26, it.y - 22);
        g.fillStyle(0xff2244, 0.95); // explosive mark
        poly(g, [[it.x, it.y - 58], [it.x + 9, it.y - 40], [it.x - 9, it.y - 40]], 0xff2244, 0.95);
      }
      if (it.alive && it.hp < it.maxHp) {
        g.fillStyle(0x000000, 0.55); g.fillRect(it.x - 28, it.y - 82, 56, 6);
        g.fillStyle(0xff8a3c, 0.95); g.fillRect(it.x - 28, it.y - 82, 56 * it.hp / it.maxHp, 6);
      }
    }
  }

  /** Distinct layout overlay per map (ruins / underground / rooftop). */
  drawMapOverlay() {
    const g = this.mapG;
    if (!g) return;
    g.clear();
    const GY = ARENA.groundY;
    const rand = seededRand(4242);
    if (this.mapId === 'shinjuku-ruins') {
      g.fillStyle(0x140a08, 0.38); g.fillRect(-1800, -1000, ARENA.width + 3600, ARENA.height + 1900);
      // Collapsed slabs + leaning towers silhouettes.
      poly(g, [[60, GY], [300, GY - 190], [420, GY]], 0x0d0f1e, 0.92);
      poly(g, [[880, GY], [1060, GY - 240], [1240, GY]], 0x0d0f1e, 0.92);
      poly(g, [[520, GY], [640, GY - 90], [770, GY]], 0x11142a, 0.9);
      g.lineStyle(4, 0x000000, 0.8);
      for (let i = 0; i < 16; i += 1) {
        const x = rand() * ARENA.width; const y = 260 + rand() * 320;
        line(g, [[x, y], [x + (rand() - .5) * 70, y + 60 + rand() * 80]], 3, 0x05060f, 0.9);
      }
      g.fillStyle(0xff8a5c, 0.13); g.fillRect(-1800, GY - 160, ARENA.width + 3600, 160);
    } else if (this.mapId === 'underground') {
      g.fillStyle(0x04120c, 0.78); g.fillRect(-1800, -1000, ARENA.width + 3600, ARENA.height + 1900);
      // Tunnel arches + pillars + pipes + hanging lights.
      for (let i = 0; i < 5; i += 1) {
        const x = 90 + i * 275;
        g.lineStyle(26, 0x123528, 0.95);
        g.beginPath(); g.arc(x, GY, 250, Math.PI, 0); g.strokePath();
        g.lineStyle(4, 0x51ff9e, 0.35);
        g.beginPath(); g.arc(x, GY, 232, Math.PI, 0); g.strokePath();
      }
      g.fillStyle(0x0b241a, 1);
      for (const x of [0, 300, 610, 920, 1210]) g.fillRect(x, 120, 58, GY - 120);
      g.lineStyle(12, 0x1d4a36, 1); g.lineBetween(-1800, 92, ARENA.width + 1800, 92);
      g.lineStyle(7, 0x2a6b4e, 1); g.lineBetween(-1800, 122, ARENA.width + 1800, 122);
      for (let x = 160; x < ARENA.width; x += 240) {
        g.lineStyle(3, 0x51ff9e, 0.8); g.lineBetween(x, 92, x, 150);
        g.fillStyle(0xbfffe0, 0.95); g.fillCircle(x, 162, 13);
        g.fillStyle(0x51ff9e, 0.16); g.fillCircle(x, 162, 58);
      }
      g.fillStyle(0x071a12, 1); g.fillRect(-1800, GY, ARENA.width + 3600, 1000);
      g.lineStyle(3, 0x51ff9e, 0.5); g.lineBetween(-1800, GY, ARENA.width + 1800, GY);
      for (let x = 60; x < ARENA.width; x += 120) {
        g.lineStyle(2.5, 0x51ff9e, 0.3); g.lineBetween(x, GY + 16, x + 64, GY + 16);
      }
    } else if (this.mapId === 'rooftop') {
      // Dusk sky wash + distant skyline below roof level + roof props.
      g.fillStyle(0x2a1440, 0.42); g.fillRect(-1800, -1000, ARENA.width + 3600, GY + 1000);
      g.fillStyle(0xff9a5c, 0.20); g.fillRect(-1800, GY - 260, ARENA.width + 3600, 260);
      g.fillStyle(0xffe9b0, 0.9); g.fillCircle(1080, 150, 44);
      g.fillStyle(0x14102e, 0.95);
      let x = -20;
      while (x < 1300) {
        const w = 60 + rand() * 90; const h = 90 + rand() * 190;
        g.fillRect(x, GY - h, w, h);
        g.fillStyle(0xffd98a, 0.75);
        for (let wy = GY - h + 16; wy < GY - 18; wy += 24) {
          for (let wx = x + 10; wx < x + w - 12; wx += 20) {
            if (rand() > 0.45) g.fillRect(wx, wy, 7, 10);
          }
        }
        g.fillStyle(0x14102e, 0.95);
        x += w + 14;
      }
      // Roof floor + parapet + water tower + antenna.
      g.fillStyle(0x1b1e33, 1); g.fillRect(-1800, GY, ARENA.width + 3600, 1000);
      g.lineStyle(4, 0xc792ff, 0.65); g.lineBetween(-1800, GY, ARENA.width + 1800, GY);
      g.fillStyle(0x232742, 1); g.fillRect(70, GY - 118, 130, 118);
      poly(g, [[60, GY - 118], [135, GY - 172], [210, GY - 118]], 0x2d3157, 1);
      g.lineStyle(6, 0x0d0f22, 1); g.lineBetween(1150, GY, 1150, GY - 270);
      g.lineBetween(1090, GY - 210, 1210, GY - 210);
      g.lineBetween(1108, GY - 160, 1192, GY - 160);
      g.fillStyle(0xff3355, 1); g.fillCircle(1150, GY - 278, 7);
      g.fillStyle(0x232742, 1); g.fillRect(430, GY - 54, 150, 54);
      g.fillRect(760, GY - 40, 110, 40);
    }
    // Manga halftone corner shading on every map.
    g.fillStyle(0xffffff, 0.08);
    for (let y = 20; y < 180; y += 24) {
      for (let x = 20; x < 340; x += 24) if ((x + y) % 48 === 8) g.fillCircle(x, y, 2.4);
    }
  }

  setInteractions(props) {
    const key = (props || []).map((p) => `${p.id}:${p.state}`).join(',');
    if (key === this.propKey) return;
    this.propKey = key;
    this.propStates = Object.fromEntries((props || []).map((p) => [p.id, p.state]));
    this.drawDestruction();
  }

  drawDestruction() {
    const g = this.destG;
    if (!g) return;
    g.clear();
    const stage = this.destructionStage;
    const GY = ARENA.groundY;
    const rand = seededRand(777 + stage * 131);
    // Overall oppressive tone grows with stage.
    g.fillStyle(0x0a0614, stage * 0.055);
    g.fillRect(-1800, -1000, ARENA.width + 3600, ARENA.height + 1900);
    // Facade cracks + broken windows multiply.
    for (let i = 0; i < stage * 14; i += 1) {
      const x = rand() * ARENA.width;
      const y = 240 + rand() * 340;
      const len = 26 + rand() * 70;
      line(g, [[x, y], [x + (rand() - 0.5) * 40, y + len * 0.55],
        [x + (rand() - 0.5) * 56, y + len]], 2.6, 0x05060f, 0.85);
      if (rand() > 0.45) {
        g.fillStyle(0x05060f, 0.9);
        g.fillRect(x - 14, y - 10, 28, 24);
        poly(g, [[x - 14, y - 10], [x + 2, y - 10], [x - 8, y + 6]],
          0x9fd8ff, 0.4);
      }
    }
    if (stage >= 2) {
      // Wall chunks torn out of mid buildings + scorch.
      for (const [x, y, w, h] of [[60, 330, 120, 90], [1090, 360, 130, 100],
        [520, 452, 150, 80]]) {
        poly(g, [[x, y], [x + w * 0.4, y - 18], [x + w, y + 10],
          [x + w * 0.8, y + h], [x + w * 0.2, y + h - 12]], 0x070912, 0.92);
        g.fillStyle(0x000000, 0.3);
        g.fillEllipse(x + w / 2, y + h / 2, w * 1.3, h * 1.4);
      }
      // Billboard torn / dark.
      g.fillStyle(0x05060f, 0.85);
      g.fillRect(560, 196, 150, 74);
    }
    if (stage >= 3) {
      // Streetlight dead, signs hanging, heavier rubble piles.
      g.fillStyle(0x05060f, 0.55);
      g.fillEllipse(320, GY - 180, 130, 170);
      for (const cx of [240, 640, 1040]) {
        for (let i = 0; i < 16; i += 1) {
          const x = cx + (rand() - 0.5) * 220;
          const y = GY + 8 + rand() * 40;
          const s = 5 + rand() * 16;
          poly(g, [[x, y], [x + s, y - s * 0.7], [x + s * 1.6, y + s * 0.3]],
            rand() > 0.5 ? 0x35324a : 0x1d1b2c, 0.97);
        }
      }
    }
    if (stage >= 4) {
      // Skyline silhouettes sheared, street in ruins.
      poly(g, [[0, 300], [90, 240], [150, 320], [210, 260], [260, 340],
        [260, 430], [0, 430]], 0x070912, 0.55);
      poly(g, [[1280, 280], [1180, 220], [1120, 310], [1050, 250],
        [1010, 350], [1010, 440], [1280, 440]], 0x070912, 0.55);
      g.fillStyle(0xff6a3c, 0.08);
      g.fillEllipse(640, GY - 70, 900, 200);
    }
    // Ground cracks + rubble scale with stage.
    for (let i = 0; i < stage * 10; i += 1) {
      let x = rand() * ARENA.width;
      let y = GY + 8 + rand() * 76;
      const pts = [[x, y]];
      for (let s = 0; s < 4; s += 1) {
        x += (rand() - 0.35) * 120;
        y += (rand() - 0.5) * 20;
        pts.push([x, Math.max(GY + 4, Math.min(ARENA.height - 6, y))]);
      }
      line(g, pts, 2.6, 0x030308, 0.92);
    }
    this.#drawProps(g);
    for (let i = 0; i < stage * 36; i += 1) {
      const x = rand() * ARENA.width;
      const y = GY + 6 + rand() * 84;
      const s = 2 + rand() * 10;
      poly(g, [[x, y], [x + s, y - s * 0.5], [x + s * 1.5, y + s * 0.3]],
        rand() > 0.5 ? 0x3d3a52 : 0x232136, 0.95);
    }
  }

  drawStatic() {
    const g = this.staticG;
    g.clear();
    const W = ARENA.width;
    const GY = ARENA.groundY;
    const rand = seededRand(20261226);

    // ---- Sky: dusk gradient with ember horizon -------------------------
    const bands = [
      [0x05060f, 0], [0x0a0d26, 120], [0x141038, 250],
      [0x241243, 380], [0x3a1738, 490], [0x54203a, 570],
    ];
    // v2.32.3 overscan sky: extends past arena on every side so
    // zoom-out/ultrawide never shows black bars.
    bands.forEach(([color, y], i) => {
      const next = i + 1 < bands.length ? bands[i + 1][1] : GY;
      g.fillStyle(color, 1);
      g.fillRect(-1800, i === 0 ? -1000 : y, W + 3600,
        (i === 0 ? next + 1000 : next - y) + 1);
    });
    // Ember glow behind the skyline (fires across Shinjuku).
    g.fillStyle(0xff6a3c, 0.13);
    g.fillEllipse(300, GY - 60, 720, 220);
    g.fillStyle(0xff3355, 0.1);
    g.fillEllipse(980, GY - 40, 760, 240);
    // Moon + halo.
    g.fillStyle(0xf4f1e6, 0.16);
    g.fillCircle(1092, 96, 62);
    g.fillStyle(0xf4f1e6, 0.94);
    g.fillCircle(1092, 96, 34);
    g.fillStyle(0x0d0f2a, 0.92);
    g.fillCircle(1108, 88, 30);
    // Stars in the upper sky.
    for (let i = 0; i < 70; i += 1) {
      g.fillStyle(0xffffff, 0.25 + rand() * 0.55);
      g.fillCircle(rand() * W, rand() * 210, rand() * 1.4 + 0.4);
    }

    // Manga halftone dots fading down the sky + ink hatch near horizon.
    g.fillStyle(0xffffff, 0.10);
    for (let y = 26; y < 300; y += 26) {
      for (let x = (y % 52 === 0 ? 20 : 46); x < W; x += 52) {
        g.fillCircle(x, y, 1.6 + (300 - y) / 220);
      }
    }
    g.lineStyle(1.6, 0x000000, 0.35);
    for (let x = -80; x < W; x += 46) g.lineBetween(x, GY - 6, x + 30, GY - 30);
    // ---- Far skyline: Shinjuku towers, some battle-damaged -------------
    this.#skyline(g, rand, GY + 4, 0x0a0c20, 240, 430, 0.5);
    this.#skyline(g, rand, GY + 2, 0x11142f, 170, 330, 0.75);
    // Signature damaged tower (sheared top, exposed floors) left-center.
    poly(g, [[318, GY], [318, 210], [348, 168], [372, 196], [398, 158],
      [424, 202], [424, GY]], 0x151a3d);
    for (let y = 226; y < GY - 30; y += 26) {
      for (let x = 330; x < 414; x += 20) {
        const lit = rand();
        g.fillStyle(lit > 0.82 ? 0xffa03c : lit > 0.45 ? 0x9fd8ff : 0x05060f,
          lit > 0.45 ? 0.5 + rand() * 0.5 : 0.9);
        g.fillRect(x, y, 11, 15);
      }
    }
    line(g, [[348, 168], [372, 260], [356, 380], [380, 520]], 3, 0x05060f, 0.8);
    // Distant billboards.
    g.fillStyle(0x1c1444, 0.95);
    g.fillRect(560, 196, 150, 74);
    g.lineStyle(3, 0xff5a7a, 0.55);
    g.strokeRect(560, 196, 150, 74);
    g.fillStyle(0xff5a7a, 0.2);
    g.fillRect(568, 204, 134, 58);
    poly(g, [[700, 196], [710, 232], [696, 270], [686, 232]], 0x05060f, 0.9); // torn corner

    // ---- Mid layer: commercial street buildings -------------------------
    this.#midBuilding(g, rand, -30, 250, 300, GY, 0x1a1e3d, '#ff5a7a');
    this.#midBuilding(g, rand, 1010, 300, 300, GY, 0x161b38, '#57c8ff');
    this.#midBuilding(g, rand, 1640, 270, 310, GY, 0x1a1e3d, '#ffb020');
    // Center low-rise, heavily scarred.
    g.fillStyle(0x1e2142, 1);
    g.fillRect(330, 430, 620, GY - 430);
    g.fillStyle(0x141733, 1);
    g.fillRect(330, 430, 620, 16);
    for (let x = 352; x < 930; x += 46) {
      for (let y = 462; y < GY - 44; y += 42) {
        const r = rand();
        g.fillStyle(r > 0.78 ? 0xffc46b : r > 0.4 ? 0x2c3a66 : 0x070912,
          r > 0.4 ? 0.75 : 1);
        g.fillRect(x, y, 32, 28);
        if (r <= 0.4) { // shattered glass shards
          poly(g, [[x, y], [x + 14, y], [x + 4, y + 16]], 0x9fd8ff, 0.5);
          poly(g, [[x + 32, y + 28], [x + 20, y + 28], [x + 29, y + 14]], 0x9fd8ff, 0.4);
        }
      }
    }
    // Slash scars across the facade (Dismantle marks).
    for (const [x1, y1, x2, y2] of [[380, 470, 560, 540], [700, 452, 900, 528],
      [480, 560, 640, 470]]) {
      line(g, [[x1, y1], [x2, y2]], 5, 0x05060f, 0.85);
      line(g, [[x1, y1 - 3], [x2, y2 - 3]], 1.6, 0xff8aa0, 0.35);
    }
    // Storefront awnings, one collapsed.
    poly(g, [[352, 566], [520, 566], [506, 590], [366, 590]], 0x7a1f38);
    poly(g, [[760, 566], [928, 580], [914, 604], [774, 592]], 0x14425e);
    line(g, [[760, 566], [800, 612]], 4, 0x0a0d1e, 0.9); // fallen support
    // Hanging sign, tilted.
    g.save();
    g.translateCanvas(640, 448);
    g.rotateCanvas(0.16);
    g.fillStyle(0x241243, 0.96);
    g.fillRect(-86, -20, 172, 40);
    g.lineStyle(2.5, 0xffcc44, 0.7);
    g.strokeRect(-86, -20, 172, 40);
    g.restore();

    // ---- Ground: cracked asphalt ---------------------------------------
    g.fillStyle(0x14121f, 1);
    g.fillRect(-1800, GY, W + 3600, ARENA.height - GY + 900);
    g.fillStyle(0x1c1a2a, 1);
    g.fillRect(-1800, GY, W + 3600, 26);
    // Sidewalk edge + worn lane markings.
    g.fillStyle(0x2a2838, 1);
    g.fillRect(-1800, GY, W + 3600, 7);
    for (let x = 30; x < W; x += 118) {
      g.fillStyle(0xd8d2b8, 0.28);
      g.fillRect(x, GY + 44, 62, 5);
    }
    // Craters with raised rims.
    for (const [cx, cy, r] of [[300, GY + 52, 88], [660, GY + 66, 118],
      [1010, GY + 48, 76]]) {
      g.fillStyle(0x0a0912, 0.95);
      g.fillEllipse(cx, cy, r * 2, r * 0.42);
      g.lineStyle(3, 0x3d3a52, 0.8);
      g.beginPath();
      g.arc(cx, cy, r, 0.15 * Math.PI, 0.85 * Math.PI, false);
      g.strokePath();
      g.fillStyle(0xff6a3c, 0.1);
      g.fillEllipse(cx, cy, r * 1.1, r * 0.24);
    }
    // Irregular cracks radiating across the street.
    for (let i = 0; i < 16; i += 1) {
      let x = rand() * W;
      let y = GY + 8 + rand() * 70;
      const pts = [[x, y]];
      const segs = 3 + Math.floor(rand() * 4);
      for (let s = 0; s < segs; s += 1) {
        x += (rand() - 0.35) * 130;
        y += (rand() - 0.5) * 22;
        pts.push([x, Math.max(GY + 4, Math.min(ARENA.height - 6, y))]);
      }
      line(g, pts, 2.4, 0x05040a, 0.9);
      line(g, pts.map(([px, py]) => [px, py - 1.6]), 1, 0x4a4763, 0.5);
    }
    // Rubble stones + concrete chunks scattered on the road.
    for (let i = 0; i < 90; i += 1) {
      const x = rand() * W;
      const y = GY + 6 + rand() * 86;
      const s = 2 + rand() * 9;
      poly(g, [[x, y], [x + s, y - s * 0.5], [x + s * 1.5, y + s * 0.3],
        [x + s * 0.4, y + s * 0.5]], rand() > 0.5 ? 0x35324a : 0x232136, 0.95);
    }
    // Neon puddle reflections.
    g.fillStyle(0xff3355, 0.16);
    g.fillEllipse(190, GY + 58, 190, 16);
    g.fillStyle(0x33aaff, 0.16);
    g.fillEllipse(1090, GY + 56, 200, 16);
    g.fillStyle(0xffb020, 0.1);
    g.fillEllipse(640, GY + 82, 260, 14);

    // ---- Near props: wrecked car, bent streetlight, traffic light ------
    this.#wreckedCar(g, 118, GY + 6, 1);
    this.#wreckedCar(g, 1168, GY + 10, -1, true);
    this.#wreckedCar(g, 1760, GY + 8, 1, true);
    this.#streetlight(g, 262, GY, 1);
    this.#streetlight(g, 1024, GY, -1, true);
    this.#streetlight(g, 1660, GY, 1);
    // Traffic light hanging tilted from a snapped pole (right side).
    line(g, [[918, GY], [918, 430], [982, 442]], 7, 0x23263e);
    g.save();
    g.translateCanvas(988, 470);
    g.rotateCanvas(0.42);
    g.fillStyle(0x14162a, 1);
    g.fillRoundedRect(-13, -38, 26, 76, 6);
    g.fillStyle(0xff2244, 0.95); g.fillCircle(0, -24, 8);
    g.fillStyle(0x3a2c10, 1); g.fillCircle(0, 0, 8);
    g.fillStyle(0x0f2c1a, 1); g.fillCircle(0, 24, 8);
    g.restore();
    // Fallen concrete slab + rebar (left foreground of the street).
    poly(g, [[330, GY + 2], [452, GY - 26], [470, GY + 4], [352, GY + 10]], 0x2c2a40);
    poly(g, [[330, GY + 2], [452, GY - 26], [446, GY - 12], [344, GY + 8]], 0x3d3a52);
    for (let i = 0; i < 4; i += 1) {
      line(g, [[448 + i * 5, GY - 24 + i * 3], [486 + i * 7, GY - 44 + i * 5]],
        2.4, 0x6e4a3a, 0.95);
    }
  }

  #drawProps(g) {
    const GY = ARENA.groundY;
    const st = (id) => this.propStates[id] || 0;
    // Signs: tilt + crack when damaged, dark when broken.
    for (const [id, x, color] of [['sign-left', 150, 0xff5a7a],
      ['sign-right', 1128, 0x57c8ff]]) {
      const s = st(id);
      if (!s) continue;
      g.save();
      g.translateCanvas(x, 300);
      g.rotateCanvas(s === 2 ? 0.24 : 0.1);
      if (s === 2) { g.fillStyle(0x05060f, 0.72); g.fillRect(-28, -66, 56, 132); }
      line(g, [[-18, -50], [6, -8], [-8, 34]], 3, 0xffffff, 0.75);
      line(g, [[16, -38], [-2, 6], [14, 48]], 2.4, color, 0.8);
      g.restore();
    }
    // Streetlight: flicker-damaged / dead.
    if (st('streetlight') >= 1) {
      g.fillStyle(0x05060f, st('streetlight') === 2 ? 0.6 : 0.3);
      g.fillEllipse(320, GY - 178, 120, 160);
    }
    // Billboard torn.
    if (st('billboard') >= 1) {
      poly(g, [[560, 196], [640, 196], [600, 270], [560, 270]], 0x05060f,
        st('billboard') === 2 ? 0.92 : 0.55);
    }
    // Cars: extra crush + smoke stain.
    for (const [id, x] of [['car-left', 118], ['car-right', 1168]]) {
      const s = st(id);
      if (!s) continue;
      g.fillStyle(0x000000, 0.35 + s * 0.14);
      g.fillEllipse(x, GY - 52, 150, 56);
      line(g, [[x - 60, GY - 40], [x + 54, GY - 18]], 3.4, 0x05060f, 0.8);
      if (s === 2) {
        g.fillStyle(0xff6a3c, 0.2);
        g.fillEllipse(x, GY - 34, 90, 34);
      }
    }
    // Traffic light: hanging lower / dark.
    if (st('traffic-light') >= 1) {
      g.fillStyle(0x05060f, st('traffic-light') === 2 ? 0.75 : 0.4);
      g.fillCircle(988, 470, 30);
    }
  }

  #skyline(g, rand, base, color, minH, maxH, litAlpha) {
    let x = -20;
    while (x < ARENA.width + 20) {
      const w = 54 + rand() * 104;
      const h = minH + rand() * (maxH - minH);
      const damaged = rand() > 0.78;
      if (damaged) {
        poly(g, [[x, base], [x, base - h + 26], [x + w * 0.35, base - h],
          [x + w * 0.62, base - h + 34], [x + w, base - h + 12], [x + w, base]], color);
      } else {
        g.fillStyle(color, 1);
        g.fillRect(x, base - h, w, h);
        if (rand() > 0.6) g.fillRect(x + w * 0.3, base - h - 16, w * 0.4, 16);
        if (rand() > 0.72) { // antenna + beacon
          line(g, [[x + w / 2, base - h - 14], [x + w / 2, base - h - 44]],
            2.4, color);
          g.fillStyle(0xff2244, 0.9);
          g.fillCircle(x + w / 2, base - h - 46, 2.6);
        }
      }
      for (let wy = base - h + 16; wy < base - 18; wy += 19) {
        for (let wx = x + 8; wx < x + w - 8; wx += 15) {
          if (rand() > 0.58) {
            g.fillStyle(rand() > 0.5 ? 0xffc46b : 0x9fd8ff,
              (0.25 + rand() * 0.65) * litAlpha);
            g.fillRect(wx, wy, 6, 8);
          }
        }
      }
      x += w + 4 + rand() * 18;
    }
  }

  #midBuilding(g, rand, x, w, top, base, color, neon) {
    g.fillStyle(color, 1);
    g.fillRect(x, top, w, base - top);
    g.fillStyle(0x0a0d1e, 0.55);
    g.fillRect(x + w - 44, top, 44, base - top); // shadow side
    // Window grid, many shattered.
    for (let wy = top + 26; wy < base - 70; wy += 40) {
      for (let wx = x + 22; wx < x + w - 60; wx += 42) {
        const r = rand();
        g.fillStyle(r > 0.72 ? 0xffc46b : r > 0.38 ? 0x33477a : 0x060812,
          r > 0.38 ? 0.8 : 1);
        g.fillRect(wx, wy, 28, 30);
        if (r <= 0.38) {
          poly(g, [[wx, wy], [wx + 16, wy], [wx + 5, wy + 18]], 0x9fd8ff, 0.45);
          line(g, [[wx + 4, wy + 28], [wx + 24, wy + 6]], 1.6, 0x9fd8ff, 0.4);
        }
      }
    }
    // Facade cracks + scorch.
    let cx = x + 40 + rand() * 80;
    let cy = top + 30;
    const pts = [[cx, cy]];
    for (let i = 0; i < 5; i += 1) {
      cx += (rand() - 0.5) * 60;
      cy += 52;
      pts.push([cx, cy]);
    }
    line(g, pts, 3, 0x05060f, 0.85);
    g.fillStyle(0x000000, 0.35);
    g.fillEllipse(x + w * 0.62, base - 120, 130, 170);
    // Storefront glass at street level.
    g.fillStyle(0x0d1830, 1);
    g.fillRect(x + 18, base - 62, w - 80, 62);
    g.lineStyle(3, neon === '#ff5a7a' ? 0xff5a7a : 0x57c8ff, 0.65);
    g.strokeRect(x + 18, base - 62, w - 80, 62);
    for (let i = 0; i < 5; i += 1) {
      const gx = x + 30 + rand() * (w - 110);
      poly(g, [[gx, base - 62], [gx + 22, base - 62], [gx + 8, base - 26]],
        0x9fd8ff, 0.35);
    }
    // Vertical neon sign backing (text drawn as scene text).
    const signX = neon === '#ff5a7a' ? x + 180 : x + 118;
    g.fillStyle(0x0a0d1e, 0.92);
    g.fillRoundedRect(signX - 26, 238, 52, neon === '#ff5a7a' ? 128 : 118, 8);
    g.lineStyle(2.5, neon === '#ff5a7a' ? 0xff5a7a : 0x57c8ff, 0.8);
    g.strokeRoundedRect(signX - 26, 238, 52, neon === '#ff5a7a' ? 128 : 118, 8);
  }

  #wreckedCar(g, cx, groundY, dir, flipped = false) {
    const y = groundY;
    g.fillStyle(0x000000, 0.4);
    g.fillEllipse(cx, y + 4, 210, 20);
    // Crushed body.
    poly(g, [
      [cx - dir * 96, y - 16], [cx - dir * 88, y - 44], [cx - dir * 40, y - 50],
      [cx + dir * 6, y - 66], [cx + dir * 52, y - 60], [cx + dir * 92, y - 38],
      [cx + dir * 98, y - 14],
    ], flipped ? 0x3a2c34 : 0x2c3550);
    poly(g, [
      [cx - dir * 40, y - 50], [cx + dir * 6, y - 66], [cx + dir * 52, y - 60],
      [cx + dir * 44, y - 44], [cx - dir * 30, y - 42],
    ], 0x0d1830, 0.95); // shattered cabin glass
    poly(g, [[cx + dir * 2, y - 64], [cx + dir * 22, y - 62], [cx + dir * 8, y - 46]],
      0x9fd8ff, 0.5);
    line(g, [[cx - dir * 84, y - 30], [cx + dir * 88, y - 28]], 3, 0x11142a, 0.9);
    line(g, [[cx - dir * 20, y - 48], [cx - dir * 6, y - 20]], 2.4, 0x11142a, 0.8);
    // Headlight (one still glowing faintly).
    g.fillStyle(0xffe9a8, flipped ? 0.25 : 0.75);
    g.fillEllipse(cx + dir * 92, y - 30, 14, 9);
    // Wheels: one flat, one intact.
    g.fillStyle(0x0a0a12, 1);
    g.fillEllipse(cx - dir * 58, y - 8, 36, 22);
    g.fillCircle(cx + dir * 58, y - 14, 17);
    g.fillStyle(0x4a4e66, 1);
    g.fillCircle(cx + dir * 58, y - 14, 8);
    // Smoke source marker is handled in the dynamic layer.
  }

  #streetlight(g, x, groundY, dir, bent = false) {
    const topY = groundY - 196;
    if (bent) {
      line(g, [[x, groundY], [x + dir * 6, groundY - 110],
        [x + dir * 34, topY + 36], [x + dir * 74, topY + 58]], 7, 0x23263e);
      g.fillStyle(0x2c2f4a, 1);
      g.fillEllipse(x + dir * 80, topY + 62, 30, 12);
    } else {
      line(g, [[x, groundY], [x, topY], [x + dir * 52, topY + 4]], 7, 0x23263e);
      g.fillStyle(0x2c2f4a, 1);
      g.fillEllipse(x + dir * 58, topY + 8, 32, 12);
      g.fillStyle(0xffe9a8, 0.9);
      g.fillEllipse(x + dir * 58, topY + 12, 20, 7);
    }
    g.fillStyle(0x1a1c30, 1);
    g.fillRect(x - 9, groundY - 16, 18, 16);
  }

  /** Foreground silhouettes at the frame edges (depth, cinematic). */
  drawFront() {
    const g = this.frontG;
    g.clear();
    const GY = ARENA.groundY;
    poly(g, [[0, 720], [0, GY + 30], [70, GY + 52], [150, 720]], 0x07060e, 0.88);
    poly(g, [[1280, 720], [1280, GY + 24], [1206, GY + 48], [1128, 720]],
      0x07060e, 0.88);
    line(g, [[26, GY + 44], [66, GY + 8]], 5, 0x07060e, 0.9); // rebar silhouette
    line(g, [[1248, GY + 40], [1212, GY + 2]], 5, 0x07060e, 0.9);
  }

  /** Per-frame atmosphere: smoke, dust, papers, fire + sign flicker. */
  update(timeMs) {
    const g = this.dynG;
    if (!g) return;
    if (this.destAlpha < 1) {
      this.destAlpha = Math.min(1, this.destAlpha + 0.012);
      if (this.destG) this.destG.setAlpha(this.destAlpha * (1 - this.domainCover));
    }
    if (this.domainCover > 0.98) return; // domain interior covers the map
    g.clear();
    const t = timeMs / 1000;
    const GY = ARENA.groundY;

    // Distant fire glow pulsing inside damaged buildings.
    const fire = 0.5 + 0.5 * Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1.7);
    g.fillStyle(0xff6a3c, 0.1 + fire * 0.16);
    g.fillEllipse(372, 330, 120, 190);
    g.fillStyle(0xffa03c, 0.08 + fire * 0.14);
    g.fillEllipse(1086, 420, 110, 150);
    g.fillStyle(0xff6a3c, 0.06 + fire * 0.1);
    g.fillEllipse(150, 470, 130, 120);

    // Smoke plumes rising from wreckage / damaged tower.
    const plumes = [[372, 180, 1], [118, GY - 60, 0.7], [1086, 330, 0.85],
      [700, 430, 0.55]];
    for (const [px, py, scale] of plumes) {
      for (let i = 0; i < 7; i += 1) {
        const phase = (t * 0.07 + i / 7) % 1;
        const x = px + Math.sin(phase * 5 + px) * 26 * phase + phase * 70;
        const y = py - phase * 230 * scale;
        const r = (16 + phase * 54) * scale;
        g.fillStyle(0x8b93b8, (0.1 + this.destructionStage * 0.045) * (1 - phase));
        g.fillEllipse(x, y, r * 2.1, r * 1.25);
      }
    }

    // Wind-blown dust across the street.
    for (const d of this.dust) {
      const x = ((d.seed + t * d.speed) % 1400) - 60;
      const y = 180 + ((d.seed * 7) % 430) + Math.sin(t * 1.6 + d.seed) * 14;
      g.fillStyle(0xcbbfa8, 0.16 + 0.12 * Math.sin(t * 2 + d.seed));
      g.fillCircle(x, y, d.size);
    }

    // Papers / small debris tumbling in the wind.
    for (const paper of this.papers) {
      const x = ((paper.seed + t * paper.speed) % 1420) - 70;
      const y = 420 + ((paper.seed * 3) % 190)
        + Math.sin(t * 2.2 + paper.seed) * paper.sway;
      const rot = t * 2.6 + paper.seed;
      const s = paper.size;
      const pts = [[-s, -s * 0.6], [s, -s * 0.6], [s, s * 0.6], [-s, s * 0.6]]
        .map(([dx, dy]) => [
          x + dx * Math.cos(rot) - dy * Math.sin(rot),
          y + dx * Math.sin(rot) + dy * Math.cos(rot),
        ]);
      poly(g, pts, 0xe8e2d2, 0.55);
    }

    // Neon sign flicker (the Shinjuku sign stutters occasionally).
    if (this.flickerSign) {
      const stutter = Math.sin(t * 31) > 0.92 || Math.sin(t * 7.7 + 2) > 0.97;
      this.flickerSign.setAlpha((stutter ? 0.25 : this.flickerSign.baseAlpha)
        * this.signDim * (1 - this.domainCover));
    }
    // Streetlight glow breathing.
    g.fillStyle(0xffe9a8, 0.07 + 0.03 * Math.sin(t * 5));
    g.fillEllipse(320, GY - 168, 150, 190);
  }
}

