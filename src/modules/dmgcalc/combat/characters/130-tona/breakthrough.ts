/**
 * 토나 (130): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';

export const character130BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '130:lb1',
    event: 'player-water-mark-triggered',
    breakthrough: 1,
    effects: [{ kind: 'add-buff', id: 13096111, recipient: 'target' }],
  },
  {
    id: '130:lb2',
    event: 'own-skill-cast',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 13096211 }],
  },
  {
    id: '130:lb3',
    event: 'own-hit',
    breakthrough: 3,
    when: (context) => procFact(context, 'damageType') === 2,
    effects: [{ kind: 'add-buff', id: 13096311, recipient: 'target' }],
  },
  {
    id: '130:lb4',
    event: 'player-water-mark-triggered',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 13096411 }],
  },
  {
    id: '130:lb5',
    event: 'before-own-hit',
    breakthrough: 5,
    when: (context) => procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 13096511 }],
  },
];
