/**
 * Skill Slots
 * Maps skills and badge options to combat skill slots
 */

// =============================================================================
// CONSTANTS
// =============================================================================

/**
 * HotfixEnum.skillSlotType: B=2, D=4, NORMAL=5.
 */
export const COMBAT_SKILL_SLOTS = { normalAtk: 5, skill: 2, ultimate: 4 } as const;

// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * CommonHelper.GetSkillSlotType uses feature bits, not action names.
 */
export function combatSkillSlotFromFlags(flags: number): number {
  if (flags & 2) return 5;
  if (flags & 4) return 2;
  if (flags & 8) return 3;
  if (flags & 32) return 4;
  if (flags & 16) return 1;

  return 0;
}

/**
 * Get the skill slot of a badge option
 */
export function badgeCombatSkillSlot(subtype: number): number {
  return subtype === 1
    ? COMBAT_SKILL_SLOTS.normalAtk
    : subtype === 4
      ? COMBAT_SKILL_SLOTS.ultimate
      : COMBAT_SKILL_SLOTS.skill;
}
