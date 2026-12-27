/**
 * Actor Presence
 * Tells whether a party member is on the field
 */

import type { CombatRuntimeState } from './runtime';

/**
 * Residency survives gaps between resident attacks. A motion is only a cast,
 * not an actor-enter/leave signal. Adapter-owned residency is authoritative.
 */
export function combatActorResident(
  state: CombatRuntimeState,
  actor: string,
  main: string,
  time: number,
): boolean {
  if (actor === main) return true;
  if (actor === '115' && state.hotaru?.onField) return true;
  const script = state.supportScripts?.[actor];

  return (
    script?.resident === true ||
    script?.onField === true ||
    (typeof script?.residentUntil === 'number' && script.residentUntil > time)
  );
}

/**
 * Whether an actor is on the field or still acting
 */
export function combatActorPresent(
  state: CombatRuntimeState,
  actor: string,
  main: string,
  time: number,
): boolean {
  return combatActorResident(state, actor, main, time) || Boolean(state.motions[actor]);
}
