/**
 * CharacterSkills — registry aggregating per-character skill configs.
 * Each character's kit lives in its own file under shared/skills/;
 * this module only indexes them for server validation and client UI.
 */
import { SUKUNA_SKILLS } from './skills/sukuna.mjs';
import { GOJO_SKILLS } from './skills/gojo.mjs';

export const SKILL_KINDS = [
  'skill1', 'skill2', 'special', 'ultimate', 'domain', 'awakening', 'rct',
];

export const CHARACTER_SKILLS = {
  sukuna: SUKUNA_SKILLS,
  gojo: GOJO_SKILLS,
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
