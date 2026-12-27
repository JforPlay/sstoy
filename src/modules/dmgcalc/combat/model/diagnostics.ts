/**
 * Combat Model: Diagnostics
 * Optional damage breakdown for checking the results
 */

import { readCombatAttribute } from '../damage/attributes';
import type { calculateResolvedCombatHit } from '../damage/calculator';
import type { ResolvedCombatAttributes } from '../effects/effects';
import type { CombatModel, HitScope, OnceAttribute, State } from './model';

// =============================================================================
// CONSTANTS
// =============================================================================

/**
 * Attributes listed for the first hit of every kind.
 */
const SOURCE_ATTRIBUTES = [1, 6, 8, 17, 57, 85];
const TARGET_ATTRIBUTES = [2, 35, 53, 61, 86, 96];

// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * Sum the damage factors of a hit into the script state, for analysis runs.
 */
export function recordHitDiagnostics(
  { tables, time }: CombatModel,
  { state, event, definition, hit }: HitScope,
  source: ResolvedCombatAttributes,
  target: ResolvedCombatAttributes,
  onceAttributes: OnceAttribute[],
  result: ReturnType<typeof calculateResolvedCombatHit>,
): void {
  const { script } = state;
  const { base, crit, average, critChance, factors } = result;
  const read = (from: ResolvedCombatAttributes, ids: number[], player: boolean) =>
    Object.fromEntries(
      ids.map((id) => [
        id,
        readCombatAttribute(from.attributes, id, tables.attributeLimits, player),
      ]),
    );

  const firstKey = `diagnostic:first:${event.actor}:${definition.Id}`;

  if (script[firstKey] === undefined) {
    script[firstKey] = JSON.stringify({
      time: time(state),
      source: read(source, SOURCE_ATTRIBUTES, true),
      target: read(target, TARGET_ATTRIBUTES, false),
      onceAttributes,
      percent: hit.percentRaw,
      base,
      crit,
      average,
    });
  }

  const totals = { count: 1, critChance, base, critical: crit, average };

  for (const [key, value] of Object.entries(totals)) {
    addTo(script, `diagnostic:hit:${event.actor}:${hit.damageType}:${key}`, value);
  }

  const prefix = `diagnostic:factors:${event.actor}:${definition.Id}`;

  for (const [key, value] of Object.entries({ count: 1, ...factors })) {
    if (typeof value === 'number') {
      addTo(script, `${prefix}:${key}`, value);
    }
  }

  const entries = { attack: source.attributes[1], waterTaken: target.attributes[35] };

  for (const [label, entry] of Object.entries(entries)) {
    for (const channel of ['origin', 'base', 'percent', 'absolute'] as const) {
      addTo(script, `${prefix}:${label}.${channel}`, entry?.[channel] ?? 0);
    }
  }
}

// =============================================================================
// HELPERS
// =============================================================================

/**
 * Add a value to a counter
 */
function addTo(script: State['script'], key: string, value: number) {
  script[key] = Number(script[key] ?? 0) + value;
}
