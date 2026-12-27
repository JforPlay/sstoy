/**
 * 스파클 (140): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';

export const character140BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '140:lb1',
    event: 'own-earth-mark',
    breakthrough: 1,
    effects: [{ kind: 'add-buff', id: 14096111 }],
  },
  {
    id: '140:lb2',
    event: 'own-hit',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 14096211 }],
  },
  {
    id: '140:lb3',
    event: 'own-skill-cast',
    breakthrough: 3,
    effects: [{ kind: 'add-buff', id: 14096311 }],
  },
  {
    id: '140:lb4',
    event: 'player-earth-buff-added',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 14096411 }],
  },
  {
    id: '140:lb5',
    event: 'before-own-hit',
    breakthrough: 5,
    when: (context) => procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 14096511 }],
  },
];
