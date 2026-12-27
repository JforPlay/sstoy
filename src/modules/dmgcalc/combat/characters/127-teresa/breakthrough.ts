/**
 * 테레사 (127): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

export const character127BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '127:lb1:own',
    event: 'before-own-hit',
    breakthrough: 1,
    when: (context) => procFact(context, 'waterMark1OrColdOrFrozen') === true,
    effects: [{ kind: 'once', id: 12796111 }],
  },
  {
    id: '127:lb1:other',
    event: 'before-other-party-hit',
    breakthrough: 1,
    when: (context) => procFact(context, 'waterMark1OrColdOrFrozen') === true,
    effects: [{ kind: 'once', id: 12796111, source: 'attacker' }],
  },
  {
    id: '127:lb2:on',
    event: 'main-own-support-shield-added',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 12796211, recipient: 'main' }],
  },
  {
    id: '127:lb2:off',
    event: 'main-own-support-shield-removed',
    breakthrough: 2,
    effects: [{ kind: 'remove-buff', id: 12796211, recipient: 'main' }],
  },
  {
    id: '127:lb3',
    event: 'own-hit',
    breakthrough: 3,
    when: (context) => context.tags.includes(combatTagHash('WaterTag1')),
    effects: [{ kind: 'add-buff', id: 12796311, recipient: 'party' }],
  },
  {
    id: '127:lb4',
    event: 'water-mark-triggered',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 12796411, recipient: 'main' }],
  },
  {
    id: '127:lb5',
    event: 'initialize',
    breakthrough: 5,
    when: (context) => procFact(context, 'allWater') === true,
    effects: [{ kind: 'add-buff', id: 12796511, recipient: 'party' }],
  },
];
