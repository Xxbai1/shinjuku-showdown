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
