// Team (wheel / gauntlet) mode definitions, shared by client + server.
// 2v2 / 3v3: one player represents Jujutsu High (咒术高专), the other
// the curse side (诅咒方). Faction rosters are enforced server-side.
export const MODES = {
  '1v1': { id: '1v1', label: '1v1 单挑', teamSize: 1 },
  '2v2': { id: '2v2', label: '2v2 车轮战', teamSize: 2 },
  '3v3': { id: '3v3', label: '3v3 车轮战', teamSize: 3 },
};
export const MODE_IDS = Object.keys(MODES);

export const SIDES = {
  school: {
    id: 'school', label: '咒术高专', accent: '#57c8ff',
    roster: ['gojo', 'yuji', 'yuta'],
  },
  curse: {
    id: 'curse', label: '诅咒方', accent: '#ff3355',
    roster: ['sukuna', 'mahito', 'jogo', 'kenjaku', 'kashimo'],
  },
};

export function teamSizeOf(mode) {
  return MODES[mode]?.teamSize || 1;
}
export function isTeamMode(mode) {
  return teamSizeOf(mode) > 1;
}
/** Validate a team pick for a side/mode. Returns error string or null. */
export function validateTeam(mode, side, team) {
  if (!isTeamMode(mode)) return null;
  const size = teamSizeOf(mode);
  if (!Array.isArray(team)) return '队伍数据无效。';
  if (team.length > size) return `队伍最多 ${size} 人。`;
  if (new Set(team).size !== team.length) return '同队不能重复选择同一角色。';
  const roster = SIDES[side]?.roster || [];
  for (const id of team) {
    if (!roster.includes(id)) {
      return `该角色不属于${SIDES[side]?.label || '本阵营'}，不能选择。`;
    }
  }
  return null;
}
export function teamComplete(mode, side, team) {
  if (!isTeamMode(mode)) return Boolean(team?.length);
  return !validateTeam(mode, side, team) && team.length === teamSizeOf(mode);
}
