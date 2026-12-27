/**
 * Mythical Beast Amber (幻兽琥珀) presentation state for Kashimo.
 *
 * Pure presentation: the server owns the buff (attack-up, 600 ticks);
 * this only derives how grown the beast form should LOOK from the
 * authoritative snapshot, so both clients render the same form.
 *
 * amount 0..1:
 *  - during the G cast, parts grow in over ~30 ticks (0.5s) starting
 *    just before the buff lands at startup end;
 *  - while the buff runs the form is fully grown;
 *  - in the last ~36 ticks it dissolves back instead of snapping off.
 */
export const AMBER_SKILL_ID = 'kashimo-mythical-beast';

const clamp01 = (v) => (v >= 0.999 ? 1 : Math.max(0, Math.min(1, v)));

export function amberForm(fighter) {
  if (!fighter || fighter.characterId !== 'kashimo') {
    return { amount: 0, phase: 'off' };
  }
  const buff = (fighter.buffs?.statuses || [])
    .find((s) => s.statusId === 'attack-up');
  const casting = fighter.state === 'skill'
    && fighter.skillId === AMBER_SKILL_ID;
  if (casting) {
    // Grow from tick 6 to tick 36 of the cast (buff lands at 24):
    // horns first, tail/wings last — see amberParts().
    const amount = clamp01(((fighter.stateTick || 0) - 6) / 30);
    return { amount, phase: amount >= 1 ? 'full' : 'growing' };
  }
  if (!buff) return { amount: 0, phase: 'off' };
  const duration = buff.durationTicks || 600;
  const remaining = buff.remainingTicks ?? duration;
  const elapsed = Math.max(0, duration - remaining);
  // If the cast was interrupted right after the buff landed, finish
  // growing from where the cast left off instead of popping full.
  let amount = clamp01(0.6 + elapsed / 12);
  let phase = amount >= 1 ? 'full' : 'growing';
  if (remaining < 36) {
    amount = Math.min(amount, clamp01(remaining / 36));
    phase = 'dissolving';
  }
  return { amount, phase };
}

/** Per-part growth so horns/claws/tail sprout in sequence. */
export function amberParts(amount) {
  const a = clamp01(amount);
  return {
    horns: clamp01(a / 0.45),
    mane: clamp01((a - 0.12) / 0.5),
    shell: clamp01((a - 0.22) / 0.55),
    claws: clamp01((a - 0.38) / 0.45),
    wings: clamp01((a - 0.55) / 0.45),
    tail: clamp01((a - 0.62) / 0.38),
  };
}

export function isAmberForm(fighter) {
  return amberForm(fighter).amount > 0.02;
}
