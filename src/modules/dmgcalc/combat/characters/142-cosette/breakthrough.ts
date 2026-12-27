/**
 * 코제트 (142): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';

export const character142BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '142:lb1',
    event: 'own-skill-cast',
    breakthrough: 1,
    effects: [{ kind: 'add-buff', id: 14296111, recipient: 'party' }],
  },
  {
    id: '142:lb2',
    event: 'own-ultimate-cast',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 14296211, recipient: 'main' }],
  },
  {
    id: '142:lb3',
    event: 'player-dark-mark-1-applied',
    breakthrough: 3,
    effects: [{ kind: 'add-buff', id: 14296311, recipient: 'party' }],
  },
  {
    id: '142:lb4',
    event: 'own-hit',
    breakthrough: 4,
    probability: { percent: 25, inclusive: false },
    effects: [{ kind: 'add-buff', id: 14296411, recipient: 'main' }],
  },
  {
    id: '142:lb5',
    event: 'initialize',
    breakthrough: 5,
    when: (context) => procFact(context, 'allDark') === true,
    effects: [{ kind: 'add-buff', id: 14296511, recipient: 'party' }],
  },
];
