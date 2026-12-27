/**
 * Map registry + stage-transition config (shared client/server).
 * Order = transition sequence: when a map reaches destruction
 * Stage 4, battle moves to the next map in this list (each map at
 * most once per round; last map never transitions).
 */
export const MAPS = [
  {
    id: 'shinjuku-street', name: '新宿街道', nameEn: 'Shinjuku Street',
    desc: '完整的现代城市街道：高楼、广告牌、商店、路灯与汽车，开局干净精致。',
    accent: '#57c8ff',
  },
  {
    id: 'shinjuku-ruins', name: '新宿决战废墟', nameEn: 'Shinjuku Ruins',
    desc: '严重损坏的城市街区：倒塌外墙、破损路面、碎片与烟尘。',
    accent: '#ff8a5c',
  },
  {
    id: 'underground', name: '地下空间', nameEn: 'Underground Area',
    desc: '地下通道与建筑内部：拱顶、管道与特殊灯光，空间压迫感强。',
    accent: '#51ff9e',
  },
  {
    id: 'rooftop', name: '城市屋顶', nameEn: 'City Rooftop',
    desc: '高楼屋顶决战：远处天际线与黄昏夜景，适合空中战斗。',
    accent: '#c792ff',
  },
];

export const MAP_ORDER = MAPS.map((m) => m.id);
export const DEFAULT_MAP_ID = 'shinjuku-street';

export const TRANSITION = {
  ticks: 210, // 3.5s cinematic
  switchAtTick: 105, // map swaps mid-transition (behind manga panel)
};

/**
 * Stage layouts (v2.31): bigger arena (2560 wide) with one-way
 * standable platforms + interactive props per map. Coordinates are
 * world px; platform y = top surface (feet level), x1..x2 = span.
 * Platforms: jump on, fight on, down+jump drops through; ultimates /
 * domain attacks / explosions can break them (restored next round).
 * Interactives: barrels/tanks explode (both sides eat it, respawn
 * 12s), hanging signs fall and bonk whoever is underneath, the
 * street car is both a platform and explosive. During a domain,
 * platforms stay solid (domain-styled) and interactives hide/pause.
 */
export const STAGE_LAYOUTS = {
  'shinjuku-street': {
    platforms: [
      { id: 'car-roof', kind: 'car', label: '汽车顶', x1: 160, x2: 507, y: 512, hp: 350 },
      { id: 'sign-scaffold', kind: 'scaffold', label: '招牌架', x1: 1013, x2: 1547, y: 408, hp: 350 },
      { id: 'ac-units', kind: 'ac', label: '空调外机', x1: 2053, x2: 2400, y: 512, hp: 350 },
    ],
    interactives: [
      { id: 'car-body', kind: 'car', label: '汽车', x: 333, y: 620, hp: 160, radius: 210, damage: 170, platformId: 'car-roof' },
      { id: 'barrel-l', kind: 'barrel', label: '油桶', x: 240, y: 620, hp: 120, radius: 200, damage: 170 },
      { id: 'barrel-r', kind: 'barrel', label: '油桶', x: 2320, y: 620, hp: 120, radius: 200, damage: 170 },
      { id: 'hang-sign', kind: 'sign', label: '招牌', x: 1280, y: 292, hp: 80, radius: 90, damage: 80 },
      { id: 'hang-mid-l', kind: 'sign', label: '悬挂招牌', x: 640, y: 292, hp: 80, radius: 90, damage: 80 },
      { id: 'hang-mid-r', kind: 'sign', label: '悬挂招牌', x: 1920, y: 292, hp: 80, radius: 90, damage: 80 },
    ],
  },
  'shinjuku-ruins': {
    platforms: [
      { id: 'slab-l', kind: 'slab', label: '断楼板', x1: 347, x2: 827, y: 500, hp: 350 },
      { id: 'girder', kind: 'girder', label: '钢筋架', x1: 1040, x2: 1520, y: 396, hp: 350 },
      { id: 'slab-r', kind: 'slab', label: '断楼板', x1: 1760, x2: 2240, y: 500, hp: 350 },
    ],
    interactives: [
      { id: 'barrel-l', kind: 'barrel', label: '油桶', x: 240, y: 620, hp: 120, radius: 200, damage: 170 },
      { id: 'barrel-r', kind: 'barrel', label: '油桶', x: 2320, y: 620, hp: 120, radius: 200, damage: 170 },
      { id: 'hang-debris', kind: 'sign', label: '悬挂残骸', x: 1280, y: 282, hp: 80, radius: 90, damage: 80 },
      { id: 'hang-mid-l', kind: 'sign', label: '悬挂招牌', x: 640, y: 292, hp: 80, radius: 90, damage: 80 },
      { id: 'hang-mid-r', kind: 'sign', label: '悬挂招牌', x: 1920, y: 292, hp: 80, radius: 90, damage: 80 },
    ],
  },
  underground: {
    platforms: [
      { id: 'pipe-l', kind: 'pipe', label: '管道', x1: 373, x2: 853, y: 496, hp: 350 },
      { id: 'canopy', kind: 'canopy', label: '月台棚', x1: 1013, x2: 1547, y: 400, hp: 350 },
      { id: 'pipe-r', kind: 'pipe', label: '管道', x1: 1707, x2: 2187, y: 496, hp: 350 },
    ],
    interactives: [
      { id: 'tank-l', kind: 'tank', label: '咒力罐', x: 240, y: 620, hp: 120, radius: 200, damage: 170 },
      { id: 'tank-r', kind: 'tank', label: '咒力罐', x: 2320, y: 620, hp: 120, radius: 200, damage: 170 },
      { id: 'hang-light', kind: 'sign', label: '吊灯招牌', x: 1280, y: 286, hp: 80, radius: 90, damage: 80 },
      { id: 'hang-mid-l', kind: 'sign', label: '悬挂招牌', x: 640, y: 292, hp: 80, radius: 90, damage: 80 },
      { id: 'hang-mid-r', kind: 'sign', label: '悬挂招牌', x: 1920, y: 292, hp: 80, radius: 90, damage: 80 },
    ],
  },
  rooftop: {
    platforms: [
      { id: 'tower-base', kind: 'tower', label: '水塔基座', x1: 400, x2: 800, y: 492, hp: 350 },
      { id: 'antenna', kind: 'antenna', label: '天线架', x1: 1040, x2: 1520, y: 388, hp: 350 },
      { id: 'ac-roof', kind: 'ac', label: '空调外机', x1: 1787, x2: 2187, y: 492, hp: 350 },
    ],
    interactives: [
      { id: 'barrel-l', kind: 'barrel', label: '油桶', x: 240, y: 620, hp: 120, radius: 200, damage: 170 },
      { id: 'barrel-r', kind: 'barrel', label: '油桶', x: 2320, y: 620, hp: 120, radius: 200, damage: 170 },
      { id: 'hang-antenna', kind: 'sign', label: '天线招牌', x: 1280, y: 274, hp: 80, radius: 90, damage: 80 },
      { id: 'hang-mid-l', kind: 'sign', label: '悬挂招牌', x: 640, y: 292, hp: 80, radius: 90, damage: 80 },
      { id: 'hang-mid-r', kind: 'sign', label: '悬挂招牌', x: 1920, y: 292, hp: 80, radius: 90, damage: 80 },
    ],
  },
};

export function stageLayout(mapId) {
  return STAGE_LAYOUTS[mapId] || STAGE_LAYOUTS[DEFAULT_MAP_ID];
}
