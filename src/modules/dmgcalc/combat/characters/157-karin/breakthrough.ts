/**
 * 카린 (157): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';

export const character157BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '157:lb1',
    event: 'player-dark-buff-added-to-monster',
    breakthrough: 1,
    effects: [{ kind: 'add-buff', id: 15796111 }],
  },
  {
    id: '157:lb2',
    event: 'own-hit',
    breakthrough: 2,
    when: (context) => [1, 3].includes(Number(procFact(context, 'damageType'))),
    effects: [{ kind: 'add-buff', id: 15796211 }],
  },
  {
    id: '157:lb3',
    event: 'own-dark-mark',
    breakthrough: 3,
    effects: [{ kind: 'add-buff', id: 15796311 }],
  },
  {
    id: '157:lb4',
    event: 'own-ultimate-end',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 15796411 }],
  },
  {
    id: '157:lb5',
    event: 'before-own-hit',
    breakthrough: 5,
    when: (context) => procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 15796511 }],
  },
];
