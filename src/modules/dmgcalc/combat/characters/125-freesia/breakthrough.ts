/**
 * 프리지아 (125): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

export const character125BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '125:lb1',
    event: 'own-hit',
    breakthrough: 1,
    when: (context) => context.tags.includes(combatTagHash('Ultra_Catch')),
    effects: [{ kind: 'add-buff', id: 12596111, recipient: 'target' }],
  },
  {
    id: '125:lb2',
    event: 'own-hit',
    breakthrough: 2,
    when: (context) => procFact(context, 'coldOrFrozen') === true,
    effects: [{ kind: 'add-buff', id: 12596211 }],
  },
  {
    id: '125:lb3',
    event: 'own-hit',
    breakthrough: 3,
    when: (context) => context.tags.includes(combatTagHash('125_Skill')),
    effects: [{ kind: 'add-buff', id: 12596311, recipient: 'target' }],
  },
  {
    id: '125:lb4:on',
    event: 'own-berserk-enter',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 12596411 }],
  },
  {
    id: '125:lb4:off',
    event: 'own-berserk-exit',
    breakthrough: 4,
    effects: [{ kind: 'remove-buff', id: 12596411 }],
  },
  {
    id: '125:lb5',
    event: 'before-own-hit',
    breakthrough: 5,
    when: (context) => procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 12596511 }],
  },
];
