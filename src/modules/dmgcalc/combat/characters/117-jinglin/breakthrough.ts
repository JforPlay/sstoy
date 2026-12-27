/**
 * 징린 (117): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

export const character117BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '117:lb1:on',
    event: 'own-ultra-projectile-spawned',
    breakthrough: 1,
    effects: [{ kind: 'add-buff', id: 11796111, recipient: 'party' }],
  },
  {
    id: '117:lb1:off',
    event: 'own-ultra-projectile-finished',
    breakthrough: 1,
    effects: [{ kind: 'remove-buff', id: 11796111, recipient: 'party' }],
  },
  {
    id: '117:lb2',
    event: 'before-own-hit',
    breakthrough: 2,
    when: (context) =>
      procFact(context, 'lightMark1') === true &&
      context.tags.includes(combatTagHash('117_Ultra_Hit')),
    effects: [{ kind: 'once', id: 11796211 }],
  },
  {
    id: '117:lb3',
    event: 'own-hit',
    breakthrough: 3,
    when: (context) => context.tags.includes(combatTagHash('117_Ultra_Hit')),
    effects: [{ kind: 'add-buff', id: 11796311, recipient: 'target' }],
  },
  {
    id: '117:lb4',
    event: 'light-mark-triggered',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 11796411 }],
  },
  {
    id: '117:lb5:on',
    event: 'own-killing-hit',
    breakthrough: 5,
    effects: [{ kind: 'add-buff', id: 11796511 }],
  },
  {
    id: '117:lb5:off',
    event: 'own-ultra-projectile-finished',
    breakthrough: 5,
    effects: [{ kind: 'remove-buff', id: 11796511 }],
  },
];
