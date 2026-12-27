/**
 * Rotation Search
 * General search over timed actions
 */

/**
 * Pure, deterministic candidate search. Character rules must be supplied separately.
 * Waiting remains a branch even when actions are ready. No greedy cooldown policy.
 * This does NOT supply missing game timings, energy rules, hit counts or score formulas.
 */
export interface RotationNode<T> {
  state: T;
  time: number;
  damage: number;
  trace: RotationDecision[];
}

export interface RotationDecision {
  time: number;
  action: string;
}

export interface RotationModel<T> {
  initial(): T;
  /** Advance exactly to time, resolving scheduled hits/expirations before decisions. */
  advance(state: T, time: number): { state: T; damage: number };
  /** Includes only legal actions: cooldown, energy, animation lock, etc. */
  actions(state: T, time: number): string[];
  /** Must return a new state; sibling branches must never share mutable state. */
  cast(state: T, action: string, time: number): { state: T; damage: number };
  /** Canonical combat-state key including future hits, timers, stacks and resources. */
  key(state: T): string;
  /** Optional pruning heuristic; final ranking always uses accumulated damage. */
  priority?(node: RotationNode<T>): number;
}
