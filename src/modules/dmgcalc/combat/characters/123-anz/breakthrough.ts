/**
 * 안즈 (123): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

export const character123BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '123:lb1',
    event: 'own-hit',
    breakthrough: 1,
    when: (context) =>
      context.tags.includes(combatTagHash('123NrmUltraBoom')) &&
      !context.buffs.count(context.actor, 12396111),
    effects: [{ kind: 'add-buff', id: 12396111, recipient: 'party' }],
  },
  {
    id: '123:lb2',
    event: 'own-wind-mark-1-applied',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 12396211, recipient: 'party' }],
  },
  {
    id: '123:lb3',
    event: 'own-ultimate-clear-bullets',
    breakthrough: 3,
    when: (context) => Number(procFact(context, 'blockedBulletCount')) > 0,
    effects: [{ kind: 'add-buff', id: 12396311, recipient: 'main' }],
  },
  {
    id: '123:lb4',
    event: 'wind-mark-triggered',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 12396411, recipient: 'main' }],
  },
  {
    id: '123:lb5',
    event: 'initialize',
    breakthrough: 5,
    when: (context) => Number(procFact(context, 'windCount')) >= 3,
    effects: [{ kind: 'add-buff', id: 12396511, recipient: 'party' }],
  },
];
