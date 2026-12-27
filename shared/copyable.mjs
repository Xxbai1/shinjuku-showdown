/**
 * Copyable-skill registry for Yuta's Copy Technique.
 * New characters: add one entry here (characterId -> skill kind to copy).
 * Domains, ultimates and story skills are never copyable. An array
 * entry means both are copyable and distance picks: close copies the
 * first, far copies the second (Toji: close 天逆鉾 U / far 释魂刀 I).
 */
export const COPYABLE_SKILLS = {
  sukuna: 'skill1',   // 解
  gojo: 'skill1',     // 苍
  yuji: 'skill2',     // 血刃 (not the enchant buff)
  yuta: 'skill2',     // 咒力冲击
  kashimo: 'skill1',
  mahito: 'skill1',
  jogo: 'skill1',
  kenjaku: 'skill1',
  toji: ['skill1', 'skill2'], // 天逆鉾 (close) / 释魂刀 (far)
};
export function copyableKind(characterId, distance = 0) {
  const entry = COPYABLE_SKILLS[characterId] || 'skill1';
  if (Array.isArray(entry)) return distance > 320 ? entry[1] : entry[0];
  return entry;
}
