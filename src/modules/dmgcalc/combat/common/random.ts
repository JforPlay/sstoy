/**
 * Combat Random
 * Seeded random numbers so that results can be repeated
 */

// =============================================================================
// CONSTANTS
// =============================================================================

export const DEFAULT_COMBAT_SEED = 108162;

// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * Reproducible simulator randomness, not a claim to reproduce the client's
 * secret/session seed. State belongs to a replay, never to a module singleton.
 */
export function nextCombatRandom(seed: number): { seed: number; percent: number } {
  let next = seed | 0;

  if (!next) {
    next = 0x6d2b79f5;
  }
  next ^= next << 13;
  next ^= next >>> 17;
  next ^= next << 5;
  const unsigned = next >>> 0;

  return { seed: unsigned, percent: (unsigned / 0x100000000) * 100 };
}

/**
 * Advance the seed stored in a replay's script state and return 0..100.
 */
export function rollCombatPercent(script: Record<string, number | string>): number {
  const random = nextCombatRandom(Number(script.randomSeed ?? DEFAULT_COMBAT_SEED));
  script.randomSeed = random.seed;

  return random.percent;
}
