// Team mode definitions, shared by client + server.
// 2v2 / 3v3 are REAL multiplayer: 4 / 6 humans fight at the same time,
// one character each. 咒术高专 (school) vs 诅咒方 (curse), faction
// rosters enforced server-side, no duplicate character within a team.
export const MODES = {
  '1v1': { id: '1v1', label: '1v1 单挑', teamSize: 1 },
  '2v2': { id: '2v2', label: '2v2 多人', teamSize: 2 },
  '3v3': { id: '3v3', label: '3v3 多人', teamSize: 3 },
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
export const SIDE_IDS = Object.keys(SIDES);

export function teamSizeOf(mode) {
  return MODES[mode]?.teamSize || 1;
}
export function isTeamMode(mode) {
  return teamSizeOf(mode) > 1;
}
/** Total humans in the room for a mode (2 / 4 / 6). */
export function capacityOf(mode) {
  return teamSizeOf(mode) * 2;
}
/**
 * Validate one player's character pick in team mode.
 * `teammatePicks` = characterIds already picked by teammates (not self).
 * Returns error string or null.
 */
export function validatePick(mode, side, characterId, teammatePicks = []) {
  if (!isTeamMode(mode)) return null;
  const roster = SIDES[side]?.roster || [];
  if (!roster.includes(characterId)) {
    return `该角色不属于${SIDES[side]?.label || '本阵营'}，不能选择。`;
  }
  if (teammatePicks.includes(characterId)) {
    return '队友已经选了这个角色，同队不能重复。';
  }
  return null;
}
