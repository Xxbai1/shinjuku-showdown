/**
 * Copyable-skill registry for Yuta's Copy Technique.
 * New characters: add one entry here (characterId -> skill kind to copy).
 * Domains, ultimates and story skills are never copyable.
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
};
export function copyableKind(characterId) {
  return COPYABLE_SKILLS[characterId] || 'skill1';
}
