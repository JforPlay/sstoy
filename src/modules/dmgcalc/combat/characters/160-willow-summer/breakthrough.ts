/**
 * 윌로(여름) (160): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';

export const character160BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '160:lb1',
    event: 'own-water-mark-1-applied',
    breakthrough: 1,
    effects: [{ kind: 'add-buff', id: 16096111, recipient: 'party' }],
  },
  {
    id: '160:lb2',
    event: 'player-water-mark-triggered',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 16096211, recipient: 'target' }],
  },
  {
    id: '160:lb3',
    event: 'party-hit',
    breakthrough: 3,
    when: (context) => procFact(context, 'waterMark') === true,
    effects: [{ kind: 'add-buff', id: 16096311, recipient: 'attacker' }],
  },
  {
    id: '160:lb4:on',
    event: 'own-onfield-talent-tick',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 16096411, recipient: 'main' }],
  },
  {
    id: '160:lb4:off',
    event: 'own-leave-field',
    breakthrough: 4,
    effects: [{ kind: 'remove-buff', id: 16096411, recipient: 'main' }],
  },
  {
    id: '160:lb5',
    event: 'own-hit',
    breakthrough: 5,
    when: (context) => procFact(context, 'damageType') === 2,
    effects: [{ kind: 'add-buff', id: 16096511, recipient: 'target' }],
  },
];
