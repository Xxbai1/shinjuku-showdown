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
  nanami: ['skill1', 'skill2'], // 钝刀横斩 (close) / 瓦落瓦落 (far)
  maki: ['skill1', 'skill2'], // 释魂一闪 (close) / 游云连击 (far)
  megumi: ['skill1', 'skill2'], // 玉犬 (close) / 鵺 (far)
  nobara: ['skill1', 'skill2'], // 飞钉 (close) / 簪 (far)
  yuki: ['skill1', 'skill2'], // 星怒重拳 (close) / 凰轮重炮 (far)
  higuruma: ['skill1', 'skill2'], // 法槌重击 (close) / 证据提交 (far)
};
export function copyableKind(characterId, distance = 0) {
  const entry = COPYABLE_SKILLS[characterId] || 'skill1';
  if (Array.isArray(entry)) return distance > 320 ? entry[1] : entry[0];
  return entry;
}
