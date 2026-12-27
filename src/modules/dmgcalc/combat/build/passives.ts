/**
 * Passive Effects
 * Applies the always-active effects of a build
 */

import type { CombatBuildTables } from './build';
import { applyCombatAttributeEffect, type ResolvedCombatAttributes } from '../effects/effects';
import { getCombatValue, type CombatLevelContext } from './level-values';

/**
 * Shared by imported presets and live calculator input, for every actor.
 * Type 1 talents remain event mechanisms; Type 2 nodes are numeric passives.
 */
export function applyBuildPassives(
  base: ResolvedCombatAttributes,
  actorId: number,
  context: CombatLevelContext,
  tables: Pick<
    CombatBuildTables,
    'talentGroups' | 'talents' | 'effects' | 'effectValues' | 'notes'
  >,
): ResolvedCombatAttributes {
  let result = base;
  // Ordinary nodes precede each group's key (duplicate-breakthrough) node.
  // PlayerTalentData.UpdateTalentGroupLock opens the first group at LB0;
  // activating its key opens the next group's ordinary nodes at LB1, etc.
  const available = Object.values(tables.talentGroups).filter((group) => group.CharId === actorId);
  const groups = new Set<number>();
  let current = available.find((group) => !group.PreGroup);

  for (let unlocked = 0; current && unlocked <= context.limitBreak; unlocked++) {
    if (groups.has(current.Id)) throw new Error(`Cyclic talent groups for ${actorId}`);
    groups.add(current.Id);
    const previous = current.Id;

    current = available.find((group) => group.PreGroup === previous);
  }

  for (const talent of Object.values(tables.talents).filter(
    (row) => row.Type === 2 && groups.has(row.GroupId),
  )) {
    const references = talent.EffectId;
    const ids = Array.isArray(references)
      ? references.map(Number)
      : Object.entries(talent)
          .filter(
            ([key, value]) =>
              /^Param\d+$/.test(key) &&
              typeof value === 'string' &&
              value.startsWith('EffectValue,NoLevel,'),
          )
          .map(([, value]) => Number((value as string).split(',')[2]));

    for (const id of new Set(ids)) {
      const effect = tables.effects[id]
        ? getCombatValue(id, tables.effects, tables.effectValues, context)
        : tables.effectValues[id];
      if (!effect) throw new Error(`Missing character breakthrough effect ${actorId}/${id}`);
      result = applyCombatAttributeEffect(result, effect);
    }
  }

  for (const [id, level] of Object.entries(context.notes)) {
    if (!level) continue;
    const note = tables.notes[Number(id)];

    if (!note) throw new Error(`Missing note ${id}`);

    for (const effect of note.EffectId) {
      result = applyCombatAttributeEffect(
        result,
        getCombatValue(effect, tables.effects, tables.effectValues, context),
      );
    }
  }

  return result;
}
