/**
 * 레이센 (116): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

export const character116BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '116:lb1',
    event: 'own-hit',
    breakthrough: 1,
    when: (context) => context.tags.includes(combatTagHash('116_SP')),
    effects: [{ kind: 'add-buff', id: 11696111, recipient: 'party' }],
  },
  {
    id: '116:lb2',
    event: 'earth-mark-triggered',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 11696211 }],
  },
  {
    id: '116:lb3',
    event: 'party-hit',
    breakthrough: 3,
    when: (context) => procFact(context, 'slot') === 4,
    every: 20,
    effects: [{ kind: 'add-buff', id: 11696311, recipient: 'party' }],
  },
  {
    id: '116:lb4',
    event: 'before-own-hit',
    breakthrough: 4,
    when: (context) => procFact(context, 'earthMark1') === true,
    effects: [{ kind: 'once', id: 11696411 }],
  },
  {
    id: '116:lb5',
    event: 'own-hit',
    breakthrough: 5,
    when: (context) => context.tags.includes(combatTagHash('116_SP')),
    effects: [{ kind: 'add-buff', id: 11696511 }],
  },
];
