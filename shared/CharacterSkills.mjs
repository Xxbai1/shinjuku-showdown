/**
 * CharacterSkills — registry aggregating per-character skill configs.
 * Each character's kit lives in its own file under shared/skills/;
 * this module only indexes them for server validation and client UI.
 */
import { SUKUNA_SKILLS } from './skills/sukuna.mjs';
import { GOJO_SKILLS } from './skills/gojo.mjs';
import { YUJI_SKILLS } from './skills/yuji.mjs';
import { YUTA_SKILLS } from './skills/yuta.mjs';
import { KASHIMO_SKILLS } from './skills/kashimo.mjs';
import { MAHITO_SKILLS } from './skills/mahito.mjs';
import { JOGO_SKILLS } from './skills/jogo.mjs';
import { KENJAKU_SKILLS } from './skills/kenjaku.mjs';
import { TOJI_SKILLS } from './skills/toji.mjs';
import { NANAMI_SKILLS } from './skills/nanami.mjs';
import { MAKI_SKILLS } from './skills/maki.mjs';
import { MEGUMI_SKILLS } from './skills/megumi.mjs';
import { NOBARA_SKILLS } from './skills/nobara.mjs';
import { YUKI_SKILLS } from './skills/yuki.mjs';
import { HIGURUMA_SKILLS } from './skills/higuruma.mjs';

export const SKILL_KINDS = [
  'skill1', 'skill2', 'special', 'ultimate', 'domain', 'rct', // T awakening removed: now passives
];

export const CHARACTER_SKILLS = {
  sukuna: SUKUNA_SKILLS,
  gojo: GOJO_SKILLS,
  yuji: YUJI_SKILLS,
  yuta: YUTA_SKILLS,
  kashimo: KASHIMO_SKILLS,
  mahito: MAHITO_SKILLS,
  jogo: JOGO_SKILLS,
  kenjaku: KENJAKU_SKILLS,
  toji: TOJI_SKILLS,
  nanami: NANAMI_SKILLS,
  maki: MAKI_SKILLS,
  megumi: MEGUMI_SKILLS,
  nobara: NOBARA_SKILLS,
  yuki: YUKI_SKILLS,
  higuruma: HIGURUMA_SKILLS,
};

export function skillsFor(characterId) {
  return CHARACTER_SKILLS[characterId] || SUKUNA_SKILLS;
}

export function skillById(skillId) {
  for (const kit of Object.values(CHARACTER_SKILLS)) {
    for (const skill of Object.values(kit)) {
      if (skill.id === skillId) return skill;
    }
  }
  return null;
}
