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
// 咒术高专 (school) vs 诅咒方 (curse) are team names / character
// classification labels only (v2.21): picks are NOT faction-locked
// in relay/team modes — any character on either side. The roster
// lists below are kept purely as the 名字分类 for the select UI.
export const MODES = {
  '1v1': { id: '1v1', kind: 'solo', label: '1v1 单挑', teamSize: 1, capacity: 2,
    desc: '经典单挑，任意选角 · 含宿命对决 QTE' },
  relay2: { id: 'relay2', kind: 'relay', label: '车轮 2v2', teamSize: 2, capacity: 4,
    desc: '4 名真人 · 每队 2 人排队，任意选角，场上 1v1，倒下队友满血接替' },
  relay3: { id: 'relay3', kind: 'relay', label: '车轮 3v3', teamSize: 3, capacity: 6,
    desc: '6 名真人 · 每队 3 人排队，任意选角，场上 1v1，倒下队友满血接替' },
};
const INTERNAL_KINDS = { team2: 'team', team3: 'team' };
export const MODE_IDS = Object.keys(MODES);

export const SIDES = {
  school: {
    id: 'school', label: '咒术高专', accent: '#57c8ff',
    roster: ['gojo', 'yuji', 'yuta', 'nanami', 'maki', 'megumi', 'nobara', 'yuki', 'higuruma'],
  },
  curse: {
    id: 'curse', label: '诅咒方', accent: '#ff3355',
    roster: ['sukuna', 'mahito', 'jogo', 'kenjaku', 'kashimo', 'toji'], // 甚尔: 术师杀手，分类归诅咒方（选角不限阵营）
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
/** Modes with two named sides （咒术高专 vs 诅咒方）; picks are free. */
export function isFactionMode(mode) {
  return isTeamMode(mode) || isRelayMode(mode);
}
/** Total humans in the room for a mode (2 / 2 / 2 / 4 / 6). */
export function capacityOf(mode) {
  return MODES[mode]?.capacity || (mode === 'team3' ? 6 : mode === 'team2' ? 4 : 2);
}
/**
 * Validate one player's character pick in relay/team modes.
 * v2.21: faction restriction removed — any character on either
 * side. Only same-team duplicates are rejected (announcement/HUD
 * clarity). `teammatePicks` = picks by teammates (not self).
 * Returns error string or null.
 */
export function validatePick(mode, side, characterId, teammatePicks = []) {
  if (!isFactionMode(mode)) return null;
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
  return null; // v2.21: no faction restriction on picks
}
export function teamComplete(mode, side, team) {
  if (!isRelayMode(mode)) return Boolean(team?.length);
  return !validateTeam(mode, side, team) && team.length === teamSizeOf(mode);
}
