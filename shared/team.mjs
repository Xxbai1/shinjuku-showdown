// Mode definitions, shared by client + server.
// Three modes are exposed:
//   1v1 / relay2 / relay3. team2/team3 code paths remain internal
//   and unreachable: not in MODES, rooms reject them.
//   1v1    — classic duel, any character.
//   relay2 / relay3 — 真人车轮战: 4 / 6 humans, 2 / 3 per side, each
//             human picks ONE character; only one per side fights at a
//             time (1v1 duel), fallen fighter's teammate (another
//             human) enters at full HP, winner keeps HP.
//   team2 / team3 — 团战: 4 / 6 humans fight at the same time,
//             one character each, friendly fire off.
// 咒术高专 (school) vs 诅咒方 (curse) faction rosters are enforced
// server-side in both relay and team modes.
export const MODES = {
  '1v1': { id: '1v1', kind: 'solo', label: '1v1 单挑', teamSize: 1, capacity: 2,
    desc: '经典单挑，任意选角 · 含宿命对决 QTE' },
  relay2: { id: 'relay2', kind: 'relay', label: '车轮 2v2', teamSize: 2, capacity: 4,
    desc: '4 名真人 · 每队 2 人排队，场上 1v1，倒下队友满血接替' },
  relay3: { id: 'relay3', kind: 'relay', label: '车轮 3v3', teamSize: 3, capacity: 6,
    desc: '6 名真人 · 每队 3 人排队，场上 1v1，倒下队友满血接替' },
};
const INTERNAL_KINDS = { team2: 'team', team3: 'team' };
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

export function modeKind(mode) {
  return MODES[mode]?.kind || INTERNAL_KINDS[mode] || 'solo';
}
export function teamSizeOf(mode) {
  return MODES[mode]?.teamSize || (mode === 'team3' ? 3 : mode === 'team2' ? 2 : 1);
}
/** 团战 (real multiplayer, everyone on the field at once). */
export function isTeamMode(mode) {
  return modeKind(mode) === 'team';
}
/** 真人车轮战 (4/6 humans queue per side, one active per side). */
export function isRelayMode(mode) {
  return modeKind(mode) === 'relay';
}
/** Modes with 咒术高专 vs 诅咒方 faction-restricted picks. */
export function isFactionMode(mode) {
  return isTeamMode(mode) || isRelayMode(mode);
}
/** Total humans in the room for a mode (2 / 2 / 2 / 4 / 6). */
export function capacityOf(mode) {
  return MODES[mode]?.capacity || (mode === 'team3' ? 6 : mode === 'team2' ? 4 : 2);
}
/**
 * Validate one player's character pick in faction modes (relay/team).
 * `teammatePicks` = characterIds already picked by teammates (not self).
 * Returns error string or null.
 */
export function validatePick(mode, side, characterId, teammatePicks = []) {
  if (!isFactionMode(mode)) return null;
  const roster = SIDES[side]?.roster || [];
  if (!roster.includes(characterId)) {
    return `该角色不属于${SIDES[side]?.label || '本阵营'}，不能选择。`;
  }
  if (teammatePicks.includes(characterId)) {
    return '队友已经选了这个角色，同队不能重复。';
  }
  return null;
}
/** Validate a 车轮战 ordered roster for a side/mode. Error or null. */
export function validateTeam(mode, side, team) {
  if (!isRelayMode(mode)) return null;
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
  if (!isRelayMode(mode)) return Boolean(team?.length);
  return !validateTeam(mode, side, team) && team.length === teamSizeOf(mode);
}
