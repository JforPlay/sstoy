/**
 * 라루 (150): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';

export const character150BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '150:lb1',
    event: 'own-hit',
    breakthrough: 1,
    effects: [{ kind: 'add-buff', id: 15096111 }],
  },
  {
    id: '150:lb2',
    event: 'own-light-mark-1',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 15096211 }],
  },
  {
    id: '150:lb3',
    event: 'own-ultimate-start',
    breakthrough: 3,
    effects: [{ kind: 'add-buff', id: 15096311 }],
  },
  {
    id: '150:lb4',
    event: 'player-light-buff',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 15096411 }],
  },
  {
    id: '150:lb5',
    event: 'before-own-hit',
    breakthrough: 5,
    when: (context) => procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 15096511 }],
  },
];
