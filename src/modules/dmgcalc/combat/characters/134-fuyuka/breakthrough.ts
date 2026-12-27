/**
 * 후유카 (134): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';

export const character134BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '134:lb1',
    event: 'own-fire-mark-2',
    breakthrough: 1,
    effects: [{ kind: 'add-buff', id: 13496111 }],
  },
  {
    id: '134:lb2:on',
    event: 'own-skill-end',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 13496211 }],
  },
  {
    id: '134:lb2:off',
    event: 'own-ultimate-end',
    breakthrough: 2,
    effects: [{ kind: 'remove-buff', id: 13496211 }],
  },
  {
    id: '134:lb3',
    event: 'own-ultimate-start',
    breakthrough: 3,
    effects: [{ kind: 'add-buff', id: 13496311 }],
  },
  {
    id: '134:lb4',
    event: 'monster-fire-buff-added',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 13496411 }],
  },
  {
    id: '134:lb5',
    event: 'before-own-hit',
    breakthrough: 5,
    when: (context) => procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 13496511 }],
  },
];
