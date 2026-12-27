/**
 * 치토세 (144): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

export const character144BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '144:lb1',
    event: 'own-ultimate-end',
    breakthrough: 1,
    effects: [{ kind: 'add-buff', id: 14496111 }],
  },
  {
    id: '144:lb2',
    event: 'own-water-mark-1',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 14496211 }],
  },
  {
    id: '144:lb3',
    event: 'own-hit',
    breakthrough: 3,
    when: (context) => context.tags.includes(combatTagHash('144_B2_Shadow')),
    effects: [{ kind: 'add-buff', id: 14496311 }],
  },
  {
    id: '144:lb4:on',
    event: 'own-water-mark-1',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 14496411 }],
  },
  {
    id: '144:lb4:off',
    event: 'own-ultimate-end',
    breakthrough: 4,
    effects: [{ kind: 'remove-buff', id: 14496411 }],
  },
  {
    id: '144:lb5',
    event: 'before-own-hit',
    breakthrough: 5,
    when: (context) => procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 14496511 }],
  },
];
