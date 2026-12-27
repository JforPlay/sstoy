/**
 * 코하쿠 (103): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

/**
 * Shared _10301/Parallel.cs hooks; exact tags are source strings, not names
 * guessed from the Korean description. Casting adapters emit these events.
 */
export const kohakuBreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '103:lb1',
    event: 'own-hit',
    breakthrough: 1,
    effects: [{ kind: 'add-buff', id: 10396111 }],
  },
  {
    id: '103:lb2',
    event: 'own-fire-mark-1',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 10396211 }],
  },
  {
    id: '103:lb3',
    event: 'own-skill-cast',
    breakthrough: 3,
    effects: [{ kind: 'add-buff', id: 10396311 }],
  },
  {
    id: '103:lb4',
    event: 'own-hit',
    breakthrough: 4,
    when: (context) => context.tags.includes(combatTagHash('Ultra')),
    effects: [{ kind: 'add-buff', id: 10396411 }],
  },
  {
    id: '103:lb5',
    event: 'before-own-hit',
    breakthrough: 5,
    when: (context) =>
      procFact(context, 'eliteOrBoss') === true && context.tags.includes(combatTagHash('Ultra')),
    effects: [{ kind: 'once', id: 10396511 }],
  },
];
