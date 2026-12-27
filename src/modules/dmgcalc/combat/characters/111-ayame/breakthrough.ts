/**
 * 아야메 (111): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

export const character111BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '111:lb1:on',
    event: 'own-ultra-area-start',
    breakthrough: 1,
    effects: [{ kind: 'add-buff', id: 11196111, recipient: 'party' }],
  },
  {
    id: '111:lb1:off',
    event: 'own-ultra-area-end',
    breakthrough: 1,
    when: (context) => procFact(context, 'ultraAreaCount') === 0,
    effects: [{ kind: 'remove-buff', id: 11196111, recipient: 'party' }],
  },
  {
    id: '111:lb2',
    event: 'before-own-hit',
    breakthrough: 2,
    when: (context) => procFact(context, 'waterMark1') === true,
    effects: [{ kind: 'once', id: 11196211 }],
  },
  {
    id: '111:lb3',
    event: 'own-hit',
    breakthrough: 3,
    when: (context) => context.tags.includes(combatTagHash('Skill')),
    probability: { parameter: 11196311, inclusive: false },
    effects: [{ kind: 'add-buff', id: 11196311, recipient: 'party' }],
  },
  {
    id: '111:lb4',
    event: 'water-mark-triggered',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 11196411 }],
  },
  {
    id: '111:lb5',
    event: 'before-own-hit',
    breakthrough: 5,
    when: (context) => procFact(context, 'boss') === false,
    effects: [{ kind: 'once', id: 11196511 }],
  },
];
