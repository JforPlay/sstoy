/**
 * Combat Model: Buff Cache
 * Keeps values that depend only on the active buffs
 */

import type { CombatBuffState } from '../effects/buffs';
import type { State } from './model';

/**
 * Calculate a value once per tick, and again only after a buff changes
 */
export function cacheByBuffs<T>(calculate: (state: State) => T): (state: State) => T {
  const cache = new WeakMap<CombatBuffState, { tick: number; value: T }>();

  return (state) => {
    let entry = cache.get(state.buffs);
    if (entry?.tick !== state.tick) {
      entry = { tick: state.tick, value: calculate(state) };
      cache.set(state.buffs, entry);
    }

    return entry!.value;
  };
}
